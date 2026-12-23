import { describe, expect, test } from 'bun:test';
import { addReference, loopNotes, makePass, totalSlots } from '../src/groove/pass.ts';
import type { Bars, DrumId, Edit, Loop, Pass, Tap } from '../src/types.ts';

const stepAt = (bpm: number) => 60 / bpm / 4;
const taps = (drum: DrumId, slots: number[], late = 0, bpm = 95): Tap[] =>
  slots.map(slot => ({ drum, t: slot * stepAt(bpm) + late }));
const loop = (bars: Bars, passes: Pass[], edits: Edit[] = []): Loop => ({ id: 'A', bars, passes, edits });
const at95 = { bpm: 95, perBeat: 4 } as const;
const snares = taps('snare', [4, 12, 20, 28], 0.08);

test('totalSlots counts four beats in every bar', () => {
  expect(totalSlots(2, 4)).toBe(32);
  expect(totalSlots(4, 3)).toBe(48);
});

describe('makePass', () => {
  test('uses the kick as the reference', () => {
    const pass = makePass('p1', [...taps('kick', [0, 8, 16, 24], 0.06), ...snares], at95);
    expect(pass.shiftFrom).toBe('kick');
    expect(pass.shift).toBeCloseTo(0.06, 2);
    const snare = loopNotes(loop(2, [pass]), 4).find(n => n.drum === 'snare')!;
    expect(snare.dev).toBeCloseTo(0.02, 3);
  });

  test('a snare layer keeps its lateness through the remembered shift', () => {
    const pass = makePass('p2', snares, { ...at95, remembered: 0.06 });
    expect(pass.shiftFrom).toBe('remembered');
    expect(loopNotes(loop(2, [pass]), 4)[0].dev).toBeCloseTo(0.02, 3);
  });

  test('without a kick or a remembered shift it is centred on itself', () => {
    const pass = makePass('p2', snares, at95);
    expect(pass.shiftFrom).toBe('self');
    expect(loopNotes(loop(2, [pass]), 4)[0].dev).toBeCloseTo(0, 3);
  });

  test('one kick is not enough to be the reference', () => {
    const pass = makePass('p2', [...taps('kick', [0], 0.06), ...snares], { ...at95, remembered: 0.05 });
    expect(pass.shiftFrom).toBe('remembered');
  });

  test('a remembered shift that cannot be right is not used', () => {
    // Remembered with Bluetooth headphones, now on speakers: it would put every hit one place too early.
    const pass = makePass('p2', snares, { ...at95, remembered: 0.25 });
    expect(pass.shiftFrom).toBe('self');
    expect(loopNotes(loop(2, [pass]), 4).map(n => n.slot)).toEqual([4, 12, 20, 28]);
  });

  test('but one very late tap does not discard it', () => {
    const pass = makePass('p2', taps('snare', [4], 0.13), { ...at95, remembered: 0.06 });
    expect(pass.shiftFrom).toBe('remembered');
  });

  test('keeps the taps exactly as tapped', () => {
    const before = structuredClone(snares);
    expect(makePass('p1', snares, at95).taps).toEqual(before);
  });
});

describe('addReference', () => {
  test('a layer that was centred on itself gets the shift once a kick shows it', () => {
    const [snare] = addReference([makePass('p1', snares, at95)], 0.06, 4);
    expect(snare.shiftFrom).toBe('remembered');
    expect(loopNotes(loop(2, [snare]), 4)[0].dev).toBeCloseTo(0.02, 3);
  });

  test('passes that already have a reference stay as they are', () => {
    const pass = makePass('p1', taps('kick', [0, 8, 16, 24], 0.03), at95);
    expect(addReference([pass], 0.06, 4)[0]).toBe(pass);
  });

  test('and so does one that the shift does not fit', () => {
    const pass = makePass('p1', snares, at95);
    expect(addReference([pass], 0.25, 4)[0]).toBe(pass);
  });
});

describe('loopNotes', () => {
  test('an early tap on beat one stays on slot 0', () => {
    const kicks = taps('kick', [0, 8, 16, 24]);
    kicks[0].t = -0.03;
    const first = loopNotes(loop(2, [makePass('p1', kicks, at95)]), 4).find(n => n.id === 'p1:0')!;
    expect(first.slot).toBe(0);
    expect(first.dev).toBeCloseTo(-0.03, 2);
  });

  test('also at a fast tempo, where early is closer to the place before it', () => {
    const kicks = taps('kick', [0, 8, 16, 24], 0, 175);
    kicks[0].t = -0.061; // a place takes 86 ms here
    const pass = makePass('p1', kicks, { bpm: 175, perBeat: 4 });
    const first = loopNotes(loop(2, [pass]), 4).find(n => n.id === 'p1:0')!;
    expect(first.slot).toBe(0);
    expect(first.dev).toBeCloseTo(-0.061, 2);
  });

  test('but not when that drum has its own tap on beat one', () => {
    const pass = makePass('p1', taps('kick', [-1, 0, 8, 16, 24]), at95);
    expect(loopNotes(loop(2, [pass]), 4).map(n => n.id)).toEqual(['p1:1', 'p1:2', 'p1:3', 'p1:4']);
  });

  test('a tap on the last line becomes beat one', () => {
    const pass = makePass('p1', [...taps('kick', [8, 16, 24]), ...taps('hat', [32])], at95);
    expect(loopNotes(loop(2, [pass]), 4).find(n => n.drum === 'hat')!.slot).toBe(0);
  });

  test('unless that drum already has a tap there', () => {
    const pass = makePass('p1', taps('kick', [0, 8, 16, 24, 32]), at95);
    const onOne = loopNotes(loop(2, [pass]), 4).filter(n => n.slot === 0);
    expect(onOne.map(n => n.id)).toEqual(['p1:0']);
  });

  test('taps far outside the loop are left out', () => {
    const pass = makePass('p1', [...taps('kick', [0, 8, 16, 24]), ...taps('hat', [-2, 34])], at95);
    expect(loopNotes(loop(2, [pass]), 4).some(n => n.drum === 'hat')).toBe(false);
  });

  test('same drum on the same spot in two passes: the later pass wins', () => {
    const first = makePass('p1', [...taps('kick', [0, 8]), ...taps('hat', [4], 0.01)], at95);
    const second = makePass('p2', taps('hat', [4], 0.02), { ...at95, remembered: 0 });
    const hats = loopNotes(loop(2, [first, second]), 4).filter(n => n.drum === 'hat' && n.slot === 4);
    expect(hats.map(n => n.id)).toEqual(['p2:0']);
  });

  test('two taps of one drum on one spot are one hit, the one closest to the beat', () => {
    const pass = makePass('p1', [...taps('kick', [0, 8]), ...taps('snare', [4], -0.04), ...taps('snare', [4], 0.01)], at95);
    expect(loopNotes(loop(2, [pass]), 4).filter(n => n.drum === 'snare').map(n => n.id)).toEqual(['p1:3']);
    expect(pass.taps).toHaveLength(4);
  });

  test('an early first tap and a tap on the last line are one hit together', () => {
    const kicks = taps('kick', [0, 8, 16, 24, 32], 0, 175);
    kicks[0].t = -0.061;
    const pass = makePass('p1', kicks, { bpm: 175, perBeat: 4 });
    expect(loopNotes(loop(2, [pass]), 4).filter(n => n.slot === 0).map(n => n.id)).toEqual(['p1:4']);
  });

  test('passes at different tempos land on the same spots', () => {
    const slow = makePass('p1', taps('kick', [0, 8, 16, 24], 0, 80), { bpm: 80, perBeat: 4 });
    const fast = makePass('p2', taps('snare', [4, 12, 20, 28], 0, 120), { bpm: 120, perBeat: 4, remembered: 0 });
    const notes = loopNotes(loop(2, [slow, fast]), 4);
    expect(notes.filter(n => n.drum === 'kick').map(n => n.slot)).toEqual([0, 8, 16, 24]);
    expect(notes.filter(n => n.drum === 'snare').map(n => n.slot)).toEqual([4, 12, 20, 28]);
  });

  describe('edits', () => {
    const pass = makePass('p1', [...taps('kick', [0, 8, 16, 24]), ...taps('snare', [4, 12], 0.02)], at95);

    test('delete removes a hit', () => {
      const notes = loopNotes(loop(2, [pass], [{ kind: 'delete', hit: 'p1:4' }]), 4);
      expect(notes.some(n => n.id === 'p1:4')).toBe(false);
      expect(notes).toHaveLength(5);
    });

    test('move changes the spot and keeps early or late', () => {
      const note = loopNotes(loop(2, [pass], [{ kind: 'move', hit: 'p1:4', slot: 6 }]), 4).find(n => n.id === 'p1:4')!;
      expect(note.slot).toBe(6);
      expect(note.dev).toBeCloseTo(0.02, 2);
    });

    test('vel changes the loudness', () => {
      const note = loopNotes(loop(2, [pass], [{ kind: 'vel', hit: 'p1:4', vel: 0.4 }]), 4).find(n => n.id === 'p1:4')!;
      expect(note.vel).toBe(0.4);
    });

    test('a hit moved onto an occupied spot replaces what was there', () => {
      const notes = loopNotes(loop(2, [pass], [{ kind: 'move', hit: 'p1:4', slot: 12 }]), 4);
      expect(notes.filter(n => n.drum === 'snare').map(n => n.id)).toEqual(['p1:4']);
    });

    test('a hit that moves step by step leaves the hits it passes alone', () => {
      const hats = makePass('h', taps('hat', [0, 2, 4, 6]), at95);
      const moves: Edit[] = [1, 2, 3].map(slot => ({ kind: 'move', hit: 'h:0', slot }));
      const slots = (edits: Edit[]) => loopNotes(loop(2, [hats], edits), 4).map(n => n.slot).sort((a, b) => a - b);
      expect(slots(moves)).toEqual([2, 3, 4, 6]);
      expect(slots(moves.slice(0, 2))).toEqual([2, 4, 6]);
      const louder: Edit = { kind: 'vel', hit: 'h:0', vel: 1 };
      expect(slots([...moves.slice(0, 2), louder, moves[2]])).toEqual([2, 3, 4, 6]);
    });

    describe('and a layer recorded after them', () => {
      const layer = (drum: DrumId, slots: number[]) => makePass('p2', taps(drum, slots), { ...at95, remembered: 0 });
      const on = (l: Loop, drum: DrumId, slot: number) =>
        loopNotes(l, 4).filter(n => n.drum === drum && n.slot === slot).map(n => n.id);

      test('a moved hit stays when the layer fills the place it came from', () => {
        const l = loop(2, [pass, layer('kick', [0, 2])], [{ kind: 'move', hit: 'p1:0', slot: 4, after: 1 }]);
        expect(on(l, 'kick', 4)).toEqual(['p1:0']);
        expect(on(l, 'kick', 0)).toEqual(['p2:0']);
      });

      test('a new tap replaces a hit that was put there by hand', () => {
        const added: Edit = { kind: 'add', id: 'x', drum: 'snare', slot: 6, vel: 0.7, after: 1 };
        expect(on(loop(2, [pass, layer('snare', [6])], [added]), 'snare', 6)).toEqual(['p2:0']);
        const moved: Edit = { kind: 'move', hit: 'p1:0', slot: 4, after: 1 };
        expect(on(loop(2, [pass, layer('kick', [4])], [moved]), 'kick', 4)).toEqual(['p2:0']);
      });

      test('and edits made after the layer change its hits', () => {
        const l = loop(2, [pass, layer('snare', [6])], [{ kind: 'delete', hit: 'p2:0', after: 2 }]);
        expect(on(l, 'snare', 6)).toEqual([]);
      });
    });
  });
});
