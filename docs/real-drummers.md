# Does the tidying work on real drummers?

Checked on 2026-12-23. **Yes, by the rule in the design:** what the habit keeps is closer to the original playing than the exact grid is.

## How it was checked

We took the first 4 or 8 bars of real performances in straight 4/4, added the wobble and slips of an untrained player, tidied the result, and measured how far each version was from what the drummer really played. Lower is better.

| Loop | Sloppiness | Performances | Error, as played | Error, exact grid | Error, tidied 50% | Error, tidied 80% | Error, only the habit | Habit beats grid |
|---|---|---|---|---|---|---|---|---|
| 4 bars | 15 ms | 365 | 17.8 ms | 26.2 ms | 16.8 ms | 20.2 ms | 23.6 ms | 94% |
| 4 bars | 25 ms | 365 | 26.7 ms | 32.5 ms | 24.5 ms | 27.2 ms | 30.5 ms | 94% |
| 4 bars | 35 ms | 365 | 36.2 ms | 43.1 ms | 34.8 ms | 37.8 ms | 41.2 ms | 94% |
| 8 bars | 15 ms | 334 | 17.8 ms | 26.7 ms | 16.9 ms | 20.5 ms | 24.1 ms | 98% |
| 8 bars | 25 ms | 334 | 26.8 ms | 32.5 ms | 24.2 ms | 27.0 ms | 30.4 ms | 97% |
| 8 bars | 35 ms | 334 | 36.2 ms | 42.8 ms | 34.5 ms | 37.5 ms | 41.0 ms | 99% |

The rule: with 8 bars and 15 ms sloppiness, "only the habit" must beat the exact grid on average. It does, 24.1 against 26.7 ms, and in 98% of the performances.

## What to keep in mind

- **Tidying halfway was best in every row.** At 80%, where the slider starts, the result was about as close to the original as the sloppy version, and at 15 ms sloppiness a bit further away.
- A likely reason: 31% of the hits these drummers played in the first 8 bars are more than 30 ms from a sixteenth note. Many will be ghost notes, flams and fast notes in between, which is deliberate playing. Tidying pulls those towards the grid too.
- Simulated players who tap simple beats show the opposite: there, more tidying was better. That is closer to what people will do on this page, so the slider still starts at 80%, as notuff approved by ear. Compare 50% and 80% again when testing by hand (plan, Task 12).

## Run it again

Unpack [`groove-v1.0.0-midionly.zip`](https://magenta.tensorflow.org/datasets/groove) into `data/`, so that `data/groove/info.csv` exists, and run `bun tools/drummers.ts`. Git ignores `data/`.

## Credit

[Groove MIDI Dataset](https://magenta.tensorflow.org/datasets/groove) by Google LLC, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The recordings are not part of this project.
