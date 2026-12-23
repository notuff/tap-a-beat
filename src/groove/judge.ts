import type { DrumId, Tap } from '../types.ts';
import { steadyMean } from './habit.ts';

/** A hit of the beat, counted in places from the start of the round. */
export interface Target { drum: DrumId; slot: number }
export type Verdict = 'right' | 'early' | 'late' | 'missed';
/** `off` is how late (+) or early (-) it was in seconds, after taking out the steady delay. */
export interface JudgedHit extends Target { verdict: Verdict; off: number }

export interface RoundResult {
  hits: JudgedHit[];
  /** Taps that belong to no hit, on the place closest to them. */
  extra: Target[];
  /** The steady delay of the whole round, in seconds. The player and the device can both cause it. */
  shift: number;
  /** Number of taps in this round. */
  heard: number;
  mistakes: number;
  good: boolean;
}

/** Seconds from the beat that still count as right. */
const RIGHT = 0.045;
/** Further from a hit than this, a tap was not meant for it. */
const REACH = 0.15;
const EARLIEST_SHIFT = -0.12;
const LATEST_SHIFT = 0.25;
const SEARCH_STEP = 0.005;
/** Taps further than this from their hit say nothing about the delay of the whole round. */
const SEARCH_REACH = 0.1;
const USUAL_WOBBLE = 0.02;
const HITS_PER_MISTAKE = 5;

interface Planned extends Target { at: number; reach: number }

const byDrum = <T extends { drum: DrumId }>(items: T[]): Map<DrumId, T[]> => {
  const groups = new Map<DrumId, T[]>();
  for (const item of items) groups.set(item.drum, [...(groups.get(item.drum) ?? []), item]);
  return groups;
};

/** Every hit from one round before to one round after, so that taps around the edges find their own round. */
function planHits(targets: Target[], round: number, step: number, total: number): Planned[] {
  const plan: Planned[] = [];
  for (const [drum, group] of byDrum(targets)) {
    const slots = [round - 1, round, round + 1]
      .filter(r => r >= 0)
      .flatMap(r => group.map(target => r * total + target.slot))
      .sort((a, b) => a - b);
    slots.forEach((slot, i) => {
      const gap = Math.min(slot - (slots[i - 1] ?? -Infinity), (slots[i + 1] ?? Infinity) - slot);
      plan.push({ drum, slot, at: slot * step, reach: Math.min(REACH, (gap * step) / 2) });
    });
  }
  return plan;
}

/** The delay at which the taps fit the hits best. */
function findDelay(plan: Planned[], taps: Map<DrumId, Tap[]>): number {
  const nearest = (hit: Planned, shift: number): number => {
    let best = Infinity;
    for (const tap of taps.get(hit.drum) ?? []) {
      const off = tap.t - hit.at - shift;
      if (Math.abs(off) < Math.abs(best)) best = off;
    }
    return best;
  };
  let delay = 0;
  let bestFit = 0;
  for (let i = Math.round(EARLIEST_SHIFT / SEARCH_STEP); i <= Math.round(LATEST_SHIFT / SEARCH_STEP); i++) {
    const shift = i * SEARCH_STEP;
    let fit = -0.02 * plan.length * (shift / LATEST_SHIFT) ** 2; // no delay, when several fit equally well
    for (const hit of plan) fit += Math.max(0, 1 - (nearest(hit, shift) / SEARCH_REACH) ** 2);
    if (fit > bestFit) {
      bestFit = fit;
      delay = shift;
    }
  }
  const offs = plan.map(hit => nearest(hit, delay)).filter(off => Math.abs(off) < SEARCH_REACH);
  return offs.length ? delay + steadyMean(offs, USUAL_WOBBLE) : 0;
}

/** Gives every hit at most one tap and every tap at most one hit, the closest pairs first. */
function pairUp(plan: Planned[], taps: Tap[], shift: number): Map<Planned, { tap: Tap; off: number }> {
  const pairs = plan.flatMap(hit =>
    taps
      .filter(tap => tap.drum === hit.drum)
      .map(tap => ({ hit, tap, off: tap.t - hit.at - shift }))
      .filter(({ off }) => Math.abs(off) <= hit.reach));
  pairs.sort((a, b) => Math.abs(a.off) - Math.abs(b.off));
  const found = new Map<Planned, { tap: Tap; off: number }>();
  const used = new Set<Tap>();
  for (const { hit, tap, off } of pairs) {
    if (found.has(hit) || used.has(tap)) continue;
    found.set(hit, { tap, off });
    used.add(tap);
  }
  return found;
}

/**
 * Compares the taps of one round with the beat. `taps` may hold other rounds too: their times
 * count from the first beat of round 0.
 */
export function judgeRound(o: { targets: Target[]; taps: Tap[]; round: number; step: number; total: number }): RoundResult {
  const { targets, round, step, total } = o;
  const start = round * total;
  const isInRound = (slot: number) => slot >= start && slot < start + total;
  // Only what can belong to this round or to a hit right next to it.
  const taps = o.taps.filter(tap => tap.t > start * step - total * step / 2 && tap.t < (start + total * 1.5) * step);

  const plan = planHits(targets, round, step, total);
  const ours = plan.filter(hit => isInRound(hit.slot));
  const shift = findDelay(ours, byDrum(taps));
  const found = pairUp(plan, taps, shift);
  const used = new Set([...found.values()].map(({ tap }) => tap));

  const hits = ours
    .sort((a, b) => a.slot - b.slot)
    .map((hit): JudgedHit => {
      const off = found.get(hit)?.off;
      const verdict = off === undefined ? 'missed' : Math.abs(off) <= RIGHT ? 'right' : off < 0 ? 'early' : 'late';
      return { drum: hit.drum, slot: hit.slot - start, verdict, off: off ?? 0 };
    });
  const extra = taps
    .filter(tap => !used.has(tap))
    .map(tap => ({ drum: tap.drum, slot: Math.round((tap.t - shift) / step) }))
    .filter(({ slot }) => isInRound(slot))
    .map(({ drum, slot }) => ({ drum, slot: slot - start }));

  const mistakes = hits.filter(hit => hit.verdict !== 'right').length + extra.length;
  return {
    hits,
    extra,
    shift,
    heard: hits.filter(hit => hit.verdict !== 'missed').length + extra.length,
    mistakes,
    good: mistakes <= Math.max(1, Math.floor(hits.length / HITS_PER_MISTAKE)),
  };
}
