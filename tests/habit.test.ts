import { describe, expect, test } from 'bun:test';
import { analyseLoop, describeHabit, feelAt, tidyDev } from '../src/groove/habit.ts';
import { makePass } from '../src/groove/pass.ts';
import type { DrumId, Note, Tap } from '../src/types.ts';
import { averageErrors, PATTERNS } from './players.ts';

const step = 60 / 95 / 4;
const taps = (drum: DrumId, slots: number[], late = 0): Tap[] => slots.map(slot => ({ drum, t: slot * step + late }));
const analyse = (list: Tap[], edits: Parameters<typeof analyseLoop>[0]['edits'] = []) =>
  analyseLoop({ id: 'A', bars: 2, passes: [makePass('p1', list, { bpm: 95, perBeat: 4 })], edits }, 4);
const meanFeel = (notes: Note[]) => notes.reduce((a, n) => a + n.feel, 0) / notes.length;

describe('simulated players', () => {
  for (const pattern of Object.keys(PATTERNS) as (keyof typeof PATTERNS)[]) {
    for (const bars of [4, 8] as const) {
      for (const noise of [0.015, 0.025]) {
        const player = { pattern, bars, noise, bpm: 95, delay: 0.07 };
        test(`a laid-back habit beats the exact grid: ${pattern}, ${bars} bars, noise ${noise}`, () => {
          const error = averageErrors({ ...player, feel: 'laidback' }, 300);
          expect(error.onlyHabit).toBeLessThan(error.exactGrid);
        });
        test(`no habit is invented: ${pattern}, ${bars} bars, noise ${noise}`, () => {
          expect(averageErrors({ ...player, feel: 'none' }, 300).onlyHabit).toBeLessThanOrEqual(6.5);
        });
      }
    }
  }
});

test('a snare that is 28 ms late is measured within 3 ms', () => {
  const { notes } = analyse([...taps('kick', [0, 8, 16, 24]), ...taps('snare', [4, 12, 20, 28], 0.028)]);
  const measured = meanFeel(notes.filter(n => n.drum === 'snare')) * 1000;
  expect(Math.abs(measured - 28)).toBeLessThanOrEqual(3);
});

test('a hit that was removed no longer counts for the habit', () => {
  const list = [...taps('kick', [0, 8, 16, 24]), ...taps('snare', [4, 12]), ...taps('snare', [20], 0.05)];
  const { notes } = analyse(list, [{ kind: 'delete', hit: 'p1:6' }]);
  expect(meanFeel(notes.filter(n => n.drum === 'snare')) * 1000).toBeCloseTo(0, 0);
});

test('feelAt gives the habit for any spot, and zero for a drum never played', () => {
  const { habit } = analyse([...taps('kick', [0, 8, 16, 24]), ...taps('snare', [4, 12, 20, 28], 0.02)]);
  expect(feelAt(habit, 'snare', 6, 4) * 1000).toBeGreaterThan(15);
  expect(feelAt(habit, 'tom', 6, 4)).toBe(0);
});

test('an empty loop has no habit and does not fail', () => {
  expect(analyseLoop({ id: 'A', bars: 2, passes: [], edits: [] }, 4).notes).toEqual([]);
});

test('tidy 0 is as played, 1 is only the habit', () => {
  const note: Note = { id: 'x', drum: 'snare', slot: 4, dev: 0.05, feel: 0.02, bpm: 95 };
  expect(tidyDev(note, 0)).toBeCloseTo(0.05, 6);
  expect(tidyDev(note, 0.5)).toBeCloseTo(0.035, 6);
  expect(tidyDev(note, 1)).toBeCloseTo(0.02, 6);
});

describe('describeHabit', () => {
  const played = (drum: DrumId, feel: number, count = 4, devs: number[] = []): Note[] =>
    Array.from({ length: count }, (_, i) => ({ id: `${drum}${i}`, drum, slot: i * 4, dev: devs[i] ?? feel, feel, bpm: 95 }));

  test('late, early and on time', () => {
    expect(describeHabit(played('snare', 0.02), 'snare', true)).toBe('usually about 20 ms late next to your kick');
    expect(describeHabit(played('hat', -0.011), 'hat', true)).toBe('usually about 11 ms early next to your kick');
    expect(describeHabit(played('hat', 0.003), 'hat', true)).toBe('right on time');
    expect(describeHabit(played('kick', 0.001), 'kick', true)).toBe('steady');
  });

  test('slips are counted', () => {
    expect(describeHabit(played('hat', 0, 4, [0.05]), 'hat', true)).toBe('right on time, 1 slip');
    expect(describeHabit(played('hat', 0, 4, [0.05, -0.04]), 'hat', true)).toBe('right on time, 2 slips');
  });

  test('says so when it cannot tell', () => {
    expect(describeHabit(played('snare', 0.02), 'snare', false)).toBe('record a kick to see your habit');
    expect(describeHabit(played('tom', 0, 2), 'tom', true)).toBe('too few hits to tell');
  });
});
