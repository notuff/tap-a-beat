import { render } from 'preact';
import { Player } from '../audio/player.ts';
import { makeKit, RATE } from '../audio/sounds.ts';
import { drawTrack, encodeWav } from '../audio/wav.ts';
import { ownLoops } from '../practice/own.ts';
import { createPractice } from '../practice/practice.ts';
import { App } from './App.tsx';
import type { DrawWav } from './ExportMenu.tsx';
import { createSession } from './session.ts';

const root = document.getElementById('app')!;

async function start(): Promise<void> {
  const ctx = new AudioContext({ latencyHint: 'interactive' });
  const kit = await makeKit();
  const player = new Player(ctx, kit);
  const session = createSession({ ctx, player, now: Date.now });
  const practice = createPractice({
    ctx, player,
    quiet: () => session.state().settings.quietPads,
    own: () => ownLoops(session.state().project),
  });
  const drawWav: DrawWav = async sound => {
    await new Promise(done => setTimeout(done, 50)); // so that you first see that it is busy
    return encodeWav(drawTrack(kit, sound), RATE);
  };
  root.replaceChildren();
  render(<App session={session} practice={practice} drawWav={drawWav} />, root);
}

start().catch(error => {
  console.error(error);
  root.textContent = 'Tap a beat could not start. It needs a recent version of Chrome, Edge, Firefox or Safari.';
});
