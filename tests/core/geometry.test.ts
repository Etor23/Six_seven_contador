import { describe, expect, it } from 'vitest';
import { angleAt, elbowAngle, midpoint, shoulderWidth, wristSignal } from '../../src/core/geometry';
import { bentArmsPerson, PHASE_A, PHASE_B, restingPerson, straightArmsPerson } from './synthetic';

const p = (x: number, y: number) => ({ x, y, visibility: 1 });

describe('geometry', () => {
  it('angleAt measures the angle at the vertex', () => {
    expect(angleAt(p(0, -1), p(0, 0), p(1, 0))).toBeCloseTo(90);
    expect(angleAt(p(0, -1), p(0, 0), p(0, 1))).toBeCloseTo(180);
    expect(angleAt(p(0, -1), p(0, 0), p(0, -2))).toBeCloseTo(0);
    expect(angleAt(p(0, 0), p(0, 0), p(1, 0))).toBe(0);
  });

  it('midpoint and shoulder width', () => {
    expect(midpoint(p(0, 0), p(10, 20))).toEqual({ x: 5, y: 10 });
    expect(shoulderWidth(restingPerson())).toBe(200);
  });

  it('a raised wrist bends the elbow and a lowered one almost straightens it', () => {
    const person = bentArmsPerson(...PHASE_A);
    expect(elbowAngle(person, 'left')).toBeLessThan(60);
    expect(elbowAngle(person, 'right')).toBeGreaterThan(160);
    expect(elbowAngle(straightArmsPerson(0.3), 'left')).toBeCloseTo(180);
  });

  it('wristSignal is positive with the left hand up and negative with the right hand up', () => {
    expect(wristSignal(bentArmsPerson(...PHASE_A))).toBeCloseTo(0.9);
    expect(wristSignal(bentArmsPerson(...PHASE_B))).toBeCloseTo(-0.9);
    expect(wristSignal(restingPerson())).toBe(0);
  });

  it('wristSignal is null when the shoulders overlap', () => {
    const person = restingPerson();
    person.keypoints.leftShoulder = { ...person.keypoints.rightShoulder };
    expect(wristSignal(person)).toBeNull();
  });
});
