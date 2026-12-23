import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

/** A window on top of the page. Escape, the button and a click outside close it. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current!.showModal(), []);
  return (
    <dialog ref={ref} aria-label={title} onClose={onClose} onClick={e => { if (e.target === ref.current) ref.current?.close(); }}>
      <div class="sheet">
        <div class="top">
          <h2>{title}</h2>
          <button type="button" class="plain" onClick={() => ref.current!.close()}>Close</button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
