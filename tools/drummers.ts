// Checks the tidying against real drummers from the Groove MIDI Dataset (Google, CC BY 4.0).
// We take a real performance, make it sloppy the way an untrained player would, tidy it,
// and see which version comes closest to what the drummer really played.
// Run: bun tools/drummers.ts   (expects the unpacked MIDI-only dataset in data/groove)
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { analyseLoop, tidyDev } from '../src/groove/habit.ts';
import { makePass } from '../src/groove/pass.ts';
import type { Bars, DrumId, Note, Tap } from '../src/types.ts';
import { randomFrom, rmsError, sloppiness } from '../tests/players.ts';
import { readDrumMidi } from './midi.ts';

const DATA = join(import.meta.dir, '..', 'data', 'groove');
const DRUM_OF: Record<number, DrumId> = {};
const assign = (drum: DrumId, pitches: number[]) => pitches.forEach(p => { DRUM_OF[p] = drum; });
assign('kick', [36]);
assign('snare', [37, 38, 40]);
assign('hat', [42, 22, 44, 51, 53, 59]);
assign('openhat', [26, 46]);
assign('tom', [43, 45, 47, 48, 50, 58]);

const VERSIONS = {
  'as played': (n: Note) => n.dev,
  'exact grid': () => 0,
  'tidied 50%': (n: Note) => tidyDev(n, 0.5),
  'tidied 80%': (n: Note) => tidyDev(n, 0.8),
  'only the habit': (n: Note) => tidyDev(n, 1),
};
type Version = keyof typeof VERSIONS;
const names = Object.keys(VERSIONS) as Version[];

interface Performance { file: string; bpm: number; style: string }

function performances(): Performance[] {
  const info = join(DATA, 'info.csv');
  if (!existsSync(info)) throw new Error(`No dataset in ${DATA}. See docs/real-drummers.md.`);
  const [head, ...lines] = readFileSync(info, 'utf8').trim().split(/\r?\n/);
  const columns = head.split(',');
  return lines
    .map(line => Object.fromEntries(line.split(',').map((value, i) => [columns[i], value])))
    .filter(row => row.beat_type === 'beat' && row.time_signature === '4-4' && !/jazz|swing|shuffle/i.test(row.style))
    .map(row => ({ file: row.midi_filename, bpm: Number(row.bpm), style: row.style }));
}

/** Error in ms of each version against the original, or null when the performance is too short or too empty. */
function compare(p: Performance, bars: Bars, noise: number, seed: number): Record<Version, number> | null {
  const { ticksPerBeat, notes: hits } = readDrumMidi(new Uint8Array(readFileSync(join(DATA, p.file))));
  const beat = 60 / p.bpm;
  const step = beat / 4;
  const length = bars * 4 * beat;
  const all = hits.filter(h => DRUM_OF[h.pitch]).map(h => ({ drum: DRUM_OF[h.pitch], t: (h.tick / ticksPerBeat) * beat }));
  if (!all.some(h => h.t > length - beat)) return null;
  const original = all.filter(h => h.t < length - step / 2);
  if (original.filter(h => h.drum === 'kick').length < 2 || original.length < bars * 4) return null;

  const random = randomFrom(seed);
  const sloppy: Tap[] = original.map(h => ({ drum: h.drum, t: h.t + sloppiness(random, noise) }));
  const pass = makePass('p', sloppy, { bpm: p.bpm, perBeat: 4 });
  const { notes } = analyseLoop({ id: 'A', bars, passes: [pass], edits: [] }, 4);
  const pairs = (version: (n: Note) => number) =>
    notes.map((n): [number, number] => {
      const want = original[Number(n.id.split(':')[1])].t;
      const wrapped = n.slot === 0 && want > length / 2 ? length : 0;
      return [n.slot * step + version(n) + wrapped, want];
    });
  return Object.fromEntries(names.map(name => [name, rmsError(pairs(VERSIONS[name]))])) as Record<Version, number>;
}

const average = (xs: number[]) => xs.reduce((a, x) => a + x, 0) / xs.length;
const list = performances();
console.log(`${list.length} performances in straight 4/4\n`);
console.log(`| Loop | Sloppiness | Performances | ${names.map(n => `Error, ${n}`).join(' | ')} | Habit beats grid |`);
console.log(`|---|---|---|${names.map(() => '---').join('|')}|---|`);
for (const bars of [4, 8] as const) {
  for (const noise of [0.015, 0.025, 0.035]) {
    const results = list.map((p, i) => compare(p, bars, noise, i + 1)).filter(r => r !== null);
    const wins = results.filter(r => r['only the habit'] < r['exact grid']).length;
    const cells = names.map(n => `${average(results.map(r => r[n])).toFixed(1)} ms`);
    console.log(`| ${bars} bars | ${noise * 1000} ms | ${results.length} | ${cells.join(' | ')} | ${Math.round((100 * wins) / results.length)}% |`);
  }
}
