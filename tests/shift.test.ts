import { describe, expect, test } from 'bun:test';
import { findShift, median } from '../src/groove/shift.ts';

const beat = 60 / 95;
const step = beat / 4;
const backbeat = [0, 2, 4, 6, 8, 10, 12, 14].map(slot => slot * step);

describe('findShift', () => {
  for (const late of [-0.1, -0.04, 0, 0.07, 0.12]) {
    test(`finds a shift of ${late}`, () => {
      expect(findShift(backbeat.map(t => t + late), beat, 4)).toBeCloseTo(late, 2);
    });
  }

  test('works for triplets', () => {
    const taps = [0, 2, 3, 5, 6, 8].map(slot => (slot * beat) / 3 + 0.05);
    expect(findShift(taps, beat, 3)).toBeCloseTo(0.05, 2);
  });

  test('is zero when nothing was tapped', () => {
    expect(findShift([], beat, 4)).toBe(0);
  });
});

describe('median', () => {
  test('odd, even and empty lists', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(median([])).toBe(0);
  });
});
