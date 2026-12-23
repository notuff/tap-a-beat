import { render } from 'preact';
import { Player } from '../audio/player.ts';
import { makeKit } from '../audio/sounds.ts';
import { App } from './App.tsx';
import { createSession } from './session.ts';

const root = document.getElementById('app')!;

async function start(): Promise<void> {
  const ctx = new AudioContext({ latencyHint: 'interactive' });
  const session = createSession({ ctx, player: new Player(ctx, await makeKit()), now: Date.now });
  root.replaceChildren();
  render(<App session={session} />, root);
}

start().catch(error => {
  console.error(error);
  root.textContent = 'Tap a beat could not start. It needs a recent version of Chrome, Edge, Firefox or Safari.';
});
