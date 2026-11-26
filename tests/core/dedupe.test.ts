import { describe, expect, it } from 'vitest';
import { DUPLICATE_MAX_DISTANCE } from '../../src/config';
import { dedupe, isDuplicate, minVisibility } from '../../src/core/dedupe';
import { primaryPerson } from '../../src/core/primaryPerson';
import { restingPerson, SHOULDER_WIDTH, transformed, withVisibility } from './synthetic';

const player = restingPerson();

describe('dedupe (D14)', () => {
  it('two poses on almost the same spot are one person', () => {
    const ghost = transformed(player, 0.9, 50, 20);
    expect(isDuplicate(player, ghost)).toBe(true);
  });

  it('two people side by side are not duplicates', () => {
    const neighbour = transformed(player, 1, SHOULDER_WIDTH * 1.2);
    expect(isDuplicate(player, neighbour)).toBe(false);
  });

  it('the limit is DUPLICATE_MAX_DISTANCE shoulder widths', () => {
    const limit = DUPLICATE_MAX_DISTANCE * SHOULDER_WIDTH;
    expect(isDuplicate(player, transformed(player, 1, limit - 1))).toBe(true);
    expect(isDuplicate(player, transformed(player, 1, limit + 1))).toBe(false);
  });

  it('keeps the most visible pose of a group and every separate person', () => {
    const ghost = withVisibility(transformed(player, 0.5, 330, 120), 0.3);
    const neighbour = transformed(player, 1, 400);
    expect(dedupe([ghost, player, neighbour])).toEqual([player, neighbour]);
    expect(minVisibility(ghost)).toBe(0.3);
  });

  it('three copies of the same person become one', () => {
    const copies = [0.6, 0.9, 0.7].map((v) => withVisibility(transformed(player, 1, v * 10), v));
    expect(dedupe(copies)).toEqual([copies[1]]);
  });
});

describe('primaryPerson (D18)', () => {
  it('is null when nobody is detected', () => {
    expect(primaryPerson([])).toBeNull();
  });

  it('is the only person detected, even if it does not meet the requirements', () => {
    const turned = withVisibility(player, 0.2, ['nose']);
    expect(primaryPerson([turned])).toBe(turned);
  });

  it('with several poses (older recordings), picks the closest one, not a small phantom', () => {
    const phantom = transformed(player, 0.3, 900);
    expect(primaryPerson([phantom, player])).toBe(player);
  });
});
