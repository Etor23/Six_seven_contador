import { MAX_CAPTURE_OFFSET_MS } from '../config';

/**
 * Timestamp of a video frame. Prefers the capture time, which has no display jitter, and
 * falls back to the callback time. Always strictly greater than `previous`, as MediaPipe requires.
 */
export function frameTimestamp(
  now: number,
  captureTime: number | undefined,
  previous: number | null,
): number {
  // `now` is the start of the display refresh, so a capture time may be slightly later than it.
  const trusted =
    captureTime !== undefined && Math.abs(now - captureTime) <= MAX_CAPTURE_OFFSET_MS;
  const t = trusted ? captureTime : now;
  return previous === null || t > previous ? t : previous + 1;
}
