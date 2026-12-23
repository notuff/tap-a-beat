import { useCallback, useEffect, useReducer, useState } from 'preact/hooks';
import { attachKeys, keyBelongsTo, type OnTap } from '../input/keys.ts';
import { LoopGrid } from './LoopGrid.tsx';
import { flashPad, Pads } from './Pads.tsx';
import { ProjectMenu } from './ProjectMenu.tsx';
import { saveToFile } from './save-file.ts';
import type { Session } from './session.ts';
import { Settings } from './Settings.tsx';
import { Status } from './Status.tsx';
import { TidyPanel } from './TidyPanel.tsx';
import { Transport } from './Transport.tsx';

const FIRST_STEPS = 'Press Record, wait for four clicks, then tap along with the keys shown or your fingers.';

/** Enter records, Escape stops, Ctrl+Z and Ctrl+Y undo and redo. */
function attachShortcuts(session: Session): () => void {
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat || e.defaultPrevented || document.querySelector('dialog[open]')) return;
    const el = document.activeElement;
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const key = e.key.toLowerCase();
      if (el?.matches('input[type=text], input[type=number], textarea')) return;
      if (key === 'y' || (key === 'z' && e.shiftKey)) session.redo();
      else if (key === 'z') session.undo();
      else return;
      e.preventDefault();
    } else if (e.key === 'Escape') {
      session.stop();
    } else if (e.key === 'Enter' && !e.altKey && !keyBelongsTo(el, e.code)) {
      e.preventDefault();
      session.record();
    }
  };
  addEventListener('keydown', onKeyDown);
  return () => removeEventListener('keydown', onKeyDown);
}

/** After a mouse click a button keeps the focus, and then the Space for the kick would press it again. */
function releaseFocus(): void {
  const el = document.activeElement;
  if (el instanceof HTMLElement && el.matches('button:not([data-place]), summary, select, input[type=checkbox]') && !el.matches(':focus-visible')) el.blur();
}

export function App({ session }: { session: Session }) {
  const [open, setOpen] = useState<'projects' | 'settings' | null>(null);
  const [, redraw] = useReducer((n: number, _: void) => n + 1, 0);
  useEffect(() => session.subscribe(() => redraw()), [session]);

  const onTap = useCallback<OnTap>((drum, vel, ms) => {
    session.tap(drum, vel, ms);
    flashPad(drum);
  }, [session]);

  useEffect(() => {
    const onVisibility = () => { if (document.hidden) session.pageHidden(); };
    const detach = [
      attachKeys(window, () => session.state().settings.keys, onTap, () => session.state().mode === 'recording'),
      attachShortcuts(session),
    ];
    // Not every browser lets the first touch turn the sound on. Lifting the finger always may.
    const wake = () => session.wake();
    addEventListener('pointerup', wake);
    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('click', releaseFocus);
    document.addEventListener('change', releaseFocus);
    return () => {
      detach.forEach(fn => fn());
      removeEventListener('pointerup', wake);
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('click', releaseFocus);
      document.removeEventListener('change', releaseFocus);
    };
  }, [session, onTap]);

  const state = session.state();
  const recording = state.mode === 'recording';
  const hasPass = state.loop.passes.length > 0;

  // Ask the browser not to clear our storage, but only once there is something to keep.
  useEffect(() => {
    if (hasPass) navigator.storage?.persist?.().catch(() => {});
  }, [hasPass]);

  useEffect(() => {
    if (!state.saveFailed) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [state.saveFailed]);

  const message = state.status || (hasPass ? '' : FIRST_STEPS);

  return (
    <>
      <header class="band">
        <div class="in top">
          <h1>Tap a beat <small>{state.project.name}</small></h1>
          <div class="tools">
            <button type="button" class="plain" disabled={!state.canUndo} onClick={() => session.undo()}>Undo</button>
            <button type="button" class="plain" disabled={!state.canRedo} onClick={() => session.redo()}>Redo</button>
            <button type="button" class="plain" onClick={() => setOpen('projects')}>Projects</button>
            <button type="button" class="plain" onClick={() => setOpen('settings')}>Settings</button>
          </div>
        </div>
        {state.saveFailed && (
          <div class="in warning" role="alert">
            <p>Your browser won't save this beat. Use Save to file to keep it.</p>
            <button type="button" class="plain" onClick={() => saveToFile(state.project)}>Save to file</button>
          </div>
        )}
      </header>
      <main>
        <section class="band" aria-label="Tap">
          <div class="in tap">
            <Transport session={session} state={state} />
            <Status message={message} recording={recording} />
            <div class="play">
              <Pads settings={state.settings} onTap={onTap} />
              <TidyPanel session={session} state={state} />
            </div>
          </div>
        </section>
        <section class="band paper" aria-label="Your loop">
          <div class="in"><LoopGrid session={session} state={state} /></div>
        </section>
      </main>
      {open === 'projects' && <ProjectMenu session={session} state={state} onClose={() => setOpen(null)} />}
      {open === 'settings' && <Settings session={session} state={state} onClose={() => setOpen(null)} />}
    </>
  );
}
