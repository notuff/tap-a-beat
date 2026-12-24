import { useState } from 'preact/hooks';
import { loopAsTrack, trackOf } from '../arrange/track.ts';
import type { LoopState } from '../audio/player.ts';
import { trackMidi } from '../store/midi.ts';
import { Dialog } from './Dialog.tsx';
import { fileName, saveFile } from './save-file.ts';
import { type Session, type SessionState, soundOf } from './session.ts';
import { barsText, trackTime } from './track-text.ts';

export type DrawWav = (sound: LoopState) => Promise<Uint8Array<ArrayBuffer>>;

/** Saves the track, or the loop on the screen as long as there is no track. */
export function ExportMenu({ session, state, drawWav, onClose }: {
  session: Session;
  state: SessionState;
  drawWav: DrawWav;
  onClose: () => void;
}) {
  const { project, loop, exact } = state;
  const { name, bpm, perBeat } = project;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // What you hear while comparing is a test. The file is always your own beat.
  const whole = trackOf(project, { exact: false });
  const track = whole.hits.length ? whole : loopAsTrack(project, loop.id, { exact: false });

  const saveWav = async () => {
    session.stop(); // the page is too busy to keep playing in time
    setBusy(true);
    setFailed(false);
    try {
      saveFile(await drawWav(soundOf(track, project)), fileName(name, 'wav'), 'audio/wav');
    } catch {
      setFailed(true);
    }
    setBusy(false);
  };
  const saveMidi = () => saveFile(trackMidi({ name, bpm, perBeat, track }), fileName(name, 'mid'), 'audio/midi');

  return (
    <Dialog title="Export" onClose={onClose}>
      <p>
        {whole.hits.length
          ? `The whole track: ${barsText(track.bars)}, ${trackTime(track.bars, bpm)}.`
          : `Your track is still empty, so this saves loop ${loop.id} once.`}
        {exact && ' This saves your tidied beat, not the exact one.'}
      </p>
      <ul class="list">
        <li>
          <span><b>Sound (WAV)</b> Plays everywhere.</span>
          <button type="button" class="plain" disabled={busy} onClick={saveWav}>{busy ? 'Making the file...' : 'Save as WAV'}</button>
        </li>
        <li>
          <span><b>MIDI</b> For music software. It has the hits, not the sounds.</span>
          <button type="button" class="plain" onClick={saveMidi}>Save as MIDI</button>
        </li>
      </ul>
      <p class="message" role="alert">{failed ? 'The sound file could not be made. Try a shorter track.' : ''}</p>
    </Dialog>
  );
}
