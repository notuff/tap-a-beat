import type { Speed } from '../practice/beats.ts';
import { withStorage } from './storage.ts';

const PROGRESS = 'tap:practice';

export interface Place { beat: string; speed: Speed; step: number }
export interface Progress {
  /** Finished steps, as "beat/speed/step". */
  done: string[];
  /** Where you were last. */
  at: Place | null;
}

export const doneKey = (beat: string, speed: Speed, step: number): string => `${beat}/${speed}/${step}`;

const isPlace = (x: unknown): x is Place => {
  const o = x as Partial<Place> | null;
  return typeof o === 'object' && o !== null && typeof o.beat === 'string'
    && (o.speed === 'slow' || o.speed === 'medium' || o.speed === 'full') && Number.isInteger(o.step);
};

export function loadProgress(s?: Storage): Progress {
  return withStorage<Progress>(s, { done: [], at: null }, store => {
    const saved = JSON.parse(store.getItem(PROGRESS) ?? '{}') as { done?: unknown; at?: unknown } | null;
    return {
      done: Array.isArray(saved?.done) ? saved.done.filter(x => typeof x === 'string') : [],
      at: isPlace(saved?.at) ? saved.at : null,
    };
  });
}

/** Adds to what is there, because another tab may have finished steps too. */
export function saveProgress(p: Progress, s?: Storage): void {
  const done = [...new Set([...loadProgress(s).done, ...p.done])];
  withStorage(s, undefined, store => store.setItem(PROGRESS, JSON.stringify({ done, at: p.at })));
}
