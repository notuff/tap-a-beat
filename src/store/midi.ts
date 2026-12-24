import type { Track } from '../arrange/track.ts';
import type { DrumId, PerBeat } from '../types.ts';

const TICKS_PER_BEAT = 960;
/** Drums have no length in MIDI, but every note needs an end. */
const NOTE_TICKS = 60;
/** The numbers that every music program knows for these drums. */
const PITCH: Record<DrumId, number> = { kick: 36, snare: 38, clap: 39, hat: 42, openhat: 46, tom: 45 };
// Channel 10, the one for drums, is number 9 in the file.
const NOTE_ON = 0x99;
const NOTE_OFF = 0x89;

const bigEndian = (value: number, bytes: number): number[] =>
  Array.from({ length: bytes }, (_, i) => (value >>> (8 * (bytes - 1 - i))) & 0xff);

/** A number in groups of seven bits. All but the last have the highest bit set. */
function variableLength(value: number): number[] {
  const bytes = [value & 0x7f];
  for (let rest = value >>> 7; rest > 0; rest >>>= 7) bytes.unshift((rest & 0x7f) | 0x80);
  return bytes;
}

const chunk = (tag: string, data: number[]): number[] =>
  [...[...tag].map(c => c.charCodeAt(0)), ...bigEndian(data.length, 4), ...data];

const about = (kind: number, data: number[]): number[] => [0xff, kind, ...variableLength(data.length), ...data];

/** The track as a MIDI file for other music programs: every hit with its own timing and loudness. */
export function trackMidi({ name, bpm, perBeat, track }: { name: string; bpm: number; perBeat: PerBeat; track: Track }): Uint8Array<ArrayBuffer> {
  const events: { tick: number; bytes: number[] }[] = [
    { tick: 0, bytes: about(0x03, [...new TextEncoder().encode(name)]) },
    { tick: 0, bytes: about(0x51, bigEndian(Math.round(60_000_000 / bpm), 3)) },
    { tick: 0, bytes: about(0x58, [4, 2, 24, 8]) }, // four quarter notes in a bar
  ];
  for (const { drum, slot, offset, vel } of track.hits) {
    // An early hit on the very first beat can't start before the file does.
    const tick = Math.max(0, Math.round((slot / perBeat + (offset * bpm) / 60) * TICKS_PER_BEAT));
    const loudness = Math.max(1, Math.min(127, Math.round(vel * 127)));
    events.push({ tick, bytes: [NOTE_ON, PITCH[drum], loudness] }, { tick: tick + NOTE_TICKS, bytes: [NOTE_OFF, PITCH[drum], 0] });
  }
  events.sort((a, b) => a.tick - b.tick);
  events.push({ tick: Math.max(track.bars * 4 * TICKS_PER_BEAT, events.at(-1)!.tick), bytes: about(0x2f, []) });

  let before = 0;
  const data: number[] = [];
  for (const { tick, bytes } of events) {
    data.push(...variableLength(tick - before), ...bytes);
    before = tick;
  }
  return new Uint8Array([...chunk('MThd', [...bigEndian(0, 2), ...bigEndian(1, 2), ...bigEndian(TICKS_PER_BEAT, 2)]), ...chunk('MTrk', data)]);
}
