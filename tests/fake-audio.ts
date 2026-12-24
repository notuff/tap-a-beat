import type { Kit } from '../src/audio/sounds.ts';

const NAMES = ['kick', 'snare', 'clap', 'hat', 'openhat', 'tom', 'click', 'clickhi'];
/** Every sound is only its own name. */
export const fakeKit = Object.fromEntries(NAMES.map(name => [name, name])) as unknown as Kit;

/** Only as much of an AudioContext as this app uses, keeping a list of what was started and stopped. */
export function fakeContext() {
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
  return { ctx, started };
}
