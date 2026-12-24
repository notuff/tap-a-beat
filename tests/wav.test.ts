import { describe, expect, test } from 'bun:test';
import { Player, RING_OUT } from '../src/audio/player.ts';
import { HAT_CLOSES, type Kit, LOUDNESS, MASTER, RATE } from '../src/audio/sounds.ts';
import { drawTrack, encodeWav } from '../src/audio/wav.ts';
import type { DrumId, PlayHit } from '../src/types.ts';
import { fakeContext, fakeKit } from './fake-audio.ts';

describe('the file', () => {
  test('is what it says it is', () => {
    const file = encodeWav(new Float32Array([0, 0.5, 1, 1.4, -1, -1.4]), 44100);
    const view = new DataView(file.buffer);
    const text = (at: number) => String.fromCharCode(...file.subarray(at, at + 4));
    expect([text(0), text(8), text(12), text(36)]).toEqual(['RIFF', 'WAVE', 'fmt ', 'data']);
    expect([view.getUint32(4, true), view.getUint32(16, true), view.getUint16(20, true), view.getUint16(22, true)]).toEqual([48, 16, 1, 1]);
    expect([view.getUint32(24, true), view.getUint32(28, true), view.getUint16(32, true), view.getUint16(34, true)]).toEqual([44100, 88200, 2, 16]);
    expect(view.getUint32(40, true)).toBe(12);
    expect(file).toHaveLength(56);
    expect([0, 1, 2, 3, 4, 5].map(i => view.getInt16(44 + 2 * i, true))).toEqual([0, 16384, 32767, 32767, -32767, -32767]);
  });
});

describe('drawing a track', () => {
  const hit = (drum: DrumId, slot: number, offset = 0, vel = 0.75): PlayHit => ({ id: `${drum}/${slot}`, drum, slot, offset, vel });
  /** Every sound has another value, so that you can see in the samples which one it is. */
  const kitOf = (samples: number) => Object.fromEntries(Object.keys(LOUDNESS).map((id, i) =>
    [id, { getChannelData: () => new Float32Array(samples).fill(1 / (i + 1)) }])) as unknown as Kit;
  const place = (seconds: number) => Math.round(seconds * RATE);

  test('has the same sounds, as loud and at the same moments, as the player', () => {
    const hits = [hit('openhat', 4), hit('kick', 0, 0, 0.9), hit('hat', 6, 0.01), hit('snare', 9, 0.02, 0.4), hit('tom', 12, -0.01)];
    const sound = { hits, step: 0.1, length: 1.6 };
    const { ctx, started } = fakeContext();
    const player = new Player(ctx as never, fakeKit);
    player.loop(() => sound, 0, () => {});
    for (; ctx.currentTime < 2.3; ctx.currentTime += 0.05) player.tick(); // until it is over
    expect(started).toHaveLength(5);

    const kit = kitOf(1);
    const want = new Float32Array(Math.ceil((1.6 + RING_OUT) * RATE));
    for (const { sound: id, at, gain } of started) want[place(at)] = gain * MASTER * kit[id as DrumId].getChannelData(0)[0];
    const drawn = drawTrack(kit, sound);
    expect(drawn).toHaveLength(want.length);
    const heard = [...drawn.entries()].filter(([, x]) => x !== 0);
    expect(heard.map(([i]) => i)).toEqual([...want.entries()].filter(([, x]) => x !== 0).map(([i]) => i));
    for (const [i, x] of heard) expect(x).toBeCloseTo(want[i], 6);
  });

  test('sounds that overlap are added up', () => {
    const drawn = drawTrack(kitOf(100), { hits: [hit('kick', 0, 0, 0.5), hit('snare', 0, 0, 0.5)], step: 0.1, length: 1.6 });
    expect(drawn[50]).toBeCloseTo((LOUDNESS.kick + LOUDNESS.snare / 2) * 0.5 * MASTER, 6);
  });

  test('is turned down as a whole when it would be louder than a file can hold', () => {
    const kit = kitOf(100);
    const loud = { hits: [hit('kick', 0, 0, 1), hit('snare', 0, 0, 1), hit('tom', 0, 0, 1), hit('kick', 8, 0, 1)], step: 0.1, length: 1.6 };
    const drawn = drawTrack(kit, loud);
    expect(Math.max(...drawn.slice(0, 200))).toBeCloseTo(1, 6);
    const top = [['kick', 1], ['snare', 1 / 2], ['tom', 1 / 6]].reduce((sum, [id, value]) => sum + LOUDNESS[id as DrumId] * (value as number) * MASTER, 0);
    expect(top).toBeGreaterThan(1);
    expect(drawn[place(0.8) + 50]).toBeCloseTo((LOUDNESS.kick * MASTER) / top, 6);
  });

  test('a closed hi-hat cuts off the open one before it, and only that one', () => {
    const hits = [hit('openhat', 0), hit('hat', 2), hit('openhat', 8)];
    const drawn = drawTrack(kitOf(0.5 * RATE), { hits: hits.map(h => (h.drum === 'hat' ? { ...h, vel: 0 } : h)), step: 0.1, length: 1.6 });
    const full = drawn[place(0.1)];
    expect(full).toBeGreaterThan(0);
    expect(drawn[place(0.199)]).toBe(full);
    expect(drawn[place(0.2 + HAT_CLOSES)]).toBeCloseTo(full / Math.E, 4);
    expect(drawn[place(0.4)]).toBeLessThan(full / 1000);
    expect(drawn[place(1.25)]).toBe(full);
  });

  test('an early first hit moves everything, so that nothing is cut off', () => {
    const drawn = drawTrack(kitOf(1), { hits: [hit('kick', 0, -0.01), hit('snare', 4)], step: 0.1, length: 1.6 });
    expect([...drawn.entries()].filter(([, x]) => x !== 0).map(([i]) => i)).toEqual([0, place(0.41)]);
    expect(drawn).toHaveLength(Math.ceil((1.6 + RING_OUT + 0.01) * RATE));
  });

  test('the last sound fits', () => {
    const drawn = drawTrack(kitOf(0.5 * RATE), { hits: [hit('kick', 15, 0.03)], step: 0.1, length: 1.6 });
    expect(drawn.at(-1)).toBe(0);
  });
});
