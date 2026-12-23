# Tap a beat, part 2: the track. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn one to four loops into a track of a minute or more in a few clicks, change it block by block, and save it as sound (WAV) or MIDI.

**Architecture:** New pure code in `src/arrange` turns loops and blocks into one long list of hits, the same `PlayHit` the loop already uses. The player plays that list once instead of round and round, and the WAV and MIDI writers get the same list, so all three always agree.

**Tech Stack:** TypeScript, Bun 1.4, Preact 11, Web Audio (`OfflineAudioContext` for the WAV), localStorage. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-23-tap-a-beat-design.md`, section 3 "Make it a track", the export lines of section 4, and checks 5 and 6.

**Scope:** Step 2 of "Order of building". Going public (name, demo, putting it online) is step 3 and is not in here. "Learn a beat" does not change.

## Global Constraints

- `src/arrange` imports only from `src/arrange`, `src/groove` and `src/types.ts`, and uses no browser API. `src/groove` still imports only from itself and `src/types.ts`.
- Times are in seconds. `offset`: positive is late, negative is early.
- Up to four loops, A to D, with one tempo and one feel. Each has its own length of 2, 4 or 8 bars. Always four beats in a bar.
- The same project always gives the same hits. No `Math.random` in `src/arrange`.
- Raw taps are never changed or dropped. Everything about the track can be undone.
- Nothing leaves the device: no network calls, nothing loaded from other sites.
- Screen text is plain English without music terms. Everything works with keyboard only, by touch, and at 360 px wide, in light and dark.
- The WAV has no clicks.

## Choices made here

The spec leaves these open. Each can be changed without touching the rest.

| Choice | Why |
|---|---|
| The track plays once and stops at the end | It is a song, not a loop |
| "Play from here" on a block | Hearing the last fill would otherwise take over a minute |
| "Click while playing" is for the loop only, never the track | You hear what the WAV will contain |
| A variation that would leave nothing plays the loop as it is | A loop of only snare would turn into silent blocks |
| "Every second bar" in Lift means bar 1, 3, 5 and so on of the block | The open hi-hat then marks where the block begins |
| "Hi-hat only" in Bare means closed and open hi-hat | Leaving out one of them breaks the pattern |
| A drum you never played borrows a habit: tom from snare or else clap, snare from clap, clap from snare, open and closed hi-hat from each other | Otherwise a fill on the tom is exactly on the grid |
| A track has at most 128 bars | That is 10 minutes at the slowest tempo, and a WAV of 54 MB |
| Block lengths are 1, 2, 3, 4, 6, 8, 12 or 16 bars | A short list is easier than a number field |
| Without a track, export saves the loop on screen, once | Someone may only want the loop |
| Export always uses the tidied beat, also while "Compare with exact beat" is on. The window then says so | Comparing is a test, and an exact export would sound robotic |
| Export sits in the track part, not at the top | A fifth button makes the top of a phone a row higher and pushes the pads down |
| Loops can be removed, together with their blocks | Undo alone can't remove an old one |
| Project files become version 2. Version 1 still opens, with an empty track | An older page would drop the track without a word. Now it says the file is newer |

## Review Focus

1. Changing the track while it plays, such as adding a block in front: hits that move must still sound, and none twice (Tasks 4 and 5).
2. A loop with one drum, such as only snare: Light and Bare must not be silent (Task 2).
3. Beats saved before this part: they open unchanged, with an empty track (Task 1).
4. A first hit that is early: the WAV may not cut off its start, and MIDI can't hold a time before zero (Tasks 9 and 10).
5. Loop B exists but is empty: "Build it for me" ignores it (Task 4). Undoing "add a loop" while you look at that loop shows loop A again (Task 6).

## File Structure

| File | Responsibility |
|---|---|
| `src/types.ts` | Adds `LoopId`, `Variation`, `Block`, and `track` on `Project` |
| `src/store/track.ts` | Changing blocks and loops of a project, with the limits |
| `src/store/check.ts` | Reads version 1 and 2 |
| `src/groove/resolve.ts` | Adds `habitOffset` |
| `src/arrange/variations.ts`, `fills.ts` | One block: its variation and its fill |
| `src/arrange/track.ts`, `build.ts` | All blocks as one list of hits, and "Build it for me" |
| `src/audio/player.ts`, `strike.ts` | Playing once; starting one sound, shared with the WAV |
| `src/audio/wav.ts` | Drawing the track to samples, and samples to a WAV file |
| `src/store/midi.ts` | The track as a MIDI file |
| `src/ui/session.ts` | Which loop is on screen, playing the track |
| `src/ui/LoopTabs.tsx`, `TrackView.tsx`, `drag.ts`, `ExportMenu.tsx` | The screen |
| `tests/loops.ts` | Makes loops and projects for tests |

**Shared types (`src/types.ts`, Task 1):**

```ts
export type LoopId = 'A' | 'B' | 'C' | 'D';
export type Variation = 'full' | 'light' | 'bare' | 'lift';
/** One part of the track. `fill` is the number of the run it ends with. Without it, there is none. */
export interface Block { id: string; loop: LoopId; variation: Variation; bars: number; fill?: number }
// Loop.id becomes LoopId. Project gets `version: 2` and `track: Block[]`.
```

---

### Task 1: Loops and blocks in the project

**Files:** Modify `src/types.ts`, `src/store/project.ts`, `src/store/check.ts`. Create `src/store/track.ts`, `tests/loops.ts`. Test: `tests/track-edit.test.ts`, `tests/store.test.ts`

**Interfaces:**
- Consumes: `newId`, `makePass`, `parseProject`
- Produces, in `src/store/track.ts`. Each returns the same project object when nothing changes, because `session.change` then adds no undo step:
  - `BLOCK_BARS = [1, 2, 3, 4, 6, 8, 12, 16]`, `MAX_TRACK_BARS = 128`, `trackBars(p: Project): number`
  - `addLoop(p: Project, bars: Bars): Project` (first free letter; loops stay in order of letter), `removeLoop(p: Project, id: LoopId): Project` (its blocks go too; the last loop stays)
  - `addBlock(p: Project, loop: LoopId, after?: string): Project` (Full, 4 bars; at the end without `after`)
  - `changeBlock(p: Project, id: string, patch: Partial<Omit<Block, 'id'>>): Project` (`fill: undefined` takes the fill away)
  - `copyBlock(p, id)` (right behind it, with a new id), `removeBlock(p, id)`, `moveBlock(p, id, to: number)` (`to` is its index afterwards, kept inside the track)
- Produces, in `tests/loops.ts`: `loopWith(id: LoopId, bars: Bars, drums: Partial<Record<DrumId, number[]>>, late?: Partial<Record<DrumId, number>>): Loop`, one pass at 95 BPM with the given places in every bar, or no pass when there are none, and `projectWith(...loops: Loop[]): Project`

- [ ] **Step 1: Write the failing tests**

```ts
const beat = { kick: [0, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] };
const p = projectWith(loopWith('A', 2, beat));
const names = (q: Project) => q.track.map(b => `${b.loop}${b.bars}`);

test('loops get the first free letter, up to four', () => {
  const four = addLoop(addLoop(addLoop(p, 4), 2), 8);
  expect(four.loops.map(l => l.id)).toEqual(['A', 'B', 'C', 'D']);
  expect(addLoop(four, 4)).toBe(four);
  expect(addLoop(removeLoop(four, 'B'), 4).loops.map(l => l.id).sort()).toEqual(['A', 'B', 'C', 'D']);
});
test('removing a loop takes its blocks along, and the last loop stays', () => {
  const two = addBlock(addBlock(addLoop(p, 4), 'A'), 'B');
  expect(names(removeLoop(two, 'B'))).toEqual(['A4']);
  expect(removeLoop(p, 'A')).toBe(p);
});
test('blocks: add, copy, move, change, remove', () => {
  let q = addBlock(addBlock(p, 'A'), 'A');
  q = changeBlock(q, q.track[0].id, { bars: 8, fill: 2 });
  expect(names(q)).toEqual(['A8', 'A4']);
  expect(names(moveBlock(q, q.track[0].id, 1))).toEqual(['A4', 'A8']);
  expect(moveBlock(q, q.track[0].id, -3)).toBe(q);
  const copied = copyBlock(q, q.track[0].id);
  expect(names(copied)).toEqual(['A8', 'A8', 'A4']);
  expect(new Set(copied.track.map(b => b.id)).size).toBe(3);
  expect('fill' in changeBlock(q, q.track[0].id, { fill: undefined }).track[0]).toBe(false);
  expect(names(removeBlock(q, q.track[0].id))).toEqual(['A4']);
});
test('never more than 128 bars', () => {
  let q = p;
  for (let i = 0; i < 40; i++) q = addBlock(q, 'A');
  expect(trackBars(q)).toBe(128);
  expect(changeBlock(q, q.track[0].id, { bars: 8 })).toBe(q);
  expect(copyBlock(q, q.track[0].id)).toBe(q);
});
```

In `tests/store.test.ts`: a version 1 file opens as version 2 with `track: []` and the same loops; a project with blocks survives `toFile` and `fromFile` unchanged; version 3 is `'newer'`; and these are `'broken'`: a block of a loop that isn't there, 5 bars, variation `'loud'`, fill `-1`, two blocks with one id, more than 128 bars. The existing tests that call version 2 newer now use 3, also in `tests/session.test.ts`.

- [ ] **Step 2: Run** `bun test tests/track-edit.test.ts tests/store.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** `fill` in a file is a whole number from 0 to 999.
- [ ] **Step 4: Run** `bun test` and `bun run check`. Expected: PASS, no type errors.
- [ ] **Step 5: Commit** `git commit -m "Add blocks and more loops to a project"`

### Task 2: Variations

**Files:** Modify `src/groove/resolve.ts`. Create `src/arrange/variations.ts`. Test: `tests/variations.test.ts`, `tests/borders.test.ts`

**Interfaces:**
- Consumes: `analyseLoop`, `feelAt`, `PLAIN_VEL`, `PlaySettings`
- Produces:
  - `habitOffset(loop: Loop, o: PlaySettings): Feel` in `src/groove/resolve.ts`, with `type Feel = (drum: DrumId, slot: number) => number`: the offset of a hit that was never tapped. 0 when `o.exact`. Borrows as in "Choices made here", and is limited to a third of a place.
  - `vary(hits: PlayHit[], variation: Variation, o: { perBeat: PerBeat; bars: number; feel: Feel }): PlayHit[]`. The hits are those of one block, with places counted from the start of the block.

- [ ] **Step 1: Write the failing tests.** `block(drums, bars)` makes hits on the given places of every bar with offset 0.01 and vel 0.7. `at(hits, drum)` lists the places of a drum.

```ts
const beat = { kick: [0, 8], snare: [4], clap: [12], hat: [0, 4, 8, 12] };
const o = { perBeat: 4 as const, bars: 4, feel: () => 0.02 };
const drumsIn = (hits: PlayHit[]) => [...new Set(hits.map(h => h.drum))].sort();

test('full is the loop as it is', () => expect(vary(block(beat, 4), 'full', o)).toEqual(block(beat, 4)));
test('light leaves out snare and clap', () => expect(drumsIn(vary(block(beat, 4), 'light', o))).toEqual(['hat', 'kick']));
test('bare is the kick, or the hi-hats without a kick', () => {
  expect(drumsIn(vary(block(beat, 4), 'bare', o))).toEqual(['kick']);
  expect(drumsIn(vary(block({ snare: [4], hat: [0], openhat: [6] }, 4), 'bare', o))).toEqual(['hat', 'openhat']);
});
test('lift opens the hi-hat at the start of bar 1 and 3, in place of the closed one', () => {
  const lifted = vary(block(beat, 4), 'lift', o);
  expect(at(lifted, 'openhat')).toEqual([0, 32]);
  expect(at(lifted, 'hat')).not.toContain(0);
  expect(at(lifted, 'hat')).toContain(16);
  expect(lifted.find(h => h.drum === 'openhat')!.offset).toBe(0.01); // that of the hit it replaces
});
test('lift uses your habit where there was no hi-hat, and keeps an open one that is there', () => {
  expect(vary(block({ kick: [0] }, 2), 'lift', { ...o, bars: 2 }).find(h => h.drum === 'openhat')!.offset).toBe(0.02);
  expect(at(vary(block({ openhat: [0] }, 2), 'lift', { ...o, bars: 2 }), 'openhat')).toEqual([0, 16]);
});
test('never silent when the loop is not', () => {
  for (const variation of ['light', 'bare'] as const) expect(at(vary(block({ snare: [4] }, 2), variation, { ...o, bars: 2 }), 'snare')).toEqual([4, 20]);
});
```

For `habitOffset`, with `loopWith('A', 8, { kick: [0, 8], snare: [4, 12] }, { snare: 0.02 })` at 95 BPM: snare on place 4, and tom and clap which were never played, are all `toBeCloseTo(0.02, 2)`; kick is `toBeCloseTo(0, 2)`; hat is 0; with `exact: true` all are 0. The snare 0.05 late at 180 BPM gives at most `60 / 180 / 4 / 3`.

`tests/borders.test.ts` reads every file in `src/groove` and `src/arrange` and checks each `from '...'` against the first Global Constraint, and that `Math.random`, `window` and `document` do not occur.

- [ ] **Step 2: Run** `bun test tests/variations.test.ts tests/borders.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** both. Added hits get vel `PLAIN_VEL`.
- [ ] **Step 4: Run** again. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Make variations of a loop"`

### Task 3: Fills

**Files:** Create `src/arrange/fills.ts`. Test: `tests/fills.test.ts`

**Interfaces:**
- Consumes: `Feel`
- Produces: `addFill(hits: PlayHit[], fill: number, o: { perBeat: PerBeat; bars: number; feel: Feel }): PlayHit[]`, `nextFill(fill: number, perBeat: PerBeat): number`

The runs, one sign per place in half a bar: `s` snare, `t` tom, `.` nothing. New ones may only be added at the end, because projects store the number.

```ts
const RUNS: Record<PerBeat, string[]> = {
  4: ['s.s.t.t.', 's.sst.tt', 'sssstttt', '..s.s.tt', 's..s..t.', 's.tts.tt'],
  3: ['s.st.t', 'sssttt', 's..s.t', '..s.tt'],
};
```

Loudness climbs evenly from 0.6 on the first place to 0.95 on the last. A number past the end of the list starts again from the front. As in the track, the id of a hit is `${drum}/${slot}`, here with the place in the block.

- [ ] **Step 1: Write the failing tests**

```ts
const o = { perBeat: 4 as const, bars: 2, feel: (drum: DrumId) => (drum === 'snare' ? 0.02 : 0.01) };
const loop = block({ kick: [0, 8, 10], hat: [0, 4, 8, 12] }, 2);

test('the last half bar becomes a run on snare and tom, the rest stays', () => {
  const filled = addFill(loop, 0, o);
  expect(filled.filter(h => h.slot < 24)).toEqual(loop.filter(h => h.slot < 24));
  expect(filled.filter(h => h.slot >= 24).map(h => [h.drum, h.slot])).toEqual([['snare', 24], ['snare', 26], ['tom', 28], ['tom', 30]]);
});
test('with your habit, getting louder', () => {
  const run = addFill(loop, 2, o).filter(h => h.slot >= 24);
  expect(run.map(h => h.offset)).toEqual([0.02, 0.02, 0.02, 0.02, 0.01, 0.01, 0.01, 0.01]);
  expect(run[0].vel).toBeCloseTo(0.6, 6);
  expect(run[7].vel).toBeCloseTo(0.95, 6);
});
test('"try another" gives a different one every time and comes round', () => {
  for (const perBeat of [4, 3] as const) {
    const count = perBeat === 4 ? 6 : 4;
    const seen = new Set<string>();
    let fill = 0;
    for (let i = 0; i < count; i++) {
      seen.add(JSON.stringify(addFill([], fill, { ...o, perBeat })));
      fill = nextFill(fill, perBeat);
    }
    expect(seen.size).toBe(count);
    expect(fill).toBe(0);
  }
});
test('triplets, and a number from a newer list', () => {
  expect(addFill([], 0, { ...o, perBeat: 3 }).map(h => h.slot)).toEqual([18, 20, 21, 23]);
  expect(addFill([], 6, o)).toEqual(addFill([], 0, o));
});
```

- [ ] **Step 2: Run** `bun test tests/fills.test.ts`. Expected: FAIL. **Step 3: Implement** and run again. Expected: PASS.
- [ ] **Step 4: Commit** `git commit -m "Add fills"`

### Task 4: The track as one list, and "Build it for me"

**Files:** Create `src/arrange/track.ts`, `src/arrange/build.ts`. Test: `tests/track.test.ts`

**Interfaces:**
- Consumes: `resolveLoop`, `habitOffset`, `vary`, `addFill`, `totalSlots`
- Produces:
  - `interface Track { hits: PlayHit[]; bars: number; starts: number[] }`, where `starts` holds the first bar of every block, counted from 0
  - `trackOf(p: Project, o: { exact: boolean }): Track`, `loopAsTrack(p: Project, loop: LoopId, o: { exact: boolean }): Track` (that loop, full, once)
  - `buildBlocks(p: Project, newId: () => string): Block[]`, empty when no loop has hits

Per block, in this order: repeat the loop to fill the block and cut it off at the end, `vary`, `addFill`, then move it to its place in the track. The id of a hit is `${drum}/${slot}` with the place in the whole track. The player remembers which ids have sounded, so a hit that moves to another place has to get another id.

- [ ] **Step 1: Write the failing tests**

```ts
const beat = { kick: [0, 8], snare: [4, 12], hat: [0, 4, 8, 12] };
const A = loopWith('A', 2, beat, { snare: 0.02 });
const ids = () => { let n = 0; return () => `b${n++}`; };
const built = (...loops: Loop[]) => { const p = projectWith(...loops); return { ...p, track: buildBlocks(p, ids()) }; };
const short = (p: Project) => p.track.map(b => `${b.loop} ${b.variation} ${b.bars}${b.fill === undefined ? '' : ' fill'}`);

test('build it for me, from one loop', () => {
  const p = built(A);
  expect(short(p)).toEqual(['A light 4', 'A full 8 fill', 'A lift 8', 'A bare 2', 'A full 8 fill', 'A light 4']);
  expect(p.track[1].fill).not.toBe(p.track[4].fill);
  const { bars, starts } = trackOf(p, { exact: false });
  expect(bars).toBe(34);
  expect(starts).toEqual([0, 4, 12, 20, 22, 30]);
});
test('a second loop takes the place of lift, an empty one does not', () => {
  expect(short(built(A, loopWith('B', 4, beat)))[2]).toBe('B full 8');
  expect(short(built(A, loopWith('B', 4, {})))[2]).toBe('A lift 8');
  expect(short(built(loopWith('A', 4, {}), loopWith('C', 2, beat)))[0]).toBe('C light 4');
  expect(buildBlocks(projectWith(loopWith('A', 4, {})), ids())).toEqual([]);
});
test('a short loop repeats, a long one is cut off', () => {
  const long = loopWith('B', 8, beat);
  const p = { ...projectWith(A, long), track: [{ id: 'x', loop: 'A', variation: 'full', bars: 3 }, { id: 'y', loop: 'B', variation: 'full', bars: 1 }] } as Project;
  const { hits, bars } = trackOf(p, { exact: false });
  expect(bars).toBe(4);
  expect(hits.filter(h => h.drum === 'kick').map(h => h.slot)).toEqual([0, 8, 16, 24, 32, 40, 48, 56]);
});
test('the loop sounds in the track as it does by itself', () => {
  const p = projectWith(A);
  const alone = resolveLoop(A, { ...p, exact: false });
  const { hits } = loopAsTrack(p, 'A', { exact: false });
  const plain = (list: PlayHit[]) => list.map(({ drum, slot, offset, vel }) => ({ drum, slot, offset, vel })).sort((a, b) => a.slot - b.slot || a.drum.localeCompare(b.drum));
  expect(plain(hits)).toEqual(plain(alone));
});
test('every hit has its own id, made from its place in the track', () => {
  const p = built(A);
  const { hits } = trackOf(p, { exact: false });
  expect(new Set(hits.map(h => h.id)).size).toBe(hits.length);
  expect(hits.every(h => h.id === `${h.drum}/${h.slot}`)).toBe(true);
});
test('the same project always gives the same hits', () => {
  expect(trackOf(built(A), { exact: false })).toEqual(trackOf(built(A), { exact: false }));
});
test('exact means exact, also in fills and lift', () => {
  expect(trackOf(built(A), { exact: true }).hits.every(h => h.offset === 0)).toBe(true);
});
```

- [ ] **Step 2: Run** `bun test tests/track.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** The main loop is the first one with hits, the second loop the next one with hits, from A to D. The two fills get numbers 0 and 1. Resolve every loop once, not once per block.
- [ ] **Step 4: Run** `bun test`, including `tests/borders.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Turn blocks into one track and build one"`

### Task 5: Play once

**Files:** Modify `src/audio/player.ts`. Test: `tests/player.test.ts`

**Interfaces:**
- Produces: `Player.loop(get: () => LoopState, start: number, onEnd?: () => void)`. With `onEnd` the list plays once, and `onEnd` is called when 0.6 s has passed since the end, so that the last sound can ring out. `start` may lie in the past, to begin somewhere in the middle.

Now a change of `length` is always taken for another tempo. In a track the length also changes when a block is added, and then the place has to stay where it is. So rescale `start` when `step` changes, by the new step divided by the old one, and leave it alone when only `length` changes.

- [ ] **Step 1: Write the failing tests** with the existing `fakeAudio`:

```ts
test('a track plays once and says when it is over', () => {
  const { ctx, started, player } = fakeAudio();
  let ended = 0;
  player.loop(() => ({ hits: [hit('a', 0)], step: 0.1, length: 1 }), 0, () => ended++);
  for (const at of [0.5, 1, 1.5]) { ctx.currentTime = at; player.tick(); }
  expect([started.length, ended]).toEqual([1, 0]);
  ctx.currentTime = 1.7;
  player.tick();
  expect([started.length, ended, player.placeAt(1.7)]).toEqual([1, 1, null]);
});
test('a longer track keeps the place, and hits that moved still sound', () => {
  const { ctx, started, player } = fakeAudio();
  let state = { hits: [hit('kick/0', 0), hit('kick/6', 6)], step: 0.1, length: 1 };
  player.loop(() => state, 0, () => {});
  ctx.currentTime = 0.5;
  player.tick();
  state = { hits: [hit('kick/10', 10), hit('kick/16', 16)], step: 0.1, length: 2 }; // a block of ten places came in front
  for (const at of [0.95, 1.55]) { ctx.currentTime = at; player.tick(); }
  expect(started.map(s => Math.round(s.at * 10))).toEqual([0, 6, 10, 16]);
  playing = player;
});
test('starting in the middle leaves out what came before', () => {
  const { ctx, started, player } = fakeAudio();
  playing = player;
  ctx.currentTime = 5;
  player.loop(() => ({ hits: [hit('a', 0), hit('b', 10)], step: 0.1, length: 2 }), 4.15, () => {});
  ctx.currentTime = 5.1;
  player.tick();
  expect(started.map(s => s.at)).toEqual([expect.closeTo(5.15, 6)]);
});
```

- [ ] **Step 2: Run** `bun test tests/player.test.ts`. Expected: the new tests FAIL, "a tempo change while playing keeps the place in the loop" still passes.
- [ ] **Step 3: Implement** and run `bun test`. Expected: PASS.
- [ ] **Step 4: Commit** `git commit -m "Let the player play a track once"`

### Task 6: Loops and the track in the session

**Files:** Modify `src/ui/session.ts`, `src/ui/LoopGrid.tsx`. Test: `tests/session.test.ts`

**Interfaces:**
- Consumes: `addLoop`, `removeLoop`, `trackOf`, `Player.loop` with `onEnd`
- Produces: `SessionState.mode` also has `'track'`. On `Session`: `showLoop(id: LoopId): void`, `addLoop(): void` (as long as the loop on screen, and shows the new one), `removeLoop(id: LoopId): void`, `track(): Track`, `playTrack(from?: string): Promise<void>` with the id of a block. `placeNow()` is the place in whatever plays, so in the track when `mode` is `'track'`.

Rules:
- Which loop is on screen is not part of undo. When that loop is gone, the first one shows.
- Showing another loop while one plays starts that one from its beginning, or stops when it is empty. While recording nothing happens. While the track plays, it plays on.
- `track()` is worked out when asked and kept until the project or `exact` changes. The status line changes on every beat, and the track may not be worked out again each time.
- `playTrack(from)` starts so that the block begins after the usual lead-in, and leaves out hits on earlier places, or the end of the block before it would sound during the lead-in.
- At the end `mode` becomes `'idle'`. When a change empties the track while it plays, it stops.
- `LoopGrid` shows its marker only when `mode` is `'playing'` or `'recording'`. Now it does so whenever something plays, and the place in a track is not a place in the loop.

- [ ] **Step 1: Write the failing tests.** `FakePlayer.loop` also keeps `onEnd`. Test each rule above, and these:

```ts
test('recording goes into the loop on screen', async () => {
  session.addLoop();
  expect(session.state().loop.id).toBe('B');
  await record([KICKS, SNARES]);
  expect(session.state().project.loops.map(l => l.passes.length)).toEqual([0, 1]);
});
test('undoing a new loop shows the first one again', () => {
  session.addLoop();
  session.undo();
  expect(session.state().loop.id).toBe('A');
});
test('play from a block', async () => {
  await record([KICKS, SNARES]);
  session.change(p => ({ ...p, track: buildBlocks(p, newId) }));
  const { track } = session.state().project;
  await session.playTrack(track[1].id); // starts at bar 4 of 34
  const { get, start } = player.playing!;
  expect(session.state().mode).toBe('track');
  expect(start + 4 * 4 * BEAT).toBeCloseTo(ctx.currentTime + 0.15, 6);
  expect(get().length).toBeCloseTo(34 * 4 * BEAT, 6);
  expect(Math.min(...get().hits.map(h => h.slot))).toBe(64);
  expect(get().clickBeats).toBeUndefined();
  player.playing!.onEnd!();
  expect(session.state().mode).toBe('idle');
});
```

With nothing in the track, `playTrack()` gives the status "Nothing in the track yet. Press Build it for me, or add a block."

- [ ] **Step 2: Run** `bun test tests/session.test.ts`. Expected: FAIL. **Step 3: Implement** and run `bun test`. Expected: PASS.
- [ ] **Step 4: Commit** `git commit -m "Work with several loops and play the track"`

### Task 7: Choose a loop on the screen

**Files:** Create `src/ui/LoopTabs.tsx`. Modify `src/ui/LoopGrid.tsx`, `src/style.css`. Test: `tests/track-screen.test.tsx`

**Interfaces:**
- Produces: `LoopTabs({ session, state })`, in the heading row of the grid. The heading becomes "Loop A".

- [ ] **Step 1: Write the failing tests** (happy-dom, a real session with a silent player): one button per loop with `aria-pressed` on the one shown; "Add a loop" adds and shows B and is gone at four loops; "Remove loop B" is there from two loops on and removes the loop shown; all are disabled while recording.
- [ ] **Step 2: Run** `bun test tests/track-screen.test.tsx`. Expected: FAIL. **Step 3: Build it** and run again. Expected: PASS.
- [ ] **Step 4: Check in the browser:** record in A, add B, record something else, switch while playing, undo, reload. Look at 360 px and 1280 px, light and dark.
- [ ] **Step 5: Commit** `git commit -m "Choose between loops on the screen"`

### Task 8: The track on the screen

**Files:** Create `src/ui/TrackView.tsx`, `src/ui/drag.ts`. Modify `src/ui/App.tsx`, `src/style.css`. Test: `tests/drag.test.ts`, `tests/track-screen.test.tsx`

**Interfaces:**
- Consumes: everything from `src/store/track.ts`, `buildBlocks`, `nextFill`, `session.playTrack`, `session.track`
- Produces: `dropIndex(boxes: { left: number; top: number; width: number; height: number }[], x: number, y: number): number`, the place in front of which a block lands, from 0 to `boxes.length`, also when the row wraps. `trackTime(bars: number, bpm: number): string`, such as "1:26".

The part "Your track" stands under the loop:
- Top row: "Play track" (or "Stop"), "Build it for me", "Add a block", and the length as "34 bars, 1:26". "Build it for me" replaces the track, with the status "Your track is ready. Undo brings the old one back." It is disabled while no loop has hits, with "Record a loop first." next to it.
- The blocks are an ordered list that wraps, wider for more bars. Each is a button with its loop, variation, bars and "+ fill". While the track plays, the block you hear is marked.
- The chosen block has a row under the list, as the chosen hit has in the grid: Loop, Variation and Length as lists, "End with a fill" with "Try another", and the buttons Play from here, Move earlier, Move later, Copy, Remove. The lists of variations say what they do: "Full: the whole loop", "Light: without snare and clap", "Bare: only the kick", "Lift: with an open hi-hat".
- Dragging works with mouse and finger, by a grip on the block with `touch-action: none`, so that the page still scrolls everywhere else. With the keyboard, Alt with left or right moves the block that has the focus.
- At 128 bars, "Add a block" and "Copy" are disabled and "A track can be 128 bars at most." appears.
- A block of a loop without hits says "empty".

- [ ] **Step 1: Write the failing tests**

```ts
const box = (left: number, top: number) => ({ left, top, width: 100, height: 40 });
const row = [box(0, 0), box(110, 0), box(0, 50)]; // the third one is on the next line
test('where a dragged block lands', () => {
  expect([[10, 20], [90, 20], [170, 20], [300, 20], [10, 70], [300, 70], [10, -50], [10, 400]].map(([x, y]) => dropIndex(row, x, y)))
    .toEqual([0, 1, 2, 2, 2, 3, 0, 2]);
});
test('time', () => expect([trackTime(34, 95), trackTime(1, 60), trackTime(0, 95)]).toEqual(['1:26', '0:04', '0:00']));
```

And on the screen: "Build it for me" shows six blocks and one Undo takes them away; choosing a block and changing each of its settings changes the project; "Try another" changes only the number of the fill; Alt+Right moves a block and it keeps the focus; after "Remove" the focus goes to the block next to it, or to "Add a block" when none is left; "Play from here" calls `playTrack` with its id.

- [ ] **Step 2: Run** both test files. Expected: FAIL. **Step 3: Build it** and run again. Expected: PASS.
- [ ] **Step 4: Check in the browser:** build a track from a recorded loop and listen to it; drag a block with the mouse and with simulated touch, also to another line; do everything with the keyboard only; add a block in front while the track plays. Look at 360 px and 1280 px, light and dark. The pads and Record may not be lower on the screen than before.
- [ ] **Step 5: Commit** `git commit -m "Build and change the track on the screen"`

### Task 9: WAV

**Files:** Create `src/audio/strike.ts`, `src/audio/wav.ts`. Modify `src/audio/player.ts`. Test: `tests/wav.test.ts`, `tests/player.test.ts`

**Interfaces:**
- Produces:
  - `createStriker(ctx: BaseAudioContext, kit: Kit, out: AudioNode)` in `strike.ts`, with everything the player and the WAV share: loudness per drum, and a closed hi-hat that cuts off an open one. `Player` uses it, and gets its master volume of 0.8 from there too.
  - `drawTrack(kit: Kit, sound: LoopState, makeContext?: (frames: number, rate: number) => OfflineAudioContext): Promise<Float32Array>`, at 44100 Hz
  - `encodeWav(samples: Float32Array, rate: number): Uint8Array`, one channel, 16 bits

The file is the track plus 0.6 s to ring out. When the first hits are early, everything shifts by as much as the earliest one, so nothing is cut off.

- [ ] **Step 1: Write the failing tests**

```ts
test('a WAV file is what it says it is', () => {
  const file = encodeWav(new Float32Array([0, 0.5, 1, 1.4, -1, -1.4]), 44100);
  const view = new DataView(file.buffer);
  const text = (at: number) => String.fromCharCode(...file.subarray(at, at + 4));
  expect([text(0), text(8), text(12), text(36)]).toEqual(['RIFF', 'WAVE', 'fmt ', 'data']);
  expect([view.getUint32(4, true), view.getUint16(22, true), view.getUint32(24, true), view.getUint16(34, true), view.getUint32(40, true)]).toEqual([48, 1, 44100, 16, 12]);
  expect([0, 1, 2, 3, 4, 5].map(i => view.getInt16(44 + 2 * i, true))).toEqual([0, 16384, 32767, 32767, -32767, -32767]);
});
```

With a fake context that keeps a list of started sounds, as in `tests/player.test.ts`: `drawTrack` starts the same sounds with the same loudness and at the same distances as `Player` does for the same list, including the cut-off open hi-hat; with a first hit 0.01 s early it starts at 0 and all others 0.01 s later; and it asks for `Math.ceil((length + 0.6 + 0.01) * 44100)` frames.

- [ ] **Step 2: Run** `bun test tests/wav.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Take `sound` out of `Player` first and run `bun test tests/player.test.ts`: all still pass. Then write `wav.ts` and run `bun test`. Expected: PASS.
- [ ] **Step 4: Check with real sound** in Chrome: draw a loop with a kick on every beat and find the peaks in the samples. Expected: each within 1 ms of its place.
- [ ] **Step 5: Commit** `git commit -m "Draw the track to a WAV file"`

### Task 10: MIDI

**Files:** Create `src/store/midi.ts`. Test: `tests/midi.test.ts`

**Interfaces:**
- Produces: `trackMidi(o: { name: string; bpm: number; perBeat: PerBeat; track: Track }): Uint8Array`

One track (format 0), 960 ticks per beat, channel 10, with the name, the tempo and four beats in a bar. Notes: kick 36, snare 38, clap 39, closed hi-hat 42, open hi-hat 46, tom 45. Loudness is `vel * 127`, rounded, at least 1. A note lasts 60 ticks. Hits before the first beat start at tick 0. The track ends at its last bar line. `name` is written as UTF-8.

- [ ] **Step 1: Write the failing tests**, reading the file back with `readDrumMidi` from `tools/midi.ts`:

```ts
test('the same hits and timing come out', () => {
  const p = { ...projectWith(A), track: buildBlocks(projectWith(A), newId) };
  const track = trackOf(p, { exact: false });
  const { ticksPerBeat, notes } = readDrumMidi(trackMidi({ name: p.name, bpm: 95, perBeat: 4, track }));
  expect(ticksPerBeat).toBe(960);
  expect(notes).toHaveLength(track.hits.length);
  const seconds = (tick: number) => (tick / 960) * (60 / 95);
  const want = track.hits.map(h => Math.max(0, (h.slot * 60) / 95 / 4 + h.offset)).sort((a, b) => a - b);
  notes.forEach((n, i) => expect(Math.abs(seconds(n.tick) - want[i])).toBeLessThan(0.001));
});
test('an early first hit starts at zero', () => {
  const track = { bars: 1, starts: [0], hits: [{ id: 'kick/0', drum: 'kick', slot: 0, offset: -0.02, vel: 0.004 }] } as Track;
  expect(readDrumMidi(trackMidi({ name: 'é', bpm: 95, perBeat: 4, track })).notes).toEqual([{ pitch: 36, tick: 0, vel: 1 }]);
});
```

Also: triplets land on multiples of 320 ticks when exact, and the bytes of the tempo message for 95 BPM are `09 a3 1b`.

- [ ] **Step 2: Run** `bun test tests/midi.test.ts`. Expected: FAIL. **Step 3: Implement** and run again. Expected: PASS.
- [ ] **Step 4: Commit** `git commit -m "Write the track as MIDI"`

### Task 11: The export window

**Files:** Create `src/ui/ExportMenu.tsx`. Modify `src/ui/save-file.ts`, `src/ui/TrackView.tsx`, `src/ui/App.tsx`, `src/ui/main.tsx`. Test: `tests/file-name.test.ts`, `tests/track-screen.test.tsx`

**Interfaces:**
- Consumes: `trackOf`, `loopAsTrack`, `drawTrack`, `encodeWav`, `trackMidi`
- Produces: `fileName(name: string, ending?: string): string` (`ending` is `'tapbeat.json'` unless given), `saveFile(data: BlobPart, name: string, type: string): void`, and a prop `drawWav: (sound: LoopState) => Promise<Uint8Array>` on `App`, made in `main.tsx` from the kit, so that tests need no sound

The window says what it saves: "The whole track: 34 bars, 1:26." or "There is no track yet, so this saves loop A once." With "Compare with exact beat" on it adds "This saves your tidied beat, not the exact one." Two buttons: "Sound (WAV)" with "Plays everywhere.", and "MIDI" with "For music software. It has the hits, not the sounds." While the WAV is made, the button is disabled and says "Making the file...". When it fails: "The sound file could not be made. Try a shorter track." The Export button is disabled when there is nothing to save.

- [ ] **Step 1: Write the failing tests:** `fileName('Beat 1', 'wav')` is `Beat 1.wav`; the window gives the right line for a track, for no track, and with compare on; WAV hands `drawWav` the tidied hits also with compare on; a failure shows the message and gives the button back.
- [ ] **Step 2: Run** both test files. Expected: FAIL. **Step 3: Build it** and run `bun test`. Expected: PASS.
- [ ] **Step 4: Check in the browser:** save both files in Chrome and Edge. The WAV of 34 bars at 95 BPM lasts 86.5 s within 0.1 s and plays in Windows. The MIDI file read with `readDrumMidi` has as many notes as the track has hits. Time how long a WAV of 128 bars at 50 BPM takes, and write it down.
- [ ] **Step 5: Commit** `git commit -m "Save the track as WAV or MIDI"`

### Task 12: Whole-track check

**Files:** Modify `README.md`, `CLAUDE.md`, `docs/checks.md`, `HANDOFF.md`. Create `docs/decisions-track.md`

- [ ] **Step 1: Run** `bun test`, `bun run check` and `bun run build`. Expected: all pass.
- [ ] **Step 2: Play it through** with a script in Chrome and Edge, by keyboard and by simulated touch: record two loops, build the track, change it while it plays, export, reload, and open a beat that was saved before this part. No console errors and no requests to other sites. Run the older checks of the loop and of "Learn a beat" again, because the player and the session changed. At most three browsers at once, or the script itself presses keys late.
- [ ] **Step 3: Check the goal:** from a recorded loop to a playing track of over a minute at 95 BPM takes one click on "Build it for me" and one on "Play track".
- [ ] **Step 4: Write it down.** README: what the track part does, and take it out of "Not there yet". `CLAUDE.md`: the rule for `src/arrange`, that fills are only added at the end of the list, and that a hit in a track has its place in its id. `docs/checks.md`: every result, and what was not tested, such as Safari and a real tablet. `docs/decisions-track.md`: the table "Choices made here" plus what was decided on the way.
- [ ] **Step 5: Commit** `git commit -m "Document and check the track"`, then let notuff listen, and ask before merging.
