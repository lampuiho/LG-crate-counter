# Simulations

The scripts in `sim/` produced every figure in these docs. They are plain ES modules with no
dependencies, like the rest of the repo, and run with Node 22 or later from the repository root.
Each one is seeded, so the same command gives the same numbers. The model in `js/model.js`
([model.md](model.md)) gets the cooldown simulation's averages without random draws.

| Script | What it does | Used in |
| --- | --- | --- |
| `sim/cooldowns.js` | Real-time model of drawing and announcing with cooldown slots | [strategy.md](strategy.md), [earlier-rules.md](earlier-rules.md) |
| `sim/daily-cap.js` | The first rules (30 announcements a day), with the exact best policy | [earlier-rules.md](earlier-rules.md) |
| `sim/start-odds.js` | Odds of each cycle start given the log (a library, not a script) | [finding-the-cycle.md](finding-the-cycle.md) |
| `sim/find-start.js` | How fast the log pins down the cycle start | [finding-the-cycle.md](finding-the-cycle.md) |
| `sim/model-check.js` | Compares the model in `js/model.js` with `sim/cooldowns.js` over a grid of players and W | [model.md](model.md) |
| `sim/best-w.js` | The best W for given draw times and cooldowns, from the model | [model.md](model.md) |
| `sim/guide-table.js` | Runs the model over a grid of players and every W, for the page's strategy guide (`js/model-tables/`) | [model.md](model.md#using-it) |
| `sim/common.js` | Shared pieces: the box, a seeded random source, statistics, options | |

`test/start-odds.test.js` checks `sim/start-odds.js` against a brute-force calculation and against
`js/tracker.js`, and `test/model.test.js` checks the model against the simulation; both run with
`npm test`. The other scripts aren't tested; their output is the check.

## sim/cooldowns.js

```sh
node sim/cooldowns.js                         # headline results for the current rules
node sim/cooldowns.js run --wait=62           # one policy, plus how gold is spread across days
node sim/cooldowns.js run --announce=74 --wait=60
node sim/cooldowns.js search                  # every announce/wait pair on a grid
node sim/cooldowns.js search --target=1.8     # cheapest way to 1.8 gold a day
node sim/cooldowns.js windows --rules=flat100 # gold a day against the window length
node sim/cooldowns.js run --wait=40 --draw=2 --cooldown=1.8   # another player
```

Options: `--rules=current|flat100|flat105`, `--days=20000`, `--seed=1`, `--window=14` (hours),
`--draw=1.5` (minutes per draw) and `--cooldown=1.6` (the blue cooldown in hours; the other balls keep
their multiples of it). In code, `playerRules({ drawMinutes, cooldownHours })` builds the rules for one
player.

### Model

Time is kept in minutes. Each simulated day:

1. The window opens at the start of the day and closes `windowHours` later.
2. Before each draw, if the gold is still in and the points left are at most `announceAt`:
   - a free slot (its cooldown over) is used to announce;
   - otherwise, if the points left are at most `waitAt`, the clock jumps to when the first slot frees.
     If that is after the window closes, the day ends there.
3. The draw takes `drawMinutes`. An announced ball's slot is busy until announce time + that ball's
   cooldown.
4. When the window closes, drawing stops. The box and the slot timers carry over; the next day starts
   24 hours after the last.

The rules object holds the draw time, the number of slots, the window length and the four cooldowns.
Points are each cooldown divided by the blue one (1, 2, 3, 6 under the current rules; all 1 with a flat
cooldown, so points equal balls).

### Policy

`simulate(rules, { announceAt, waitAt, maxTurquoise }, { days, seed })`:

- `announceAt`: announce only when points left ≤ this (91 means any time).
- `waitAt`: when slots are busy, wait only when points left ≤ this (0 means never, 91 always).
- `maxTurquoise` (optional): also skip announcing while more turquoise than this are left.

It returns gold, turquoise, purple and blue announced per day, announcements, draws, drawing hours,
waiting hours, and the share of days with 0, 1, 2, 3 and 4+ gold.

### Averaging over cycle positions

A day of steady drawing is exactly 8 cycles (560 draws), so one long run starts every day at the same
point in a cycle, and policies that never wait give different answers depending on that point. The days
are therefore split into 50 separate runs, each starting at a random point in a cycle.

### How the strategy figures were found

1. `search` over a grid of `announceAt` and `waitAt` (6,000 days each) to find the region that matters.
2. A finer grid near it with 40,000 days each, which showed announcing whenever a slot is free is never
   worse than holding back.
3. The W table in [strategy.md](strategy.md): `announceAt` 91, `waitAt` from 0 to 91, 40,000 days each,
   seed 11. Differences of 0.01–0.02 gold a day are within run-to-run noise.

## sim/daily-cap.js

```sh
node sim/daily-cap.js
```

Plays the simple rules from [earlier-rules.md](earlier-rules.md) and the exact best policy. The best
policy comes from dynamic programming over every state that matters: balls left, gold in or out,
turquoise left, draws left today and announcements left, with a choice of draw, announce or stop for the
day. Days repeat forever, so it uses relative value iteration (moving half way each step, because the box
position at the start of each day cycles round). Takes about 20 seconds.

## sim/find-start.js

```sh
node sim/find-start.js
node sim/find-start.js --w=0.1 --star=0.05    # with unsure and unseen draws
```

Options: `--runs=400`, `--seed=1`, `--w` (chance a turquoise or blue is logged as `w`), `--star` (chance any
draw is logged as `*`). Uses `js/tracker.js` for which starts fit and `sim/start-odds.js` for the odds.

## sim/guide-table.js

```sh
node sim/guide-table.js          # 4 to 8 slots
node sim/guide-table.js 5 7      # only these
```

Writes the tables the page's strategy guide reads its predictions from, one for each number of slots
(`js/model-tables/slots-4.js` to `slots-8.js`): gold and draws a day from the model for every W from 0 to 91,
for draw times of 45 seconds to 3 minutes every 15 seconds and every whole minute of cooldown from 1 h 30 min
to 2 h. That's about 28,500 model runs a table, spread over the machine's cores with worker threads, and each
table is written as soon as it's done. On 20 cores, 6 slots take about 25 minutes; fewer slots are quicker and
more slots slower. Re-run it when the model or the game's rules change.

## Not modelled yet

Ideas that came up but haven't been simulated:

- Draw times that vary from draw to draw. Both the simulation and the model take every draw to last the
  same time.
- Playing the current rules without knowing the cycle start, using `startOdds` to judge the box.
- Points as a range (from `w` or `*` in the current cycle): which end to act on.
- Loosening W in the last hours of the window, since the slots reset overnight anyway.
- Drawing unannounced outside the window.
- Giving turquoise or purple a value (`maxTurquoise` is there to start from).
