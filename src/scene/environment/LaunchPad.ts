/**
 * Launch Complex 3D Environment & Ground Launch Pad
 *
 * Generates a realistic coastal aerospace launch complex (LC-39A style):
 * - Expansive coastal ocean extending to the atmospheric fog horizon
 * - Coastal scrubland terrain + sandy shoreline ring
 * - Paved concrete launch pad apron, crawlerway, and blast-deflector flame trench
 * - Open steel truss umbilical service tower with cross-bracing, swing arms & lightning mast
 * - 4 perimeter lightning protection towers
 * - LOX / RP-1 spherical propellant tank farm & hold-down clamps
 */

import * as THREE from 'three';
import type { CelestialBody } from '../../types/celestial';
import { BODY_VISUAL_THEMES } from '../bodies/CelestialBodyMesh';

export function createLaunchPad(body: CelestialBody = 'earth'): THREE.Group {
  const padGroup = new THREE.Group();
  const theme = BODY_VISUAL_THEMES[body] || BODY_VISUAL_THEMES.earth;

  // 1. Expansive Ocean / Outer Horizon Plain
  const oceanGeo = new THREE.CircleGeometry(18_000, 64);
  const oceanMat = new THREE.MeshStandardMaterial({
    color: theme.oceanColor,
    roughness: theme.hasOcean ? 0.28 : 0.92,
    metalness: theme.hasOcean ? 0.35 : 0.04
  });
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -0.65;
  ocean.receiveShadow = true;
  padGroup.add(ocean);

  // 2. Sandy Shoreline / Outer Regolith Ring
  const beachGeo = new THREE.CircleGeometry(2150, 56);
  const beachMat = new THREE.MeshStandardMaterial({
    color: theme.shoreColor,
    roughness: 0.92,
    metalness: 0.02
  });
  const beach = new THREE.Mesh(beachGeo, beachMat);
  beach.rotation.x = -Math.PI / 2;
  beach.position.set(-450, -0.35, 250);
  beach.receiveShadow = true;
  padGroup.add(beach);

  // 3. Local Surface Terrain
  const terrainGeo = new THREE.CircleGeometry(1950, 56);
  const terrainMat = new THREE.MeshStandardMaterial({
    color: theme.terrainColor,
    roughness: 0.95,
    metalness: 0.03
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.rotation.x = -Math.PI / 2;
  terrain.position.set(-400, -0.15, 220);
  terrain.receiveShadow = true;
  padGroup.add(terrain);

  // 4. Concrete Launch Pad Apron & Perimeter Berm
  const apronGeo = new THREE.CylinderGeometry(72, 76, 0.4, 36);
  const apronMat = new THREE.MeshStandardMaterial({
    color: 0x767b82,
    roughness: 0.85,
    metalness: 0.08
  });
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.position.y = 0.05;
  apron.receiveShadow = true;
  padGroup.add(apron);

  // Access Crawlerway Road
  const roadGeo = new THREE.PlaneGeometry(20, 600);
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x555961, roughness: 0.9 });
  const road = new THREE.Mesh(roadGeo, roadMat);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.26, 330);
  road.receiveShadow = true;
  padGroup.add(road);

  // 5. Elevated Concrete Launch Mount Table & Flame Trench
  const mountTableGeo = new THREE.CylinderGeometry(13, 17, 4.0, 32);
  const mountTableMat = new THREE.MeshStandardMaterial({
    color: 0x868c96,
    roughness: 0.8,
    metalness: 0.12
  });
  const mountTable = new THREE.Mesh(mountTableGeo, mountTableMat);
  mountTable.position.y = 2.0;
  mountTable.castShadow = true;
  mountTable.receiveShadow = true;
  padGroup.add(mountTable);

  const openingGeo = new THREE.CylinderGeometry(4.8, 4.8, 4.1, 24);
  const openingMat = new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.95 });
  const opening = new THREE.Mesh(openingGeo, openingMat);
  opening.position.y = 2.0;
  padGroup.add(opening);

  const trenchGeo = new THREE.BoxGeometry(10, 2.5, 28);
  const trenchMat = new THREE.MeshStandardMaterial({ color: 0x2b2d33, roughness: 0.9 });
  const trench = new THREE.Mesh(trenchGeo, trenchMat);
  trench.position.set(0, 1.0, 14);
  padGroup.add(trench);

  // 6. Open Steel Truss Umbilical Service Tower
  const towerHeight = 64;
  const towerX = -12.5;
  const halfSpan = 2.5;
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x9aa4ae,
    roughness: 0.42,
    metalness: 0.78
  });
  const orangeMat = new THREE.MeshStandardMaterial({
    color: 0xe05a2b,
    roughness: 0.48,
    metalness: 0.35
  });

  const colGeo = new THREE.BoxGeometry(0.55, towerHeight, 0.55);
  const corners = [
    [-halfSpan, -halfSpan],
    [halfSpan, -halfSpan],
    [-halfSpan, halfSpan],
    [halfSpan, halfSpan]
  ];
  for (const [cx, cz] of corners) {
    const col = new THREE.Mesh(colGeo, steelMat);
    col.position.set(towerX + cx, towerHeight * 0.5, cz);
    col.castShadow = true;
    padGroup.add(col);
  }

  const deckGeo = new THREE.BoxGeometry(halfSpan * 2.1, 0.4, halfSpan * 2.1);
  for (let y = 7; y <= towerHeight; y += 7) {
    const deck = new THREE.Mesh(deckGeo, y > 45 ? orangeMat : steelMat);
    deck.position.set(towerX, y, 0);
    deck.castShadow = true;
    padGroup.add(deck);
  }

  // Diagonal X-bracing on tower faces
  const braceLen = Math.hypot(halfSpan * 2, 7);
  const braceGeo = new THREE.BoxGeometry(0.18, braceLen, 0.18);
  const braceAngle = Math.atan2(halfSpan * 2, 7);
  for (let y = 3.5; y < towerHeight - 3; y += 7) {
    for (const sign of [-1, 1]) {
      const b1 = new THREE.Mesh(braceGeo, steelMat);
      b1.position.set(towerX, y, sign * halfSpan);
      b1.rotation.z = braceAngle;
      padGroup.add(b1);

      const b2 = new THREE.Mesh(braceGeo, steelMat);
      b2.position.set(towerX, y, sign * halfSpan);
      b2.rotation.z = -braceAngle;
      padGroup.add(b2);
    }
  }

  // Lightning arrestor mast on tower roof
  const mastGeo = new THREE.CylinderGeometry(0.08, 0.28, 14, 8);
  const mast = new THREE.Mesh(mastGeo, steelMat);
  mast.position.set(towerX, towerHeight + 7, 0);
  padGroup.add(mast);

  // Umbilical Swing Arms
  const armGeo = new THREE.BoxGeometry(9.0, 0.9, 1.2);
  for (const armY of [22, 46]) {
    const arm = new THREE.Mesh(armGeo, orangeMat);
    arm.position.set(towerX + 6.4, armY, 0);
    arm.castShadow = true;
    padGroup.add(arm);
  }

  // 7. Four Perimeter Lightning Protection Towers
  const ltGeo = new THREE.CylinderGeometry(0.25, 0.85, 78, 8);
  const ltPositions = [
    [-55, -55],
    [55, -55],
    [-55, 55],
    [55, 55]
  ];
  for (const [lx, lz] of ltPositions) {
    const lt = new THREE.Mesh(ltGeo, steelMat);
    lt.position.set(lx, 39, lz);
    lt.castShadow = true;
    padGroup.add(lt);
  }

  // 8. LOX & RP-1 Propellant Tank Farm
  const tankMat = new THREE.MeshStandardMaterial({
    color: 0xeef2f6,
    roughness: 0.35,
    metalness: 0.25
  });
  const sphereGeo = new THREE.SphereGeometry(5.5, 24, 18);
  const loxTank = new THREE.Mesh(sphereGeo, tankMat);
  loxTank.position.set(-48, 6.5, 25);
  loxTank.castShadow = true;
  padGroup.add(loxTank);

  const lh2Tank = new THREE.Mesh(sphereGeo, tankMat);
  lh2Tank.position.set(-48, 6.5, 42);
  lh2Tank.castShadow = true;
  padGroup.add(lh2Tank);

  // 9. Hold-Down Support Clamps
  const clampGeo = new THREE.BoxGeometry(0.9, 2.2, 1.4);
  const clampMat = new THREE.MeshStandardMaterial({ color: 0xf5a623, roughness: 0.4, metalness: 0.6 });
  const clampDist = 3.2;
  for (const [x, y, z] of [
    [clampDist, 4.4, 0],
    [-clampDist, 4.4, 0],
    [0, 4.4, clampDist],
    [0, 4.4, -clampDist]
  ]) {
    const clamp = new THREE.Mesh(clampGeo, clampMat);
    clamp.position.set(x, y, z);
    clamp.castShadow = true;
    padGroup.add(clamp);
  }

  return padGroup;
}
