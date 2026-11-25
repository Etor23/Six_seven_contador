import { ELIGIBILITY_ENTER_FRAMES, ELIGIBILITY_EXIT_FRAMES, MIN_VISIBILITY } from '../config';
import type { KeypointName, Person } from './types';

/** Why a player cannot count right now. */
export type IneligibleReason = 'absent' | 'face' | 'shoulders' | 'hips' | 'arms';

/** Checked in this order; the first group that fails is the reason shown. */
const REQUIRED: readonly (readonly [IneligibleReason, readonly KeypointName[]])[] = [
  ['face', ['nose', 'leftEye', 'rightEye']],
  ['shoulders', ['leftShoulder', 'rightShoulder']],
  ['hips', ['leftHip', 'rightHip']],
  ['arms', ['leftElbow', 'rightElbow', 'leftWrist', 'rightWrist']],
];

/** Instant check of SPEC §3, without the frame margin. null when the person meets it. */
export function eligibilityIssue(person: Person | null): IneligibleReason | null {
  if (!person) return 'absent';
  for (const [reason, names] of REQUIRED) {
    if (names.some((name) => person.keypoints[name].visibility < MIN_VISIBILITY)) return reason;
  }
  return null;
}

export interface EligibilityState {
  eligible: boolean;
  /** Consecutive frames meeting the requirements. */
  eligibleStreak: number;
  /** Consecutive frames failing them. */
  ineligibleStreak: number;
  /** What fails in the current frame, or null. */
  reason: IneligibleReason | null;
}

export const INITIAL_ELIGIBILITY: EligibilityState = {
  eligible: false,
  eligibleStreak: 0,
  ineligibleStreak: 0,
  reason: 'absent',
};

/**
 * Frame margin: becomes eligible after ELIGIBILITY_ENTER_FRAMES good frames in a row and stops
 * after ELIGIBILITY_EXIT_FRAMES bad ones, so detector flickers do not toggle it.
 */
export function stepEligibility(
  state: EligibilityState,
  issue: IneligibleReason | null,
): EligibilityState {
  if (issue === null) {
    const eligibleStreak = state.eligibleStreak + 1;
    return {
      eligible: state.eligible || eligibleStreak >= ELIGIBILITY_ENTER_FRAMES,
      eligibleStreak,
      ineligibleStreak: 0,
      reason: null,
    };
  }
  const ineligibleStreak = state.ineligibleStreak + 1;
  return {
    eligible: state.eligible && ineligibleStreak < ELIGIBILITY_EXIT_FRAMES,
    eligibleStreak: 0,
    ineligibleStreak,
    reason: issue,
  };
}
