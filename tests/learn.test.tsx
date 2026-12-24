import './dom.ts';
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { render } from 'preact';
import { BEATS, LEVELS } from '../src/practice/beats.ts';
import { ownLoops } from '../src/practice/own.ts';
import type { Practice, PracticeState } from '../src/practice/practice.ts';
import { placesText } from '../src/practice/words.ts';
import { defaultSettings } from '../src/store/storage.ts';
import { Learn } from '../src/ui/Learn.tsx';
import { loopWith, projectWith } from './loops.ts';

let calls: string[];
const call = (name: string) => (...args: unknown[]) => { calls.push([name, ...args.map(a => JSON.stringify(a))].join(' ')); };
const practice = {
  start: call('start'), listen: call('listen'), stop: call('stop'), next: call('next'), choose: call('choose'), setClick: call('setClick'), open: call('open'), placeNow: () => null,
} as unknown as Practice;

const state = (o: Partial<PracticeState> = {}): PracticeState => ({
  beat: BEATS[0], own: [], speed: 'slow', bpm: 50, step: 1, yours: ['kick', 'snare'], mode: 'idle', status: '', result: null,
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
  expect(beats).toHaveLength(BEATS.length);
  (beats.find(b => b.textContent.includes('Steady rock')) as HTMLElement).click();
  expect(calls).toEqual(['choose {"step":2}', 'choose {"beat":"steady"}']);
});

test('the beats stand under their level', () => {
  show();
  expect(text('h3')).toEqual([...LEVELS]);
  const shown = [...document.querySelectorAll('h3')].map(h => h.nextElementSibling!.querySelectorAll('button').length);
  expect(shown).toEqual(LEVELS.map(level => BEATS.filter(b => b.level === level).length));
});

test('your own loops come first, and only when there are any', () => {
  show();
  expect(text('h2')).not.toContain('Your loops');
  expect(text('.field > span')).toEqual(['Steps']);

  const half = loopWith('B', 4, { kick: [0, 8], tom: [4] });
  half.edits = [{ kind: 'add', id: 'x', drum: 'tom', slot: 63, vel: 0.75 }];
  const own = ownLoops(projectWith(loopWith('A', 2, { kick: [0, 8] }), half));
  const [, second] = own[1].pieces;
  show({ own, beat: second.beat, step: 0, yours: ['kick'], isDone: (id, _, step) => id === own[1].pieces[0].beat.id && step === 1 });
  expect(text('h2')).toEqual(['Loop B, bars 3-4', 'Your loops', 'Choose a beat']);
  const cards = [...document.querySelectorAll('.beats')][0].querySelectorAll('button');
  expect([...cards].map(b => b.textContent)).toEqual(['Loop A2 barsNot started', 'Loop B4 bars1 of 4 steps done']);
  expect([...cards].map(b => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
  cards[0].click();
  expect(calls).toEqual(['open "A"']);

  expect(text('.field > span')).toEqual(['Part', 'Steps']);
  const parts = [...document.querySelectorAll('.steps')][0].querySelectorAll('button');
  expect([...parts].map(b => b.textContent)).toEqual(['Bars 1-2, done', 'Bars 3-4']);
  expect([...parts].map(b => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
  parts[0].click();
  expect(calls[1]).toBe(`choose ${JSON.stringify({ beat: own[1].pieces[0].beat.id })}`);
});

test('speeds that come out the same are shown once', () => {
  show();
  expect(text('#speed option')).toEqual(['Slow (50)', 'Medium (64)', 'Full speed (80)']);
  show({ beat: { ...BEATS[0], bpm: 60 } });
  expect(text('#speed option')).toEqual(['Slow (50)', 'Full speed (60)']);
});

test('the pattern is also there in words', () => {
  expect(placesText(BEATS[0], 'kick')).toBe('beat 1, beat 3');
  expect(placesText(BEATS.find(b => b.id === 'dance')!, 'openhat')).toBe('beat 1 and a half, beat 2 and a half, beat 3 and a half, beat 4 and a half');
  show();
  expect(document.querySelector('.bars')!.getAttribute('aria-label')).toContain('Snare on beat 2, beat 4.');
});
