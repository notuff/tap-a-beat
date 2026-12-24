import { Fragment } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { OnTap } from '../input/keys.ts';
import { type Beat, BEATS, LEVELS, type Speed, speedBpm, speedsOf } from '../practice/beats.ts';
import type { Practice, PracticeState } from '../practice/practice.ts';
import { IN_TEXT, laneNote, nameList, progressText, tip } from '../practice/words.ts';
import type { Settings } from '../store/storage.ts';
import { DRUM_NAMES, LANE_ORDER } from './drums.ts';
import { Pads } from './Pads.tsx';
import { MiniPattern, PatternView } from './PatternView.tsx';
import { Status } from './Status.tsx';

const howTo = (drums: string) => `Press Start, wait for four clicks, then play the ${drums}.`;
/** The longest text of the status line for most beats. Its room is always kept, so that the pads never move. */
const LONGEST = howTo(nameList(['kick', 'clap', 'openhat']));
const roomFor = (beat: Beat): string => {
  const whole = howTo(nameList(beat.steps));
  return whole.length > LONGEST.length ? whole : LONGEST;
};
const SPEED_NAMES: Record<Speed, string> = { slow: 'Slow', medium: 'Medium', full: 'Full speed' };

/** What the big button does now. Enter does the same. */
export function mainAction(practice: Practice, state: PracticeState): { label: string; run: () => void } {
  if (state.mode === 'playing') return { label: 'Stop', run: () => practice.stop() };
  if (state.stepDone && state.nextUp) return { label: state.nextUp, run: () => void practice.next() };
  return { label: state.stepDone ? 'Once more' : 'Start', run: () => void practice.start() };
}

/** One beat, or one loop with all its pieces, to choose from. */
function BeatCard({ name, about, beats, state, onChoose }: {
  name: string; about?: string; beats: Beat[]; state: PracticeState; onChoose: (byKeyboard: boolean) => void;
}) {
  return (
    <li>
      <button type="button" aria-pressed={beats.some(b => b.id === state.beat.id)} onClick={e => onChoose(e.detail === 0)}>
        <b>{name}</b>
        {about && <span>{about}</span>}
        <MiniPattern beat={beats[0]} />
        <span class="progress">{progressText(beats, state.isDone) || 'Not started'}</span>
      </button>
    </li>
  );
}

export function Learn({ practice, state, settings, onTap, focusStart }: {
  practice: Practice; state: PracticeState; settings: Settings; onTap: OnTap;
  /** True when you came here with the keyboard, by a button that is gone now. */
  focusStart?: boolean;
}) {
  const { beat, own, step, speed, yours, mode, result } = state;
  const pieces = own.find(loop => loop.pieces.some(piece => piece.beat.id === beat.id))?.pieces ?? [];
  const main = mainAction(practice, state);
  const mainButton = useRef<HTMLButtonElement>(null);
  const playing = mode === 'playing';
  const listening = mode === 'listening';
  const message = state.status || howTo(nameList(yours));
  const alsoHit = LANE_ORDER.filter(drum => !beat.steps.includes(drum) && result?.extra.some(tap => tap.drum === drum));

  useEffect(() => { if (focusStart) mainButton.current!.focus(); }, []);

  const goTo = (choose: () => void) => (byKeyboard: boolean) => {
    choose();
    // The pads are at the top, and so is the button you need next.
    scrollTo(0, 0);
    if (byKeyboard) mainButton.current!.focus();
  };

  return (
    <main>
      <section class="band" aria-label="Play along">
        <div class="in tap learn">
          <div class="transport">
            <div class="gos">
              <button type="button" class="go" ref={mainButton} onClick={main.run}>{main.label}</button>
              <button type="button" class="go alt" onClick={() => (listening ? practice.stop() : void practice.listen())}>
                {listening ? 'Stop' : 'Listen'}
              </button>
              {state.stepDone && state.nextUp && (
                <button type="button" class="go alt" onClick={() => void practice.start()}>Once more</button>
              )}
            </div>
            <div class="song">
              {pieces.length > 1 && (
                <div class="field">
                  <span id="pieces">Part</span>
                  <div class="steps" role="group" aria-labelledby="pieces">
                    {pieces.map(({ label, beat: piece }) => {
                      const done = state.isDone(piece.id, speed, piece.steps.length - 1);
                      return (
                        <button
                          type="button" key={piece.id} class={done ? 'plain finished' : 'plain'}
                          aria-pressed={piece.id === beat.id} onClick={() => practice.choose({ beat: piece.id })}
                        >
                          <span>{label}{done && <span class="unseen">, done</span>}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <div class="field">
                <span id="steps">Steps</span>
                <div class="steps" role="group" aria-labelledby="steps">
                  {beat.steps.map((drum, n) => (
                    <button
                      type="button" key={drum} class={state.isDone(beat.id, speed, n) ? 'plain finished' : 'plain'}
                      aria-pressed={n === step} onClick={() => practice.choose({ step: n })}
                    >
                      <span>
                        {n + 1}. {n ? `Add ${IN_TEXT[drum]}` : DRUM_NAMES[drum]}
                        {state.isDone(beat.id, speed, n) && <span class="unseen">, done</span>}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
              <div class="field">
                <label for="speed">Speed</label>
                <select id="speed" value={speed} onChange={e => practice.choose({ speed: e.currentTarget.value as Speed })}>
                  {speedsOf(beat).map(s => <option key={s} value={s}>{SPEED_NAMES[s]} ({speedBpm(beat, s)})</option>)}
                </select>
              </div>
              <label class="check">
                <input type="checkbox" checked={state.click} onChange={e => practice.setClick(e.currentTarget.checked)} />
                Click on every beat
              </label>
            </div>
          </div>
          <Status message={message} recording={playing} hold={roomFor(beat)} spoken={playing ? (result ? tip(result) : 'Playing') : message} />
          <div class="play">
            <Pads settings={settings} onTap={onTap} yours={yours} />
            <div class="part">
              <h2>{beat.name}</h2>
              <PatternView state={state} placeNow={practice.placeNow} />
              {result && <p class="tip">{tip(result)}</p>}
              <dl class="lanes">
                {[...beat.steps, ...alsoHit].map(drum => (
                  <div key={drum}><dt>{DRUM_NAMES[drum]}</dt><dd>{laneNote(result, drum, beat, yours)}</dd></div>
                ))}
              </dl>
            </div>
          </div>
        </div>
      </section>
      <section class="band paper" aria-label="Beats">
        <div class="in choices">
          {own.length > 0 && (
            <>
              <h2>Your loops</h2>
              <ul class="beats">
                {own.map(({ loop, name, bars, pieces }) => (
                  <BeatCard
                    key={loop} name={name} about={`${bars} bars`} beats={pieces.map(piece => piece.beat)} state={state}
                    onChoose={goTo(() => practice.open(loop))}
                  />
                ))}
              </ul>
            </>
          )}
          <h2>Choose a beat</h2>
          {LEVELS.map(level => (
            <Fragment key={level}>
              <h3>{level}</h3>
              <ul class="beats">
                {BEATS.filter(b => b.level === level).map(b => (
                  <BeatCard key={b.id} name={b.name} beats={[b]} state={state} onChoose={goTo(() => practice.choose({ beat: b.id }))} />
                ))}
              </ul>
            </Fragment>
          ))}
        </div>
      </section>
    </main>
  );
}
