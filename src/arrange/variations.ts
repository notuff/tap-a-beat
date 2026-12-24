import { type Feel, PLAIN_VEL } from '../groove/resolve.ts';
import type { DrumId, PerBeat, PlayHit, Variation } from '../types.ts';

/** What it takes to add hits to a block. */
export interface BlockShape { perBeat: PerBeat; bars: number; feel: Feel }

const only = (hits: PlayHit[], drums: DrumId[]): PlayHit[] => hits.filter(hit => drums.includes(hit.drum));

/** An open hi-hat at the start of every second bar. It takes the place, and the timing, of a closed one. */
function lift(hits: PlayHit[], { perBeat, bars, feel }: BlockShape): PlayHit[] {
  const lifted = [...hits];
  for (let slot = 0; slot < bars * 4 * perBeat; slot += 8 * perBeat) {
    if (hits.some(hit => hit.drum === 'openhat' && hit.slot === slot)) continue;
    const closed = lifted.findIndex(hit => hit.drum === 'hat' && hit.slot === slot);
    const offset = closed < 0 ? feel('openhat', slot) : lifted[closed].offset;
    if (closed >= 0) lifted.splice(closed, 1);
    lifted.push({ id: `openhat/${slot}`, drum: 'openhat', slot, offset, vel: PLAIN_VEL });
  }
  return lifted;
}

function select(hits: PlayHit[], variation: Variation, shape: BlockShape): PlayHit[] {
  switch (variation) {
    case 'full': return hits;
    case 'light': return hits.filter(hit => hit.drum !== 'snare' && hit.drum !== 'clap');
    case 'bare': return hits.some(hit => hit.drum === 'kick') ? only(hits, ['kick']) : only(hits, ['hat', 'openhat']);
    case 'lift': return hits.length ? lift(hits, shape) : hits;
  }
}

/**
 * The hits of one block in another variation. Their places count from the start of the block.
 * When a variation would leave nothing, such as Light for a loop of only snare, the loop stays as it is.
 */
export function vary(hits: PlayHit[], variation: Variation, shape: BlockShape): PlayHit[] {
  const left = select(hits, variation, shape);
  return left.length ? left : hits;
}
