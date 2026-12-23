import type { Target } from '../groove/judge.ts';
import type { DrumId, PerBeat } from '../types.ts';

export type Speed = 'slow' | 'medium' | 'full';
export const SPEEDS: Speed[] = ['slow', 'medium', 'full'];
const SHARE: Record<Speed, number> = { slow: 0.6, medium: 0.8, full: 1 };
const SLOWEST = 50;

export interface Beat {
  id: string;
  name: string;
  level: 'Very easy' | 'Easy' | 'Medium' | 'Hard';
  /** The tempo at full speed. */
  bpm: number;
  perBeat: PerBeat;
  /** One bar per drum: x is a hit, a dot is a rest. */
  lanes: Partial<Record<DrumId, string>>;
  /** The order in which you learn the drums. */
  steps: DrumId[];
}

export const BARS = 2;

/** Common patterns that nobody owns. The names are ours. Keep the ids: progress is stored under them. */
export const BEATS: Beat[] = [
  {
    id: 'first', name: 'First beat', level: 'Very easy', bpm: 80, perBeat: 4, steps: ['kick', 'snare', 'hat'],
    lanes: { kick: 'x.......x.......', snare: '....x.......x...', hat: 'x...x...x...x...' },
  },
  {
    id: 'steady', name: 'Steady rock', level: 'Easy', bpm: 90, perBeat: 4, steps: ['kick', 'snare', 'hat'],
    lanes: { kick: 'x.......x.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
  },
  {
    id: 'dance', name: 'Dance floor', level: 'Easy', bpm: 118, perBeat: 4, steps: ['kick', 'clap', 'openhat'],
    lanes: { kick: 'x...x...x...x...', clap: '....x.......x...', openhat: '..x...x...x...x.' },
  },
  {
    id: 'rocking', name: 'Rocking kick', level: 'Medium', bpm: 95, perBeat: 4, steps: ['kick', 'snare', 'hat'],
    lanes: { kick: 'x.......x.x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
  },
  {
    id: 'sway', name: 'Slow sway', level: 'Medium', bpm: 80, perBeat: 3, steps: ['kick', 'snare', 'hat'],
    lanes: { kick: 'x.....x.....', snare: '...x.....x..', hat: 'xxxxxxxxxxxx' },
  },
  {
    id: 'nod', name: 'Head nod', level: 'Medium', bpm: 88, perBeat: 4, steps: ['kick', 'snare', 'hat'],
    lanes: { kick: 'x.....x...x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
  },
  {
    id: 'island', name: 'Island clap', level: 'Hard', bpm: 100, perBeat: 4, steps: ['kick', 'clap', 'openhat'],
    lanes: { kick: 'x...x...x...x...', clap: 'x..x..x...x.x...', openhat: '..x...x...x...x.' },
  },
  {
    id: 'busy', name: 'Busy fingers', level: 'Hard', bpm: 92, perBeat: 4, steps: ['kick', 'snare', 'hat'],
    lanes: { kick: 'x.x.......x..x..', snare: '....x.......x..x', hat: 'x.x.x.x.x.x.x.x.' },
  },
];

export const speedBpm = (beat: Beat, speed: Speed): number => Math.max(SLOWEST, Math.round(beat.bpm * SHARE[speed]));

export const placesInRound = (beat: Beat): number => BARS * 4 * beat.perBeat;

/** The hits of these drums in one round. */
export function hitsOf(beat: Beat, drums: DrumId[]): Target[] {
  const perBar = 4 * beat.perBeat;
  return drums.flatMap(drum => {
    const lane = beat.lanes[drum] ?? '';
    return Array.from({ length: placesInRound(beat) }, (_, slot) => ({ drum, slot })).filter(({ slot }) => lane[slot % perBar] === 'x');
  });
}
