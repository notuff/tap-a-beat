import { makePass } from '../src/groove/pass.ts';
import { analyseLoop, tidyDev } from '../src/groove/habit.ts';
import type { Bars, DrumId, Tap } from '../src/types.ts';

/** Simulated players whose true habit we know, so a tidied loop can be compared with it. */
export const PATTERNS = {
  backbeat: { kick: [0, 8, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
  sparse: { kick: [0, 8], snare: [4, 12] },
  sync16: { kick: [0, 3, 6, 10], snare: [4, 12], hat: [2, 6, 10, 14] },
} satisfies Record<string, Partial<Record<DrumId, number[]>>>;

const FEELS = {
  laidback: (drum: DrumId, slot: number) => (drum === 'snare' ? 0.02 : drum === 'hat' && slot % 4 === 2 ? 0.012 : 0),
  pushed: (drum: DrumId) => (drum === 'snare' ? -0.012 : 0),
  none: () => 0,
};

export interface SimulateOptions {
  pattern: keyof typeof PATTERNS;
  feel: keyof typeof FEELS;
  bars: Bars;
  bpm: number;
  noise: number;
  delay: number;
  seed: number;
}

export function randomFrom(seed: number): { next(): number; gauss(): number } {
  let state = seed * 0x9e3779b9;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, gauss: () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()) };
}

/** What a sloppy hand adds: normal wobble, and now and then a slip of 40 ms. */
export function sloppiness(random: ReturnType<typeof randomFrom>, noise: number): number {
  const slip = random.next() < 0.06 ? (random.next() < 0.5 ? -0.04 : 0.04) : 0;
  return random.gauss() * noise + slip;
}

export function simulate(o: SimulateOptions): { taps: Tap[]; truth(drum: DrumId, slot: number): number } {
  const random = randomFrom(o.seed);
  const step = 60 / o.bpm / 4;
  const truth = (drum: DrumId, slot: number) => FEELS[o.feel](drum, slot);
  const taps: Tap[] = [];
  for (let bar = 0; bar < o.bars; bar++) {
    for (const [drum, slots] of Object.entries(PATTERNS[o.pattern]) as [DrumId, number[]][]) {
      for (const inBar of slots) {
        const slot = bar * 16 + inBar;
        taps.push({ drum, t: slot * step + truth(drum, slot) + o.delay + sloppiness(random, o.noise) });
      }
    }
  }
  return { taps, truth };
}

/** Typical error in ms. The average difference is removed first, because a loop that is late as a whole sounds the same. */
export function rmsError(pairs: [got: number, want: number][]): number {
  const diffs = pairs.map(([got, want]) => got - want);
  const mean = diffs.reduce((a, d) => a + d, 0) / diffs.length;
  return Math.sqrt(diffs.reduce((a, d) => a + (d - mean) ** 2, 0) / diffs.length) * 1000;
}

export function averageErrors(o: Omit<SimulateOptions, 'seed'>, runs: number) {
  const sum = { asPlayed: 0, exactGrid: 0, tidy80: 0, onlyHabit: 0 };
  for (let seed = 1; seed <= runs; seed++) {
    const { taps, truth } = simulate({ ...o, seed });
    const pass = makePass('p', taps, { bpm: o.bpm, perBeat: 4 });
    const { notes } = analyseLoop({ id: 'A', bars: o.bars, passes: [pass], edits: [] }, 4);
    const error = (version: (n: (typeof notes)[number]) => number) => rmsError(notes.map(n => [version(n), truth(n.drum, n.slot)]));
    sum.asPlayed += error(n => n.dev);
    sum.exactGrid += error(() => 0);
    sum.tidy80 += error(n => tidyDev(n, 0.8));
    sum.onlyHabit += error(n => tidyDev(n, 1));
  }
  return { asPlayed: sum.asPlayed / runs, exactGrid: sum.exactGrid / runs, tidy80: sum.tidy80 / runs, onlyHabit: sum.onlyHabit / runs };
}
