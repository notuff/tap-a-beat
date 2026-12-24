# Checks

Done on 2026-12-23 and 2026-12-24 on a Windows 11 PC, with the built page. A script pressed real keys and touched the screen in a fresh browser profile. All automatic tests also pass.

## The loop

Checked again after the practice part was added, and after the track was added.

| What | Chrome 159 | Edge 159 |
|---|---|---|
| Record 31 hits by keyboard, none lost | ok | ok |
| A snare tapped 28 ms late is reported as about 28 ms late | ok | ok |
| Record a second drum on top, undo it, redo it | ok | ok |
| Reload the page: the beat is still there | ok | ok |
| Leave the tempo empty or type 9999 | ok | ok |
| Same beat in two tabs: both versions are kept | ok | ok |
| Save to a file, delete the beat, open the file: exactly the same beat | ok | ok |
| Change a key: the new one records, the old one is silent | ok | ok |
| Leave the page while recording: earlier layers are safe | ok | ok |
| Browser storage full: a warning, and a question before leaving the beat | ok | ok |
| Every control reachable with Tab | ok | ok |
| Start with Space on the Record button, then play the kick with Space | ok | ok |
| Move a hit past another one: both stay, also after recording a new layer | ok | ok |
| The very first touch of a pad turns the sound on | ok | ok |
| Two fingers at once, louder in the middle of a pad (simulated touch) | ok | ok |
| No sideways scrolling at 360 px, 768 px and 200% zoom | ok | ok |
| Record and all six pads fit on the screen together, from 360x780 to 1280x900 and on a phone on its side (844x390) | ok | ok |
| No errors, and no requests to other sites | ok | ok |

Editing hits with the mouse and with the keyboard only was checked by hand in the browser inside the Claude app, in light and dark.

## The track

| What | Chrome 159 | Edge 159 |
|---|---|---|
| Record two loops, build a track of 34 bars (1:26) with one press and play it with another, by keyboard only | ok | ok |
| The same with simulated touch at 360 px | ok | ok |
| Change a block while the track plays: the music goes on, no hit twice and none missing, also with a new block in front | ok | ok |
| Drag a block with the mouse, to another place, to the end, and back with Escape | ok | ok |
| Drag a block with simulated touch to another line. The page still scrolls when you touch the rest of the block | ok | ok |
| Alt with left and right moves a block, which keeps the focus. It also works after a mouse click, and the page stays | ok | ok |
| Press "Move earlier" with Enter once too often: no recording starts | ok | ok |
| Double-click "Remove loop C": it asks, and no other loop goes. Undo shows the loop again | ok | ok |
| The block you hear is marked | ok | ok |
| Save as MIDI and as WAV: every hit of the MIDI file sounds in the WAV at the same moment | ok | ok |
| The WAV lasts 86.49 s for a track of 85.89 s, so the last sound can fade away, and ends in silence | ok | ok |
| Reload the page: loops and blocks are still there | ok | ok |
| Open a beat from before there were tracks: all taps are there, with an empty track | ok | ok |
| No sideways scrolling, no errors, and no requests to other sites | ok | ok |

Measured on the sound itself, in both browsers:

- 32 kicks in the WAV are at most 0.011 ms from their place.
- Eight bars mixed by this app are the same as when the browser draws them with the code that plays the track (difference under 0.0001%, with every sound starting on a whole sample).
- A track of 128 bars at 50 BPM, the longest there is, takes about one second to make and is 54 MB.

In one of five full runs the MIDI file did not appear within five seconds, in Edge with three browsers running. Repeated 36 times, the page handed over the file every time, and it was always there. The first file of a browser that has just started can take two seconds.

## Learning a beat

Checked again after the track was added.

| What | Chrome 159 | Edge 159 |
|---|---|---|
| Play all three steps of Dance floor with the keyboard, until the next beat is offered | ok | ok |
| Start with Space on the Start button, then play the kick with Space | ok | ok |
| A kick right after the step is finished doesn't press the button | ok | ok |
| A round with an early, a late, a missed and an extra hit says exactly that | ok | ok |
| Every hit 180 ms late: the step is passed, and the delay is named | ok | ok |
| A beat in three (Slow sway), all 32 hits right | ok | ok |
| Kick and clap with two fingers at once (simulated touch, 360x640) | ok | ok |
| The pads stay in place from Start until the step is finished, at 360, 820 and 1280 px | ok | ok |
| Pads on the first screen at 360x640 and on a phone on its side (740x360) | ok | ok |
| No sideways scrolling at 320, 360, 740, 768 and 1024 px | ok | ok |
| Reload the page: finished steps and the chosen beat are still there | ok | ok |
| No errors, and no requests to other sites | ok | ok |

In 40 more rounds with the same mistakes, the page was right every time but one. In that one the script itself pressed its first key 66 ms late, because three browsers ran at once, and the page counted that hit as late.

## Your own loops and the eight new beats

| What | Chrome 159 | Edge 159 |
|---|---|---|
| Progress from before this change is still there | ok | ok |
| Record 4 bars with a late snare and a different second half, and open it with Enter on "Practise this loop": two parts, with the Start button ready | ok | ok |
| The computer plays the snare as late as it was tapped, and playing along with that is right | ok | ok |
| After the last speed of bars 1-2 come bars 3-4, at the first step | ok | ok |
| Five drums at full speed: without the only clap a round doesn't count, two good rounds after it do. At 360, 820 and 1280 px | ok | ok |
| The pads stay in place, at the same widths | ok | ok |
| Reload the page: the same part, with the finished steps | ok | ok |
| Add a hit: that part starts again and the other keeps its progress. Undo brings it back | ok | ok |
| "Practise this loop" with simulated touch at 360 px | ok | ok |
| Each of the eight new beats sounds as it is written down, and can be played whole at full speed with every hit right | ok | ok |
| No sideways scrolling at 320, 360, 740, 768 and 1024 px | ok | ok |
| No errors, and no requests to other sites | ok | ok |

Light and dark at 360 px were looked at in the browser inside the Claude app. notuff listened to the eight new beats and found them good.

## Found and fixed while checking

- The first hit of every bar stood half a place too far to the right in the loop. This came in with the practice part.
- Making a WAV of a long track took over two minutes. It takes about a second now.
- Several loud drums at once were louder than a WAV can hold, and would have sounded torn.
- Clicking a block and then pressing Alt with left went back a page in Chrome, instead of moving the block.
- Undo could take a take out of a loop that was not on the screen, without a word.
- "Remove loop" didn't ask, and a double click removed two loops.
- Pressing Enter once too often on "Move earlier" stopped the track and started a recording.
- On a phone the text of the big practice button fell outside the button.
- In dark colours the bar that walks along with the beat could hardly be seen, in the loop too.
- On a phone the pads jumped up 51 px when a recording started, and on a tablet 24 px.
- At fast tempos a first tap that came a little early could disappear.
- After starting with Space on the Record button, the next Space cancelled the recording instead of playing the kick.
- Hits changed by hand could disappear when a new layer was recorded, and moving a hit past another one removed that one.
- Two taps of one drum on one place sounded twice as loud.
- The first touch on a pad made no sound.
- With a long list of beats, the question before deleting one appeared out of sight.

## Not tested

- Firefox: not installed on this PC
- Safari
- Learning a beat by someone who can't drum: is two good rounds the right goal, and are the tips clear?
- A real tablet or phone, with real fingers and real sound delay
- A screen reader
- The slider at 50% against 80%, by ear
- The track by ear: do the variations and fills sound good?
- The MIDI file in a real music program. It was read back with our own reader
- How long a first-time user needs. The design aims for under two minutes from opening the page to a tidied loop. The recording itself takes about 13 seconds at the starting tempo, so there is room, but nobody new has tried it yet.
