import type { Keypoint, Person } from './types';

export type Side = 'left' | 'right';

export function distance(a: Keypoint, b: Keypoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function midpoint(a: Keypoint, b: Keypoint): { x: number; y: number } {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export function shoulderWidth({ keypoints: k }: Person): number {
  return distance(k.leftShoulder, k.rightShoulder);
}

/** Angle at `vertex` between the segments to `a` and `b`, in degrees (0–180). */
export function angleAt(a: Keypoint, vertex: Keypoint, b: Keypoint): number {
  const ax = a.x - vertex.x;
  const ay = a.y - vertex.y;
  const bx = b.x - vertex.x;
  const by = b.y - vertex.y;
  const lengths = Math.hypot(ax, ay) * Math.hypot(bx, by);
  if (lengths === 0) return 0;
  const cos = Math.min(1, Math.max(-1, (ax * bx + ay * by) / lengths));
  return (Math.acos(cos) * 180) / Math.PI;
}

/** Shoulder–elbow–wrist angle of one arm. 180° is a straight arm. */
export function elbowAngle({ keypoints: k }: Person, side: Side): number {
  return side === 'left'
    ? angleAt(k.leftShoulder, k.leftElbow, k.leftWrist)
    : angleAt(k.rightShoulder, k.rightElbow, k.rightWrist);
}

/**
 * Six seven signal: d = (y right wrist − y left wrist) / shoulder width.
 * Positive when the left hand is higher. null when the shoulders overlap.
 */
export function wristSignal(person: Person): number | null {
  const width = shoulderWidth(person);
  if (width <= 0) return null;
  const k = person.keypoints;
  return (k.rightWrist.y - k.leftWrist.y) / width;
}
