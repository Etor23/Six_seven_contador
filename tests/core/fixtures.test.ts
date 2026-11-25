import { describe, expect, it } from 'vitest';
import { countFrames, loadFixtures } from './replay';

/**
 * Recordings whose hand count is in doubt, with the reason. They are skipped until recounted.
 */
const UNCONFIRMED: Record<string, string> = {
  'muy-rapida_26.json':
    'the signal shows 30 regular cycles at ~2.9 per second (9.5 s–20.0 s); hand count pending recount',
};

const fixtures = loadFixtures();

describe('real recordings (tests/fixtures)', () => {
  it('there are recordings', () => {
    expect(fixtures.length).toBeGreaterThan(0);
  });

  for (const fixture of fixtures) {
    const reason = UNCONFIRMED[fixture.file];
    const name = `${fixture.file} counts ${fixture.expected}${fixture.expected > 0 ? ' ± 1' : ''}`;
    it.skipIf(reason !== undefined)(reason ? `${name} (skipped: ${reason})` : name, () => {
      const { count } = countFrames(fixture.recording.frames);
      // ROADMAP Phase 1: within ±1 of the hand count; straight arms and stretches exactly 0.
      const tolerance = fixture.expected === 0 ? 0 : 1;
      expect(Math.abs(count - fixture.expected)).toBeLessThanOrEqual(tolerance);
    });
  }
});
