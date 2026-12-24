import { beforeEach, describe, expect, test } from 'bun:test';
import type { LoopState } from '../src/audio/player.ts';
import type { RoundResult, Target } from '../src/groove/judge.ts';
import { barsIn, type Beat, BEATS, hitsOf, placesInRound, type Speed, speedBpm, speedsOf } from '../src/practice/beats.ts';
import { ownLoops } from '../src/practice/own.ts';
import { createPractice, type Practice } from '../src/practice/practice.ts';
import { describeBeat, laneNote, laneText, nameList, placesText, progressText, tip } from '../src/practice/words.ts';
import { loadProgress, saveProgress } from '../src/store/progress.ts';
import type { DrumId, Project } from '../src/types.ts';
import { loopWith, projectWith } from './loops.ts';
import { MemoryStorage } from './memory-storage.ts';

const beatNamed = (id: string) => BEATS.find(b => b.id === id)!;

describe('the beats', () => {
  test('are sixteen, from easy to hard, each with its own id, name and pattern', () => {
    expect(BEATS).toHaveLength(16);
    expect(new Set(BEATS.map(b => b.id)).size).toBe(16);
    expect(new Set(BEATS.map(b => b.name)).size).toBe(16);
    expect(new Set(BEATS.map(b => JSON.stringify(b.lanes))).size).toBe(16);
    const levels = BEATS.map(b => ['Very easy', 'Easy', 'Medium', 'Hard'].indexOf(b.level));
    expect(levels).toEqual([...levels].sort());
    expect(levels).not.toContain(-1);
  });

  test('the first eight keep their ids, because progress is stored under them', () => {
    expect(BEATS.map(b => b.id)).toEqual(expect.arrayContaining(['first', 'steady', 'dance', 'rocking', 'sway', 'nod', 'island', 'busy']));
  });

  for (const beat of BEATS) {
    test(`${beat.name} is written down right`, () => {
      for (const lane of Object.values(beat.lanes)) expect(lane).toMatch(new RegExp(`^[x.]{${barsIn(beat) * beat.perBeat * 4}}$`));
      expect([1, 2]).toContain(barsIn(beat));
      expect([...beat.steps].sort()).toEqual(Object.keys(beat.lanes).sort() as DrumId[]);
      expect(beat.steps.length).toBeGreaterThanOrEqual(3);
      // One mistake is allowed, so a step with fewer hits would pass too easily.
      expect(hitsOf(beat, beat.steps.slice(0, 1)).length).toBeGreaterThanOrEqual(4);
      expect(speedBpm(beat, 'slow')).toBeGreaterThanOrEqual(50);
      expect(speedBpm(beat, 'slow')).toBeLessThan(speedBpm(beat, 'medium'));
      expect(speedBpm(beat, 'medium')).toBeLessThan(speedBpm(beat, 'full'));
      // Two hits of one hand have to be far enough apart to play them.
      const place = 60 / beat.bpm / beat.perBeat;
      for (const drum of beat.steps) {
        const slots = hitsOf(beat, [drum]).map(h => h.slot);
        slots.push(slots[0] + placesInRound(beat)); // the next round follows at once
        for (let i = 1; i < slots.length; i++) expect((slots[i] - slots[i - 1]) * place).toBeGreaterThan(0.2);
      }
    });
  }

  test('a round is two bars', () => {
    expect(placesInRound(BEATS[0])).toBe(32);
    expect(hitsOf(BEATS[0], ['kick']).map(h => h.slot)).toEqual([0, 8, 16, 24]);
  });
});

describe('a beat with two different bars', () => {
  const beat: Beat = {
    id: 'two', name: 'Two', bpm: 95, perBeat: 4, steps: ['kick', 'tom'],
    lanes: { kick: 'x...............' + 'x.......x.......', tom: '................' + '..............x.' },
  };

  test('gives the hits of both bars', () => {
    expect([barsIn(beat), barsIn(BEATS[0])]).toEqual([2, 1]);
    expect(hitsOf(beat, ['kick', 'tom'])).toEqual([
      { drum: 'kick', slot: 0 }, { drum: 'kick', slot: 16 }, { drum: 'kick', slot: 24 }, { drum: 'tom', slot: 30 },
    ]);
  });

  test('says how late each hit is, when it knows', () => {
    const played = new Map([['kick/16', { late: 0.02, vel: 0.9 }]]);
    expect(hitsOf({ ...beat, played }, ['kick']).map(h => h.late)).toEqual([undefined, 0.02, undefined]);
  });

  test('is told in words bar by bar, without the drums that rest', () => {
    expect(describeBeat(beat)).toBe('Two, two bars. Bar 1: Kick on beat 1. Bar 2: Kick on beat 1, beat 3. Tom on beat 4 and a half.');
    const rest: Beat = { ...beat, steps: ['tom'], lanes: { tom: beat.lanes.tom } };
    expect(describeBeat(rest)).toBe('Two, two bars. Bar 1: nothing. Bar 2: Tom on beat 4 and a half.');
    expect(placesText({ ...beat, lanes: { hat: 'x'.repeat(16) } }, 'hat')).toBe('every quarter of a beat');
  });

  test('has no two speeds that are the same', () => {
    expect([50, 60, 95].map(bpm => speedsOf({ ...beat, bpm }))).toEqual([['full'], ['slow', 'full'], ['slow', 'medium', 'full']]);
  });
});

describe('words', () => {
  const result = (o: Partial<RoundResult>): RoundResult =>
    ({ hits: [], extra: [], shift: 0, heard: 8, mistakes: 0, good: true, ...o });
  const hits = (drum: DrumId, ...verdicts: RoundResult['hits'][number]['verdict'][]) =>
    verdicts.map((verdict, slot) => ({ drum, slot, verdict, off: 0 }));

  test('per drum', () => {
    expect(laneText(result({ hits: hits('kick', 'right', 'right') }), 'kick')).toBe('All 2 right');
    const mixed = result({ hits: hits('snare', 'right', 'missed', 'early', 'early'), extra: [{ drum: 'snare', slot: 9 }] });
    expect(laneText(mixed, 'snare')).toBe('1 of 4 right, 2 early, 1 missed, 1 extra');
    expect(laneText(result({ hits: hits('kick', 'right'), extra: [{ drum: 'kick', slot: 1 }] }), 'kick')).toBe('All 1 right, 1 extra');
  });

  test('per drum, also when it is not yours or not judged yet', () => {
    const yours: DrumId[] = ['kick'];
    const extra: Target[] = [{ drum: 'hat', slot: 1 }, { drum: 'tom', slot: 1 }];
    expect(laneNote(null, 'kick', BEATS[0], yours)).toBe('you play this');
    expect(laneNote(null, 'hat', BEATS[0], yours)).toBe('the computer plays this');
    const r = result({ hits: hits('kick', 'right'), extra });
    expect(laneNote(r, 'kick', BEATS[0], yours)).toBe('All 1 right');
    expect(laneNote(r, 'hat', BEATS[0], yours)).toBe('the computer plays this, 1 extra');
    expect(laneNote(r, 'tom', BEATS[0], yours)).toBe('not in this beat, 1 extra');
  });

  test('where the hits are, without music terms', () => {
    expect(placesText(BEATS[0], 'kick')).toBe('beat 1, beat 3');
    expect(placesText(BEATS[0], 'hat')).toBe('every beat');
    expect(placesText(beatNamed('steady'), 'hat')).toBe('every half beat');
    expect(placesText(beatNamed('sway'), 'hat')).toBe('every third of a beat');
    expect(placesText(beatNamed('busy'), 'kick')).toBe('beat 1, beat 1 and a half, beat 3 and a half, beat 4 and a quarter');
    expect(placesText(beatNamed('busy'), 'snare')).toBe('beat 2, beat 4, beat 4 and three quarters');
    expect(describeBeat(BEATS[0])).toBe('First beat, one bar, played twice. Kick on beat 1, beat 3. Snare on beat 2, beat 4. Hi-hat on every beat.');
  });

  test('a list of drums', () => {
    expect([['kick'], ['kick', 'snare'], ['kick', 'snare', 'hat']].map(d => nameList(d as DrumId[])))
      .toEqual(['kick', 'kick and snare', 'kick, snare and hi-hat']);
  });

  test('how far you are with a beat', () => {
    const of = (...done: string[]) => progressText([BEATS[0]], (beat, speed, step) => done.includes(`${beat}/${speed}/${step}`));
    expect(of()).toBe('');
    expect(of('first/slow/0')).toBe('1 of 3 steps done');
    expect(of('first/slow/0', 'first/medium/0', 'first/slow/1')).toBe('2 of 3 steps done');
    expect(of('first/slow/2')).toBe('Done at slow speed');
    expect(of('first/slow/2', 'first/medium/2')).toBe('Done at medium speed');
    expect(of('first/full/2')).toBe('Done at full speed');
  });

  test('how far you are with all pieces of a loop', () => {
    const of = (...done: string[]) => progressText([BEATS[0], BEATS[1]], (beat, speed, step) => done.includes(`${beat}/${speed}/${step}`));
    const [a, b] = [BEATS[0].id, BEATS[1].id];
    expect(of()).toBe('');
    expect(of(`${a}/full/2`)).toBe('1 of 6 steps done');
    expect(of(`${a}/full/2`, `${b}/slow/2`)).toBe('2 of 6 steps done');
    expect(of(`${a}/slow/2`, `${b}/slow/2`)).toBe('Done at slow speed');
  });

  test('the tip is about the biggest problem', () => {
    const of = (o: Partial<RoundResult>) => tip(result(o));
    expect(of({ hits: hits('kick', 'right') })).toBe('Every hit was right.');
    expect(of({ heard: 0, hits: hits('kick', 'missed') })).toBe('I heard no hits. Tap the pads with a line around them, or press the keys shown on them.');
    expect(of({ hits: [...hits('kick', 'right', 'late'), ...hits('snare', 'missed', 'missed')] })).toBe('You missed 2 snare hits. Press Listen to hear where they go.');
    expect(of({ hits: hits('snare', 'right', 'missed') })).toBe('You missed 1 snare hit. Press Listen to hear where it goes.');
    expect(of({ hits: hits('snare', 'early', 'early') })).toBe('Your snare comes too soon. Wait a little longer for it.');
    expect(of({ hits: hits('hat', 'late') })).toBe('Your hi-hat comes too late. Get ready for it a little sooner.');
    expect(of({ hits: hits('kick', 'right'), extra: [{ drum: 'tom', slot: 3 }] })).toBe('There was 1 tom hit too many.');
  });

  test('a big steady delay is named without guessing who causes it', () => {
    expect(tip(result({ hits: hits('kick', 'right'), shift: 0.124 })))
      .toBe('All your hits come about 120 ms after the beat. Tap together with the click instead of waiting for it. Wireless headphones can cause this too.');
    expect(tip(result({ hits: hits('kick', 'right'), shift: -0.1 })))
      .toBe('All your hits come about 100 ms before the beat. Try to tap together with the click.');
    expect(tip(result({ hits: hits('snare', 'missed', 'missed', 'missed'), shift: 0.124 }))).toContain('You missed');
  });
});

class FakePlayer {
  hits: DrumId[] = [];
  clicks: number[] = [];
  playing: { get: () => LoopState; start: number } | null = null;
  hit(drum: DrumId) { this.hits.push(drum); }
  click(at: number) { this.clicks.push(at); }
  loop(get: () => LoopState, start: number) { this.playing = { get, start }; }
  stop() { this.playing = null; this.clicks = []; }
  placeAt() { return null; }
}

describe('practising', () => {
  let ctx: { currentTime: number; state: AudioContextState; resume(): Promise<void> };
  let player: FakePlayer;
  let storage: MemoryStorage;
  let quiet: boolean;
  let practice: Practice;
  let project: Project;
  const open = () => createPractice({ ctx, player, storage, quiet: () => quiet, own: () => ownLoops(project) });

  beforeEach(() => {
    ctx = { currentTime: 1, state: 'running', resume: async () => { ctx.state = 'running'; } };
    player = new FakePlayer();
    storage = new MemoryStorage();
    quiet = false;
    project = projectWith(loopWith('A', 4, {}));
    practice = open();
  });

  const at = () => practice.state();
  const length = () => player.playing!.get().length;

  /** Plays rounds from the current one on. `play` decides which hits, and how late. */
  function rounds(n: number, play: (h: Target) => number | null = () => 0.03) {
    const t0 = player.playing!.start;
    const step = player.playing!.get().step;
    const total = placesInRound(at().beat);
    const from = Math.max(0, Math.round((ctx.currentTime - t0) / length()));
    const yours = at().yours;
    const taps = Array.from({ length: n }, (_, r) => hitsOf(at().beat, yours).flatMap(h => {
      const late = play(h);
      return late === null ? [] : [{ drum: h.drum, at: t0 + ((from + r) * total + h.slot) * step + late }];
    })).flat().sort((a, b) => a.at - b.at);
    for (const tap of taps) {
      if (!player.playing) return;
      ctx.currentTime = tap.at; // a round is judged a moment into the next one, so this can go back a little
      practice.tick();
      practice.tap(tap.drum, undefined, performance.now());
    }
    ctx.currentTime = t0 + (from + n) * (total * step) + 0.35;
    practice.tick();
  }

  test('starts with the first drum of the first beat, slowly', () => {
    expect(at()).toMatchObject({ beat: BEATS[0], step: 0, speed: 'slow', bpm: 50, mode: 'idle', yours: ['kick'], stepDone: false });
  });

  test('four clicks, then the computer plays what is not yours', async () => {
    await practice.start();
    expect(at().mode).toBe('playing');
    expect(player.clicks).toHaveLength(4);
    expect(player.playing!.start - player.clicks[3]).toBeCloseTo(60 / 50, 6);
    const { hits, clickBeats } = player.playing!.get();
    expect(new Set(hits.map(h => h.drum))).toEqual(new Set(['snare', 'hat']));
    expect(clickBeats).toBe(8);
    practice.setClick(false);
    expect(player.playing!.get().clickBeats).toBeUndefined();
    practice.tick();
    expect(at().status).toBe('Get ready: 4');
  });

  test('listen plays everything, without clicks', async () => {
    await practice.listen();
    expect(at().mode).toBe('listening');
    expect(player.clicks).toEqual([]);
    expect(new Set(player.playing!.get().hits.map(h => h.drum))).toEqual(new Set(['kick', 'snare', 'hat']));
    expect(player.playing!.get().clickBeats).toBeUndefined();
  });

  test('two good rounds in a row finish the step and stop the beat', async () => {
    await practice.start();
    rounds(1);
    expect(at()).toMatchObject({ mode: 'playing', streak: 1, stepDone: false, result: { good: true } });
    expect(at().status).toBe('Round 2. One good round, one more to go.');
    rounds(1);
    expect(at()).toMatchObject({ mode: 'idle', stepDone: true, status: 'Well done! You can play this step.' });
    expect(player.playing).toBeNull();
    expect(loadProgress(storage).done).toEqual([`${BEATS[0].id}/slow/0`]);
  });

  test('a bad round starts the count again', async () => {
    await practice.start();
    rounds(1);
    rounds(1, h => (h.slot < 16 ? null : 0));
    expect(at()).toMatchObject({ mode: 'playing', streak: 0, result: { good: false } });
    rounds(1);
    expect(at().streak).toBe(1);
  });

  test('without any hits it goes on', async () => {
    await practice.start();
    rounds(3, () => null);
    expect(at()).toMatchObject({ mode: 'playing', result: { heard: 0 }, streak: 0 });
  });

  test('a slow page that ticks late still judges every round', async () => {
    await practice.start();
    const t0 = player.playing!.start;
    ctx.currentTime = t0 + 3 * length() + 0.4;
    practice.tick();
    expect(at().status).toStartWith('Round 4.');
  });

  test('next goes to the next step and starts, then the next speed, then the next beat', async () => {
    const finish = async () => { rounds(2); expect(at().stepDone).toBe(true); };
    await practice.start();
    await finish();
    expect(at().nextUp).toBe('Next: add the snare');
    await practice.next();
    expect(at()).toMatchObject({ step: 1, mode: 'playing', yours: ['kick', 'snare'], stepDone: false, result: null, streak: 0 });
    await finish();
    await practice.next();
    await finish();
    expect(at().nextUp).toBe('Next: a bit faster');
    await practice.next();
    expect(at()).toMatchObject({ beat: BEATS[0], speed: 'medium', step: 2, mode: 'playing' });
    await finish();
    expect(at().nextUp).toBe('Next: full speed');
    await practice.next();
    await finish();
    expect(at().nextUp).toBe(`Next beat: ${BEATS[1].name}`);
    await practice.next();
    expect(at()).toMatchObject({ beat: BEATS[1], speed: 'slow', step: 0, mode: 'idle' });
  });

  test('after the last beat there is nothing more to go to', async () => {
    const last = BEATS.at(-1)!;
    practice.choose({ beat: last.id, speed: 'full', step: last.steps.length - 1 });
    await practice.start();
    rounds(2);
    expect(at()).toMatchObject({ stepDone: true, nextUp: null, status: 'Well done! That was the last beat, at full speed.' });
  });

  test('choosing something else stops and clears the result', async () => {
    await practice.start();
    rounds(1);
    practice.choose({ speed: 'full' });
    expect(at()).toMatchObject({ mode: 'idle', result: null, streak: 0, speed: 'full', bpm: BEATS[0].bpm });
    practice.choose({ step: 2 });
    practice.choose({ beat: BEATS[3].id });
    expect(at()).toMatchObject({ beat: BEATS[3], step: 0, speed: 'slow' });
  });

  test('it opens where you were, with what you finished', async () => {
    practice.choose({ beat: BEATS[2].id });
    await practice.start();
    rounds(2);
    await practice.next();
    practice.stop();
    practice = open();
    expect(at()).toMatchObject({ beat: BEATS[2], step: 1, speed: 'slow', mode: 'idle' });
    expect(at().isDone(BEATS[2].id, 'slow', 0)).toBe(true);
    expect(at().isDone(BEATS[2].id, 'slow', 1)).toBe(false);
  });

  describe('your own loops', () => {
    const kickAndSnare = loopWith('A', 2, { kick: [0, 8], snare: [4, 12] }, { snare: 0.03 });
    /** Bars 1-2 have a snare, bars 3-4 only kicks. */
    const twoPieces = (): Project => {
      const loop = loopWith('B', 4, { kick: [0, 4, 8, 12], snare: [4] });
      const { taps, ...pass } = loop.passes[0];
      return projectWith(kickAndSnare, { ...loop, passes: [{ ...pass, taps: taps.filter(t => t.drum === 'kick' || t.t < 5) }] });
    };
    const openWith = (p: Project) => { project = p; practice = open(); };

    test('are there when the beat has any', () => {
      expect(at().own).toEqual([]);
      openWith(twoPieces());
      expect(at().own.map(o => [o.name, o.pieces.length])).toEqual([['Loop A', 1], ['Loop B', 2]]);
      expect(at().beat).toBe(BEATS[0]);
    });

    test('the computer plays them the way you did, and playing along with it is right', async () => {
      openWith(projectWith(kickAndSnare));
      practice.open('A');
      await practice.listen();
      expect(at().status).toBe('This is how it goes: Loop A.');
      const snares = () => player.playing!.get().hits.filter(h => h.drum === 'snare');
      const { late, vel } = at().beat.played!.get('snare/4')!;
      expect(late).toBeGreaterThan(0.015);
      expect(snares()[0]).toMatchObject({ slot: 4, offset: late, vel });
      practice.choose({ step: 1 });
      await practice.start();
      rounds(1, h => 0.03 + (h.late ?? 0));
      expect(at().result).toMatchObject({ mistakes: 0, good: true });
      for (const hit of at().result!.hits) expect(Math.abs(hit.off)).toBeLessThan(0.002);
    });

    test('go through steps and speeds, then to the next piece, and then stop', async () => {
      openWith(twoPieces());
      practice.open('B');
      const finish = async () => {
        await practice.start();
        rounds(2);
        expect(at().stepDone).toBe(true);
      };
      expect(at()).toMatchObject({ beat: { name: 'Loop B, bars 1-2' }, speed: 'slow', step: 0 });
      practice.choose({ speed: 'full', step: 1 });
      await finish();
      expect(at().nextUp).toBe('Next: bars 3-4');
      await practice.next();
      expect(at()).toMatchObject({ beat: { name: 'Loop B, bars 3-4' }, speed: 'slow', step: 0, mode: 'idle', status: 'Press Listen to hear it first.' });
      practice.choose({ speed: 'full' });
      await finish();
      expect(at()).toMatchObject({ nextUp: null, status: 'Well done! That was the last part of your loop, at full speed.' });
      practice.open('A');
      practice.choose({ speed: 'full', step: 1 });
      await finish();
      expect(at()).toMatchObject({ nextUp: null, status: 'Well done! You can play your loop at full speed.' });
    });

    test('open keeps your place, unless you ask for another loop', () => {
      openWith(twoPieces());
      practice.open('B');
      practice.choose({ beat: at().own[1].pieces[1].beat.id });
      practice.choose({ speed: 'medium' });
      practice.open('B');
      practice.open();
      expect(at()).toMatchObject({ beat: { name: 'Loop B, bars 3-4' }, speed: 'medium' });
      practice.open('A');
      expect(at()).toMatchObject({ beat: { name: 'Loop A' }, speed: 'slow', step: 0 });
    });

    test('a loop that sounds different now is heard that way, at the same place', () => {
      openWith(projectWith(kickAndSnare));
      practice.open('A');
      practice.choose({ step: 1 });
      project = { ...project, naturalVolume: false, loops: [{ ...kickAndSnare, edits: [{ kind: 'vel', hit: 'pass-A:1', vel: 0.2 }] }] };
      practice.open();
      expect(at()).toMatchObject({ step: 1, beat: { name: 'Loop A' } });
      expect(at().beat.played!.get('snare/4')!.vel).toBe(0.2);
    });

    test('a loop that was changed starts again, and one that is gone makes way for the first beat', () => {
      openWith(projectWith(kickAndSnare));
      practice.open('A');
      practice.choose({ step: 1 });
      project = projectWith(loopWith('A', 2, { kick: [0, 8], snare: [4, 12], hat: [0, 4] }));
      practice.open();
      expect(at()).toMatchObject({ step: 0, speed: 'slow', beat: { name: 'Loop A', steps: ['kick', 'snare', 'hat'] } });
      project = projectWith(loopWith('A', 2, {}));
      practice.open();
      expect(at()).toMatchObject({ step: 0, own: [], beat: BEATS[0] });
    });

    test('the page opens in the loop where you were', () => {
      openWith(projectWith(kickAndSnare));
      practice.open('A');
      practice.choose({ step: 1 });
      practice = open();
      expect(at()).toMatchObject({ step: 1, beat: { name: 'Loop A' } });
    });

    test('at the slowest tempo there is only full speed', () => {
      openWith({ ...projectWith(kickAndSnare), bpm: 50 });
      practice.open('A');
      expect(at()).toMatchObject({ speed: 'full', bpm: 50 });
    });
  });

  test('works without storage', async () => {
    storage.full = true;
    await practice.start();
    rounds(2);
    expect(at().stepDone).toBe(true);
    expect(at().isDone(BEATS[0].id, 'slow', 0)).toBe(true);
  });

  test('leaving the page stops it', async () => {
    await practice.start();
    practice.pageHidden();
    expect(at()).toMatchObject({ mode: 'idle', status: 'Stopped because you left the page.' });
    practice.pageHidden();
    await practice.listen();
    practice.pageHidden();
    expect(at().mode).toBe('idle');
  });

  test('pads always sound, unless they are set to quiet', async () => {
    practice.tap('tom', undefined, performance.now());
    quiet = true;
    practice.tap('tom', undefined, performance.now());
    expect(player.hits).toEqual(['tom']);
  });

  test('stop during a slow start wins', async () => {
    let wake = () => {};
    ctx.state = 'suspended';
    ctx.resume = () => new Promise(done => { wake = () => { ctx.state = 'running'; done(); }; });
    const starting = practice.start();
    practice.stop();
    wake();
    await starting;
    expect(at().mode).toBe('idle');
    expect(player.playing).toBeNull();
  });
});

describe('keeping progress', () => {
  const at = { beat: 'x', speed: 'slow' as Speed, step: 0 };

  test('two tabs add to each other', () => {
    const s = new MemoryStorage();
    saveProgress({ done: ['a/slow/0'], at }, s);
    saveProgress({ done: ['b/slow/0'], at }, s);
    expect(loadProgress(s).done.sort()).toEqual(['a/slow/0', 'b/slow/0']);
  });

  test.each(['nope', '[]', '{"done":"x"}', '{"done":[1,"a/slow/0"],"at":{"beat":1}}', 'null'])('%s in the storage does no harm', json => {
    const s = new MemoryStorage();
    s.setItem('tap:practice', json);
    const { done, at: place } = loadProgress(s);
    expect(done.every(x => typeof x === 'string')).toBe(true);
    expect(place).toBeNull();
    expect(createPractice({ ctx: { currentTime: 0, state: 'running', resume: async () => {} }, player: new FakePlayer(), storage: s, quiet: () => false }).state().beat).toBe(BEATS[0]);
  });

  test('a place that no longer exists opens the first beat', () => {
    const s = new MemoryStorage();
    saveProgress({ done: [], at: { beat: 'gone', speed: 'slow', step: 0 } }, s);
    const p = createPractice({ ctx: { currentTime: 0, state: 'running', resume: async () => {} }, player: new FakePlayer(), storage: s, quiet: () => false });
    expect(p.state()).toMatchObject({ beat: BEATS[0], step: 0 });
  });
});
