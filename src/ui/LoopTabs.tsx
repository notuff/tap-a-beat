import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { LoopId, Project } from '../types.ts';
import { Dialog } from './Dialog.tsx';
import type { Session, SessionState } from './session.ts';

const MOST_LOOPS = 4;

/** What goes away together with a loop. Empty when nothing is lost. */
function lostWith({ loops, track }: Project, id: LoopId): string {
  const { passes, edits } = loops.find(loop => loop.id === id)!;
  const blocks = track.filter(block => block.loop === id).length;
  const hasHits = passes.length + edits.length > 0;
  if (!blocks) return hasHits ? 'Its hits go too.' : '';
  const those = blocks === 1 ? 'block' : `${blocks} blocks`;
  if (hasHits) return `Its hits and its ${those} in the track go too.`;
  return `Its ${those} in the track ${blocks === 1 ? 'goes' : 'go'} too.`;
}

/** Chooses which loop is on the screen, and which one you record into. */
export function LoopTabs({ session, state }: { session: Session; state: SessionState }) {
  const { loops } = state.project;
  const shown = state.loop.id;
  const locked = state.mode === 'recording';
  const root = useRef<HTMLDivElement>(null);
  const keepFocus = useRef(false);
  const [asking, setAsking] = useState(false);

  // These buttons can go away when you press them. Someone using the keyboard then goes to the loop on the screen.
  useLayoutEffect(() => {
    if (!keepFocus.current) return;
    keepFocus.current = false;
    if (!root.current!.contains(document.activeElement)) root.current!.querySelector<HTMLElement>('[aria-pressed=true]')!.focus();
  });
  const run = (action: () => void) => (e: MouseEvent) => {
    if (e.detail > 1) return; // after the first click of a double click, another button can be in its place
    keepFocus.current = e.detail === 0;
    action();
  };
  const lost = lostWith(state.project, shown);
  const remove = () => {
    setAsking(false);
    session.removeLoop(shown);
  };

  return (
    <>
      <div class="tools" role="group" aria-label="Your loops" ref={root}>
        {loops.map(({ id }) => (
          <button
            type="button" class="plain" key={id} aria-label={`Loop ${id}`} aria-pressed={id === shown} disabled={locked}
            onClick={() => session.showLoop(id)}
          >
            {id}
          </button>
        ))}
        {loops.length < MOST_LOOPS && (
          <button type="button" class="plain" key="add" disabled={locked} onClick={run(() => session.addLoop())}>Add a loop</button>
        )}
        {loops.length > 1 && (
          <button type="button" class="plain" key="remove" disabled={locked} onClick={run(() => (lost ? setAsking(true) : remove()))}>Remove loop {shown}</button>
        )}
      </div>
      {asking && (
        <Dialog title={`Remove loop ${shown}?`} onClose={() => setAsking(false)}>
          <p>{lost} Undo brings everything back, as long as this beat stays open.</p>
          <div class="tools">
            <button type="button" class="plain" onClick={run(remove)}>Remove it</button>
            <button type="button" class="plain" onClick={run(() => setAsking(false))}>Keep it</button>
          </div>
        </Dialog>
      )}
    </>
  );
}
