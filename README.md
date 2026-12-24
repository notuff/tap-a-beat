# Tap a beat

A drum machine in your browser. You tap a beat on your keyboard or touch screen, and it tidies up the timing without making it sound like a robot.

- **Tap** a loop of 2, 4 or 8 bars, on the keys or with your fingers.
- **Layer** it: record again and the new drum plays on top of the old ones.
- **Tidy** it with one slider, and compare it with the exact beat to hear the difference.
- **Fix** single hits: add, move, remove, louder, softer. Everything can be undone.
- **Build** a track: press "Build it for me" and your loop becomes a track of about a minute and a half, with quiet parts, full parts and fills. Move, copy and change the blocks, or start from nothing. Up to four loops can take part.
- **Export** the track as sound (WAV) or as MIDI for music software.
- **Learn** to drum: pick one of sixteen ready-made beats, or a loop you made yourself, and play along, one drum at a time. After every round you see which hits were right, early, late or missed.
- **Keep** it: beats save by themselves in your browser, and you can save them to a file.

There is no account and nothing leaves your device.

## Try it

**[notuff.github.io/tap-a-beat](https://notuff.github.io/tap-a-beat/)** (nothing to install)

Press Enter, wait for four clicks and tap along. Space is the kick, F the snare and J the hi-hat. You can change the keys under Settings.

Never drummed before? Press "Learn a beat" at the top and start with First beat.

Use wired headphones or your built-in speakers. Bluetooth makes the sound arrive late.

## How the tidying works

Most programs move every hit to the exact beat, and that is what makes a beat sound stiff. Tap a beat first works out how far your whole take was early or late, and takes that out. Then it looks for your habit: things you do over and over, such as a snare that always comes a little late. The slider removes the random slips and keeps that habit. What you tapped is always stored as you tapped it, so you can move the slider back at any time.

We tested this on 334 recordings of real drummers with added slips. Keeping the habit came closer to the real playing than the exact beat did in 98% of them. The numbers, and where it does less well, are in [docs/real-drummers.md](docs/real-drummers.md).

## How the track works

A track is a row of blocks. Each block plays one of your loops for a number of bars, in one of four variations: full, light (without snare and clap), bare (only the kick) or lift (with an open hi-hat). A block can end with a fill, a run on snare and tom. Fills come from a fixed list, there is nothing random in it, and they are played with your own habit too. In the MIDI file every hit keeps its own timing and loudness.

## How learning a beat works

You start with one drum, at a slow speed, and the computer plays the rest. Two good rounds in a row finish a step, and then the next drum is added. After that you play the whole beat faster. A hit counts as right within 45 milliseconds.

Your own loops are cut into pieces of two bars, so you hear quickly how it went. They keep your own feel, and you are judged against what you hear, not against the exact beat. The [design](docs/superpowers/specs/2026-12-24-own-loops-design.md) has the details.

Every device plays its sound a little late, and the page can't see exactly how much. So it takes out one steady delay per round before it judges you. If that delay is large it says so, but it doesn't claim to know whether it was you or your headphones. The [design](docs/superpowers/specs/2026-12-23-learn-a-beat-design.md) has the details.

## Not there yet

- An app, and support for real drum pads

It has been tested in Chrome and Edge on Windows, and not yet in Firefox, Safari or on a real tablet. See [docs/checks.md](docs/checks.md).

## Working on it

You need [Bun](https://bun.sh) 1.4 or newer.

```sh
bun install      # once
bun run dev      # starts the page on your own computer
bun test         # all tests
bun run check    # types
bun run build    # writes the site to dist/
```

Every push to `main` is tested and then published.

The timing code is in `src/groove`, and the code that turns loops into a track in `src/arrange`. Neither uses anything from the browser, so they can be reused elsewhere. The [design](docs/superpowers/specs/2026-12-23-tap-a-beat-design.md) explains the choices.

## Credit

Tested with the [Groove MIDI Dataset](https://magenta.tensorflow.org/datasets/groove) by Google, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The recordings are not part of this project.

## Licence

[MIT](LICENSE)
