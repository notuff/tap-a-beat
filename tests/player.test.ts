import { afterEach, describe, expect, test } from 'bun:test';
import { ensureRunning, heardAt, soundDelayMs } from '../src/audio/clock.ts';
import { dueHits, Player } from '../src/audio/player.ts';
import type { PlayHit } from '../src/types.ts';

const hit = (id: string, slot: number, offset = 0, drum: PlayHit['drum'] = 'kick'): PlayHit => ({ id, drum, slot, offset, vel: 0.75 });

describe('dueHits', () => {
  const step = 0.1;
  const length = 3.2;
  const start = 10;

  test('each hit is due once per round, also when its offset changes while playing', () => {
    const slots = [0, 4, 8, 13, 31];
    const done = new Set<string>();
    const due: string[] = [];
    for (let now = start - 0.2; now < start + 3 * length - 0.13; now += 0.025) {
      const offset = now < start + 1.5 * length ? 0.03 : -0.03;
      const hits = slots.map(slot => hit(`p1:${slot}`, slot, offset));
      due.push(...dueHits(hits, { step, length, start, from: now - 0.05, to: now + 0.12 }, done).map(d => d.key));
    }
    // Round four's early first hit falls just inside the last look ahead.
    const threeRounds = due.filter(key => !key.startsWith('3:'));
    expect(threeRounds).toHaveLength(slots.length * 3);
    expect(new Set(due).size).toBe(due.length);
  });

  test('an early hit on the first place is due before the loop starts', () => {
    const due = dueHits([hit('a', 0, -0.02)], { step, length, start, from: 9.9, to: 10.05 }, new Set());
    expect(due).toHaveLength(1);
    expect(due[0].at).toBeCloseTo(9.98, 6);
  });

  test('hits come out in the order they sound', () => {
    const due = dueHits([hit('b', 1), hit('a', 0)], { step, length, start, from: 9.9, to: 10.2 }, new Set());
    expect(due.map(d => d.hit.id)).toEqual(['a', 'b']);
  });

  test('an empty loop plays nothing and does not fail', () => {
    expect(dueHits([], { step, length, start, from: 9, to: 11 }, new Set())).toEqual([]);
  });
});

describe('clock', () => {
  const clock = (o: { performanceTime?: number; contextTime?: number }) => ({
    currentTime: 2.15,
    baseLatency: 0.01,
    outputLatency: 0.04,
    getOutputTimestamp: () => ({ contextTime: 2, performanceTime: 1000, ...o }),
  });

  test('heard time uses the output timestamp', () => {
    expect(heardAt(clock({}), 1100, 1110)).toBeCloseTo(2.1, 6);
  });
  test('and falls back on the reported delay when that is missing or nonsense', () => {
    const fallback = 2.15 - 0.05 - 0.01;
    expect(heardAt(clock({ performanceTime: 0 }), 1100, 1110)).toBeCloseTo(fallback, 6);
    expect(heardAt(clock({ contextTime: 900 }), 1100, 1110)).toBeCloseTo(fallback, 6);
    expect(heardAt({ currentTime: 2.15 }, 1100, 1110)).toBeCloseTo(2.14, 6);
  });
  test('sound delay in milliseconds', () => {
    expect(soundDelayMs(clock({}))).toBeCloseTo(50, 6);
    expect(soundDelayMs({ currentTime: 0 })).toBe(0);
  });

  for (const [state, resumes] of [['suspended', 1], ['interrupted', 1], ['running', 0]] as const) {
    test(`sound that is ${state} is resumed ${resumes} times`, async () => {
      let resumed = 0;
      await ensureRunning({ state: state as AudioContextState, resume: async () => { resumed++; } });
      expect(resumed).toBe(resumes);
    });
  }
});

/** Only as much of an AudioContext as the player uses, keeping a list of what was started and stopped. */
function fakeAudio() {
  const started: { sound: string; at: number; gain: number; stopped?: number; fades: number[] }[] = [];
  const ctx = {
    currentTime: 0,
    state: 'running',
    destination: {},
    resume: async () => {},
    createGain: () => {
      const gain = { value: 1, fades: [] as number[], setTargetAtTime: (_: number, at: number) => gain.fades.push(at) };
      return { gain, connect: () => {} };
    },
    createBufferSource: () => {
      const entry = { sound: '', at: 0, gain: 0, fades: [] as number[] } as (typeof started)[number];
      const source = {
        buffer: '',
        onended: null,
        connect: (g: { gain: { value: number; fades: number[] } }) => { source.out = g; },
        out: null as { gain: { value: number; fades: number[] } } | null,
        start: (at: number) => {
          Object.assign(entry, { sound: source.buffer, at, gain: source.out!.gain.value, fades: source.out!.gain.fades });
          started.push(entry);
        },
        stop: (at = 0) => { entry.stopped = at; },
      };
      return source;
    },
  };
  const names = ['kick', 'snare', 'clap', 'hat', 'openhat', 'tom', 'click', 'clickhi'];
  const kit = Object.fromEntries(names.map(name => [name, name]));
  return { ctx, started, player: new Player(ctx as never, kit as never) };
}

describe('Player', () => {
  let playing: Player | null = null;
  afterEach(() => playing?.stop());

  test('a tapped hit sounds at once', () => {
    const { ctx, started, player } = fakeAudio();
    ctx.currentTime = 5;
    player.hit('snare', 1);
    expect(started).toMatchObject([{ sound: 'snare', at: 5 }]);
  });

  test('a louder hit is louder', () => {
    const { started, player } = fakeAudio();
    player.hit('kick', 0.5);
    player.hit('kick', 1);
    expect(started[1].gain).toBeCloseTo(started[0].gain * 2, 6);
  });

  test('a closed hi-hat cuts an open one that already sounds, not one still to come', () => {
    const { ctx, started, player } = fakeAudio();
    playing = player;
    player.hit('openhat', 1);
    ctx.currentTime = 0.1;
    player.hit('hat', 1);
    expect(started[0].fades).toHaveLength(1);
    player.loop(() => ({ hits: [hit('o', 0, 0, 'openhat')], step: 0.1, length: 1.6 }), 0.2);
    player.hit('hat', 1);
    expect(started.at(-2)).toMatchObject({ sound: 'openhat', at: 0.2, fades: [] });
  });

  test('a tempo change while playing keeps the place in the loop', () => {
    const { ctx, started, player } = fakeAudio();
    playing = player;
    let step = 0.1;
    player.loop(() => ({ hits: [hit('a', 8)], step, length: step * 16 }), 0);
    ctx.currentTime = 0.4; // a quarter into the loop
    player.tick();
    step = 0.2;
    player.tick(); // place 8 is halfway, so another quarter of the new 3.2 seconds away
    ctx.currentTime = 1.15;
    player.tick();
    expect(started).toHaveLength(1);
    expect(started[0].at).toBeCloseTo(1.2, 6);
  });

  test('a track plays once and says when it is over', () => {
    const { ctx, started, player } = fakeAudio();
    playing = player;
    let ended = 0;
    player.loop(() => ({ hits: [hit('a', 0)], step: 0.1, length: 1 }), 0, () => ended++);
    for (const at of [0.5, 0.95, 1.5]) { ctx.currentTime = at; player.tick(); }
    expect([started.length, ended]).toEqual([1, 0]);
    expect(player.placeAt(0.5)).toBeCloseTo(0.5, 6);
    expect(player.placeAt(1.2)).toBeNull(); // only ringing out
    ctx.currentTime = 1.7;
    player.tick();
    player.tick();
    expect([started.length, ended, player.placeAt(0.5)]).toEqual([1, 1, null]);
  });

  test('a longer track keeps the place, and hits that moved still sound', () => {
    const { ctx, started, player } = fakeAudio();
    playing = player;
    let state = { hits: [hit('kick/0', 0), hit('kick/6', 6)], step: 0.1, length: 1 };
    player.loop(() => state, 0, () => {});
    ctx.currentTime = 0.5;
    player.tick();
    state = { hits: [hit('kick/10', 10), hit('kick/16', 16)], step: 0.1, length: 2 }; // a block of ten places came in front
    for (const at of [0.95, 1.55]) { ctx.currentTime = at; player.tick(); }
    expect(started.map(s => Math.round(s.at * 10))).toEqual([0, 6, 10, 16]);
  });

  test('in a track, another tempo keeps the place and triplets do not move it', () => {
    const { ctx, started, player } = fakeAudio();
    playing = player;
    let state = { hits: [hit('a', 20)], step: 0.1, length: 3.2 };
    player.loop(() => state, 0, () => {});
    ctx.currentTime = 0.8; // place 8 of 32
    player.tick();
    state = { hits: [hit('a', 20)], step: 0.2, length: 6.4 };
    player.tick();
    expect(player.placeAt(0.8)).toBeCloseTo(0.25, 6);
    state = { hits: [hit('a', 15)], step: 6.4 / 24, length: 6.4 };
    player.tick();
    expect(player.placeAt(0.8)).toBeCloseTo(0.25, 6);
    ctx.currentTime = 3.15;
    player.tick();
    expect(started.map(s => s.at)).toEqual([expect.closeTo(0.8 - 1.6 + 4, 6)]);
  });

  test('starting in the middle leaves out what came before', () => {
    const { ctx, started, player } = fakeAudio();
    playing = player;
    ctx.currentTime = 5;
    player.loop(() => ({ hits: [hit('a', 0), hit('b', 10)], step: 0.1, length: 2 }), 4.15, () => {});
    ctx.currentTime = 5.1;
    player.tick();
    expect(started.map(s => s.at)).toEqual([expect.closeTo(5.15, 6)]);
  });

  test('clicks every beat when asked, with the first of each bar higher', () => {
    const { ctx, started, player } = fakeAudio();
    playing = player;
    player.loop(() => ({ hits: [], step: 0.1, length: 3.2, clickBeats: 8 }), 0);
    for (; ctx.currentTime < 3; ctx.currentTime += 0.05) player.tick();
    expect(started.map(s => s.sound)).toEqual(['clickhi', 'click', 'click', 'click', 'clickhi', 'click', 'click', 'click']);
  });

  test('knows where in the loop a moment is', () => {
    const { player } = fakeAudio();
    playing = player;
    expect(player.placeAt(1)).toBeNull();
    player.loop(() => ({ hits: [], step: 0.1, length: 1.6 }), 1);
    expect(player.placeAt(0.9)).toBeNull();
    expect(player.placeAt(1.4)).toBeCloseTo(0.25, 6);
    expect(player.placeAt(1.4 + 1.6)).toBeCloseTo(0.25, 6);
    player.stop();
    expect(player.placeAt(1.4)).toBeNull();
  });

  test('stop silences what was planned and what is sounding', () => {
    const { ctx, started, player } = fakeAudio();
    player.click(1, true);
    player.hit('openhat', 1);
    ctx.currentTime = 0.2;
    player.stop();
    expect(started[0].stopped).toBe(0);
    expect(started[1].stopped).toBeGreaterThan(0.2);
    ctx.currentTime = 1;
    player.tick();
    expect(started).toHaveLength(2);
  });
});
