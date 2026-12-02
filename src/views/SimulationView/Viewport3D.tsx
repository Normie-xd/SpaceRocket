import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { SceneManager, type CameraMode } from '../../scene/SceneManager';
import { createStarfield } from '../../scene/bodies/Starfield';
import { EarthMesh } from '../../scene/bodies/Earth';
import { createLaunchPad } from '../../scene/environment/LaunchPad';
import { DynamicSky } from '../../scene/environment/DynamicSky';
import { buildProceduralRocketMesh, type RocketMeshResult } from '../../scene/rocket/ProceduralRocketMesh';
import { ExhaustPlume } from '../../scene/effects/ExhaustPlume';
import { ShockwaveCone } from '../../scene/effects/ShockwaveCone';
import { ReentryGlow } from '../../scene/effects/ReentryGlow';
import type { RocketDesign } from '../../types/rocket';

interface Viewport3DProps {
  design: RocketDesign;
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
  const earthRef = useRef<EarthMesh | null>(null);
  const skyRef = useRef<DynamicSky | null>(null);
  const starfieldRef = useRef<THREE.Points | null>(null);
  const plumeRef = useRef<ExhaustPlume | null>(null);
  const shockwaveRef = useRef<ShockwaveCone | null>(null);
  const reentryRef = useRef<ReentryGlow | null>(null);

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

    // 1. Initialize SceneManager
    const sm = new SceneManager({
      canvas: canvasRef.current,
      width,
      height
    });
    sm.setCameraMode('follow');
    sceneManagerRef.current = sm;

    // 2. Dynamic Daytime -> Space Sky Dome
    const sky = new DynamicSky(300_000);
    sm.scene.add(sky.mesh);
    skyRef.current = sky;

    // 3. Deep Space Starfield (hidden at sea level, fades in above 12 km)
    const starfield = createStarfield(6000, 240_000);
    (starfield.material as THREE.PointsMaterial).opacity = 0;
    starfield.visible = false;
    sm.scene.add(starfield);
    starfieldRef.current = starfield;

    // 4. Coastal Launch Complex at ground level (Y = 0)
    const launchPad = createLaunchPad();
    sm.scene.add(launchPad);

    // 5. Planetary Earth Globe (visible as rocket climbs into upper atmosphere / orbit)
    const earthVisualRadius = 180_000;
    const earth = new EarthMesh({ radius: earthVisualRadius });
    earth.group.position.set(0, -earthVisualRadius - 1.5, 0);
    earth.group.visible = false;
    sm.scene.add(earth.group);
    earthRef.current = earth;

    // 6. Build Procedural Rocket Mesh
    const rocket = buildProceduralRocketMesh(design);
    rocket.group.position.set(0, 4.0, 0);
    sm.scene.add(rocket.group);
    rocketMeshRef.current = rocket;

    // 7. Attach Exhaust Plume, Shockwave Cone, and Re-entry Glow to Rocket Group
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

    // Hook render loop for smooth animations & effects
    sm.onRender((delta) => {
      earth.update(delta);
      const t = telemetryRef.current;

      // Update atmospheric fog, lighting & shadow state
      sm.updateAtmosphere(t.altitude);
      if (t.altitude < 1200) {
        sm.sunLight.position.set(180, 260 + t.altitude, 180);
        sm.sunLight.target.position.copy(rocket.group.position);
      }

      // Transition between local launch complex and orbital Earth globe
      launchPad.visible = t.altitude < 45_000;
      earth.group.visible = t.altitude >= 8_000;
      earth.atmosphereMesh.visible = t.altitude >= 15_000;

      // Update sky gradient & starfield fade-in by altitude
      sky.update(t.altitude, rocket.group.position);
      starfield.position.copy(rocket.group.position);
      starfield.visible = t.altitude > 12_000;
      const starOpacity = Math.max(0, Math.min(0.95, (t.altitude - 12_000) / 48_000));
      (starfield.material as THREE.PointsMaterial).opacity = starOpacity;

      // Update rocket exhaust plume
      const activeThrottle = t.thrust > 100 ? 1.0 : 0.0;
      plume.setVisible(activeThrottle > 0);
      plume.update(activeThrottle, t.atmosphericPressure, delta);

      // Update transonic shockwave & reentry glow
      shockwave.update(t.mach, t.dynamicPressure);
      reentry.update(t.stagnationTemperature, t.atmosphericDensity);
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
  }, [design]);

  // Update rocket position and attitude from live simulation telemetry
  useEffect(() => {
    if (!rocketMeshRef.current || !sceneManagerRef.current) return;
    const rocket = rocketMeshRef.current;
    const sm = sceneManagerRef.current;

    const yPos = 4.0 + rocketAltitude;
    rocket.group.position.y = yPos;

    // Tilt rocket forward along gravity turn pitch
    const rad = Math.PI / 180.0;
    rocket.group.rotation.z = -rocketPitchDeg * rad;
    rocket.group.rotation.y = rocketYawDeg * rad;
    rocket.group.rotation.x = rocketRollDeg * rad;

    sm.setTargetPosition(new THREE.Vector3(0, yPos + rocket.totalHeight * 0.5, 0));
  }, [rocketAltitude, rocketPitchDeg, rocketYawDeg, rocketRollDeg]);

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
