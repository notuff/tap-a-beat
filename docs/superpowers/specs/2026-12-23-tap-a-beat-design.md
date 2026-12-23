# Tap a beat: design of the first version

Status: approved, 2026-12-23. "Tap a beat" is a working name.

Points marked **(my call)** are choices I made for you. Everything else is something you said or agreed to.

## What it is and why

An open-source drum machine in the browser. You tap a beat on your computer keyboard or tablet. It tidies the timing without making it sound robotic, and then helps you turn the beat into a full track.

Other browser drum machines we found snap your hits to an exact grid, and some then add random wobble. This one learns your own habit from the repeats, keeps it, and removes only the slips. You tried that in a test page and it sounded like you, only tighter.

It should be fun to use, useful to others, and have real coding depth. Later it may become an app, and homemade drum pads may follow if it catches on.

## Goals

1. Someone with no music knowledge has a loop that sounds good within two minutes of opening the page.
2. The tidied loop still sounds like the person who played it.
3. One loop becomes a track of a minute or more in a few clicks, and stays editable.
4. An app or real pads can be added later without rewriting the timing or track code.

## Not in the first version

- Bass, melody or vocals. Drums only **(my call)**.
- Accounts, a server, or anything that leaves the device.
- AI models.
- The app, MIDI pads or keyboards, your own sound files, share links.
- Languages other than English **(my call)**.

## It has failed if

- The result sounds robotic, or random instead of like the player.
- You need music terms to use it.
- A take is ever lost.

## What the user sees

```
 Tap a beat      [Undo] [Redo]                 [Projects] [Export]
 (Record) (Play)   Tempo 95 [tap]   4 bars   Straight   Click: on

 +--------+ +--------+ +--------+     Loops:  [A] [B] [+]
 | D Clap | | K Open | | L Tom  |
 +--------+ +--------+ +--------+     As played ----o-- Only my habit
 | F Snare| | Space  | | J Hat  |     [ ] Compare with exact beat
 +--------+ +--------+ +--------+

 Loop A   Kick   o . . . . . . o | o . . .      click a hit to change it
          Snare  . . . . o . . . | . . . . o
          Hat    o . o . o . o . | o . o .

 Track    [A Light 4] [A Full 8 +fill] [B Full 8] [A Bare 2] [A Full 8 +fill] [A Light 4]
          [+ Block] [Build it for me]
```

The look follows the test page: coral ground, black pads, both light and dark. On a phone or tablet the parts stack, with the pads first.

### 1. Tap a loop

- Six pads: kick, snare, clap, closed hi-hat, open hi-hat, tom. Default keys are Space, F, D, J, K and L, which sit in the same place on AZERTY and QWERTY. Keys can be changed.
- "Keyboard" means the computer keyboard. You didn't correct me on that, so I kept it.
- Tempo 50 to 180, typed or tapped. Length 2, 4 or 8 bars. Straight or triplet feel. Four clicks before recording starts. Tempo can change at any time. Feel is fixed after the first recording in a project, and length after the first pass of a loop **(my call)**.
- **Layers (my call):** after the first pass, Record adds on top while the loop plays, so you can do kick and snare first and hi-hat after. A pass is one round of the loop, and each can be undone on its own.
- **Loudness (my call):** Shift plays an accent on the keyboard, and touch is louder near the middle of a pad. Keys can't feel how hard you press, so "Natural volume" makes hits between the beats a little softer. It is on by default and can be turned off.
- **Quiet pads (my call):** an option to tap without hearing your own hits. This helps when the sound arrives late, for example with Bluetooth.

### 2. Tidy it

- One slider from "As played" to "Only my habit", starting at 80% as in the test page.
- "Compare with exact beat" plays the plain grid version. "Grid + random" was only for the test and goes away **(my call)**.
- Each drum shows its habit in plain words, such as "usually about 20 ms late next to your kick".
- The original taps are always kept. Moving the slider never destroys anything.
- Fix by hand: click a hit to delete it, move it or change its loudness, and click an empty spot to add one. A moved hit keeps its own early or late. An added hit gets your habit for that drum and place. This also works without a mouse, and undo and redo cover everything.

### 3. Make it a track

- A track is a row of blocks. Each block plays one loop in one variation for a number of bars. A short loop repeats to fill the block, and a long one is cut off at the end of it.
- Up to four loops, A to D. They share one tempo and one feel but can differ in length **(my call)**.
- Variations, all made from your own loop:

| Variation | What it does |
|---|---|
| Full | The loop as it is |
| Light | Leaves out the snare and clap, keeps the rest |
| Bare | Kick only, or hi-hat only if there is no kick |
| Lift | The loop with an open hi-hat on the first beat of every second bar |

- Any block can **end with a fill**: its last half bar is replaced by a short run on snare and tom. Fills use your habit for each drum, so they don't suddenly sound like a machine. "Try another" gives a different one.
- **Build it for me** makes this track from one loop: Light 4, Full 8 with a fill, Lift 8, Bare 2, Full 8 with a fill, Light 4. If loop B exists, it plays in full instead of the Lift block. That is 34 bars, or about 1 minute 26 at tempo 95.
- Blocks can be added, removed, copied, dragged to another place, lengthened and set to another variation. All of that also works without a mouse.

### 4. Keep it

- Projects save by themselves in the browser, with a list to open, rename, copy or delete them. Deleting asks first.
- A project can be saved to a file and opened again on another device.
- Export as WAV (sound) or MIDI (for other music software). The WAV contains exactly what you hear, without clicks.

## Approaches we looked at

**Where it runs.** You picked the browser.

| Option | For | Against |
|---|---|---|
| **Browser (picked)** | Computer and tablet, nothing to install, easy to share | Sound delay depends on the device |
| Desktop app | Lowest delay | Needs installing, no tablet |
| Plugin for music software | Fits how producers work | Useless without that software |

**How it tidies.** You approved this by ear in the test page.

| Option | For | Against |
|---|---|---|
| **Learn the habit from repeats (picked)** | Sounds like the player, small, explainable, works offline | Needs repeats: 4 bars or more works best |
| Exact grid, with or without random | Simple | Not your feel |
| AI model such as Google's Tap2Drum | Can invent whole parts | Large, hard to explain, plays someone else's feel |

**How it builds a track (my call).**

| Option | For | Against |
|---|---|---|
| **Fixed rules on your own loop (picked)** | Predictable, editable, always sounds like your beat | Less surprising |
| Only by hand | Simplest to build | Doesn't help beginners |
| AI | More variety | Same problems as above |

## How it is put together

| Part | Job | May use the browser? |
|---|---|---|
| `groove` | Finds the shift, the habit and the slips; tidies | No |
| `arrange` | Turns loops and blocks into one list of hits; makes fills | No |
| `input` | Turns keys and touch into "drum, moment, loudness" | Yes |
| `audio` | Makes the sounds, plays hits on time, writes WAV | Yes |
| `store` | Saves projects, reads and writes files, MIDI export | Yes |
| `ui` | Everything on screen | Yes |

`groove` and `arrange` contain no browser code. That is what makes the app and real pads possible later: an app replaces `audio`, and pads add another `input`.

**Main rules**

- A hit is stored as drum, moment and loudness, exactly as tapped. Each pass also stores the tempo and shift it was recorded with, so passes at different tempos still fit together. Tidying is worked out from that every time.
- Hand edits are stored separately, on top of the taps, so they survive moving the slider.
- The moment of a hit is what you were *hearing* when you tapped, not when the browser got round to it.
- The habit is measured against the kick, because only differences between drums can be heard.
- **Layers without a kick** can't be measured that way. They use the shift found in the last pass on this device that had at least two kicks. If there is none yet, the pass is centred on itself and the drum shows "record a kick to see your habit".
- The habit is worked out over all layers of a loop together.
- Changing the tempo later keeps early and late in milliseconds, limited to a third of a grid step **(my call)**.
- Fills are chosen with a stored number, so a project sounds the same each time you open it.
- Project files carry a version number. A newer or broken file gives a clear message and never replaces open work.

**Technology (my call):** TypeScript, built and tested with Bun, which is already on your PC. Sounds are generated by code, so there are no sound files to license. The result is a static site that any free host can serve. The builder picks the screen library, as long as `groove` and `arrange` don't depend on it.

**Where the code lives (my call):** a new Git repository in `C:\Projects`, with the `CLAUDE.md` and `HANDOFF.md` your setup uses.

**Licence (my call):** MIT, so others can reuse the timing code easily.

**From the test page:** the method in `groove.js` is kept and rewritten with tests first. The page itself is thrown away.

## Sound delay

The test page reported about 42 ms between tap and sound on your PC, and no browser setting lowered it. The first version accepts this: it corrects the recording, shows the delay, and offers quiet pads. If the delay bothers people, that is the best reason to build the app early.

## When something goes wrong

| Situation | What happens |
|---|---|
| Fewer than three hits in a first pass | Nothing is replaced, and a short message asks you to try again |
| Sound is blocked until you click | The first tap or click switches it on |
| The browser won't save (private window, storage full) | A visible warning, and saving to a file still works |
| The browser clears old data (Safari can do this for sites you haven't opened for a week) | The page asks the browser to keep its data, and reminds you to save finished projects to a file |
| The page is closed while recording | That pass is lost, everything before it is kept |
| The tab goes to the background | Playback may stop, a recording is cancelled with a message |

## How we know it works

1. **Recording:** a scripted beat with the snare 28 ms late is measured within 3 ms, with no hits missing. The test page managed 27 ms and all 31 hits.
2. **Habit:** on simulated laid-back players with 4 or 8 bars, "Only my habit" is closer to the true habit than the exact grid. The test page's method already does this.
3. **No habit:** a simulated player without a habit doesn't get one invented: on average at most 6.5 ms off with 4 or 8 bars.
4. **Real drummers:** take recordings from the Groove MIDI Dataset (free with credit), add slips, and check that tidying brings them closer to the original than the exact grid does. This has not been tried yet. If it fails, we fix the method before building the track part.
5. **Track:** the length is exact, every variation follows the table, and the same project always gives the same hits.
6. **Files:** a project saved and opened again is identical, and the exported MIDI has the same hits and timing.
7. **By hand:** tried in Chrome, Edge, Firefox and Safari, on a computer and a real tablet, and with keyboard only.

## Order of building

1. **The loop:** timing code with tests 1 to 4, then tap, layer, tidy, edit and save. Usable on its own.
2. **The track:** variations, blocks, "Build it for me", then WAV and MIDI export.
3. **Going public:** name, readme, licence, online demo. Nothing goes online without your yes.

## Later

- **Learn to drum (notuff's idea, 2026-12-23):** ready-made beats that you play along with. The timing code already measures how early or late each hit is, so it can show which hits you missed and how close you were. Built since, see `2026-12-23-learn-a-beat-design.md`.
- An installable version, then a real app with less delay.
- MIDI pads, then homemade pads. Edrumulus, an active open-source project, already does the sensor side.
- Bass, your own sounds, share links.

## Left to the builder

Screen library, exact layout and sizes, sound recipes, the fill patterns themselves, browser storage method, and how much softer "Natural volume" makes the hits.
