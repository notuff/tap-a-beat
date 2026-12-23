import { expect, test } from 'bun:test';
import { readDrumMidi } from '../tools/midi.ts';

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
