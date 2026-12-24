import { describe, expect, test } from 'bun:test';
import { vary } from '../src/arrange/variations.ts';
import { habitOffset } from '../src/groove/resolve.ts';
import type { PlayHit } from '../src/types.ts';
import { at, block } from './blocks.ts';
import { loopWith } from './loops.ts';

describe('variations', () => {
  const beat = { kick: [0, 8], snare: [4], clap: [12], hat: [0, 4, 8, 12] };
  const o = { perBeat: 4 as const, bars: 4, feel: () => 0.02 };
  const two = { ...o, bars: 2 };
  const drumsIn = (hits: PlayHit[]) => [...new Set(hits.map(h => h.drum))].sort();

  test('full is the loop as it is', () => {
    expect(vary(block(beat, 4), 'full', o)).toEqual(block(beat, 4));
  });

  test('light leaves out snare and clap', () => {
    expect(drumsIn(vary(block(beat, 4), 'light', o))).toEqual(['hat', 'kick']);
  });

  test('bare is the kick, or the hi-hats without a kick', () => {
    expect(drumsIn(vary(block(beat, 4), 'bare', o))).toEqual(['kick']);
    expect(drumsIn(vary(block({ snare: [4], hat: [0], openhat: [6] }, 4), 'bare', o))).toEqual(['hat', 'openhat']);
  });

  test('lift opens the hi-hat at the start of bar 1 and 3, in place of the closed one', () => {
    const lifted = vary(block(beat, 4), 'lift', o);
    expect(at(lifted, 'openhat')).toEqual([0, 32]);
    expect(at(lifted, 'hat')).not.toContain(0);
    expect(at(lifted, 'hat')).not.toContain(32);
    expect(at(lifted, 'hat')).toContain(16);
    expect(lifted.find(h => h.drum === 'openhat')!.offset).toBe(0.01); // that of the hit it replaces
    expect(at(lifted, 'kick')).toEqual(at(block(beat, 4), 'kick'));
  });

  test('lift uses your habit where there was no hi-hat, and keeps an open one that is there', () => {
    expect(vary(block({ kick: [0] }, 2), 'lift', two).find(h => h.drum === 'openhat')!.offset).toBe(0.02);
    const own = vary(block({ openhat: [0] }, 2), 'lift', two);
    expect(own).toEqual(block({ openhat: [0] }, 2));
  });

  test('never silent when the loop is not', () => {
    for (const variation of ['light', 'bare'] as const) {
      expect(at(vary(block({ snare: [4] }, 2), variation, two), 'snare')).toEqual([4, 20]);
    }
    expect(vary([], 'bare', two)).toEqual([]);
    expect(vary([], 'lift', two)).toEqual([]);
  });
});

describe('the habit for hits you never tapped', () => {
  const settings = { bpm: 95, perBeat: 4 as const, tidy: 0.8, exact: false, naturalVolume: true };
  const loop = loopWith('A', 8, { kick: [0, 8], snare: [4, 12] }, { snare: 0.02 });

  test('follows the drum itself, or one that is like it', () => {
    const feel = habitOffset(loop, settings);
    for (const drum of ['snare', 'tom', 'clap'] as const) expect(feel(drum, 4)).toBeCloseTo(0.02, 2);
    expect(feel('kick', 0)).toBeCloseTo(0, 2);
    expect(feel('hat', 2)).toBe(0);
  });

  test('open and closed hi-hat borrow from each other, tom takes the clap when there is no snare', () => {
    const other = habitOffset(loopWith('A', 8, { kick: [0, 8], clap: [4, 12], hat: [2, 6, 10, 14] }, { clap: 0.03, hat: -0.02 }), settings);
    expect(other('openhat', 2)).toBeCloseTo(-0.02, 2);
    expect(other('openhat', 2)).toBe(other('hat', 2));
    expect(other('tom', 12)).toBe(other('clap', 12));
  });

  test('is zero on the exact beat, and never reaches the next place', () => {
    expect(habitOffset(loop, { ...settings, exact: true })('snare', 4)).toBe(0);
    const late = habitOffset(loopWith('A', 8, { kick: [0, 8], snare: [4, 12] }, { snare: 0.05 }), { ...settings, bpm: 180 });
    expect(late('snare', 4)).toBeCloseTo(60 / 180 / 4 / 3, 6);
  });
});
