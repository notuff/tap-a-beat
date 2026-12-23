import { expect, test } from 'bun:test';
import { tapTempo } from '../src/ui/tap-tempo.ts';

const tapAll = (times: number[]) => times.reduce<{ taps: number[]; bpm: number | null }>((s, t) => tapTempo(s.taps, t), { taps: [], bpm: null });

test('one tap is not a tempo yet', () => {
  expect(tapAll([1000]).bpm).toBeNull();
});
test('averages the last four taps', () => {
  expect(tapAll([0, 490, 1000, 1500]).bpm).toBe(120);
  expect(tapAll([0, 1000, 1500, 2000, 2500]).bpm).toBe(120);
});
test('starts again after a pause', () => {
  expect(tapAll([0, 500, 1000, 9000]).bpm).toBeNull();
  expect(tapAll([0, 500, 1000, 9000, 9600]).bpm).toBe(100);
});
test('stays between 50 and 180', () => {
  expect(tapAll([0, 100, 200]).bpm).toBe(180);
  expect(tapAll([0, 1500, 3000]).bpm).toBe(50);
});
