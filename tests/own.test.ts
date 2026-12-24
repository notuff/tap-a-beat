import { describe, expect, test } from 'bun:test';
import { resolveLoop } from '../src/groove/resolve.ts';
import { hitsOf } from '../src/practice/beats.ts';
import { ownLoops } from '../src/practice/own.ts';
import { addEdit } from '../src/store/project.ts';
import type { Bars, DrumId, Edit, Loop, LoopId, Project } from '../src/types.ts';
import { loopWith, projectWith } from './loops.ts';

let nextId = 0;
const add = (drum: DrumId, slot: number): Edit => ({ kind: 'add', id: `added-${nextId++}`, drum, slot, vel: 0.75 });
/** A loop put in by hand, with hits on exactly these places. */
const drawn = (id: LoopId, bars: Bars, hits: [DrumId, number][]): Loop => ({ id, bars, passes: [], edits: hits.map(hit => add(...hit)) });
const piecesOf = (...loops: Loop[]) => ownLoops(projectWith(...loops))[0].pieces;
const BACKBEAT = { kick: [0, 8], snare: [4, 12] };

describe('cutting a loop into pieces', () => {
  test('two bars are one piece, named after the loop', () => {
    const own = ownLoops(projectWith(loopWith('A', 2, BACKBEAT)));
    expect(own).toHaveLength(1);
    expect(own[0]).toMatchObject({ loop: 'A', name: 'Loop A', bars: 2 });
    expect(own[0].pieces.map(p => p.beat.name)).toEqual(['Loop A']);
    expect(own[0].pieces[0].beat).toMatchObject({ bpm: 95, perBeat: 4, steps: ['kick', 'snare'] });
    expect(own[0].pieces[0].beat.lanes).toEqual({ kick: 'x.......x.......', snare: '....x.......x...' });
  });

  test('equal halves are one piece, different halves are two', () => {
    expect(piecesOf(loopWith('A', 4, BACKBEAT)).map(p => p.beat.name)).toEqual(['Loop A']);
    const pieces = piecesOf(drawn('B', 4, [['kick', 0], ['kick', 32], ['kick', 40]]));
    expect(pieces.map(p => p.label)).toEqual(['Bars 1-2', 'Bars 3-4']);
    expect(pieces.map(p => p.beat.name)).toEqual(['Loop B, bars 1-2', 'Loop B, bars 3-4']);
    expect(pieces.map(p => hitsOf(p.beat, ['kick']).map(h => h.slot))).toEqual([[0], [0, 8]]);
  });

  test('a piece that comes back names all its places', () => {
    const pieces = piecesOf(drawn('A', 8, [['kick', 0], ['snare', 36], ['kick', 64], ['snare', 100]]));
    expect(pieces.map(p => p.label)).toEqual(['Bars 1-2, 5-6', 'Bars 3-4, 7-8']);
  });

  test('two different bars stay two bars', () => {
    const [{ beat }] = piecesOf(drawn('A', 2, [['kick', 0], ['kick', 16], ['tom', 30]]));
    expect(beat.lanes).toEqual({ kick: 'x...............x...............', tom: '..............................x.' });
  });

  test('empty pieces and empty loops are left out', () => {
    expect(piecesOf(drawn('A', 4, [['kick', 40]])).map(p => p.label)).toEqual(['Bars 3-4']);
    expect(ownLoops(projectWith(loopWith('A', 4, {}), loopWith('B', 2, BACKBEAT))).map(o => o.loop)).toEqual(['B']);
    expect(ownLoops(projectWith(loopWith('A', 4, {})))).toEqual([]);
  });

  test('the drums come in a fixed order, whatever was played first', () => {
    const [{ beat }] = piecesOf(drawn('A', 2, [['tom', 0], ['openhat', 1], ['hat', 2], ['clap', 3], ['snare', 4], ['kick', 5]]));
    expect(beat.steps).toEqual(['kick', 'snare', 'clap', 'hat', 'openhat', 'tom']);
  });

  test('works for triplets', () => {
    const [own] = ownLoops({ ...projectWith(drawn('A', 4, [['kick', 0], ['kick', 24], ['hat', 47]])), perBeat: 3 });
    expect(own.pieces.map(p => p.beat.lanes)).toEqual([
      { kick: 'x.......................' },
      { kick: 'x.......................', hat: '.......................x' },
    ]);
  });
});

test('every hit keeps the timing and loudness the loop has', () => {
  const project = projectWith(loopWith('A', 4, { kick: [0, 8], snare: [4, 12], hat: [0, 2, 4] }, { snare: 0.03 }));
  const [{ beat }] = ownLoops(project)[0].pieces;
  const played = resolveLoop(project.loops[0], { ...project, exact: false }).filter(h => h.slot < 32);
  expect(beat.played!.size).toBe(played.length);
  for (const { drum, slot, offset, vel } of played) expect(beat.played!.get(`${drum}/${slot}`)).toEqual({ late: offset, vel });
  expect(beat.played!.get('snare/4')!.late).toBeGreaterThan(0.015);
});

describe('the id, which progress is kept under', () => {
  const id = (p: Project) => ownLoops(p)[0].pieces[0].beat.id;
  const project = projectWith(loopWith('A', 2, BACKBEAT, { snare: 0.02 }));

  test('changes with a hit and with the tempo, and comes back when they do', () => {
    const more = addEdit(project, 'A', add('hat', 3));
    expect(new Set([id(project), id(more), id({ ...project, bpm: 120 })]).size).toBe(3);
    const hat = more.loops[0].edits[0] as Edit & { id: string };
    expect(id(addEdit(more, 'A', { kind: 'delete', hit: hat.id }))).toBe(id(project));
  });

  test('stays the same with the slider, another name or a copy', () => {
    expect(id({ ...project, tidy: 0, name: 'Other', id: 'other' })).toBe(id(project));
  });

  test('differs for equal pieces of two loops, because both can be chosen', () => {
    const ids = ownLoops(projectWith(loopWith('A', 2, BACKBEAT), loopWith('B', 2, BACKBEAT))).map(o => o.pieces[0].beat.id);
    expect(new Set(ids).size).toBe(2);
  });
});
