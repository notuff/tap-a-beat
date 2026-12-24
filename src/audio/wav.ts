import { type LoopState, RING_OUT } from './player.ts';
import { HAT_CLOSES, type Kit, LOUDNESS, MASTER, RATE } from './sounds.ts';

const HEADER = 44;

/**
 * Draws a track that plays once, as samples. It adds the sounds up itself: a browser drawing thousands
 * of sounds in one go gets very slow.
 */
export function drawTrack(kit: Kit, { hits, step, length }: LoopState): Float32Array {
  const timed = hits.map(({ drum, slot, offset, vel }) => ({ drum, vel, at: slot * step + offset })).sort((a, b) => a.at - b.at);
  // A first hit can be early. Then everything starts a little later, so that the file has all of it.
  const lead = Math.max(0, -(timed[0]?.at ?? 0));
  const track = new Float32Array(Math.ceil((length + RING_OUT + lead) * RATE));
  // For every open hi-hat, when the next closed one cuts it off. Only the last open one before it is cut off.
  const cutBy = new Map<number, number>();
  let closed = Infinity;
  for (let i = timed.length - 1; i >= 0; i--) {
    if (timed[i].drum === 'hat') closed = timed[i].at;
    if (timed[i].drum !== 'openhat') continue;
    cutBy.set(i, closed);
    closed = Infinity;
  }

  timed.forEach(({ drum, vel, at }, hit) => {
    const sound = kit[drum].getChannelData(0);
    const start = Math.round((lead + at) * RATE);
    const cut = Math.round((lead + (cutBy.get(hit) ?? Infinity)) * RATE) - start;
    const loudness = LOUDNESS[drum] * vel * MASTER;
    const end = Math.min(sound.length, track.length - start);
    for (let i = 0; i < end; i++) {
      track[start + i] += sound[i] * (i > cut ? loudness * Math.exp((cut - i) / (HAT_CLOSES * RATE)) : loudness);
    }
  });

  // Several loud drums at once can be more than a file can hold. Cutting off the tops would sound torn.
  let top = 1;
  for (const x of track) top = Math.max(top, Math.abs(x));
  if (top > 1) for (let i = 0; i < track.length; i++) track[i] /= top;
  return track;
}

/** A WAV file with one channel of 16 bits. */
export function encodeWav(samples: Float32Array, rate: number): Uint8Array<ArrayBuffer> {
  const size = samples.length * 2;
  const file = new Uint8Array(HEADER + size);
  const view = new DataView(file.buffer);
  const text = (at: number, letters: string) => file.set([...letters].map(c => c.charCodeAt(0)), at);
  text(0, 'RIFF');
  view.setUint32(4, HEADER - 8 + size, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); // size of this part
  view.setUint16(20, 1, true); // plain samples
  view.setUint16(22, 1, true); // one channel
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true); // bytes per second
  view.setUint16(32, 2, true); // bytes per sample
  view.setUint16(34, 16, true); // bits per sample
  text(36, 'data');
  view.setUint32(40, size, true);
  for (let i = 0; i < samples.length; i++) {
    view.setInt16(HEADER + 2 * i, Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), true);
  }
  return file;
}
