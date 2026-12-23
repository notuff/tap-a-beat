import { useRef } from 'preact/hooks';

/** The line above the pads. During a recording it stays as high as it was, because pads that move are hard to hit. */
export function Status({ message, recording }: { message: string; recording: boolean }) {
  const before = useRef(message);
  if (!recording) before.current = message;
  return (
    <>
      {/* The beat count is for the eyes only: read out loud it would talk through the recording. */}
      <p class="status" aria-hidden={recording}>
        <span>{message}</span>
        {recording && <span class="hold">{before.current}</span>}
      </p>
      <p class="unseen" role="status">{recording ? 'Recording' : message}</p>
    </>
  );
}
