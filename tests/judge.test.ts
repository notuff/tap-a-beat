import { describe, expect, test } from 'bun:test';
import { judgeRound, type RoundResult } from '../src/groove/judge.ts';
import type { DrumId, Tap } from '../src/types.ts';
import { randomFrom, sloppiness } from './players.ts';

const STEP = 60 / 80 / 4;
const PATTERN: Partial<Record<DrumId, number[]>> = { kick: [0, 8, 16, 24], snare: [4, 12, 20, 28] };
const targets = (pattern = PATTERN) =>
  (Object.entries(pattern) as [DrumId, number[]][]).flatMap(([drum, slots]) => slots.map(slot => ({ drum, slot })));
/** Taps of some rounds of the pattern. `off` gives the seconds each hit is late, or null to skip it. */
const play = (off: (drum: DrumId, slot: number, round: number) => number | null, rounds = 1, pattern = PATTERN): Tap[] =>
  Array.from({ length: rounds }, (_, round) => targets(pattern).flatMap(({ drum, slot }) => {
    const late = off(drum, slot, round);
    return late === null ? [] : [{ drum, t: (round * 32 + slot) * STEP + late }];
  })).flat().sort((a, b) => a.t - b.t);
const judge = (taps: Tap[], round = 0, pattern = PATTERN) =>
  judgeRound({ targets: targets(pattern), taps, round, step: STEP, total: 32 });
const count = (r: RoundResult, verdict: string) => r.hits.filter(h => h.verdict === verdict).length;

describe('judging a round', () => {
  test('everything on time is right', () => {
    const r = judge(play(() => 0));
    expect(r.hits).toHaveLength(8);
    expect(count(r, 'right')).toBe(8);
    expect(r).toMatchObject({ extra: [], mistakes: 0, good: true });
    expect(r.shift).toBeCloseTo(0, 6);
  });

  test('a steady delay is taken out and told apart', () => {
    for (const late of [-0.1, 0.06, 0.15, 0.24]) {
      const r = judge(play(() => late));
      expect(count(r, 'right')).toBe(8);
      expect(r.shift).toBeCloseTo(late, 2);
    }
  });

  test('one hit too early and one too late', () => {
    const r = judge(play((drum, slot) => (drum === 'snare' && slot === 4 ? -0.08 : slot === 16 ? 0.09 : 0.03)));
    const of = (drum: DrumId, slot: number) => r.hits.find(h => h.drum === drum && h.slot === slot)!;
    expect(of('snare', 4).verdict).toBe('early');
    expect(of('snare', 4).off).toBeCloseTo(-0.11, 2);
    expect(of('kick', 16).verdict).toBe('late');
    expect(count(r, 'right')).toBe(6);
    expect(r).toMatchObject({ mistakes: 2, good: false });
  });

  test('missed hits and hits that should not be there', () => {
    const taps = [...play((drum, slot) => (drum === 'snare' && slot > 12 ? null : 0.02)), { drum: 'kick' as const, t: 6 * STEP }];
    const r = judge(taps);
    expect(r.hits.filter(h => h.verdict === 'missed').map(h => h.slot)).toEqual([20, 28]);
    expect(r.extra).toEqual([{ drum: 'kick', slot: 6 }]);
    expect(r).toMatchObject({ mistakes: 3, good: false });
  });

  test('two quick taps on one hit: the best one counts, the other is extra', () => {
    const r = judge([...play(() => 0), { drum: 'snare' as const, t: 4 * STEP + 0.06 }].sort((a, b) => a.t - b.t));
    expect(count(r, 'right')).toBe(8);
    expect(r.extra).toHaveLength(1);
  });

  test('a drum you should not play is extra', () => {
    expect(judge([...play(() => 0), { drum: 'tom' as const, t: 8 * STEP }]).extra).toEqual([{ drum: 'tom', slot: 8 }]);
  });

  test('an empty round', () => {
    const r = judge([]);
    expect(count(r, 'missed')).toBe(8);
    expect(r).toMatchObject({ extra: [], mistakes: 8, good: false, shift: 0, heard: 0 });
  });

  test('close hits of one drum are never swapped or shared', () => {
    const hats = { kick: [0, 8, 16, 24], hat: Array.from({ length: 32 }, (_, i) => i) };
    const r = judge(play((_, slot) => (slot % 2 ? 0.03 : -0.03), 1, hats), 0, hats);
    expect(count(r, 'right')).toBe(36);
    expect(r.extra).toEqual([]);
    const one = judge(play((drum, slot) => (drum === 'hat' && slot === 5 ? null : 0), 1, hats), 0, hats);
    expect(one.hits.filter(h => h.verdict === 'missed').map(h => h.slot)).toEqual([5]);
    expect(count(one, 'right')).toBe(35);
  });
});

describe('a good round', () => {
  const missing = (n: number, pattern: typeof PATTERN) => {
    let left = n;
    return judge(play(() => (left-- > 0 ? null : 0), 1, pattern), 0, pattern).good;
  };

  test('may have one mistake from four hits on, and none with fewer', () => {
    const kicks = { kick: [0, 8, 16, 24] };
    expect([0, 1, 2].map(n => missing(n, kicks))).toEqual([true, true, false]);
    expect([0, 1].map(n => missing(n, { kick: [0, 16] }))).toEqual([true, false]);
  });

  test('has every drum in it at least once', () => {
    const busy = { hat: Array.from({ length: 16 }, (_, i) => i * 2), tom: [28, 30] };
    const without = (skip: (drum: DrumId, slot: number) => boolean) =>
      judge(play((drum, slot) => (skip(drum, slot) ? null : 0), 1, busy), 0, busy).good;
    expect(without(drum => drum === 'tom')).toBe(false);
    expect(without((_, slot) => slot === 28)).toBe(true);
  });

  test('may have one mistake for every five hits', () => {
    const busy = { hat: Array.from({ length: 16 }, (_, i) => i * 2), snare: [4, 12, 20, 28] };
    expect([4, 5].map(n => missing(n, busy))).toEqual([true, false]);
  });
});

describe('a hit that itself sounds late or early', () => {
  const snareLate = targets().map(t => (t.drum === 'snare' ? { ...t, late: 0.06 } : t));
  const judged = (snare: number) =>
    judgeRound({ targets: snareLate, taps: play(drum => (drum === 'snare' ? snare : 0)), round: 0, step: STEP, total: 32 });

  test('is right when you play along with what you hear', () => {
    const r = judged(0.06);
    expect(r).toMatchObject({ mistakes: 0, good: true });
    expect(r.shift).toBeCloseTo(0, 3);
    for (const hit of r.hits) expect(hit.off).toBeCloseTo(0, 3);
  });
});

describe('one round out of many', () => {
  test('the first beat of the next round is not an extra hit, and a late last hit is not lost', () => {
    const taps = play(() => 0.12, 3);
    for (const round of [0, 1, 2]) expect(judge(taps, round)).toMatchObject({ mistakes: 0, extra: [] });
  });

  test('an early first beat belongs to its own round', () => {
    const taps = play((_, slot) => (slot === 0 ? -0.07 : 0), 2);
    expect(judge(taps, 1).hits.find(h => h.slot === 0)!.verdict).toBe('early');
    expect(judge(taps, 0).extra).toEqual([]);
  });

  test('tapping along with the four clicks does not count', () => {
    const taps = [...[-16, -12, -8, -4].map(slot => ({ drum: 'kick' as const, t: slot * STEP })), ...play(() => 0)];
    expect(judge(taps)).toMatchObject({ mistakes: 0, extra: [] });
  });
});

test('ordinary players pass nearly always, very sloppy ones do not', () => {
  const passes = (noise: number) => {
    let good = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const random = randomFrom(seed);
      if (judge(play(() => 0.07 + sloppiness(random, noise))).good) good++;
    }
    return good / 200;
  };
  expect(passes(0.015)).toBeGreaterThan(0.97);
  expect(passes(0.025)).toBeGreaterThan(0.75);
  expect(passes(0.08)).toBeLessThan(0.1);
});
