import type { Bars, Edit, Loop, LoopId, Pass, PerBeat, Project } from '../types.ts';

export const MIN_BPM = 50;
export const MAX_BPM = 180;

/** crypto.randomUUID only exists on https and localhost, and testing on a tablet needs neither. */
export function newId(): string {
  return [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('');
}

export function newProject(now: number, name = 'Beat 1'): Project {
  return {
    version: 2,
    id: newId(),
    name,
    bpm: 95,
    perBeat: 4,
    tidy: 0.8,
    naturalVolume: true,
    loops: [{ id: 'A', bars: 4, passes: [], edits: [] }],
    track: [],
    savedAt: now,
  };
}

/** Whatever was typed, the result is a tempo that can be played. */
export function clampBpm(input: unknown, fallback: number): number {
  const isNumber = typeof input === 'number' || (typeof input === 'string' && input.trim() !== '');
  const bpm = isNumber ? Number(input) : NaN;
  if (!Number.isFinite(bpm)) return fallback;
  return Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(bpm)));
}

function changeLoop(p: Project, loopId: LoopId, change: (loop: Loop) => Loop): Project {
  return { ...p, loops: p.loops.map(loop => (loop.id === loopId ? change(loop) : loop)) };
}

export const addPass = (p: Project, loopId: LoopId, pass: Pass): Project =>
  changeLoop(p, loopId, loop => ({ ...loop, passes: [...loop.passes, pass] }));

/** Also notes which passes the edit came after, so that later layers go on top of it. */
export const addEdit = (p: Project, loopId: LoopId, edit: Edit): Project =>
  changeLoop(p, loopId, loop => ({ ...loop, edits: [...loop.edits, { ...edit, after: loop.passes.length }] }));

/** True once a loop has taps or hits put in by hand. Their places depend on the length and feel. */
export const isStarted = (loop: Loop): boolean => loop.passes.length > 0 || loop.edits.length > 0;

/** The length of a loop is fixed once something is in it. */
export function setBars(p: Project, loopId: LoopId, bars: Bars): Project {
  if (p.loops.some(loop => loop.id === loopId && isStarted(loop))) return p;
  return changeLoop(p, loopId, loop => ({ ...loop, bars }));
}

/** Straight or triplets is fixed once anything is in any loop. */
export function setFeel(p: Project, perBeat: PerBeat): Project {
  return p.loops.some(isStarted) ? p : { ...p, perBeat };
}
