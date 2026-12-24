# Learn a beat: design of the practice part

Status: notuff asked for this part on 2026-12-23 ("beats that are already set up, that you can play along with to learn drums") and to have it designed and built without more questions. Everything below that is not in that sentence is my call.

## What it is and why

Pick a ready-made beat, hear it, and learn to play it one drum at a time. It is for someone who has never drummed and wants a real beat in their hands within a few minutes.

You learn timing and using your hands apart from each other. You don't learn to hold sticks or use pedals, and the page doesn't pretend you do.

## Approaches

| Way | Good | Less good |
|---|---|---|
| **1. Step by step (chosen)** | How beats are really learned. You always hear the whole beat, because the computer plays what you don't | Less of a game |
| 2. Hits that come towards you, like Guitar Hero | The most fun at first | You follow the screen instead of listening, and it needs a new kind of screen |
| 3. Play everything, then get a score | Little to build | Too hard for a beginner, and a score doesn't say what to do |

## It has failed if

- It says something about your playing that isn't true.
- A beginner gets stuck on the first beat.
- You need music terms to follow it.

## How it works

1. **Two parts in one page:** "Make a beat" is what there was. "Learn a beat" is new. Pads, keys, sounds and settings are shared. You can't switch while recording.
2. **Eight beats** from very easy to hard, all common patterns written down by us, without song names. Each is two bars long.
3. **Listen** plays the whole beat.
4. **Steps:** the first step is one drum, and each next step adds one. The computer plays the drums that are not yours yet. You can go to any step, nothing is locked.
5. **Speed:** slow (60%), medium (80%) or full speed. It starts slow. Never under 50 BPM.
6. **Playing:** four clicks, then the beat goes round and round. A soft click on every beat can be turned off.
7. **After every round** you see each of your hits: right, early, late, missed or extra, and one tip about the biggest problem. While you play the next round, the last result stays on screen.
8. **Two good rounds in a row** finish the step. The beat stops, and the big button becomes the next step. After the last step it offers the whole beat at the next speed, because you know the parts by then. After full speed comes the next beat. Enter presses the big button, so your hands can stay at the keys.
9. **Progress** is kept in this browser: which steps you finished at which speed.

## What we can say honestly

- The sound reaches you later than the browser knows, and how much differs per device. So one steady delay over a whole round is taken out before judging, between 120 ms early and 250 ms late.
- Is that delay over 80 ms, then the page says so: it can be the headphones, or waiting for the sound instead of playing with it. It doesn't guess which.
- **Right** is within 45 ms. **Early** and **late** go up to 150 ms, but never further than half the way to the next hit of that drum. Further away is missed, and the tap is extra.
- Every hit that is early, late, missed or extra is a mistake. A round is good with one mistake at most, or one for every five hits in busier beats.
- Loudness is not judged: keys can't feel it.

## Parts

| Part | Where |
|---|---|
| Judging one round, no browser code | `src/groove/judge.ts` |
| The beats, and the words for tips | `src/practice/beats.ts`, `src/practice/words.ts` |
| Start, rounds, steps and progress | `src/practice/practice.ts` |
| Keeping progress | `src/store/progress.ts` |
| The screen | `src/ui/Learn.tsx`, `src/ui/PatternView.tsx` |

## The screen

- The big button, Listen and the pads are at the top, and never move while you play. The pads of your step have a line around them.
- Next to the pads, or under them on a phone, are the two bars of the round, with a bar that walks along. Right, early, late, missed and extra each have their own shape, so colour is never the only difference.
- Steps, speed and the click come after that on a phone, and above the pads on a wide screen.
- The beats are at the bottom, each with a small picture of its pattern and how far you are.
- A screen reader hears the pattern in words, and the tip after every round.

## When something goes wrong

| Situation | What happens |
|---|---|
| No hits in a round | A reminder of which pad or key to use. The beat goes on |
| You leave the page | It stops. Finished steps are kept |
| The browser won't save | Practising works, progress is gone after closing |
| You tap along during the four clicks | Those taps don't count |

## How we know it works

1. Simulated players: one with a steady delay and normal wobble passes, one who misses, rushes or adds hits is told exactly that.
2. A scripted player finishes a whole beat in Chrome and Edge, by keyboard and by touch.
3. It fits at 360 px, on a phone on its side, in light and dark, and works with the keyboard only.
4. By hand, later: someone who can't drum tries the first beat.

## Later

- Practise a loop you made yourself. Built since, together with eight more beats, see `2026-12-24-own-loops-design.md`.
- A new beat every day, or beats that others share.
