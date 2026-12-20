# The draw log page: reference

What each part of the page shows and how it works it out. The page's own **Help** panel covers the log
in brief; for setting the page up, deploying it and Drive sync, see the [README](../README.md). The menu at
the top left switches between the log and the strategy guide (see the README).

## The log

The log is one letter per draw, in order:

| Letter | Means |
| --- | --- |
| `b` | Blue |
| `t` | Turquoise |
| `p` | Purple |
| `g` | Gold |
| `w` | Turquoise or blue, unsure which |
| `*` | Not seen: any colour |
| `e` | An extra draw from outside the pool |

- **Adding draws.** The square buttons add `b`, `t`, `p` and `g`, with `w`, `*` and `e` on a second row
  (on narrow phones, a switch swaps between the two rows). **Undo** removes the last letter. With neither
  number box nor the log focused, the keys `b`, `t`, `p`, `g`, `w`, `*` and `e` add letters too.
- **Sound.** Each draw the buttons or keys add plays a short high ping, and undo a lower, falling tone, so
  you can hear that a tap counted: two pings for one tap means it counted twice. A ping starts at least
  0.12 s after the one before, so two draws logged in the same instant are still two pings rather than one
  louder one. Typing in the log makes no sound. Untick **Ping for each draw logged and undone** for none;
  the tick is kept in this browser only.
- **Fixing mistakes.** The log is an editable text box. It keeps 10 letters per line however you edit it,
  ignores anything that isn't one of the seven letters, and deleting a line break deletes the draw next to it.
- **Extra draws.** An `e` counts as a draw, so the draws after it are numbered on by one, but it takes no
  ball from the box and belongs to no cycle: a cycle is 70 draws from the pool, however many `e`s come
  among them.
- **Draw numbers.** The grey number in the margin is the draw number before the line's first letter,
  shown on the first line and at every hundred, with a faint rule across at each hundred.
- **Colours.** Gold orange, turquoise turquoise, purple light magenta, blue black in light mode and white in
  dark mode. `w` and `*` are grey; a `w` the counts settle (below) takes that colour with a dotted underline.
  The first draw of each cycle is highlighted.

## The two numbers above the log

**Start tracking at draw** is the draw you start logging from. The text box always starts on a multiple of
10, so every line starts at a draw ending in 1, and the page fills its first line with `*` up to the
tracking start: start at 5978 and the box starts after draw 5970, with seven `*` for draws 5971–5977.
Draws before the box count as unseen: they are part of your history, but the page doesn't know their
colours. Changing the tracking start later moves the draws already logged to start at the new draw.

**Cycle starts at draw** is any draw that starts a cycle (every 70th pool draw from it does too). Leave it
empty if you don't know it; the page then searches for it (below). A start you type in is checked against
the log once, and the line under the inputs says whether it fits. The start is kept as a ball rather than
a draw number, so an `e` logged before a start that's still ahead moves its draw number on by one.

Example: tracking from 5978, cycle at 5978, log `*******bbb`. The seven `*` are draws 5971–5977, the end of
a cycle you didn't watch, and the first `b` is draw 5978, the first ball of the new cycle.

## The box panel

With a cycle start set, the panel describes the cycle the **next** draw comes from:

- **Balls left** and the draw numbers of the cycle, with a 10 × 7 grid of the balls still in it.
- **Gold still in / Gold is out**, or **Gold may still be in (n% chance)** when the cycle has unseen draws.
- **Points left**: blue + 2 × turquoise + 3 × purple + 6 × gold still in the box, gold counted.
  This is the number the strategy uses ([strategy.md](strategy.md)).
- **Draws made**: every draw so far, the ones before the text box and `e`s included, to check against the
  game's count. It shows before a cycle start is set too.
- **Refill after**: the draw number of the cycle's last ball.
- **Turquoise, purple and blue left.**

### Ranges

A `w` or `*` in the current cycle leaves some counts open, and the panel shows them as ranges such as
`8–10`. The page tries every way the unknown draws could have gone that fits a cycle of 1 + 3 + 10 + 56,
so each range is exact: every value in it is possible, and nothing outside it is.

Any draws of the current cycle before the text box count as unseen, so filling them with `*` is
optional.

### Gold with unseen draws

If the gold hasn't been logged this cycle but some draws weren't seen, the gold may have gone in one of
them. Because the balls come out in a random order, every ball not yet logged is equally likely to be
the gold, so the chance it is still in the box is

    balls left / (balls left + unseen draws this cycle)

## w: turquoise or blue

A `w` is resolved per cycle from the fact that a cycle has exactly 10 turquoise and 56 blue:

- If the cycle already has all 10 turquoise, every `w` in it is blue (and likewise for 56 blue).
- Once a cycle is complete, its counts often fix how many of its `w`'s were turquoise. If that is all of
  them or none, they take that colour. If it is some of them, a note says how many, for example
  "1 of the 2 w's are turquoise, but the counts can't say which".

The letter in the log stays `w`; only its colour changes.

## Notes and errors

A cycle that can't be real is flagged in red, with a note under the log (the newest 5, then a count of
the rest):

- More of a colour than a cycle holds (a second gold, a fourth purple, an 11th turquoise, a 57th blue):
  those letters are highlighted.
- A complete cycle missing its gold or a purple, with too few unseen draws to account for it.
- Turquoise and blue counts that don't fit 10 and 56 however the `w`'s are split.

An error usually means a mis-tapped letter or a wrong cycle start.

Two kinds that can turn up in every cycle when `w`s aren't logged carefully share one line each instead:
cycles whose only problem is the turquoise and blue counts, and cycles whose counts say how many of their
`w`s are turquoise but not which. Tick **Don’t work out the w’s or show notes until the box refills**
when that stops mattering, say once the gold is out: `w`s then stay grey and the notes go, while the box
and the error highlights carry on. It unticks itself once the next draw comes from a new cycle.

## Clearing old draws

With a cycle start set, **Keep only the last 2 cycles**, beside the two numbers above the log, removes the
draws before the last two cycles that have draws in the log: the one the last draw is in, and the one before
it. Right after a refill that is the two cycles just finished. The button shows only while there are draws
before them to remove.

Tracking then starts at the first draw kept, with `*`s filling the text box's first line up to it as with any
tracking start, and **Cycle starts at draw** moves onto that draw. Any `e`s removed with the old draws move
the pool numbers on, which the cycle start follows, so it stays on the same ball. The box, and the notes
and highlights for the two cycles kept, come out the same as before.

The page asks first, as the draws removed can't be brought back. With Drive connected, they go from the
Drive file too.

## Finding the cycle start

With **Cycle starts at draw** empty, the panel shows how many of the 70 possible starts still fit the log
instead of the box. A start fits when every cycle it implies could be real: no colour over its count,
with `w` as either turquoise or blue and `*` as anything.

Once fewer than 6 starts are left and they are side by side, they are highlighted in the log and offered
as buttons. Tap one to use it. How quickly this happens, and how to do better with odds instead of a
yes/no fit, is in [finding-the-cycle.md](finding-the-cycle.md).

## Code

| What | Where |
| --- | --- |
| Cycles, ranges, errors, `w` resolution, gold chance | `js/draws.js` (`analyze`) |
| Which starts fit | `js/tracker.js` (`track`, `startFits`) |
| Keeping the last 2 cycles | `js/draws.js` (`lastCyclesStart`), `js/store.js` (`keepFrom`) |
| Colours, highlights, pips, notes | `js/render.js` |
| Page wiring | `js/app.js`, `index.html` |
