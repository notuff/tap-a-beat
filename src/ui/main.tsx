import { render } from 'preact';
import { Player } from '../audio/player.ts';
import { makeKit } from '../audio/sounds.ts';
import { createPractice } from '../practice/practice.ts';
import { App } from './App.tsx';
import { createSession } from './session.ts';

const root = document.getElementById('app')!;

async function start(): Promise<void> {
  const ctx = new AudioContext({ latencyHint: 'interactive' });
  const player = new Player(ctx, await makeKit());
  const session = createSession({ ctx, player, now: Date.now });
  const practice = createPractice({ ctx, player, quiet: () => session.state().settings.quietPads });
  root.replaceChildren();
  render(<App session={session} practice={practice} />, root);
}

start().catch(error => {
  console.error(error);
  root.textContent = 'Tap a beat could not start. It needs a recent version of Chrome, Edge, Firefox or Safari.';
});
