import { expect, test } from 'bun:test';
import { dropIndex } from '../src/ui/drag.ts';
import { trackTime } from '../src/ui/TrackView.tsx';

const box = (left: number, top: number) => ({ left, top, width: 100, height: 40 });
const row = [box(0, 0), box(110, 0), box(0, 50)]; // the third one is on the next line

test('where a dragged block lands', () => {
  const places = [[10, 20], [90, 20], [170, 20], [300, 20], [10, 70], [300, 70], [10, -50], [10, 400]];
  expect(places.map(([x, y]) => dropIndex(row, x, y))).toEqual([0, 1, 2, 2, 2, 3, 0, 2]);
  expect(dropIndex([], 5, 5)).toBe(0);
});

test('time', () => {
  expect([trackTime(34, 95), trackTime(1, 60), trackTime(0, 95), trackTime(128, 50)]).toEqual(['1:26', '0:04', '0:00', '10:14']);
});
