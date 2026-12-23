import { useMemo } from 'preact/hooks';
import { analyseLoop, describeHabit } from '../groove/habit.ts';
import type { DrumId, Loop } from '../types.ts';
import { DRUM_NAMES, LANE_ORDER } from './drums.ts';
import type { Session, SessionState } from './session.ts';

/** False while a layer of this drum could only be centred on itself, because no kick was recorded with it. */
const hasReference = (loop: Loop, drum: DrumId): boolean =>
  loop.passes.every(pass => pass.shiftFrom !== 'self' || !pass.taps.some(tap => tap.drum === drum));

export function TidyPanel({ session, state }: { session: Session; state: SessionState }) {
  const { project, loop, exact } = state;
  const { notes } = useMemo(() => analyseLoop(loop, project.perBeat), [loop, project.perBeat]);
  const drums = LANE_ORDER.filter(drum => notes.some(n => n.drum === drum));
  const percent = Math.round(project.tidy * 100);

  return (
    <div class="tidy">
      <div class={exact ? 'slider dim' : 'slider'}>
        <label for="tidy">How much to tidy</label>
        <output for="tidy">{percent}%</output>
        <input
          id="tidy" type="range" min="0" max="100" value={percent}
          aria-valuetext={`${percent}%, from as played to only my habit`}
          onInput={e => {
            const tidy = Number(e.currentTarget.value) / 100;
            session.change(p => ({ ...p, tidy }), 'tidy');
          }}
        />
        <span>As played</span>
        <span>Only my habit</span>
      </div>
      <label class="check">
        <input type="checkbox" role="switch" checked={exact} onChange={e => session.setExact(e.currentTarget.checked)} />
        Compare with exact beat
      </label>
      {drums.length > 0 && (
        <dl class="habits">
          {drums.map(drum => (
            <div key={drum}>
              <dt>{DRUM_NAMES[drum]}</dt>
              <dd>{describeHabit(notes, drum, hasReference(loop, drum))}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
