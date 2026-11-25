import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { describe, expect, it } from 'vitest';
import type { Frame } from '../../src/core/types';
import { toPersons } from '../../src/detection/toPersons';
import { recordingFileName } from '../../src/recording/download';
import { Recorder } from '../../src/recording/recorder';

const landmarks: NormalizedLandmark[] = Array.from({ length: 33 }, () => ({
  x: 0.3,
  y: 0.4,
  z: 0,
  visibility: 0.8,
}));

const frames: Frame[] = [
  { t: 100, persons: [] },
  { t: 133.4, persons: toPersons([landmarks], 1280, 720) },
  { t: 166.7, persons: toPersons([landmarks, landmarks], 1280, 720) },
];

describe('Recorder', () => {
  it('produces the documented JSON format, including empty frames', () => {
    const recorder = new Recorder();
    recorder.start(1280, 720);
    frames.forEach((frame) => recorder.add(frame));
    expect(recorder.frameCount).toBe(3);
    expect(recorder.durationMs).toBeCloseTo(66.7);

    const json = JSON.stringify(recorder.stop());
    expect(JSON.parse(json)).toEqual({ version: 1, width: 1280, height: 720, frames });
  });

  it('ignores frames while inactive', () => {
    const recorder = new Recorder();
    recorder.add(frames[0]!);
    expect(recorder.isRecording).toBe(false);
    expect(recorder.frameCount).toBe(0);
    expect(recorder.stop()).toBeNull();
  });

  it('starts each recording empty', () => {
    const recorder = new Recorder();
    recorder.start(1280, 720);
    recorder.add(frames[0]!);
    const first = recorder.stop();
    recorder.start(1280, 720);
    expect(recorder.frameCount).toBe(0);
    expect(first!.frames).toHaveLength(1);
  });
});

describe('recordingFileName', () => {
  it('is sortable and zero-padded', () => {
    expect(recordingFileName(new Date(2026, 0, 5, 9, 7, 3))).toBe('contador67-20260105-090703.json');
  });
});
