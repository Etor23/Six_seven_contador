import {
  ELBOW_ANGLE_MAX,
  ELBOW_ANGLE_MIN,
  HALF_CYCLE_MAX_MS,
  HALF_CYCLE_MIN_MS,
  HALF_THRESHOLD,
  WRIST_ABOVE_SHOULDER_MAX,
} from '../config';
import { elbowAngle, shoulderWidth, wristSignal } from './geometry';
import type { Person } from './types';

/** A: left hand up (d > +threshold). B: right hand up (d < −threshold). */
export type Phase = 'A' | 'B';

export interface CycleState {
  /** Six sevens counted so far. */
  count: number;
  /** Last valid phase. */
  phase: Phase | null;
  /** Valid switches in the current cycle (0 or 1). */
  validSwitches: 0 | 1;
  /** Time of the last valid switch, or of entering the first phase. */
  lastSwitchT: number | null;
}

/** What a frame did to the cycle; null when it did not try to change the phase. */
export type CycleEvent =
  | 'enter' // first phase of a new cycle
  | 'switch' // first half of the cycle
  | 'count' // second half: one more six seven
  | 'restart' // switch after too long: starts a new cycle without adding
  | 'rejectedElbow'
  | 'rejectedBand'
  | 'rejectedTooFast';

export interface CycleStep {
  state: CycleState;
  event: CycleEvent | null;
  d: number | null;
  zone: Phase | null;
  elbows: { left: number; right: number };
}

export const INITIAL_CYCLE_STATE: CycleState = {
  count: 0,
  phase: null,
  validSwitches: 0,
  lastSwitchT: null,
};

/** Drops the partial cycle and keeps the count (loss of eligibility, frozen game). */
export function resetCycle(state: CycleState): CycleState {
  return { ...INITIAL_CYCLE_STATE, count: state.count };
}

/** Advances the six seven state machine with one frame of one person (SPEC §4). */
export function stepCycle(state: CycleState, person: Person, t: number): CycleStep {
  const d = wristSignal(person);
  const zone = zoneOf(d);
  const elbows = { left: elbowAngle(person, 'left'), right: elbowAngle(person, 'right') };
  const result = (next: CycleState, event: CycleEvent | null): CycleStep => ({
    state: next,
    event,
    d,
    zone,
    elbows,
  });

  // Dead zone, or still in the same phase: nothing to validate.
  if (zone === null || zone === state.phase) return result(state, null);

  // Filters 1 and 2. A failing frame is ignored; it does not restart the cycle.
  const raisedElbow = zone === 'A' ? elbows.left : elbows.right;
  if (raisedElbow < ELBOW_ANGLE_MIN || raisedElbow > ELBOW_ANGLE_MAX) {
    return result(state, 'rejectedElbow');
  }
  if (!wristsInBand(person)) return result(state, 'rejectedBand');

  if (state.phase === null || state.lastSwitchT === null) {
    return result({ ...state, phase: zone, validSwitches: 0, lastSwitchT: t }, 'enter');
  }

  // Filter 3: duration of the half cycle.
  const elapsed = t - state.lastSwitchT;
  if (elapsed < HALF_CYCLE_MIN_MS) return result(state, 'rejectedTooFast');
  if (elapsed > HALF_CYCLE_MAX_MS) {
    return result({ ...state, phase: zone, validSwitches: 0, lastSwitchT: t }, 'restart');
  }
  if (state.validSwitches === 0) {
    return result({ ...state, phase: zone, validSwitches: 1, lastSwitchT: t }, 'switch');
  }
  return result(
    { count: state.count + 1, phase: zone, validSwitches: 0, lastSwitchT: t },
    'count',
  );
}

function zoneOf(d: number | null): Phase | null {
  if (d === null) return null;
  if (d > HALF_THRESHOLD) return 'A';
  if (d < -HALF_THRESHOLD) return 'B';
  return null;
}

/** Both wrists between hip height and WRIST_ABOVE_SHOULDER_MAX above the shoulders. */
function wristsInBand(person: Person): boolean {
  const k = person.keypoints;
  const hipY = (k.leftHip.y + k.rightHip.y) / 2;
  const shoulderY = (k.leftShoulder.y + k.rightShoulder.y) / 2;
  const top = shoulderY - WRIST_ABOVE_SHOULDER_MAX * shoulderWidth(person);
  return [k.leftWrist.y, k.rightWrist.y].every((y) => y >= top && y <= hipY);
}
