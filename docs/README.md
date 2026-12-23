# Docs

How the draw log works, the strategy behind it, and the simulations that back the strategy.

| Page | What's in it |
| --- | --- |
| [game-model.md](game-model.md) | The rules everything else assumes: the box, refills, announcing, cooldowns, points |
| [draw-log.md](draw-log.md) | What each part of the page shows and how it's worked out |
| [finding-the-cycle.md](finding-the-cycle.md) | Working out where the cycles start from the log, and how fast that goes |
| [strategy.md](strategy.md) | When to announce and when to wait, under the current rules |
| [model.md](model.md) | A mathematical model of the strategy, for any draw time and cooldown, and each player's best W. The page's strategy guide shows its predictions |
| [simulations.md](simulations.md) | The scripts in `sim/`, what they model and how to re-run them |
| [earlier-rules.md](earlier-rules.md) | Results for earlier versions of the rules |

## In short

- A box of 70 balls (56 blue, 10 turquoise, 3 purple, 1 gold) is drawn one at a time and silently
  refilled after the 70th. Every 70-draw cycle has the same mix, so a log of what came out tells you
  what's left.
- The page tracks that, and works out where the cycles start if you don't know.
- Announce whenever a slot is free while the gold is in. When slots are busy, wait for one only once
  the box is down to W points (blue 1, turquoise 2, purple 3, gold 6). W ≈ 62 gives about 1.5 gold a day
  for 3.7 hours of drawing; W ≈ 32 gives the most, about 1.9 a day for 8–9 hours. Those figures are for
  1.5 minutes a draw and a 1.6-hour cooldown; the model gives them for any other player, and the page's
  **Strategy guide** (from the menu at the top left) shows them for your own draw time, cooldown and slots.
