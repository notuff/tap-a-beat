import type { Bars, Loop, Note, Pass, PerBeat, Tap } from '../types.ts';
import { findShift, median } from './shift.ts';

export const totalSlots = (bars: Bars, perBeat: PerBeat): number => bars * 4 * perBeat;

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
  if (!hasReference && remembered !== undefined) return { id, bpm, taps, shift: remembered, shiftFrom: 'remembered' };

  const rough = findShift(taps.map(tap => tap.t), beat, perBeat);
  const deviation = (tap: Tap) => tap.t - rough - Math.round((tap.t - rough) / step) * step;
  const shift = rough + median((hasReference ? kicks : taps).map(deviation));
  return { id, bpm, taps, shift, shiftFrom: hasReference ? 'kick' : 'self' };
}

function passNotes(pass: Pass, total: number, perBeat: PerBeat): Note[] {
  const step = 60 / pass.bpm / perBeat;
  const notes: Note[] = [];
  pass.taps.forEach((tap, index) => {
    const t = tap.t - pass.shift;
    const slot = Math.round(t / step) || 0; // an early first tap rounds to -0
    if (slot < 0 || slot > total) return;
    notes.push({ id: `${pass.id}:${index}`, drum: tap.drum, slot, dev: t - slot * step, vel: tap.vel, feel: 0, bpm: pass.bpm });
  });
  // A tap on the very last line is beat one of the next round.
  const startsWith = new Set(notes.filter(n => n.slot === 0).map(n => n.drum));
  return notes.filter(n => n.slot < total || !startsWith.has(n.drum)).map(n => ({ ...n, slot: n.slot % total }));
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
