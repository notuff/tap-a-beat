# Decisions made while building the track

The design left some things open. These are the choices made in the plan and on the way, with what it costs if one turns out wrong.

## What you notice when you use it

| Choice | Why | If it is wrong |
|---|---|---|
| The track plays once and stops at the end | It is a song, not a loop | - |
| "Play from here" on a block | Hearing the last fill would otherwise take over a minute | - |
| "Click while playing" is for the loop only | You hear what the WAV will contain | - |
| A variation that would leave nothing plays the loop as it is | A loop of only snare would turn into silent blocks | - |
| Lift opens the hi-hat in bar 1, 3, 5 and so on of the block | The open hi-hat then marks where the block begins | - |
| "Hi-hat only" in Bare means closed and open hi-hat | Leaving out one of them breaks the pattern | - |
| A drum you never played borrows a habit: tom from snare or else clap, snare from clap, clap from snare, open and closed hi-hat from each other | Otherwise a fill on the tom is exactly on the grid | Fills feel a little different |
| At most 128 bars, in blocks of 1, 2, 3, 4, 6, 8, 12 or 16 | Ten minutes at the slowest tempo, and a WAV of 54 MB | Two values in `src/store/track.ts` |
| Without a track, export saves the loop on the screen, once | Someone may only want the loop | - |
| Export always uses the tidied beat, also while "Compare with exact beat" is on. The window says so | Comparing is a test, and an exact export would sound robotic | - |
| Export sits in the track part, not at the top | A fifth button makes the top of a phone a row higher and pushes the pads down | - |
| Making a WAV stops the music | The page is busy for up to a second, and the sound would stutter | You press Play again |
| A track with several loud drums at once is turned down as a whole in the WAV | Together they can be louder than a file can hold, and cutting off the tops sounds torn | Such a file is a little softer than what you heard |
| Loops can be removed, together with their blocks | Undo alone can't remove an old one | - |
| Showing another loop while one plays starts that one. While the track plays, it plays on | You want to hear what you look at | - |
| Which loop is on the screen is not part of Undo | Undo is about the beat | - |
| Messages about the track stand in the track part, not above the pads | On a phone the line above the pads is off the screen there | - |

## Inside the code

| Choice | Why | If it is wrong |
|---|---|---|
| Project files are version 2. Version 1 still opens, with an empty track | An older page would drop the track without a word. Now it says the file is newer | - |
| Fills are stored by number, so runs are only added at the end of the list | Changing the list would change existing tracks | - |
| The id of a hit in a track is its drum and its moment in twelfths of a beat | The player remembers by id what has sounded. With the place, switching to triplets would leave a long stretch silent | - |
| Playing once only stretches with the tempo, not when the track gets longer | A block in front of what you hear may not make the music jump | - |
| The WAV is mixed in `src/audio/wav.ts` itself | A browser keeps every sound of the whole track busy: 128 bars took over two minutes, and now a second | The loudness of the drums is shared with the player in `sounds.ts`, and a check in the browser found no difference |
