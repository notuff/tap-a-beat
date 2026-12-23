import type { PerBeat } from '../types.ts';

export function median(xs: number[]): number {
  if (!xs.length) return 0;
  const sorted = [...xs].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const TAU = 2 * Math.PI;
const SEARCH_STEP = 0.001;

/**
 * How far a whole pass is shifted against the click, by sound delay and reaction.
 * Tries every shift of less than half an eighth note, and keeps the one where the
 * taps line up best with the beats, the eighths and the chosen grid.
 */
export function findShift(times: number[], beat: number, perBeat: PerBeat): number {
  if (!times.length) return 0;
  const levels: [length: number, weight: number][] = [[beat, 0.5], [beat / perBeat, 1]];
  if (perBeat === 4) levels.push([beat / 2, 1]);

  // How well the taps line up at a given shift is a sum of cosines per level. Adding
  // the taps up once per level gives the same result as visiting them for every shift.
  const waves = levels.map(([length, weight]) => {
    const turn = TAU / length;
    let cos = 0;
    let sin = 0;
    for (const t of times) {
      cos += Math.cos(turn * t);
      sin += Math.sin(turn * t);
    }
    return { turn, weight, cos, sin };
  });

  const reach = Math.floor(((beat / 4) * 0.95) / SEARCH_STEP);
  let best = 0;
  let bestScore = -Infinity;
  for (let i = -reach; i <= reach; i++) {
    const shift = i * SEARCH_STEP;
    // A small penalty keeps the shift near zero when several fit equally well.
    let score = -0.1 * times.length * (shift / 0.2) ** 2;
    for (const w of waves) score += w.weight * (w.cos * Math.cos(w.turn * shift) + w.sin * Math.sin(w.turn * shift));
    if (score > bestScore) {
      bestScore = score;
      best = shift;
    }
  }
  return best;
}
