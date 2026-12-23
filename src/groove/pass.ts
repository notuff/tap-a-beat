import type { Bars, Loop, Note, Pass, PerBeat, Tap } from '../types.ts';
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
  return notes
    .filter(n => isInside(n) || !startsWith.has(n.drum))
    .map(n => (n.slot === -1 ? { ...n, slot: 0, dev: n.dev - step } : { ...n, slot: n.slot % total }));
}

/** Every tap of a loop on its grid spot, with later passes and edits replacing older hits. */
export function loopNotes(loop: Loop, perBeat: PerBeat): Note[] {
  const total = totalSlots(loop.bars, perBeat);
  const spot = (n: Note) => `${n.drum}/${n.slot}`;
  let notes: Note[] = [];
  for (const pass of loop.passes) {
    const fresh = passNotes(pass, total, perBeat);
    const taken = new Set(fresh.map(spot));
    notes = [...notes.filter(n => !taken.has(spot(n))), ...fresh];
  }
  for (const edit of loop.edits) {
    if (edit.kind === 'add') {
      const { id, drum, slot, vel } = edit;
      const added: Note = { id, drum, slot, vel, dev: 0, feel: 0, bpm: loop.passes.at(-1)?.bpm ?? 0, added: true };
      notes = [...notes.filter(n => spot(n) !== spot(added)), added];
      continue;
    }
    const note = notes.find(n => n.id === edit.hit);
    if (!note) continue;
    if (edit.kind === 'delete') {
      notes = notes.filter(n => n !== note);
    } else if (edit.kind === 'vel') {
      notes = notes.map(n => (n === note ? { ...n, vel: edit.vel } : n));
    } else {
      const moved = { ...note, slot: edit.slot };
      notes = [...notes.filter(n => n !== note && spot(n) !== spot(moved)), moved];
    }
  }
  return notes;
}
