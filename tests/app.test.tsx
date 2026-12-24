import './dom.ts';
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { render } from 'preact';
import { createPractice, type Practice } from '../src/practice/practice.ts';
import type { DrumId } from '../src/types.ts';
import { App } from '../src/ui/App.tsx';
import { createSession, type Session } from '../src/ui/session.ts';

let session: Session;
let practice: Practice;
let heard: DrumId[];
let stops: number;
const ctx = { currentTime: 1, state: 'running' as const, resume: async () => {} };
const wait = () => new Promise(done => setTimeout(done, 40));
const press = async (code: string, o: KeyboardEventInit = {}) => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true, ...o }));
  await wait();
};
const button = (label: string) => [...document.querySelectorAll('button')].find(b => b.textContent === label)!;
const click = async (label: string) => { button(label).click(); await wait(); };

beforeEach(async () => {
  localStorage.clear();
  heard = [];
  stops = 0;
  const player = { hit(drum: DrumId) { heard.push(drum); }, click() {}, loop() {}, stop() { stops++; }, placeAt: () => null };
  session = createSession({ ctx, player, now: () => 2 });
  practice = createPractice({ ctx, player, quiet: () => session.state().settings.quietPads });
  render(<App session={session} practice={practice} drawWav={async () => new Uint8Array()} />, document.body);
  await wait();
});
afterEach(async () => {
  session.stop();
  practice.stop();
  render(null, document.body);
  await wait();
});

test('two parts in one page, and the page remembers which one', async () => {
  expect(button('Make a beat').getAttribute('aria-pressed')).toBe('true');
  expect(document.querySelectorAll('.loop')).toHaveLength(1);
  stops = 0;
  await click('Learn a beat');
  expect(stops).toBeGreaterThan(0);
  expect(button('Learn a beat').getAttribute('aria-pressed')).toBe('true');
  expect(document.querySelectorAll('.loop')).toHaveLength(0);
  expect(document.querySelectorAll('.beats button')).toHaveLength(8);
  expect(!button('Projects')).toBe(true);
  expect(!button('Settings')).toBe(false);
  expect(session.state().settings.part).toBe('learn');
  await click('Make a beat');
  expect(document.querySelectorAll('.loop')).toHaveLength(1);
});

test('Enter, Escape and the drum keys work for the part you see', async () => {
  await click('Learn a beat');
  await press('Enter');
  expect(practice.state().mode).toBe('playing');
  expect(session.state().mode).toBe('idle');
  await press('Space');
  expect(heard).toEqual(['kick']);
  await press('Escape');
  expect(practice.state().mode).toBe('idle');
  await click('Make a beat');
  await press('Enter');
  expect(session.state().mode).toBe('recording');
  expect(practice.state().mode).toBe('idle');
});

test('you cannot switch while recording', async () => {
  await press('Enter');
  expect((button('Learn a beat') as HTMLButtonElement).disabled).toBe(true);
  await press('Escape');
  expect((button('Learn a beat') as HTMLButtonElement).disabled).toBe(false);
});

test('undo does nothing to the loop you do not see', async () => {
  session.change(p => ({ ...p, bpm: 123 }));
  await click('Learn a beat');
  await press('KeyZ', { key: 'z', ctrlKey: true });
  expect(session.state().project.bpm).toBe(123);
  await click('Make a beat');
  await press('KeyZ', { key: 'z', ctrlKey: true });
  expect(session.state().project.bpm).not.toBe(123);
});

test('leaving the page stops practising', async () => {
  await click('Learn a beat');
  await press('Enter');
  Object.defineProperty(document, 'hidden', { value: true, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
  Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  expect(practice.state()).toMatchObject({ mode: 'idle', status: 'Stopped because you left the page.' });
});
