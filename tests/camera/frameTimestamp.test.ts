import { describe, expect, it } from 'vitest';
import { frameTimestamp } from '../../src/camera/frameTimestamp';
import { MAX_CAPTURE_OFFSET_MS } from '../../src/config';

describe('frameTimestamp', () => {
  it('uses the capture time when available', () => {
    expect(frameTimestamp(1000, 960, 930)).toBe(960);
  });

  it('falls back to the callback time without a capture time', () => {
    expect(frameTimestamp(1000, undefined, null)).toBe(1000);
  });

  it('accepts a capture time slightly later than the callback time', () => {
    expect(frameTimestamp(1000, 1015, 970)).toBe(1015);
  });

  it('ignores capture times too far from the callback time', () => {
    const now = 10_000;
    expect(frameTimestamp(now, now - MAX_CAPTURE_OFFSET_MS - 1, null)).toBe(now);
    expect(frameTimestamp(now, now + MAX_CAPTURE_OFFSET_MS + 1, null)).toBe(now);
  });

  it('always increases, even with repeated or backwards times', () => {
    expect(frameTimestamp(1000, 960, 960)).toBeGreaterThan(960);
    expect(frameTimestamp(1000, 950, 960)).toBeGreaterThan(960);
  });
});
