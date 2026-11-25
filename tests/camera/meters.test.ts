import { describe, expect, it } from 'vitest';
import { DurationMeter, FrameRateMeter } from '../../src/camera/meters';

describe('FrameRateMeter', () => {
  it('is null until a full window has been observed', () => {
    const meter = new FrameRateMeter(1000);
    expect(meter.fps()).toBeNull();
    for (let i = 0; i <= 9; i++) meter.add(i * 100, i);
    expect(meter.fps()).toBeNull();
    meter.add(1000, 10);
    expect(meter.fps()).toBeCloseTo(10);
  });

  it.each([15, 30, 60])('measures a steady %i fps', (fps) => {
    const meter = new FrameRateMeter(1000);
    for (let i = 0; i < fps * 3; i++) meter.add((i * 1000) / fps, i);
    expect(meter.fps()).toBeCloseTo(fps, 1);
  });

  it('counts frames that arrived between two samples', () => {
    const meter = new FrameRateMeter(1000);
    // Callbacks at 10 per second while the camera delivered 30 per second.
    for (let i = 0; i <= 20; i++) meter.add(i * 100, i * 3);
    expect(meter.fps()).toBeCloseTo(30);
  });

  it('follows a drop from 30 to 15 fps within about one window', () => {
    const meter = new FrameRateMeter(1000);
    let t = 0;
    let count = 0;
    for (let i = 0; i < 60; i++) meter.add((t += 1000 / 30), ++count);
    for (let i = 0; i < 17; i++) meter.add((t += 1000 / 15), ++count);
    expect(meter.fps()).toBeCloseTo(15, 1);
  });

  it('measures streams slower than one frame per window', () => {
    const meter = new FrameRateMeter(1000);
    for (let i = 0; i < 4; i++) meter.add(i * 2000, i);
    expect(meter.fps()).toBeCloseTo(0.5);
  });

  it('starts over after reset', () => {
    const meter = new FrameRateMeter(1000);
    for (let i = 0; i <= 60; i++) meter.add((i * 1000) / 30, i);
    meter.reset();
    expect(meter.fps()).toBeNull();
  });
});

describe('DurationMeter', () => {
  it('reports average, maximum and equivalent fps', () => {
    const meter = new DurationMeter(1000);
    expect(meter.stats()).toBeNull();
    meter.add(0, 10);
    meter.add(33, 30);
    expect(meter.stats()).toEqual({ averageMs: 20, maxMs: 30, fps: 50 });
  });

  it('forgets samples older than the window', () => {
    const meter = new DurationMeter(1000);
    meter.add(0, 2000); // slow warm-up call
    meter.add(1500, 20);
    expect(meter.stats()).toEqual({ averageMs: 20, maxMs: 20, fps: 50 });
  });
});
