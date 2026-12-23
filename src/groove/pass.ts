import type { Bars, Edit, Loop, Note, Pass, PerBeat, Tap } from '../types.ts';
import { findShift, median } from './shift.ts';

export const totalSlots = (bars: Bars, perBeat: PerBeat): number => bars * 4 * perBeat;

/** From this many taps on, a pass itself shows well enough where the grid is to doubt another shift. */
const ENOUGH_TO_DOUBT = 4;

/**
 * Two shifts of the same player on the same device are close together. Further apart than this,
 * something else changed, such as the headphones, and hits would land on the wrong place.
 */
const areAlike = (a: number, b: number, step: number): boolean => Math.abs(a - b) < step / 3;

/**
 * Stores one recorded round. Only differences between drums can be heard, so the
 * kick is the reference. A layer without a kick uses the shift remembered from an
 * earlier pass, or else is centred on itself.
 */
export function makePass(
  id: string,
  taps: Tap[],
  { bpm, perBeat, remembered }: { bpm: number; perBeat: PerBeat; remembered?: number },
): Pass {
  const beat = 60 / bpm;
  const step = beat / perBeat;
  const kicks = taps.filter(tap => tap.drum === 'kick');
  const hasReference = kicks.length >= 2;

  const rough = findShift(taps.map(tap => tap.t), beat, perBeat);
  const deviation = (tap: Tap) => tap.t - rough - Math.round((tap.t - rough) / step) * step;
  const own = rough + median((hasReference ? kicks : taps).map(deviation));

  if (hasReference) return { id, bpm, taps, shift: own, shiftFrom: 'kick' };
  if (remembered !== undefined && (taps.length < ENOUGH_TO_DOUBT || areAlike(remembered, own, step))) {
    return { id, bpm, taps, shift: remembered, shiftFrom: 'remembered' };
  }
  return { id, bpm, taps, shift: own, shiftFrom: 'self' };
}

/** Once a kick has shown the real shift, passes that were centred on themselves can use it too. */
export function addReference(passes: Pass[], shift: number, perBeat: PerBeat): Pass[] {
  return passes.map(pass => {
    const step = 60 / pass.bpm / perBeat;
    return pass.shiftFrom === 'self' && areAlike(pass.shift, shift, step) ? { ...pass, shift, shiftFrom: 'remembered' } : pass;
  });
}

function passNotes(pass: Pass, total: number, perBeat: PerBeat): Note[] {
  const step = 60 / pass.bpm / perBeat;
  const notes: Note[] = [];
  pass.taps.forEach((tap, index) => {
    const t = tap.t - pass.shift;
    const slot = Math.round(t / step) || 0; // an early first tap rounds to -0
    if (slot < -1 || slot > total) return;
    notes.push({ id: `${pass.id}:${index}`, drum: tap.drum, slot, dev: t - slot * step, vel: tap.vel, feel: 0, bpm: pass.bpm });
  });
  // A tap just before the first beat or on the very last line is meant as beat one,
  // unless that drum already has a tap there.
  const startsWith = new Set(notes.filter(n => n.slot === 0).map(n => n.drum));
  const isInside = (n: Note) => n.slot >= 0 && n.slot < total;
  const inLoop = notes
    .filter(n => isInside(n) || !startsWith.has(n.drum))
    .map(n => (n.slot === -1 ? { ...n, slot: 0, dev: n.dev - step } : { ...n, slot: n.slot % total }));

  // A drum sounds once on a place: two taps there would be one hit that is too loud.
  const closest = new Map<string, Note>();
  for (const note of inLoop) {
    const other = closest.get(spot(note));
    if (!other || Math.abs(note.dev) < Math.abs(other.dev)) closest.set(spot(note), note);
  }
  return inLoop.filter(n => closest.get(spot(n)) === n);
}

const spot = (n: Note) => `${n.drum}/${n.slot}`;

/** Of several moves of one hit in a row only the last counts, so the hits it passed on the way stay. */
function withoutDetours(edits: Edit[]): Edit[] {
  return edits.filter((edit, i) => {
    if (edit.kind !== 'move') return true;
    for (let j = i + 1; j < edits.length; j++) {
      const next = edits[j];
      if (next.kind === 'add' || next.hit !== edit.hit) return true;
      if (next.kind === 'move') return false;
    }
    return true;
  });
}

function applyEdit(notes: Note[], edit: Edit, bpm: number): Note[] {
  if (edit.kind === 'add') {
    const { id, drum, slot, vel } = edit;
    const added: Note = { id, drum, slot, vel, dev: 0, feel: 0, bpm, added: true };
    return [...notes.filter(n => spot(n) !== spot(added)), added];
  }
  const note = notes.find(n => n.id === edit.hit);
  if (!note) return notes;
  if (edit.kind === 'delete') return notes.filter(n => n !== note);
  if (edit.kind === 'vel') return notes.map(n => (n === note ? { ...n, vel: edit.vel } : n));
  const moved = { ...note, slot: edit.slot };
  return [...notes.filter(n => n !== note && spot(n) !== spot(moved)), moved];
}

/** Every tap of a loop on its grid spot. Passes and edits replace older hits in the order they were made. */
export function loopNotes(loop: Loop, perBeat: PerBeat): Note[] {
  const total = totalSlots(loop.bars, perBeat);
  const bpm = loop.passes.at(-1)?.bpm ?? 0;
  const count = loop.passes.length;
  let notes: Note[] = [];
  for (let done = 0; done <= count; done++) {
    if (done > 0) {
      const fresh = passNotes(loop.passes[done - 1], total, perBeat);
      const taken = new Set(fresh.map(spot));
      notes = [...notes.filter(n => !taken.has(spot(n))), ...fresh];
    }
    const edits = loop.edits.filter(edit => (edit.after ?? count) === done);
    for (const edit of withoutDetours(edits)) notes = applyEdit(notes, edit, bpm);
  }
  return notes;
}
