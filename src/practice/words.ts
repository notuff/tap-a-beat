import type { RoundResult, Verdict } from '../groove/judge.ts';
import type { DrumId } from '../types.ts';
import { barsIn, type Beat, type Speed, SPEEDS } from './beats.ts';

/** Drum names inside a sentence. */
export const IN_TEXT: Record<DrumId, string> = {
  kick: 'kick', snare: 'snare', clap: 'clap', hat: 'hi-hat', openhat: 'open hat', tom: 'tom',
};

const PARTS: Record<number, string[]> = {
  3: ['', ' and a third', ' and two thirds'],
  4: ['', ' and a quarter', ' and a half', ' and three quarters'],
};

/** Where in a bar a drum is played, such as "beat 1, beat 3 and a half". Empty when it rests. */
export function placesText(beat: Beat, drum: DrumId, bar = 0): string {
  const { perBeat } = beat;
  const lane = (beat.lanes[drum] ?? '').slice(bar * 4 * perBeat, (bar + 1) * 4 * perBeat);
  const slots = [...lane].flatMap((mark, slot) => (mark === 'x' ? [slot] : []));
  const isEvery = (places: number) => slots.length === (4 * perBeat) / places && slots.every(slot => slot % places === 0);
  if (isEvery(perBeat)) return 'every beat';
  if (perBeat === 4 && isEvery(2)) return 'every half beat';
  if (isEvery(1)) return perBeat === 3 ? 'every third of a beat' : 'every quarter of a beat';
  return slots.map(slot => `beat ${Math.floor(slot / perBeat) + 1}${PARTS[perBeat][slot % perBeat]}`).join(', ');
}

const capital = (text: string): string => text[0].toUpperCase() + text.slice(1);

function describeBar(beat: Beat, bar: number): string {
  const lines = beat.steps.map(drum => [drum, placesText(beat, drum, bar)] as const).filter(([, places]) => places);
  return lines.map(([drum, places]) => `${capital(IN_TEXT[drum])} on ${places}.`).join(' ') || 'nothing.';
}

/** The whole beat in words, for who can't see the picture of it. */
export const describeBeat = (beat: Beat): string => (barsIn(beat) === 1
  ? `${beat.name}, one bar, played twice. ${describeBar(beat, 0)}`
  : `${beat.name}, two bars. Bar 1: ${describeBar(beat, 0)} Bar 2: ${describeBar(beat, 1)}`);

/** "kick, snare and hi-hat" */
export function nameList(drums: DrumId[]): string {
  const names = drums.map(drum => IN_TEXT[drum]);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names.join('');
}

/** How far you are with a beat, or with all pieces of a loop. Empty when you haven't finished anything yet. */
export function progressText(beats: Beat[], isDone: (beat: string, speed: Speed, step: number) => boolean): string {
  const fastest = SPEEDS.findLast(speed => beats.every(beat => isDone(beat.id, speed, beat.steps.length - 1)));
  if (fastest) return `Done at ${fastest} speed`;
  const steps = beats.flatMap(beat => beat.steps.map((_, step) => SPEEDS.some(speed => isDone(beat.id, speed, step))));
  const finished = steps.filter(Boolean).length;
  return finished ? `${finished} of ${steps.length} steps done` : '';
}

/** A steady delay smaller than this is normal: every device has some. */
const NOTABLE_DELAY = 0.08;

const countOf = (r: RoundResult, drum: DrumId, verdict: Verdict): number =>
  r.hits.filter(hit => hit.drum === drum && hit.verdict === verdict).length;

/** How one drum went, such as "6 of 8 right, 1 late, 1 missed". */
export function laneText(r: RoundResult, drum: DrumId): string {
  const total = r.hits.filter(hit => hit.drum === drum).length;
  const right = countOf(r, drum, 'right');
  const rest = (['early', 'late', 'missed'] as const).map(verdict => [countOf(r, drum, verdict), verdict] as const);
  const extra = r.extra.filter(tap => tap.drum === drum).length;
  return [
    right === total ? `All ${total} right` : `${right} of ${total} right`,
    ...[...rest, [extra, 'extra'] as const].filter(([n]) => n > 0).map(([n, word]) => `${n} ${word}`),
  ].join(', ');
}

/** The line next to a drum: who plays it, or how the last round went. */
export function laneNote(r: RoundResult | null, drum: DrumId, beat: Beat, yours: DrumId[]): string {
  if (yours.includes(drum)) return r ? laneText(r, drum) : 'you play this';
  const extra = r?.extra.filter(tap => tap.drum === drum).length ?? 0;
  return `${beat.steps.includes(drum) ? 'the computer plays this' : 'not in this beat'}${extra ? `, ${extra} extra` : ''}`;
}

function delayTip(shift: number): string {
  const ms = Math.round(Math.abs(shift) * 100) * 10;
  return shift > 0
    ? `All your hits come about ${ms} ms after the beat. Tap together with the click instead of waiting for it. Wireless headphones can cause this too.`
    : `All your hits come about ${ms} ms before the beat. Try to tap together with the click.`;
}

/** One piece of advice, about whatever went wrong most. */
export function tip(r: RoundResult): string {
  if (!r.heard) return 'I heard no hits. Tap the pads with a line around them, or press the keys shown on them.';

  const problems: { n: number; text: string }[] = [];
  const hits = (n: number) => (n === 1 ? 'hit' : 'hits');
  for (const drum of new Set([...r.hits, ...r.extra].map(hit => hit.drum))) {
    const name = IN_TEXT[drum];
    const missed = countOf(r, drum, 'missed');
    const extra = r.extra.filter(tap => tap.drum === drum).length;
    problems.push(
      { n: missed, text: `You missed ${missed} ${name} ${hits(missed)}. Press Listen to hear where ${missed === 1 ? 'it goes' : 'they go'}.` },
      { n: countOf(r, drum, 'early'), text: `Your ${name} comes too soon. Wait a little longer for it.` },
      { n: countOf(r, drum, 'late'), text: `Your ${name} comes too late. Get ready for it a little sooner.` },
      { n: extra, text: extra === 1 ? `There was 1 ${name} hit too many.` : `There were ${extra} ${name} hits too many.` },
    );
  }
  const worst = problems.reduce((a, b) => (b.n > a.n ? b : a), { n: 0, text: '' });
  if (worst.n) return worst.text;
  return Math.abs(r.shift) > NOTABLE_DELAY ? delayTip(r.shift) : 'Every hit was right.';
}
