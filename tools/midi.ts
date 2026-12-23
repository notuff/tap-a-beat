/** Just enough MIDI reading to get drum hits out of a file: note-ons, nothing else. */
export interface MidiHit { pitch: number; tick: number; vel: number }

export function readDrumMidi(bytes: Uint8Array): { ticksPerBeat: number; notes: MidiHit[] } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (tag(0) !== 'MThd') throw new Error('not a MIDI file');

  const ticksPerBeat = view.getUint16(12);
  const notes: MidiHit[] = [];
  let at = 8 + view.getUint32(4);
  while (at + 8 <= bytes.length) {
    const end = at + 8 + view.getUint32(at + 4);
    if (tag(at) === 'MTrk') readTrack(bytes, at + 8, end, notes);
    at = end;
  }
  notes.sort((a, b) => a.tick - b.tick);
  return { ticksPerBeat, notes };
}

function readTrack(bytes: Uint8Array, start: number, end: number, notes: MidiHit[]): void {
  let at = start;
  let tick = 0;
  let status = 0;
  const readLength = () => {
    let value = 0;
    let byte: number;
    do {
      byte = bytes[at++];
      value = (value << 7) | (byte & 0x7f);
    } while (byte & 0x80);
    return value;
  };
  // Reading the length moves `at`, so it has to finish before the skip is added.
  const skipMessage = () => {
    const length = readLength();
    at += length;
  };
  while (at < end) {
    tick += readLength();
    if (bytes[at] & 0x80) status = bytes[at++];
    if (status === 0xff) {
      at++; // the kind of message
      skipMessage();
    } else if (status === 0xf0 || status === 0xf7) {
      skipMessage();
    } else {
      const kind = status >> 4;
      if (kind === 0x9 && bytes[at + 1] > 0) notes.push({ pitch: bytes[at], tick, vel: bytes[at + 1] });
      at += kind === 0xc || kind === 0xd ? 1 : 2;
    }
  }
}
