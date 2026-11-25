import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { KEYPOINT_NAMES } from '../core/types';
import type { Keypoint, KeypointName, Person } from '../core/types';

const MEDIAPIPE_INDEX: Record<KeypointName, number> = {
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
};

/**
 * Converts MediaPipe's normalized, unmirrored landmarks to displayed-image pixels.
 * This is the only place where coordinates are mirrored.
 */
export function toPersons(
  poses: readonly (readonly NormalizedLandmark[])[],
  width: number,
  height: number,
): Person[] {
  const persons: Person[] = [];
  for (const pose of poses) {
    const keypoints: Partial<Record<KeypointName, Keypoint>> = {};
    for (const name of KEYPOINT_NAMES) {
      const landmark = pose[MEDIAPIPE_INDEX[name]];
      if (!landmark) break;
      keypoints[name] = {
        x: (1 - landmark.x) * width,
        y: landmark.y * height,
        visibility: landmark.visibility,
      };
    }
    if (isComplete(keypoints)) persons.push({ keypoints });
  }
  return persons;
}

function isComplete(
  keypoints: Partial<Record<KeypointName, Keypoint>>,
): keypoints is Record<KeypointName, Keypoint> {
  return KEYPOINT_NAMES.every((name) => keypoints[name] !== undefined);
}
