import { nextFill } from '../arrange/fills.ts';
import { BLOCK_BARS, changeBlock, copyBlock, hasRoom, moveBlock } from '../store/track.ts';
import type { Block, LoopId, Variation } from '../types.ts';
import type { Session, SessionState } from './session.ts';

const VARIATIONS: Record<Variation, string> = {
  full: 'Full: the whole loop',
  light: 'Light: without snare and clap',
  bare: 'Bare: only the kick',
  lift: 'Lift: with an open hi-hat',
};

export const barsText = (bars: number): string => `${bars} ${bars === 1 ? 'bar' : 'bars'}`;

/** Everything you can do with the chosen block. */
export function BlockTools({ session, state, block, index, onCopy, onRemove }: {
  session: Session;
  state: SessionState;
  block: Block;
  index: number;
  onCopy(id: string): void;
  onRemove(e: MouseEvent): void;
}) {
  const { project } = state;
  const { id, loop, variation, bars, fill } = block;
  const change = (patch: Partial<Omit<Block, 'id'>>) => session.change(p => changeBlock(p, id, patch));
  const move = (to: number) => session.change(p => moveBlock(p, id, to));
  const copy = () => {
    session.change(p => copyBlock(p, id));
    onCopy(session.state().project.track[index + 1].id);
  };

  return (
    <div class="block-tools" role="group" aria-label={`Block ${index + 1}`}>
      <div class="field">
        <label for="block-loop">Loop</label>
        <select id="block-loop" value={loop} onChange={e => change({ loop: e.currentTarget.value as LoopId })}>
          {project.loops.map(l => <option key={l.id} value={l.id}>{l.id}</option>)}
        </select>
      </div>
      <div class="field">
        <label for="block-length">Length</label>
        <select id="block-length" value={String(bars)} onChange={e => change({ bars: Number(e.currentTarget.value) })}>
          {BLOCK_BARS.map(n => <option key={n} value={String(n)} disabled={!hasRoom(project, n - bars)}>{barsText(n)}</option>)}
        </select>
      </div>
      <div class="field">
        <label for="block-variation">Variation</label>
        <select id="block-variation" value={variation} onChange={e => change({ variation: e.currentTarget.value as Variation })}>
          {Object.entries(VARIATIONS).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select>
      </div>
      <div class="with-fill">
        <label class="check">
          <input type="checkbox" checked={fill !== undefined} onChange={e => change({ fill: e.currentTarget.checked ? 0 : undefined })} />
          End with a fill
        </label>
        {fill !== undefined && (
          <button type="button" class="plain" onClick={() => change({ fill: nextFill(fill, project.perBeat) })}>Try another</button>
        )}
      </div>
      <div class="tools">
        <button type="button" class="plain" disabled={state.mode === 'recording'} onClick={() => session.playTrack(id)}>Play from here</button>
        <button type="button" class="plain" disabled={index === 0} onClick={() => move(index - 1)}>Move earlier</button>
        <button type="button" class="plain" disabled={index === project.track.length - 1} onClick={() => move(index + 1)}>Move later</button>
        <button type="button" class="plain" disabled={!hasRoom(project, bars)} onClick={copy}>Copy</button>
        <button type="button" class="plain" onClick={onRemove}>Remove</button>
      </div>
    </div>
  );
}
