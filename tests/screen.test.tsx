import './dom.ts';
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { render } from 'preact';
import { newProject } from '../src/store/project.ts';
import { saveProject } from '../src/store/storage.ts';
import { ProjectMenu } from '../src/ui/ProjectMenu.tsx';
import { createSession, type Session } from '../src/ui/session.ts';
import { Transport } from '../src/ui/Transport.tsx';

let session: Session;
const ctx = { currentTime: 1, state: 'running' as const, resume: async () => {} };
const player = { hit() {}, click() {}, loop() {}, stop() {}, placeAt: () => null };
const wait = () => new Promise(done => setTimeout(done, 30));

beforeEach(() => {
  localStorage.clear();
  saveProject(newProject(1, 'Old beat'), null, 1);
  session = createSession({ ctx, player, now: () => 2 });
});
afterEach(() => render(null, document.body));

test('Enter in the tempo sets it and gives the keys back to the drums', async () => {
  render(<Transport session={session} state={session.state()} />, document.body);
  const tempo = document.querySelector<HTMLInputElement>('#tempo')!;
  tempo.focus();
  const enter = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true });
  tempo.dispatchEvent(enter);
  expect(document.activeElement === tempo).toBe(false);
  expect(enter.defaultPrevented).toBe(true); // or the same Enter would start a recording
});

test('the delete question gets the focus, on the safe answer, and gives it back', async () => {
  render(<ProjectMenu session={session} state={session.state()} onClose={() => {}} />, document.body);
  const del = document.querySelector<HTMLElement>('[aria-label="Delete Old beat"]')!;
  del.focus();
  del.click();
  await wait();
  expect(document.activeElement!.textContent).toBe('Keep it');
  (document.activeElement as HTMLElement).click();
  await wait();
  expect(!document.querySelector('.question')).toBe(true);
  expect(document.activeElement === del).toBe(true);
});
