import { describe, expect, test } from 'bun:test';
import type { DrumId, PlayHit } from '../src/types.ts';
import { gridAction, placeName } from '../src/ui/gridKeys.ts';

const TOTAL = 32;
const hit = (slot: number, vel = 0.75): PlayHit => ({ id: 'p1:3', drum: 'snare', slot, offset: 0.02, vel });
const act = (key: string, slot: number, o: { hit?: PlayHit; drum?: DrumId; altKey?: boolean } = {}) =>
  gridAction({ key, altKey: o.altKey ?? false }, { drum: o.drum ?? 'snare', slot, hit: o.hit }, TOTAL);

describe('arrows move the focus', () => {
  test('sideways and between drums', () => {
    expect(act('ArrowRight', 4)).toEqual({ focus: { drum: 'snare', slot: 5 } });
    expect(act('ArrowLeft', 4)).toEqual({ focus: { drum: 'snare', slot: 3 } });
    expect(act('ArrowUp', 4)).toEqual({ focus: { drum: 'kick', slot: 4 } });
    expect(act('ArrowDown', 4)).toEqual({ focus: { drum: 'clap', slot: 4 } });
  });
  test('and stop at the edges', () => {
    expect(act('ArrowLeft', 0)).toEqual({ focus: { drum: 'snare', slot: 0 } });
    expect(act('ArrowRight', 31)).toEqual({ focus: { drum: 'snare', slot: 31 } });
    expect(act('ArrowUp', 4, { drum: 'kick' })).toEqual({ focus: { drum: 'kick', slot: 4 } });
    expect(act('ArrowDown', 4, { drum: 'tom' })).toEqual({ focus: { drum: 'tom', slot: 4 } });
  });
  test('Home and End jump to the ends', () => {
    expect(act('Home', 9)).toEqual({ focus: { drum: 'snare', slot: 0 } });
    expect(act('End', 9)).toEqual({ focus: { drum: 'snare', slot: 31 } });
  });
});

describe('editing', () => {
  test('Enter on an empty place adds a hit', () => {
    const edit = act('Enter', 6);
    expect(edit).toMatchObject({ kind: 'add', drum: 'snare', slot: 6, vel: 0.75 });
    expect((edit as { id: string }).id).not.toBe((act('Enter', 6) as { id: string }).id);
  });
  test('Delete and Backspace remove a hit', () => {
    for (const key of ['Delete', 'Backspace']) {
      expect(act(key, 4, { hit: hit(4) })).toEqual({ kind: 'delete', hit: 'p1:3' });
      expect(act(key, 4)).toBeNull();
    }
  });
  test('Alt and an arrow move a hit one place, around the end of the loop too', () => {
    const move = (key: string, slot: number) => act(key, slot, { hit: hit(slot), altKey: true });
    expect(move('ArrowRight', 4)).toEqual({ kind: 'move', hit: 'p1:3', slot: 5 });
    expect(move('ArrowLeft', 4)).toEqual({ kind: 'move', hit: 'p1:3', slot: 3 });
    expect(move('ArrowRight', 31)).toEqual({ kind: 'move', hit: 'p1:3', slot: 0 });
    expect(move('ArrowLeft', 0)).toEqual({ kind: 'move', hit: 'p1:3', slot: 31 });
    expect(act('ArrowRight', 4, { altKey: true })).toBeNull();
  });
  test('+ and - change the loudness, within limits', () => {
    const vel = (key: string, from: number) => (act(key, 4, { hit: hit(4, from) }) as { vel: number }).vel;
    expect(act('+', 4, { hit: hit(4) })).toMatchObject({ kind: 'vel', hit: 'p1:3' });
    expect(vel('+', 0.75)).toBeCloseTo(0.85, 6);
    expect(vel('=', 0.75)).toBeCloseTo(0.85, 6);
    expect(vel('-', 0.75)).toBeCloseTo(0.65, 6);
    expect(vel('+', 0.95)).toBe(1);
    expect(vel('-', 0.15)).toBe(0.1);
    expect(act('+', 4)).toBeNull();
  });
  test('other keys are left alone', () => {
    for (const key of ['a', ' ', 'Tab', 'Escape', 'f']) expect(act(key, 4, { hit: hit(4) })).toBeNull();
  });
});

test('places have names a person can follow', () => {
  expect(placeName(0, 4)).toBe('bar 1, beat 1');
  expect(placeName(20, 4)).toBe('bar 2, beat 2');
  expect(placeName(22, 4)).toBe('bar 2, beat 2 and a half');
  expect(placeName(21, 4)).toBe('bar 2, beat 2, step 2 of 4');
  expect(placeName(14, 3)).toBe('bar 2, beat 1, step 3 of 3');
});
