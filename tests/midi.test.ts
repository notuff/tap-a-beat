import { describe, expect, test } from 'bun:test';
import { buildBlocks } from '../src/arrange/build.ts';
import { type Track, trackOf } from '../src/arrange/track.ts';
import { trackMidi } from '../src/store/midi.ts';
import { newId } from '../src/store/project.ts';
import type { PlayHit } from '../src/types.ts';
import { readDrumMidi } from '../tools/midi.ts';
import { loopWith, projectWith } from './loops.ts';

const bytes = (...xs: number[]) => new Uint8Array(xs);
const text = (s: string) => [...s].map(c => c.charCodeAt(0));

test('reads hits, running status and long gaps, and ignores note-offs', () => {
  const events = [
    0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20, // tempo message, to be skipped
    0x00, 0x99, 36, 100, // kick at tick 0
    0x83, 0x74, 38, 80, // 500 ticks later a snare, without repeating the status byte
    0x0a, 38, 0, // velocity 0 means note-off
    0x00, 0xb9, 4, 90, // hi-hat pedal position, to be skipped
    0x00, 0x89, 36, 64, // a real note-off
    0x00, 0xff, 0x2f, 0x00,
  ];
  const file = bytes(
    ...text('MThd'), 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xe0,
    ...text('MTrk'), 0, 0, 0, events.length, ...events,
  );
  expect(readDrumMidi(file)).toEqual({
    ticksPerBeat: 480,
    notes: [
      { pitch: 36, tick: 0, vel: 100 },
      { pitch: 38, tick: 500, vel: 80 },
    ],
  });
});

test('refuses something that is not a MIDI file', () => {
  expect(() => readDrumMidi(bytes(1, 2, 3, 4))).toThrow('not a MIDI file');
});

describe('writing', () => {
  const beat = { kick: [0, 8], snare: [4, 12], hat: [0, 4, 8, 12] };
  const trackFrom = (hits: Partial<PlayHit>[], bars = 1) =>
    ({ bars, starts: [0], hits: hits.map(h => ({ id: '', drum: 'kick', slot: 0, offset: 0, vel: 0.75, ...h })) }) as Track;
  const has = (file: Uint8Array, ...part: number[]) => [...file].join().includes(part.join());

  test('the same hits and timing come out', () => {
    const one = projectWith(loopWith('A', 2, beat, { snare: 0.02, hat: -0.008 }));
    const track = trackOf({ ...one, track: buildBlocks(one, newId) }, { exact: false });
    const { ticksPerBeat, notes } = readDrumMidi(trackMidi({ name: one.name, bpm: 95, perBeat: 4, track }));
    expect(ticksPerBeat).toBe(960);
    expect(notes).toHaveLength(track.hits.length);
    const PITCH = { kick: 36, snare: 38, clap: 39, hat: 42, openhat: 46, tom: 45 };
    const said = notes.map(n => ({ pitch: n.pitch, at: (n.tick / 960) * (60 / 95), vel: n.vel }));
    for (const hit of track.hits) {
      const at = Math.max(0, (hit.slot * 60) / 95 / 4 + hit.offset);
      const found = said.filter(n => n.pitch === PITCH[hit.drum] && Math.abs(n.at - at) < 0.001);
      expect(found.map(n => n.vel)).toEqual([Math.round(hit.vel * 127)]);
    }
  });

  test('an early first hit starts at zero, and the softest still sounds', () => {
    const file = trackMidi({ name: 'é', bpm: 95, perBeat: 4, track: trackFrom([{ offset: -0.02, vel: 0.001 }]) });
    expect(readDrumMidi(file).notes).toEqual([{ pitch: 36, tick: 0, vel: 1 }]);
    expect(has(file, 0xff, 0x03, 2, 0xc3, 0xa9)).toBe(true); // the name, in UTF-8
  });

  test('triplets are exactly a third of a beat', () => {
    const track = trackFrom([0, 1, 2, 5].map(slot => ({ slot })));
    expect(readDrumMidi(trackMidi({ name: 'x', bpm: 120, perBeat: 3, track })).notes.map(n => n.tick)).toEqual([0, 320, 640, 1600]);
  });

  test('says the tempo and four beats in a bar, plays on the drum channel and lasts whole bars', () => {
    const file = trackMidi({ name: 'x', bpm: 95, perBeat: 4, track: trackFrom([{}], 2) });
    expect(has(file, 0xff, 0x51, 3, 0x09, 0xa3, 0x1b)).toBe(true);
    expect(has(file, 0xff, 0x58, 4, 4, 2)).toBe(true);
    // On at 0, off at 60, and the end at 7680: 7620 ticks later.
    expect([...file.slice(-13)]).toEqual([0, 0x99, 36, 95, 60, 0x89, 36, 0, 0xbb, 0x44, 0xff, 0x2f, 0]);
    expect([...file.slice(0, 14)]).toEqual([...text('MThd'), 0, 0, 0, 6, 0, 0, 0, 1, 0x03, 0xc0]);
    expect(new DataView(file.buffer).getUint32(18)).toBe(file.length - 22);
  });
});
