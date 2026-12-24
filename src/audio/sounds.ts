import type { DrumId } from '../types.ts';

export type SoundId = DrumId | 'click' | 'clickhi';
export type Kit = Record<SoundId, AudioBuffer>;

export const RATE = 44100;

function fade(c: BaseAudioContext, at: number, peak: number, secs: number): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(peak, at);
  g.gain.exponentialRampToValueAtTime(0.0005, at + secs);
  g.connect(c.destination);
  return g;
}

function tone(c: BaseAudioContext, type: OscillatorType, from: number, to: number, sweep: number, peak: number, secs: number): void {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, 0);
  o.frequency.exponentialRampToValueAtTime(to, sweep);
  o.connect(fade(c, 0, peak, secs));
  o.start(0);
}

function hiss(c: BaseAudioContext, type: BiquadFilterType, freq: number, q: number, at: number, peak: number, secs: number): void {
  const buffer = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = c.createBufferSource();
  source.buffer = buffer;
  const filter = c.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  source.connect(filter);
  filter.connect(fade(c, at, peak, secs));
  source.start(at);
}

const RECIPES: Record<SoundId, [secs: number, draw: (c: BaseAudioContext) => void]> = {
  kick: [0.5, c => {
    tone(c, 'sine', 160, 46, 0.09, 1, 0.42);
    hiss(c, 'highpass', 2500, 0.7, 0, 0.18, 0.012);
  }],
  snare: [0.3, c => {
    tone(c, 'triangle', 210, 180, 0.05, 0.6, 0.13);
    hiss(c, 'highpass', 1600, 0.7, 0, 0.7, 0.2);
  }],
  clap: [0.35, c => {
    hiss(c, 'bandpass', 1400, 1.2, 0, 1, 0.012);
    hiss(c, 'bandpass', 1400, 1.2, 0.012, 1, 0.012);
    hiss(c, 'bandpass', 1400, 1.2, 0.024, 1, 0.2);
  }],
  hat: [0.1, c => hiss(c, 'highpass', 7500, 0.8, 0, 0.6, 0.055)],
  openhat: [0.5, c => hiss(c, 'highpass', 7000, 0.8, 0, 0.6, 0.38)],
  tom: [0.45, c => tone(c, 'sine', 190, 98, 0.16, 0.9, 0.4)],
  click: [0.06, c => tone(c, 'square', 1500, 1500, 0.01, 0.35, 0.035)],
  clickhi: [0.06, c => tone(c, 'square', 2200, 2200, 0.01, 0.4, 0.04)],
};

/** How loud every sound is next to the others, and all of them together. Playing and saving as WAV both use these. */
export const LOUDNESS: Record<SoundId, number> = { kick: 1, snare: 0.75, clap: 0.7, hat: 0.4, openhat: 0.38, tom: 0.8, click: 0.3, clickhi: 0.35 };
export const MASTER = 0.8;
/** How fast a closed hi-hat cuts off an open one, in seconds: after this long a third is left. */
export const HAT_CLOSES = 0.012;

async function draw([secs, make]: (typeof RECIPES)[SoundId]): Promise<AudioBuffer> {
  const c = new OfflineAudioContext(1, Math.ceil(RATE * secs), RATE);
  make(c);
  const buffer = await c.startRendering();
  const data = buffer.getChannelData(0);
  const top = data.reduce((max, x) => Math.max(max, Math.abs(x)), 0) || 1;
  for (let i = 0; i < data.length; i++) data[i] /= top;
  return buffer;
}

/** Draws every sound into memory once, so that a tap can start one at once. */
export async function makeKit(): Promise<Kit> {
  const ids = Object.keys(RECIPES) as SoundId[];
  const buffers = await Promise.all(ids.map(id => draw(RECIPES[id])));
  return Object.fromEntries(ids.map((id, i) => [id, buffers[i]])) as Kit;
}
