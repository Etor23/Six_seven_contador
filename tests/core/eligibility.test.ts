import { describe, expect, it } from 'vitest';
import { ELIGIBILITY_ENTER_FRAMES, ELIGIBILITY_EXIT_FRAMES, MIN_VISIBILITY } from '../../src/config';
import {
  eligibilityIssue,
  INITIAL_ELIGIBILITY,
  stepEligibility,
} from '../../src/core/eligibility';
import type { EligibilityState, IneligibleReason } from '../../src/core/eligibility';
import { restingPerson, withVisibility } from './synthetic';

const LOW = MIN_VISIBILITY - 0.01;

function feed(issues: readonly (IneligibleReason | null)[], from = INITIAL_ELIGIBILITY): EligibilityState {
  return issues.reduce(stepEligibility, from);
}

const times = <T>(n: number, value: T): T[] => Array.from({ length: n }, () => value);

describe('eligibilityIssue', () => {
  it('accepts a fully visible person', () => {
    expect(eligibilityIssue(restingPerson())).toBeNull();
  });

  it('accepts visibility exactly at MIN_VISIBILITY', () => {
    expect(eligibilityIssue(withVisibility(restingPerson(), MIN_VISIBILITY))).toBeNull();
  });

  it.each([
    ['absent', null],
    ['face', withVisibility(restingPerson(), LOW, ['rightEye'])],
    ['face', withVisibility(restingPerson(), LOW, ['nose'])],
    ['shoulders', withVisibility(restingPerson(), LOW, ['leftShoulder'])],
    ['hips', withVisibility(restingPerson(), LOW, ['rightHip'])],
    ['arms', withVisibility(restingPerson(), LOW, ['leftWrist'])],
    ['arms', withVisibility(restingPerson(), LOW, ['rightElbow'])],
  ] as const)('reports %s', (reason, person) => {
    expect(eligibilityIssue(person)).toBe(reason);
  });

  it('reports the face first when several groups fail', () => {
    expect(eligibilityIssue(withVisibility(restingPerson(), LOW, ['leftHip', 'nose']))).toBe('face');
  });
});

describe('stepEligibility (frame margin)', () => {
  it(`becomes eligible after ${ELIGIBILITY_ENTER_FRAMES} good frames in a row`, () => {
    expect(feed(times(ELIGIBILITY_ENTER_FRAMES - 1, null)).eligible).toBe(false);
    expect(feed(times(ELIGIBILITY_ENTER_FRAMES, null)).eligible).toBe(true);
  });

  it('a bad frame restarts the entry count', () => {
    const issues = [...times(ELIGIBILITY_ENTER_FRAMES - 1, null), 'hips' as const, ...times(ELIGIBILITY_ENTER_FRAMES - 1, null)];
    expect(feed(issues).eligible).toBe(false);
  });

  it(`stops being eligible after ${ELIGIBILITY_EXIT_FRAMES} bad frames in a row`, () => {
    const eligible = feed(times(ELIGIBILITY_ENTER_FRAMES, null));
    expect(feed(times(ELIGIBILITY_EXIT_FRAMES - 1, 'face'), eligible).eligible).toBe(true);
    expect(feed(times(ELIGIBILITY_EXIT_FRAMES, 'face'), eligible).eligible).toBe(false);
  });

  it('tolerates detector flicker while eligible', () => {
    const eligible = feed(times(ELIGIBILITY_ENTER_FRAMES, null));
    const flicker = Array.from({ length: 60 }, (_, i) => (i % 4 === 0 ? 'arms' : null));
    expect(feed(flicker, eligible).eligible).toBe(true);
  });

  it('keeps the current reason for the debug panel', () => {
    const state = feed([...times(ELIGIBILITY_ENTER_FRAMES, null), 'hips']);
    expect(state).toMatchObject({ eligible: true, reason: 'hips', ineligibleStreak: 1 });
  });
});
