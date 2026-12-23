import type { DrumId } from '../types.ts';

export const DRUM_NAMES: Record<DrumId, string> = {
  kick: 'Kick', snare: 'Snare', clap: 'Clap', hat: 'Hi-hat', openhat: 'Open hat', tom: 'Tom',
};

/** Two rows of three, placed like the keys on a keyboard. */
export const PAD_ORDER: DrumId[] = ['clap', 'openhat', 'tom', 'snare', 'kick', 'hat'];
/** Top to bottom in lists. */
export const LANE_ORDER: DrumId[] = ['kick', 'snare', 'clap', 'hat', 'openhat', 'tom'];
