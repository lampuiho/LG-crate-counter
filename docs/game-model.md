# The game model

Everything in the page, the strategy and the simulations rests on these rules. If the game turns out to
work differently, this is the page to correct first; [simulations.md](simulations.md) says which script
holds each rule.

## The box

- A full box holds **70 balls: 56 blue, 10 turquoise, 3 purple and 1 gold**.
- Each draw takes one ball out at random. Every ball still in the box is equally likely.
- Drawn balls go into a second box you can't see into. You do see each ball as you draw it.
- After the 70th ball, all 70 go back into the first box without any sign. That's a **refill**, and the
  70 draws between refills are a **cycle**.

So every cycle has exactly 1 gold, 3 purple, 10 turquoise and 56 blue, in a random order. That fact is
what makes the log useful: knowing which balls have come out this cycle tells you exactly what is left.

Draws are numbered from 1 across your whole history. A cycle starts at some draw number, and every 70th
draw after it starts the next cycle too. If you don't know where a cycle starts, there are only 70
possibilities; see [finding-the-cycle.md](finding-the-cycle.md).

## Announcing

A ball only counts for you if you **announce** before drawing it.

- You have **6 slots**. An announcement uses one free slot.
- The slot stays busy for a **cooldown** that depends on the ball that comes out. The blue cooldown $c$
  differs from player to player, from about 1.5 to 2 hours, and the others are multiples of it:

  | Ball | Cooldown | At $c$ = 1.6 h | Points |
  | --- | --- | --- | --- |
  | Blue | $c$ | 1.6 h | 1 |
  | Turquoise | $2c$ | 3.2 h | 2 |
  | Purple | $3c$ | 4.8 h | 3 |
  | Gold | $6c$ | 9.6 h | 6 |

- With all 6 slots busy you can still draw, but the draw isn't announced.

The **points** column is each cooldown in units of the blue one, so points mean the same for every
player. They add up to a useful number: the points of the balls still in the box. A full box is
56 + 20 + 9 + 6 = **91 points**, which is $91c$ of cooldown (145.6 hours at $c$ = 1.6 h). [strategy.md](strategy.md) explains why this number decides when to announce.

## Time

- Each draw takes a fixed time $\tau$ of your time: from about 45 seconds to 3 minutes depending on the
  player. The examples use **1.5 minutes** and $c$ = 1.6 h; [model.md](model.md) covers the rest.
- Waiting costs nothing: you can stop at any moment and come back later.
- You can only announce inside a **daily window of about 14 hours**. In the model, drawing also only
  happens inside it.
- Cooldowns keep running outside the window. The night is 10 hours. Blue, turquoise and purple
  cooldowns always end before morning; a gold's ($6c$) does too unless $c$ is over 1.67 hours and the
  gold was announced late in the day.
- The box keeps its state overnight: a cycle carries on where you left it.

## What counts

The goal is gold. Blue, turquoise and purple are treated as worth nothing, except that announcing them
uses up slot time.

## Earlier versions of the rules

The rules changed twice while the strategy was being worked out: first a plain daily budget
(30 announcements out of 300 draws), then a flat 1 h 40 min (later 1 h 45 min) cooldown for every ball.
[earlier-rules.md](earlier-rules.md) keeps those results.
