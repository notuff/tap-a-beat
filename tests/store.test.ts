import { beforeEach, describe, expect, test } from 'bun:test';
import { defaultKeys } from '../src/input/keys.ts';
import { makePass } from '../src/groove/pass.ts';
import { createHistory } from '../src/store/history.ts';
import { addEdit, addPass, clampBpm, newProject, setBars, setFeel } from '../src/store/project.ts';
import {
  defaultSettings, deleteProject, fromFile, listProjects, loadProject, loadSettings, saveProject, saveSettings, toFile,
} from '../src/store/storage.ts';
import { addBlock, changeBlock } from '../src/store/track.ts';
import type { Edit, Project } from '../src/types.ts';
import { MemoryStorage } from './memory-storage.ts';

const failing = (): never => { throw new Error('blocked'); };
const throwingStorage: Storage = { length: 1, key: failing, getItem: failing, setItem: failing, removeItem: failing, clear: failing };

const pass = makePass('p1', [{ drum: 'kick', t: 0.031 }, { drum: 'kick', t: 1.29, vel: 1 }, { drum: 'snare', t: 0.7 }], { bpm: 95, perBeat: 4 });
const fresh = newProject(100);
const withPass = addPass(fresh, 'A', pass);
const edits: Edit[] = [
  { kind: 'add', id: 'x1', drum: 'tom', slot: 5, vel: 0.75 },
  { kind: 'move', hit: 'p1:2', slot: 6 },
  { kind: 'vel', hit: 'p1:0', vel: 0.4 },
  { kind: 'delete', hit: 'p1:1' },
];
const looped = edits.reduce((p, e) => addEdit(p, 'A', e), withPass);
const twoBlocks = addBlock(addBlock(looped, 'A'), 'A');
const edited = changeBlock(twoBlocks, twoBlocks.track[1].id, { variation: 'lift', bars: 3, fill: 4 });

let s: Storage;
beforeEach(() => { s = new MemoryStorage(); });

describe('project', () => {
  test('a new one is ready to tap', () => {
    expect(fresh).toMatchObject({ version: 2, track: [], name: 'Beat 1', bpm: 95, perBeat: 4, tidy: 0.8, naturalVolume: true });
    expect(fresh.loops).toEqual([{ id: 'A', bars: 4, passes: [], edits: [] }]);
    expect(newProject(100).id).not.toBe(fresh.id);
  });

  test.each([['', 95], ['  ', 95], ['abc', 95], [NaN, 95], [null, 95], [Infinity, 95], [9999, 180], [1, 50], [-5, 50], ['120', 120], [94.6, 95]])(
    'tempo %p becomes %p',
    (input, bpm) => expect(clampBpm(input, 95)).toBe(bpm as number),
  );

  test('adding returns a new project and leaves the old one alone', () => {
    expect(withPass.loops[0].passes).toEqual([pass]);
    expect(fresh.loops[0].passes).toEqual([]);
    expect(edited.loops[0].edits).toEqual(edits.map(e => ({ ...e, after: 1 })));
    expect(withPass.loops[0].edits).toEqual([]);
  });

  test('length and feel can be set before the first pass', () => {
    expect(setBars(fresh, 'A', 8).loops[0].bars).toBe(8);
    expect(setFeel(fresh, 3).perBeat).toBe(3);
  });

  test('and are fixed once a hit was added by hand, because it may fall outside a shorter loop', () => {
    const drawn = addEdit(fresh, 'A', { kind: 'add', id: 'x1', drum: 'kick', slot: 60, vel: 0.75 });
    expect(setBars(drawn, 'A', 2)).toBe(drawn);
    expect(setFeel(drawn, 3)).toBe(drawn);
  });

  test('and are fixed after it', () => {
    expect(setBars(withPass, 'A', 8)).toBe(withPass);
    expect(setFeel(withPass, 3)).toBe(withPass);
  });
});

describe('history', () => {
  test('undo and redo', () => {
    const h = createHistory(1);
    h.push(2);
    h.push(3);
    expect([h.undo(), h.undo(), h.undo()]).toEqual([2, 1, 1]);
    expect(h.canUndo()).toBe(false);
    expect([h.redo(), h.redo(), h.redo()]).toEqual([2, 3, 3]);
    expect(h.canRedo()).toBe(false);
  });

  test('a new change clears redo', () => {
    const h = createHistory(1);
    h.push(2);
    h.push(3);
    h.undo();
    h.undo();
    h.push(4);
    expect(h.canRedo()).toBe(false);
    expect(h.undo()).toBe(1);
  });

  test('changes with the same name in a row are one step', () => {
    const h = createHistory(0);
    h.push(1, 'slider');
    h.push(2, 'slider');
    h.push(3);
    h.push(4, 'slider');
    expect([h.undo(), h.undo(), h.undo()]).toEqual([3, 2, 0]);
  });

  test('but not across an undo', () => {
    const h = createHistory(0);
    h.push(1, 'slider');
    h.push(2);
    h.undo();
    h.push(3, 'slider');
    expect(h.undo()).toBe(1);
  });

  test('remembers 200 steps', () => {
    const h = createHistory(0);
    for (let i = 1; i <= 250; i++) h.push(i);
    let last = h.get();
    while (h.canUndo()) last = h.undo();
    expect(last).toBe(50);
  });
});

describe('saving', () => {
  const save = (p: Project, lastSeen: number | null, now: number) => {
    const saved = saveProject(p, lastSeen, now, s);
    if (!saved.ok) throw new Error('not saved');
    return saved;
  };

  test('what was saved comes back the same', () => {
    const saved = save(edited, null, 200);
    expect(saved.copied).toBe(false);
    expect(saved.project).toEqual({ ...edited, savedAt: 200 });
    expect(loadProject(edited.id, s)).toEqual(saved.project);
  });

  test('two tabs: the second save becomes a copy', () => {
    const opened = save(withPass, null, 100).project;
    const first = save({ ...opened, bpm: 100 }, opened.savedAt, 200);
    const second = save({ ...opened, bpm: 120 }, opened.savedAt, 300);
    expect(second.copied).toBe(true);
    expect(second.project.name).toBe('Beat 1 (copy)');
    expect(second.project.id).not.toBe(first.project.id);
    expect(loadProject(first.project.id, s)).toMatchObject({ savedAt: 200, bpm: 100 });
    expect(loadProject(second.project.id, s)).toMatchObject({ savedAt: 300, bpm: 120 });
  });

  test('two saves in the same moment still count as two', () => {
    const one = save(withPass, null, 100).project;
    expect(save(one, one.savedAt, 100).project.savedAt).toBeGreaterThan(one.savedAt);
  });

  test('a beat deleted in another tab is saved again, not lost', () => {
    const one = save(withPass, null, 100).project;
    deleteProject(one.id, s);
    expect(save(one, one.savedAt, 200)).toMatchObject({ copied: false, project: { id: one.id } });
  });

  test('storage full or blocked', () => {
    expect(saveProject(withPass, null, 1, throwingStorage)).toEqual({ ok: false });
    expect(loadProject('x', throwingStorage)).toBeNull();
    expect(listProjects(throwingStorage)).toEqual([]);
    expect(() => deleteProject('x', throwingStorage)).not.toThrow();
  });

  test('the list has the newest first and skips what it cannot read', () => {
    const old = save({ ...withPass, name: 'Old' }, null, 100).project;
    const recent = save({ ...newProject(1), name: 'Recent' }, null, 200).project;
    s.setItem('tap:project:bad', '{oops');
    s.setItem('something else', '{}');
    expect(listProjects(s)).toEqual([
      { id: recent.id, name: 'Recent', savedAt: 200 },
      { id: old.id, name: 'Old', savedAt: 100 },
    ]);
    deleteProject(recent.id, s);
    expect(listProjects(s).map(p => p.name)).toEqual(['Old']);
  });
});

describe('which layer an edit came after', () => {
  const afters = (p: Project) => p.loops[0].edits.map(e => e.after);

  test('is remembered with the edit', () => {
    const later = addEdit(addPass(edited, 'A', { ...pass, id: 'p2' }), 'A', { kind: 'delete', hit: 'p2:0' });
    expect(afters(later)).toEqual([1, 1, 1, 1, 2]);
  });

  test('is all of them for a beat saved before this was remembered', () => {
    const old = JSON.parse(toFile(edited));
    for (const e of old.loops[0].edits) delete e.after;
    const read = fromFile(JSON.stringify(old));
    expect(read.ok && afters(read.project)).toEqual([1, 1, 1, 1]);
  });
});

describe('files', () => {
  test('a round trip is identical', () => {
    expect(fromFile(toFile(edited))).toEqual({ ok: true, project: edited });
  });

  test('a newer version is recognised', () => {
    expect(fromFile('{"version":3}')).toEqual({ ok: false, why: 'newer' });
  });

  test('a beat from before there were tracks opens with an empty one', () => {
    const { track, ...old } = JSON.parse(toFile(edited));
    expect(track).toHaveLength(2);
    expect(fromFile(JSON.stringify({ ...old, version: 1 }))).toEqual({ ok: true, project: { ...edited, track: [] } });
  });

  const change = (path: string, value: unknown) => {
    const copy = JSON.parse(toFile(edited));
    const keys = path.split('.');
    const last = keys.pop()!;
    keys.reduce((o, k) => o[k], copy)[last] = value;
    return JSON.stringify(copy);
  };
  test.each([
    ['not JSON', 'nope'],
    ['empty', ''],
    ['null', 'null'],
    ['a list', '[]'],
    ['only a version', '{"version":2}'],
    ['no track', change('track', undefined)],
    ['a block of a loop that is not there', change('track.0.loop', 'B')],
    ['a block of 5 bars', change('track.0.bars', 5)],
    ['an unknown variation', change('track.0.variation', 'loud')],
    ['a fill below zero', change('track.1.fill', -1)],
    ['two blocks with one id', change('track.1.id', edited.track[0].id)],
    ['a track that is too long', change('track', Array.from({ length: 9 }, (_, i) => ({ ...edited.track[0], id: `b${i}`, bars: 16 })))],
    ['a tempo out of range', change('bpm', 900)],
    ['a tempo that is text', change('bpm', '95')],
    ['an unknown feel', change('perBeat', 5)],
    ['no loops', change('loops', [])],
    ['the same loop twice', change('loops', [edited.loops[0], edited.loops[0]])],
    ['an unknown length', change('loops.0.bars', 3)],
    ['a tap without a time', change('loops.0.passes.0.taps.0.t', null)],
    ['a drum that does not exist', change('loops.0.passes.0.taps.0.drum', 'cowbell')],
    ['a loudness out of range', change('loops.0.passes.0.taps.0.vel', 7)],
    ['a pass without a shift', change('loops.0.passes.0.shift', null)],
    ['an unknown edit', change('loops.0.edits.0.kind', 'explode')],
    ['an edit outside the loop', change('loops.0.edits.0.slot', 64)],
    ['an edit after a layer that is not there', change('loops.0.edits.0.after', 2)],
    ['a place that is not whole', change('loops.0.edits.1.slot', 1.5)],
  ])('%s is a broken file', (_, text) => {
    expect(fromFile(text)).toEqual({ ok: false, why: 'broken' });
  });

  test('extra fields are dropped', () => {
    expect(fromFile(change('extra', '<script>'))).toEqual({ ok: true, project: edited });
  });
});

describe('settings', () => {
  test('start with the defaults', () => {
    expect(loadSettings(s)).toEqual(defaultSettings());
    expect(loadSettings(throwingStorage)).toEqual(defaultSettings());
    expect(defaultSettings()).toMatchObject({ keys: defaultKeys, quietPads: false, lastShift: null, openProject: null });
  });

  test('come back as saved', () => {
    const mine = { ...defaultSettings(), part: 'learn' as const, quietPads: true, lastShift: 0.05, keys: { ...defaultKeys, tom: 'KeyQ' }, keyNames: { KeyQ: 'A' } };
    saveSettings(mine, s);
    expect(loadSettings(s)).toEqual(mine);
  });

  test('a broken part falls back to its default, the rest is kept', () => {
    s.setItem('tap:settings', JSON.stringify({ quietPads: true, keys: { kick: 5 }, lastShift: 'late', part: 'dance' }));
    expect(loadSettings(s)).toEqual({ ...defaultSettings(), quietPads: true });
    s.setItem('tap:settings', 'nope');
    expect(loadSettings(s)).toEqual(defaultSettings());
  });

  test('not being able to save them is not an error', () => {
    expect(() => saveSettings(defaultSettings(), throwingStorage)).not.toThrow();
  });
});
