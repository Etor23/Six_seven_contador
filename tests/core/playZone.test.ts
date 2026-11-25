import { describe, expect, it } from 'vitest';
import { DUPLICATE_MAX_DISTANCE, MIN_SHOULDER_WIDTH_PX } from '../../src/config';
import { dedupe, isDuplicate, minVisibility } from '../../src/core/dedupe';
import { isBigEnough } from '../../src/core/playZone';
import { primaryPerson } from '../../src/core/primaryPerson';
import { restingPerson, SHOULDER_WIDTH, transformed, withVisibility } from './synthetic';

const player = restingPerson();

describe('play zone: minimum size', () => {
  it('keeps a player close enough and drops someone in the background', () => {
    expect(isBigEnough(player)).toBe(true);
    const scale = (MIN_SHOULDER_WIDTH_PX - 1) / SHOULDER_WIDTH;
    expect(isBigEnough(transformed(player, scale))).toBe(false);
  });
});

describe('dedupe (D14)', () => {
  it('two poses on almost the same spot are one person', () => {
    const ghost = transformed(player, 0.9, 50, 20);
    expect(isDuplicate(player, ghost)).toBe(true);
  });

  it('two players side by side are not duplicates', () => {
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
    const result = dedupe([ghost, player, neighbour]);
    expect(result).toEqual([player, neighbour]);
    expect(minVisibility(ghost)).toBe(0.3);
  });

  it('three copies of the same person become one', () => {
    const copies = [0.6, 0.9, 0.7].map((v) => withVisibility(transformed(player, 1, v * 10), v));
    expect(dedupe(copies)).toEqual([copies[1]]);
  });
});

describe('primaryPerson (single player, Phases 1–2)', () => {
  it('is null without persons in the play zone', () => {
    expect(primaryPerson([])).toBeNull();
    expect(primaryPerson([transformed(player, 0.3)])).toBeNull();
  });

  it('prefers the closest person that meets the requirements', () => {
    const closeButTurned = withVisibility(transformed(player, 1.5, -900), 0.2, ['nose']);
    expect(primaryPerson([closeButTurned, player])).toBe(player);
  });

  it('falls back to the closest person to show why it does not count', () => {
    const turned = withVisibility(player, 0.2, ['nose']);
    expect(primaryPerson([turned])).toBe(turned);
  });
});
