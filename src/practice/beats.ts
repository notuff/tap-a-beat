import type { Target } from '../groove/judge.ts';
import type { DrumId, PerBeat } from '../types.ts';

export type Speed = 'slow' | 'medium' | 'full';
export const SPEEDS: Speed[] = ['slow', 'medium', 'full'];
const SHARE: Record<Speed, number> = { slow: 0.6, medium: 0.8, full: 1 };
const SLOWEST = 50;

export interface Beat {
  id: string;
  name: string;
  /** The tempo at full speed. */
  bpm: number;
  perBeat: PerBeat;
  /** One or two bars per drum, as long for every drum: x is a hit, a dot is a rest. One bar is played twice. */
  lanes: Partial<Record<DrumId, string>>;
  /** The order in which you learn the drums. */
  steps: DrumId[];
  /** How the hits were played, by `drum/slot`, in seconds late and in loudness. Without it they are on the beat. */
  played?: Map<string, { late: number; vel: number }>;
}

export const LEVELS = ['Very easy', 'Easy', 'Medium', 'Hard'] as const;
export interface ReadyBeat extends Beat { level: (typeof LEVELS)[number] }

export const BARS = 2;

/** Common patterns that nobody owns. The names are ours. Keep the ids: progress is stored under them. */
export const BEATS: ReadyBeat[] = [
  {
    id: 'first', name: 'First beat', level: 'Very easy', bpm: 80, perBeat: 4, steps: ['kick', 'snare', 'hat'],
    lanes: { kick: 'x.......x.......', snare: '....x.......x...', hat: 'x...x...x...x...' },
  },
  {
    id: 'walking', name: 'Walking', level: 'Very easy', bpm: 84, perBeat: 4, steps: ['kick', 'snare', 'hat'],
    lanes: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'x...x...x...x...' },
  },
  {
    id: 'steady', name: 'Steady rock', level: 'Easy', bpm: 90, perBeat: 4, steps: ['kick', 'snare', 'hat'],
    lanes: { kick: 'x.......x.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
  },
  {
    id: 'big', name: 'Big and slow', level: 'Easy', bpm: 72, perBeat: 4, steps: ['kick', 'snare', 'hat'],
    lanes: { kick: 'x.....x.........', snare: '........x.......', hat: 'x...x...x...x...' },
  },
  {
    id: 'dance', name: 'Dance floor', level: 'Easy', bpm: 118, perBeat: 4, steps: ['kick', 'clap', 'openhat'],
    lanes: { kick: 'x...x...x...x...', clap: '....x.......x...', openhat: '..x...x...x...x.' },
  },
  {
    id: 'toms', name: 'Tom steps', level: 'Easy', bpm: 90, perBeat: 4, steps: ['kick', 'snare', 'tom'],
    lanes: { kick: 'x...x...x...x...', snare: '....x.......x...', tom: '..x...x...x...x.' },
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
    id: 'answer', name: 'Question and answer', level: 'Medium', bpm: 95, perBeat: 4, steps: ['kick', 'snare', 'hat'],
    lanes: {
      kick: 'x.......x.......x.....x...x.....',
      snare: '....x.......x.......x.......x...',
      hat: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.',
    },
  },
  {
    id: 'shuffle', name: 'Bouncy shuffle', level: 'Medium', bpm: 92, perBeat: 3, steps: ['kick', 'snare', 'hat'],
    lanes: { kick: 'x.....x.....', snare: '...x.....x..', hat: 'x.xx.xx.xx.x' },
  },
  {
    id: 'open', name: 'Open door', level: 'Medium', bpm: 92, perBeat: 4, steps: ['kick', 'snare', 'hat', 'openhat'],
    lanes: { kick: 'x.......x.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x...', openhat: '..............x.' },
  },
  {
    id: 'island', name: 'Island clap', level: 'Hard', bpm: 100, perBeat: 4, steps: ['kick', 'clap', 'openhat'],
    lanes: { kick: 'x...x...x...x...', clap: 'x..x..x...x.x...', openhat: '..x...x...x...x.' },
  },
  {
    id: 'busy', name: 'Busy fingers', level: 'Hard', bpm: 92, perBeat: 4, steps: ['kick', 'snare', 'hat'],
    lanes: { kick: 'x.x.......x..x..', snare: '....x.......x..x', hat: 'x.x.x.x.x.x.x.x.' },
  },
  {
    id: 'broken', name: 'Broken beat', level: 'Hard', bpm: 94, perBeat: 4, steps: ['kick', 'snare', 'hat'],
    lanes: {
      kick: 'x.x.......x.....x.x.......x..x..',
      snare: '....x..x....x.......x..x....x..x',
      hat: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.',
    },
  },
  {
    id: 'finish', name: 'Big finish', level: 'Hard', bpm: 90, perBeat: 4, steps: ['kick', 'snare', 'hat', 'tom'],
    lanes: {
      kick: 'x.......x.......x.......x.......',
      snare: '....x.......x.......x...x.x.....',
      hat: 'x.x.x.x.x.x.x.x.x.x.x.x.........',
      tom: '............................x.x.',
    },
  },
];

export const speedBpm = (beat: Beat, speed: Speed): number => Math.max(SLOWEST, Math.round(beat.bpm * SHARE[speed]));

/** The speeds that differ. A slow beat has fewer, because nothing goes under the slowest tempo. */
export const speedsOf = (beat: Beat): Speed[] => SPEEDS.filter((speed, i) =>
  speed === 'full' || (speedBpm(beat, speed) < beat.bpm && (i === 0 || speedBpm(beat, speed) > speedBpm(beat, SPEEDS[i - 1]))));

/** How many bars it takes before the beat repeats. */
export const barsIn = (beat: Beat): number => beat.lanes[beat.steps[0]]!.length / (4 * beat.perBeat);

export const placesInRound = (beat: Beat): number => BARS * 4 * beat.perBeat;

/** The hits of these drums in one round. */
export function hitsOf(beat: Beat, drums: DrumId[]): Target[] {
  return drums.flatMap(drum => {
    const lane = beat.lanes[drum] ?? '';
    return Array.from({ length: placesInRound(beat) }, (_, slot): Target => ({ drum, slot, late: beat.played?.get(`${drum}/${slot}`)?.late }))
      .filter(({ slot }) => lane[slot % lane.length] === 'x');
  });
}
