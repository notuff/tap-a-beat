import { expect, test } from 'bun:test';
import { addBlock, addLoop, changeBlock, copyBlock, moveBlock, removeBlock, removeLoop, trackBars } from '../src/store/track.ts';
import type { Project } from '../src/types.ts';
import { loopWith, projectWith } from './loops.ts';

const beat = { kick: [0, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] };
const p = projectWith(loopWith('A', 2, beat));
const names = (q: Project) => q.track.map(b => `${b.loop}${b.bars}`);

test('loops get the first free letter, up to four, in order', () => {
  const four = addLoop(addLoop(addLoop(p, 4), 2), 8);
  expect(four.loops.map(l => `${l.id}${l.bars}`)).toEqual(['A2', 'B4', 'C2', 'D8']);
  expect(addLoop(four, 4)).toBe(four);
  expect(addLoop(removeLoop(four, 'B'), 4).loops.map(l => l.id)).toEqual(['A', 'B', 'C', 'D']);
});

test('removing a loop takes its blocks along, and the last loop stays', () => {
  const two = addBlock(addBlock(addLoop(p, 4), 'A'), 'B');
  expect(names(two)).toEqual(['A4', 'B4']);
  expect(names(removeLoop(two, 'B'))).toEqual(['A4']);
  expect(removeLoop(p, 'A')).toBe(p);
  expect(removeLoop(two, 'C')).toBe(two);
});

test('a new block is full, 4 bars, and comes at the end or behind another one', () => {
  const one = addBlock(p, 'A');
  expect(one.track[0]).toEqual({ id: expect.any(String), loop: 'A', variation: 'full', bars: 4 });
  const two = addBlock(changeBlock(one, one.track[0].id, { bars: 8 }), 'A');
  expect(names(addBlock(changeBlock(two, two.track[1].id, { bars: 2 }), 'A', two.track[0].id))).toEqual(['A8', 'A4', 'A2']);
  expect(addBlock(p, 'D')).toBe(p); // that loop is not there
});

test('blocks: copy, move, change, remove', () => {
  let q = addBlock(addBlock(p, 'A'), 'A');
  q = changeBlock(q, q.track[0].id, { bars: 8, fill: 2 });
  expect(names(q)).toEqual(['A8', 'A4']);
  expect(names(moveBlock(q, q.track[0].id, 1))).toEqual(['A4', 'A8']);
  expect(names(moveBlock(q, q.track[0].id, 9))).toEqual(['A4', 'A8']);
  expect(moveBlock(q, q.track[0].id, -3)).toBe(q);
  const copied = copyBlock(q, q.track[0].id);
  expect(names(copied)).toEqual(['A8', 'A8', 'A4']);
  expect(copied.track[1].fill).toBe(2);
  expect(new Set(copied.track.map(b => b.id)).size).toBe(3);
  expect('fill' in changeBlock(q, q.track[0].id, { fill: undefined }).track[0]).toBe(false);
  expect(changeBlock(q, q.track[0].id, { bars: 8 })).toBe(q);
  expect(names(removeBlock(q, q.track[0].id))).toEqual(['A4']);
});

test('a block that is not there changes nothing', () => {
  for (const same of [changeBlock(p, 'x', { bars: 8 }), copyBlock(p, 'x'), removeBlock(p, 'x'), moveBlock(p, 'x', 0)]) expect(same).toBe(p);
});

test('never more than 128 bars', () => {
  let q = p;
  for (let i = 0; i < 40; i++) q = addBlock(q, 'A');
  expect(trackBars(q)).toBe(128);
  expect(changeBlock(q, q.track[0].id, { bars: 8 })).toBe(q);
  expect(copyBlock(q, q.track[0].id)).toBe(q);
  expect(trackBars(changeBlock(q, q.track[0].id, { bars: 2 }))).toBe(126);
});
