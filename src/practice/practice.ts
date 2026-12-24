import { type ClockSource, ensureRunning, heardAt, soundDelayMs } from '../audio/clock.ts';
import type { LoopState, Player } from '../audio/player.ts';
import { judgeRound, type RoundResult } from '../groove/judge.ts';
import { naturalVel, PLAIN_VEL } from '../groove/resolve.ts';
import { doneKey, loadProgress, type Place, saveProgress } from '../store/progress.ts';
import type { DrumId, LoopId, Tap } from '../types.ts';
import { BARS, type Beat, BEATS, hitsOf, placesInRound, type Speed, speedBpm, speedsOf } from './beats.ts';
import type { OwnLoop } from './own.ts';
import { IN_TEXT } from './words.ts';

export interface PracticeState {
  /** A ready-made beat, or a piece of one of your own loops. */
  beat: Beat;
  own: OwnLoop[];
  speed: Speed;
  bpm: number;
  /** Counted from 0. In step n you play the first n + 1 drums of the beat. */
  step: number;
  yours: DrumId[];
  mode: 'idle' | 'listening' | 'playing';
  status: string;
  /** How the last round went. */
  result: RoundResult | null;
  /** Good rounds in a row. */
  streak: number;
  /** True right after the step was finished. */
  stepDone: boolean;
  /** What comes after this step, as text for a button. Null after the very last one, and after the last piece of a loop. */
  nextUp: string | null;
  click: boolean;
  isDone(beat: string, speed: Speed, step: number): boolean;
}

export interface Practice {
  state(): PracticeState;
  subscribe(fn: () => void): () => void;
  /** Four clicks, then round after round until the step is finished or you stop. */
  start(): Promise<void>;
  /** Plays the whole beat for you. */
  listen(): Promise<void>;
  stop(): void;
  /** Goes on to the next step, speed or beat. A new beat waits for you to start. */
  next(): Promise<void>;
  choose(to: { beat?: string; speed?: Speed; step?: number }): void;
  /** Reads your own loops again, because they may have changed. With `loop` it goes to that one. */
  open(loop?: LoopId): void;
  setClick(on: boolean): void;
  tap(drum: DrumId, vel: number | undefined, perfMs: number): void;
  pageHidden(): void;
  /** Where in the round you are hearing now, from 0 to 1. */
  placeNow(): number | null;
  /** Moves the rounds along. A timer calls this while you play. */
  tick(): void;
}

const TICK_MS = 30;
const LEAD_IN = 0.2;
const LISTEN_LEAD_IN = 0.15;
const COUNT_IN_BEATS = 4;
/** Seconds after a round before judging it, because its last hit may still come. */
const WAIT_FOR_LATE = 0.3;
const GOOD_ROUNDS = 2;

export function createPractice(o: {
  ctx: ClockSource & Pick<AudioContext, 'state' | 'resume'>;
  player: Pick<Player, 'hit' | 'click' | 'loop' | 'stop' | 'placeAt'>;
  storage?: Storage;
  /** True when the user doesn't want to hear their own hits. */
  quiet(): boolean;
  /** The loops of the beat that is open. */
  own?(): OwnLoop[];
}): Practice {
  const { ctx, player, storage } = o;
  const saved = loadProgress(storage);
  const done = new Set(saved.done);

  let own = o.own?.() ?? [];
  const beatOf = (id: string | undefined): Beat | undefined =>
    BEATS.find(beat => beat.id === id) ?? own.flatMap(({ pieces }) => pieces).find(piece => piece.beat.id === id)?.beat;
  /** The own loop this beat is a piece of. */
  const loopOf = (id: string) => own.find(({ pieces }) => pieces.some(piece => piece.beat.id === id));

  let beat = beatOf(saved.at?.beat) ?? BEATS[0];
  let [speed] = speedsOf(beat);
  let step = 0;
  if (saved.at && beat.id === saved.at.beat && beat.steps[saved.at.step] && speedsOf(beat).includes(saved.at.speed)) {
    ({ speed, step } = saved.at);
  }

  let mode: PracticeState['mode'] = 'idle';
  let status = '';
  let result: RoundResult | null = null;
  let streak = 0;
  let stepDone = false;
  let click = true;

  /** The running rounds: when they started, what was tapped, and which round is judged next. */
  let run: { t0: number; taps: Tap[]; judging: number } | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  /** Goes up with every start and stop, so that a slow start notices it was overtaken. */
  let turn = 0;

  const listeners = new Set<() => void>();
  let snapshot: PracticeState | null = null;
  const notify = () => {
    snapshot = null;
    for (const listener of [...listeners]) listener();
  };

  const startOf = (b: Beat): Place => ({ beat: b.id, speed: speedsOf(b)[0], step: 0 });

  /** What follows this step: another step, the whole beat faster, or another beat or piece. */
  const following = (): { to: Place; label: string } | null => {
    if (step + 1 < beat.steps.length) {
      return { to: { beat: beat.id, speed, step: step + 1 }, label: `Next: add the ${IN_TEXT[beat.steps[step + 1]]}` };
    }
    const speeds = speedsOf(beat);
    const faster = speeds[speeds.indexOf(speed) + 1];
    if (faster) return { to: { beat: beat.id, speed: faster, step }, label: faster === 'full' ? 'Next: full speed' : 'Next: a bit faster' };
    const pieces = loopOf(beat.id)?.pieces;
    if (pieces) {
      const piece = pieces[pieces.findIndex(p => p.beat.id === beat.id) + 1];
      return piece ? { to: startOf(piece.beat), label: `Next: ${piece.label.toLowerCase()}` } : null;
    }
    const other = BEATS[BEATS.findIndex(b => b.id === beat.id) + 1];
    return other ? { to: startOf(other), label: `Next beat: ${other.name}` } : null;
  };

  const doneText = (): string => {
    if (following()) return 'Well done! You can play this step.';
    const loop = loopOf(beat.id);
    if (!loop) return 'Well done! That was the last beat, at full speed.';
    return loop.pieces.length > 1
      ? 'Well done! That was the last part of your loop, at full speed.'
      : 'Well done! You can play your loop at full speed.';
  };

  const yours = () => beat.steps.slice(0, step + 1);

  const state = (): PracticeState => {
    snapshot ??= {
      beat, own, speed, step, mode, status, result, streak, stepDone, click,
      bpm: speedBpm(beat, speed),
      yours: yours(),
      nextUp: following()?.label ?? null,
      isDone: (b, s, n) => done.has(doneKey(b, s, n)),
    };
    return snapshot;
  };

  const placeLength = () => 60 / speedBpm(beat, speed) / beat.perBeat;

  const loopState = (): LoopState => {
    const drums = mode === 'listening' ? beat.steps : beat.steps.slice(step + 1);
    const hits = hitsOf(beat, drums).map(({ drum, slot, late }) => {
      const id = `${drum}/${slot}`;
      return { id, drum, slot, offset: late ?? 0, vel: beat.played?.get(id)?.vel ?? naturalVel(slot, beat.perBeat) };
    });
    const length = placeLength();
    return { hits, step: length, length: placesInRound(beat) * length, ...(mode === 'playing' && click && { clickBeats: BARS * 4 }) };
  };

  const halt = () => {
    turn++;
    clearInterval(timer);
    player.stop();
    run = null;
    mode = 'idle';
  };

  const store = () => saveProgress({ done: [...done], at: { beat: beat.id, speed, step } }, storage);

  /** Browsers keep sound off until a tap or click. False when something else was started meanwhile. */
  const wakeUp = async (): Promise<boolean> => {
    halt();
    const mine = turn;
    try {
      await ensureRunning(ctx);
    } catch {
      status = 'The sound could not start. Check your speakers and try again.';
      notify();
      return false;
    }
    return mine === turn;
  };

  const go = (to: Place) => {
    halt();
    beat = beatOf(to.beat) ?? beat;
    speed = to.speed;
    step = to.step;
    status = '';
    result = null;
    streak = 0;
    stepDone = false;
    store();
  };

  const judge = (round: number) => {
    const { taps } = run!;
    result = judgeRound({ targets: hitsOf(beat, yours()), taps, round, step: placeLength(), total: placesInRound(beat) });
    streak = result.good ? streak + 1 : 0;
    if (streak < GOOD_ROUNDS) return;
    halt();
    stepDone = true;
    done.add(doneKey(beat.id, speed, step));
    store();
    status = doneText();
  };

  const tick = () => {
    if (!run) return;
    const heard = ctx.currentTime - soundDelayMs(ctx) / 1000 - run.t0;
    const length = placesInRound(beat) * placeLength();
    while (run && heard > (run.judging + 1) * length + WAIT_FOR_LATE) judge(run.judging++);
    if (run) {
      const round = Math.floor(heard / length) + 1;
      const goal = streak ? 'One good round, one more to go.' : 'You need two good rounds in a row.';
      const left = Math.min(COUNT_IN_BEATS, Math.ceil(-heard / (60 / speedBpm(beat, speed))));
      status = heard < 0 ? `Get ready: ${left}` : `Round ${round}. ${goal}`;
    }
    if (status !== snapshot?.status || result !== snapshot?.result) notify();
  };

  const start = async () => {
    if (!(await wakeUp())) return;
    result = null;
    streak = 0;
    stepDone = false;
    mode = 'playing';
    const beatLength = 60 / speedBpm(beat, speed);
    const t0 = ctx.currentTime + LEAD_IN + COUNT_IN_BEATS * beatLength;
    run = { t0, taps: [], judging: 0 };
    player.loop(loopState, t0);
    for (let i = -COUNT_IN_BEATS; i < 0; i++) player.click(t0 + i * beatLength, i === -COUNT_IN_BEATS);
    timer = setInterval(tick, TICK_MS);
    status = `Get ready: ${COUNT_IN_BEATS}`;
    notify();
  };

  return {
    state,
    start,
    tick,

    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    async listen() {
      if (!(await wakeUp())) return;
      mode = 'listening';
      status = `This is how it goes: ${beat.name}.`;
      player.loop(loopState, ctx.currentTime + LISTEN_LEAD_IN);
      notify();
    },

    stop() {
      halt();
      status = '';
      notify();
    },

    async next() {
      const after = following();
      if (!after) return;
      const isNewBeat = after.to.beat !== beat.id;
      go(after.to);
      if (isNewBeat) status = 'Press Listen to hear it first.';
      notify();
      if (!isNewBeat) await start();
    },

    choose(to) {
      const other = to.beat === beat.id ? undefined : beatOf(to.beat);
      // A new beat starts at the beginning.
      go({ ...(other ? startOf(other) : { speed, step }), ...to, beat: (other ?? beat).id });
      notify();
    },

    open(loop) {
      halt();
      const was = loopOf(beat.id)?.loop;
      own = o.own?.() ?? [];
      const same = beatOf(beat.id);
      if (same && (!loop || loopOf(same.id)?.loop === loop)) {
        beat = same; // the same hits, but they may sound different now
        status = '';
      } else {
        go(startOf(own.find(l => l.loop === (loop ?? was))?.pieces[0].beat ?? BEATS[0]));
      }
      notify();
    },

    setClick(on) {
      click = on;
      notify();
    },

    tap(drum, vel, perfMs) {
      if (o.quiet()) ensureRunning(ctx).catch(() => {});
      else player.hit(drum, vel ?? PLAIN_VEL);
      if (!run) return;
      const oldest = (run.judging - 1) * placesInRound(beat) * placeLength();
      run.taps = [...run.taps.filter(tap => tap.t > oldest), { drum, t: heardAt(ctx, perfMs, performance.now()) - run.t0 }];
    },

    pageHidden() {
      if (mode === 'idle') return;
      halt();
      status = 'Stopped because you left the page.';
      notify();
    },

    placeNow: () => player.placeAt(ctx.currentTime - soundDelayMs(ctx) / 1000),
  };
}
