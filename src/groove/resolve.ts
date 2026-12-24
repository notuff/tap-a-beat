import type { DrumId, Loop, PerBeat, PlayHit } from '../types.ts';
import { analyseLoop, feelAt, tidyDev } from './habit.ts';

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

/** Early and late stay the same in milliseconds, so at a faster tempo they could reach the next place. */
const within = (offset: number, step: number): number => Math.max(-step / 3, Math.min(step / 3, offset));

/** Everything a loop plays: taps, layers and edits, tidied as the settings say. */
export function resolveLoop(loop: Loop, o: PlaySettings): PlayHit[] {
  const step = 60 / o.bpm / o.perBeat;
  return analyseLoop(loop, o.perBeat).notes.map(note => {
    let offset = o.exact ? 0 : tidyDev(note, o.tidy);
    if (o.bpm > note.bpm) offset = within(offset, step);
    const vel = note.vel ?? (o.naturalVolume ? naturalVel(note.slot, o.perBeat) : PLAIN_VEL);
    return { id: note.id, drum: note.drum, slot: note.slot, offset, vel };
  });
}

/** How late a hit on some place is. */
export type Feel = (drum: DrumId, slot: number) => number;

/** Which drums to look at for the habit of a drum that was never played. */
const ALIKE: Record<DrumId, DrumId[]> = {
  kick: [], snare: ['clap'], clap: ['snare'], tom: ['snare', 'clap'], hat: ['openhat'], openhat: ['hat'],
};

/** The timing for hits that were never tapped, such as those of a fill: the player's own habit. */
export function habitOffset(loop: Loop, o: PlaySettings): Feel {
  if (o.exact) return () => 0;
  const { notes, habit } = analyseLoop(loop, o.perBeat);
  const played = new Set(notes.filter(note => !note.added).map(note => note.drum));
  const step = 60 / o.bpm / o.perBeat;
  return (drum, slot) => {
    const like = [drum, ...ALIKE[drum]].find(d => played.has(d));
    return like ? within(feelAt(habit, like, slot, o.perBeat), step) : 0;
  };
}
