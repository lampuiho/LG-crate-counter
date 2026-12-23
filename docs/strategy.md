# Strategy: when to announce

For the current rules in [game-model.md](game-model.md): 6 slots, cooldowns of 1.6 / 3.2 / 4.8 / 9.6 hours
for blue / turquoise / purple / gold, 1.5 minutes per draw, announcing only inside a 14-hour window, and
waiting free. Draw time and cooldown differ from player to player; [model.md](model.md) gives the best W
for other values (from about 22 to 42 for the most gold), and the page's **Strategy guide** (from the menu at
the top left) works it out for your own, and your number of slots, with this page's advice in plain words. The goal is the most gold for the least drawing time. It assumes you know where the cycle
starts, so you know exactly what is in the box.

## The rule

While the gold is still in the box:

1. **If a slot is free, announce.**
2. **If all 6 slots are busy:**
   - with **more than W points** left in the box, draw on without announcing;
   - with **W points or fewer**, stop and come back when a slot frees.
3. **If no slot will free before your window closes, stop for the day.** Every slot is free next
   morning and the box is where you left it.

Once the gold is out, draw the rest of the cycle unannounced, whenever it suits you.

Points left = blue + 2 × turquoise + 3 × purple + 6 × gold still in the box (gold counted). A full box
is 91. The page shows it as **Points left**.

## Choosing W

W is the only setting. It trades drawing time for gold:

| W (points) | Gold a day | Draws a day | Drawing time | Draws per gold |
| --- | --- | --- | --- | --- |
| never wait | 0.99 | 560 | 14.0 h | 564 |
| 24 | 1.82 | 440 | 11.0 h | 242 |
| 28 | 1.88 | 395 | 9.9 h | 210 |
| **32** | **1.90** | 352 | 8.8 h | 185 |
| 36 | 1.89 | 313 | 7.8 h | 166 |
| 40 | 1.85 | 278 | 6.9 h | 150 |
| 48 | 1.74 | 219 | 5.5 h | 126 |
| 56 | 1.61 | 175 | 4.4 h | 109 |
| **62** | **1.51** | 149 | 3.7 h | 99 |
| 68 | 1.42 | 128 | 3.2 h | 90 |
| 80 | 1.25 | 97 | 2.4 h | 77 |
| always wait | 1.16 | 81 | 2.0 h | 70 |

40,000 simulated days each (`node sim/cooldowns.js run --wait=W`). Every row announces about 38–41 times
a day and catches about 5–6 turquoise and 1.5–1.7 purple.

- **Most gold: W ≈ 32–36**, about 1.9 a day for 8–9 hours of drawing. Below 32, waiting less only adds
  draws, and gold starts to fall.
- **1.5 gold a day for the least time: W ≈ 62**, about 3.7 hours of drawing.
- **Always waiting** catches every cycle's gold (70 draws per gold, the least possible), but the slots
  and the 14-hour window then cap you at about 1.16 a day.

## Why it works

### Points left say how good an announcement is

With *r* balls left and the gold still in, the next ball is gold with chance 1/*r*. If you announce, the
slot is busy for the cooldown of whatever comes out, on average (total cooldown of the balls left) / *r*.
Divide the two and *r* cancels:

    chance of gold per hour of slot time = 1 / (total cooldown left in the box) = 1 / (c × points left)

So one number captures it. It falls as blue comes out, and faster when turquoise and purple come out,
which is why a cycle whose expensive balls come early gets good sooner than its ball count suggests.

### Free slots are worth using

A slot left idle earns nothing, so even a long shot is worth announcing. The worry is that it might be
busy later, when a better moment comes. In the simulations, holding slots back never paid: for the same
gold, announcing freely needed the fewest draws. Around 1.5 gold a day:

| Announce | Wait at | Gold a day | Draws a day |
| --- | --- | --- | --- |
| whenever a slot is free | ≤ 62 | 1.51 | 149 |
| only at ≤ 74 points | ≤ 60 | 1.52 | 155 |
| only at ≤ 62 points | ≤ 62 | 1.53 | 162 |

(`node sim/cooldowns.js search` tries every pair of thresholds.) Holding back does announce fewer
turquoise and purple, which would matter only if those cost you something.

### Busy slots: draw on early, wait late

Waiting is free, but drawing on unannounced moves the cycle forward and gets you to the next gold sooner.
Early in a cycle, each unannounced draw gives up only a small chance of the gold, so drawing on is cheap.
Late in a cycle each draw is a large share of the gold's chance, and the slots that free up next tend to
come in a run, often enough to see the cycle out. W is where one outweighs the other for you.

### The night is a free wait

Every slot recovers overnight (10 hours, longer than the 9.6-hour gold cooldown). Stopping when you're
out of slots late in a cycle means starting the next day with six slots on a box that's still hot.

## Assumptions and limits

- **Known cycle start.** The simulations know the box exactly. With `w` or `*` in the current cycle the
  page shows points as a range; the simulations don't say which end to use.
- **Only gold counts.** Turquoise and purple announced cost slot time and nothing else.
- **Drawing only inside the window.** Drawing unannounced outside it could only help.
- **Not proven best.** Six independent cooldown timers make an exact solution impractical. The rule was
  found by searching two thresholds (when to announce, when to wait) over a grid and checking the best
  with long runs. Results sit on a broad plateau: W within a few points of the values above gives nearly
  the same.
- **Averages.** These are long-run means. Single days are fairly steady
  (`node sim/cooldowns.js run --wait=W` prints this split):

  | W | No gold | 1 | 2 | 3 | 4 or more |
  | --- | --- | --- | --- | --- | --- |
  | 62 | 3% of days | 52% | 36% | 8% | 1% |
  | 32 | 3% | 29% | 47% | 19% | 3% |

## Earlier advice

Earlier versions of this advice announced only below a points level (62, then 74) as well as waiting.
Longer, seeded runs showed that limit doesn't help, so the rule is now a single threshold. Results for
earlier versions of the game's rules are in [earlier-rules.md](earlier-rules.md).
