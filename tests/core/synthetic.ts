import type { Frame, Keypoint, Person } from '../../src/core/types';

/** Synthetic player: shoulders 200 px apart at y=300, hips at y=600. */
export const SHOULDER_Y = 300;
const ELBOW_Y = 420;
const HIP_Y = 600;
/** In the mirrored image the left side of the body is on the right of the screen. */
const LEFT_X = 740;
const RIGHT_X = 540;
export const SHOULDER_WIDTH = LEFT_X - RIGHT_X;
/** Wrist height halfway between its extremes, and how far it moves up and down. */
const WRIST_REST_Y = 470;
const WRIST_AMPLITUDE = 90;

/** Wrist heights as [leftY, rightY] at the top of each phase. */
export const PHASE_A: readonly [number, number] = [
  WRIST_REST_Y - WRIST_AMPLITUDE,
  WRIST_REST_Y + WRIST_AMPLITUDE,
];
export const PHASE_B: readonly [number, number] = [
  WRIST_REST_Y + WRIST_AMPLITUDE,
  WRIST_REST_Y - WRIST_AMPLITUDE,
];

const point = (x: number, y: number): Keypoint => ({ x, y, visibility: 0.99 });

/**
 * Bent-arm pose: elbows under the shoulders, forearms forward. A wrist above its elbow gives a
 * bent elbow (~45°); below it, an almost straight arm (~165°), as in the real gesture.
 */
export function bentArmsPerson(leftWristY: number, rightWristY: number): Person {
  return {
    keypoints: {
      nose: point(640, 200),
      leftEye: point(660, 185),
      rightEye: point(620, 185),
      leftShoulder: point(LEFT_X, SHOULDER_Y),
      rightShoulder: point(RIGHT_X, SHOULDER_Y),
      leftElbow: point(LEFT_X, ELBOW_Y),
      rightElbow: point(RIGHT_X, ELBOW_Y),
      leftWrist: point(LEFT_X + 40, leftWristY),
      rightWrist: point(RIGHT_X - 40, rightWristY),
      leftHip: point(LEFT_X - 20, HIP_Y),
      rightHip: point(RIGHT_X + 20, HIP_Y),
    },
  };
}

/** Straight arms swinging alternately forward and back: the elbow stays on the shoulder–wrist line. */
export function straightArmsPerson(swing: number): Person {
  const arm = (shoulderX: number, angle: number): { elbow: Keypoint; wrist: Keypoint } => ({
    elbow: point(shoulderX + 120 * Math.sin(angle), SHOULDER_Y + 120 * Math.cos(angle)),
    wrist: point(shoulderX + 240 * Math.sin(angle), SHOULDER_Y + 240 * Math.cos(angle)),
  });
  const left = arm(LEFT_X, swing);
  const right = arm(RIGHT_X, -swing);
  const base = restingPerson();
  return {
    keypoints: {
      ...base.keypoints,
      leftElbow: left.elbow,
      leftWrist: left.wrist,
      rightElbow: right.elbow,
      rightWrist: right.wrist,
    },
  };
}

/** Both hands at the same height: d = 0. */
export function restingPerson(): Person {
  return bentArmsPerson(WRIST_REST_Y, WRIST_REST_Y);
}

export interface SixSevenOptions {
  cycles: number;
  cyclesPerSecond: number;
  fps?: number;
  /** Time of the first frame, ms. */
  start?: number;
  /** Shifts the sampling instants, as a fraction of a frame (0–1). */
  samplingOffset?: number;
}

/**
 * The real movement: start with the left hand up (phase A), alternate, and end back in A
 * after `cycles` full cycles. Then 1 s at rest.
 */
export function sixSevenFrames(options: SixSevenOptions): Frame[] {
  const { cycles, cyclesPerSecond, fps = 30, start = 1000, samplingOffset = 0 } = options;
  const frameMs = 1000 / fps;
  // N full periods plus a quarter, to come back to the top of phase A.
  const duration = ((cycles + 0.25) * 1000) / cyclesPerSecond;
  const frames: Frame[] = [];
  for (let elapsed = samplingOffset * frameMs; elapsed <= duration; elapsed += frameMs) {
    const s = Math.sin(2 * Math.PI * cyclesPerSecond * (elapsed / 1000));
    // s > 0: left hand up (smaller y).
    const person = bentArmsPerson(
      WRIST_REST_Y - WRIST_AMPLITUDE * s,
      WRIST_REST_Y + WRIST_AMPLITUDE * s,
    );
    frames.push({ t: start + elapsed, persons: [person] });
  }
  return [...frames, ...restFrames(frames[frames.length - 1]!.t + frameMs, 1000, fps)];
}

export function restFrames(start: number, durationMs: number, fps = 30): Frame[] {
  const frames: Frame[] = [];
  for (let t = start; t < start + durationMs; t += 1000 / fps) {
    frames.push({ t, persons: [restingPerson()] });
  }
  return frames;
}
