# Finding where the cycle starts

The refill gives no sign, so you may not know where the cycles fall. Every cycle is 70 draws, so there are
only **70 possible starts**. Pick any one and it splits your log into cycles: a partial one at the
beginning (it started before your first logged draw), some full ones, and a partial one at the end.
The log narrows the 70 down in two ways.

## 1. Ruling starts out (what the page does)

A start is ruled out when any cycle it implies can't be real:

- a full cycle without exactly 1 gold, 3 purple, 10 turquoise and 56 blue, or
- any cycle, full or partial, with more of a colour than a cycle holds.

With `w` counted as turquoise or blue and `*` as anything, the test per cycle is just
`gold ≤ 1, purple ≤ 3, turquoise ≤ 10, blue ≤ 56, turquoise + blue + w ≤ 66`.
A full cycle can't pass that with the wrong mix, because its counts add up to 70, so the
"exactly" rule needs no separate check.

This is certain: the true start is never ruled out unless the log has a mistake. It is
`track()` in `js/tracker.js`, and the page shows its count.

The gold is the strongest clue. A gold at draw *a* and the next gold at draw *b*, with no unseen draws between them, mean a cycle starts
at some draw from max(*a* + 1, *b* − 69) to min(*a* + 70, *b*). Purples and turquoise narrow it the same
way, more loosely.

## 2. Weighing what's left (sim/start-odds.js)

Starts that still fit are not equally likely. Each one predicts a different chance for the log you
actually saw, and the ratio of those chances is how much more likely one start is than another.

The chance of the log under a start is worked out draw by draw. Because the balls come out of each
refill in a random order, the draws you didn't see (before the log, or logged as `*`) are just a random
handful of the box. So, given the colours seen so far in a cycle, the next ball is colour *c* with chance

    (c's count in a full box − c's already seen this cycle) / (70 − draws seen this cycle)

The chance of the whole log is the product of these. A start's odds are its chance divided by the total
over all 70 (with equal odds before any draws). A `w` is handled exactly by keeping, per cycle, the
spread of how many of its `w`'s were turquoise.

In practice, a start gains weight when its refill point splits up clusters of rare balls: two purples
close together and a third soon after make a refill between them more likely.

`sim/start-odds.js` has `startOdds(log, first)` (one chance per start, in the same order as
`track().possible`), `nextDrawOdds`, `ballsLeft` and `refillWithin`. The tests check it against a
brute-force calculation and confirm a start gets a chance exactly when `track()` says it fits. The page
doesn't use it yet.

## How fast it narrows

`node sim/find-start.js` hides a random start, logs real draws and measures both methods at checkpoints.
400 runs, every draw seen clearly:

| Draws logged | Starts that fit (median) | Starts covering 90% of the odds (median) | Odds within 3 draws of the truth |
| --- | --- | --- | --- |
| 35 | 70 | 60 | 12% |
| 70 | 60 | 38 | 23% |
| 105 | 25 | 13 | 48% |
| 140 | 7 | 6 | 67% |
| 210 | 3 | 3 | 89% |
| 280 | 2 | 2 | 97% |
| 420 | 1 | 1 | 99% |

Down to a single start took a median of **400 draws**, and 950 for the slowest 10%.

- Before the first refill you learn little, unless rare balls cluster (two golds, or a fourth purple).
- After about 70 draws you have crossed a refill for sure, and the full-cycle counts start to bite.
- Within 2–3 cycles you usually know the start to within a few draws. The last step is slow because
  two neighbouring starts differ only in which cycle one edge ball belongs to, and that ball is blue
  80% of the time, which tells them apart only when it's a rarer colour.

### Unsure draws slow it down a lot

With 1 in 10 turquoise and blue logged as `w` and 1 in 20 draws as `*`
(`node sim/find-start.js --w=0.1 --star=0.05`), the median number of starts that fit is still 15 after
210 draws and 5 after 420, and fewer than half the runs get down to one start within 1400 draws.
Telling turquoise from blue matters most here, because those two make up most of the evidence.

## Once you know it

Set **Cycle starts at draw** and the page tracks the box exactly. A mis-recorded draw shows up later as a
cycle that doesn't add up, so a wrong start or a slip won't go unnoticed for long.
