import { makePass } from '../src/groove/pass.ts';
import { newProject } from '../src/store/project.ts';
import type { Bars, DrumId, Loop, LoopId, Project, Tap } from '../src/types.ts';

const BPM = 95;
const STEP = 60 / BPM / 4;

/** A loop recorded in one pass at 95 BPM, with the given places in every bar. Without places there is no pass. */
export function loopWith(id: LoopId, bars: Bars, drums: Partial<Record<DrumId, number[]>>, late: Partial<Record<DrumId, number>> = {}): Loop {
  const taps = (Object.entries(drums) as [DrumId, number[]][]).flatMap(([drum, places]) =>
    Array.from({ length: bars }, (_, bar) => places.map((place): Tap => ({ drum, t: (bar * 16 + place) * STEP + (late[drum] ?? 0) }))).flat());
  taps.sort((a, b) => a.t - b.t);
  return { id, bars, passes: taps.length ? [makePass(`pass-${id}`, taps, { bpm: BPM, perBeat: 4 })] : [], edits: [] };
}

export const projectWith = (...loops: Loop[]): Project => ({ ...newProject(1), loops });
