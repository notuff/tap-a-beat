import { useCallback, useEffect, useReducer, useRef, useState } from 'preact/hooks';
import { attachKeys, keyBelongsTo, type OnTap } from '../input/keys.ts';
import type { Practice } from '../practice/practice.ts';
import type { LoopId } from '../types.ts';
import type { DrawWav } from './ExportMenu.tsx';
import { Learn, mainAction } from './Learn.tsx';
import { LoopGrid } from './LoopGrid.tsx';
import { flashPad, Pads } from './Pads.tsx';
import { ProjectMenu } from './ProjectMenu.tsx';
import { saveToFile } from './save-file.ts';
import type { Session } from './session.ts';
import { Settings } from './Settings.tsx';
import { Status } from './Status.tsx';
import { TidyPanel } from './TidyPanel.tsx';
import { TrackView } from './TrackView.tsx';
import { Transport } from './Transport.tsx';

const FIRST_STEPS = 'Press Record, wait for four clicks, then tap along with the keys shown or your fingers.';

interface Actions { enter(): void; escape(): void; undo?(): void; redo?(): void }

/** Enter presses the big button, Escape stops, Ctrl+Z and Ctrl+Y undo and redo. */
function attachShortcuts(actions: () => Actions): () => void {
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat || e.defaultPrevented || document.querySelector('dialog[open]')) return;
    const el = document.activeElement;
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const key = e.key.toLowerCase();
      if (el?.matches('input[type=text], input[type=number], textarea')) return;
      if (key === 'y' || (key === 'z' && e.shiftKey)) actions().redo?.();
      else if (key === 'z') actions().undo?.();
      else return;
      e.preventDefault();
    } else if (e.key === 'Escape') {
      actions().escape();
    } else if (e.key === 'Enter' && !e.altKey && !keyBelongsTo(el, e.code)) {
      e.preventDefault();
      actions().enter();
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

const isLearning = (session: Session): boolean => session.state().settings.part === 'learn';

export function App({ session, practice, drawWav }: { session: Session; practice: Practice; drawWav: DrawWav }) {
  const [open, setOpen] = useState<'projects' | 'settings' | null>(null);
  const [, redraw] = useReducer((n: number, _: void) => n + 1, 0);
  useEffect(() => session.subscribe(() => redraw()), [session]);
  useEffect(() => practice.subscribe(() => redraw()), [practice]);

  const onTap = useCallback<OnTap>((drum, vel, ms) => {
    (isLearning(session) ? practice : session).tap(drum, vel, ms);
    flashPad(drum);
  }, [session, practice]);

  useEffect(() => {
    const onVisibility = () => { if (document.hidden) (isLearning(session) ? practice : session).pageHidden(); };
    const isBusy = () => session.state().mode === 'recording' || practice.state().mode === 'playing';
    const actions = (): Actions => (isLearning(session)
      ? { enter: () => mainAction(practice, practice.state()).run(), escape: () => practice.stop() }
      : { enter: () => session.record(), escape: () => session.stop(), undo: () => session.undo(), redo: () => session.redo() });
    const detach = [
      attachKeys(window, () => session.state().settings.keys, onTap, isBusy),
      attachShortcuts(actions),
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
  }, [session, practice, onTap]);

  const state = session.state();
  const recording = state.mode === 'recording';
  const hasPass = state.loop.passes.length > 0;

  const learning = isLearning(session);
  const learn = practice.state();
  const hasProgress = hasPass || learn.stepDone;

  const focusStart = useRef(false);
  const switchTo = (part: 'make' | 'learn', loop?: LoopId, byKeyboard = false) => {
    // Both parts share one player, so whatever plays has to stop first.
    if (learning) practice.stop();
    else session.stop();
    if (part === 'learn') practice.open(loop);
    focusStart.current = byKeyboard;
    session.setSettings({ part });
  };
  const practise = (loop: LoopId, byKeyboard: boolean) => {
    switchTo('learn', loop, byKeyboard);
    scrollTo(0, 0); // the button was further down, and the pads are at the top
  };

  // Ask the browser not to clear our storage, but only once there is something to keep.
  useEffect(() => {
    if (hasProgress) navigator.storage?.persist?.().catch(() => {});
  }, [hasProgress]);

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
          <h1>Tap a beat {!learning && <small>{state.project.name}</small>}</h1>
          <nav class="parts" aria-label="Parts of this page">
            <button type="button" aria-pressed={!learning} disabled={recording} onClick={() => learning && switchTo('make')}>Make a beat</button>
            <button type="button" aria-pressed={learning} disabled={recording} onClick={() => learning || switchTo('learn')}>Learn a beat</button>
          </nav>
          <div class="tools">
            {!learning && (
              <>
                <button type="button" class="plain" disabled={!state.canUndo} onClick={() => session.undo()}>Undo</button>
                <button type="button" class="plain" disabled={!state.canRedo} onClick={() => session.redo()}>Redo</button>
                <button type="button" class="plain" onClick={() => setOpen('projects')}>Projects</button>
              </>
            )}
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
      {learning ? (
        <Learn practice={practice} state={learn} settings={state.settings} onTap={onTap} focusStart={focusStart.current} />
      ) : (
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
          <section class="band paper" aria-label="Your loops">
            <div class="in"><LoopGrid session={session} state={state} onPractise={practise} /></div>
          </section>
          <section class="band" aria-label="Your track">
            <div class="in"><TrackView session={session} state={state} drawWav={drawWav} /></div>
          </section>
        </main>
      )}
      {open === 'projects' && <ProjectMenu session={session} state={state} onClose={() => setOpen(null)} />}
      {open === 'settings' && <Settings session={session} state={state} onClose={() => setOpen(null)} />}
    </>
  );
}
