// Changes to the loops and blocks of a project. Each gives back the same project when nothing
// changes, because then there is nothing to undo either.
import type { Bars, Block, LoopId, Project } from '../types.ts';
import { newId } from './project.ts';

const LOOP_IDS: LoopId[] = ['A', 'B', 'C', 'D'];

/** The lengths a block can have. */
export const BLOCK_BARS = [1, 2, 3, 4, 6, 8, 12, 16];
/** Ten minutes at the slowest tempo. */
export const MAX_TRACK_BARS = 128;
export const NEW_BLOCK_BARS = 4;

export const trackBars = (p: Project): number => p.track.reduce((sum, block) => sum + block.bars, 0);

/** True when so many bars can still be added. */
export const hasRoom = (p: Project, bars: number): boolean => trackBars(p) + bars <= MAX_TRACK_BARS;

/** Adds an empty loop under the first free letter. */
export function addLoop(p: Project, bars: Bars): Project {
  const id = LOOP_IDS.find(letter => !p.loops.some(loop => loop.id === letter));
  if (!id) return p;
  const loops = [...p.loops, { id, bars, passes: [], edits: [] }];
  return { ...p, loops: loops.sort((a, b) => a.id.localeCompare(b.id)) };
}

/** Takes a loop away, with the blocks that play it. The last loop stays. */
export function removeLoop(p: Project, id: LoopId): Project {
  if (p.loops.length < 2 || !p.loops.some(loop => loop.id === id)) return p;
  return { ...p, loops: p.loops.filter(loop => loop.id !== id), track: p.track.filter(block => block.loop !== id) };
}

const indexOf = (p: Project, id: string): number => p.track.findIndex(block => block.id === id);

function insert(p: Project, at: number, block: Block): Project {
  return hasRoom(p, block.bars) ? { ...p, track: p.track.toSpliced(at, 0, block) } : p;
}

/** Puts a new block behind the block `after`, or at the end. */
export function addBlock(p: Project, loop: LoopId, after?: string): Project {
  if (!p.loops.some(l => l.id === loop)) return p;
  const at = after === undefined ? -1 : indexOf(p, after);
  return insert(p, at < 0 ? p.track.length : at + 1, { id: newId(), loop, variation: 'full', bars: NEW_BLOCK_BARS });
}

export function copyBlock(p: Project, id: string): Project {
  const at = indexOf(p, id);
  return at < 0 ? p : insert(p, at + 1, { ...p.track[at], id: newId() });
}

/** `fill: undefined` takes the fill away. */
export function changeBlock(p: Project, id: string, patch: Partial<Omit<Block, 'id'>>): Project {
  const at = indexOf(p, id);
  if (at < 0) return p;
  const old = p.track[at];
  const block: Block = { ...old, ...patch };
  if (block.fill === undefined) delete block.fill;
  const isSame = block.loop === old.loop && block.variation === old.variation && block.bars === old.bars && block.fill === old.fill;
  if (isSame || !hasRoom(p, block.bars - old.bars)) return p;
  return { ...p, track: p.track.with(at, block) };
}

export const removeBlock = (p: Project, id: string): Project =>
  (indexOf(p, id) < 0 ? p : { ...p, track: p.track.filter(block => block.id !== id) });

/** `to` is where the block ends up, counted from 0. */
export function moveBlock(p: Project, id: string, to: number): Project {
  const from = indexOf(p, id);
  const target = Math.max(0, Math.min(p.track.length - 1, to));
  if (from < 0 || target === from) return p;
  return { ...p, track: p.track.toSpliced(from, 1).toSpliced(target, 0, p.track[from]) };
}
