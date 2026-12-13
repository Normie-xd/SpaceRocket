import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { SceneManager, type CameraMode } from '../../scene/SceneManager';
import { createStarfield } from '../../scene/bodies/Starfield';
import { CelestialBodyMesh, BODY_VISUAL_THEMES } from '../../scene/bodies/CelestialBodyMesh';
import { createLaunchPad } from '../../scene/environment/LaunchPad';
import { DynamicSky } from '../../scene/environment/DynamicSky';
import { buildProceduralRocketMesh, type RocketMeshResult } from '../../scene/rocket/ProceduralRocketMesh';
import { ExhaustPlume } from '../../scene/effects/ExhaustPlume';
import { ShockwaveCone } from '../../scene/effects/ShockwaveCone';
import { ReentryGlow } from '../../scene/effects/ReentryGlow';
import { TrajectoryRibbon } from '../../scene/effects/TrajectoryRibbon';
import type { RocketDesign } from '../../types/rocket';
import type { CelestialBody } from '../../types/celestial';

interface DetachedStage {
  mesh: THREE.Group;
  velocity: THREE.Vector3;
  spin: THREE.Vector3;
  life: number;
}

interface Viewport3DProps {
  design: RocketDesign;
  body?: CelestialBody;
  activeStage?: number;
  rocketAltitude?: number;
  rocketPitchDeg?: number;
  rocketYawDeg?: number;
  rocketRollDeg?: number;
  thrust?: number;
  atmosphericPressure?: number;
  atmosphericDensity?: number;
  mach?: number;
  dynamicPressure?: number;
  stagnationTemperature?: number;
}

export const Viewport3D: React.FC<Viewport3DProps> = ({
  design,
  body = 'earth',
  activeStage = 0,
  rocketAltitude = 0,
  rocketPitchDeg = 0,
  rocketYawDeg = 0,
  rocketRollDeg = 0,
  thrust = 0,
  atmosphericPressure = 101325,
  atmosphericDensity = 1.225,
  mach = 0,
  dynamicPressure = 0,
  stagnationTemperature = 288.15
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneManagerRef = useRef<SceneManager | null>(null);
  const rocketMeshRef = useRef<RocketMeshResult | null>(null);
  const planetRef = useRef<CelestialBodyMesh | null>(null);
  const skyRef = useRef<DynamicSky | null>(null);
  const starfieldRef = useRef<THREE.Points | null>(null);
  const plumeRef = useRef<ExhaustPlume | null>(null);
  const shockwaveRef = useRef<ShockwaveCone | null>(null);
  const reentryRef = useRef<ReentryGlow | null>(null);
  const ribbonRef = useRef<TrajectoryRibbon | null>(null);
  const detachedStagesRef = useRef<DetachedStage[]>([]);
  const prevStageRef = useRef<number>(activeStage);
  const prevAltitudeRef = useRef<number>(rocketAltitude);

  const telemetryRef = useRef({
    altitude: rocketAltitude,
    thrust,
    atmosphericPressure,
    atmosphericDensity,
    mach,
    dynamicPressure,
    stagnationTemperature
  });
  telemetryRef.current = {
    altitude: rocketAltitude,
    thrust,
    atmosphericPressure,
    atmosphericDensity,
    mach,
    dynamicPressure,
    stagnationTemperature
  };

  // Default to 'follow' so camera smoothly tracks rocket from liftoff while remaining mouse-orbitable
  const [cameraMode, setCameraMode] = useState<CameraMode>('follow');

  useEffect(() => {
    if (!containerRef.current || !canvasRef.current) return;

    const width = containerRef.current.clientWidth;
    const height = containerRef.current.clientHeight;
    const theme = BODY_VISUAL_THEMES[body] || BODY_VISUAL_THEMES.earth;

    // 1. Initialize SceneManager with body-matched fog & lighting
    const sm = new SceneManager({
      canvas: canvasRef.current,
      width,
      height
    });
    sm.setCameraMode('follow');
    sm.setBodyAtmosphere(body);
    sceneManagerRef.current = sm;

    // 2. Dynamic Sky Dome matched to active celestial body
    const sky = new DynamicSky(300_000, body);
    sm.scene.add(sky.mesh);
    skyRef.current = sky;

    // 3. Deep Space Starfield (immediately visible on airless bodies, fades in with altitude otherwise)
    const starfield = createStarfield(6000, 240_000);
    const isAirless = theme.karmanLine <= 10;
    (starfield.material as THREE.PointsMaterial).opacity = isAirless ? 0.95 : 0;
    starfield.visible = isAirless;
    sm.scene.add(starfield);
    starfieldRef.current = starfield;

    // 4. Launch Complex terrain adapted to celestial body
    const launchPad = createLaunchPad(body);
    sm.scene.add(launchPad);

    // 5. Planetary Globe (Earth, Moon, Mars, Venus, Titan, Mercury, Europa, Jupiter)
    const planetVisualRadius = 180_000;
    const planet = new CelestialBodyMesh({ body, radius: planetVisualRadius });
    planet.group.position.set(0, -planetVisualRadius - 1.5, 0);
    planet.group.visible = false;
    sm.scene.add(planet.group);
    planetRef.current = planet;

    // 6. Trajectory Ribbon (live flight path trail)
    const ribbon = new TrajectoryRibbon();
    sm.scene.add(ribbon.group);
    ribbonRef.current = ribbon;

    // 7. Build Procedural Rocket Mesh
    const rocket = buildProceduralRocketMesh(design);
    rocket.group.position.set(0, 4.0, 0);
    sm.scene.add(rocket.group);
    rocketMeshRef.current = rocket;

    // 8. Attach Exhaust Plume, Shockwave Cone, and Re-entry Glow to Rocket Group
    const plume = new ExhaustPlume({
      nozzleExitRadius: Math.max(0.4, rocket.maxRadius * 0.75),
      maxPlumeLength: Math.max(14, rocket.totalHeight * 0.65)
    });
    plume.group.position.set(0, rocket.exhaustOriginY, 0);
    rocket.group.add(plume.group);
    plumeRef.current = plume;

    const shockwave = new ShockwaveCone(rocket.maxRadius);
    shockwave.mesh.position.set(0, rocket.totalHeight * 0.78, 0);
    rocket.group.add(shockwave.mesh);
    shockwaveRef.current = shockwave;

    const reentry = new ReentryGlow(rocket.maxRadius);
    reentry.mesh.position.set(0, rocket.totalHeight * 0.92, 0);
    rocket.group.add(reentry.mesh);
    reentryRef.current = reentry;

    // Frame entire rocket + launch pad cleanly
    const initialTarget = new THREE.Vector3(0, rocket.totalHeight * 0.5 + 4.0, 0);
    sm.setTargetPosition(initialTarget);
    const frameRadius = Math.max(38, rocket.totalHeight * 1.85);
    sm.orbitRadius = frameRadius;
    sm.targetOrbitRadius = frameRadius;
    sm.orbitPhi = 1.28;
    sm.orbitTheta = 0.62;

    prevStageRef.current = activeStage;
    detachedStagesRef.current = [];

    // Hook render loop for smooth animations & effects
    sm.onRender((delta) => {
      planet.update(delta);
      const t = telemetryRef.current;

      // Update atmospheric fog, lighting & shadow state
      sm.updateAtmosphere(t.altitude);
      if (t.altitude < 1200) {
        sm.sunLight.position.set(180, 260 + t.altitude, 180);
        sm.sunLight.target.position.copy(rocket.group.position);
      }

      // Transition between local launch complex and curved planetary globe
      launchPad.visible = t.altitude < 45_000;
      planet.group.visible = t.altitude >= 8_000;
      if (planet.atmosphereMesh) {
        planet.atmosphereMesh.visible = t.altitude >= 12_000;
      }

      // Update sky gradient & starfield fade-in by altitude
      sky.update(t.altitude, rocket.group.position);
      starfield.position.copy(rocket.group.position);
      if (theme.karmanLine <= 10) {
        starfield.visible = true;
        (starfield.material as THREE.PointsMaterial).opacity = 0.95;
      } else {
        const starStart = theme.karmanLine * 0.16;
        starfield.visible = t.altitude > starStart;
        const starOpacity = Math.max(0, Math.min(0.95, (t.altitude - starStart) / (theme.karmanLine * 0.65)));
        (starfield.material as THREE.PointsMaterial).opacity = starOpacity;
      }

      // Update rocket exhaust plume
      const activeThrottle = t.thrust > 100 ? 1.0 : 0.0;
      plume.setVisible(activeThrottle > 0);
      plume.update(activeThrottle, t.atmosphericPressure, delta);

      // Update transonic shockwave & reentry glow
      shockwave.update(t.mach, t.dynamicPressure);
      reentry.update(t.stagnationTemperature, t.atmosphericDensity);

      // Animate tumbling separated stages
      const survivors: DetachedStage[] = [];
      for (const stage of detachedStagesRef.current) {
        stage.life += delta;
        stage.mesh.position.addScaledVector(stage.velocity, delta);
        stage.mesh.rotation.x += stage.spin.x * delta;
        stage.mesh.rotation.y += stage.spin.y * delta;
        stage.mesh.rotation.z += stage.spin.z * delta;
        stage.velocity.y -= 9.81 * delta;
        if (stage.life < 18) {
          survivors.push(stage);
        } else {
          sm.scene.remove(stage.mesh);
        }
      }
      detachedStagesRef.current = survivors;
    });

    sm.startRenderLoop();

    const handleResize = () => {
      if (!containerRef.current) return;
      sm.resize(containerRef.current.clientWidth, containerRef.current.clientHeight);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      sm.dispose();
    };
  }, [design, body]);

  // Spawn visual tumbling spent booster when activeStage increments
  useEffect(() => {
    const sm = sceneManagerRef.current;
    const rocket = rocketMeshRef.current;
    if (!sm || !rocket) return;

    if (activeStage > prevStageRef.current) {
      const booster = new THREE.Group();
      const stageLen = Math.max(6, rocket.totalHeight * 0.42);
      const radius = Math.max(0.8, rocket.maxRadius * 0.96);

      const tankGeo = new THREE.CylinderGeometry(radius, radius, stageLen, 24);
      const tankMat = new THREE.MeshStandardMaterial({ color: 0xdfe3e8, roughness: 0.35, metalness: 0.2 });
      const tank = new THREE.Mesh(tankGeo, tankMat);
      booster.add(tank);

      const skirtGeo = new THREE.CylinderGeometry(radius * 1.02, radius * 1.04, 1.4, 24);
      const skirtMat = new THREE.MeshStandardMaterial({ color: 0x1a1c22, roughness: 0.55, metalness: 0.4 });
      const skirt = new THREE.Mesh(skirtGeo, skirtMat);
      skirt.position.y = -stageLen * 0.5;
      booster.add(skirt);

      booster.position.copy(rocket.group.position);
      booster.position.y -= stageLen * 0.6;
      booster.rotation.copy(rocket.group.rotation);
      sm.scene.add(booster);

      detachedStagesRef.current.push({
        mesh: booster,
        velocity: new THREE.Vector3(-4, -18, 2),
        spin: new THREE.Vector3(0.5, 0.2, 0.65),
        life: 0
      });
    }

    prevStageRef.current = activeStage;
  }, [activeStage]);

  // Update rocket position, attitude, and live TrajectoryRibbon
  useEffect(() => {
    if (!rocketMeshRef.current || !sceneManagerRef.current) return;
    const rocket = rocketMeshRef.current;
    const sm = sceneManagerRef.current;

    // Detect simulation reset (altitude jumps back to ~0)
    if (rocketAltitude < 10 && prevAltitudeRef.current > 200) {
      ribbonRef.current?.reset();
      for (const stage of detachedStagesRef.current) {
        sm.scene.remove(stage.mesh);
      }
      detachedStagesRef.current = [];
      prevStageRef.current = activeStage;
    }
    prevAltitudeRef.current = rocketAltitude;

    const yPos = 4.0 + rocketAltitude;
    rocket.group.position.y = yPos;

    // Tilt rocket forward along gravity turn pitch
    const rad = Math.PI / 180.0;
    rocket.group.rotation.z = -rocketPitchDeg * rad;
    rocket.group.rotation.y = rocketYawDeg * rad;
    rocket.group.rotation.x = rocketRollDeg * rad;

    sm.setTargetPosition(new THREE.Vector3(0, yPos + rocket.totalHeight * 0.5, 0));
    if (rocketAltitude > 1) {
      ribbonRef.current?.pushHistoryPoint(new THREE.Vector3(0, yPos, 0));
    }
  }, [rocketAltitude, rocketPitchDeg, rocketYawDeg, rocketRollDeg, activeStage]);

  const handleCameraChange = (mode: CameraMode) => {
    setCameraMode(mode);
    sceneManagerRef.current?.setCameraMode(mode);
  };

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
      <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} />

      {/* Floating 3D Camera Overlay Toolbar */}
      <div
        style={{
          position: 'absolute',
          top: 76,
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          gap: 6,
          background: 'rgba(15, 15, 26, 0.75)',
          backdropFilter: 'blur(8px)',
          padding: '6px 8px',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--border)'
        }}
      >
        <button
          className={cameraMode === 'follow' ? 'btn-primary' : 'btn-ghost'}
          onClick={() => handleCameraChange('follow')}
          style={{ fontSize: 11, padding: '4px 10px' }}
        >
          Follow Rocket
        </button>
        <button
          className={cameraMode === 'orbit' ? 'btn-primary' : 'btn-ghost'}
          onClick={() => handleCameraChange('orbit')}
          style={{ fontSize: 11, padding: '4px 10px' }}
        >
          Orbit 360°
        </button>
        <button
          className={cameraMode === 'launchpad' ? 'btn-primary' : 'btn-ghost'}
          onClick={() => handleCameraChange('launchpad')}
          style={{ fontSize: 11, padding: '4px 10px' }}
        >
          Launch Pad
        </button>
      </div>
    </div>
  );
};
