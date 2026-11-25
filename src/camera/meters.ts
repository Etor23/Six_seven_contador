/** Frame rate over a sliding window, from samples of a cumulative frame counter. */
export class FrameRateMeter {
  private samples: { t: number; count: number }[] = [];

  constructor(private readonly windowMs: number) {}

  add(t: number, cumulativeCount: number): void {
    this.samples.push({ t, count: cumulativeCount });
    // Keep one sample at or before the window start as the baseline, so slow streams still measure.
    const windowStart = t - this.windowMs;
    while (this.samples.length > 2 && this.samples[1]!.t <= windowStart) this.samples.shift();
  }

  /** null until a full window has been observed. */
  fps(): number | null {
    const first = this.samples[0];
    const last = this.samples[this.samples.length - 1];
    if (!first || !last) return null;
    const elapsed = last.t - first.t;
    if (elapsed < this.windowMs) return null;
    return ((last.count - first.count) * 1000) / elapsed;
  }

  reset(): void {
    this.samples = [];
  }
}

export interface DurationStats {
  averageMs: number;
  maxMs: number;
  /** How many times per second this work could run back to back. */
  fps: number;
}

/** Duration of a repeated piece of work, over a sliding window. */
export class DurationMeter {
  private samples: { t: number; durationMs: number }[] = [];

  constructor(private readonly windowMs: number) {}

  add(t: number, durationMs: number): void {
    this.samples.push({ t, durationMs });
    while (this.samples[0]!.t < t - this.windowMs) this.samples.shift();
  }

  stats(): DurationStats | null {
    if (this.samples.length === 0) return null;
    let total = 0;
    let maxMs = 0;
    for (const { durationMs } of this.samples) {
      total += durationMs;
      maxMs = Math.max(maxMs, durationMs);
    }
    const averageMs = total / this.samples.length;
    return { averageMs, maxMs, fps: averageMs > 0 ? 1000 / averageMs : Infinity };
  }
}
