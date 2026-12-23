# Tap a beat, part 1: the loop. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A browser drum machine where you tap a loop by keyboard or touch, layer it, tidy it to your own habit, edit it, and never lose it.

**Architecture:** Pure timing code (`src/groove`) turns raw taps into notes, learns the habit and produces hits to play. Browser code around it handles sound, input, saving and the screen. Raw taps are stored and never changed; everything else is worked out from them.

**Tech Stack:** TypeScript, Bun 1.4 (tests, dev server, build), Preact 11 for the screen, Web Audio, localStorage.

**Spec:** `docs/superpowers/specs/2026-12-23-tap-a-beat-design.md`

**Scope:** Step 1 of "Order of building" in the spec. Loops B to D, blocks, fills, "Build it for me", WAV and MIDI export are part 2. That plan is written after Task 4 passes and this part works, because the spec says to fix the method first if real drummers disprove it.

## Global Constraints

- `src/groove` imports nothing outside `src/groove` and `src/types.ts`, and uses no browser API.
- Times are in seconds. `dev` and `offset`: positive is late, negative is early.
- Tempo 50 to 180. Length 2, 4 or 8 bars. `perBeat` is 4 (straight) or 3 (triplets). Always four beats in a bar.
- Default keys by physical position: Space kick, F snare, D clap, J closed hi-hat, K open hi-hat, L tom.
- Tidy starts at 0.8. Natural volume starts on.
- Raw taps are never changed or dropped by tidying, editing or a tempo change.
- Nothing leaves the device: no network calls, no fonts or scripts from other sites.
- Screen text is plain English without music terms. Works with keyboard only, and at 360 px wide. Light and dark.
- Runtime dependency: `preact` only. MIT licence.
- Bun is not on the Git Bash path on this PC: run `bun` commands in PowerShell.
- Nothing is pushed or put online without the user's yes.

## Review Focus

1. The same project open in two tabs: the second save must not overwrite the first (Task 8).
2. The same drum tapped on the same spot in two layers: one sound, not a doubled one (Task 2).
3. A tap just before the first beat or on the very last line: it belongs to beat one, not nowhere (Task 2).
4. Tempo left empty or set to nonsense: clamp it, never pass NaN to the audio clock (Task 8).
5. Sound interrupted (headphones pulled out, tablet locked): the next tap or Play brings it back (Task 5).

## File Structure

| File | Responsibility |
|---|---|
| `src/types.ts` | Shared types, listed below |
| `src/groove/shift.ts` | How far a whole pass is shifted |
| `src/groove/pass.ts` | Taps to a stored pass, passes to notes |
| `src/groove/habit.ts` | Learn the habit, describe it in words |
| `src/groove/resolve.ts` | Notes, edits and settings to playable hits |
| `src/audio/clock.ts`, `player.ts`, `sounds.ts` | Heard time, scheduling, drum sounds |
| `src/input/keys.ts`, `pads.ts` | Keyboard and touch to taps |
| `src/recorder.ts` | Count-in, one pass, cancel |
| `src/store/project.ts`, `history.ts`, `storage.ts` | Project data, undo, saving and files |
| `src/ui/*.tsx`, `src/style.css`, `index.html` | The screen |
| `tests/players.ts` | Simulated players with a known habit |
| `tools/drummers.ts` | The check against real drummers |

**Shared types (`src/types.ts`, created in Task 1, used everywhere):**

```ts
export type DrumId = 'kick' | 'snare' | 'clap' | 'hat' | 'openhat' | 'tom';
export type PerBeat = 4 | 3;
export type Bars = 2 | 4 | 8;
/** t: seconds from the first beat of the pass. vel is absent when the input can't measure it. */
export interface Tap { drum: DrumId; t: number; vel?: number }
export interface Pass { id: string; bpm: number; taps: Tap[]; shift: number; shiftFrom: 'kick' | 'remembered' | 'self' }
/** hit: id of a tap (`${pass.id}:${index}`) or of an added hit. */
export type Edit =
  | { kind: 'delete'; hit: string }
  | { kind: 'move'; hit: string; slot: number }
  | { kind: 'vel'; hit: string; vel: number }
  | { kind: 'add'; id: string; drum: DrumId; slot: number; vel: number };
export interface Loop { id: 'A' | 'B' | 'C' | 'D'; bars: Bars; passes: Pass[]; edits: Edit[] }
export interface Project {
  version: 1; id: string; name: string; bpm: number; perBeat: PerBeat;
  tidy: number; naturalVolume: boolean; loops: Loop[]; savedAt: number;
}
export interface Note { id: string; drum: DrumId; slot: number; dev: number; vel?: number; feel: number; bpm: number }
export interface PlayHit { id: string; drum: DrumId; slot: number; offset: number; vel: number }
```

---

### Task 1: Repository and shift finder

**Files:**
- Create: `C:\Projects\tap-a-beat\` with `package.json`, `tsconfig.json`, `.gitignore`, `LICENSE`, `CLAUDE.md`, `HANDOFF.md`, `src/types.ts`, `src/groove/shift.ts`
- Copy in: the spec to `docs/superpowers/specs/2026-12-23-tap-a-beat-design.md`, this plan to `docs/superpowers/plans/`, `tap-test/groove.js` and `tap-test/groove-check.js` to `docs/prototype/`
- Test: `tests/shift.test.ts`

**Interfaces:**
- Produces: `findShift(times: number[], beat: number, perBeat: PerBeat): number`, `median(xs: number[]): number`

- [ ] **Step 1: Set up the repository.** `git init`. `CLAUDE.md` says what the project is, the commands `bun test`, `bun run dev`, `bun run check`, `bun run build`, and the `src/groove` import rule, then ends with the text of `C:\Projects\_sjablonen\CLAUDE-sectie.en.md`. `HANDOFF.md` is a copy of `HANDOFF.en.md` from the same folder. Scripts: `dev` = `bun ./index.html`, `check` = `tsc --noEmit`, `build` = `bun build ./index.html --outdir=dist --minify`. TypeScript strict, `jsx: react-jsx`, `jsxImportSource: preact`. Ignore `node_modules`, `dist`, `data`.
- [ ] **Step 2: Write the failing tests**

```ts
const beat = 60 / 95, step = beat / 4;
const backbeat = [0, 2, 4, 6, 8, 10, 12, 14].map(s => s * step);
for (const late of [-0.1, -0.04, 0, 0.07, 0.12])
  test(`finds a shift of ${late}`, () => expect(findShift(backbeat.map(t => t + late), beat, 4)).toBeCloseTo(late, 2));
test('triplets', () => expect(findShift([0, 2, 3, 5, 6, 8].map(s => s * beat / 3 + 0.05), beat, 3)).toBeCloseTo(0.05, 2));
test('nothing tapped', () => expect(findShift([], beat, 4)).toBe(0));
```

- [ ] **Step 3: Run** `bun test tests/shift.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 4: Implement** by porting `findShift` and `median` from `docs/prototype/groove.js` unchanged in method (search within 0.95 of a quarter beat, 1 ms steps, same weights).
- [ ] **Step 5: Run** the test and `bun run check`. Expected: PASS, no type errors.
- [ ] **Step 6: Commit** `git commit -m "Set up project and shift finder"`

### Task 2: Taps to notes

**Files:** Create `src/groove/pass.ts`. Test: `tests/pass.test.ts`

**Interfaces:**
- Consumes: `findShift`, `median`
- Produces: `makePass(id: string, taps: Tap[], o: { bpm: number; perBeat: PerBeat; remembered?: number }): Pass`, `loopNotes(loop: Loop, perBeat: PerBeat): Note[]` (every `feel` is 0 here), `totalSlots(bars: Bars, perBeat: PerBeat): number`

Rules: with two or more kicks, `shift` is `findShift` plus the median kick deviation, `shiftFrom: 'kick'`. Otherwise `remembered` if given. Otherwise centred on all taps, `'self'`. `dev = t - shift - slot * step`, with `step` from the pass's own `bpm`. `loopNotes` applies `delete`, `move` and `vel` edits in order (a moved hit keeps its `dev`) and leaves `add` edits to `resolveLoop` in Task 5. When two passes, or an edit, put the same drum on the same slot, the newest one replaces the older. Two taps of one drum on one slot within a single pass are both kept.

- [ ] **Step 1: Write the failing tests.** Build taps with a small helper `taps(drum, slots, late)` at 95 BPM.

```ts
test('kick is the reference', () => {
  const p = makePass('p1', [...taps('kick', [0, 8, 16, 24], 0.06), ...taps('snare', [4, 12, 20, 28], 0.08)], { bpm: 95, perBeat: 4 });
  expect(p.shiftFrom).toBe('kick'); expect(p.shift).toBeCloseTo(0.06, 2);
  expect(loopNotes(loop(2, [p]), 4).find(n => n.drum === 'snare')!.dev).toBeCloseTo(0.02, 3);
});
test('a snare layer keeps its lateness through the remembered shift', () => {
  const p = makePass('p2', taps('snare', [4, 12, 20, 28], 0.08), { bpm: 95, perBeat: 4, remembered: 0.06 });
  expect(p.shiftFrom).toBe('remembered'); expect(loopNotes(loop(2, [p]), 4)[0].dev).toBeCloseTo(0.02, 3);
});
test('no kick and nothing remembered: centred on itself', () => { /* same taps, no remembered */ expect(p.shiftFrom).toBe('self'); expect(dev).toBeCloseTo(0, 3); });
test('early tap on beat one stays on slot 0', () => { /* kick at -0.03, others exact */ expect(note.slot).toBe(0); expect(note.dev).toBeCloseTo(-0.03, 2); });
test('tap on the last line becomes beat one, unless that drum is already there', () => { /* 32 -> slot 0; with a kick on 0 as well: only one kick on slot 0 */ });
test('same drum on the same spot in two passes: the later pass wins', () => { expect(notes.filter(n => n.drum === 'hat' && n.slot === 4).map(n => n.id)).toEqual(['p2:0']); });
test('passes at different tempos land on the same slots', () => { /* pass 1 at 80, pass 2 at 120, same slots */ });
test('a hit moved onto an occupied place replaces it', () => { /* one snare left on that slot, with the moved id */ });
test('delete, move and vel edits', () => { /* deleted id absent; moved id has new slot and old dev; vel replaced */ });
```

- [ ] **Step 2: Run** `bun test tests/pass.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the three functions.
- [ ] **Step 4: Run** again. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Turn taps and layers into notes"`

### Task 3: Learn the habit

**Files:** Create `src/groove/habit.ts`, `tests/players.ts`. Test: `tests/habit.test.ts`

**Interfaces:**
- Consumes: `loopNotes`, `makePass`
- Produces:
  - `interface Habit { drum: Map<string, number>; inBeat: Map<string, number>; inBar: Map<string, number>; wobble: number }`
  - `learnHabit(notes: Note[], perBeat: PerBeat): Habit`
  - `feelAt(h: Habit, drum: DrumId, slot: number, perBeat: PerBeat): number` (sum of the three levels, 0 where unknown)
  - `analyseLoop(loop: Loop, perBeat: PerBeat): { notes: Note[]; habit: Habit }` with `feel` filled in
  - `tidyDev(n: Note, tidy: number): number` = `feel + (1 - tidy) * (dev - feel)`
  - `describeHabit(notes: Note[], drum: DrumId, hasReference: boolean): string`
  - `tests/players.ts`: `simulate(o: SimulateOptions)` with `SimulateOptions = { pattern: 'backbeat' | 'sparse' | 'sync16'; feel: 'laidback' | 'pushed' | 'none'; bars: Bars; bpm: number; noise: number; delay: number; seed: number }`, returning `{ taps: Tap[]; truth(drum: DrumId, slot: number): number }` and `rmsError(pairs: [got: number, want: number][]): number` in ms, after removing the average difference; `averageErrors(o: Omit<SimulateOptions, 'seed'>, runs: number): { asPlayed: number; exactGrid: number; tidy80: number; onlyHabit: number }`, the average `rmsError` over seeds 1 to `runs`

- [ ] **Step 1: Port** the patterns, feels, 6% slips of 40 ms and seeded random numbers from `docs/prototype/groove-check.js` into `tests/players.ts`.
- [ ] **Step 2: Write the failing tests**

```ts
for (const bars of [4, 8] as const) for (const noise of [0.015, 0.025]) for (const pattern of PATTERNS) {
  test(`laid-back habit beats the exact grid: ${pattern}, ${bars} bars, ${noise}`, () => {
    const r = averageErrors({ pattern, feel: 'laidback', bars, noise, bpm: 95, delay: 0.07 }, 300);
    expect(r.onlyHabit).toBeLessThan(r.exactGrid);
  });
  test(`no habit is invented: ${pattern}, ${bars} bars, ${noise}`, () =>
    expect(averageErrors({ pattern, feel: 'none', bars, noise, bpm: 95, delay: 0.07 }, 300).onlyHabit).toBeLessThanOrEqual(6.5));
}
test('28 ms late snare is measured within 3 ms', () => { /* exact taps, snare +0.028 */ expect(Math.abs(snareFeelMs - 28)).toBeLessThanOrEqual(3); });
test('tidy 0 is as played, 1 is only the habit', () => { expect(tidyDev(n, 0)).toBe(n.dev); expect(tidyDev(n, 1)).toBe(n.feel); });
test('words', () => {
  expect(describeHabit(lateSnare, 'snare', true)).toBe('usually about 20 ms late next to your kick');
  expect(describeHabit(steadyHat, 'hat', true)).toBe('right on time');
  expect(describeHabit(lateSnare, 'snare', false)).toBe('record a kick to see your habit');
  expect(describeHabit(twoHits, 'tom', true)).toBe('too few hits to tell');
});
```

- [ ] **Step 3: Run** `bun test tests/habit.test.ts`. Expected: FAIL.
- [ ] **Step 4: Implement** by porting `steadyMean`, `LEVELS` and `addFeel` from the prototype. Same values: usual habit 15, 8 and 3 ms; clip at 1.5 times the wobble; wobble at least 4 ms, 20 ms when nothing repeats. Words: under 4 ms is "right on time" ("steady" for the kick), fewer than 3 hits is "too few hits to tell", hits more than 25 ms from the habit add ", 1 slip" or ", N slips".
- [ ] **Step 5: Run** again. Expected: PASS.
- [ ] **Step 6: Commit** `git commit -m "Learn and describe the player's habit"`

### Task 4: Check against real drummers (gate)

**Files:** Create `tools/midi.ts`, `tools/drummers.ts`, `docs/real-drummers.md`. Test: `tests/midi.test.ts`

**Interfaces:**
- Consumes: `analyseLoop`, `makePass`, `tidyDev`, `rmsError`
- Produces: `readDrumMidi(bytes: Uint8Array): { ticksPerBeat: number; notes: { pitch: number; tick: number; vel: number }[] }`

- [ ] **Step 1: Ask the user** for a yes to download `groove-v1.0.0-midionly.zip` (3.1 MB, Google, CC BY 4.0) from `storage.googleapis.com/magentadata/datasets/groove/` into `data/groove/`, which Git ignores. Don't continue this task without it.
- [ ] **Step 2: Write a failing test** for `readDrumMidi` on a hand-made byte array: one track, 480 ticks per beat, a kick (36) at tick 0 and a snare (38) at tick 500, the second using running status, plus one note-on with velocity 0 that must be ignored.
- [ ] **Step 3: Implement** the reader (note-on events only) and run the test. Expected: PASS.
- [ ] **Step 4: Write `tools/drummers.ts`.** From `info.csv`, take rows with `beat_type` beat and `time_signature` 4-4, leaving out styles that contain jazz, swing or shuffle. Use the first 8 full bars, and separately the first 4. Pitches: 36 kick; 37, 38, 40 snare; 42, 22, 44, 51, 53, 59 hat; 26, 46 open hat; 43, 45, 47, 48, 50, 58 tom; ignore the rest. Add noise of 15 ms and 6% slips of 40 ms with a fixed seed. Compare "only my habit", "80%" and "exact grid" with the drummer's original timing using `rmsError`.
- [ ] **Step 5: Run** `bun tools/drummers.ts` and write the table to `docs/real-drummers.md`: number of performances, average error for each version, and the share of performances where the habit wins, for 4 and 8 bars. Credit the dataset there.
- [ ] **Step 6: Gate.** Pass means: with 8 bars, the average error of "only my habit" is lower than that of the exact grid. If it isn't, stop, show the user the table and agree on a better method before Task 5.
- [ ] **Step 7: Commit** `git commit -m "Check tidying against real drummers"`

### Task 5: Playable hits, sound and player

**Files:** Create `src/groove/resolve.ts`, `src/audio/clock.ts`, `src/audio/player.ts`, `src/audio/sounds.ts`. Test: `tests/resolve.test.ts`, `tests/player.test.ts`

**Interfaces:**
- Consumes: `analyseLoop`, `feelAt`, `tidyDev`
- Produces:
  - `resolveLoop(loop: Loop, o: { bpm: number; perBeat: PerBeat; tidy: number; exact: boolean; naturalVolume: boolean }): PlayHit[]`
  - `heardAt(ctx: ClockSource, perfMs: number, nowMs: number): number` and `soundDelayMs(ctx: ClockSource): number`, where `ClockSource` is the part of `AudioContext` they use
  - `ensureRunning(ctx: Pick<AudioContext, 'state' | 'resume'>): Promise<void>`
  - `dueHits(hits: PlayHit[], o: { step: number; length: number; start: number; from: number; to: number }, done: Set<string>): { key: string; at: number; hit: PlayHit }[]`
  - `makeKit(): Promise<Record<DrumId | 'click' | 'clickhi', AudioBuffer>>`
  - `class Player { constructor(ctx: AudioContext, kit); hit(drum: DrumId, vel: number): void; click(at: number, strong: boolean): void; loop(get: () => { hits: PlayHit[]; step: number; length: number }, start: number): void; stop(): void }`

- [ ] **Step 1: Write the failing tests**

```ts
test('an added hit on an occupied place replaces it', () => { /* one kick left on that slot */ });
test('exact puts every hit on the grid', () => expect(resolveLoop(l, { ...o, exact: true }).every(h => h.offset === 0)).toBe(true));
test('added hit gets the habit of its drum and place', () => expect(added.offset).toBeCloseTo(0.02, 2));
test('a faster tempo limits early and late to a third of a step', () => {
  // 45 ms late at 60 BPM, played at 180 BPM, where a step is 83.3 ms
  expect(resolveLoop(l60, { ...o, bpm: 180, tidy: 0 })[0].offset).toBeCloseTo(0.0278, 3);
});
test('at the recorded tempo nothing is limited', () => expect(resolveLoop(l60, { ...o, bpm: 60, tidy: 0 })[0].offset).toBeCloseTo(0.045, 3));
test('natural volume only touches taps without a measured loudness', () => {
  expect(vel('hat', 0)).toBeCloseTo(0.75); expect(vel('hat', 2)).toBeCloseTo(0.6); expect(vel('hat', 1)).toBeCloseTo(0.49, 2);
  expect(velOfAccent).toBe(1); expect(velOfTouch).toBe(0.63);
});
test('each hit is due once per round, also when its offset changes while playing', () => { /* step dueHits in 25 ms ticks with 120 ms lookahead over 3 rounds, change tidy halfway: hits.length * 3 results */ });
test('an early hit on slot 0 is due before the loop starts', () => { /* offset -0.02 -> at = start - 0.02 */ });
test('an empty loop plays nothing and does not fail', () => expect(dueHits([], w, new Set())).toEqual([]));
for (const state of ['suspended', 'interrupted']) test(`sound comes back from ${state}`, async () => { await ensureRunning(fake(state)); expect(resumed).toBe(1); });
test('heard time uses the output timestamp, and falls back when it is nonsense', () => { /* contextTime 2, performanceTime 1000, tap at 1100 -> 2.1; performanceTime 0 -> currentTime - delay */ });
```

- [ ] **Step 2: Run** both test files. Expected: FAIL.
- [ ] **Step 3: Implement.** Natural volume: 0.75 on the beat, times 0.8 halfway, 0.65 on other places, 0.75 on triplet places. The tempo limit applies only when `bpm` is higher than the note's own `bpm`. Port the sound recipes and `heard` from `tap-test/index.html` (copy it to `docs/prototype/` too). No compressor on the output, because it adds delay.
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Play tidied loops with sound"`

### Task 6: Keyboard and touch

**Files:** Create `src/input/keys.ts`, `src/input/pads.ts`. Test: `tests/input.test.ts` (with `@happy-dom/global-registrator`)

**Interfaces:**
- Produces:
  - `type OnTap = (drum: DrumId, vel: number | undefined, perfMs: number) => void`
  - `type KeyMap = Record<DrumId, string>` (values are `KeyboardEvent.code`), `defaultKeys: KeyMap`
  - `rebind(map: KeyMap, drum: DrumId, code: string): KeyMap | null`: swaps when the key is taken, `null` for Enter, Escape, Tab and the arrow keys
  - `attachKeys(target: EventTarget, getMap: () => KeyMap, onTap: OnTap): () => void`
  - `attachPads(root: HTMLElement, onTap: OnTap): () => void` for buttons with `data-drum`

- [ ] **Step 1: Write the failing tests:** Space gives `('kick', undefined, e.timeStamp)`; Shift+F gives `vel` 1; a held key (`repeat`) taps once; Ctrl, Alt or Meta combinations do nothing; keys typed in a number field, select or text field do nothing; Space on a button reached by keyboard activates the button and doesn't drum; `rebind` swaps and refuses reserved keys; a touch in the middle of a pad gives 1 and at the corner 0.5; a mouse click on a pad gives `undefined`; two fingers on two pads give two taps.
- [ ] **Step 2: Run** `bun test tests/input.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement,** using `pointerdown` for pads and `e.timeStamp` as the moment of the tap.
- [ ] **Step 4: Run** again. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Tap with keyboard and touch"`

### Task 7: Record a pass

**Files:** Create `src/recorder.ts`. Test: `tests/recorder.test.ts`

**Interfaces:**
- Consumes: `Tap`, `OnTap` values from Task 6
- Produces: `createRecorder(o: { now(): number; heardAt(perfMs: number): number; delay(): number; onStatus(s: RecStatus): void; onDone(taps: Tap[]): void; onStopped(why: 'cancelled' | 'hidden' | 'too-few'): void })` returning `{ start(o: { bpm: number; bars: Bars; first: boolean }): number; tap(drum: DrumId, vel: number | undefined, perfMs: number): void; tick(): void; cancel(why: 'cancelled' | 'hidden'): void }`, and `type RecStatus = { state: 'idle' } | { state: 'countin'; left: number } | { state: 'recording'; bar: number; beat: number }`

- [ ] **Step 1: Write the failing tests** with a fake clock: `start` returns first beat = now + 0.2 s + 4 beats; the status counts 4, 3, 2, 1 and then bar 1 beat 1; taps from 0.3 s before the first beat to 0.2 s after the end are kept and others ignored; `onDone` fires once, 0.25 s plus the sound delay after the end; a first pass with 2 taps gives `too-few`; a later layer with 1 tap gives `onDone`; `cancel('hidden')` during recording gives `onStopped('hidden')` and no `onDone`.
- [ ] **Step 2: Run** `bun test tests/recorder.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** No timers inside: the caller calls `tick()`.
- [ ] **Step 4: Run** again. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Record passes with a count-in"`

### Task 8: Projects, undo and saving

**Files:** Create `src/store/project.ts`, `src/store/history.ts`, `src/store/storage.ts`. Test: `tests/store.test.ts`

**Interfaces:**
- Produces:
  - `newProject(now: number): Project` (95 BPM, straight, loop A of 4 bars, name "Beat 1"), `clampBpm(input: unknown, fallback: number): number`
  - `addPass(p: Project, loopId: Loop['id'], pass: Pass): Project`, `addEdit(p, loopId, edit: Edit): Project`, `setBars(p, loopId, bars: Bars): Project`, `setFeel(p, perBeat: PerBeat): Project`. All return a new object. `setBars` returns the same project once the loop has a pass, `setFeel` once any loop has one.
  - `createHistory<T>(first: T): { get(): T; push(v: T): void; undo(): T; redo(): T; canUndo(): boolean; canRedo(): boolean }`, 200 steps
  - `saveProject(p: Project, lastSeen: number | null, now: number, s?: Storage): { ok: true; project: Project; copied: boolean } | { ok: false }`
  - `loadProject(id: string, s?: Storage): Project | null`, `listProjects(s?: Storage): { id: string; name: string; savedAt: number }[]`, `deleteProject(id: string, s?: Storage): void`
  - `toFile(p: Project): string`, `fromFile(text: string): { ok: true; project: Project } | { ok: false; why: 'newer' | 'broken' }`
  - `interface Settings { keys: KeyMap; keyNames: Record<string, string>; quietPads: boolean; clickInPlayback: boolean; lastShift: number | null; openProject: string | null }`, `loadSettings()`, `saveSettings(s: Settings)`. `keyNames` holds the letter shown for a key, taken from what the user typed when setting it, so AZERTY keyboards show the right one

- [ ] **Step 1: Write the failing tests**

```ts
test.each([['', 95], ['abc', 95], [NaN, 95], [9999, 180], [1, 50], ['120', 120]])('tempo %p becomes %p', (i, o) => expect(clampBpm(i, 95)).toBe(o));
test('two tabs: the second save becomes a copy', () => {
  // both opened at savedAt 100; the first saves at 200, the second at 300 with lastSeen 100
  expect(second).toMatchObject({ ok: true, copied: true }); expect(second.project.name).toBe('Beat 1 (copy)');
  expect(loadProject(first.project.id, s)!.savedAt).toBe(200);
});
test('storage full or blocked', () => expect(saveProject(p, null, 1, throwingStorage)).toEqual({ ok: false }));
test('file round trip is identical', () => expect(fromFile(toFile(p))).toEqual({ ok: true, project: p }));
test('newer and broken files', () => { expect(fromFile('{"version":2}')).toEqual({ ok: false, why: 'newer' }); expect(fromFile('nope').ok).toBe(false); expect(fromFile('{"version":1}')).toEqual({ ok: false, why: 'broken' }); });
test('undo and redo a pass, and a new change clears redo', () => { /* push three, undo twice, push one: canRedo() false */ });
test('length and feel are fixed after the first pass', () => { expect(setBars(withPass, 'A', 8)).toBe(withPass); expect(setFeel(withPass, 3)).toBe(withPass); });
```

- [ ] **Step 2: Run** `bun test tests/store.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** One localStorage key per project (`tap:project:<id>`) and one for settings (`tap:settings`). localStorage because it saves at once, so closing the page can't lose a finished pass. `fromFile` checks every field the types name before accepting a file.
- [ ] **Step 4: Run** again. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Keep projects safe: undo, saving, files"`

### Task 9: The main screen

**Files:** Create `index.html`, `src/style.css`, `src/ui/main.tsx`, `src/ui/App.tsx`, `src/ui/Transport.tsx`, `src/ui/Pads.tsx`, `src/ui/TidyPanel.tsx`, `src/ui/session.ts`. Test: `tests/session.test.ts`

**Interfaces:**
- Consumes: everything above
- Produces: `createSession(o: { ctx; player; storage; now })` in `session.ts`: joins recorder, player, history and saving, without screen code. Methods `record()`, `play()`, `stop()`, `tap(...)`, `change(fn: (p: Project) => Project)`, `undo()`, `redo()`, `state(): SessionState`, `subscribe(fn: () => void): () => void`. `SessionState` holds the project, mode (`'idle' | 'playing' | 'recording'`), status text, `exact`, `canUndo`, `canRedo` and `saveFailed`.

- [ ] **Step 1: Write the failing tests** with a fake player and clock: a finished pass is added, saved and starts playing; a second Record plays the loop while recording and adds a layer; undo after two passes leaves the first; a pass with two kicks updates `lastShift` in the settings, and the next pass without a kick uses it; a failed save sets `saveFailed` and keeps the project in memory; a hidden tab while recording ends with the text "Recording stopped because you left the page. Your earlier passes are safe."; with quiet pads on, a tap makes no sound but is recorded.
- [ ] **Step 2: Run** `bun test tests/session.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `session.ts`** and run again. Expected: PASS.
- [ ] **Step 4: Build the screen** in the look of the test page (reuse its CSS colours and pads, with a system font instead of the web font). Top row: Record, Play, Tempo with a Tap button (average of the last 4 taps), Length, Feel, Click, Undo, Redo. Below: pads, the slider "As played" to "Only my habit", the "Compare with exact beat" switch, and one line per drum from `describeHabit`. Keys: Enter record, Escape stop, Ctrl+Z and Ctrl+Y undo and redo. When Length or Feel is fixed, it is disabled with the reason next to it.
- [ ] **Step 5: Check in the browser** with `bun run dev`: record by keyboard, add a layer, move the slider while playing, undo. Repeat the scripted beat from the test page (31 hits, snare 28 ms late). Expected: 31 hits, snare measured at 25 to 31 ms, no console errors. Look at it at 360 px and 1024 px, light and dark.
- [ ] **Step 6: Commit** `git commit -m "Add the main screen"`

### Task 10: Fix hits by hand

**Files:** Create `src/ui/LoopGrid.tsx`, `src/ui/gridKeys.ts`. Test: `tests/grid.test.ts`

**Interfaces:**
- Consumes: `addEdit`, `resolveLoop`, session `change`
- Produces: `gridAction(e: { key: string; altKey: boolean }, at: { drum: DrumId; slot: number; hit?: PlayHit }, total: number): Edit | { focus: { drum: DrumId; slot: number } } | null`

- [ ] **Step 1: Write the failing tests** for `gridAction`: arrows move the focus and stop at the edges; Enter on an empty place adds a hit with `vel` 0.75; Delete and Backspace remove a hit; Alt+Left and Alt+Right move it one place and wrap around the loop; + and - change loudness by 0.1 between 0.1 and 1; other keys return `null`.
- [ ] **Step 2: Run** `bun test tests/grid.test.ts`. Expected: FAIL. **Step 3: Implement** and run again. Expected: PASS.
- [ ] **Step 4: Build `LoopGrid`:** one row per drum, one column per place, bar lines, a marker for the place now playing, and dot size for loudness. Clicking an empty place adds a hit. Clicking a hit opens a small menu: Earlier place, Later place, Louder, Softer, Remove. The grid scrolls sideways inside its own box on narrow screens. Every place has a label such as "Snare, bar 1, beat 2".
- [ ] **Step 5: Check in the browser:** add, move and remove by mouse, by touch size (360 px) and by keyboard only; undo each; move the tidy slider and see that the edits stay.
- [ ] **Step 6: Commit** `git commit -m "Edit hits by hand"`

### Task 11: Projects and settings

**Files:** Create `src/ui/ProjectMenu.tsx`, `src/ui/Settings.tsx`; modify `src/ui/App.tsx`, `src/ui/session.ts`. Test: extend `tests/session.test.ts`

**Interfaces:**
- Consumes: storage functions and `rebind`
- Produces: session methods `openProject(id)`, `newProject()`, `renameProject(name)`, `copyProject()`, `deleteProject(id)`, `openFile(text): { ok: boolean; message?: string }`

- [ ] **Step 1: Write the failing tests:** opening a newer file returns the message "This file was made with a newer version of Tap a beat." and leaves the open project unchanged; a broken file returns "This file can't be read. Nothing was changed."; a copied save shows "This beat was also changed in another tab, so your version is saved as a copy."; deleting the open project opens the newest other one, or a new one; `openProject` during a recording cancels the recording first.
- [ ] **Step 2: Run, implement, run again.** Expected: FAIL, then PASS.
- [ ] **Step 3: Build the menu and settings.** Menu: list, open, rename, copy, delete with a question inside the page, "Save to file" (`<name>.tapbeat.json`) and "Open file". Settings: change a key by pressing it, "Quiet pads", "Natural volume", and the sound delay with the advice on Bluetooth from the test page. When saving fails, a banner stays visible: "Your browser won't save this beat. Use Save to file to keep it." Call `navigator.storage.persist()` after the first pass, and show the reminder to save finished beats to a file.
- [ ] **Step 4: Check in the browser:** reload in the middle of a project; two tabs on the same project; save to a file, delete the project, open the file; change a key and use it.
- [ ] **Step 5: Commit** `git commit -m "Manage projects and settings"`

### Task 12: Whole-loop check

**Files:** Create `README.md`, `docs/checks.md`; modify `HANDOFF.md`

- [ ] **Step 1: Run** `bun test`, `bun run check` and `bun run build`. Expected: all pass. Then confirm that `src/groove` imports only from itself and `src/types.ts`, and that the built page makes no requests to other sites.
- [ ] **Step 2: Try it by hand** and write each result in `docs/checks.md`: Chrome, Edge and Firefox on this PC; Safari and a real tablet with the user; keyboard only; Windows zoom at 200%. Mark what could not be tested as not tested.
- [ ] **Step 3: Time it:** from opening the page to a tidied loop, as a first-time user. The spec's goal is under two minutes.
- [ ] **Step 4: Write `README.md`:** what it is, how to run it, how tidying works in five sentences, what isn't there yet, credit for the Groove MIDI Dataset.
- [ ] **Step 5: Commit** `git commit -m "Document and check the loop"`, then show the user and plan part 2, the track.
