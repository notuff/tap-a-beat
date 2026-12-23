// Projects and settings live in localStorage, because it saves at once: closing the page right
// after a pass can't lose it. The browser may block it or run out of room, so nothing here throws.
import { defaultKeys, type KeyMap } from '../input/keys.ts';
import type { DrumId, Project } from '../types.ts';
import { parseProject, type ReadResult } from './check.ts';
import { newId } from './project.ts';

const PROJECT = 'tap:project:';
const SETTINGS = 'tap:settings';

/** Runs `use` on the storage, or gives `otherwise` when the browser refuses. Even asking for localStorage can throw. */
export function withStorage<T>(s: Storage | undefined, otherwise: T, use: (s: Storage) => T): T {
  try {
    return use(s ?? localStorage);
  } catch {
    return otherwise;
  }
}

function read(s: Storage, id: string): Project | null {
  const json = s.getItem(PROJECT + id);
  const result = json === null ? null : parseProject(json);
  return result?.ok ? result.project : null;
}

export type SaveResult = { ok: true; project: Project; copied: boolean } | { ok: false };

/**
 * `lastSeen` is the savedAt this page opened or saved last. When the stored project has another
 * one, a different tab has changed it, so this version is saved next to it as a copy.
 */
export function saveProject(p: Project, lastSeen: number | null, now: number, s?: Storage): SaveResult {
  return withStorage<SaveResult>(s, { ok: false }, store => {
    const stored = read(store, p.id);
    const copied = stored !== null && stored.savedAt !== lastSeen;
    const project: Project = copied
      ? { ...p, id: newId(), name: `${p.name} (copy)`, savedAt: now }
      : { ...p, savedAt: Math.max(now, (stored?.savedAt ?? -Infinity) + 1) };
    store.setItem(PROJECT + project.id, toFile(project));
    return { ok: true, project, copied };
  });
}

export const loadProject = (id: string, s?: Storage): Project | null => withStorage(s, null, store => read(store, id));

export function listProjects(s?: Storage): { id: string; name: string; savedAt: number }[] {
  return withStorage(s, [], store => {
    const keys = Array.from({ length: store.length }, (_, i) => store.key(i) ?? '');
    return keys
      .filter(key => key.startsWith(PROJECT))
      .map(key => read(store, key.slice(PROJECT.length)))
      .filter(p => p !== null)
      .map(({ id, name, savedAt }) => ({ id, name, savedAt }))
      .sort((a, b) => b.savedAt - a.savedAt);
  });
}

export const deleteProject = (id: string, s?: Storage): void => withStorage(s, undefined, store => store.removeItem(PROJECT + id));

export const toFile = (p: Project): string => JSON.stringify(p);

export const fromFile = (text: string): ReadResult => parseProject(text);

export interface Settings {
  /** The part of the page you were in. */
  part: 'make' | 'learn';
  keys: KeyMap;
  /** The letter shown for a key, as the user's own keyboard typed it. */
  keyNames: Record<string, string>;
  quietPads: boolean;
  clickInPlayback: boolean;
  /** Shift of the last pass with a kick, used for layers without one. */
  lastShift: number | null;
  openProject: string | null;
}

export const defaultSettings = (): Settings => ({
  part: 'make',
  keys: { ...defaultKeys },
  keyNames: {},
  quietPads: false,
  clickInPlayback: false,
  lastShift: null,
  openProject: null,
});

const isTexts = (x: unknown): x is Record<string, string> =>
  typeof x === 'object' && x !== null && !Array.isArray(x) && Object.values(x).every(v => typeof v === 'string');

const isKeyMap = (x: unknown): x is KeyMap => {
  const drums = Object.keys(defaultKeys) as DrumId[];
  return isTexts(x) && drums.every(drum => x[drum]) && Object.keys(x).length === drums.length;
};

export function loadSettings(s?: Storage): Settings {
  const defaults = defaultSettings();
  return withStorage(s, defaults, store => {
    const saved = JSON.parse(store.getItem(SETTINGS) ?? '{}') as Partial<Record<keyof Settings, unknown>>;
    return {
      part: saved.part === 'learn' ? 'learn' : 'make',
      keys: isKeyMap(saved.keys) ? saved.keys : defaults.keys,
      keyNames: isTexts(saved.keyNames) ? saved.keyNames : defaults.keyNames,
      quietPads: saved.quietPads === true,
      clickInPlayback: saved.clickInPlayback === true,
      lastShift: typeof saved.lastShift === 'number' ? saved.lastShift : null,
      openProject: typeof saved.openProject === 'string' ? saved.openProject : null,
    };
  });
}

export const saveSettings = (settings: Settings, s?: Storage): void =>
  withStorage(s, undefined, store => store.setItem(SETTINGS, JSON.stringify(settings)));
