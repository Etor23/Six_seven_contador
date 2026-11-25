/// <reference types="node" />
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { INITIAL_CYCLE_STATE, stepCycle } from '../../src/core/cycleCounter';
import type { CycleEvent } from '../../src/core/cycleCounter';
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

/** Counts six sevens of the single (closest) person across the frames. */
export function countFrames(frames: readonly Frame[]): {
  count: number;
  events: Partial<Record<CycleEvent, number>>;
} {
  let state = INITIAL_CYCLE_STATE;
  const events: Partial<Record<CycleEvent, number>> = {};
  for (const frame of frames) {
    const person = primaryPerson(frame.persons);
    if (!person) continue;
    const step = stepCycle(state, person, frame.t);
    state = step.state;
    if (step.event) events[step.event] = (events[step.event] ?? 0) + 1;
  }
  return { count: state.count, events };
}
