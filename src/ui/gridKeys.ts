import { PLAIN_VEL } from '../groove/resolve.ts';
import { newId } from '../store/project.ts';
import type { DrumId, Edit, PerBeat, PlayHit } from '../types.ts';
import { LANE_ORDER } from './drums.ts';

export interface Place { drum: DrumId; slot: number }

const LOUDNESS_STEP = 0.1;
const SOFTEST = 0.1;

export const addHit = ({ drum, slot }: Place): Edit => ({ kind: 'add', id: newId(), drum, slot, vel: PLAIN_VEL });

/** Moves a hit by whole places. Past the end of the loop it comes back at the start. */
export const moveHit = (hit: PlayHit, by: number, total: number): Edit & { kind: 'move' } =>
  ({ kind: 'move', hit: hit.id, slot: (hit.slot + by + total) % total });

export const changeLoudness = (hit: PlayHit, direction: 1 | -1): Edit => {
  const vel = hit.vel + direction * LOUDNESS_STEP;
  return { kind: 'vel', hit: hit.id, vel: Math.max(SOFTEST, Math.min(1, vel)) };
};

/** What a key does on a place in the loop: an edit, a new place for the focus, or nothing. */
export function gridAction(
  e: { key: string; altKey: boolean },
  { drum, slot, hit }: Place & { hit?: PlayHit },
  total: number,
): Edit | { focus: Place } | null {
  if (e.altKey) {
    if (hit && e.key === 'ArrowLeft') return moveHit(hit, -1, total);
    if (hit && e.key === 'ArrowRight') return moveHit(hit, 1, total);
    return null;
  }
  const lane = LANE_ORDER.indexOf(drum);
  switch (e.key) {
    case 'ArrowLeft': return { focus: { drum, slot: Math.max(0, slot - 1) } };
    case 'ArrowRight': return { focus: { drum, slot: Math.min(total - 1, slot + 1) } };
    case 'ArrowUp': return { focus: { drum: LANE_ORDER[Math.max(0, lane - 1)], slot } };
    case 'ArrowDown': return { focus: { drum: LANE_ORDER[Math.min(LANE_ORDER.length - 1, lane + 1)], slot } };
    case 'Home': return { focus: { drum, slot: 0 } };
    case 'End': return { focus: { drum, slot: total - 1 } };
    case 'Enter': return hit ? null : addHit({ drum, slot });
    case 'Delete':
    case 'Backspace': return hit ? { kind: 'delete', hit: hit.id } : null;
    case '+':
    case '=': return hit ? changeLoudness(hit, 1) : null; // = is + without Shift
    case '-': return hit ? changeLoudness(hit, -1) : null;
    default: return null;
  }
}

export function placeName(slot: number, perBeat: PerBeat): string {
  const beat = Math.floor(slot / perBeat);
  const part = slot % perBeat;
  const name = `bar ${Math.floor(beat / 4) + 1}, beat ${(beat % 4) + 1}`;
  if (part === 0) return name;
  return perBeat === 4 && part === 2 ? `${name} and a half` : `${name}, step ${part + 1} of ${perBeat}`;
}
