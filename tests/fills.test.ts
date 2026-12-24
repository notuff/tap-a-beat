import { expect, test } from 'bun:test';
import { addFill, nextFill } from '../src/arrange/fills.ts';
import type { DrumId } from '../src/types.ts';
import { block } from './blocks.ts';

const o = { perBeat: 4 as const, bars: 2, feel: (drum: DrumId) => (drum === 'snare' ? 0.02 : 0.01) };
const loop = block({ kick: [0, 8, 10], hat: [0, 4, 8, 12] }, 2);

test('the last half bar becomes a run on snare and tom, the rest stays', () => {
  const filled = addFill(loop, 0, o);
  expect(filled.filter(h => h.slot < 24)).toEqual(loop.filter(h => h.slot < 24));
  expect(filled.filter(h => h.slot >= 24).map(h => [h.drum, h.slot])).toEqual([['snare', 24], ['snare', 26], ['tom', 28], ['tom', 30]]);
});

test('with your habit, getting louder', () => {
  const run = addFill(loop, 2, o).filter(h => h.slot >= 24);
  expect(run.map(h => h.offset)).toEqual([0.02, 0.02, 0.02, 0.02, 0.01, 0.01, 0.01, 0.01]);
  expect(run[0].vel).toBeCloseTo(0.6, 6);
  expect(run[7].vel).toBeCloseTo(0.95, 6);
});

test('"try another" gives a different one every time and comes round', () => {
  for (const perBeat of [4, 3] as const) {
    const count = perBeat === 4 ? 6 : 4;
    const seen = new Set<string>();
    let fill = 0;
    for (let i = 0; i < count; i++) {
      seen.add(JSON.stringify(addFill([], fill, { ...o, perBeat })));
      fill = nextFill(fill, perBeat);
    }
    expect(seen.size).toBe(count);
    expect(fill).toBe(0);
  }
});

test('triplets, and a number from a longer list', () => {
  expect(addFill([], 0, { ...o, perBeat: 3 }).map(h => h.slot)).toEqual([18, 20, 21, 23]);
  expect(addFill([], 6, o)).toEqual(addFill([], 0, o));
  expect(nextFill(6, 4)).toBe(1);
});

test('the runs never change, because projects only store their number', () => {
  const run = (fill: number, perBeat: 4 | 3) => {
    const hits = addFill([], fill, { ...o, perBeat, bars: 1 });
    return Array.from({ length: 2 * perBeat }, (_, i) => hits.find(h => h.slot === 2 * perBeat + i)?.drum[0] ?? '.').join('');
  };
  expect([0, 1, 2, 3, 4, 5].map(n => run(n, 4))).toEqual(['s.s.t.t.', 's.sst.tt', 'sssstttt', '..s.s.tt', 's..s..t.', 's.tts.tt']);
  expect([0, 1, 2, 3].map(n => run(n, 3))).toEqual(['s.st.t', 'sssttt', 's..s.t', '..s.tt']);
});
