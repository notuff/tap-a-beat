import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { buildBlocks, loopsWithHits } from '../arrange/build.ts';
import { newId } from '../store/project.ts';
import { addBlock, hasRoom, MAX_TRACK_BARS, moveBlock, NEW_BLOCK_BARS, removeBlock, trackBars } from '../store/track.ts';
import { keyBelongsTo } from '../input/keys.ts';
import type { Block, Variation } from '../types.ts';
import { BlockTools } from './BlockTools.tsx';
import { useDrag } from './drag.ts';
import { type DrawWav, ExportMenu } from './ExportMenu.tsx';
import { type Session, type SessionState, TRACK_HINTS } from './session.ts';
import { barsText, trackTime } from './track-text.ts';

const NAMES: Record<Variation, string> = { full: 'Full', light: 'Light', bare: 'Bare', lift: 'Lift' };
const HELP = 'Click a block to change it. To move it, drag it by the dots, or press Alt with left or right.';

/** Marks the block you hear now. Works on the page directly, because it runs with every frame. */
function useNowPlaying(session: Session, active: boolean, list: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    let marked: Element | undefined;
    const mark = (el: Element | undefined) => {
      if (el === marked) return;
      marked?.removeAttribute('data-now');
      el?.setAttribute('data-now', '');
      marked = el;
    };
    const look = () => {
      const place = session.placeNow();
      const { bars, starts } = session.track();
      mark(place === null ? undefined : list.current?.children[starts.findLastIndex(start => start <= place * bars)]);
      frame = requestAnimationFrame(look);
    };
    look();
    return () => {
      cancelAnimationFrame(frame);
      mark(undefined);
    };
  }, [session, active]);
}

export function TrackView({ session, state, drawWav }: { session: Session; state: SessionState; drawWav: DrawWav }) {
  const { project, loop, mode } = state;
  const { track, bpm } = project;
  const playing = mode === 'track';
  const [chosenId, setChosenId] = useState<string | null>(null);
  /** The track that "Build it for me" made, for as long as nothing in it changes. */
  const [built, setBuilt] = useState<{ track: Block[]; hadOne: boolean } | null>(null);
  const [exporting, setExporting] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const focusNext = useRef<string | null>(null);
  const withHits = useMemo(() => loopsWithHits(project), [project.loops, project.perBeat]);
  const isSilent = !session.track().hits.length;
  const bars = trackBars(project);
  const canAdd = hasRoom(project, NEW_BLOCK_BARS);
  const index = track.findIndex(block => block.id === chosenId);

  useNowPlaying(session, playing, list);
  const { drag, gripOf } = useDrag(list, (id, to) => session.change(p => moveBlock(p, id, to)), setChosenId);

  // A block that moves or goes away would take the keyboard focus with it. So would a button that goes off
  // while you press it, and then the next Enter would start a recording.
  useLayoutEffect(() => {
    const el = document.activeElement;
    const isOff = el instanceof HTMLButtonElement && el.disabled && root.current!.contains(el);
    const next = focusNext.current ?? (isOff ? '[data-block][aria-pressed=true]' : null);
    focusNext.current = null;
    if (next) root.current!.querySelector<HTMLElement>(next)?.focus();
  });
  const focusBlock = (block: Block | undefined) => { focusNext.current = block ? `[data-block="${block.id}"]` : '[data-add]'; };

  const build = () => {
    session.change(p => ({ ...p, track: buildBlocks(p, newId) }));
    setChosenId(null);
    setBuilt({ track: session.state().project.track, hadOne: track.length > 0 });
  };
  const add = () => {
    session.change(p => addBlock(p, loop.id, chosenId ?? undefined));
    const added = session.state().project.track.find(block => !track.includes(block));
    if (added) setChosenId(added.id);
  };
  const remove = (e: MouseEvent) => {
    if (e.detail === 0) focusBlock(track[index + 1] ?? track[index - 1]);
    setChosenId(null);
    session.change(p => removeBlock(p, track[index].id));
  };
  // For the block with the focus, or else the chosen one: after a mouse click nothing has the focus.
  const onKeyDown = (e: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by || !e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
    const el = document.activeElement as HTMLElement | null;
    if (keyBelongsTo(el, e.code) && !el?.closest('.block-tools')) return;
    const focused = el?.dataset.block;
    const id = focused ?? chosenId;
    const from = track.findIndex(block => block.id === id);
    if (from < 0) return;
    e.preventDefault(); // Alt with an arrow would otherwise leave the page
    const to = from + by;
    if (!track[to]) return;
    if (focused) focusBlock(track[from]);
    session.change(p => moveBlock(p, track[from].id, to));
    if (!focused) root.current!.querySelector(`[data-block="${id}"]`)!.scrollIntoView({ block: 'nearest' });
  };
  // A layout effect, so that the next key already finds the new order.
  useLayoutEffect(() => {
    addEventListener('keydown', onKeyDown);
    return () => removeEventListener('keydown', onKeyDown);
  });

  const hint = () => {
    if (track.length && isSilent) return TRACK_HINTS.silent;
    if (!withHits.length) return TRACK_HINTS.noLoop;
    if (!track.length) return TRACK_HINTS.empty;
    if (built?.track === track) return `Your track is ready. ${built.hadOne ? 'Undo brings the old one back.' : 'Press Play track to hear it.'}`;
    if (!canAdd) return `A track can be ${MAX_TRACK_BARS} bars at most.`;
    return index < 0 ? HELP : '';
  };

  return (
    <div class="track" ref={root}>
      <h2>Your track</h2>
      <div class="track-top">
        <button type="button" class="go" disabled={mode === 'recording' || isSilent} onClick={() => (playing ? session.stop() : session.playTrack())}>
          {playing ? 'Stop' : 'Play track'}
        </button>
        <button type="button" class="plain" disabled={!withHits.length} onClick={build}>Build it for me</button>
        <button type="button" class="plain" data-add disabled={!canAdd} onClick={add}>Add a block</button>
        <button type="button" class="plain" disabled={mode === 'recording' || (isSilent && !state.hits.length)} onClick={() => setExporting(true)}>Export</button>
        {bars > 0 && <p class="size">{barsText(bars)}, {trackTime(bars, bpm)}</p>}
      </div>
      <p class="track-hint" role="status">{hint()}</p>
      {track.length > 0 && (
        <ol class="blocks" ref={list}>
          {track.map((block, i) => {
            const isEmpty = !withHits.includes(block.loop);
            const isDragged = drag?.id === block.id && (drag.x !== 0 || drag.y !== 0);
            const drop = drag?.drop === i ? 'before' : drag?.drop === track.length && i === track.length - 1 ? 'after' : undefined;
            const hasFill = block.fill !== undefined;
            return (
              <li
                key={block.id} class={isDragged ? 'dragged' : undefined} data-drop={drop}
                style={{ '--bars': block.bars, translate: isDragged ? `${drag.x}px ${drag.y}px` : 'none' }}
              >
                <button
                  type="button" data-block={block.id} aria-pressed={i === index}
                  aria-label={`Block ${i + 1}: loop ${block.loop}, ${NAMES[block.variation]}, ${barsText(block.bars)}${hasFill ? ', ends with a fill' : ''}${isEmpty ? ', empty' : ''}`}
                  onClick={() => setChosenId(block.id)}
                >
                  <b>{block.loop}</b>
                  <span>{isEmpty ? 'empty' : NAMES[block.variation]}</span>
                  <small>{barsText(block.bars)}{hasFill && ' + fill'}</small>
                </button>
                <span class="grip" aria-hidden="true" {...gripOf(block.id, i)} />
              </li>
            );
          })}
        </ol>
      )}
      {index >= 0 && (
        <BlockTools session={session} state={state} block={track[index]} index={index} onCopy={setChosenId} onRemove={remove} />
      )}
      {exporting && <ExportMenu session={session} state={state} drawWav={drawWav} onClose={() => setExporting(false)} />}
    </div>
  );
}
