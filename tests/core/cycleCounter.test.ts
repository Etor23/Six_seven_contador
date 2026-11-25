import { describe, expect, it } from 'vitest';
import { HALF_CYCLE_MAX_MS, HALF_CYCLE_MIN_MS } from '../../src/config';
import { INITIAL_CYCLE_STATE, resetCycle, stepCycle } from '../../src/core/cycleCounter';
import type { CycleEvent, CycleState } from '../../src/core/cycleCounter';
import type { Frame, Person } from '../../src/core/types';
import { countFrames } from './replay';
import {
  bentArmsPerson,
  PHASE_A,
  PHASE_B,
  restFrames,
  SHOULDER_WIDTH,
  SHOULDER_Y,
  sixSevenFrames,
  straightArmsPerson,
} from './synthetic';

const A = (): Person => bentArmsPerson(...PHASE_A);
const B = (): Person => bentArmsPerson(...PHASE_B);

type Step = readonly [Person, number];

/** Feeds [person, t] pairs and returns the final state. */
function run(steps: readonly Step[], from: CycleState = INITIAL_CYCLE_STATE): CycleState {
  return steps.reduce((state, [person, t]) => stepCycle(state, person, t).state, from);
}

describe('cycleCounter: synthetic movement', () => {
  it.each([
    [20, 1],
    [20, 2],
    [20, 3],
    [20, 5],
    [7, 0.6],
  ])('%i cycles at %f per second count exactly', (cycles, cyclesPerSecond) => {
    for (const samplingOffset of [0, 0.3, 0.7]) {
      const frames = sixSevenFrames({ cycles, cyclesPerSecond, samplingOffset });
      expect(countFrames(frames).count).toBe(cycles);
    }
  });

  it('also counts with a 15 fps camera', () => {
    expect(countFrames(sixSevenFrames({ cycles: 20, cyclesPerSecond: 3, fps: 15 })).count).toBe(20);
  });

  it('counts continuously, without going back to the neutral position', () => {
    const frames = sixSevenFrames({ cycles: 3, cyclesPerSecond: 2 });
    // At 2 per second the third cycle is completed only at the very end (1.5 s + a quarter).
    expect(countFrames(frames.filter((f) => f.t < 1000 + 1500)).count).toBe(2);
    expect(countFrames(frames).count).toBe(3);
  });

  it('straight arms count 0', () => {
    const frames: Frame[] = [];
    for (let i = 0; i < 300; i++) {
      frames.push({ t: i * 33.3, persons: [straightArmsPerson(0.6 * Math.sin(i * 0.6))] });
    }
    expect(countFrames(frames).count).toBe(0);
  });

  it('movement slower than HALF_CYCLE_MAX_MS per half counts 0', () => {
    const cyclesPerSecond = 1000 / (2 * (HALF_CYCLE_MAX_MS + 250));
    expect(countFrames(sixSevenFrames({ cycles: 10, cyclesPerSecond })).count).toBe(0);
  });

  it('hands higher than WRIST_ABOVE_SHOULDER_MAX do not count', () => {
    const high = SHOULDER_Y - SHOULDER_WIDTH; // a full shoulder width above the shoulders
    const up = bentArmsPerson(high, SHOULDER_Y);
    const down = bentArmsPerson(SHOULDER_Y, high);
    const steps = Array.from({ length: 10 }, (_, i): Step => [i % 2 ? down : up, i * 300]);
    expect(run(steps).count).toBe(0);
  });

  it('a person standing still counts 0', () => {
    expect(countFrames(restFrames(0, 5000)).count).toBe(0);
  });
});

describe('cycleCounter: state machine', () => {
  it('A → B → A is one six seven, and so is B → A → B', () => {
    expect(run([[A(), 0], [B(), 300], [A(), 600]]).count).toBe(1);
    expect(run([[B(), 0], [A(), 300], [B(), 600]]).count).toBe(1);
  });

  it('reports what each frame did', () => {
    let state = INITIAL_CYCLE_STATE;
    const steps: Step[] = [[A(), 0], [A(), 100], [B(), 300], [A(), 600]];
    const events = steps.map(([person, t]): CycleEvent | null => {
      const step = stepCycle(state, person, t);
      state = step.state;
      return step.event;
    });
    expect(events).toEqual(['enter', null, 'switch', 'count']);
  });

  it('the dead zone does not change the phase', () => {
    const middle = bentArmsPerson(470, 470 + 0.2 * SHOULDER_WIDTH);
    const state = run([[A(), 0], [middle, 200], [A(), 400]]);
    expect(state).toMatchObject({ phase: 'A', validSwitches: 0, lastSwitchT: 0 });
  });

  it('a switch faster than HALF_CYCLE_MIN_MS is ignored as noise', () => {
    const step = stepCycle(run([[A(), 0]]), B(), HALF_CYCLE_MIN_MS - 1);
    expect(step.event).toBe('rejectedTooFast');
    expect(step.state.phase).toBe('A');
  });

  it('a pause longer than HALF_CYCLE_MAX_MS starts a new cycle without adding', () => {
    const late = 300 + HALF_CYCLE_MAX_MS + 1;
    // A → B, pause, A: the partial cycle is lost and A starts a new one.
    const state = run([[A(), 0], [B(), 300], [A(), late]]);
    expect(state).toMatchObject({ count: 0, phase: 'A', validSwitches: 0 });
    expect(run([[B(), late + 300], [A(), late + 600]], state).count).toBe(1);
  });

  it('a frame that fails the filters is ignored and does not restart the cycle', () => {
    const state = run([[A(), 0], [B(), 300], [straightArmsPerson(0.6), 400], [A(), 600]]);
    expect(state.count).toBe(1);
  });

  it('only the raised arm needs a bent elbow', () => {
    const step = stepCycle(run([[A(), 0]]), B(), 300);
    expect(step.elbows.left).toBeGreaterThan(160); // lowered arm, almost straight
    expect(step.event).toBe('switch');
  });

  it('resetCycle drops the partial cycle and keeps the count', () => {
    const midCycle = run([[A(), 0], [B(), 300], [A(), 600], [B(), 900]]);
    expect(midCycle).toMatchObject({ count: 1, validSwitches: 1 });
    const reset = resetCycle(midCycle);
    expect(reset).toEqual({ count: 1, phase: null, validSwitches: 0, lastSwitchT: null });
    // After the reset a whole new cycle is needed.
    expect(run([[A(), 1200]], reset).count).toBe(1);
    expect(run([[A(), 1200], [B(), 1500], [A(), 1800]], reset).count).toBe(2);
  });
});
