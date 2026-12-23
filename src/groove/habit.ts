import type { DrumId, Loop, Note, PerBeat } from '../types.ts';
import { loopNotes } from './pass.ts';
import { median } from './shift.ts';

/** How late (+) or early (-) a player usually is: per drum, then finer per place in the beat and in the bar. */
export interface Habit {
  drum: Map<string, number>;
  inBeat: Map<string, number>;
  inBar: Map<string, number>;
  /** The usual size of the player's random slips. */
  wobble: number;
}

type Level = 'drum' | 'inBeat' | 'inBar';

const keyAt = (level: Level, drum: DrumId, slot: number, perBeat: PerBeat): string => {
  if (level === 'drum') return drum;
  return `${drum}/${slot % (level === 'inBeat' ? perBeat : perBeat * 4)}`;
};

/** How big a habit normally is at each level, in seconds. Anything bigger needs more repeats to be believed. */
const USUAL: [level: Level, size: number][] = [['drum', 0.015], ['inBeat', 0.008], ['inBar', 0.003]];
const SMALLEST_WOBBLE = 0.004;
const UNKNOWN_WOBBLE = 0.02;
const SLIP = 0.025;

function group(notes: Note[], level: Level, perBeat: PerBeat): Map<string, Note[]> {
  const groups = new Map<string, Note[]>();
  for (const note of notes) {
    const key = keyAt(level, note.drum, note.slot, perBeat);
    groups.set(key, [...(groups.get(key) ?? []), note]);
  }
  return groups;
}

/** An average that a few big slips can't pull along: anything past 1.5 wobbles counts as exactly that far. */
export function steadyMean(xs: number[], wobble: number): number {
  let mean = median(xs);
  for (let i = 0; i < 4; i++) {
    const centre = mean;
    mean = xs.reduce((sum, x) => sum + centre + Math.max(-1.5 * wobble, Math.min(1.5 * wobble, x - centre)), 0) / xs.length;
  }
  return mean;
}

function measureWobble(notes: Note[], perBeat: PerBeat): number {
  const distances: number[] = [];
  for (const repeats of group(notes, 'inBeat', perBeat).values()) {
    if (repeats.length < 2) continue;
    const centre = median(repeats.map(n => n.dev));
    const fewRepeats = Math.sqrt(repeats.length / (repeats.length - 1));
    for (const n of repeats) distances.push(Math.abs(n.dev - centre) * fewRepeats);
  }
  // 1.48 turns a median distance into a standard deviation.
  return distances.length ? Math.max(SMALLEST_WOBBLE, 1.48 * median(distances)) : UNKNOWN_WOBBLE;
}

/** Only believes what the repeats support: a sloppy take or few repeats keep the habit close to zero. */
export function learnHabit(notes: Note[], perBeat: PerBeat): Habit {
  const habit: Habit = { drum: new Map(), inBeat: new Map(), inBar: new Map(), wobble: measureWobble(notes, perBeat) };
  for (const [level, usual] of USUAL) {
    const found = new Map<string, number>();
    for (const [key, repeats] of group(notes, level, perBeat)) {
      const trust = usual ** 2 / (usual ** 2 + habit.wobble ** 2 / repeats.length);
      const left = repeats.map(n => n.dev - feelAt(habit, n.drum, n.slot, perBeat));
      found.set(key, trust * steadyMean(left, habit.wobble));
    }
    habit[level] = found;
  }
  return habit;
}

export function feelAt(habit: Habit, drum: DrumId, slot: number, perBeat: PerBeat): number {
  return USUAL.reduce((sum, [level]) => sum + (habit[level].get(keyAt(level, drum, slot, perBeat)) ?? 0), 0);
}

export function analyseLoop(loop: Loop, perBeat: PerBeat): { notes: Note[]; habit: Habit } {
  const notes = loopNotes(loop, perBeat);
  const habit = learnHabit(notes.filter(n => !n.added), perBeat);
  return {
    notes: notes.map(n => {
      const feel = feelAt(habit, n.drum, n.slot, perBeat);
      return { ...n, feel, dev: n.added ? feel : n.dev };
    }),
    habit,
  };
}

/** tidy 0 is as played, 1 leaves only the habit. */
export const tidyDev = (note: Note, tidy: number): number => note.feel + (1 - tidy) * (note.dev - note.feel);

/** The habit of one drum in plain words. `hasReference` is false when no kick has been recorded to compare with. */
export function describeHabit(notes: Note[], drum: DrumId, hasReference: boolean): string {
  const own = notes.filter(n => n.drum === drum && !n.added);
  if (own.length < 3) return 'too few hits to tell';
  if (!hasReference) return 'record a kick to see your habit';

  const mean = own.reduce((sum, n) => sum + n.feel, 0) / own.length;
  const ms = Math.round(Math.abs(mean) * 1000);
  const nextTo = drum === 'kick' ? '' : ' next to your kick';
  const onTime = drum === 'kick' ? 'steady' : 'right on time';
  const words = ms < 4 ? onTime : `usually about ${ms} ms ${mean > 0 ? 'late' : 'early'}${nextTo}`;

  const slips = own.filter(n => Math.abs(n.dev - n.feel) > SLIP).length;
  return slips ? `${words}, ${slips} ${slips === 1 ? 'slip' : 'slips'}` : words;
}
