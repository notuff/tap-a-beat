import type { Bars, DrumId, Tap } from './types.ts';

export type RecStatus =
  | { state: 'idle' }
  | { state: 'countin'; left: number }
  | { state: 'recording'; bar: number; beat: number };

export type StopReason = 'cancelled' | 'hidden' | 'too-few';

export interface Recorder {
  /** Returns the audio time of the first beat. */
  start(o: { bpm: number; bars: Bars; first: boolean }): number;
  tap(drum: DrumId, vel: number | undefined, perfMs: number): void;
  tick(): void;
  cancel(why: 'cancelled' | 'hidden'): void;
}

const LEAD_IN = 0.2;
const COUNT_IN_BEATS = 4;
/** You may be this much early on the first beat, or late on the last. */
const EARLY = 0.3;
const LATE = 0.2;
const WAIT_FOR_LATE = 0.25;
const FIRST_PASS_MIN = 3;

/** Records one round of the loop. Has no timer of its own: call tick() often while it runs. */
export function createRecorder(o: {
  /** The audio clock, in seconds. */
  now(): number;
  heardAt(perfMs: number): number;
  /** Sound delay in seconds. */
  delay(): number;
  onStatus(s: RecStatus): void;
  onDone(taps: Tap[]): void;
  onStopped(why: StopReason): void;
}): Recorder {
  let take: { t0: number; beat: number; length: number; first: boolean; taps: Tap[] } | null = null;
  let lastBeat = NaN;

  const end = () => {
    take = null;
    lastBeat = NaN;
    o.onStatus({ state: 'idle' });
  };

  return {
    start({ bpm, bars, first }) {
      const beat = 60 / bpm;
      take = { t0: o.now() + LEAD_IN + COUNT_IN_BEATS * beat, beat, length: bars * 4 * beat, first, taps: [] };
      lastBeat = NaN;
      return take.t0;
    },

    tap(drum, vel, perfMs) {
      if (!take) return;
      const t = o.heardAt(perfMs) - take.t0;
      if (t < -EARLY || t > take.length + LATE) return;
      take.taps.push(vel === undefined ? { drum, t } : { drum, t, vel });
    },

    tick() {
      if (!take) return;
      const { t0, beat, length, first, taps } = take;
      const heard = o.now() - o.delay() - t0;
      if (heard > length + WAIT_FOR_LATE) {
        end();
        if (taps.length < (first ? FIRST_PASS_MIN : 1)) o.onStopped('too-few');
        else o.onDone(taps);
        return;
      }
      // The lead-in before the first click already counts as the first click.
      const index = Math.max(-COUNT_IN_BEATS, Math.floor(heard / beat));
      if (index === lastBeat || heard >= length) return;
      lastBeat = index;
      if (index < 0) o.onStatus({ state: 'countin', left: -index });
      else o.onStatus({ state: 'recording', bar: Math.floor(index / 4) + 1, beat: (index % 4) + 1 });
    },

    cancel(why) {
      if (!take) return;
      end();
      o.onStopped(why);
    },
  };
}
