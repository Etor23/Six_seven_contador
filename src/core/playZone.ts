import { MIN_SHOULDER_WIDTH_PX } from '../config';
import { shoulderWidth } from './geometry';
import type { Person } from './types';

/** Size filter of the play zone: someone in the background has narrow shoulders. */
export function isBigEnough(person: Person): boolean {
  return shoulderWidth(person) > MIN_SHOULDER_WIDTH_PX;
}
