import { CAMERA_HEIGHT, CAMERA_IDEAL_FPS, CAMERA_WIDTH, METER_WINDOW_MS } from '../config';
import { frameTimestamp } from './frameTimestamp';
import { FrameRateMeter } from './meters';

export interface CameraFps {
  /** Frames the camera really delivered, processed or not. */
  camera: number | null;
  /** Frames the app managed to process. */
  processed: number | null;
}

export class Camera {
  private readonly cameraMeter = new FrameRateMeter(METER_WINDOW_MS);
  private readonly processedMeter = new FrameRateMeter(METER_WINDOW_MS);
  private processedCount = 0;
  private lastT: number | null = null;
  private stopped = false;

  private constructor(
    readonly video: HTMLVideoElement,
    private readonly track: MediaStreamTrack,
  ) {
    // A hidden tab stops receiving frames; that gap is not a slow camera.
    document.addEventListener('visibilitychange', () => {
      this.cameraMeter.reset();
      this.processedMeter.reset();
    });
  }

  static async open(): Promise<Camera> {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        width: CAMERA_WIDTH,
        height: CAMERA_HEIGHT,
        frameRate: { ideal: CAMERA_IDEAL_FPS },
      },
    });
    const track = stream.getVideoTracks()[0];
    if (!track) throw new DOMException('No video track', 'NotFoundError');

    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    await video.play();
    return new Camera(video, track);
  }

  get fps(): CameraFps {
    return { camera: this.cameraMeter.fps(), processed: this.processedMeter.fps() };
  }

  get nominalFps(): number | undefined {
    return this.track.getSettings().frameRate;
  }

  /** Calls back once when the camera stops delivering for good (unplugged, permission revoked). */
  onLost(callback: () => void): void {
    this.track.addEventListener('ended', callback, { once: true });
  }

  /** Calls `onFrame` once per new video frame with its timestamp. */
  start(onFrame: (t: number) => void): void {
    const handle: VideoFrameRequestCallback = (now, metadata) => {
      if (this.stopped) return;
      this.video.requestVideoFrameCallback(handle);
      // presentedFrames also counts frames that arrived while a slow inference blocked the
      // callbacks, so a slow detector is not mistaken for a slow camera.
      this.cameraMeter.add(now, metadata.presentedFrames);
      this.processedMeter.add(now, ++this.processedCount);
      this.lastT = frameTimestamp(now, metadata.captureTime, this.lastT);
      onFrame(this.lastT);
    };
    this.video.requestVideoFrameCallback(handle);
  }

  stop(): void {
    this.stopped = true;
    this.track.stop();
  }
}
