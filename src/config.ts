// Every threshold, timing and tunable of the app lives here.

// --- Camera ---
export const CAMERA_WIDTH = 1280;
export const CAMERA_HEIGHT = 720;
/** Asks for 60 so a faster camera is used automatically; the reference webcam gives 30. */
export const CAMERA_IDEAL_FPS = 60;
/** Below this many real camera fps the low-light / slow-camera warning is shown. */
export const LOW_FPS_WARNING = 25;
/** A frame's captureTime is trusted only if it is within this distance of its arrival. */
export const MAX_CAPTURE_OFFSET_MS = 1000;

// --- Detection ---
/** Switch to 'lite' if inference drops below 30 fps with 3 people. */
export const POSE_MODEL: 'full' | 'lite' = 'full';
export const NUM_POSES = 3;
export const MIN_POSE_DETECTION_CONFIDENCE = 0.5;
export const MIN_POSE_PRESENCE_CONFIDENCE = 0.5;
export const MIN_TRACKING_CONFIDENCE = 0.5;

// --- Play zone and eligibility (SPEC §2–3) ---
/** Two poses closer than this many shoulder widths are the same person (D14). */
export const DUPLICATE_MAX_DISTANCE = 0.5;
/** Smaller shoulders than this are someone in the background. */
export const MIN_SHOULDER_WIDTH_PX = 80;
/** Every required keypoint needs at least this visibility. */
export const MIN_VISIBILITY = 0.6;
/** Consecutive frames meeting / failing the requirements to become / stop being eligible. */
export const ELIGIBILITY_ENTER_FRAMES = 5;
export const ELIGIBILITY_EXIT_FRAMES = 10;

// --- Six seven counting (SPEC §5) ---
/** Dead-zone half width for the signal d, in shoulder widths. */
export const HALF_THRESHOLD = 0.25;
/** Elbow angle range (shoulder–elbow–wrist) of the raised arm. The lowered arm may be straight. */
export const ELBOW_ANGLE_MIN = 30;
export const ELBOW_ANGLE_MAX = 160;
/** Highest a wrist may go above the shoulders, in shoulder widths. */
export const WRIST_ABOVE_SHOULDER_MAX = 0.75;
/** Shortest and longest accepted time between two valid phase switches. */
export const HALF_CYCLE_MIN_MS = 50;
export const HALF_CYCLE_MAX_MS = 1000;

// --- Measurement ---
/** Sliding window used by the fps meters. */
export const METER_WINDOW_MS = 1000;

// --- Rendering ---
/** Skeleton points and bones below this visibility are drawn faint. */
export const SKELETON_SOLID_VISIBILITY = 0.6;

// --- Keyboard ---
export const KEY_DEBUG = 'd';
export const KEY_RECORD = 'r';
