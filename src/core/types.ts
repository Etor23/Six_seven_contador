export const KEYPOINT_NAMES = [
  'nose',
  'leftEye',
  'rightEye',
  'leftShoulder',
  'rightShoulder',
  'leftElbow',
  'rightElbow',
  'leftWrist',
  'rightWrist',
  'leftHip',
  'rightHip',
] as const;

/** "left" and "right" are the person's own body sides, not the image's. */
export type KeypointName = (typeof KEYPOINT_NAMES)[number];

/** Position in pixels of the displayed (mirrored) image; y grows downwards. */
export interface Keypoint {
  x: number;
  y: number;
  /** 0–1 */
  visibility: number;
}

export interface Person {
  keypoints: Record<KeypointName, Keypoint>;
}

export interface Frame {
  /** Frame timestamp in ms, strictly increasing. */
  t: number;
  persons: Person[];
}

export interface Recording {
  version: 1;
  width: number;
  height: number;
  frames: Frame[];
}
