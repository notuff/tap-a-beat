import { beforeEach, describe, expect, test } from 'bun:test';
import { createRecorder, type RecStatus } from '../src/recorder.ts';
import type { Tap } from '../src/types.ts';

const DELAY = 0.04;
let now = 0;
let log: { status: RecStatus[]; done: Tap[][]; stopped: string[] };
let recorder: ReturnType<typeof createRecorder>;

beforeEach(() => {
  now = 10;
  log = { status: [], done: [], stopped: [] };
  recorder = createRecorder({
    now: () => now,
    heardAt: perfMs => perfMs / 1000,
    delay: () => DELAY,
    onStatus: s => log.status.push(s),
    onDone: taps => log.done.push(taps),
    onStopped: why => log.stopped.push(why),
  });
});

// At 120 BPM a beat is 0.5 s, so two bars take 4 s and the count-in ends 2.2 s after the start.
const start = (first = true) => recorder.start({ bpm: 120, bars: 2, first });
const tapAt = (heard: number, vel?: number) => recorder.tap('snare', vel, heard * 1000);
const runTo = (end: number) => { for (; now < end; now += 0.025) recorder.tick(); };

test('the first beat comes after four clicks', () => {
  expect(start()).toBeCloseTo(12.2, 6);
});

test('counts down, then says which bar and beat you hear', () => {
  const t0 = start();
  runTo(t0 + 4 + DELAY - 0.01);
  expect(log.status.slice(0, 5)).toEqual([
    { state: 'countin', left: 4 },
    { state: 'countin', left: 3 },
    { state: 'countin', left: 2 },
    { state: 'countin', left: 1 },
    { state: 'recording', bar: 1, beat: 1 },
  ]);
  expect(log.status.at(-1)).toEqual({ state: 'recording', bar: 2, beat: 4 });
  expect(log.status).toHaveLength(12);
});

describe('taps', () => {
  test('are kept from just before the first beat to just after the end', () => {
    const t0 = start();
    for (const at of [-0.31, -0.29, 0, 1.5, 4.19, 4.21]) tapAt(t0 + at);
    runTo(t0 + 5);
    expect(log.done).toHaveLength(1);
    const kept = log.done[0].map(tap => tap.t);
    [-0.29, 0, 1.5, 4.19].forEach((t, i) => expect(kept[i]).toBeCloseTo(t, 6));
    expect(kept).toHaveLength(4);
  });

  test('keep their loudness when it was measured', () => {
    const t0 = start(false);
    tapAt(t0, 0.7);
    tapAt(t0 + 1);
    runTo(t0 + 5);
    expect(log.done[0][0].vel).toBe(0.7);
    expect('vel' in log.done[0][1]).toBe(false);
  });

  test('are ignored when nothing is being recorded', () => {
    tapAt(10);
    const t0 = start(false);
    tapAt(t0);
    runTo(t0 + 5);
    tapAt(t0 + 5);
    expect(log.done).toHaveLength(1);
    expect(log.done[0]).toHaveLength(1);
  });
});

describe('the end', () => {
  test('comes once, when the last late tap has been heard', () => {
    const t0 = start();
    for (const at of [0, 1, 2]) tapAt(t0 + at);
    now = t0 + 4 + 0.25 + DELAY - 0.001;
    recorder.tick();
    expect(log.done).toHaveLength(0);
    now += 0.002;
    recorder.tick();
    recorder.tick();
    expect(log.done).toHaveLength(1);
    expect(log.status.at(-1)).toEqual({ state: 'idle' });
  });

  test('a first pass needs three taps', () => {
    const t0 = start();
    tapAt(t0);
    tapAt(t0 + 1);
    runTo(t0 + 5);
    expect(log.done).toHaveLength(0);
    expect(log.stopped).toEqual(['too-few']);
  });

  test('a layer needs one', () => {
    const t0 = start(false);
    tapAt(t0);
    runTo(t0 + 5);
    expect(log.done).toHaveLength(1);
  });

  test('an empty layer is not a layer', () => {
    const t0 = start(false);
    runTo(t0 + 5);
    expect(log.stopped).toEqual(['too-few']);
  });
});

test('cancelling drops the pass and says why', () => {
  const t0 = start();
  for (const at of [0, 0.5, 1]) tapAt(t0 + at);
  runTo(t0 + 1);
  recorder.cancel('hidden');
  runTo(t0 + 5);
  expect(log.stopped).toEqual(['hidden']);
  expect(log.done).toHaveLength(0);
  expect(log.status.at(-1)).toEqual({ state: 'idle' });
});

test('cancelling when idle says nothing', () => {
  recorder.cancel('cancelled');
  expect(log.stopped).toEqual([]);
});

test('a new recording starts empty', () => {
  start();
  tapAt(12.2);
  recorder.cancel('cancelled');
  const t0 = start(false);
  tapAt(t0 + 1);
  runTo(t0 + 5);
  expect(log.done[0]).toHaveLength(1);
});
