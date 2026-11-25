import { shoulderWidth } from './geometry';
import type { Person } from './types';

/**
 * Phase 1 only (single player): the person closest to the camera, i.e. the widest shoulders.
 * Replaced by side assignment in Phase 3.
 */
export function primaryPerson(persons: readonly Person[]): Person | null {
  let best: Person | null = null;
  for (const person of persons) {
    if (!best || shoulderWidth(person) > shoulderWidth(best)) best = person;
  }
  return best;
}
