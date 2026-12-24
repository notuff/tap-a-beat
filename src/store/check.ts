// Reads projects from files and from the browser's storage. Anything can be in there, so every
// field is checked, and only the fields we know are taken over.
import { totalSlots } from '../groove/pass.ts';
import type { Bars, Block, DrumId, Edit, Loop, LoopId, Pass, PerBeat, Project, Tap, Variation } from '../types.ts';
import { MAX_BPM, MIN_BPM } from './project.ts';
import { BLOCK_BARS, MAX_TRACK_BARS } from './track.ts';

const VERSION = 2;

class Broken extends Error {}

type Fields = Record<string, unknown>;

function object(x: unknown): Fields {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) throw new Broken();
  return x as Fields;
}

function list<T>(x: unknown, read: (item: unknown) => T): T[] {
  if (!Array.isArray(x)) throw new Broken();
  return x.map(read);
}

function number(x: unknown, min = -Infinity, max = Infinity): number {
  if (typeof x !== 'number' || !Number.isFinite(x) || x < min || x > max) throw new Broken();
  return x;
}

function whole(x: unknown, max: number): number {
  const n = number(x, 0, max);
  if (!Number.isInteger(n)) throw new Broken();
  return n;
}

function text(x: unknown): string {
  if (typeof x !== 'string' || !x) throw new Broken();
  return x;
}

function oneOf<T>(x: unknown, allowed: readonly T[]): T {
  if (!allowed.includes(x as T)) throw new Broken();
  return x as T;
}

const DRUMS: readonly DrumId[] = ['kick', 'snare', 'clap', 'hat', 'openhat', 'tom'];
const LOOPS: readonly LoopId[] = ['A', 'B', 'C', 'D'];
const VARIATIONS: readonly Variation[] = ['full', 'light', 'bare', 'lift'];
const HIGHEST_FILL = 999;
const drum = (x: unknown) => oneOf(x, DRUMS);
const bpm = (x: unknown) => number(x, MIN_BPM, MAX_BPM);
const vel = (x: unknown) => number(x, 0, 1);

function readTap(x: unknown): Tap {
  const o = object(x);
  const tap: Tap = { drum: drum(o.drum), t: number(o.t) };
  return o.vel === undefined ? tap : { ...tap, vel: vel(o.vel) };
}

function readPass(x: unknown): Pass {
  const o = object(x);
  return {
    id: text(o.id),
    bpm: bpm(o.bpm),
    taps: list(o.taps, readTap),
    shift: number(o.shift),
    shiftFrom: oneOf(o.shiftFrom, ['kick', 'remembered', 'self'] as const),
  };
}

function readEdit(x: unknown, total: number, passes: number): Edit {
  const o = object(x);
  const slot = () => whole(o.slot, total - 1);
  // The first saved beats don't have it yet. There, edits came after every pass.
  const after = o.after === undefined ? passes : whole(o.after, passes);
  switch (o.kind) {
    case 'delete': return { kind: 'delete', hit: text(o.hit), after };
    case 'move': return { kind: 'move', hit: text(o.hit), slot: slot(), after };
    case 'vel': return { kind: 'vel', hit: text(o.hit), vel: vel(o.vel), after };
    case 'add': return { kind: 'add', id: text(o.id), drum: drum(o.drum), slot: slot(), vel: vel(o.vel), after };
    default: throw new Broken();
  }
}

function readLoop(x: unknown, perBeat: PerBeat): Loop {
  const o = object(x);
  const bars = oneOf<Bars>(o.bars, [2, 4, 8]);
  const passes = list(o.passes, readPass);
  return {
    id: oneOf(o.id, LOOPS),
    bars,
    passes,
    edits: list(o.edits, edit => readEdit(edit, totalSlots(bars, perBeat), passes.length)),
  };
}

function readBlock(x: unknown, loops: Loop[]): Block {
  const o = object(x);
  const block: Block = {
    id: text(o.id),
    loop: oneOf(o.loop, loops.map(loop => loop.id)),
    variation: oneOf(o.variation, VARIATIONS),
    bars: oneOf(o.bars, BLOCK_BARS),
  };
  return o.fill === undefined ? block : { ...block, fill: whole(o.fill, HIGHEST_FILL) };
}

function readTrack(x: unknown, loops: Loop[]): Block[] {
  const track = list(x, block => readBlock(block, loops));
  if (hasDoubles(track) || track.reduce((sum, block) => sum + block.bars, 0) > MAX_TRACK_BARS) throw new Broken();
  return track;
}

const hasDoubles = (items: { id: string }[]): boolean => new Set(items.map(item => item.id)).size < items.length;

function readProject(o: Fields): Project {
  const perBeat = oneOf<PerBeat>(o.perBeat, [4, 3]);
  const loops = list(o.loops, loop => readLoop(loop, perBeat));
  if (!loops.length || hasDoubles(loops)) throw new Broken();
  return {
    version: VERSION,
    id: text(o.id),
    name: text(o.name),
    bpm: bpm(o.bpm),
    perBeat,
    tidy: number(o.tidy, 0, 1),
    naturalVolume: oneOf(o.naturalVolume, [true, false]),
    loops,
    // Version 1 had no track yet.
    track: o.version === 1 ? [] : readTrack(o.track, loops),
    savedAt: number(o.savedAt),
  };
}

export type ReadResult = { ok: true; project: Project } | { ok: false; why: 'newer' | 'broken' };

export function parseProject(json: string): ReadResult {
  try {
    const o = object(JSON.parse(json));
    if (typeof o.version === 'number' && o.version > VERSION) return { ok: false, why: 'newer' };
    oneOf(o.version, [1, VERSION]);
    return { ok: true, project: readProject(o) };
  } catch {
    return { ok: false, why: 'broken' };
  }
}
