import { useEffect, useState } from 'preact/hooks';
import { defaultKeys, keyLabel, rebind } from '../input/keys.ts';
import type { DrumId } from '../types.ts';
import { Dialog } from './Dialog.tsx';
import { DRUM_NAMES, LANE_ORDER } from './drums.ts';
import type { Session, SessionState } from './session.ts';

/** What a key is called on this keyboard. `e.key` follows the layout, `e.code` does not. */
const nameOf = (e: KeyboardEvent): string => (e.key.trim().length === 1 ? e.key.toUpperCase() : keyLabel(e.code, {}));

export function Settings({ session, state, onClose }: { session: Session; state: SessionState; onClose: () => void }) {
  const { settings, project } = state;
  const [waiting, setWaiting] = useState<DrumId | null>(null);
  const [message, setMessage] = useState('');
  const delay = session.soundDelay();

  useEffect(() => {
    if (!waiting) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') return stop('');
      const keys = rebind(settings.keys, waiting, e.code);
      if (!keys) return setMessage('The page needs that key itself. Press another one.');
      const name = nameOf(e);
      const swapped = LANE_ORDER.find(drum => drum !== waiting && settings.keys[drum] === e.code);
      session.setSettings({ keys, keyNames: { ...settings.keyNames, [e.code]: name } });
      stop(`${name} now plays ${DRUM_NAMES[waiting]}.${swapped ? ` ${DRUM_NAMES[swapped]} got the old key.` : ''}`);
    };
    const stop = (text: string) => {
      setWaiting(null);
      setMessage(text);
    };
    // Escape has to stop the waiting, not close the window.
    const onCancel = (e: Event) => e.preventDefault();
    addEventListener('keydown', onKeyDown, true);
    addEventListener('cancel', onCancel, true);
    return () => {
      removeEventListener('keydown', onKeyDown, true);
      removeEventListener('cancel', onCancel, true);
    };
  }, [waiting, settings]);

  return (
    <Dialog title="Settings" onClose={onClose}>
      <h3>Keys</h3>
      <ul class="keys">
        {LANE_ORDER.map(drum => (
          <li key={drum}>
            <span>{DRUM_NAMES[drum]}</span>
            <button
              type="button" class="plain" aria-pressed={waiting === drum}
              aria-label={`${DRUM_NAMES[drum]}: ${keyLabel(settings.keys[drum], settings.keyNames)}. Change`}
              onClick={() => {
                setWaiting(drum);
                setMessage(`Press the new key for ${DRUM_NAMES[drum]}. Escape leaves it as it is.`);
              }}
            >
              {waiting === drum ? 'Press a key' : keyLabel(settings.keys[drum], settings.keyNames)}
            </button>
          </li>
        ))}
      </ul>
      <div class="tools">
        <button
          type="button" class="plain"
          onClick={() => {
            session.setSettings({ keys: { ...defaultKeys } });
            setWaiting(null);
            setMessage('The standard keys are back.');
          }}
        >
          Use the standard keys
        </button>
      </div>
      <p role="status" class="message">{message}</p>

      <label class="check">
        <input
          type="checkbox" checked={project.naturalVolume}
          onChange={e => {
            const naturalVolume = e.currentTarget.checked;
            session.change(p => ({ ...p, naturalVolume }));
          }}
        />
        Natural volume
      </label>
      <p class="hint">Makes hits between the beats a little softer. Accents (hold Shift) and touch keep their own loudness.</p>

      <label class="check">
        <input type="checkbox" checked={settings.quietPads} onChange={e => session.setSettings({ quietPads: e.currentTarget.checked })} />
        Quiet pads
      </label>
      <p class="hint">Tap without hearing your own hits. This helps when the sound arrives late.</p>

      <h3>Sound delay</h3>
      <p class="hint">
        {delay === null
          ? 'Hit a pad first, then look here again.'
          : `Your browser reports about ${Math.round(delay)} ms between a tap and its sound. Lower is better. Recordings are corrected for it.`}
        {' '}Bluetooth headphones add a lot more, so use wired ones or the built-in speakers.
      </p>
    </Dialog>
  );
}
