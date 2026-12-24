import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { totalSlots } from '../groove/pass.ts';
import { addEdit } from '../store/project.ts';
import type { DrumId, Edit, LoopId, PlayHit } from '../types.ts';
import { DRUM_NAMES, LANE_ORDER } from './drums.ts';
import { addHit, changeLoudness, gridAction, moveHit, type Place, placeName } from './gridKeys.ts';
import { LoopTabs } from './LoopTabs.tsx';
import type { Session, SessionState } from './session.ts';

const keyOf = (drum: DrumId, slot: number) => `${drum}/${slot}`;
const HELP = 'Click a hit to change it, or an empty place to add one. On the keyboard: arrows to move around, Enter to add, Delete to remove, + and - for loudness, Alt with left or right to move a hit.';

/** Marks the place you hear now. Works on the page directly, because it runs with every frame. */
function useNowPlaying(session: Session, active: boolean, total: number) {
  const marker = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    const move = () => {
      const place = session.placeNow();
      marker.current!.hidden = place === null;
      if (place !== null) marker.current!.style.gridColumn = String(Math.floor(place * total) + 2);
      frame = requestAnimationFrame(move);
    };
    move();
    return () => cancelAnimationFrame(frame);
  }, [session, active, total]);
  return marker;
}

export function LoopGrid({ session, state, onPractise }: {
  session: Session; state: SessionState; onPractise: (loop: LoopId, byKeyboard: boolean) => void;
}) {
  const { project, loop, hits, mode } = state;
  const { perBeat } = project;
  const total = totalSlots(loop.bars, perBeat);
  const [at, setAt] = useState<Place | null>(null);
  const moveFocus = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  const marker = useNowPlaying(session, mode === 'playing' || mode === 'recording', total);

  const hitAt = new Map<string, PlayHit>();
  for (const hit of hits) hitAt.set(keyOf(hit.drum, hit.slot), hit);
  const current = at && at.slot < total ? at : null;
  const chosen = current ? hitAt.get(keyOf(current.drum, current.slot)) : undefined;
  const tabStop = current ?? { drum: LANE_ORDER[0], slot: 0 };

  useLayoutEffect(() => {
    if (!moveFocus.current || !current) return;
    moveFocus.current = false;
    root.current!.querySelector<HTMLElement>(`[data-place="${keyOf(current.drum, current.slot)}"]`)?.focus();
  }, [at]);

  const edit = (e: Edit) => {
    session.change(p => addEdit(p, loop.id, e));
    // The eye, and the keyboard focus, go along with a hit that moves.
    if (e.kind === 'move' && current) setAt({ drum: current.drum, slot: e.slot });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const place = (e.target as HTMLElement).dataset.place;
    if (!place || e.ctrlKey || e.metaKey) return;
    const [drum, slot] = place.split('/') as [DrumId, string];
    const action = gridAction(e, { drum, slot: Number(slot), hit: hitAt.get(place) }, total);
    // Alt with an arrow would otherwise leave the page.
    if (action || (e.altKey && e.key.startsWith('Arrow'))) e.preventDefault();
    if (!action) return;
    moveFocus.current = true;
    if ('focus' in action) return setAt(action.focus);
    setAt({ drum, slot: Number(slot) });
    edit(action);
  };

  const onClick = (e: MouseEvent) => {
    const place = (e.target as Element).closest<HTMLElement>('[data-place]')?.dataset.place;
    if (!place) return;
    const [drum, slot] = place.split('/') as [DrumId, string];
    setAt({ drum, slot: Number(slot) });
    if (!hitAt.has(place)) edit(addHit({ drum, slot: Number(slot) }));
  };

  const remove = (e: MouseEvent) => {
    // These buttons disappear with the hit. Someone using the keyboard goes back to its place.
    if (e.detail === 0) moveFocus.current = true;
    setAt({ ...current! });
    edit({ kind: 'delete', hit: chosen!.id });
  };

  return (
    <div class="loop">
      <div class="heading">
        <h2>Loop {loop.id}</h2>
        <LoopTabs session={session} state={state} />
        {hits.length > 0 && (
          <button type="button" class="plain" disabled={mode === 'recording'} onClick={e => onPractise(loop.id, e.detail === 0)}>
            Practise this loop
          </button>
        )}
      </div>
      <div class="scroller">
        <div
          class="grid" role="grid" aria-label={`Loop ${loop.id}`} aria-describedby="grid-help" ref={root}
          style={{ '--places': total }} onKeyDown={onKeyDown} onClick={onClick}
        >
          <div class="now" ref={marker} hidden />
          {LANE_ORDER.map((drum, lane) => (
            <div role="row" class="lane" key={drum} style={{ gridRow: lane + 1 }}>
              <span role="rowheader">{DRUM_NAMES[drum]}</span>
              {Array.from({ length: total }, (_, slot) => {
                const place = keyOf(drum, slot);
                const hit = hitAt.get(place);
                const isCurrent = current?.drum === drum && current.slot === slot;
                const kind = `${slot % (perBeat * 4) === 0 ? 'bar' : ''} ${Math.floor(slot / perBeat) % 2 ? '' : 'even'}`;
                return (
                  <button
                    type="button" role="gridcell" key={slot} data-place={place} class={kind}
                    aria-selected={isCurrent} tabIndex={tabStop.drum === drum && tabStop.slot === slot ? 0 : -1}
                    aria-label={`${DRUM_NAMES[drum]}, ${placeName(slot, perBeat)}${hit ? `, hit, loudness ${Math.round(hit.vel * 100)}%` : ''}`}
                  >
                    {hit && <i style={{ '--loud': hit.vel }} />}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div class="chosen">
        {chosen ? (
          <>
            <b>{DRUM_NAMES[chosen.drum]}, {placeName(chosen.slot, perBeat)}</b>
            <div class="tools" role="toolbar" aria-label="Change this hit">
              <button type="button" class="plain" onClick={() => edit(moveHit(chosen, -1, total))}>Earlier place</button>
              <button type="button" class="plain" onClick={() => edit(moveHit(chosen, 1, total))}>Later place</button>
              <button type="button" class="plain" disabled={chosen.vel >= 1} onClick={() => edit(changeLoudness(chosen, 1))}>Louder</button>
              <button type="button" class="plain" disabled={chosen.vel <= 0.1} onClick={() => edit(changeLoudness(chosen, -1))}>Softer</button>
              <button type="button" class="plain" onClick={remove}>Remove</button>
            </div>
          </>
        ) : null}
        <p id="grid-help" class={chosen ? 'unseen' : undefined}>{HELP}</p>
      </div>
    </div>
  );
}
