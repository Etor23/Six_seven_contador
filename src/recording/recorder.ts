import type { Frame, Recording } from '../core/types';

/** Buffers body points (never images) while a recording is active. */
export class Recorder {
  private recording: Recording | null = null;

  get isRecording(): boolean {
    return this.recording !== null;
  }

  get frameCount(): number {
    return this.recording?.frames.length ?? 0;
  }

  get durationMs(): number {
    const frames = this.recording?.frames;
    const first = frames?.[0];
    const last = frames?.[frames.length - 1];
    return first && last ? last.t - first.t : 0;
  }

  start(width: number, height: number): void {
    this.recording = { version: 1, width, height, frames: [] };
  }

  /** Does nothing when no recording is active. */
  add(frame: Frame): void {
    this.recording?.frames.push(frame);
  }

  /** Ends the recording; null if none was active. */
  stop(): Recording | null {
    const finished = this.recording;
    this.recording = null;
    return finished;
  }
}
