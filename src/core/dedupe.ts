import { DUPLICATE_MAX_DISTANCE } from '../config';
import { midpoint, shoulderWidth } from './geometry';
import { KEYPOINT_NAMES } from './types';
import type { Person } from './types';

/** Lowest visibility among the keypoints the app uses. */
export function minVisibility({ keypoints }: Person): number {
  return Math.min(...KEYPOINT_NAMES.map((name) => keypoints[name].visibility));
}

/** True when two poses are the same person detected twice (D14). */
export function isDuplicate(a: Person, b: Person): boolean {
  const centerA = midpoint(a.keypoints.leftShoulder, a.keypoints.rightShoulder);
  const centerB = midpoint(b.keypoints.leftShoulder, b.keypoints.rightShoulder);
  const gap = Math.hypot(centerA.x - centerB.x, centerA.y - centerB.y);
  return gap < DUPLICATE_MAX_DISTANCE * Math.max(shoulderWidth(a), shoulderWidth(b));
}

/** Merges duplicated poses, keeping the most visible one of each group. */
export function dedupe(persons: readonly Person[]): Person[] {
  const byVisibility = [...persons].sort((a, b) => minVisibility(b) - minVisibility(a));
  const kept: Person[] = [];
  for (const person of byVisibility) {
    if (!kept.some((other) => isDuplicate(person, other))) kept.push(person);
  }
  // Keep the detector order for whoever survives.
  return persons.filter((person) => kept.includes(person));
}
