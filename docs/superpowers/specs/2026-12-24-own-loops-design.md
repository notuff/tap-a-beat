# Practise your own loops, and more beats: design

Status: approved by notuff on 2026-12-24. Belongs to [Learn a beat](2026-12-23-learn-a-beat-design.md), and changes nothing in it that is not named here. Points marked **(my call)** were not in the text that was approved.

## What it is and why

notuff wants to practise loops made in "Make a beat", and wants more loops to practise. We read the second as more ready-made beats. Practising stays fun once you know the first eight.

## Approaches

A round is two bars now, and a loop can be 2, 4 or 8.

| Way | Good | Less good |
|---|---|---|
| **1. Pieces of two bars (chosen by notuff)** | Feedback after every 8 seconds at a slow speed. Screen and judging stay the same | You never play the whole loop in one go |
| 2. The whole loop in every round | Closer to real playing | 8 bars take 34 seconds at a slow speed, so you forget what went wrong |

## Your own loops

1. "Your loops" stands above the ready-made beats and shows the loops with hits of the beat that is open. A button "Practise this loop" stands next to the loop in "Make a beat".
2. A loop of 4 or 8 bars is cut into pieces of two bars, named "Bars 1-2" and so on. Pieces with the same drums on the same places appear once, and the name then holds all places: "Bars 1-2, 5-6". Empty pieces are left out **(my call)**.
3. Steps, speeds, rounds and tips work as they do for ready-made beats. The steps go kick, snare, clap, hi-hat, open hat, tom, without the drums you didn't use **(my call)**. After the last speed of a piece comes the next piece **(my call)**.
4. The loop sounds as it does with the slider where it stands, with your own feel and loudness. You are judged against what you hear, not against the exact beat.
5. Speeds that come out the same are shown once, because nothing goes under 50 BPM **(my call)**.
6. Progress belongs to the piece: its drums, places and tempo. Change one of those and it starts again. Undo the change and it is back **(my call)**.

## For all beats

- A round is not good when one of your drums was missed every time. Otherwise a step could be passed by leaving out a drum with one or two hits.
- With fewer than four hits in a round, no mistake is allowed **(my call)**. One mistake would be a third of it or more.

## Eight more beats

Sixteen in total, grouped by level. A beat can now have two different bars. The patterns are in `src/practice/beats.ts`. New are the tom, four drums at once, and a second bar that differs from the first.

## It has failed if

- Your loop doesn't sound like your loop here.
- It calls you late for playing exactly along with what you hear.
- The eight old beats lose their progress.

## Later

- Play all pieces of a loop in one go.
- Loops of other saved beats, without opening them first.
