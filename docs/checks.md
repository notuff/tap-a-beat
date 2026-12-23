# Checks of the loop

Done on 2026-12-23 on a Windows 11 PC, with the built page. A script pressed real keys and touched the screen in a fresh browser profile. All 257 automatic tests also pass.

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

## Found and fixed while checking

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
- A real tablet or phone, with real fingers and real sound delay
- A screen reader
- The slider at 50% against 80%, by ear
- How long a first-time user needs. The design aims for under two minutes from opening the page to a tidied loop. The recording itself takes about 13 seconds at the starting tempo, so there is room, but nobody new has tried it yet.
