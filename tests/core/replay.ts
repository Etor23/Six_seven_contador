/// <reference types="node" />
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { CycleEvent } from '../../src/core/cycleCounter';
import type { IneligibleReason } from '../../src/core/eligibility';
import { INITIAL_PLAYER_STATE, stepPlayer } from '../../src/core/player';
import { primaryPerson } from '../../src/core/primaryPerson';
import type { Frame, Recording } from '../../src/core/types';

export const FIXTURES_DIR = fileURLToPath(new URL('../fixtures/', import.meta.url));

export interface Fixture {
  file: string;
  /** Hand-counted six sevens, from the file name: <name>_<count>.json */
  expected: number;
  recording: Recording;
}

export function loadFixtures(): Fixture[] {
  return readdirSync(FIXTURES_DIR)
    .filter((file) => file.endsWith('.json'))
    .map((file) => {
      const match = /_(\d+)\.json$/.exec(file);
      if (!match) throw new Error(`Fixture without expected count: ${file}`);
      const recording = JSON.parse(readFileSync(FIXTURES_DIR + file, 'utf8')) as Recording;
      return { file, expected: Number(match[1]), recording };
    });
}

export interface ReplayResult {
  count: number;
  events: Partial<Record<CycleEvent, number>>;
  /** Frames on which the player was not eligible, by reason. */
  ineligibleFrames: Partial<Record<IneligibleReason, number>>;
}

/** Runs the single-player pipeline (Phases 1–2) over recorded frames. */
export function countFrames(frames: readonly Frame[]): ReplayResult {
  let state = INITIAL_PLAYER_STATE;
  const events: ReplayResult['events'] = {};
  const ineligibleFrames: ReplayResult['ineligibleFrames'] = {};
  for (const frame of frames) {
    const step = stepPlayer(state, primaryPerson(frame.persons), frame.t);
    state = step.state;
    const event = step.cycleStep?.event;
    if (event) events[event] = (events[event] ?? 0) + 1;
    const reason = state.eligibility.reason;
    if (!state.eligibility.eligible && reason) {
      ineligibleFrames[reason] = (ineligibleFrames[reason] ?? 0) + 1;
    }
  }
  return { count: state.cycle.count, events, ineligibleFrames };
}
