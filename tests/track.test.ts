import { describe, expect, test } from 'bun:test';
import { buildBlocks } from '../src/arrange/build.ts';
import { loopAsTrack, trackOf } from '../src/arrange/track.ts';
import { resolveLoop } from '../src/groove/resolve.ts';
import { addEdit } from '../src/store/project.ts';
import type { Block, Loop, PlayHit, Project } from '../src/types.ts';
import { loopWith, projectWith } from './loops.ts';

const beat = { kick: [0, 8], snare: [4, 12], hat: [0, 4, 8, 12] };
const A = loopWith('A', 2, beat, { snare: 0.02 });
const ids = () => { let n = 0; return () => `b${n++}`; };
const built = (...loops: Loop[]): Project => { const p = projectWith(...loops); return { ...p, track: buildBlocks(p, ids()) }; };
const withBlocks = (p: Project, ...blocks: Omit<Block, 'id'>[]): Project => ({ ...p, track: blocks.map((b, i) => ({ id: `b${i}`, ...b })) });
const short = (p: Project) => p.track.map(b => `${b.loop} ${b.variation} ${b.bars}${b.fill === undefined ? '' : ' fill'}`);

describe('build it for me', () => {
  test('from one loop', () => {
    const p = built(A);
    expect(short(p)).toEqual(['A light 4', 'A full 8 fill', 'A lift 8', 'A bare 2', 'A full 8 fill', 'A light 4']);
    expect([p.track[1].fill, p.track[4].fill]).toEqual([0, 1]);
    const { bars, starts } = trackOf(p, { exact: false });
    expect(bars).toBe(34);
    expect(starts).toEqual([0, 4, 12, 20, 22, 30]);
  });

  test('a second loop takes the place of lift, an empty one does not', () => {
    expect(short(built(A, loopWith('B', 4, beat)))[2]).toBe('B full 8');
    expect(short(built(A, loopWith('B', 4, {})))[2]).toBe('A lift 8');
    expect(short(built(loopWith('A', 4, {}), loopWith('C', 2, beat)))[0]).toBe('C light 4');
    expect(short(built(A, loopWith('B', 4, {}), loopWith('D', 2, beat)))[2]).toBe('D full 8');
  });

  test('nothing to build from', () => {
    expect(buildBlocks(projectWith(loopWith('A', 4, {})), ids())).toEqual([]);
  });
});

describe('the track', () => {
  test('a short loop repeats, a long one is cut off', () => {
    const p = withBlocks(projectWith(A, loopWith('B', 8, beat)), { loop: 'A', variation: 'full', bars: 3 }, { loop: 'B', variation: 'full', bars: 1 });
    const { hits, bars } = trackOf(p, { exact: false });
    expect(bars).toBe(4);
    expect(hits.filter(h => h.drum === 'kick').map(h => h.slot)).toEqual([0, 8, 16, 24, 32, 40, 48, 56]);
  });

  test('the loop sounds in the track as it does by itself', () => {
    const p = projectWith(A);
    const plain = (list: PlayHit[]) => list.map(({ drum, slot, offset, vel }) => ({ drum, slot, offset, vel }))
      .sort((a, b) => a.slot - b.slot || a.drum.localeCompare(b.drum));
    const alone = loopAsTrack(p, 'A', { exact: false });
    expect(plain(alone.hits)).toEqual(plain(resolveLoop(A, { ...p, exact: false })));
    expect([alone.bars, alone.starts]).toEqual([2, [0]]);
    expect(alone.hits.some(h => h.offset > 0.01)).toBe(true);
  });

  test('every hit has its own id, made from its moment in the track, for straight and triplets alike', () => {
    const p = built(A);
    const { hits } = trackOf(p, { exact: false });
    expect(new Set(hits.map(h => h.id)).size).toBe(hits.length);
    expect(hits.every(h => h.id === `${h.drum}/${h.slot * 3}`)).toBe(true);
    const triplets = trackOf({ ...p, perBeat: 3 }, { exact: false }).hits;
    expect(triplets.every(h => h.id === `${h.drum}/${h.slot * 4}`)).toBe(true);
  });

  test('hits stay apart when an edit puts two of one drum on the same place', () => {
    const p = addEdit(projectWith(A), 'A', { kind: 'add', id: 'x', drum: 'kick', slot: 0, vel: 0.9 });
    const { hits } = loopAsTrack(p, 'A', { exact: false });
    expect(hits.filter(h => h.drum === 'kick' && h.slot === 0)).toHaveLength(1);
  });

  test('variation and fill count from the start of their block', () => {
    const p = withBlocks(projectWith(A), { loop: 'A', variation: 'bare', bars: 1 }, { loop: 'A', variation: 'lift', bars: 2, fill: 0 });
    const { hits } = trackOf(p, { exact: false });
    expect(hits.filter(h => h.drum === 'openhat').map(h => h.slot)).toEqual([16]);
    expect(hits.filter(h => h.drum === 'tom').map(h => h.slot)).toEqual([44, 46]);
  });

  test('the same project always gives the same hits', () => {
    expect(trackOf(built(A), { exact: false })).toEqual(trackOf(built(A), { exact: false }));
  });

  test('exact means exact, also in fills and lift', () => {
    expect(trackOf(built(A), { exact: true }).hits.every(h => h.offset === 0)).toBe(true);
    expect(trackOf(built(A), { exact: false }).hits.every(h => h.offset === 0)).toBe(false);
  });

  test('without blocks there is nothing', () => {
    expect(trackOf(projectWith(A), { exact: false })).toEqual({ hits: [], bars: 0, starts: [] });
  });
});
