import { useRef } from 'preact/hooks';
import { clampBpm, isStarted, MAX_BPM, MIN_BPM, setBars, setFeel } from '../store/project.ts';
import type { Bars, PerBeat } from '../types.ts';
import type { Session, SessionState } from './session.ts';
import { tapTempo } from './tap-tempo.ts';

export function Transport({ session, state }: { session: Session; state: SessionState }) {
  const { project, loop, mode, settings } = state;
  const recording = mode === 'recording';
  const tempoTaps = useRef<number[]>([]);
  const barsFixed = isStarted(loop);
  const feelFixed = project.loops.some(isStarted);

  const setBpm = (bpm: number) => session.change(p => (p.bpm === bpm ? p : { ...p, bpm }), 'tempo');
  const onTapTempo = (e: MouseEvent) => {
    const { taps, bpm } = tapTempo(tempoTaps.current, e.timeStamp);
    tempoTaps.current = taps;
    if (bpm !== null) setBpm(bpm);
  };

  return (
    <div class="transport">
      <div class="gos">
        <button type="button" class="go" onClick={() => session.record()}>{recording ? 'Cancel' : 'Record'}</button>
        <button type="button" class="go alt" disabled={recording} onClick={() => (mode === 'playing' ? session.stop() : session.play())}>
          {mode === 'playing' ? 'Stop' : 'Play'}
        </button>
      </div>

      <div class="song">
        <div class="field">
          <label for="tempo">Tempo</label>
          <div class="joined">
            <input
              id="tempo" type="number" inputMode="numeric" min={MIN_BPM} max={MAX_BPM} value={project.bpm} disabled={recording}
              onKeyDown={e => {
                if (e.key !== 'Enter') return;
                e.preventDefault(); // Enter would also start a recording
                e.currentTarget.blur(); // so that the drum keys work again
              }}
              onChange={e => {
                const bpm = clampBpm(e.currentTarget.value, project.bpm);
                setBpm(bpm);
                e.currentTarget.value = String(bpm);
              }}
            />
            <button type="button" class="plain" disabled={recording} onClick={onTapTempo} aria-label="Tap the tempo">Tap</button>
          </div>
        </div>

        <div class="field">
          <label for="bars">Length</label>
          <select
            id="bars" value={String(loop.bars)} disabled={barsFixed || recording} aria-describedby={barsFixed ? 'fixed' : undefined}
            onChange={e => {
              const bars = Number(e.currentTarget.value) as Bars;
              session.change(p => setBars(p, loop.id, bars));
            }}
          >
            <option value="2">2 bars</option>
            <option value="4">4 bars</option>
            <option value="8">8 bars</option>
          </select>
        </div>

        <div class="field">
          <label for="feel">Feel</label>
          <select
            id="feel" value={String(project.perBeat)} disabled={feelFixed || recording} aria-describedby={feelFixed ? 'fixed' : undefined}
            onChange={e => {
              const perBeat = Number(e.currentTarget.value) as PerBeat;
              session.change(p => setFeel(p, perBeat));
            }}
          >
            <option value="4">Straight</option>
            <option value="3">Triplets</option>
          </select>
        </div>

        <label class="check">
          <input
            type="checkbox" checked={settings.clickInPlayback}
            onChange={e => session.setSettings({ clickInPlayback: e.currentTarget.checked })}
          />
          Click while playing
        </label>

        {barsFixed && <p id="fixed" class="note">Length and feel are fixed once there are hits.</p>}
      </div>
    </div>
  );
}
