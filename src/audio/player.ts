import type { DrumId, PlayHit } from '../types.ts';
import { ensureRunning } from './clock.ts';
import type { Kit, SoundId } from './sounds.ts';

const TICK_MS = 25;
const LOOK_AHEAD = 0.12;
/** A hit that should have sounded this recently still does, right away. */
const GRACE = 0.05;
/** Time for the last sound of a track to fade away. The longest one lasts half a second. */
export const RING_OUT = 0.6;

const GAIN: Record<SoundId, number> = { kick: 1, snare: 0.75, clap: 0.7, hat: 0.4, openhat: 0.38, tom: 0.8, click: 0.3, clickhi: 0.35 };

export interface LoopState {
  hits: PlayHit[];
  /** Seconds per grid place, and for the whole loop. */
  step: number;
  length: number;
  /** Number of beats to click on. Leave out for no click. */
  clickBeats?: number;
}

/**
 * The hits that sound between `from` and `to`, in order. Adds their keys to `done`, so that a
 * hit sounds once per round even when the slider moves it, and forgets the keys of old rounds.
 * With `once` there is a single round.
 */
export function dueHits(
  hits: PlayHit[],
  o: { step: number; length: number; start: number; from: number; to: number; once?: boolean },
  done: Set<string>,
): { key: string; at: number; hit: PlayHit }[] {
  const first = Math.max(0, Math.floor((o.from - o.start) / o.length));
  // One round further than `to`, because an early first hit sounds before its round starts.
  const last = o.once ? 0 : Math.floor((o.to - o.start) / o.length) + 1;
  for (const key of done) if (parseInt(key, 10) < first - 1) done.delete(key);

  const due: { key: string; at: number; hit: PlayHit }[] = [];
  for (let round = first; round <= last; round++) {
    for (const hit of hits) {
      const at = o.start + round * o.length + hit.slot * o.step + hit.offset;
      const key = `${round}:${hit.id}`;
      if (at < o.from || at >= o.to || done.has(key)) continue;
      done.add(key);
      due.push({ key, at, hit });
    }
  }
  return due.sort((a, b) => a.at - b.at);
}

interface Running {
  get: () => LoopState;
  start: number;
  step: number;
  length: number;
  timer: ReturnType<typeof setInterval>;
  /** Only when it plays once: what to do at the end. */
  onEnd?: () => void;
}

/** How much slower it goes since the last look, so that the place in the music can stay the same. */
function slowdown(running: Running, step: number, length: number): number {
  const stretch = length / running.length;
  // A track also gets longer by a new block, and then the place is already right. Another tempo stretches the steps as much as the whole.
  const isTempo = !running.onEnd || Math.abs(step / running.step - stretch) < 1e-9;
  return isTempo ? stretch : 1;
}

export class Player {
  private readonly out: GainNode;
  private readonly sounding = new Map<AudioBufferSourceNode, { gain: GainNode; at: number }>();
  private openHat: { gain: GainNode; at: number } | null = null;
  private running: Running | null = null;
  private done = new Set<string>();
  private clicked = new Set<string>();

  constructor(private readonly ctx: AudioContext, private readonly kit: Kit) {
    this.out = ctx.createGain();
    this.out.gain.value = 0.8;
    this.out.connect(ctx.destination);
  }

  /** Plays a drum now. Also wakes the sound up when the browser has paused it. */
  hit(drum: DrumId, vel: number): void {
    ensureRunning(this.ctx).catch(() => {});
    this.sound(drum, this.ctx.currentTime, vel);
  }

  click(at: number, strong: boolean): void {
    this.sound(strong ? 'clickhi' : 'click', at, 1);
  }

  /**
   * Repeats a loop from `start` on. `get` is asked again all the time, so changes are heard at once.
   * With `onEnd` it plays once, and `onEnd` is called when the last sound is over. `start` can lie
   * in the past, to begin somewhere in the middle.
   */
  loop(get: () => LoopState, start: number, onEnd?: () => void): void {
    this.endLoop();
    const { step, length } = get();
    this.running = { get, start, step, length, onEnd, timer: setInterval(() => this.tick(), TICK_MS) };
    this.tick();
  }

  stop(): void {
    this.endLoop();
    const now = this.ctx.currentTime;
    for (const [source, { gain, at }] of this.sounding) {
      if (at > now) {
        source.stop(0);
      } else {
        // Cutting a sound off dead gives a tick, so fade it out very fast.
        gain.gain.setTargetAtTime(0, now, 0.01);
        source.stop(now + 0.05);
      }
    }
    this.sounding.clear();
  }

  /** Where in the loop a moment on the audio clock is, from 0 to 1. Null before it starts and after its end. */
  placeAt(at: number): number | null {
    if (!this.running || at < this.running.start) return null;
    const rounds = (at - this.running.start) / this.running.length;
    return this.running.onEnd && rounds >= 1 ? null : rounds % 1;
  }

  /** Plans the next stretch of the loop. The timer calls this. */
  tick(): void {
    const { running } = this;
    if (!running) return;
    const { hits, step, length, clickBeats } = running.get();
    const now = this.ctx.currentTime;
    if (length !== running.length) running.start = now - (now - running.start) * slowdown(running, step, length);
    Object.assign(running, { step, length });
    if (running.onEnd && now >= running.start + length + RING_OUT) {
      this.endLoop();
      return running.onEnd();
    }
    const window = { length, start: running.start, from: now - GRACE, to: now + LOOK_AHEAD, once: !!running.onEnd };
    for (const { at, hit } of dueHits(hits, { ...window, step }, this.done)) this.sound(hit.drum, at, hit.vel);
    if (clickBeats) {
      const beats = Array.from({ length: clickBeats }, (_, slot): PlayHit => ({ id: `${slot}`, drum: 'kick', slot, offset: 0, vel: 1 }));
      for (const { at, hit } of dueHits(beats, { ...window, step: length / clickBeats }, this.clicked)) this.click(at, hit.slot % 4 === 0);
    }
  }

  private endLoop(): void {
    if (this.running) clearInterval(this.running.timer);
    this.running = null;
    this.done.clear();
    this.clicked.clear();
  }

  private sound(id: SoundId, at: number, vel: number): void {
    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    source.buffer = this.kit[id];
    gain.gain.value = GAIN[id] * vel;
    source.connect(gain);
    gain.connect(this.out);
    const when = Math.max(at, this.ctx.currentTime);
    source.start(when);

    // Closing the hi-hat cuts off an open one that is still ringing.
    if (id === 'hat' && this.openHat && this.openHat.at <= when) {
      this.openHat.gain.gain.setTargetAtTime(0, when, 0.012);
      this.openHat = null;
    }
    if (id === 'openhat') this.openHat = { gain, at: when };

    this.sounding.set(source, { gain, at: when });
    source.onended = () => this.sounding.delete(source);
  }
}
