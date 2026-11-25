import type { Frame, Keypoint, KeypointName, Person } from '../../src/core/types';

/** Synthetic player: shoulders 200 px apart at y=300, hips at y=600. */
export const SHOULDER_Y = 300;
const ELBOW_Y = 420;
const HIP_Y = 600;
/** Facing the camera, the mirrored image shows the left side of the body on the left. */
const LEFT_X = 540;
const RIGHT_X = 740;
export const SHOULDER_WIDTH = RIGHT_X - LEFT_X;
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
      leftEye: point(620, 185),
      rightEye: point(660, 185),
      leftShoulder: point(LEFT_X, SHOULDER_Y),
      rightShoulder: point(RIGHT_X, SHOULDER_Y),
      leftElbow: point(LEFT_X, ELBOW_Y),
      rightElbow: point(RIGHT_X, ELBOW_Y),
      leftWrist: point(LEFT_X - 40, leftWristY),
      rightWrist: point(RIGHT_X + 40, rightWristY),
      leftHip: point(LEFT_X + 20, HIP_Y),
      rightHip: point(RIGHT_X - 20, HIP_Y),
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
 * The real movement: 1 s standing still (so the player becomes eligible), then start with the
 * left hand up (phase A), alternate, and end back in A after `cycles` full cycles. Then 1 s at
 * rest. The movement starts at `start`.
 */
export function sixSevenFrames(options: SixSevenOptions): Frame[] {
  const { cycles, cyclesPerSecond, fps = 30, start = 1000, samplingOffset = 0 } = options;
  const frameMs = 1000 / fps;
  const leadIn = restFrames(start - 1000, 1000, fps);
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
  return [...leadIn, ...frames, ...restFrames(frames[frames.length - 1]!.t + frameMs, 1000, fps)];
}

/** A copy of `person` with every keypoint visibility multiplied, or only those listed. */
export function withVisibility(
  person: Person,
  visibility: number,
  names: readonly KeypointName[] = Object.keys(person.keypoints) as KeypointName[],
): Person {
  const keypoints = { ...person.keypoints };
  for (const name of names) keypoints[name] = { ...keypoints[name], visibility };
  return { keypoints };
}

/** A copy of `person` moved and scaled around the origin. */
export function transformed(person: Person, scale: number, dx = 0, dy = 0): Person {
  const keypoints = { ...person.keypoints };
  for (const name of Object.keys(keypoints) as KeypointName[]) {
    const point = keypoints[name];
    keypoints[name] = { ...point, x: point.x * scale + dx, y: point.y * scale + dy };
  }
  return { keypoints };
}

export function restFrames(start: number, durationMs: number, fps = 30): Frame[] {
  const frames: Frame[] = [];
  for (let t = start; t < start + durationMs; t += 1000 / fps) {
    frames.push({ t, persons: [restingPerson()] });
  }
  return frames;
}
