/**
 * SpaceRocket Simulation Web Worker
 * 
 * Runs the 6-DOF physics simulation loop off the main UI/rendering thread:
 * - Computes real-time 6-DOF trajectory propagation
 * - Detects simulation milestones (Liftoff, Max-Q, MECO, Stage Separation, Karman line, Orbit Insertion)
 * - Emits TelemetryFrame objects to the renderer and UI stores
 */

import { Vector3D } from './math/Vector3D';
import { Quaternion } from './math/Quaternion';
import { step6DOF, type SixDOFState, type GuidanceCommand, type RocketPhysicalProperties } from './dynamics/SixDOF';
import { StagingController } from './propulsion/StagingController';
import { stateVectorsToKeplerian } from './dynamics/OrbitalMechanics';
import { computeISA } from './atmosphere/ISA';
import { computeEnginePerformance } from './propulsion/Engine';
import type { TelemetryFrame, SimulationEvent, FlightProgram } from '../types/simulation';
import type { RocketDesign } from '../types/rocket';
import { CELESTIAL_BODIES, type CelestialBody } from '../types/celestial';

export interface SimWorkerInitMessage {
  type: 'INIT';
  design: RocketDesign;
  body: CelestialBody;
  launchSiteLatitude: number;
  flightProgram?: FlightProgram;
}

export interface SimWorkerCommandMessage {
  type: 'START' | 'PAUSE' | 'RESUME' | 'RESET' | 'STAGE' | 'SET_TIMESCALE';
  timeScale?: number;
}

// Global worker simulation state
let isRunning = false;
let timeScale = 1;
let dt = 0.02; // 50 Hz physics integration step

let stagingController: StagingController | null = null;
let currentState: SixDOFState | null = null;
let rocketProps: RocketPhysicalProperties | null = null;
let celestialBody: CelestialBody = 'earth';
let activeFlightProgram: FlightProgram | null = null;
let commandedThrottle = 1.0;
let firedBurnEvents = new Set<string>();
let maxQDetected = false;
let maxQValue = 0;
let karmanLineCrossed = false;

function resetSim(
  design: RocketDesign,
  body: CelestialBody = 'earth',
  lat: number = 28.6,
  flightProgram?: FlightProgram
): void {
  celestialBody = body;
  activeFlightProgram = flightProgram || null;
  commandedThrottle = 1.0;
  firedBurnEvents = new Set<string>();
  stagingController = new StagingController(design);
  maxQDetected = false;
  maxQValue = 0;
  karmanLineCrossed = false;

  // Approximate physical properties from design
  let totalMass = 0;
  let totalLength = 0;
  let maxDiameter = 1.0;

  for (const comp of design.components) {
    const p = comp.parameters as any;
    if (p.length) totalLength += p.length;
    if (p.outerDiameter) maxDiameter = Math.max(maxDiameter, p.outerDiameter);
    if (p.baseDiameter) maxDiameter = Math.max(maxDiameter, p.baseDiameter);
    if (p.mass) totalMass += p.mass;
    if (p.structuralMass) totalMass += p.structuralMass;
    if (p.propellantMass) totalMass += p.propellantMass;
    if (p.oxidiserMass) totalMass += p.oxidiserMass;
  }

  const radius = maxDiameter * 0.5;
  const refArea = Math.PI * radius * radius;

  // Moment of inertia for solid/hollow cylinder approximation
  // I_pitch = (1/12) * m * (3*r^2 + L^2)
  const I_pitch = (1.0 / 12.0) * totalMass * (3.0 * radius * radius + totalLength * totalLength);
  const I_roll = 0.5 * totalMass * radius * radius;

  rocketProps = {
    length: Math.max(5.0, totalLength),
    diameter: maxDiameter,
    dryMass: totalMass * 0.15, // Default ~15% dry mass fraction
    referenceArea: refArea,
    baseCd: 0.25,
    centerOfMass: totalLength * 0.55,
    centerOfPressure: totalLength * 0.65,
    momentOfInertiaPitch: Math.max(100, I_pitch),
    momentOfInertiaRoll: Math.max(50, I_roll)
  };

  // Launch pad position in ECI (equatorial plane for clean local-vertical alignment)
  const bodyData = CELESTIAL_BODIES[body] || CELESTIAL_BODIES.earth;
  const latRad = (lat * Math.PI) / 180.0;
  const r0 = bodyData.radius;
  const initialPos = new Vector3D(r0, 0, 0);

  // Initial surface velocity due to celestial body rotation at launch latitude
  const omega = bodyData.rotationPeriod !== 0 ? (2 * Math.PI) / bodyData.rotationPeriod : 0;
  const vRot = omega * r0 * Math.cos(latRad);
  const initialVel = new Vector3D(0, vRot, 0);

  // Initial attitude: pointing straight up along +X (local vertical)
  const initialAtt = Quaternion.identity();

  currentState = {
    time: 0,
    position: initialPos,
    velocity: initialVel,
    attitude: initialAtt,
    angularVelocity: new Vector3D(0, 0, 0),
    mass: totalMass,
    thrust: 0,
    drag: 0,
    dynamicPressure: 0,
    mach: 0,
    altitude: 0,
    downrange: 0
  };
}

function physicsStep(): void {
  if (!currentState || !rocketProps || !stagingController) return;

  // Evaluate Programmable Burn Sequence Events
  if (activeFlightProgram && activeFlightProgram.mode === 'custom_program') {
    for (const ev of activeFlightProgram.burnSequence) {
      if (firedBurnEvents.has(ev.id)) continue;
      const metric = ev.triggerType === 'time' ? currentState.time : currentState.altitude;
      if (metric >= ev.triggerValue) {
        firedBurnEvents.add(ev.id);
        if (ev.action === 'throttle') {
          commandedThrottle = Math.max(0, Math.min(1, ev.throttle));
          emitEvent('custom', currentState.altitude, `Flight Computer: ${ev.name} (Throttle ${Math.round(commandedThrottle * 100)}%)`);
        } else if (ev.action === 'cutoff') {
          commandedThrottle = 0;
          emitEvent('mainEngineCutoff', currentState.altitude, `Programmed Cutoff: ${ev.name}`);
        } else if (ev.action === 'ignite') {
          commandedThrottle = Math.max(0.05, Math.min(1, ev.throttle || 1.0));
          emitEvent('secondStageIgnition', currentState.altitude, `Programmed Ignition: ${ev.name}`);
        } else if (ev.action === 'stage') {
          if (stagingController.activeStageIndex < stagingController.stages.length - 1) {
            const shedMass = stagingController.separateStage();
            currentState.mass = Math.max(rocketProps.dryMass, currentState.mass - shedMass);
            emitEvent('stageSeparation', currentState.altitude, `Programmed Stage Separation: ${ev.name}`);
          }
        }
      }
    }
  }

  const stage = stagingController.getActiveStage();
  let thrustVac = 0;
  let massFlow = 0;

  if (stage && stage.isIgnited && !stage.isSpent && commandedThrottle > 0) {
    for (const eng of stage.engines) {
      const perf = computeEnginePerformance(eng.parameters, 0, commandedThrottle);
      thrustVac += perf.thrust;
      massFlow += perf.massFlowRate;
    }
  }

  // Guidance: Custom Programmable Pitch Curve OR Auto Gravity Turn
  let targetPitch = 0;
  const alt = currentState.altitude;

  if (activeFlightProgram && activeFlightProgram.mode === 'custom_program' && activeFlightProgram.pitchProgram.length > 0) {
    const wps = [...activeFlightProgram.pitchProgram].sort((a, b) => a.triggerValue - b.triggerValue);
    const firstMetric = wps[0].triggerType === 'time' ? currentState.time : alt;
    if (firstMetric <= wps[0].triggerValue) {
      targetPitch = wps[0].targetPitchDeg;
    } else if (firstMetric >= wps[wps.length - 1].triggerValue) {
      targetPitch = wps[wps.length - 1].targetPitchDeg;
    } else {
      for (let i = 0; i < wps.length - 1; i++) {
        const w0 = wps[i];
        const w1 = wps[i + 1];
        const m0 = w0.triggerType === 'time' ? currentState.time : alt;
        if (m0 >= w0.triggerValue && m0 <= w1.triggerValue) {
          const span = Math.max(1e-6, w1.triggerValue - w0.triggerValue);
          const frac = (m0 - w0.triggerValue) / span;
          targetPitch = w0.targetPitchDeg + frac * (w1.targetPitchDeg - w0.targetPitchDeg);
          break;
        }
      }
    }
  } else {
    // Default Auto Gravity Turn: pitch over gently between 1 km and 70 km
    if (alt > 1000 && alt < 70000) {
      const fraction = (alt - 1000) / 69000;
      targetPitch = 85.0 * Math.sqrt(fraction);
    } else if (alt >= 70000) {
      targetPitch = 85.0;
    }
  }

  const guidance: GuidanceCommand = {
    throttle: stage?.isSpent ? 0.0 : commandedThrottle,
    gimbalPitchDeg: 0,
    gimbalYawDeg: 0,
    targetPitchDeg: targetPitch
  };

  // Propagate 6-DOF
  currentState = step6DOF(
    currentState,
    rocketProps,
    thrustVac,
    massFlow,
    guidance,
    dt,
    celestialBody
  );

  // Consume propellant and auto-stage on burnout
  if (massFlow > 0) {
    const hasFuel = stagingController.consumePropellant(massFlow * dt);
    if (!hasFuel) {
      emitEvent('mainEngineCutoff', currentState.altitude, 'Main Engine Cut-Off (MECO)');
      // Auto-stage if upper stage exists
      if (stagingController.activeStageIndex < stagingController.stages.length - 1) {
        const shedMass = stagingController.separateStage();
        currentState.mass = Math.max(rocketProps.dryMass, currentState.mass - shedMass);
        emitEvent('stageSeparation', currentState.altitude, `Stage ${stagingController.activeStageIndex} Separated & Next Stage Ignited`);
      }
    }
  }

  // Check Max-Q
  if (currentState.dynamicPressure > maxQValue) {
    maxQValue = currentState.dynamicPressure;
  } else if (!maxQDetected && maxQValue > 5000 && currentState.dynamicPressure < maxQValue * 0.95) {
    maxQDetected = true;
    emitEvent('maxQ', currentState.altitude, `Max-Q reached: ${(maxQValue / 1000).toFixed(1)} kPa`);
  }

  // Check Karman Line
  if (!karmanLineCrossed && currentState.altitude >= 100_000) {
    karmanLineCrossed = true;
    emitEvent('atmosphericExit', currentState.altitude, 'Crossed Karman Line (100 km) — Edge of Space');
  }

  // Check Fairing Jettison
  const fairingShed = stagingController.checkFairingJettison(currentState.altitude);
  if (fairingShed > 0) {
    currentState.mass = Math.max(rocketProps.dryMass, currentState.mass - fairingShed);
    emitEvent('fairingJettison', currentState.altitude, 'Payload Fairing Jettisoned');
  }

  // Build Telemetry Frame
  const kepler = stateVectorsToKeplerian(currentState.position, currentState.velocity, celestialBody);
  const atmo = computeISA(currentState.altitude);

  // Compute local vertical pitch angle (0 deg = straight up, 90 deg = horizontal)
  const upVec = currentState.position.normalize();
  const forwardVec = currentState.attitude.rotateVector(new Vector3D(1, 0, 0)).normalize();
  const localPitchDeg = Math.acos(Math.max(-1, Math.min(1, upVec.dot(forwardVec)))) * (180 / Math.PI);

  // Surface-relative speed (subtracting Earth's rotational velocity)
  const vAtmo = new Vector3D(-7.292115e-5 * currentState.position.y, 7.292115e-5 * currentState.position.x, 0);
  const surfaceSpeed = currentState.velocity.subtract(vAtmo).magnitude();

  const frame: TelemetryFrame = {
    timestamp: currentState.time,
    positionX: currentState.position.x,
    positionY: currentState.position.y,
    positionZ: currentState.position.z,
    velocityX: currentState.velocity.x,
    velocityY: currentState.velocity.y,
    velocityZ: currentState.velocity.z,
    altitude: currentState.altitude,
    speed: currentState.velocity.magnitude(),
    surfaceSpeed,
    mach: currentState.mach,
    dynamicPressure: currentState.dynamicPressure,
    acceleration: currentState.thrust / Math.max(1, currentState.mass),
    gForce: (currentState.thrust / Math.max(1, currentState.mass)) / 9.80665,
    axialAcceleration: currentState.thrust / Math.max(1, currentState.mass),
    thrust: currentState.thrust,
    massFlowRate: massFlow,
    isp: stage?.engines[0]?.parameters.ispVacuum || 300,
    totalMass: currentState.mass,
    propellantMass: stage ? stage.currentPropellantMass : 0,
    dryMass: rocketProps.dryMass,
    pitch: localPitchDeg,
    yaw: 0,
    roll: 0,
    angleOfAttack: 0,
    downrange: currentState.downrange,
    flightPathAngle: 90.0 - localPitchDeg,
    atmosphericPressure: atmo.pressure,
    atmosphericDensity: atmo.density,
    temperature: atmo.temperature,
    stagnationTemperature: atmo.temperature,
    heatFlux: 0,
    activeStage: stagingController.activeStageIndex,
    orbitalAltitude: kepler.isOrbital ? (kepler.periapsisAltitude + kepler.apoapsisAltitude) * 0.5 : null,
    periapsis: kepler.periapsisAltitude,
    apoapsis: kepler.apoapsisAltitude,
    orbitalVelocity: kepler.isOrbital ? currentState.velocity.magnitude() : null,
    eccentricity: kepler.eccentricity,
    inclination: kepler.inclination
  };

  self.postMessage({ type: 'TELEMETRY', frame });
}

function emitEvent(type: any, altitude: number, description: string): void {
  const event: SimulationEvent = {
    id: crypto.randomUUID(),
    type,
    timestamp: currentState?.time || 0,
    altitude,
    description
  };
  self.postMessage({ type: 'EVENT', event });
}

// Worker message dispatcher
self.onmessage = (e: MessageEvent) => {
  const msg = e.data;
  switch (msg.type) {
    case 'INIT':
      resetSim(msg.design, msg.body, msg.launchSiteLatitude, msg.flightProgram);
      break;
    case 'START':
      isRunning = true;
      runLoop();
      break;
    case 'PAUSE':
      isRunning = false;
      break;
    case 'STAGE':
      if (stagingController && currentState) {
        const shedMass = stagingController.separateStage();
        currentState.mass = Math.max(10, currentState.mass - shedMass);
        emitEvent('stageSeparation', currentState.altitude, `Stage ${stagingController.activeStageIndex} Separated`);
      }
      break;
    case 'SET_TIMESCALE':
      timeScale = msg.timeScale || 1;
      break;
    case 'RESET':
      isRunning = false;
      break;
  }
};

function runLoop(): void {
  if (!isRunning) return;

  // Number of sub-steps based on timeScale
  const stepsToExecute = Math.min(32, Math.round(timeScale));
  for (let i = 0; i < stepsToExecute; i++) {
    physicsStep();
  }

  setTimeout(runLoop, 20); // ~50 fps message rate
}
