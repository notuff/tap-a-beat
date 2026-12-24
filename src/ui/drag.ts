import type { RefObject } from 'preact';
import { useEffect, useState } from 'preact/hooks';

export interface Box { left: number; top: number; width: number; height: number }

/** In front of which box something lands when you let go at this point. After the last one it is `boxes.length`. */
export function dropIndex(boxes: Box[], x: number, y: number): number {
  if (!boxes.length) return 0;
  const away = (box: Box) => Math.max(box.top - y, y - box.top - box.height, 0);
  const { top } = boxes.reduce((nearest, box) => (away(box) < away(nearest) ? box : nearest));
  const before = boxes.findIndex(box => box.top === top && x < box.left + box.width / 2);
  return before < 0 ? boxes.findLastIndex(box => box.top === top) + 1 : before;
}

/** Less than this is a click, not a drag. */
const SMALLEST_DRAG = 5;

export interface Drag {
  id: string;
  from: number;
  /** Where it was picked up, and how far it has gone since, in pixels. */
  startX: number;
  startY: number;
  x: number;
  y: number;
  /** In front of which item it lands now. Null while it stays where it was. */
  drop: number | null;
}

/** Dragging the items of a list by a grip, with a mouse, a pen or a finger. `onDrop` gets the place the item ends up at. */
export function useDrag(list: RefObject<HTMLElement | null>, onDrop: (id: string, to: number) => void, onClick: (id: string) => void) {
  const [drag, setDrag] = useState<Drag | null>(null);

  useEffect(() => {
    if (!drag) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault(); // this Escape is not for the music
      setDrag(null);
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [drag !== null]);

  // Counted from the corner of the list, so that scrolling meanwhile does no harm.
  const pointIn = (e: PointerEvent) => {
    const { left, top } = list.current!.getBoundingClientRect();
    return { x: e.clientX - left, y: e.clientY - top };
  };

  const gripOf = (id: string, index: number) => ({
    onPointerDown(e: PointerEvent) {
      if (e.button !== 0 || !e.isPrimary) return;
      e.preventDefault();
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      const { x, y } = pointIn(e);
      setDrag({ id, from: index, startX: x, startY: y, x: 0, y: 0, drop: null });
    },
    onPointerMove(e: PointerEvent) {
      if (drag?.id !== id) return;
      const point = pointIn(e);
      const x = point.x - drag.startX;
      const y = point.y - drag.startY;
      if (drag.x === 0 && drag.y === 0 && Math.hypot(x, y) < SMALLEST_DRAG) return;
      // These don't include how far the dragged item itself has been moved.
      const boxes = [...list.current!.children as HTMLCollectionOf<HTMLElement>]
        .map(el => ({ left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight }));
      const drop = dropIndex(boxes, point.x, point.y);
      setDrag({ ...drag, x, y, drop: drop === index || drop === index + 1 ? null : drop });
    },
    onPointerUp() {
      if (drag?.id !== id) return;
      setDrag(null);
      if (drag.drop !== null) onDrop(id, drag.drop > index ? drag.drop - 1 : drag.drop);
      else if (drag.x === 0 && drag.y === 0) onClick(id);
    },
    onPointerCancel: () => setDrag(null),
  });

  return { drag, gripOf };
}
