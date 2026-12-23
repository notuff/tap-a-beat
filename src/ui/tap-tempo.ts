import { clampBpm } from '../store/project.ts';

const PAUSE_MS = 2000;
const KEEP = 4;

/** Adds a tap at `now` (ms). The tempo is the average over the last four taps, or null after a single one. */
export function tapTempo(earlier: number[], now: number): { taps: number[]; bpm: number | null } {
  const goesOn = earlier.length > 0 && now - earlier[earlier.length - 1] < PAUSE_MS;
  const taps = [...(goesOn ? earlier : []), now].slice(-KEEP);
  if (taps.length < 2) return { taps, bpm: null };
  const interval = (now - taps[0]) / (taps.length - 1);
  return { taps, bpm: clampBpm(60_000 / interval, 95) };
}
