import type { Loop, PerBeat, PlayHit } from '../types.ts';
import { analyseLoop, tidyDev } from './habit.ts';

export interface PlaySettings { bpm: number; perBeat: PerBeat; tidy: number; exact: boolean; naturalVolume: boolean }

/** How loud a hit is when the input could not measure it. */
export const PLAIN_VEL = 0.75;

/** Hits between the beats are usually played a little softer. */
export function naturalVel(slot: number, perBeat: PerBeat): number {
  const place = slot % perBeat;
  if (place === 0) return PLAIN_VEL;
  if (perBeat === 3) return PLAIN_VEL * 0.75;
  return PLAIN_VEL * (place === 2 ? 0.8 : 0.65);
}

/** Everything a loop plays: taps, layers and edits, tidied as the settings say. */
export function resolveLoop(loop: Loop, o: PlaySettings): PlayHit[] {
  const step = 60 / o.bpm / o.perBeat;
  return analyseLoop(loop, o.perBeat).notes.map(note => {
    let offset = o.exact ? 0 : tidyDev(note, o.tidy);
    // Early and late stay the same in milliseconds, so at a faster tempo they could reach the next place.
    if (o.bpm > note.bpm) offset = Math.max(-step / 3, Math.min(step / 3, offset));
    const vel = note.vel ?? (o.naturalVolume ? naturalVel(note.slot, o.perBeat) : PLAIN_VEL);
    return { id: note.id, drum: note.drum, slot: note.slot, offset, vel };
  });
}
