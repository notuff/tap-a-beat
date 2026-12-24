import { type Track, trackOf } from '../arrange/track.ts';
import { type ClockSource, ensureRunning, heardAt, soundDelayMs } from '../audio/clock.ts';
import type { LoopState, Player } from '../audio/player.ts';
import { addReference, makePass } from '../groove/pass.ts';
import { PLAIN_VEL, resolveLoop } from '../groove/resolve.ts';
import { createRecorder, type RecStatus, type StopReason } from '../recorder.ts';
import { createHistory } from '../store/history.ts';
import { newId, newProject } from '../store/project.ts';
import {
  deleteProject, fromFile, listProjects, loadProject, loadSettings, saveProject, saveSettings, type Settings,
} from '../store/storage.ts';
import { addLoop, removeLoop } from '../store/track.ts';
import type { DrumId, Loop, LoopId, PlayHit, Project, Tap } from '../types.ts';

export interface SessionState {
  project: Project;
  /** The loop on screen. */
  loop: Loop;
  /** What that loop plays right now. */
  hits: PlayHit[];
  /** 'playing' is the loop on screen, 'track' is the whole track. */
  mode: 'idle' | 'playing' | 'track' | 'recording';
  status: string;
  exact: boolean;
  canUndo: boolean;
  canRedo: boolean;
  saveFailed: boolean;
  settings: Settings;
}

export interface Session {
  state(): SessionState;
  subscribe(fn: () => void): () => void;
  /** Starts a pass, or cancels the one that is running. */
  record(): Promise<void>;
  play(): Promise<void>;
  /** All blocks, as one list of hits. */
  track(): Track;
  /** Plays the track once, from the block with this id or from the start. */
  playTrack(from?: string): Promise<void>;
  stop(): void;
  tap(drum: DrumId, vel: number | undefined, perfMs: number): void;
  /** Turns the sound on, if the browser had it off. */
  wake(): void;
  /** Changes with the same `name` in a row are undone together. */
  change(fn: (p: Project) => Project, name?: string): void;
  undo(): void;
  redo(): void;
  showLoop(id: LoopId): void;
  /** Adds an empty loop, as long as the one on screen, and shows it. */
  addLoop(): void;
  removeLoop(id: LoopId): void;
  setExact(exact: boolean): void;
  setSettings(patch: Partial<Settings>): void;
  newProject(): void;
  openProject(id: string): void;
  renameProject(name: string): void;
  copyProject(): void;
  deleteProject(id: string): void;
  /** Opens the text of a saved file. When it can't, nothing changes and `message` says why. */
  openFile(text: string): { ok: boolean; message?: string };
  pageHidden(): void;
  /** Milliseconds between a tap and its sound, as the browser reports it. Null while the sound is off. */
  soundDelay(): number | null;
  /** Where you are now in the loop or the track that plays, from 0 to 1. Null when nothing plays. */
  placeNow(): number | null;
  /** Moves a recording along. A timer calls this while recording. */
  tick(): void;
}

/** What to do first when there is no track to hear yet. */
export const TRACK_HINTS = {
  noLoop: 'Record a loop first.',
  empty: 'Nothing in the track yet. Press Build it for me, or add a block.',
  silent: 'The blocks in your track are still empty. Record a loop first.',
};

/** A track in seconds, as the player and the WAV need it. */
export const soundOf = ({ hits, bars }: Track, { bpm, perBeat }: Project): LoopState =>
  ({ hits, step: 60 / bpm / perBeat, length: (bars * 4 * 60) / bpm });

const TICK_MS = 30;
const PLAY_LEAD_IN = 0.15;

/** Joins the recorder, the player, undo and saving. Knows nothing about the screen. */
export function createSession(o: {
  ctx: ClockSource & Pick<AudioContext, 'state' | 'resume'>;
  player: Pick<Player, 'hit' | 'click' | 'loop' | 'stop' | 'placeAt'>;
  storage?: Storage;
  /** Wall clock in ms, for the time of saving. */
  now(): number;
}): Session {
  const { ctx, player, storage } = o;
  let settings = loadSettings(storage);

  /** "Beat 1", or the first number that is free. */
  const emptyProject = (): Project => {
    const taken = new Set(listProjects(storage).map(p => p.name));
    let n = 1;
    while (taken.has(`Beat ${n}`)) n++;
    return newProject(o.now(), `Beat ${n}`);
  };

  const stored = settings.openProject ? loadProject(settings.openProject, storage) : null;
  const opened = stored ?? emptyProject();

  // Undo is about the beat. Its name and where it is saved are not part of that.
  let file = { id: opened.id, name: opened.name, savedAt: opened.savedAt };
  /** When this project was last saved or opened here, to notice changes from another tab. */
  let lastSeen = stored ? stored.savedAt : null;
  let history = createHistory(opened);

  /** The loop on screen. Not part of undo. */
  let shown: LoopId = opened.loops[0].id;
  let mode: SessionState['mode'] = 'idle';
  let status = '';
  let exact = false;
  let saveFailed = false;
  /** True while recording on top of a loop that already has hits, and plays along. */
  let layering = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  /** Goes up with every start and stop, so that a slow start notices it was overtaken. */
  let turn = 0;

  const listeners = new Set<() => void>();
  let snapshot: SessionState | null = null;
  let worked: { from: Project; exact: boolean; track: Track } | null = null;

  const state = (): SessionState => {
    if (snapshot) return snapshot;
    const project = { ...history.get(), ...file };
    const loop = project.loops.find(l => l.id === shown) ?? project.loops[0];
    const hits = resolveLoop(loop, { ...project, exact });
    const canChange = mode !== 'recording';
    snapshot = {
      project, loop, hits, mode, status, exact, saveFailed, settings,
      canUndo: canChange && history.canUndo(),
      canRedo: canChange && history.canRedo(),
    };
    return snapshot;
  };

  const notify = () => {
    snapshot = null;
    for (const listener of [...listeners]) listener();
  };

  /** Working out a long track takes a moment, so it is kept until the beat changes. */
  const track = (): Track => {
    const from = history.get();
    if (worked?.from !== from || worked.exact !== exact) worked = { from, exact, track: trackOf(from, { exact }) };
    return worked.track;
  };

  const loopState = (): LoopState => {
    const { project, loop, hits } = state();
    const beat = 60 / project.bpm;
    const beats = loop.bars * 4;
    const withClick = mode === 'playing' && settings.clickInPlayback;
    return { hits, step: beat / project.perBeat, length: beats * beat, ...(withClick && { clickBeats: beats }) };
  };

  /** The track from some bar on: what comes before may not sound while it waits to start. */
  const trackState = (firstBar: number): LoopState => {
    const project = history.get();
    const sound = soundOf(track(), project);
    const first = firstBar * 4 * project.perBeat;
    return first ? { ...sound, hits: sound.hits.filter(hit => hit.slot >= first) } : sound;
  };

  const storeSettings = (patch: Partial<Settings>) => {
    settings = { ...settings, ...patch };
    saveSettings(settings, storage);
  };

  const save = () => {
    const result = saveProject({ ...history.get(), ...file }, lastSeen, o.now(), storage);
    saveFailed = !result.ok;
    if (!result.ok) return;
    const { id, name, savedAt } = result.project;
    file = { id, name, savedAt };
    lastSeen = savedAt;
    if (settings.openProject !== id) storeSettings({ openProject: id });
    if (result.copied) status = 'This beat was also changed in another tab, so your version is saved as a copy.';
  };

  const halt = () => {
    turn++;
    clearInterval(timer);
    player.stop();
    mode = 'idle';
  };

  /** Puts another project on screen. `seen` is when it was saved, or null when it is not saved yet. */
  const begin = (project: Project, seen: number | null) => {
    if (mode === 'recording') recorder.cancel('cancelled');
    halt();
    file = { id: project.id, name: project.name, savedAt: project.savedAt };
    lastSeen = seen;
    history = createHistory(project);
    shown = project.loops[0].id;
    exact = false;
    saveFailed = false;
    status = '';
    storeSettings({ openProject: seen === null ? null : project.id });
  };

  const beginNew = () => begin(emptyProject(), null);

  const startPlaying = () => {
    mode = 'playing';
    snapshot = null;
    player.loop(loopState, ctx.currentTime + PLAY_LEAD_IN);
  };

  /** Plays the loop on screen from its beginning. An empty one has nothing to play. */
  const followLoop = () => {
    halt();
    snapshot = null;
    if (state().hits.length) startPlaying();
  };

  /** After undo or an edit there may be nothing left to play, or another loop on screen. `before` is the one that was. */
  const afterChange = (before = state().loop.id) => {
    save();
    snapshot = null;
    if (mode === 'track' && !track().hits.length) halt();
    if (mode === 'playing' && (before !== state().loop.id || !state().hits.length)) followLoop();
    notify();
  };

  /** Undo or redo. A change in a loop you are not looking at would go unseen, so that loop comes on screen. */
  const travel = (step: () => void, done: string) => {
    const { project, loop } = state();
    step();
    const changed = history.get().loops.filter(l => !project.loops.includes(l));
    const isHidden = changed.length > 0 && !changed.some(l => l.id === loop.id);
    if (isHidden) shown = changed[0].id;
    status = isHidden ? `${done} in loop ${shown}.` : '';
    afterChange(loop.id);
  };

  const show = (id: LoopId) => {
    const before = state().loop.id;
    shown = id;
    snapshot = null;
    if (mode === 'playing' && state().loop.id !== before) followLoop();
    notify();
  };

  const onStatus = (s: RecStatus) => {
    if (s.state === 'idle') return;
    status = s.state === 'countin'
      ? `Get ready: ${s.left}`
      : `Recording: bar ${s.bar} of ${state().loop.bars}, beat ${s.beat}`;
    notify();
  };

  const onDone = (taps: Tap[]) => {
    clearInterval(timer);
    const { project, loop } = state();
    const { bpm, perBeat } = project;
    const pass = makePass(newId(), taps, { bpm, perBeat, remembered: settings.lastShift ?? undefined });
    let earlier = loop.passes;
    if (pass.shiftFrom === 'kick') {
      storeSettings({ lastShift: pass.shift });
      earlier = addReference(earlier, pass.shift, perBeat);
    }
    const passes = [...earlier, pass];
    history.push({ ...project, loops: project.loops.map(l => (l === loop ? { ...l, passes } : l)) });
    status = layering ? 'Layer added. Undo takes it away again.' : 'Tidied up. Record again to add another drum on top.';
    // A layer was recorded over the playing loop, which simply goes on.
    if (layering) mode = 'playing';
    else startPlaying();
    afterChange();
  };

  const onStopped = (why: StopReason) => {
    clearInterval(timer);
    if (why === 'too-few' && layering) {
      mode = 'playing';
      status = 'I heard no hits, so no layer was added.';
    } else {
      halt();
      const safe = state().loop.passes.length ? ' Your earlier passes are safe.' : '';
      if (why === 'too-few') status = 'I heard fewer than three hits, so nothing was kept. Try again?';
      else if (why === 'hidden') status = `Recording stopped because you left the page.${safe}`;
      else status = `Recording cancelled.${safe}`;
    }
    notify();
  };

  const recorder = createRecorder({
    now: () => ctx.currentTime,
    heardAt: perfMs => heardAt(ctx, perfMs, performance.now()),
    delay: () => soundDelayMs(ctx) / 1000,
    onStatus,
    onDone,
    onStopped,
  });

  /** Browsers keep sound off until a tap or click. False when something else was started meanwhile. */
  const wakeUp = async (): Promise<boolean> => {
    halt();
    const mine = turn;
    try {
      await ensureRunning(ctx);
    } catch {
      status = 'The sound could not start. Check your speakers and try again.';
      notify();
      return false;
    }
    return mine === turn;
  };

  return {
    state,

    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    async record() {
      if (mode === 'recording') return recorder.cancel('cancelled');
      if (!(await wakeUp())) return;
      const { project, loop, hits } = state();
      layering = hits.length > 0;
      const t0 = recorder.start({ bpm: project.bpm, bars: loop.bars, first: !layering });
      mode = 'recording';
      const beat = 60 / project.bpm;
      if (layering) player.loop(loopState, t0);
      for (let i = -4; i < loop.bars * 4; i++) player.click(t0 + i * beat, i % 4 === 0);
      timer = setInterval(() => recorder.tick(), TICK_MS);
      notify();
    },

    async play() {
      if (mode === 'recording') return;
      if (!(await wakeUp())) return;
      if (state().hits.length) {
        status = '';
        startPlaying();
      } else {
        status = 'Nothing to play yet. Press Record first.';
      }
      notify();
    },

    track,

    async playTrack(from) {
      if (mode === 'recording') return;
      if (!(await wakeUp())) return;
      const { hits, bars, starts } = track();
      if (hits.length) {
        status = '';
        mode = 'track';
        const block = history.get().track.findIndex(b => b.id === from);
        const firstBar = block < 0 ? 0 : starts[block];
        const bar = 4 * (60 / history.get().bpm);
        player.loop(() => trackState(firstBar), ctx.currentTime + PLAY_LEAD_IN - firstBar * bar, () => {
          halt();
          notify();
        });
      } else {
        status = bars ? TRACK_HINTS.silent : TRACK_HINTS.empty;
      }
      notify();
    },

    stop() {
      if (mode === 'recording') return recorder.cancel('cancelled');
      halt();
      status = '';
      notify();
    },

    tap(drum, vel, perfMs) {
      if (settings.quietPads) ensureRunning(ctx).catch(() => {});
      else player.hit(drum, vel ?? PLAIN_VEL);
      recorder.tap(drum, vel, perfMs);
    },

    wake() {
      ensureRunning(ctx).catch(() => {});
    },

    change(fn, name) {
      const { project, loop } = state();
      const next = fn(project);
      if (next === project || (mode === 'recording' && next.bpm !== project.bpm)) return;
      history.push(next, name);
      afterChange(loop.id);
    },

    undo() {
      if (state().canUndo) travel(history.undo, 'Undone');
    },

    redo() {
      if (state().canRedo) travel(history.redo, 'Done again');
    },

    showLoop(id) {
      if (mode !== 'recording') show(id);
    },

    addLoop() {
      if (mode === 'recording') return;
      const { project, loop } = state();
      const next = addLoop(project, loop.bars);
      const added = next.loops.find(l => !project.loops.includes(l));
      if (!added) return;
      history.push(next);
      save();
      show(added.id);
    },

    removeLoop(id) {
      if (mode === 'recording') return;
      const { project, loop } = state();
      const next = removeLoop(project, id);
      if (next === project) return;
      history.push(next);
      afterChange(loop.id);
    },

    setExact(value) {
      exact = value;
      notify();
    },

    setSettings(patch) {
      storeSettings(patch);
      notify();
    },

    newProject() {
      beginNew();
      notify();
    },

    openProject(id) {
      const project = loadProject(id, storage);
      if (project) begin(project, project.savedAt);
      else status = 'That beat is not in this browser any more.';
      notify();
    },

    renameProject(name) {
      const trimmed = name.trim();
      if (!trimmed || trimmed === file.name) return;
      file = { ...file, name: trimmed };
      save();
      notify();
    },

    copyProject() {
      const { project } = state();
      begin({ ...project, id: newId(), name: `${project.name} (copy)` }, null);
      save();
      notify();
    },

    deleteProject(id) {
      deleteProject(id, storage);
      if (id === file.id) {
        const [newest] = listProjects(storage);
        const next = newest ? loadProject(newest.id, storage) : null;
        if (next) begin(next, next.savedAt);
        else beginNew();
      } else if (saveFailed) {
        save(); // there may be room now
      }
      notify();
    },

    openFile(text) {
      const result = fromFile(text);
      if (!result.ok) {
        const message = result.why === 'newer'
          ? 'This file was made with a newer version of Tap a beat.'
          : "This file can't be read. Nothing was changed.";
        return { ok: false, message };
      }
      const { project } = result;
      const here = loadProject(project.id, storage);
      const differs = here !== null && here.savedAt !== project.savedAt;
      begin(differs ? { ...project, id: newId(), name: `${project.name} (copy)` } : project, differs ? null : project.savedAt);
      save();
      if (differs) status = 'You already have another version of this beat here, so the file is opened as a copy.';
      notify();
      return { ok: true };
    },

    pageHidden() {
      if (mode === 'recording') recorder.cancel('hidden');
    },

    soundDelay: () => (ctx.state === 'running' ? soundDelayMs(ctx) : null),

    placeNow: () => player.placeAt(ctx.currentTime - soundDelayMs(ctx) / 1000),

    tick: () => recorder.tick(),
  };
}
