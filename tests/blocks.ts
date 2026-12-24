import type { DrumId, PlayHit } from '../src/types.ts';

/** The hits of one block: the given places in every bar, all 10 ms late. */
export const block = (drums: Partial<Record<DrumId, number[]>>, bars: number): PlayHit[] =>
  (Object.entries(drums) as [DrumId, number[]][]).flatMap(([drum, places]) =>
    Array.from({ length: bars }, (_, bar) => places.map((place): PlayHit => {
      const slot = bar * 16 + place;
      return { id: `${drum}/${slot}`, drum, slot, offset: 0.01, vel: 0.7 };
    })).flat());

/** The places of one drum, in order. */
export const at = (hits: PlayHit[], drum: DrumId): number[] =>
  hits.filter(h => h.drum === drum).map(h => h.slot).sort((a, b) => a - b);
