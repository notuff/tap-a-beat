export type DrumId = 'kick' | 'snare' | 'clap' | 'hat' | 'openhat' | 'tom';
/** Grid steps in one beat: 4 is straight, 3 is triplets. */
export type PerBeat = 4 | 3;
export type Bars = 2 | 4 | 8;

/** One tap. `t` is seconds from the first beat of the pass. `vel` is absent when the input can't measure it. */
export interface Tap { drum: DrumId; t: number; vel?: number }

/** One recorded round of the loop, exactly as tapped. */
export interface Pass {
  id: string;
  bpm: number;
  taps: Tap[];
  /** How late the whole pass is, in seconds. */
  shift: number;
  shiftFrom: 'kick' | 'remembered' | 'self';
}

/**
 * `hit` is the id of a tap (`${pass.id}:${index}`) or of an added hit.
 * `after` is how many passes there were when the edit was made: later passes go on top of it.
 * Without it, the edit comes after all of them.
 */
export type Edit = { after?: number } & (
  | { kind: 'delete'; hit: string }
  | { kind: 'move'; hit: string; slot: number }
  | { kind: 'vel'; hit: string; vel: number }
  | { kind: 'add'; id: string; drum: DrumId; slot: number; vel: number }
);

export type LoopId = 'A' | 'B' | 'C' | 'D';
export interface Loop { id: LoopId; bars: Bars; passes: Pass[]; edits: Edit[] }

/** What a block does with its loop: all of it, without snare and clap, only the kick, or with an open hi-hat on top. */
export type Variation = 'full' | 'light' | 'bare' | 'lift';

/** One part of the track. `fill` is the number of the run on snare and tom it ends with. Without it, there is none. */
export interface Block { id: string; loop: LoopId; variation: Variation; bars: number; fill?: number }

export interface Project {
  version: 2;
  id: string;
  name: string;
  bpm: number;
  perBeat: PerBeat;
  tidy: number;
  naturalVolume: boolean;
  loops: Loop[];
  track: Block[];
  savedAt: number;
}

/**
 * A hit placed on the grid. `dev` is what was played, `feel` is the habit.
 * `added` marks a hit put in by hand: it was never played, so it teaches nothing about the habit.
 */
export interface Note { id: string; drum: DrumId; slot: number; dev: number; vel?: number; feel: number; bpm: number; added?: true }

/** A hit ready to play: `offset` seconds away from its grid slot. */
export interface PlayHit { id: string; drum: DrumId; slot: number; offset: number; vel: number }
