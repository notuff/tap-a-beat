import './dom.ts';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { render } from 'preact';
import { createPractice, type Practice } from '../src/practice/practice.ts';
import { App } from '../src/ui/App.tsx';
import { createSession, type Session } from '../src/ui/session.ts';

let session: Session;
let practice: Practice;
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
  const player = { hit() {}, click() {}, loop() {}, stop() {}, placeAt: () => null };
  session = createSession({ ctx, player, now: () => 2 });
  practice = createPractice({ ctx, player, quiet: () => false });
  render(<App session={session} practice={practice} />, document.body);
  await wait();
});
afterEach(async () => {
  session.stop();
  render(null, document.body);
  await wait();
});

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
