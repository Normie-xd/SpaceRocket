/**
 * Flight Computer Guidance & Burn Sequencer
 *
 * Pure, testable evaluation functions for programmable rocket flight profiles:
 * - Piecewise linear pitch waypoint interpolation (time- or altitude-triggered)
 * - Default automatic gravity turn fallback
 * - One-shot burn/staging event sequencing (throttle, cutoff, ignite, stage)
 */

import type { BurnSequenceEvent, FlightProgram } from '../../types/simulation';

export interface BurnCommandResult {
  newThrottle: number | null;
  shouldStage: boolean;
  triggeredEvents: Array<{
    event: BurnSequenceEvent;
    eventType: 'custom' | 'mainEngineCutoff' | 'secondStageIgnition' | 'stageSeparation';
    description: string;
  }>;
}

/**
 * Evaluate the target pitch angle (degrees from local vertical: 0 = up, 90 = horizontal).
 */
export function evaluatePitchProgram(
  program: FlightProgram | null,
  timeSec: number,
  altitudeMeters: number
): number {
  if (program && program.mode === 'custom_program' && program.pitchProgram.length > 0) {
    const wps = [...program.pitchProgram].sort((a, b) => a.triggerValue - b.triggerValue);
    const firstMetric = wps[0].triggerType === 'time' ? timeSec : altitudeMeters;

    if (firstMetric <= wps[0].triggerValue) {
      return wps[0].targetPitchDeg;
    }
    const lastWp = wps[wps.length - 1];
    const lastMetric = lastWp.triggerType === 'time' ? timeSec : altitudeMeters;
    if (lastMetric >= lastWp.triggerValue) {
      return lastWp.targetPitchDeg;
    }

    for (let i = 0; i < wps.length - 1; i++) {
      const w0 = wps[i];
      const w1 = wps[i + 1];
      const m0 = w0.triggerType === 'time' ? timeSec : altitudeMeters;
      if (m0 >= w0.triggerValue && m0 <= w1.triggerValue) {
        const span = Math.max(1e-6, w1.triggerValue - w0.triggerValue);
        const frac = (m0 - w0.triggerValue) / span;
        return w0.targetPitchDeg + frac * (w1.targetPitchDeg - w0.targetPitchDeg);
      }
    }
  }

  // Default automatic gravity turn: pitch over gently from 1 km to 70 km
  if (altitudeMeters > 1000 && altitudeMeters < 70_000) {
    const fraction = (altitudeMeters - 1000) / 69_000;
    return 85.0 * Math.sqrt(fraction);
  }
  if (altitudeMeters >= 70_000) {
    return 85.0;
  }
  return 0;
}

/**
 * Evaluate programmable burn sequence events and mark newly fired IDs in `firedIds`.
 */
export function evaluateBurnSequence(
  program: FlightProgram | null,
  timeSec: number,
  altitudeMeters: number,
  firedIds: Set<string>
): BurnCommandResult {
  const result: BurnCommandResult = {
    newThrottle: null,
    shouldStage: false,
    triggeredEvents: []
  };

  if (!program || program.mode !== 'custom_program') {
    return result;
  }

  for (const ev of program.burnSequence) {
    if (firedIds.has(ev.id)) continue;
    const metric = ev.triggerType === 'time' ? timeSec : altitudeMeters;
    if (metric < ev.triggerValue) continue;

    firedIds.add(ev.id);

    if (ev.action === 'throttle') {
      const clamped = Math.max(0, Math.min(1, ev.throttle));
      result.newThrottle = clamped;
      result.triggeredEvents.push({
        event: ev,
        eventType: 'custom',
        description: `Flight Computer: ${ev.name} (Throttle ${Math.round(clamped * 100)}%)`
      });
    } else if (ev.action === 'cutoff') {
      result.newThrottle = 0;
      result.triggeredEvents.push({
        event: ev,
        eventType: 'mainEngineCutoff',
        description: `Programmed Cutoff: ${ev.name}`
      });
    } else if (ev.action === 'ignite') {
      const clamped = Math.max(0.05, Math.min(1, ev.throttle || 1.0));
      result.newThrottle = clamped;
      result.triggeredEvents.push({
        event: ev,
        eventType: 'secondStageIgnition',
        description: `Programmed Ignition: ${ev.name}`
      });
    } else if (ev.action === 'stage') {
      result.shouldStage = true;
      result.triggeredEvents.push({
        event: ev,
        eventType: 'stageSeparation',
        description: `Programmed Stage Separation: ${ev.name}`
      });
    }
  }

  return result;
}
