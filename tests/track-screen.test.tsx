import './dom.ts';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { render } from 'preact';
import type { LoopState } from '../src/audio/player.ts';
import { createPractice, type Practice } from '../src/practice/practice.ts';
import { addPass } from '../src/store/project.ts';
import type { Block } from '../src/types.ts';
import { trackOf } from '../src/arrange/track.ts';
import { readDrumMidi } from '../tools/midi.ts';
import { App } from '../src/ui/App.tsx';
import { createSession, type Session } from '../src/ui/session.ts';
import { loopWith } from './loops.ts';

let session: Session;
let practice: Practice;
let drawWav: (sound: LoopState) => Promise<Uint8Array<ArrayBuffer>>;
let playing: { get: () => LoopState; start: number } | null;
const ctx = { currentTime: 1, state: 'running' as const, resume: async () => {} };
const wait = () => new Promise(done => setTimeout(done, 40));

const nameOf = (b: Element) => b.getAttribute('aria-label') ?? b.textContent!.trim();
const buttons = () => [...document.querySelectorAll('button')];
const button = (label: string) => buttons().find(b => nameOf(b) === label)!;
const has = (label: string) => buttons().some(b => nameOf(b) === label);
/** As a mouse does it, or as Enter and Space do it on a button with the focus. */
const click = async (label: string) => { button(label).dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); await wait(); };
const press = async (label: string) => { button(label).focus(); button(label).click(); await wait(); };
const focused = () => nameOf(document.activeElement!);

beforeEach(async () => {
  localStorage.clear();
  playing = null;
  const player = {
    hit() {}, click() {}, placeAt: () => null,
    loop(get: () => LoopState, start: number) { playing = { get, start }; },
    stop() { playing = null; },
  };
  session = createSession({ ctx, player, now: () => 2 });
  practice = createPractice({ ctx, player, quiet: () => false });
  render(<App session={session} practice={practice} drawWav={sound => drawWav(sound)} />, document.body);
  await wait();
});
afterEach(async () => {
  session.stop();
  render(null, document.body);
  await wait();
});

const tapLoop = async (id: 'A' | 'B' = 'A') => {
  const [pass] = loopWith(id, 4, { kick: [0, 8], snare: [4, 12], hat: [0, 4, 8, 12] }, { snare: 0.02 }).passes;
  session.change(p => addPass(p, id, pass));
  await wait();
};

describe('choosing a loop', () => {
  const pressed = () => buttons().filter(b => /^Loop [A-D]$/.test(nameOf(b)) && b.getAttribute('aria-pressed') === 'true').map(nameOf);

  test('add, choose and remove', async () => {
    expect(pressed()).toEqual(['Loop A']);
    expect(has('Remove loop A')).toBe(false);
    await click('Add a loop');
    expect(pressed()).toEqual(['Loop B']);
    expect(document.querySelector('.loop h2')!.textContent).toBe('Loop B');
    await click('Loop A');
    expect(pressed()).toEqual(['Loop A']);
    await click('Loop B');
    await click('Remove loop B');
    expect(pressed()).toEqual(['Loop A']);
    expect(has('Loop B')).toBe(false);
    expect(has('Remove loop A')).toBe(false);
  });

  test('four loops at most', async () => {
    for (let i = 0; i < 3; i++) await click('Add a loop');
    expect(has('Loop D')).toBe(true);
    expect(has('Add a loop')).toBe(false);
  });

  test('a loop with hits is only removed after a question', async () => {
    await tapLoop();
    await click('Add a loop');
    await tapLoop('B');
    await click('Add a block');
    await click('Add a block');
    await click('Remove loop B');
    const question = () => document.querySelector('dialog');
    expect(question()!.textContent).toContain('Its hits and its 2 blocks in the track go too.');
    expect(session.state().project.loops).toHaveLength(2);
    await click('Keep it');
    expect(question()).toBeNull();
    expect(session.state().project.track).toHaveLength(2);
    await click('Remove loop B');
    await click('Remove it');
    expect(question()).toBeNull();
    expect(pressed()).toEqual(['Loop A']);
    expect(session.state().project.track).toHaveLength(0);
  });

  test('the question names what is lost, also when that is only a block', async () => {
    await click('Add a loop');
    await click('Add a block');
    await click('Remove loop B');
    expect(document.querySelector('dialog')!.textContent).toContain('Its block in the track goes too.');
  });

  test('the second click of a double click does not remove the next loop', async () => {
    await click('Add a loop');
    await click('Add a loop');
    await click('Remove loop C');
    button('Remove loop A').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }));
    await wait();
    expect(session.state().project.loops.map(l => l.id)).toEqual(['A', 'B']);
  });

  test('with the keyboard the focus goes to the loop on the screen after the question', async () => {
    await click('Add a loop');
    await tapLoop('B');
    await press('Remove loop B');
    await press('Remove it');
    expect(focused()).toBe('Loop A');
  });

  test('fixed while recording', async () => {
    await click('Add a loop');
    await session.record();
    await wait();
    for (const label of ['Loop A', 'Loop B', 'Add a loop', 'Remove loop B']) expect(button(label).disabled).toBe(true);
  });

  test('with the keyboard the focus stays on the loops when a button goes away', async () => {
    for (let i = 0; i < 3; i++) await press('Add a loop');
    expect(focused()).toBe('Loop D');
    for (const id of ['D', 'A', 'B']) await press(`Remove loop ${id}`);
    expect(focused()).toBe('Loop C');
  });
});

describe('the track', () => {
  const track = () => session.state().project.track;
  const short = () => track().map(b => `${b.loop} ${b.variation} ${b.bars}`);
  const cards = () => [...document.querySelectorAll<HTMLButtonElement>('.blocks button')];
  const text = () => document.querySelector('.track')!.textContent!;
  const choose = async (label: string, value: string) => {
    const field = [...document.querySelectorAll('.track label')].find(l => l.textContent === label)!;
    const select = document.getElementById(field.getAttribute('for')!) as HTMLSelectElement;
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await wait();
  };
  const key = async (el: Element, o: KeyboardEventInit) => {
    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...o });
    el.dispatchEvent(event);
    await wait();
    return event;
  };

  test('first you need a loop', async () => {
    expect(button('Build it for me').disabled).toBe(true);
    expect(button('Play track').disabled).toBe(true);
    expect(text()).toContain('Record a loop first.');
    await tapLoop();
    expect(button('Build it for me').disabled).toBe(false);
    expect(text()).not.toContain('Record a loop first.');
  });

  test('build it for me, and undo it', async () => {
    await tapLoop();
    await click('Build it for me');
    expect(cards()).toHaveLength(6);
    expect(text()).toContain('34 bars, 1:26');
    expect(text()).toContain('Your track is ready. Press Play track to hear it.');
    await click('Build it for me');
    expect(text()).toContain('Your track is ready. Undo brings the old one back.');
    await click('Undo');
    await click('Undo');
    expect(cards()).toHaveLength(0);
    expect(text()).not.toContain('Your track is ready.');
  });

  test('play and stop', async () => {
    await tapLoop();
    await click('Build it for me');
    await click('Play track');
    expect(session.state().mode).toBe('track');
    expect(button('Play')).toBeDefined(); // the loop has its own button
    await click('Stop');
    expect(session.state().mode).toBe('idle');
    expect(playing).toBeNull();
  });

  test('every setting of the chosen block', async () => {
    await tapLoop();
    await click('Add a loop');
    await tapLoop('B');
    await click('Loop A');
    await click('Add a block');
    expect(short()).toEqual(['A full 4']);
    expect(cards()[0].getAttribute('aria-pressed')).toBe('true'); // a new block is chosen at once
    await choose('Loop', 'B');
    await choose('Variation', 'lift');
    await choose('Length', '12');
    expect(short()).toEqual(['B lift 12']);
    const fill = document.querySelector<HTMLInputElement>('.track input[type=checkbox]')!;
    expect(has('Try another')).toBe(false);
    fill.click();
    await wait();
    expect(track()[0].fill).toBe(0);
    const { fill: _, ...before } = track()[0];
    await click('Try another');
    expect(track()[0]).toEqual({ ...before, fill: 1 });
    fill.click();
    await wait();
    expect('fill' in track()[0]).toBe(false);
  });

  test('copy, move, remove and play from here', async () => {
    await tapLoop();
    await click('Build it for me');
    cards()[1].click();
    await wait();
    const [, second] = track();
    await click('Play from here');
    expect(playing!.get().hits.every(h => h.slot >= 64)).toBe(true);
    await click('Move later');
    expect(track()[2]).toBe(second);
    await click('Move earlier');
    await click('Move earlier');
    expect(track()[0]).toBe(second);
    expect(button('Move earlier').disabled).toBe(true);
    await click('Copy');
    expect(track().map(b => b.bars)).toEqual([8, 8, 4, 8, 2, 8, 4]);
    await click('Remove');
    expect(track()).toHaveLength(6);
    expect(track()).toContain(second); // the copy was chosen, so the copy went
  });

  test('Alt with an arrow moves a block, which keeps the focus', async () => {
    await tapLoop();
    await click('Build it for me');
    const [first] = track();
    cards()[0].focus();
    const event = await key(cards()[0], { key: 'ArrowRight', code: 'ArrowRight', altKey: true });
    expect(event.defaultPrevented).toBe(true); // or the browser would leave the page
    expect(track()[1]).toBe(first);
    expect(document.activeElement === cards()[1]).toBe(true);
    await key(cards()[1], { key: 'ArrowLeft', code: 'ArrowLeft', altKey: true });
    const atEdge = await key(cards()[0], { key: 'ArrowLeft', code: 'ArrowLeft', altKey: true });
    expect(atEdge.defaultPrevented).toBe(true);
    expect(track()[0]).toBe(first);
  });

  test('after a mouse click, which leaves no focus, Alt with an arrow moves the chosen block', async () => {
    await tapLoop();
    await click('Build it for me');
    const [first, second] = track();
    cards()[1].dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    await wait();
    (document.activeElement as HTMLElement).blur();
    const left = () => key(document.body, { key: 'ArrowLeft', code: 'ArrowLeft', altKey: true });
    expect((await left()).defaultPrevented).toBe(true); // or the browser would leave the page
    expect(track().slice(0, 2)).toEqual([second, first]);
    expect(document.activeElement === document.body).toBe(true); // Space is still the kick
    expect((await left()).defaultPrevented).toBe(true);
    expect(track()[0]).toBe(second);
    await key(document.body, { key: 'ArrowRight', code: 'ArrowRight', altKey: true });
    expect(track().slice(0, 2)).toEqual([first, second]);
  });

  test('Alt with an arrow is left alone in a text field, in a window and without a chosen block', async () => {
    await tapLoop();
    await click('Build it for me');
    const before = track();
    const alt = { key: 'ArrowLeft', code: 'ArrowLeft', altKey: true };
    expect((await key(document.body, alt)).defaultPrevented).toBe(false);
    cards()[1].click();
    await wait();
    const tempo = document.querySelector<HTMLInputElement>('input[type=number]')!;
    tempo.focus();
    expect((await key(tempo, alt)).defaultPrevented).toBe(false);
    tempo.blur();
    await click('Export');
    expect((await key(document.body, alt)).defaultPrevented).toBe(false);
    expect(track()).toEqual(before);
  });

  test('Alt with an arrow also works from the lists of the chosen block', async () => {
    await tapLoop();
    await click('Build it for me');
    const [, second] = track();
    cards()[1].click();
    await wait();
    const length = document.querySelector<HTMLSelectElement>('#block-length')!;
    length.focus();
    expect((await key(length, { key: 'ArrowLeft', code: 'ArrowLeft', altKey: true })).defaultPrevented).toBe(true);
    expect(track()[0]).toBe(second);
    expect(document.activeElement === length).toBe(true);
  });

  test('pressing Alt with an arrow quickly, before the page has been drawn again', async () => {
    await tapLoop();
    await click('Build it for me');
    const order = track();
    cards()[1].click();
    await wait();
    for (const arrow of ['ArrowRight', 'ArrowRight', 'ArrowLeft']) {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: arrow, code: arrow, altKey: true, bubbles: true, cancelable: true }));
      for (let i = 0; i < 5; i++) await Promise.resolve();
    }
    expect(track()).toEqual([order[0], order[2], order[1], ...order.slice(3)]);
  });

  test('a block that is already first does not take the focus later on', async () => {
    await tapLoop();
    await click('Build it for me');
    cards()[0].focus();
    await key(cards()[0], { key: 'ArrowLeft', code: 'ArrowLeft', altKey: true });
    await press('Play track');
    expect(focused()).toBe('Stop');
  });

  test('when a button you press by keyboard goes off, the focus goes to the block', async () => {
    await tapLoop();
    await click('Build it for me');
    cards()[1].click();
    await wait();
    await press('Move earlier');
    expect(button('Move earlier').disabled).toBe(true);
    expect(document.activeElement === cards()[0]).toBe(true); // on the page itself, Enter would start a recording
  });

  test('after Remove by keyboard the focus goes to the block next to it, or to Add a block', async () => {
    await tapLoop();
    await click('Add a block');
    await click('Add a block');
    await press('Remove');
    expect(document.activeElement === cards()[0]).toBe(true);
    cards()[0].click();
    await wait();
    await press('Remove');
    expect(focused()).toBe('Add a block');
  });

  test('not longer than 128 bars', async () => {
    await tapLoop();
    const long = Array.from({ length: 8 }, (_, i): Block => ({ id: `b${i}`, loop: 'A', variation: 'full', bars: i ? 16 : 12 }));
    session.change(p => ({ ...p, track: long }));
    await wait();
    expect(button('Add a block').disabled).toBe(false);
    await click('Add a block');
    expect(text()).toContain('A track can be 128 bars at most.');
    expect(button('Add a block').disabled).toBe(true);
    expect(button('Copy').disabled).toBe(true);
    const longer = [...document.querySelectorAll<HTMLOptionElement>('.track option')].filter(o => /bar/.test(o.textContent!) && !o.disabled);
    expect(longer.map(o => o.value)).toEqual(['1', '2', '3', '4']);
  });

  test('a block of an empty loop says so', async () => {
    await tapLoop();
    await click('Add a loop');
    await click('Add a block');
    expect(cards()[0].textContent).toContain('empty');
    expect(button('Play track').disabled).toBe(true);
    expect(text()).toContain('The blocks in your track are still empty.');
  });
});

describe('export', () => {
  const sheet = () => document.querySelector('dialog')!.textContent!;
  let saved: { name: string; blob: Blob }[];
  const real = { create: URL.createObjectURL, click: HTMLAnchorElement.prototype.click };
  beforeEach(() => {
    saved = [];
    let blob: Blob;
    drawWav = async () => new Uint8Array([1, 2, 3]);
    URL.createObjectURL = x => { blob = x as Blob; return 'blob:x'; };
    HTMLAnchorElement.prototype.click = function () { saved.push({ name: this.download, blob }); };
  });
  afterEach(() => {
    URL.createObjectURL = real.create;
    HTMLAnchorElement.prototype.click = real.click;
  });

  test('says what it saves: the track, or else the loop on the screen', async () => {
    expect(button('Export').disabled).toBe(true);
    await tapLoop();
    await click('Export');
    expect(sheet()).toContain('Your track is still empty, so this saves loop A once.');
    await click('Close');
    await click('Build it for me');
    await click('Export');
    expect(sheet()).toContain('The whole track: 34 bars, 1:26.');
    expect(sheet()).not.toContain('exact');
  });

  test('always the tidied beat, also while you compare', async () => {
    await tapLoop();
    await click('Build it for me');
    session.setExact(true);
    await wait();
    let drawn: LoopState | null = null;
    drawWav = async sound => { drawn = sound; return new Uint8Array([1, 2, 3]); };
    await click('Export');
    expect(sheet()).toContain('This saves your tidied beat, not the exact one.');
    await click('Save as WAV');
    const { hits } = trackOf(session.state().project, { exact: false });
    expect(drawn!.hits).toEqual(hits);
    expect(hits.some(h => h.offset > 0.01)).toBe(true);
    expect(drawn!.length).toBeCloseTo((34 * 4 * 60) / 95, 6);
    expect(saved.map(s => [s.name, s.blob.type, s.blob.size])).toEqual([['Beat 1.wav', 'audio/wav', 3]]);
  });

  test('MIDI has every hit', async () => {
    await tapLoop();
    await click('Export');
    await click('Save as MIDI');
    expect(saved[0].name).toBe('Beat 1.mid');
    expect(readDrumMidi(new Uint8Array(await saved[0].blob.arrayBuffer())).notes).toHaveLength(4 * 8);
  });

  test('says that it is busy, and stops the music meanwhile', async () => {
    await tapLoop();
    await click('Build it for me');
    await click('Play track');
    let finish = (_: Uint8Array<ArrayBuffer>) => {};
    drawWav = () => new Promise(done => { finish = done; });
    await click('Export');
    await click('Save as WAV');
    expect(session.state().mode).toBe('idle');
    expect(button('Making the file...').disabled).toBe(true);
    expect(saved).toHaveLength(0);
    finish(new Uint8Array([1]));
    await wait();
    expect(button('Save as WAV').disabled).toBe(false);
    expect(saved).toHaveLength(1);
  });

  test('when it fails you can try again', async () => {
    await tapLoop();
    drawWav = async () => { throw new Error('no memory'); };
    await click('Export');
    await click('Save as WAV');
    expect(sheet()).toContain('The sound file could not be made. Try a shorter track.');
    expect(saved).toHaveLength(0);
    drawWav = async () => new Uint8Array([1]);
    await click('Save as WAV');
    expect(saved).toHaveLength(1);
    expect(sheet()).not.toContain('could not be made');
  });
});
