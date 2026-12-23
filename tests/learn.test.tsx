import './dom.ts';
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { render } from 'preact';
import { BEATS } from '../src/practice/beats.ts';
import type { Practice, PracticeState } from '../src/practice/practice.ts';
import { placesText } from '../src/practice/words.ts';
import { defaultSettings } from '../src/store/storage.ts';
import { Learn } from '../src/ui/Learn.tsx';

let calls: string[];
const call = (name: string) => (...args: unknown[]) => { calls.push([name, ...args.map(a => JSON.stringify(a))].join(' ')); };
const practice = {
  start: call('start'), listen: call('listen'), stop: call('stop'), next: call('next'), choose: call('choose'), setClick: call('setClick'), placeNow: () => null,
} as unknown as Practice;

const state = (o: Partial<PracticeState> = {}): PracticeState => ({
  beat: BEATS[0], speed: 'slow', bpm: 50, step: 1, yours: ['kick', 'snare'], mode: 'idle', status: '', result: null,
  streak: 0, stepDone: false, nextUp: 'Next: add the hi-hat', click: true, isDone: (_, __, step) => step === 0, ...o,
});
const show = (o?: Partial<PracticeState>) =>
  render(<Learn practice={practice} state={state(o)} settings={defaultSettings()} onTap={() => {}} />, document.body);
const text = (sel: string) => [...document.querySelectorAll(sel)].map(e => e.textContent);
const press = (label: string) => [...document.querySelectorAll('button')].find(b => b.textContent === label)!.click();

beforeEach(() => { calls = []; });
afterEach(() => render(null, document.body));

test('the big button starts, stops, or goes on to the next step', () => {
  show();
  expect(text('.go')).toEqual(['Start', 'Listen']);
  press('Start');
  show({ mode: 'playing' });
  expect(text('.go')).toEqual(['Stop', 'Listen']);
  press('Stop');
  show({ mode: 'listening' });
  expect(text('.go')).toEqual(['Start', 'Stop']);
  press('Stop');
  show({ stepDone: true });
  expect(text('.go')).toEqual(['Next: add the hi-hat', 'Listen', 'Once more']);
  press('Next: add the hi-hat');
  press('Once more');
  expect(calls).toEqual(['start', 'stop', 'stop', 'next', 'start']);
});

test('after the very last step the big button plays it again', () => {
  show({ stepDone: true, nextUp: null });
  expect(text('.go')).toEqual(['Once more', 'Listen']);
});

test('only your pads get a line around them', () => {
  show();
  expect([...document.querySelectorAll('.yours')].map(e => (e as HTMLElement).dataset.drum)).toEqual(['snare', 'kick']);
});

test('shows how every hit of the last round went', () => {
  show({
    result: {
      hits: [
        { drum: 'kick', slot: 0, verdict: 'right', off: 0 }, { drum: 'kick', slot: 8, verdict: 'early', off: -0.06 },
        { drum: 'snare', slot: 4, verdict: 'late', off: 0.06 }, { drum: 'snare', slot: 20, verdict: 'missed', off: 0 },
      ],
      extra: [{ drum: 'kick', slot: 18 }], shift: 0, heard: 4, mistakes: 4, good: false,
    },
  });
  const marks = (kind: string) => document.querySelectorAll(`.bars .${kind}`).length;
  expect(['right', 'early', 'late', 'missed', 'extra'].map(marks)).toEqual([1, 1, 1, 1, 1]);
  expect(text('.lanes dd')).toEqual(['1 of 2 right, 1 early, 1 extra', '0 of 2 right, 1 late, 1 missed', 'the computer plays this']);
});

test('steps and beats can be chosen, and show what is finished', () => {
  show();
  const steps = [...document.querySelectorAll('.steps button')];
  expect(steps.map(b => b.textContent)).toEqual(['1. Kick, done', '2. Add snare', '3. Add hi-hat']);
  expect(steps.map(b => b.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false']);
  (steps[2] as HTMLElement).click();
  const beats = [...document.querySelectorAll('.beats button')];
  expect(beats).toHaveLength(8);
  expect(beats[1].textContent).toContain('Steady rock');
  (beats[1] as HTMLElement).click();
  expect(calls).toEqual(['choose {"step":2}', 'choose {"beat":"steady"}']);
});

test('the pattern is also there in words', () => {
  expect(placesText(BEATS[0], 'kick')).toBe('beat 1, beat 3');
  expect(placesText(BEATS[2], 'openhat')).toBe('beat 1 and a half, beat 2 and a half, beat 3 and a half, beat 4 and a half');
  show();
  expect(document.querySelector('.bars')!.getAttribute('aria-label')).toContain('Snare on beat 2, beat 4.');
});
