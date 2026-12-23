import { useRef } from 'preact/hooks';

/**
 * The line above the pads. During a recording it stays as high as it was, because pads that move
 * are hard to hit. With `hold` it always keeps the room of that text. `spoken` is what a screen
 * reader says instead of the text you see.
 */
export function Status({ message, recording, hold, spoken }: { message: string; recording: boolean; hold?: string; spoken?: string }) {
  const before = useRef(message);
  if (!recording) before.current = message;
  const room = hold ?? (recording ? before.current : null);
  return (
    <>
      {/* The beat count is for the eyes only: read out loud it would talk through the recording. */}
      <p class="status" aria-hidden={recording}>
        <span>{message}</span>
        {room !== null && <span class="hold" aria-hidden="true">{room}</span>}
      </p>
      <p class="unseen" role="status">{spoken ?? (recording ? 'Recording' : message)}</p>
    </>
  );
}
