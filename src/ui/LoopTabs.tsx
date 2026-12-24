import { useLayoutEffect, useRef } from 'preact/hooks';
import type { Session, SessionState } from './session.ts';

const MOST_LOOPS = 4;

/** Chooses which loop is on the screen, and which one you record into. */
export function LoopTabs({ session, state }: { session: Session; state: SessionState }) {
  const { loops } = state.project;
  const shown = state.loop.id;
  const locked = state.mode === 'recording';
  const root = useRef<HTMLDivElement>(null);
  const keepFocus = useRef(false);

  // These buttons can go away when you press them. Someone using the keyboard then goes to the loop on the screen.
  useLayoutEffect(() => {
    if (!keepFocus.current) return;
    keepFocus.current = false;
    if (!root.current!.contains(document.activeElement)) root.current!.querySelector<HTMLElement>('[aria-pressed=true]')!.focus();
  });
  const run = (action: () => void) => (e: MouseEvent) => {
    keepFocus.current = e.detail === 0;
    action();
  };

  return (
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
        <button type="button" class="plain" key="remove" disabled={locked} onClick={run(() => session.removeLoop(shown))}>Remove loop {shown}</button>
      )}
    </div>
  );
}
