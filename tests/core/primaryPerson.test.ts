import { describe, expect, it } from 'vitest';
import { primaryPerson } from '../../src/core/primaryPerson';
import type { Person } from '../../src/core/types';
import { restingPerson } from './synthetic';

function scaled(factor: number): Person {
  const person = restingPerson();
  for (const point of Object.values(person.keypoints)) {
    point.x *= factor;
    point.y *= factor;
  }
  return person;
}

describe('primaryPerson', () => {
  it('is null without persons', () => {
    expect(primaryPerson([])).toBeNull();
  });

  it('picks the person with the widest shoulders', () => {
    const near = scaled(1);
    expect(primaryPerson([scaled(0.4), near, scaled(0.7)])).toBe(near);
  });
});
