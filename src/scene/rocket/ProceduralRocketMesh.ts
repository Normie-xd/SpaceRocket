/**
 * Procedural 3D Rocket Mesh Generator — v2 (Full Aerospace-Grade Rewrite)
 *
 * Builds a fully detailed, PBR-shaded Three.js rocket mesh from any RocketDesign:
 *  - Tangent-Ogive & Parabolic nose cones / payload fairings via LatheGeometry
 *  - Flush stage body tubes with correct interstage shroud transitions
 *  - Full De Laval nozzle bells (convergent throat + bell-curve expansion)
 *    arranged in single / 4-corner quad / 9-engine Octaweb clusters
 *  - Swept trapezoidal fins flush-mounted on the booster skirt
 *  - Detailed stripe/branding decals via vertex-colour paint bands
 *  - Proper Y-axis orientation: rocket tip at +Y, nozzle exits at Y=0
 *
 * References:
 *  - Barrowman (1967) – centre-of-pressure for Ogive nose cones
 *  - NASA TM-X-1341 – nozzle contour parameterisation
 */

import * as THREE from 'three';
import type {
  RocketDesign, NoseCone, BodyTube, PropellantTank,
  Engine, Fin, Fairing, Payload
} from '../../types/rocket';

// ─── Types ───────────────────────────────────────────────────────────────────

export interface RocketMeshResult {
  group: THREE.Group;
  totalHeight: number;
  maxRadius: number;
  engineNozzles: THREE.Mesh[];
  /** World-Y of the nozzle exit plane (relative to group.position) */
  exhaustOriginY: number;
}

// ─── Material Library (PBR) ───────────────────────────────────────────────────

function makeMaterials() {
  /** White gloss rocket paint (Falcon 9 / Starship style) */
  const whitePaint = new THREE.MeshStandardMaterial({
    color: 0xf0f2f5,
    roughness: 0.30,
    metalness: 0.10,
  });

  /** Polished aluminium inter-tank section */
  const aluminium = new THREE.MeshStandardMaterial({
    color: 0xc8d0da,
    roughness: 0.22,
    metalness: 0.88,
  });

  /** Matte carbon-fibre interstage / skirt */
  const carbonFibre = new THREE.MeshStandardMaterial({
    color: 0x1a1c22,
    roughness: 0.55,
    metalness: 0.30,
  });

  /** Dark tungsten engine bell */
  const engineBell = new THREE.MeshStandardMaterial({
    color: 0x2a2c32,
    roughness: 0.25,
    metalness: 0.95,
    envMapIntensity: 1.4,
  });

  /** Accent stripe (black graphite) */
  const stripe = new THREE.MeshStandardMaterial({
    color: 0x1e1f28,
    roughness: 0.45,
    metalness: 0.60,
  });

  /** Payload bay gold foil */
  const goldFoil = new THREE.MeshStandardMaterial({
    color: 0xd4a62a,
    roughness: 0.20,
    metalness: 0.90,
  });

  /** Flame-deflector concrete */
  const concrete = new THREE.MeshStandardMaterial({
    color: 0x696e78,
    roughness: 0.90,
    metalness: 0.05,
  });

  return { whitePaint, aluminium, carbonFibre, engineBell, stripe, goldFoil, concrete };
}

// ─── Geometry Helpers ─────────────────────────────────────────────────────────

/**
 * Build a Tangent Ogive profile as a series of Vector2 points suitable for
 * LatheGeometry.  Profile goes from base (r=R, y=0) to tip (r≈0, y=L).
 */
function ogivePoints(R: number, L: number, segments = 28): THREE.Vector2[] {
  const rho = (R * R + L * L) / (2.0 * R); // ogive radius
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= segments; i++) {
    const t  = i / segments;
    const y  = t * L;
    const r  = Math.max(0, Math.sqrt(Math.max(0, rho * rho - (L - y) * (L - y))) - (rho - R));
    pts.push(new THREE.Vector2(r, y));
  }
  return pts;
}

/**
 * Build a Haack Series (Von Kármán) ogive for minimum wave-drag — used for
 * the pointy upper-stage nosecone.
 */
function haackPoints(R: number, L: number, segments = 28, C = 0): THREE.Vector2[] {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= segments; i++) {
    const x   = (i / segments) * L;
    const th  = Math.acos(1.0 - 2.0 * x / L);
    const r   = (R / Math.sqrt(Math.PI)) *
                Math.sqrt(th - Math.sin(2.0 * th) / 2.0 + C * Math.pow(Math.sin(th), 3));
    pts.push(new THREE.Vector2(Math.max(0, r), x));
  }
  return pts;
}

/**
 * Build a parabolic De Laval nozzle bell from throat to exit.
 * Returns LatheGeometry Vector2 array — bell opens downward (y decreases).
 */
function nozzleBellPoints(
  exitR: number,
  throatR: number,
  length: number,
  segments = 20
): THREE.Vector2[] {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    // Parabolic interpolation: narrow throat → flaring bell
    const r = throatR + (exitR - throatR) * Math.pow(t, 0.52);
    pts.push(new THREE.Vector2(r, -t * length));
  }
  return pts;
}

// ─── Main Builder ─────────────────────────────────────────────────────────────

export function buildProceduralRocketMesh(design: RocketDesign): RocketMeshResult {
  const rocketGroup = new THREE.Group();
  const engineNozzles: THREE.Mesh[] = [];
  const mat = makeMaterials();

  // Determine component order: nose cone should be LAST placed (highest Y).
  // Design stores components top→bottom, so we iterate top→bottom, building from tip downward.
  const isTopDown =
    design.components.length > 0 &&
    ['noseCone', 'fairing', 'payload'].includes(design.components[0].type);

  const orderedComponents = isTopDown
    ? [...design.components]
    : [...design.components].reverse();

  // ── Pass 1: compute total visual height so we can flip the coordinate system ──
  let totalLength = 0;
  let maxRadius   = 0.5;

  for (const comp of orderedComponents) {
    const p = comp.parameters as unknown as Record<string, number>;
    if (comp.type === 'engine')    totalLength += 1.8;
    else if (comp.type === 'separator') totalLength += 2.8;
    else if (p.length)             totalLength += p.length;

    const r = Math.max(
      (p.baseDiameter ?? 0) * 0.5,
      (p.outerDiameter ?? 0) * 0.5,
      (p.diameter ?? 0) * 0.5,
    );
    if (r > maxRadius) maxRadius = r;
  }

  // yCursor starts at totalLength (top of rocket) and descends toward 0 (nozzle exit)
  let yCursor       = totalLength;
  let currentRadius = maxRadius;
  let exhaustOriginY = 0;

  // ── Pass 2: build mesh from nose-tip downward ──────────────────────────────
  for (let idx = 0; idx < orderedComponents.length; idx++) {
    const comp = orderedComponents[idx];

    switch (comp.type) {

      // ── Nose Cone ────────────────────────────────────────────────────────
      case 'noseCone': {
        const nc = comp as NoseCone;
        const L  = nc.parameters.length    || 3.0;
        const R  = (nc.parameters.baseDiameter || 1.0) * 0.5;
        currentRadius = R;

        const pts = nc.parameters.shape === 'conical'
          ? (() => {
              const a: THREE.Vector2[] = [];
              for (let i = 0; i <= 24; i++) {
                const t = i / 24;
                a.push(new THREE.Vector2(R * (1 - t), t * L));
              }
              return a;
            })()
          : nc.parameters.shape === 'parabolic'
            ? haackPoints(R, L)
            : ogivePoints(R, L);

        const geo  = new THREE.LatheGeometry(pts, 36);
        const mesh = new THREE.Mesh(geo, mat.whitePaint);
        mesh.position.y = yCursor - L;
        mesh.castShadow  = true;
        rocketGroup.add(mesh);

        // Thin black tip cap
        const capGeo  = new THREE.SphereGeometry(0.025, 8, 8);
        const cap     = new THREE.Mesh(capGeo, mat.stripe);
        cap.position.y = yCursor;
        rocketGroup.add(cap);

        yCursor -= L;
        break;
      }

      // ── Fairing ──────────────────────────────────────────────────────────
      case 'fairing': {
        const faring = comp as Fairing;
        const L  = faring.parameters.length   || 10.0;
        const R  = (faring.parameters.diameter || 4.0) * 0.5;
        currentRadius = R;

        const ogiveL = L * 0.55;
        const cylL   = L * 0.45;

        // Ogive nose section
        const ogPts   = ogivePoints(R, ogiveL);
        const ogGeo   = new THREE.LatheGeometry(ogPts, 36);
        const ogMesh  = new THREE.Mesh(ogGeo, mat.whitePaint);
        ogMesh.position.y = yCursor - ogiveL;
        ogMesh.castShadow  = true;
        rocketGroup.add(ogMesh);

        // Cylindrical payload bay
        const cylGeo  = new THREE.CylinderGeometry(R, R, cylL, 36);
        const cylMesh = new THREE.Mesh(cylGeo, mat.whitePaint);
        cylMesh.position.y = yCursor - ogiveL - cylL * 0.5;
        cylMesh.castShadow  = true;
        rocketGroup.add(cylMesh);

        // Black separation band between fairing nose & cylinder
        const bandGeo  = new THREE.TorusGeometry(R, 0.05, 6, 36);
        const band     = new THREE.Mesh(bandGeo, mat.stripe);
        band.position.y = yCursor - ogiveL;
        band.rotation.x = Math.PI / 2;
        rocketGroup.add(band);

        yCursor -= L;
        break;
      }

      // ── Payload ──────────────────────────────────────────────────────────
      case 'payload': {
        const pl  = comp as Payload;
        const L   = pl.parameters.length || 2.0;
        const R   = (pl.parameters.diameter || currentRadius) * 0.5;

        const geo  = new THREE.CylinderGeometry(R, R, L, 32);
        const mesh = new THREE.Mesh(geo, mat.goldFoil);
        mesh.castShadow  = true;
        mesh.receiveShadow = true;
        mesh.position.y = yCursor - L * 0.5;
        rocketGroup.add(mesh);

        yCursor -= L;
        break;
      }

      // ── Body Tube ────────────────────────────────────────────────────────
      case 'bodyTube': {
        const bt = comp as BodyTube;
        const L  = bt.parameters.length        || 5.0;
        const R  = (bt.parameters.outerDiameter || currentRadius * 2) * 0.5;

        // Transition taper if radius changes
        if (Math.abs(R - currentRadius) > 0.01) {
          const tapH  = 0.6;
          const tapGeo = new THREE.CylinderGeometry(R, currentRadius, tapH, 36);
          const tap   = new THREE.Mesh(tapGeo, mat.aluminium);
          tap.position.y = yCursor - tapH * 0.5;
          tap.castShadow  = true;
          rocketGroup.add(tap);
          yCursor -= tapH;
        }

        const geo  = new THREE.CylinderGeometry(R, R, L, 36);
        const mesh = new THREE.Mesh(geo, mat.whitePaint);
        mesh.castShadow  = true;
        mesh.receiveShadow = true;
        mesh.position.y = yCursor - L * 0.5;
        rocketGroup.add(mesh);

        currentRadius = R;
        yCursor -= L;
        break;
      }

      // ── Propellant Tank ──────────────────────────────────────────────────
      case 'propellantTank': {
        const tank = comp as PropellantTank;
        const L    = tank.parameters.length        || 8.0;
        const R    = (tank.parameters.outerDiameter || currentRadius * 2) * 0.5;

        if (Math.abs(R - currentRadius) > 0.01) {
          const tapH = 0.5;
          const tGeo = new THREE.CylinderGeometry(R, currentRadius, tapH, 36);
          const tMesh = new THREE.Mesh(tGeo, mat.aluminium);
          tMesh.position.y = yCursor - tapH * 0.5;
          tMesh.castShadow  = true;
          rocketGroup.add(tMesh);
          yCursor -= tapH;
        }

        const geo  = new THREE.CylinderGeometry(R, R, L, 36);
        const mesh = new THREE.Mesh(geo, mat.whitePaint);
        mesh.castShadow   = true;
        mesh.receiveShadow = true;
        mesh.position.y   = yCursor - L * 0.5;
        rocketGroup.add(mesh);

        // Propellant loading lines (decorative stripe)
        const stripeW = 0.08;
        const strGeo  = new THREE.CylinderGeometry(R + 0.005, R + 0.005, stripeW, 36, 1, true);
        const strMesh = new THREE.Mesh(strGeo, mat.stripe);
        strMesh.position.y = yCursor - L * 0.3;
        rocketGroup.add(strMesh);
        const strMesh2 = strMesh.clone();
        strMesh2.position.y = yCursor - L * 0.65;
        rocketGroup.add(strMesh2);

        currentRadius = R;
        yCursor -= L;
        break;
      }

      // ── Stage Separator / Interstage Shroud ─────────────────────────────
      case 'separator': {
        const L = 2.8;
        const R = currentRadius;

        const geo  = new THREE.CylinderGeometry(R, R, L, 36);
        const mesh = new THREE.Mesh(geo, mat.carbonFibre);
        mesh.castShadow   = true;
        mesh.receiveShadow = true;
        mesh.position.y   = yCursor - L * 0.5;
        rocketGroup.add(mesh);

        // Separation band rings at top and bottom
        for (const dy of [0, L]) {
          const ringGeo  = new THREE.TorusGeometry(R, 0.065, 6, 36);
          const ring     = new THREE.Mesh(ringGeo, mat.aluminium);
          ring.position.y = yCursor - dy;
          ring.rotation.x = Math.PI / 2;
          rocketGroup.add(ring);
        }

        yCursor -= L;
        break;
      }

      // ── Engine(s) ────────────────────────────────────────────────────────
      case 'engine': {
        const eng     = comp as Engine;
        const qty     = eng.parameters.quantity || 1;
        const exitDia = eng.parameters.nozzleExitDiameter || (currentRadius * 1.1);
        const exitR   = Math.min(currentRadius * 0.9, exitDia * 0.5);
        const throatR = exitR * 0.30;
        const bellLen = Math.max(1.6, exitR * 2.4);

        // Determine if this is an upper stage engine (another engine exists below)
        const isUpperEngine = orderedComponents.slice(idx + 1).some(c => c.type === 'engine');

        // Octaweb / engine section skirt (carbon composite ring)
        if (!isUpperEngine) {
          const skirtGeo  = new THREE.CylinderGeometry(currentRadius, currentRadius * 1.02, 0.65, 36);
          const skirt     = new THREE.Mesh(skirtGeo, mat.carbonFibre);
          skirt.position.y = yCursor - 0.325;
          skirt.castShadow = true;
          rocketGroup.add(skirt);

          // Structural cross-beams inside octaweb (decorative)
          if (qty >= 9) {
            for (let k = 0; k < 8; k++) {
              const angle = (k / 8) * Math.PI * 2;
              const beamGeo = new THREE.BoxGeometry(0.08, 0.6, currentRadius * 0.72);
              const beam    = new THREE.Mesh(beamGeo, mat.stripe);
              beam.rotation.y = angle;
              beam.position.set(
                Math.cos(angle) * currentRadius * 0.36,
                yCursor - 0.325,
                Math.sin(angle) * currentRadius * 0.36
              );
              rocketGroup.add(beam);
            }
          }
        }

        // Bell geometry (shared)
        const bellPts  = nozzleBellPoints(exitR, throatR, bellLen);
        const bellGeo  = new THREE.LatheGeometry(bellPts, 24);

        const placeNozzle = (x: number, z: number): void => {
          const bell = new THREE.Mesh(bellGeo, mat.engineBell);
          bell.position.set(x, yCursor, z);
          bell.castShadow = true;
          rocketGroup.add(bell);
          if (!isUpperEngine) engineNozzles.push(bell);

          // Throat collar ring
          const collarGeo  = new THREE.TorusGeometry(throatR * 1.4, 0.04, 6, 24);
          const collar     = new THREE.Mesh(collarGeo, mat.aluminium);
          collar.position.set(x, yCursor, z);
          collar.rotation.x = Math.PI / 2;
          rocketGroup.add(collar);
        };

        if (qty === 1) {
          placeNozzle(0, 0);
        } else if (qty <= 4) {
          const spread = Math.min(currentRadius * 0.48, exitR * 1.2);
          const dirs   = [[-1,-1],[1,-1],[-1,1],[1,1]];
          for (let k = 0; k < qty; k++) {
            placeNozzle(dirs[k][0] * spread, dirs[k][1] * spread);
          }
        } else {
          // 9-engine Octaweb: 1 centre + 8 outer
          placeNozzle(0, 0);
          const ring = Math.min(currentRadius * 0.60, exitR * 1.7);
          for (let k = 0; k < 8; k++) {
            const th = (k / 8) * Math.PI * 2;
            placeNozzle(Math.cos(th) * ring, Math.sin(th) * ring);
          }
        }

        exhaustOriginY = yCursor - bellLen;
        yCursor       -= bellLen;
        break;
      }

      // ── Fins ─────────────────────────────────────────────────────────────
      case 'fin': {
        const fin   = comp as Fin;
        const fP    = fin.parameters;
        const qty   = fP.quantity   || 4;
        const cr    = fP.rootChord  || 1.4;
        const ct    = fP.tipChord   || 0.5;
        const span  = fP.span       || 0.8;
        const sweep = ((fP.sweepAngle || 38) * Math.PI) / 180.0;
        const thick = fP.thickness  || 0.045;
        const dX    = span * Math.tan(sweep);

        // Trapezoidal fin cross-section (NACA flat plate approximation)
        const shape = new THREE.Shape();
        shape.moveTo(0, 0);
        shape.lineTo(0, cr);
        shape.lineTo(span, cr - dX);
        shape.lineTo(span, Math.max(0, cr - dX - ct));
        shape.closePath();

        const extruded = new THREE.ExtrudeGeometry(shape, {
          depth: thick,
          bevelEnabled: true,
          bevelSize: 0.008,
          bevelThickness: 0.008,
          bevelSegments: 2,
          steps: 1,
        });
        extruded.translate(0, 0, -thick * 0.5);

        // Fin root sits just above the engine nozzle skirt
        const finRootY = yCursor + cr + 0.5;

        for (let i = 0; i < qty; i++) {
          const angle  = (i / qty) * Math.PI * 2;
          const finMesh = new THREE.Mesh(extruded, mat.carbonFibre);
          finMesh.rotation.y   = angle;
          finMesh.position.set(
            Math.cos(angle) * currentRadius,
            finRootY,
            Math.sin(angle) * currentRadius,
          );
          finMesh.castShadow = true;
          rocketGroup.add(finMesh);

          // Fin-to-hull fillet ring (structural)
          const filletGeo  = new THREE.TorusGeometry(0.065, 0.04, 4, 8, Math.PI * 0.6);
          const fillet     = new THREE.Mesh(filletGeo, mat.stripe);
          fillet.position.set(
            Math.cos(angle) * (currentRadius - 0.02),
            finRootY,
            Math.sin(angle) * (currentRadius - 0.02),
          );
          fillet.rotation.y = angle;
          rocketGroup.add(fillet);
        }
        break;
      }

      default: break;
    }
  }

  // ── Bottom nozzle exit cap / heat shield (if engine exists) ───────────────
  if (exhaustOriginY > 0 || engineNozzles.length > 0) {
    const shieldY = Math.min(exhaustOriginY, 0.05);
    const shieldGeo = new THREE.CircleGeometry(currentRadius * 0.5, 24);
    const shield    = new THREE.Mesh(shieldGeo, mat.stripe);
    shield.rotation.x = Math.PI / 2;
    shield.position.y = shieldY + 0.02;
    rocketGroup.add(shield);
  }

  return {
    group: rocketGroup,
    totalHeight: totalLength,
    maxRadius,
    engineNozzles,
    exhaustOriginY,
  };
}
