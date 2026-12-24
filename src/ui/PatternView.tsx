import { useEffect, useRef } from 'preact/hooks';
import { BARS, barsIn, type Beat, hitsOf } from '../practice/beats.ts';
import type { PracticeState } from '../practice/practice.ts';
import { describeBeat } from '../practice/words.ts';
import type { DrumId } from '../types.ts';
import { DRUM_NAMES } from './drums.ts';

/** Each has its own shape, and the same word as class and as name. */
const KINDS = ['right', 'early', 'late', 'missed', 'extra'];

/** Shows the place you hear now. Works on the page directly, because it runs with every frame. */
function useMarker(placeNow: () => number | null, active: boolean, perBar: number) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!active) return;
    const markers = [...root.current!.querySelectorAll<HTMLElement>('.at')];
    const draw = (place: number | null) => {
      const slot = place === null ? -1 : Math.floor(place * perBar * BARS);
      markers.forEach((marker, bar) => {
        marker.hidden = Math.floor(slot / perBar) !== bar;
        marker.style.gridColumn = String((slot % perBar) + 2);
      });
    };
    let frame = 0;
    const move = () => {
      draw(placeNow());
      frame = requestAnimationFrame(move);
    };
    move();
    return () => {
      cancelAnimationFrame(frame);
      draw(null);
    };
  }, [placeNow, active, perBar]);
  return root;
}

/** The two bars of a round: your hits, those of the computer, and how your last round went. */
export function PatternView({ state, placeNow }: { state: PracticeState; placeNow: () => number | null }) {
  const { beat, yours, result, mode } = state;
  const perBar = 4 * beat.perBeat;
  const root = useMarker(placeNow, mode !== 'idle', perBar);

  const marks = new Map<string, string[]>();
  const mark = (drum: DrumId, slot: number, kind: string) => {
    const key = `${drum}/${slot}`;
    marks.set(key, [...(marks.get(key) ?? []), kind]);
  };
  const judged = result?.hits ?? [];
  const isJudged = (drum: DrumId) => judged.some(hit => hit.drum === drum);
  for (const { drum, slot } of hitsOf(beat, beat.steps)) {
    if (!yours.includes(drum)) mark(drum, slot, 'other');
    else if (!isJudged(drum)) mark(drum, slot, 'todo');
  }
  for (const { drum, slot, verdict } of judged) mark(drum, slot, verdict);
  for (const { drum, slot } of result?.extra ?? []) mark(drum, slot, 'extra');

  return (
    <>
      <div class="bars" role="img" aria-label={describeBeat(beat)} ref={root} style={{ '--places': perBar }}>
        {Array.from({ length: BARS }, (_, bar) => (
          <div class="bar" key={bar}>
            <div class="at" hidden style={{ gridRow: `1 / ${beat.steps.length + 2}` }} />
            <div class="count">
              {[1, 2, 3, 4].map(n => <b key={n} style={{ gridColumn: `span ${beat.perBeat}` }}>{n}</b>)}
            </div>
            {beat.steps.map((drum, lane) => (
              <div class={yours.includes(drum) ? 'row own' : 'row'} key={drum} style={{ gridRow: lane + 2 }}>
                <span>{DRUM_NAMES[drum]}</span>
                {Array.from({ length: perBar }, (_, i) => (
                  <div key={i} class={Math.floor(i / beat.perBeat) % 2 ? 'cell' : 'cell even'}>
                    {marks.get(`${drum}/${bar * perBar + i}`)?.map((kind, n) => <i key={n} class={kind} />)}
                  </div>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
      {result && (
        <p class="legend" aria-hidden="true">
          {KINDS.map(kind => <span key={kind}><i class={kind} />{kind}</span>)}
        </p>
      )}
    </>
  );
}

/** The bars of a beat, small. Only for the eye. */
export function MiniPattern({ beat }: { beat: Beat }) {
  return (
    <span class="mini" aria-hidden="true" style={{ '--places': barsIn(beat) * 4 * beat.perBeat }}>
      {beat.steps.flatMap(drum => [...beat.lanes[drum]!].map((c, i) => <i key={`${drum}/${i}`} class={c === 'x' ? 'on' : undefined} />))}
    </span>
  );
}
