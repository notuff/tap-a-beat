import { loopNotes } from '../groove/pass.ts';
import type { Block, LoopId, Project } from '../types.ts';

export const loopsWithHits = (p: Project): LoopId[] =>
  p.loops.filter(loop => loopNotes(loop, p.perBeat).length).map(loop => loop.id);

/** "Build it for me": a track of 34 bars from the loops that have hits. The first is the main one, the second gives variety. */
export function buildBlocks(p: Project, newId: () => string): Block[] {
  const [main, second] = loopsWithHits(p);
  if (!main) return [];
  const blocks: Omit<Block, 'id'>[] = [
    { loop: main, variation: 'light', bars: 4 },
    { loop: main, variation: 'full', bars: 8, fill: 0 },
    second ? { loop: second, variation: 'full', bars: 8 } : { loop: main, variation: 'lift', bars: 8 },
    { loop: main, variation: 'bare', bars: 2 },
    { loop: main, variation: 'full', bars: 8, fill: 1 },
    { loop: main, variation: 'light', bars: 4 },
  ];
  return blocks.map(block => ({ id: newId(), ...block }));
}
