import './dom.ts';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { attachKeys, defaultKeys, keyLabel, rebind } from '../src/input/keys.ts';
import { attachPads } from '../src/input/pads.ts';
import type { DrumId } from '../src/types.ts';

let taps: [DrumId, number | undefined, number][] = [];
let detach = () => {};
const onTap = (drum: DrumId, vel: number | undefined, ms: number) => { taps.push([drum, vel, ms]); };

beforeEach(() => {
  taps = [];
  document.body.innerHTML = '';
});
afterEach(() => detach());

describe('keyboard', () => {
  beforeEach(() => { detach = attachKeys(window, () => defaultKeys, onTap); });

  const press = (code: string, init: KeyboardEventInit = {}, on: Element = document.body) => {
    const e = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true, ...init });
    on.dispatchEvent(e);
    return e;
  };
  const focus = (html: string) => {
    document.body.innerHTML = html;
    const el = document.body.firstElementChild as HTMLElement;
    el.focus();
    return el;
  };

  test('Space is the kick, at the moment of the key press', () => {
    const e = press('Space');
    expect(taps).toEqual([['kick', undefined, e.timeStamp]]);
    expect(e.defaultPrevented).toBe(true);
  });
  test('Shift plays an accent', () => {
    press('KeyF', { shiftKey: true });
    expect(taps[0].slice(0, 2)).toEqual(['snare', 1]);
  });
  test('a held key taps once', () => {
    press('KeyJ');
    const held = press('KeyJ', { repeat: true });
    expect(taps).toHaveLength(1);
    expect(held.defaultPrevented).toBe(true);
  });
  test('shortcuts are left alone', () => {
    for (const init of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }]) {
      expect(press('KeyD', init).defaultPrevented).toBe(false);
    }
    expect(taps).toEqual([]);
  });
  test('other keys do nothing', () => {
    expect(press('KeyQ').defaultPrevented).toBe(false);
    expect(taps).toEqual([]);
  });
  test('nothing drums while a window is open on top of the page', () => {
    document.body.innerHTML = '<dialog open></dialog>';
    press('KeyF');
    expect(taps).toEqual([]);
  });
  for (const html of ['<input type="number">', '<input type="text">', '<select></select>', '<textarea></textarea>']) {
    test(`typing in ${html} does not drum`, () => {
      press('KeyF', {}, focus(html));
      expect(taps).toEqual([]);
    });
  }
  test('a slider or checkbox does not stop you from drumming', () => {
    press('KeyF', {}, focus('<input type="range">'));
    press('KeyF', {}, focus('<input type="checkbox">'));
    expect(taps).toHaveLength(2);
  });
  test('but while recording it is the kick, on a focused button too', () => {
    detach();
    detach = attachKeys(window, () => defaultKeys, onTap, () => true);
    const button = focus('<button>Cancel</button>');
    expect(press('Space', {}, button).defaultPrevented).toBe(true);
    expect(press('Enter', {}, button).defaultPrevented).toBe(false);
    expect(taps.map(tap => tap[0])).toEqual(['kick']);
    press('Space', {}, focus('<input type="text">'));
    expect(taps).toHaveLength(1);
  });
  test('and for a moment after it, because your hands are still drumming', () => {
    detach();
    let recording = true;
    detach = attachKeys(window, () => defaultKeys, onTap, () => recording);
    const button = focus('<button>Record</button>');
    const pressAt = (ms: number) => {
      const e = new KeyboardEvent('keydown', { code: 'Space', bubbles: true, cancelable: true });
      Object.defineProperty(e, 'timeStamp', { value: ms });
      button.dispatchEvent(e);
    };
    pressAt(1000);
    recording = false;
    pressAt(2000);
    expect(taps).toHaveLength(2);
    pressAt(4000);
    expect(taps).toHaveLength(2);
  });
  test('but not after stopping it yourself', () => {
    detach();
    let recording = true;
    detach = attachKeys(window, () => defaultKeys, onTap, () => recording);
    const button = focus('<button>Record</button>');
    const pressKey = (code: string) => button.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }));
    pressKey('Space');
    pressKey('Escape');
    recording = false;
    pressKey('Space');
    expect(taps).toHaveLength(1);
  });
  test('Space on a button that has the focus presses the button', () => {
    const e = press('Space', {}, focus('<button>Play</button>'));
    expect(taps).toEqual([]);
    expect(e.defaultPrevented).toBe(false);
  });
  test('but letters still drum there', () => {
    press('KeyF', {}, focus('<button>Play</button>'));
    expect(taps).toHaveLength(1);
  });
  test('Space plays the kick from a place in the loop, where Enter is the key that does something', () => {
    const cell = focus('<button role="gridcell"></button>');
    expect(press('Space', {}, cell).defaultPrevented).toBe(true);
    expect(taps).toHaveLength(1);
  });
  test('letting go of a drum key does not press a button either', () => {
    const release = (on: Element) => {
      const e = new KeyboardEvent('keyup', { code: 'Space', bubbles: true, cancelable: true });
      on.dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect(release(document.body)).toBe(true);
    expect(release(focus('<button>Play</button>'))).toBe(false);
  });
  test('nothing after detaching', () => {
    detach();
    press('Space');
    expect(taps).toEqual([]);
  });
});

describe('rebind', () => {
  test('sets a free key', () => {
    expect(rebind(defaultKeys, 'tom', 'KeyP')).toEqual({ ...defaultKeys, tom: 'KeyP' });
  });
  test('swaps when the key is taken', () => {
    const map = rebind(defaultKeys, 'tom', 'Space')!;
    expect(map.tom).toBe('Space');
    expect(map.kick).toBe('KeyL');
  });
  test('refuses keys the page needs', () => {
    for (const code of ['Enter', 'NumpadEnter', 'Escape', 'Tab', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'ShiftLeft', 'ControlRight', 'AltLeft', 'MetaLeft', 'CapsLock']) {
      expect(rebind(defaultKeys, 'tom', code)).toBeNull();
    }
  });
});

test('keyLabel shows the letter, or what the keyboard itself typed', () => {
  expect(keyLabel('Space', {})).toBe('Space');
  expect(keyLabel('KeyF', {})).toBe('F');
  expect(keyLabel('Digit4', {})).toBe('4');
  expect(keyLabel('KeyQ', { KeyQ: 'A' })).toBe('A');
});

describe('pads', () => {
  const setup = () => {
    document.body.innerHTML = '<div><button data-drum="kick"><kbd>Space</kbd></button><button data-drum="snare">Snare</button></div>';
    const root = document.body.firstElementChild as HTMLElement;
    for (const pad of root.querySelectorAll('button')) {
      pad.getBoundingClientRect = () => ({ left: 100, top: 100, width: 100, height: 60 }) as DOMRect;
    }
    detach = attachPads(root, onTap);
    return [...root.querySelectorAll('button')];
  };
  const point = (el: Element, x: number, y: number, pointerType = 'touch', pointerId = 1, button = 0) => {
    const e = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerType, pointerId, button });
    el.dispatchEvent(e);
    return e;
  };

  test('touch is loudest in the middle and softest in the corner', () => {
    const [kick] = setup();
    const e = point(kick, 150, 130);
    point(kick, 100, 100);
    expect(taps[0]).toEqual(['kick', 1, e.timeStamp]);
    expect(taps[1][1]).toBeCloseTo(0.5, 2);
  });
  test('the label on a pad belongs to the pad', () => {
    const [kick] = setup();
    point(kick.firstElementChild!, 150, 130);
    expect(taps[0][0]).toBe('kick');
  });
  test('a mouse has no loudness', () => {
    const [kick] = setup();
    point(kick, 100, 100, 'mouse');
    expect(taps[0].slice(0, 2)).toEqual(['kick', undefined]);
  });
  test('only the main mouse button plays', () => {
    const [kick] = setup();
    point(kick, 150, 130, 'mouse', 1, 2);
    expect(taps).toEqual([]);
  });
  test('two fingers on two pads give two taps', () => {
    const [kick, snare] = setup();
    point(kick, 150, 130, 'touch', 1);
    point(snare, 150, 130, 'touch', 2);
    expect(taps.map(t => t[0])).toEqual(['kick', 'snare']);
  });
  test('Enter on a focused pad plays it, a mouse click does not play it twice', () => {
    const [kick] = setup();
    kick.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    kick.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(taps).toHaveLength(1);
  });
  test('between the pads nothing happens', () => {
    const [kick] = setup();
    point(kick.parentElement!, 5, 5);
    expect(taps).toEqual([]);
  });
});
