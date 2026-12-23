import { describe, expect, test } from 'bun:test';
import { makePass } from '../src/groove/pass.ts';
import { resolveLoop } from '../src/groove/resolve.ts';
import type { DrumId, Edit, Loop, PerBeat, Tap } from '../src/types.ts';

const taps = (drum: DrumId, slots: number[], late = 0, bpm = 95, perBeat = 4): Tap[] =>
  slots.map(slot => ({ drum, t: (slot * 60) / bpm / perBeat + late }));
const loopOf = (list: Tap[], edits: Edit[] = [], bpm = 95, perBeat: PerBeat = 4): Loop =>
  ({ id: 'A', bars: 2, passes: [makePass('p1', list, { bpm, perBeat })], edits });
const settings = { bpm: 95, perBeat: 4, tidy: 0.8, exact: false, naturalVolume: true } as const;
const beat = [...taps('kick', [0, 8, 16, 24]), ...taps('snare', [4, 12, 20, 28], 0.02)];

test('exact puts every hit on the grid', () => {
  const hits = resolveLoop(loopOf(beat), { ...settings, exact: true });
  expect(hits).toHaveLength(8);
  expect(hits.every(h => h.offset === 0)).toBe(true);
});

test('otherwise the habit is kept', () => {
  const snare = resolveLoop(loopOf(beat), settings).find(h => h.drum === 'snare')!;
  expect(snare.offset).toBeCloseTo(0.02, 2);
});

describe('added hits', () => {
  const add = (drum: DrumId, slot: number): Edit => ({ kind: 'add', id: 'x1', drum, slot, vel: 0.75 });

  test('get the habit of their drum and place, however far the slider is', () => {
    for (const tidy of [0, 0.8, 1]) {
      const added = resolveLoop(loopOf(beat, [add('snare', 6)]), { ...settings, tidy }).find(h => h.id === 'x1')!;
      expect(added).toMatchObject({ drum: 'snare', slot: 6, vel: 0.75 });
      expect(added.offset).toBeCloseTo(0.02, 2);
    }
  });

  test('replace what was on that place', () => {
    const onEight = resolveLoop(loopOf(beat, [add('kick', 8)]), settings).filter(h => h.drum === 'kick' && h.slot === 8);
    expect(onEight.map(h => h.id)).toEqual(['x1']);
  });

  test('do not change the habit', () => {
    const plain = resolveLoop(loopOf(beat), settings).find(h => h.id === 'p1:4')!;
    const withAdded = resolveLoop(loopOf(beat, [add('snare', 8)]), settings).find(h => h.id === 'p1:4')!;
    expect(withAdded.offset).toBe(plain.offset);
  });

  test('can be moved, made louder and removed like any other hit', () => {
    const move: Edit = { kind: 'move', hit: 'x1', slot: 9 };
    const louder: Edit = { kind: 'vel', hit: 'x1', vel: 0.9 };
    const find = (edits: Edit[]) => resolveLoop(loopOf(beat, edits), settings).find(h => h.id === 'x1');
    expect(find([add('tom', 6), move, louder])).toMatchObject({ slot: 9, vel: 0.9 });
    expect(find([add('tom', 6), { kind: 'delete', hit: 'x1' }])).toBeUndefined();
  });
});

describe('tempo', () => {
  const loop60 = loopOf([...taps('kick', [0, 8, 16, 24], 0, 60), ...taps('snare', [4, 12], 0.045, 60)], [], 60);
  const snareAt = (bpm: number) => resolveLoop(loop60, { ...settings, bpm, tidy: 0 }).find(h => h.drum === 'snare')!.offset;

  test('a faster tempo limits early and late to a third of a step', () => {
    expect(snareAt(180)).toBeCloseTo(0.0278, 3);
  });
  test('that also goes for a hit added by hand', () => {
    const edits: Edit[] = [{ kind: 'add', id: 'x1', drum: 'snare', slot: 20, vel: 0.75 }];
    const added = resolveLoop({ ...loop60, edits }, { ...settings, bpm: 180 }).find(h => h.id === 'x1')!;
    expect(added.offset).toBeCloseTo(0.0278, 3);
  });
  test('at the recorded tempo or slower nothing is limited', () => {
    expect(snareAt(60)).toBeCloseTo(0.045, 3);
    expect(snareAt(50)).toBeCloseTo(0.045, 3);
  });
});

describe('natural volume', () => {
  const velOf = (slot: number, o: { perBeat?: PerBeat; vel?: number; naturalVolume?: boolean } = {}) => {
    const perBeat = o.perBeat ?? 4;
    const hat = { ...taps('hat', [slot], 0, 95, perBeat)[0], vel: o.vel };
    const loop = loopOf([...taps('kick', [0, 2 * perBeat], 0, 95, perBeat), hat], [], 95, perBeat);
    return resolveLoop(loop, { ...settings, perBeat, naturalVolume: o.naturalVolume ?? true }).find(h => h.drum === 'hat')!.vel;
  };

  test('makes hits between the beats softer', () => {
    expect(velOf(0)).toBeCloseTo(0.75);
    expect(velOf(2)).toBeCloseTo(0.6);
    expect(velOf(1)).toBeCloseTo(0.49, 2);
    expect(velOf(3)).toBeCloseTo(0.49, 2);
    expect(velOf(1, { perBeat: 3 })).toBeCloseTo(0.5625);
  });
  test('leaves accents and touch alone', () => {
    expect(velOf(1, { vel: 1 })).toBe(1);
    expect(velOf(1, { vel: 0.63 })).toBe(0.63);
  });
  test('can be switched off', () => {
    expect(velOf(1, { naturalVolume: false })).toBe(0.75);
  });
});
