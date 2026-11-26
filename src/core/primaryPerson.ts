import { dedupe } from './dedupe';
import { shoulderWidth } from './geometry';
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
 * The single player (D18). Live, the detector returns at most one pose; older recordings were
 * made with up to three, so duplicates are merged and the closest person is chosen. Small
 * phantom poses are never preferred over the real, bigger one.
 */
export function primaryPerson(persons: readonly Person[]): Person | null {
  return widest(dedupe(persons));
}
