import { describe, expect, it } from 'vitest';
import { ELIGIBILITY_ENTER_FRAMES, ELIGIBILITY_EXIT_FRAMES, MIN_VISIBILITY } from '../../src/config';
import { INITIAL_PLAYER_STATE, stepPlayer } from '../../src/core/player';
import type { PlayerState } from '../../src/core/player';
import type { Frame } from '../../src/core/types';
import { countFrames } from './replay';
import { bentArmsPerson, PHASE_A, PHASE_B, restFrames, sixSevenFrames, withVisibility } from './synthetic';

const FRAME_MS = 1000 / 30;
const hidden = (frame: Frame, names: Parameters<typeof withVisibility>[2]): Frame => ({
  t: frame.t,
  persons: frame.persons.map((p) => withVisibility(p, MIN_VISIBILITY - 0.1, names)),
});

describe('player: counting only while eligible', () => {
  it('does not count before becoming eligible', () => {
    let state: PlayerState = INITIAL_PLAYER_STATE;
    const poses = [PHASE_A, PHASE_B, PHASE_A, PHASE_B];
    for (let i = 0; i < ELIGIBILITY_ENTER_FRAMES - 1; i++) {
      state = stepPlayer(state, bentArmsPerson(...poses[i % 4]!), i * 300).state;
    }
    expect(state.eligibility.eligible).toBe(false);
    expect(state.cycle).toMatchObject({ count: 0, phase: null });
  });

  it('a player facing away (no face) counts 0', () => {
    const frames = sixSevenFrames({ cycles: 10, cyclesPerSecond: 2 }).map((f) =>
      hidden(f, ['nose', 'leftEye', 'rightEye']),
    );
    expect(countFrames(frames).count).toBe(0);
  });

  it('hips out of the picture count 0', () => {
    const frames = sixSevenFrames({ cycles: 10, cyclesPerSecond: 2 }).map((f) => hidden(f, ['leftHip', 'rightHip']));
    expect(countFrames(frames)).toMatchObject({ count: 0, ineligibleFrames: { hips: expect.any(Number) } });
  });

  it('losing eligibility mid-cycle drops the partial cycle and keeps the count', () => {
    const before = sixSevenFrames({ cycles: 5, cyclesPerSecond: 2 });
    // The movement keeps going while the player is out of the picture.
    const outStart = before[before.length - 1]!.t + FRAME_MS;
    const gone: Frame[] = Array.from({ length: ELIGIBILITY_EXIT_FRAMES + 5 }, (_, i) => ({
      t: outStart + i * FRAME_MS,
      persons: [],
    }));
    const after = sixSevenFrames({ cycles: 5, cyclesPerSecond: 2, start: outStart + 2000 });
    expect(countFrames([...before, ...gone, ...after]).count).toBe(10);
  });

  it('the partial cycle is lost: half a cycle, out, half a cycle does not add', () => {
    let state: PlayerState = INITIAL_PLAYER_STATE;
    let t = 0;
    const step = (frame: Frame) => {
      state = stepPlayer(state, frame.persons[0] ?? null, frame.t).state;
    };
    restFrames(0, 500).forEach(step);
    t = 500;
    for (const pose of [PHASE_A, PHASE_B]) {
      step({ t: (t += 300), persons: [bentArmsPerson(...pose)] });
    }
    expect(state.cycle.validSwitches).toBe(1);
    for (let i = 0; i < ELIGIBILITY_EXIT_FRAMES; i++) step({ t: (t += FRAME_MS), persons: [] });
    expect(state.eligibility.eligible).toBe(false);
    expect(state.cycle).toMatchObject({ count: 0, phase: null, validSwitches: 0 });
    // Coming back in phase A does not complete the old A → B → A.
    for (let i = 0; i < ELIGIBILITY_ENTER_FRAMES + 2; i++) {
      step({ t: (t += FRAME_MS), persons: [bentArmsPerson(...PHASE_A)] });
    }
    expect(state.cycle.count).toBe(0);
  });

  it('a short detector flicker does not interrupt the count', () => {
    const frames = sixSevenFrames({ cycles: 10, cyclesPerSecond: 2 }).map((f, i) =>
      i % 7 === 0 ? hidden(f, ['leftWrist']) : f,
    );
    expect(countFrames(frames).count).toBe(10);
  });
});
