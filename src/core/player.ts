import { INITIAL_CYCLE_STATE, resetCycle, stepCycle } from './cycleCounter';
import type { CycleState, CycleStep } from './cycleCounter';
import { eligibilityIssue, INITIAL_ELIGIBILITY, stepEligibility } from './eligibility';
import type { EligibilityState } from './eligibility';
import type { Person } from './types';

/** Everything kept about one player between frames. */
export interface PlayerState {
  cycle: CycleState;
  eligibility: EligibilityState;
}

export const INITIAL_PLAYER_STATE: PlayerState = {
  cycle: INITIAL_CYCLE_STATE,
  eligibility: INITIAL_ELIGIBILITY,
};

export interface PlayerStep {
  state: PlayerState;
  /** Counting step, only on frames where the player is eligible and fully visible. */
  cycleStep: CycleStep | null;
}

/**
 * One frame of one player slot. `person` is whoever occupies the slot this frame, or null.
 * Counts only while eligible, and drops the partial cycle when eligibility is lost (SPEC §5).
 */
export function stepPlayer(state: PlayerState, person: Person | null, t: number): PlayerStep {
  const issue = eligibilityIssue(person);
  const eligibility = stepEligibility(state.eligibility, issue);
  const lostEligibility = state.eligibility.eligible && !eligibility.eligible;
  const cycle = lostEligibility ? resetCycle(state.cycle) : state.cycle;

  // Frames inside the exit margin still fail the requirements: ignore them for counting.
  if (!eligibility.eligible || issue !== null || !person) {
    return { state: { cycle, eligibility }, cycleStep: null };
  }
  const cycleStep = stepCycle(cycle, person, t);
  return { state: { cycle: cycleStep.state, eligibility }, cycleStep };
}
