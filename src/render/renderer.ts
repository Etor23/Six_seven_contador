import { LOW_FPS_WARNING, SKELETON_SOLID_VISIBILITY } from '../config';
import { midpoint, shoulderWidth } from '../core/geometry';
import { KEYPOINT_NAMES } from '../core/types';
import type { KeypointName, Person } from '../core/types';

const BONES: readonly (readonly [KeypointName, KeypointName])[] = [
  ['leftEye', 'nose'],
  ['nose', 'rightEye'],
  ['leftShoulder', 'rightShoulder'],
  ['leftShoulder', 'leftElbow'],
  ['leftElbow', 'leftWrist'],
  ['rightShoulder', 'rightElbow'],
  ['rightElbow', 'rightWrist'],
  ['leftShoulder', 'leftHip'],
  ['rightShoulder', 'rightHip'],
  ['leftHip', 'rightHip'],
];

const FONT = 'system-ui, sans-serif';
const FAINT_ALPHA = 0.25;

/** player: counting. ineligible: the player, but not counting now. ignored: outside the play zone. */
export type SkeletonStyle = 'player' | 'ineligible' | 'ignored';

const SKELETON_STYLES: Record<SkeletonStyle, { color: string; alpha: number }> = {
  player: { color: '#3dffa2', alpha: 1 },
  ineligible: { color: '#ff9f1c', alpha: 1 },
  ignored: { color: '#b0b0b0', alpha: 0.4 },
};
const COUNT_SIZE = 120;

export interface HudData {
  cameraFps: number | null;
  inferenceFps: number | null;
  inferenceMs: number | null;
  recording: { durationMs: number; frameCount: number } | null;
}

interface TextBoxStyle {
  x: number;
  y: number;
  size: number;
  color: string;
  /** Which part of the box `x` refers to. */
  align?: 'left' | 'center' | 'right';
}

export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D is not available');
    this.ctx = ctx;
  }

  /** Draws the mirrored video. The canvas matches the video's native size. */
  drawVideo(video: HTMLVideoElement): void {
    const { videoWidth: width, videoHeight: height } = video;
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    this.ctx.save();
    this.ctx.translate(width, 0);
    this.ctx.scale(-1, 1);
    this.ctx.drawImage(video, 0, 0, width, height);
    this.ctx.restore();
  }

  drawCenterLine(): void {
    const { ctx, canvas } = this;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 3;
    ctx.setLineDash([16, 12]);
    ctx.beginPath();
    ctx.moveTo(canvas.width / 2, 0);
    ctx.lineTo(canvas.width / 2, canvas.height);
    ctx.stroke();
    ctx.restore();
  }

  drawSkeleton(person: Person, style: SkeletonStyle): void {
    const { color, alpha } = SKELETON_STYLES[style];
    const { ctx } = this;
    const { keypoints } = person;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const [from, to] of BONES) {
      const a = keypoints[from];
      const b = keypoints[to];
      ctx.globalAlpha = alpha * alphaFor(Math.min(a.visibility, b.visibility));
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    for (const name of KEYPOINT_NAMES) {
      const point = keypoints[name];
      ctx.globalAlpha = alpha * alphaFor(point.visibility);
      ctx.beginPath();
      ctx.arc(point.x, point.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Big six seven counter above the player's head, or at the top center without a player. */
  drawCount(count: number, player: Person | null): void {
    const { ctx, canvas } = this;
    let x = canvas.width / 2;
    let y = COUNT_SIZE * 0.2;
    if (player) {
      const k = player.keypoints;
      const shoulders = midpoint(k.leftShoulder, k.rightShoulder);
      x = shoulders.x;
      y = Math.max(y, k.nose.y - shoulderWidth(player) * 0.6 - COUNT_SIZE);
    }
    ctx.save();
    ctx.font = `800 ${COUNT_SIZE}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.lineWidth = COUNT_SIZE / 10;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
    ctx.lineJoin = 'round';
    ctx.strokeText(String(count), x, y);
    ctx.fillStyle = '#ffe14d';
    ctx.fillText(String(count), x, y);
    ctx.restore();
  }

  /** Always-visible meters, recording indicator and low-fps warning. */
  drawHud(hud: HudData): void {
    const lowFps = hud.cameraFps !== null && hud.cameraFps < LOW_FPS_WARNING;
    const inferenceMs = hud.inferenceMs === null ? '' : ` (${hud.inferenceMs.toFixed(1)} ms)`;
    this.drawTextBox(
      [
        `Cámara: ${formatFps(hud.cameraFps)}`,
        `Inferencia: ${formatFps(hud.inferenceFps)}${inferenceMs}`,
      ],
      { x: 12, y: 12, size: 22, color: lowFps ? '#ffb020' : '#ffffff' },
    );
    if (hud.recording) {
      const seconds = (hud.recording.durationMs / 1000).toFixed(1);
      this.drawTextBox([`● GRABANDO ${seconds} s · ${hud.recording.frameCount} cuadros`], {
        x: this.canvas.width - 12,
        y: 12,
        size: 22,
        color: '#ff5a5a',
        align: 'right',
      });
    }
    if (lowFps) {
      this.drawTextBox(['Poca luz o cámara lenta: el conteo puede fallar'], {
        x: this.canvas.width / 2,
        y: this.canvas.height - 60,
        size: 28,
        color: '#ffb020',
        align: 'center',
      });
    }
  }

  /** Clears the canvas and shows a centered message (loading, errors). */
  drawFullMessage(lines: readonly string[]): void {
    const { ctx, canvas } = this;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    this.drawTextBox(lines, {
      x: canvas.width / 2,
      y: canvas.height / 2 - 40,
      size: 30,
      color: '#ffffff',
      align: 'center',
    });
  }

  drawTextBox(lines: readonly string[], style: TextBoxStyle): void {
    const { ctx } = this;
    const { x, y, size, color, align = 'left' } = style;
    const padding = size * 0.5;
    const lineHeight = size * 1.35;
    ctx.save();
    ctx.font = `600 ${size}px ${FONT}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    const textWidth = Math.max(...lines.map((line) => ctx.measureText(line).width));
    const boxWidth = textWidth + padding * 2;
    const left = align === 'left' ? x : align === 'right' ? x - boxWidth : x - boxWidth / 2;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.fillRect(left, y, boxWidth, lines.length * lineHeight + padding);
    ctx.fillStyle = color;
    lines.forEach((line, i) => ctx.fillText(line, left + padding, y + padding + i * lineHeight));
    ctx.restore();
  }

}

function alphaFor(visibility: number): number {
  return visibility >= SKELETON_SOLID_VISIBILITY ? 1 : FAINT_ALPHA;
}

export function formatFps(fps: number | null): string {
  return fps === null ? '-- fps' : `${fps.toFixed(1)} fps`;
}
