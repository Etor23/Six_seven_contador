import type { EligibilityState, IneligibleReason } from '../core/eligibility';

const FIX_BY_REASON: Record<Exclude<IneligibleReason, 'absent'>, string> = {
  face: 'Mira hacia la cámara: no se ve tu cara',
  shoulders: 'Ponte de frente: no se ven tus hombros',
  hips: 'Aléjate un poco: no se ve tu cadera',
  arms: 'Que se vean tus brazos y tus manos',
};

export const NOBODY_MESSAGE = 'Colócate frente a la cámara';

/**
 * Guide shown to the player (SPEC §6): what to fix when not counting. null when counting, or
 * while the frame margin is still deciding.
 */
export function guideMessage(hasPerson: boolean, eligibility: EligibilityState): string | null {
  if (!hasPerson) return NOBODY_MESSAGE;
  if (eligibility.eligible || eligibility.reason === null || eligibility.reason === 'absent') {
    return null;
  }
  return FIX_BY_REASON[eligibility.reason];
}
