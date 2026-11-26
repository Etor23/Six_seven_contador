import { describe, expect, it } from 'vitest';
import { INITIAL_ELIGIBILITY } from '../../src/core/eligibility';
import type { EligibilityState } from '../../src/core/eligibility';
import { guideMessage, NOBODY_MESSAGE } from '../../src/render/guide';

const state = (eligible: boolean, reason: EligibilityState['reason']): EligibilityState => ({
  eligible,
  reason,
  eligibleStreak: 0,
  ineligibleStreak: 0,
});

describe('guideMessage', () => {
  it('asks to stand in front of the camera when nobody is there', () => {
    expect(guideMessage(false, INITIAL_ELIGIBILITY)).toBe(NOBODY_MESSAGE);
  });

  it('says nothing while the player counts, even inside the exit margin', () => {
    expect(guideMessage(true, state(true, null))).toBeNull();
    expect(guideMessage(true, state(true, 'hips'))).toBeNull();
  });

  it('says nothing while the entry margin is still deciding', () => {
    expect(guideMessage(true, state(false, null))).toBeNull();
  });

  it.each([
    ['face', 'cara'],
    ['shoulders', 'hombros'],
    ['hips', 'cadera'],
    ['arms', 'brazos'],
  ] as const)('tells what to fix when %s fails', (reason, word) => {
    expect(guideMessage(true, state(false, reason))).toContain(word);
  });
});
