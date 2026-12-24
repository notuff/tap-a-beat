import { beforeEach, describe, expect, test } from 'bun:test';
import type { LoopState } from '../src/audio/player.ts';
import { buildBlocks } from '../src/arrange/build.ts';
import { addEdit, newId } from '../src/store/project.ts';
import { listProjects, loadProject, loadSettings, toFile } from '../src/store/storage.ts';
import { addBlock, removeBlock } from '../src/store/track.ts';
import { createSession, type Session } from '../src/ui/session.ts';
import type { DrumId } from '../src/types.ts';
import { MemoryStorage } from './memory-storage.ts';

const BEAT = 60 / 95;
const STEP = BEAT / 4;

/** Keeps what the session asks for, and plays nothing. */
class FakePlayer {
  hits: [DrumId, number][] = [];
  clicks: number[] = [];
  playing: { get: () => LoopState; start: number; onEnd?: () => void } | null = null;
  hit(drum: DrumId, vel: number) { this.hits.push([drum, vel]); }
  click(at: number) { this.clicks.push(at); }
  loop(get: () => LoopState, start: number, onEnd?: () => void) { this.playing = { get, start, onEnd }; }
  stop() { this.playing = null; this.clicks = []; }
  placeAt() { return null; }
}

let ctx: { currentTime: number; state: AudioContextState; resume(): Promise<void> };
let player: FakePlayer;
let storage: MemoryStorage;
let wallClock: number;
let session: Session;

const open = () => createSession({ ctx, player, storage, now: () => ++wallClock });
beforeEach(() => {
  ctx = { currentTime: 1, state: 'running', resume: async () => { ctx.state = 'running'; } };
  player = new FakePlayer();
  storage = new MemoryStorage();
  wallClock = 1000;
  session = open();
});

const loopA = () => session.state().project.loops[0];
const FIRST_BEAT = 0.2 + 4 * BEAT;

/** Records one pass of the four-bar loop. `late` is the sound and reaction delay of the whole pass. */
async function record(beats: [DrumId, number[], late?: number][], late = 0.05) {
  await session.record();
  const t0 = ctx.currentTime + FIRST_BEAT;
  const taps = beats.flatMap(([drum, slots, own = 0]) => slots.map(slot => ({ drum, at: t0 + slot * STEP + late + own })));
  for (const tap of taps.sort((a, b) => a.at - b.at)) {
    ctx.currentTime = tap.at;
    session.tick();
    session.tap(tap.drum, undefined, performance.now());
  }
  ctx.currentTime = t0 + 64 * STEP + 0.3;
  session.tick();
}
const KICKS: [DrumId, number[]] = ['kick', [0, 8, 16, 24, 32, 40, 48, 56]];
const SNARES: [DrumId, number[], number] = ['snare', [4, 12, 20, 28, 36, 44, 52, 60], 0.02];

describe('recording', () => {
  test('counts in with clicks and keeps clicking', async () => {
    await session.record();
    expect(session.state().mode).toBe('recording');
    expect(player.clicks).toHaveLength(4 + 16);
    expect(player.clicks[0]).toBeCloseTo(1.2, 6);
    expect(player.playing).toBeNull();
    session.tick();
    expect(session.state().status).toBe('Get ready: 4');
    ctx.currentTime += FIRST_BEAT + 5.5 * BEAT;
    session.tick();
    expect(session.state().status).toBe('Recording: bar 2 of 4, beat 2');
  });

  test('a finished pass is added, saved and starts playing', async () => {
    await record([KICKS, SNARES]);
    expect(loopA().passes).toHaveLength(1);
    expect(loopA().passes[0].taps).toHaveLength(16);
    expect(session.state().mode).toBe('playing');
    expect(player.playing!.get().hits).toHaveLength(16);
    expect(loadProject(session.state().project.id, storage)!.loops[0].passes).toHaveLength(1);
  });

  test('a second pass plays the loop meanwhile and adds a layer', async () => {
    await record([KICKS]);
    await session.record();
    expect(player.playing!.start).toBeCloseTo(ctx.currentTime + FIRST_BEAT, 6);
    expect(player.playing!.get().hits).toHaveLength(8);
    session.stop();
    await record([SNARES]);
    expect(loopA().passes).toHaveLength(2);
    expect(player.playing!.get().hits).toHaveLength(16);
  });

  test('hits put in by hand play along too, and one tap on top is enough', async () => {
    session.change(p => addEdit(p, 'A', { kind: 'add', id: 'x1', drum: 'kick', slot: 0, vel: 0.75 }));
    await session.record();
    expect(player.playing!.get().hits).toHaveLength(1);
    session.stop();
    expect(session.state().status).toBe('Recording cancelled.');
    await record([['snare', [4]]]);
    expect(player.playing!.get().hits).toHaveLength(2);
  });

  test('the loop does not start over when a layer is done', async () => {
    await record([KICKS]);
    await session.record();
    const { start } = player.playing!;
    session.tap('hat', undefined, performance.now());
    ctx.currentTime = start + 0.5;
    session.tap('hat', undefined, performance.now());
    ctx.currentTime = start + 64 * STEP + 0.3;
    session.tick();
    expect(loopA().passes).toHaveLength(2);
    expect(player.playing!.start).toBe(start);
  });

  test('two hits are too few: nothing is kept', async () => {
    await record([['kick', [0, 8]]]);
    expect(loopA().passes).toHaveLength(0);
    expect(session.state()).toMatchObject({ mode: 'idle', status: 'I heard fewer than three hits, so nothing was kept. Try again?' });
    expect(session.state().canUndo).toBe(false);
  });

  test('an empty layer leaves the loop as it was, and playing', async () => {
    await record([KICKS]);
    await record([]);
    expect(loopA().passes).toHaveLength(1);
    expect(session.state()).toMatchObject({ mode: 'playing', status: 'I heard no hits, so no layer was added.' });
  });

  test('pressing Record again cancels', async () => {
    await record([KICKS]);
    await session.record();
    await session.record();
    expect(session.state()).toMatchObject({ mode: 'idle', status: 'Recording cancelled. Your earlier passes are safe.' });
    expect(loopA().passes).toHaveLength(1);
    expect(player.playing).toBeNull();
  });

  test('leaving the page stops it and says so', async () => {
    await record([KICKS]);
    await session.record();
    session.pageHidden();
    expect(session.state()).toMatchObject({
      mode: 'idle',
      status: 'Recording stopped because you left the page. Your earlier passes are safe.',
    });
  });

  test('wakes the sound up first', async () => {
    ctx.state = 'suspended';
    await session.record();
    expect<string>(ctx.state).toBe('running');
  });

  test('says so when the sound will not start', async () => {
    ctx.state = 'suspended';
    ctx.resume = async () => { throw new Error('no sound device'); };
    await session.record();
    expect(session.state()).toMatchObject({ mode: 'idle', status: 'The sound could not start. Check your speakers and try again.' });
  });

  test('stopping while the sound wakes up means no recording', async () => {
    let wake = () => {};
    ctx.state = 'suspended';
    ctx.resume = () => new Promise(resolve => { wake = resolve; });
    const recording = session.record();
    session.stop();
    wake();
    await recording;
    expect(session.state().mode).toBe('idle');
    expect(player.clicks).toEqual([]);
  });
});

describe('the reference for layers', () => {
  test('a pass with kicks is remembered on this device for the next one without', async () => {
    await record([KICKS], 0.06);
    expect(loadSettings(storage).lastShift).toBeCloseTo(0.06, 2);
    await record([SNARES], 0.06);
    expect(loopA().passes[1]).toMatchObject({ shiftFrom: 'remembered', shift: loadSettings(storage).lastShift! });
  });

  test('a layer from before the first kick gets it afterwards', async () => {
    await record([SNARES], 0.06);
    expect(loopA().passes[0].shiftFrom).toBe('self');
    await record([KICKS], 0.06);
    expect(loopA().passes[0].shiftFrom).toBe('remembered');
    session.undo();
    expect(loopA().passes).toMatchObject([{ shiftFrom: 'self' }]);
  });
});

describe('tapping', () => {
  test('sounds, with an accent louder', () => {
    session.tap('kick', undefined, 0);
    session.tap('snare', 1, 0);
    expect(player.hits).toEqual([['kick', 0.75], ['snare', 1]]);
  });

  test('with quiet pads makes no sound but is recorded', async () => {
    session.setSettings({ quietPads: true });
    await record([KICKS]);
    expect(player.hits).toEqual([]);
    expect(loopA().passes[0].taps).toHaveLength(8);
  });
});

describe('playing', () => {
  test('needs something to play', async () => {
    await session.play();
    expect(session.state()).toMatchObject({ mode: 'idle', status: 'Nothing to play yet. Press Record first.' });
  });

  test('follows the project: slider, exact beat, tempo and click', async () => {
    await record([KICKS, SNARES]);
    const snare = () => player.playing!.get().hits.find(h => h.drum === 'snare')!;
    expect(snare().offset).toBeGreaterThan(0.015);
    session.setExact(true);
    expect(snare().offset).toBe(0);
    session.setExact(false);
    session.change(p => ({ ...p, bpm: 120 }));
    expect(player.playing!.get()).toMatchObject({ step: 0.125, length: 8 });
    expect(player.playing!.get().clickBeats).toBeUndefined();
    session.setSettings({ clickInPlayback: true });
    expect(player.playing!.get().clickBeats).toBe(16);
  });

  test('stop and play again', async () => {
    await record([KICKS]);
    session.stop();
    expect(session.state().mode).toBe('idle');
    expect(player.playing).toBeNull();
    await session.play();
    expect(session.state().mode).toBe('playing');
  });
});

describe('undo', () => {
  test('after two passes leaves the first', async () => {
    await record([KICKS]);
    await record([SNARES]);
    session.undo();
    expect(loopA().passes).toHaveLength(1);
    expect(loadProject(session.state().project.id, storage)!.loops[0].passes).toHaveLength(1);
    session.redo();
    expect(loopA().passes).toHaveLength(2);
  });

  test('of the only pass stops playing', async () => {
    await record([KICKS]);
    session.undo();
    expect(session.state()).toMatchObject({ mode: 'idle', canUndo: false, canRedo: true });
    expect(player.playing).toBeNull();
  });

  test('a drag of the slider is one step', async () => {
    await record([KICKS]);
    for (const tidy of [0.7, 0.6, 0.5]) session.change(p => ({ ...p, tidy }), 'tidy');
    session.undo();
    expect(session.state().project.tidy).toBe(0.8);
    expect(loopA().passes).toHaveLength(1);
  });

  test('a change that changes nothing is not a step', () => {
    session.change(p => p);
    expect(session.state().canUndo).toBe(false);
  });

  test('waits while recording, and so does the tempo', async () => {
    await record([KICKS]);
    await session.record();
    session.undo();
    session.change(p => ({ ...p, bpm: 150 }));
    expect(loopA().passes).toHaveLength(1);
    expect(session.state().project.bpm).toBe(95);
  });
});

describe('saving', () => {
  test('opens the last project again', async () => {
    await record([KICKS]);
    const before = session.state().project;
    session = open();
    expect(session.state().project).toEqual(before);
    expect(session.state().mode).toBe('idle');
  });

  test('looking around saves nothing', () => {
    expect(storage.length).toBe(0);
  });

  test('when it fails, says so and keeps the project', async () => {
    storage.full = true;
    await record([KICKS]);
    expect(session.state().saveFailed).toBe(true);
    expect(loopA().passes).toHaveLength(1);
    storage.full = false;
    session.change(p => ({ ...p, bpm: 100 }));
    expect(session.state().saveFailed).toBe(false);
  });
});

describe('projects', () => {
  const names = () => listProjects(storage).map(p => p.name);

  test('a new one gets the next free name and leaves the old one saved', async () => {
    await record([KICKS]);
    session.newProject();
    expect(session.state()).toMatchObject({ mode: 'idle', canUndo: false, project: { name: 'Beat 2', loops: [{ passes: [] }] } });
    expect(player.playing).toBeNull();
    expect(names()).toEqual(['Beat 1']);
  });

  test('opening one brings its beat back, also after a reload', async () => {
    await record([KICKS]);
    const { id } = session.state().project;
    session.newProject();
    await record([SNARES]);
    session.openProject(id);
    expect(session.state().project).toMatchObject({ id, name: 'Beat 1' });
    expect(session.state().canUndo).toBe(false);
    session = open();
    expect(session.state().project.id).toBe(id);
  });

  test('opening one during a recording cancels that first', async () => {
    await record([KICKS]);
    const { id } = session.state().project;
    session.newProject();
    await session.record();
    session.openProject(id);
    expect(session.state().mode).toBe('idle');
    ctx.currentTime += 60;
    session.tick();
    expect(loopA().passes).toHaveLength(1);
  });

  test('one that is gone changes nothing', async () => {
    await record([KICKS]);
    const before = session.state().project;
    session.openProject('nope');
    expect(session.state().project).toEqual(before);
    expect(session.state().status).toBe('That beat is not in this browser any more.');
  });

  test('renaming', async () => {
    await record([KICKS]);
    session.renameProject('  My groove ');
    expect(session.state().project.name).toBe('My groove');
    expect(names()).toEqual(['My groove']);
    session.renameProject('   ');
    expect(session.state().project.name).toBe('My groove');
    session.undo();
    expect(session.state().project.name).toBe('My groove');
  });

  test('copying continues in the copy', async () => {
    await record([KICKS]);
    const { id } = session.state().project;
    session.copyProject();
    expect(session.state().project.name).toBe('Beat 1 (copy)');
    expect(session.state().project.id).not.toBe(id);
    expect(names().sort()).toEqual(['Beat 1', 'Beat 1 (copy)']);
  });

  test('deleting the open one opens the newest other one, or a new one', async () => {
    await record([KICKS]);
    session.newProject();
    await record([SNARES]);
    session.deleteProject(session.state().project.id);
    expect(session.state()).toMatchObject({ mode: 'idle', project: { name: 'Beat 1' } });
    session.deleteProject(session.state().project.id);
    expect(names()).toEqual([]);
    expect(loopA().passes).toEqual([]);
  });

  test('deleting another one leaves the open one alone', async () => {
    await record([KICKS]);
    const { id } = session.state().project;
    session.newProject();
    await record([SNARES]);
    const before = session.state().project;
    session.deleteProject(id);
    expect(session.state().project).toEqual(before);
    expect(names()).toEqual(['Beat 2']);
  });

  test('making room by deleting another one saves the open one right away', async () => {
    await record([KICKS]);
    const { id } = session.state().project;
    session.newProject();
    storage.full = true;
    await record([SNARES]);
    expect(session.state().saveFailed).toBe(true);
    storage.full = false;
    session.deleteProject(id);
    expect(session.state().saveFailed).toBe(false);
    expect(names()).toEqual(['Beat 2']);
  });

  test('changed in another tab: this version becomes a copy and says so', async () => {
    await record([KICKS]);
    const other = open();
    other.change(p => ({ ...p, bpm: 140 }));
    session.change(p => ({ ...p, bpm: 70 }));
    expect(session.state().status).toBe('This beat was also changed in another tab, so your version is saved as a copy.');
    expect(session.state().project).toMatchObject({ name: 'Beat 1 (copy)', bpm: 70 });
    session.change(p => ({ ...p, bpm: 71 }));
    expect(listProjects(storage)).toHaveLength(2);
  });
});

describe('files', () => {
  test('a saved file opens again on another device', async () => {
    await record([KICKS, SNARES]);
    const { project } = session.state();
    storage = new MemoryStorage();
    session = open();
    expect(session.openFile(toFile(project))).toEqual({ ok: true });
    expect(session.state().project.loops).toEqual(project.loops);
    expect(listProjects(storage).map(p => p.name)).toEqual(['Beat 1']);
  });

  test('a file of a beat that has changed here opens as a copy', async () => {
    await record([KICKS]);
    const file = toFile(session.state().project);
    session.change(p => ({ ...p, bpm: 120 }));
    expect(session.openFile(file)).toEqual({ ok: true });
    expect(session.state()).toMatchObject({
      project: { name: 'Beat 1 (copy)', bpm: 95 },
      status: 'You already have another version of this beat here, so the file is opened as a copy.',
    });
    expect(listProjects(storage)).toHaveLength(2);
  });

  test.each([
    ['{"version":3}', 'This file was made with a newer version of Tap a beat.'],
    ['nope', "This file can't be read. Nothing was changed."],
  ])('%s is refused and the open project stays', async (text, message) => {
    await record([KICKS]);
    const before = session.state().project;
    expect(session.openFile(text)).toEqual({ ok: false, message });
    expect(session.state().project).toEqual(before);
    expect(session.state().mode).toBe('playing');
  });
});

test('a layer wins from the edits that were there before it', async () => {
  await record([KICKS]);
  session.change(p => addEdit(p, 'A', { kind: 'add', id: 'x', drum: 'snare', slot: 4, vel: 0.7 }));
  await record([['snare', [4]]]);
  const { id } = loopA().passes[1];
  expect(session.state().hits.filter(h => h.drum === 'snare').map(h => h.id)).toEqual([`${id}:0`]);
});

test('lifting a finger wakes the sound up, because touching a pad is not enough for every browser', async () => {
  ctx.state = 'suspended';
  session.wake();
  await Promise.resolve();
  expect(session.soundDelay()).not.toBeNull();
});

test('tells the sound delay only once sound is on', () => {
  expect(session.soundDelay()).toBe(0);
  ctx.state = 'suspended';
  expect(session.soundDelay()).toBeNull();
});

test('tells the screen about every change, until it stops listening', async () => {
  let calls = 0;
  const stop = session.subscribe(() => calls++);
  session.change(p => ({ ...p, bpm: 100 }));
  expect(calls).toBeGreaterThan(0);
  const before = session.state();
  expect(session.state()).toBe(before);
  stop();
  calls = 0;
  session.change(p => ({ ...p, bpm: 110 }));
  expect(calls).toBe(0);
  expect(session.state()).not.toBe(before);
});

describe('several loops', () => {
  const shown = () => session.state().loop.id;

  test('recording goes into the loop on screen', async () => {
    session.addLoop();
    expect(shown()).toBe('B');
    expect(session.state().loop.bars).toBe(4);
    await record([KICKS, SNARES]);
    expect(session.state().project.loops.map(l => l.passes.length)).toEqual([0, 1]);
  });

  test('undoing a new loop shows the first one again, and redo brings it back', () => {
    session.addLoop();
    session.undo();
    expect(shown()).toBe('A');
    session.redo();
    expect(shown()).toBe('B');
  });

  test('which loop is on screen is not something to undo', async () => {
    session.addLoop();
    session.showLoop('A');
    expect(shown()).toBe('A');
    session.undo();
    expect(session.state().project.loops).toHaveLength(1);
  });

  test('undo and redo in a loop you are not looking at show that loop', async () => {
    await record([KICKS, SNARES]);
    session.addLoop();
    await record([KICKS, SNARES]);
    await record([['hat', [0, 4, 8, 12]]]);
    const passes = () => session.state().project.loops.map(l => l.passes.length);
    session.showLoop('A');
    session.undo();
    expect(passes()).toEqual([1, 1]);
    expect(shown()).toBe('B');
    expect(session.state().status).toBe('Undone in loop B.');
    session.showLoop('A');
    session.redo();
    expect(passes()).toEqual([1, 2]);
    expect(shown()).toBe('B');
    expect(session.state().status).toBe('Done again in loop B.');
    session.undo();
    expect(session.state().status).toBe(''); // you see it happen
  });

  test('undo brings a removed loop back on screen', async () => {
    session.addLoop();
    await record([KICKS, SNARES]);
    session.removeLoop('B');
    expect(shown()).toBe('A');
    session.undo();
    expect(shown()).toBe('B');
    expect(session.state().loop.passes).toHaveLength(1);
  });

  test('showing another loop while one plays starts that one, or stops when it is empty', async () => {
    await record([KICKS, SNARES]);
    session.addLoop();
    expect(session.state().mode).toBe('idle');
    await record([KICKS]);
    ctx.currentTime += 1;
    session.showLoop('A');
    expect(session.state().mode).toBe('playing');
    expect(player.playing!.start).toBeCloseTo(ctx.currentTime + 0.15, 6);
    expect(player.playing!.get().hits).toHaveLength(16);
    session.addLoop();
    session.showLoop('C');
    expect(session.state().mode).toBe('idle');
    expect(player.playing).toBeNull();
  });

  test('when the loop that plays disappears, the first one takes over from its beginning', async () => {
    await record([KICKS, SNARES]);
    session.addLoop();
    await record([KICKS]);
    ctx.currentTime += 3;
    session.removeLoop('B');
    expect([shown(), session.state().mode]).toEqual(['A', 'playing']);
    expect(player.playing!.start).toBeCloseTo(ctx.currentTime + 0.15, 6);
  });

  test('nothing about the loops changes while recording', async () => {
    session.addLoop();
    await session.record();
    session.showLoop('A');
    session.addLoop();
    session.removeLoop('A');
    expect(shown()).toBe('B');
    expect(session.state().project.loops).toHaveLength(2);
    expect(session.state().mode).toBe('recording');
  });

  test('another project starts with its first loop', () => {
    session.addLoop();
    session.newProject();
    expect(shown()).toBe('A');
  });
});

describe('the track', () => {
  const build = () => session.change(p => ({ ...p, track: buildBlocks(p, newId) }));

  test('plays from the start and is over at the end', async () => {
    await record([KICKS, SNARES]);
    build();
    await session.playTrack();
    expect(session.state().mode).toBe('track');
    expect(player.playing!.start).toBeCloseTo(ctx.currentTime + 0.15, 6);
    expect(player.playing!.get().hits).toEqual(session.track().hits);
    player.playing!.onEnd!();
    expect(session.state().mode).toBe('idle');
  });

  test('plays from a block, without what comes before and without clicks', async () => {
    session.setSettings({ clickInPlayback: true });
    await record([KICKS, SNARES]);
    build();
    await session.playTrack(session.state().project.track[1].id); // starts at bar 4 of 34
    const { get, start } = player.playing!;
    expect(start + 4 * 4 * BEAT).toBeCloseTo(ctx.currentTime + 0.15, 6);
    expect(get().length).toBeCloseTo(34 * 4 * BEAT, 6);
    expect(Math.min(...get().hits.map(h => h.slot))).toBe(64);
    expect(get().clickBeats).toBeUndefined();
  });

  test('without a track it says what to do, also when the blocks are empty', async () => {
    await session.playTrack();
    expect(session.state()).toMatchObject({ mode: 'idle', status: 'Nothing in the track yet. Press Build it for me, or add a block.' });
    session.change(p => addBlock(p, 'A'));
    await session.playTrack();
    expect(session.state()).toMatchObject({ mode: 'idle', status: 'The blocks in your track are still empty. Record a loop first.' });
  });

  test('changes are heard at once, and an empty track stops', async () => {
    await record([KICKS]);
    session.change(p => addBlock(p, 'A'));
    await session.playTrack();
    session.change(p => addBlock(p, 'A'));
    expect(player.playing!.get().length).toBeCloseTo(8 * 4 * BEAT, 6);
    for (const { id } of session.state().project.track) session.change(p => removeBlock(p, id));
    expect(session.state().mode).toBe('idle');
    expect(player.playing).toBeNull();
  });

  test('plays on when another loop is shown', async () => {
    await record([KICKS]);
    build();
    await session.playTrack();
    const { playing } = player;
    session.addLoop();
    session.showLoop('A');
    expect(session.state().mode).toBe('track');
    expect(player.playing).toBe(playing);
  });

  test('is worked out once, until the beat or the comparing changes', async () => {
    await record([KICKS, SNARES]);
    build();
    const track = session.track();
    session.setSettings({ quietPads: true });
    expect(session.track()).toBe(track);
    session.setExact(true);
    expect(session.track()).not.toBe(track);
    expect(session.track().hits.every(h => h.offset === 0)).toBe(true);
  });

  test('does not start while recording', async () => {
    await record([KICKS]);
    build();
    await session.record();
    await session.playTrack();
    expect(session.state().mode).toBe('recording');
  });
});
