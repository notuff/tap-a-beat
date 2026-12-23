import './dom.ts';
import { expect, test } from 'bun:test';
import { render } from 'preact';
import { Status } from '../src/ui/Status.tsx';

const LONG = 'Press Record, wait for four clicks, then tap along.';

test('a screen can keep the room of its longest message all the time', () => {
  const root = document.createElement('div');
  render(<Status message="" recording={false} hold={LONG} />, root);
  expect(root.querySelector('.hold')!.textContent).toBe(LONG);
  render(<Status message="Round 1." recording hold={LONG} spoken="Playing" />, root);
  expect(root.querySelectorAll('.hold')).toHaveLength(1);
  expect(root.querySelector('.hold')!.textContent).toBe(LONG);
  expect(root.querySelector('[role=status]')!.textContent).toBe('Playing');
});

test('the room of the last message stays taken during a recording, so the pads do not move', () => {
  const root = document.createElement('div');
  render(<Status message={LONG} recording={false} />, root);
  expect(root.querySelector('.hold')).toBeNull();

  render(<Status message="Get ready: 4" recording />, root);
  render(<Status message="Get ready: 3" recording />, root);
  expect(root.querySelector('.status')!.getAttribute('aria-hidden')).toBe('true');
  expect(root.querySelector('.hold')!.textContent).toBe(LONG);
  expect(root.querySelector('[role=status]')!.textContent).toBe('Recording');

  render(<Status message="Tidied up." recording={false} />, root);
  expect(root.querySelector('.hold')).toBeNull();
  expect(root.querySelector('[role=status]')!.textContent).toBe('Tidied up.');
});
