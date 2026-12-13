import { describe, it, expect } from 'vitest';
import { evaluatePitchProgram, evaluateBurnSequence } from '../src/engine/guidance/FlightComputer';
import type { FlightProgram } from '../src/types/simulation';

describe('FlightComputer guidance & burn sequencer', () => {
  it('computes default auto gravity turn when program is null or auto mode', () => {
    expect(evaluatePitchProgram(null, 0, 0)).toBe(0);
    expect(evaluatePitchProgram(null, 10, 500)).toBe(0);
    const mid = evaluatePitchProgram(null, 60, 35500);
    expect(mid).toBeGreaterThan(55);
    expect(mid).toBeLessThan(65);
    expect(evaluatePitchProgram(null, 200, 80000)).toBe(85);
  });

  it('linearly interpolates custom altitude-triggered pitch waypoints', () => {
    const program: FlightProgram = {
      name: 'Custom Altitude Test',
      mode: 'custom_program',
      pitchProgram: [
        { id: 'w1', triggerType: 'altitude', triggerValue: 0, targetPitchDeg: 0 },
        { id: 'w2', triggerType: 'altitude', triggerValue: 10000, targetPitchDeg: 40 },
        { id: 'w3', triggerType: 'altitude', triggerValue: 50000, targetPitchDeg: 80 }
      ],
      burnSequence: []
    };

    expect(evaluatePitchProgram(program, 0, 0)).toBe(0);
    expect(evaluatePitchProgram(program, 0, 5000)).toBeCloseTo(20, 4);
    expect(evaluatePitchProgram(program, 0, 30000)).toBeCloseTo(60, 4);
    expect(evaluatePitchProgram(program, 0, 90000)).toBe(80);
  });

  it('linearly interpolates custom time-triggered pitch waypoints', () => {
    const program: FlightProgram = {
      name: 'Custom Time Test',
      mode: 'custom_program',
      pitchProgram: [
        { id: 'w1', triggerType: 'time', triggerValue: 10, targetPitchDeg: 5 },
        { id: 'w2', triggerType: 'time', triggerValue: 50, targetPitchDeg: 45 }
      ],
      burnSequence: []
    };

    expect(evaluatePitchProgram(program, 0, 0)).toBe(5);
    expect(evaluatePitchProgram(program, 30, 0)).toBeCloseTo(25, 4);
    expect(evaluatePitchProgram(program, 90, 0)).toBe(45);
  });

  it('fires burn sequence events exactly once and handles throttle/cutoff/ignite/stage', () => {
    const program: FlightProgram = {
      name: 'Burn Sequencer Test',
      mode: 'custom_program',
      pitchProgram: [],
      burnSequence: [
        { id: 'b1', name: 'Max-Q Bucket', triggerType: 'altitude', triggerValue: 10000, action: 'throttle', throttle: 0.7 },
        { id: 'b2', name: 'MECO', triggerType: 'time', triggerValue: 120, action: 'cutoff', throttle: 0 },
        { id: 'b3', name: 'Stage Sep', triggerType: 'time', triggerValue: 122, action: 'stage', throttle: 0 },
        { id: 'b4', name: 'Upper Ignite', triggerType: 'time', triggerValue: 124, action: 'ignite', throttle: 1.0 }
      ]
    };

    const fired = new Set<string>();

    const r0 = evaluateBurnSequence(program, 50, 5000, fired);
    expect(r0.triggeredEvents).toHaveLength(0);
    expect(r0.newThrottle).toBeNull();

    const r1 = evaluateBurnSequence(program, 60, 11000, fired);
    expect(r1.newThrottle).toBeCloseTo(0.7, 5);
    expect(r1.triggeredEvents[0].eventType).toBe('custom');

    // Should not re-fire b1
    const r1Repeat = evaluateBurnSequence(program, 65, 12000, fired);
    expect(r1Repeat.triggeredEvents).toHaveLength(0);

    // Cutoff, stage, ignite
    const r2 = evaluateBurnSequence(program, 125, 65000, fired);
    expect(r2.shouldStage).toBe(true);
    expect(r2.newThrottle).toBe(1.0);
    expect(r2.triggeredEvents.map((e) => e.eventType)).toEqual([
      'mainEngineCutoff',
      'stageSeparation',
      'secondStageIgnition'
    ]);
  });
});
