# Decisions made while building the loop

The design and the plan left some things open. These are the choices made on the way, with what it costs if one turns out wrong. Below them are the small problems that are known and not fixed yet.

## What you notice when you use it

| Choice | Why | If it is wrong |
|---|---|---|
| The slider starts at 80%, although 50% came closest to real drummers | notuff approved 80% by ear, and simple beats gain more from tidying | One default value changes |
| A drum sounds once on a place. Of two taps there, the one closest to the beat counts, also at "As played" | Two at once is one hit that is too loud | A deliberate flam or very fast roll on one drum becomes one hit. The taps are still stored |
| A tap up to one place before the loop counts as beat one | At fast tempos an early first tap was lost | A deliberate note just before the loop sounds on beat one |
| Later layers go on top of earlier edits, and edits on top of earlier layers | The order in which you did things is what you expect to hear | - |
| Moving a hit several places in a row only counts where it ends | Otherwise every hit it passes disappears | - |
| Length and feel are fixed once there are hits, also hits put in by hand | Hits outside a shorter loop would make the saved beat unreadable | - |
| Recording over a loop drawn by hand counts as a layer, and one tap is enough | It plays along like any other loop | - |
| A layer without any taps is not kept | It would add an undo step that does nothing | - |
| A tempo change while playing keeps your place in the loop | Otherwise the loop would jump | - |
| Undo, redo and tempo do nothing while recording | One recording has one tempo | - |
| Renaming can't be undone with Undo | Undo would bring back old names and save times | - |
| Dragging the slider is one undo step | Otherwise one drag fills the whole undo list | - |
| Space plays the kick in the grid and on every button while recording. Enter does the work there | Space is the kick everywhere else too | - |
| The buttons for a hit are a row under the grid, not a small menu | Nothing gets cut off, and it works with a finger | The look of one part changes |
| On small screens the tempo and other settings come after the pads | Record and the pads have to fit on the screen together | With the Tab key you reach the settings before the pads |
| Leaving a beat that could not be saved asks first | "New beat" would throw a take away | - |

## Inside the code

| Choice | Why | If it is wrong |
|---|---|---|
| Edits remember after how many passes they were made (`Edit.after`) | Needed for the order above. Beats saved before this get "after all passes" | - |
| A remembered shift is ignored when four or more taps clearly show another one | After switching headphones a whole layer would land on the wrong place | A very late layer is centred on itself |
| Once a kick is recorded, earlier layers without a kick use its shift | Otherwise "record a kick to see your habit" stays after recording one | That layer moves by a few ms |
| `loopNotes` decides what replaces what, also for hits put in by hand | One place for that rule | Part of it moves to `resolveLoop` |
| `LoopState` has `clickBeats` | "Click while playing" has to follow tempo changes | One extra field |
| `findShift` adds the taps up once per level | Same result, and the tests went from 22 to 3 seconds | - |
| Reading files is in `src/store/check.ts` | Checking every field is a job of its own | - |
| Extra files: `drums.ts`, `tap-tempo.ts`, `Dialog.tsx`, `save-file.ts`, `Status.tsx`, `.claude/launch.json` | Shared by several parts, or tested on their own | - |
| `.gitattributes` keeps line endings the same everywhere | Git on Windows rewrites them otherwise | - |
| The drum sounds have no automatic test | They need a real browser, and were checked there | A broken sound only shows by listening |
| The check against real drummers also runs at more sloppiness and at 50% | One table hid that "as played" can be closer than 80% | - |
| The script that drives Chrome and Edge is not in this project | It depends on one PC | It has to be written again |

## Known and not fixed yet

- A file with an absurd number of taps freezes the page: 1.5 MB took 12 seconds (`src/groove/habit.ts`).
- Changing keys in one tab is overwritten by another tab that saves its settings later (`src/ui/session.ts`).
- After Undo the text can still say "Layer added. Undo takes it away again."
- When the browser never gives the sound back, there is no message, and the button can keep saying "Stop".
- Several taps while the sound is still off all sound at the same moment when it comes on.
- If a layer ends right before a hit that it replaces, that hit can sound twice, once.
- The Projects window closes when you select text and let go of the mouse outside it.
- Typing a new name while a recording runs is wiped at the next beat.
- A file that can't be read from disk gives no message.
- Safari may not give a clicked button the focus, so Delete and the arrow keys may do nothing after clicking a hit. Not tested.
