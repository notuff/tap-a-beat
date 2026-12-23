import type { DrumId } from '../types.ts';
import type { OnTap } from './keys.ts';

const SOFTEST = 0.5;

/** 1 in the middle of the pad, down to SOFTEST in the corners. */
function touchVel(e: PointerEvent, pad: Element): number {
  const box = pad.getBoundingClientRect();
  const x = (e.clientX - box.left) / box.width - 0.5;
  const y = (e.clientY - box.top) / box.height - 0.5;
  return 1 - (1 - SOFTEST) * Math.min(1, Math.hypot(x, y) / Math.hypot(0.5, 0.5));
}

/** Makes every button with `data-drum` inside `root` playable by touch, pen, mouse and keyboard. */
export function attachPads(root: HTMLElement, onTap: OnTap): () => void {
  const padOf = (e: Event) => (e.target as Element).closest<HTMLElement>('[data-drum]');

  const onDown = (e: PointerEvent) => {
    const pad = padOf(e);
    if (!pad || e.button !== 0) return;
    e.preventDefault();
    onTap(pad.dataset.drum as DrumId, e.pointerType === 'mouse' ? undefined : touchVel(e, pad), e.timeStamp);
  };
  // `detail` is 0 for a click that came from the keyboard or a screen reader. Real clicks were handled above.
  const onClick = (e: MouseEvent) => {
    const pad = padOf(e);
    if (pad && e.detail === 0) onTap(pad.dataset.drum as DrumId, undefined, e.timeStamp);
  };
  const noMenu = (e: Event) => e.preventDefault(); // a long press would open one

  root.addEventListener('pointerdown', onDown);
  root.addEventListener('click', onClick);
  root.addEventListener('contextmenu', noMenu);
  return () => {
    root.removeEventListener('pointerdown', onDown);
    root.removeEventListener('click', onClick);
    root.removeEventListener('contextmenu', noMenu);
  };
}
