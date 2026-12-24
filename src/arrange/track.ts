import { totalSlots } from '../groove/pass.ts';
import { type Feel, habitOffset, resolveLoop } from '../groove/resolve.ts';
import type { Block, Loop, LoopId, PlayHit, Project } from '../types.ts';
import { addFill } from './fills.ts';
import { vary } from './variations.ts';

/** All blocks as one long list of hits. */
export interface Track {
  /** Their places count from the start of the track. */
  hits: PlayHit[];
  bars: number;
  /** The first bar of every block, counted from 0. */
  starts: number[];
}

interface Options { exact: boolean }
type Part = Omit<Block, 'id'>;

/** The loop, as often as it takes to fill the block. What doesn't fit is cut off. */
function repeat(hits: PlayHit[], loopSlots: number, blockSlots: number): PlayHit[] {
  const rounds = Array.from({ length: Math.ceil(blockSlots / loopSlots) }, (_, round) => round * loopSlots);
  return rounds.flatMap(from => hits.map(hit => ({ ...hit, slot: from + hit.slot }))).filter(hit => hit.slot < blockSlots);
}

function join(p: Project, parts: Part[], { exact }: Options): Track {
  const { perBeat } = p;
  const settings = { ...p, exact };
  const loops = new Map<LoopId, { loop: Loop; hits: PlayHit[]; feel: Feel }>(p.loops
    .filter(loop => parts.some(part => part.loop === loop.id))
    .map(loop => [loop.id, { loop, hits: resolveLoop(loop, settings), feel: habitOffset(loop, settings) }]));

  const track: Track = { hits: [], bars: 0, starts: [] };
  for (const { loop: id, variation, bars, fill } of parts) {
    const { loop, hits, feel } = loops.get(id)!;
    const shape = { perBeat, bars, feel };
    const varied = vary(repeat(hits, totalSlots(loop.bars, perBeat), bars * 4 * perBeat), variation, shape);
    const start = track.bars * 4 * perBeat;
    for (const hit of fill === undefined ? varied : addFill(varied, fill, shape)) {
      const slot = start + hit.slot;
      // The player remembers by id what has sounded. With its moment in it, a hit that moves counts as a new
      // one. In twelfths of a beat, a moment has the same number for straight beats and for triplets.
      track.hits.push({ ...hit, slot, id: `${hit.drum}/${(slot * 12) / perBeat}` });
    }
    track.starts.push(track.bars);
    track.bars += bars;
  }
  return track;
}

export const trackOf = (p: Project, o: Options): Track => join(p, p.track, o);

/** One loop, once, as if it were a track. */
export const loopAsTrack = (p: Project, id: LoopId, o: Options): Track =>
  join(p, p.loops.filter(loop => loop.id === id).map(loop => ({ loop: id, variation: 'full', bars: loop.bars })), o);
