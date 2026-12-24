import { totalSlots } from '../groove/pass.ts';
import { resolveLoop } from '../groove/resolve.ts';
import type { Bars, DrumId, Loop, LoopId, PlayHit, Project } from '../types.ts';
import { BARS, type Beat } from './beats.ts';

/** One round of a loop. `label` says which bars it is, such as "Bars 1-2". */
export interface Piece { label: string; beat: Beat }
export interface OwnLoop { loop: LoopId; name: string; bars: Bars; pieces: Piece[] }

/** The order in which you learn the drums of your own loop. */
const STEP_ORDER: DrumId[] = ['kick', 'snare', 'clap', 'hat', 'openhat', 'tom'];

/** The hits of one round as text, one lane per drum. Two bars that are the same become one. */
function lanesOf(hits: PlayHit[], perBar: number): { steps: DrumId[]; lanes: Beat['lanes'] } {
  const steps = STEP_ORDER.filter(drum => hits.some(hit => hit.drum === drum));
  const taken = new Set(hits.map(hit => `${hit.drum}/${hit.slot}`));
  const whole = steps.map(drum => Array.from({ length: BARS * perBar }, (_, slot) => (taken.has(`${drum}/${slot}`) ? 'x' : '.')).join(''));
  const repeats = whole.every(lane => lane.slice(0, perBar) === lane.slice(perBar));
  return { steps, lanes: Object.fromEntries(steps.map((drum, i) => [drum, repeats ? whole[i].slice(0, perBar) : whole[i]])) };
}

/** The drums with their places, short. The 1 in front keeps one bar apart from two bars of which the first is empty. */
const codeOf = (steps: DrumId[], lanes: Beat['lanes']): string =>
  steps.map(drum => `${drum}-${parseInt(`1${lanes[drum]!.replaceAll('x', '1').replaceAll('.', '0')}`, 2).toString(36)}`).join('/');

function piecesOf(loop: Loop, p: Project): Piece[] {
  const { bpm, perBeat } = p;
  const perRound = BARS * 4 * perBeat;
  const all = resolveLoop(loop, { ...p, exact: false });
  const found = new Map<string, { at: string[]; beat: Omit<Beat, 'name'> }>();
  for (let start = 0; start < totalSlots(loop.bars, perBeat); start += perRound) {
    const hits = all.filter(hit => hit.slot >= start && hit.slot < start + perRound).map(hit => ({ ...hit, slot: hit.slot - start }));
    if (!hits.length) continue;
    const { steps, lanes } = lanesOf(hits, 4 * perBeat);
    // Progress is kept under this id. It holds all that makes the piece easier or harder, and nothing else.
    const id = `own/${loop.id}/${bpm}/${perBeat}/${codeOf(steps, lanes)}`;
    const played = new Map(hits.map(({ drum, slot, offset, vel }) => [`${drum}/${slot}`, { late: offset, vel }]));
    const piece = found.get(id) ?? { at: [], beat: { id, bpm, perBeat, lanes, steps, played } };
    const firstBar = start / (4 * perBeat) + 1;
    piece.at.push(`${firstBar}-${firstBar + BARS - 1}`);
    found.set(id, piece);
  }
  return [...found.values()].map(({ at, beat }) => {
    const places = at.join(', ');
    return { label: `Bars ${places}`, beat: { ...beat, name: found.size > 1 ? `Loop ${loop.id}, bars ${places}` : `Loop ${loop.id}` } };
  });
}

/** The loops of a project that have hits, cut into rounds to practise. They sound as they do in the loop. */
export const ownLoops = (p: Project): OwnLoop[] => p.loops
  .map(loop => ({ loop: loop.id, name: `Loop ${loop.id}`, bars: loop.bars, pieces: piecesOf(loop, p) }))
  .filter(own => own.pieces.length);
