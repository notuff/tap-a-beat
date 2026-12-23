/** The part of an AudioContext the clock needs. Not every browser has all of it. */
export interface ClockSource {
  currentTime: number;
  baseLatency?: number;
  outputLatency?: number;
  getOutputTimestamp?(): { contextTime?: number; performanceTime?: number };
}

const soundDelay = (ctx: ClockSource): number => (ctx.baseLatency || 0) + (ctx.outputLatency || 0);

/** Time between asking for a sound and hearing it, as far as the browser knows. */
export const soundDelayMs = (ctx: ClockSource): number => soundDelay(ctx) * 1000;

/** Two ways to work out the heard time may differ a little. Further apart than this, the timestamp is wrong. */
const PLAUSIBLE = 0.3;

/** Which moment of the audio you were hearing at `perfMs`. `nowMs` is performance.now(). */
export function heardAt(ctx: ClockSource, perfMs: number, nowMs: number): number {
  const estimate = ctx.currentTime - soundDelay(ctx) + (perfMs - nowMs) / 1000;
  const stamp = ctx.getOutputTimestamp?.();
  if (!stamp?.performanceTime || stamp.contextTime === undefined) return estimate;
  const measured = stamp.contextTime + (perfMs - stamp.performanceTime) / 1000;
  return Math.abs(measured - estimate) < PLAUSIBLE ? measured : estimate;
}

/** Sound starts blocked until a tap or click, and a locked tablet or pulled-out headphones can stop it again. */
export async function ensureRunning(ctx: Pick<AudioContext, 'state' | 'resume'>): Promise<void> {
  if (ctx.state !== 'running') await ctx.resume();
}
