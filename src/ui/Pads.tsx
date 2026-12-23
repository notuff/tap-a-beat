import { useEffect, useRef } from 'preact/hooks';
import { keyLabel, type OnTap } from '../input/keys.ts';
import { attachPads } from '../input/pads.ts';
import type { Settings } from '../store/storage.ts';
import type { DrumId } from '../types.ts';
import { DRUM_NAMES, PAD_ORDER } from './drums.ts';

/** `yours` marks the pads you need for a practice step. */
export function Pads({ settings, onTap, yours = [] }: { settings: Settings; onTap: OnTap; yours?: DrumId[] }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => attachPads(root.current!, onTap), [onTap]);

  return (
    <div class="pads" ref={root} role="group" aria-label="Drum pads">
      {PAD_ORDER.map(drum => {
        const key = keyLabel(settings.keys[drum], settings.keyNames);
        const isYours = yours.includes(drum);
        return (
          <button
            type="button" key={drum} data-drum={drum} class={isYours ? 'yours' : undefined}
            aria-label={`${DRUM_NAMES[drum]}, key ${key}${isYours ? ', your part' : ''}`}
          >
            <kbd>{key}</kbd>
            {DRUM_NAMES[drum]}
          </button>
        );
      })}
    </div>
  );
}

const timers = new WeakMap<Element, ReturnType<typeof setTimeout>>();

/** Lights up a pad for a moment. Goes straight to the page, because waiting for a redraw looks late. */
export function flashPad(drum: string): void {
  const pad = document.querySelector(`.pads [data-drum="${drum}"]`);
  if (!pad) return;
  pad.classList.add('hit');
  clearTimeout(timers.get(pad));
  timers.set(pad, setTimeout(() => pad.classList.remove('hit'), 90));
}
