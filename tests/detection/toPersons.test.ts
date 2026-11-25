import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { describe, expect, it } from 'vitest';
import { toPersons } from '../../src/detection/toPersons';

/** 33 landmarks whose y encodes the MediaPipe index, so mapping mistakes show up. */
function pose(x: number): NormalizedLandmark[] {
  return Array.from({ length: 33 }, (_, i) => ({ x, y: i / 100, z: 0, visibility: 0.9 }));
}

describe('toPersons', () => {
  it('returns no persons when there are no poses', () => {
    expect(toPersons([], 1280, 720)).toEqual([]);
  });

  it('mirrors x and scales to pixels', () => {
    const [person] = toPersons([pose(0.25)], 1280, 720);
    expect(person!.keypoints.nose).toEqual({ x: 960, y: 0, visibility: 0.9 });
  });

  it('puts whoever is on the right of the raw image on the left of the screen', () => {
    const [person] = toPersons([pose(0.8)], 1280, 720);
    expect(person!.keypoints.leftShoulder.x).toBeLessThan(640);
  });

  it('maps every keypoint to its MediaPipe index', () => {
    const [person] = toPersons([pose(0.5)], 100, 100);
    const indices = Object.fromEntries(
      Object.entries(person!.keypoints).map(([name, point]) => [name, Math.round(point.y)]),
    );
    expect(indices).toEqual({
      nose: 0,
      leftEye: 2,
      rightEye: 5,
      leftShoulder: 11,
      rightShoulder: 12,
      leftElbow: 13,
      rightElbow: 14,
      leftWrist: 15,
      rightWrist: 16,
      leftHip: 23,
      rightHip: 24,
    });
  });

  it('keeps every pose and skips incomplete ones', () => {
    expect(toPersons([pose(0.2), pose(0.5), pose(0.8)], 1280, 720)).toHaveLength(3);
    expect(toPersons([pose(0.2).slice(0, 20), pose(0.5)], 1280, 720)).toHaveLength(1);
  });
});
