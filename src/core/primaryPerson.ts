import { dedupe } from './dedupe';
import { eligibilityIssue } from './eligibility';
import { shoulderWidth } from './geometry';
import { isBigEnough } from './playZone';
import type { Person } from './types';

/** The person with the widest shoulders, i.e. the closest one. */
export function widest(persons: readonly Person[]): Person | null {
  let best: Person | null = null;
  for (const person of persons) {
    if (!best || shoulderWidth(person) > shoulderWidth(best)) best = person;
  }
  return best;
}

/**
 * Phases 1–2 only (single player): duplicates merged, background people ignored, and among the
 * rest the closest one that meets the requirements, or else the closest one. Replaced by side
 * assignment in Phase 3.
 */
export function primaryPerson(persons: readonly Person[]): Person | null {
  const candidates = dedupe(persons).filter(isBigEnough);
  return widest(candidates.filter((person) => eligibilityIssue(person) === null)) ?? widest(candidates);
}
