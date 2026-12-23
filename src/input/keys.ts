import type { DrumId } from '../types.ts';

/** `vel` is undefined when the input can't tell how hard you hit. `perfMs` is on the performance.now() clock. */
export type OnTap = (drum: DrumId, vel: number | undefined, perfMs: number) => void;

/** KeyboardEvent.code per drum: the place of the key, whatever letter is printed on it. */
export type KeyMap = Record<DrumId, string>;

export const defaultKeys: KeyMap = { kick: 'Space', snare: 'KeyF', clap: 'KeyD', hat: 'KeyJ', openhat: 'KeyK', tom: 'KeyL' };

const ACCENT = 1;
/** Keys that record, stop and move around the page, and keys that only work together with others. */
const RESERVED = new Set([
  'Enter', 'NumpadEnter', 'Escape', 'Tab', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'CapsLock',
  'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight',
]);
/** Milliseconds after the last recorded key in which your hands may still be drumming. */
const STILL_DRUMMING = 2500;
const TYPING = 'select, textarea, input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=button])';
const PRESSABLE = 'button, summary, a[href], input[type=checkbox], input[type=radio], input[type=button]';

/** Gives a drum another key. A key that was taken swaps places. Null when the page needs that key itself. */
export function rebind(map: KeyMap, drum: DrumId, code: string): KeyMap | null {
  if (RESERVED.has(code)) return null;
  const changed = { ...map, [drum]: code };
  const owner = (Object.keys(map) as DrumId[]).find(d => d !== drum && map[d] === code);
  if (owner) changed[owner] = map[drum];
  return changed;
}

/** True when the focused element should get this key instead of the page. While recording, Space never presses a button. */
export function keyBelongsTo(el: Element | null, code: string, recording = false): boolean {
  if (document.querySelector('dialog[open]')) return true;
  if (!el) return false;
  if (el.matches(TYPING)) return true;
  if (code === 'Space' && (recording || el.matches('[role=gridcell]'))) return false; // Enter does the work there
  return (code === 'Space' || code === 'Enter' || code === 'NumpadEnter') && el.matches(PRESSABLE) && el.matches(':focus-visible');
}

export function attachKeys(target: EventTarget, getMap: () => KeyMap, onTap: OnTap, isRecording = () => false): () => void {
  let drummingUntil = -Infinity;
  const drumFor = (e: KeyboardEvent): DrumId | undefined => {
    // Escape and Enter stop a recording on purpose, and then the hands are free again.
    if (isRecording()) drummingUntil = e.code === 'Escape' || e.code === 'Enter' ? -Infinity : e.timeStamp + STILL_DRUMMING;
    const drumming = e.timeStamp < drummingUntil;
    if (e.ctrlKey || e.metaKey || e.altKey || keyBelongsTo(document.activeElement, e.code, drumming)) return undefined;
    const map = getMap();
    return (Object.keys(map) as DrumId[]).find(d => map[d] === e.code);
  };
  const onKeyDown = (event: Event) => {
    const e = event as KeyboardEvent;
    const drum = drumFor(e);
    if (!drum) return;
    e.preventDefault();
    if (!e.repeat) onTap(drum, e.shiftKey ? ACCENT : undefined, e.timeStamp);
  };
  // Some browsers press a focused button when Space goes up instead of down.
  const onKeyUp = (e: Event) => {
    if (drumFor(e as KeyboardEvent)) e.preventDefault();
  };
  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  return () => {
    target.removeEventListener('keydown', onKeyDown);
    target.removeEventListener('keyup', onKeyUp);
  };
}

/** What to print on a pad. `names` holds what the user's own keyboard typed, for layouts such as AZERTY. */
export const keyLabel = (code: string, names: Record<string, string>): string => names[code] ?? code.replace(/^(Key|Digit)/, '');
