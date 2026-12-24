import type { DrumId, PerBeat, PlayHit } from '../types.ts';
import type { BlockShape } from './variations.ts';

/**
 * The runs a block can end with, one sign per place in half a bar: s snare, t tom, . nothing.
 * Projects store the number of a run, so only add new ones at the end and never change one.
 */
const RUNS: Record<PerBeat, string[]> = {
  4: ['s.s.t.t.', 's.sst.tt', 'sssstttt', '..s.s.tt', 's..s..t.', 's.tts.tt'],
  3: ['s.st.t', 'sssttt', 's..s.t', '..s.tt'],
};
const DRUMS: Record<string, DrumId> = { s: 'snare', t: 'tom' };

/** A run gets louder from its first place to its last. */
const SOFTEST = 0.6;
const LOUDEST = 0.95;

/** The run after this one. After the last it starts again from the front. */
export const nextFill = (fill: number, perBeat: PerBeat): number => (fill + 1) % RUNS[perBeat].length;

/** Replaces the last half bar of a block by a run on snare and tom, played with the player's own habit. */
export function addFill(hits: PlayHit[], fill: number, { perBeat, bars, feel }: BlockShape): PlayHit[] {
  const run = [...RUNS[perBeat][fill % RUNS[perBeat].length]];
  const start = bars * 4 * perBeat - run.length;
  const played = run.flatMap((sign, i): PlayHit[] => {
    const drum = DRUMS[sign];
    if (!drum) return [];
    const slot = start + i;
    const vel = SOFTEST + ((LOUDEST - SOFTEST) * i) / (run.length - 1);
    return [{ id: `${drum}/${slot}`, drum, slot, offset: feel(drum, slot), vel }];
  });
  return [...hits.filter(hit => hit.slot < start), ...played];
}
