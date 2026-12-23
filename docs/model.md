# A mathematical model of the strategy

The simulation (`sim/cooldowns.js`) plays out thousands of random days. This page sets out a model that gets
the same averages straight from the rules: a Markov chain that carries the chance of every state of the box
and the slots through a day. It takes each player's own draw time and cooldown, gives gold a day and drawing
time for any waiting level W in a fraction of a second, and finds that player's best W.

For any W from 24 up, across draw times of 0.75–3 minutes and cooldowns of 1.5–2 hours, it matches the
simulation to within 2.6% on gold a day and 4.1% on draws a day. It is not reliable below W ≈ 16 (see
[Where it's off](#where-its-off)), which is far from where anyone should play.

Code: `js/model.js` (pure functions, usable on the page), checked by `test/model.test.js` and
`node sim/model-check.js`.

## Inputs

| Symbol | Meaning | Range (default) |
| --- | --- | --- |
| $\tau$ | Time one draw takes | 0.75–3 min (1.5) |
| $c$ | Cooldown after announcing a blue | 1.5–2 h (1.6) |
| $W$ | Wait for a slot only at $W$ points left or fewer | 0–91 |
| $K$ | Slots | 6 |
| $T$ | Daily window for announcing and drawing | 14 h |

Turquoise, purple and gold cooldowns are $2c$, $3c$ and $6c$. Points use the same multiples (blue 1,
turquoise 2, purple 3, gold 6), so a points level means the same thing whatever a player's $c$. Every draw
is taken to last exactly $\tau$.

The rule being modelled ([strategy.md](strategy.md)): while the gold is in, announce whenever a slot is free;
with all slots busy, wait for one if the points left are at most $W$, otherwise draw on unannounced. Once the
gold is out, draw unannounced.

## Two facts about the box

### Each announcement is worth 1/r

With $r$ balls left and the gold still in, the next ball is the gold with chance $1/r$, and the gold is still
in before that draw with chance $r/70$. So a cycle's gold is caught with chance

$$\pi = \frac{1}{70}\sum_{r=1}^{70} \phi_r ,$$

where $\phi_r$ is the chance the draw with $r$ balls left is announced, given the gold is still in. All a rule
can do is decide where in the cycle its limited announcements go.

### Points left, and the wait zone

With $r$ balls left and the gold in, the other $r-1$ balls are a random handful of the 69 non-gold balls. If
$t$ of them are turquoise and $p$ purple, the points left are

$$\text{points} = 6 + (r-1) + t + 2p ,$$

and $(t, p)$ is hypergeometric:

$$P(t, p \mid r) = \frac{\binom{10}{t}\binom{3}{p}\binom{56}{r-1-t-p}}{\binom{69}{r-1}} .$$

So the chance of being in the **wait zone** (points at most $W$) with $r$ balls left is

$$\zeta_r = \sum_{t,\,p\;:\;5 + r + t + 2p \,\le\, W} P(t, p \mid r) .$$

On average the points left are $6 + (r-1)\cdot\tfrac{85}{69}$, so the zone starts at about
$r_W \approx 1 + (W-6)\cdot\tfrac{69}{85}$ balls left: about 46 for $W = 62$ and 22 for $W = 32$.

Points only go down as balls come out, so once in the zone you stay in it until the gold is out. The chance
of entering it with the draw from $r$ to $r-1$ balls is

$$e_r = \frac{\zeta_{r-1} - \zeta_r}{1 - \zeta_r} .$$

Inside the zone fewer turquoise and purple are left than outside it, so the colour of the next non-gold ball
depends on which side you are. Inside, it is turquoise with chance $E[t \mid \text{zone}]/(r-1)$, and
likewise for purple and outside. This matters because it sets how long the slots stay busy.

## The chain

Time moves in steps of one draw time. A day's window holds $S = \lceil T/\tau \rceil$ steps. The state at the
start of a step is

$$X = (r,\ z,\ q,\ \ell)$$

| Part | Meaning |
| --- | --- |
| $r$ | Balls left in the box, 1–70 |
| $z$ | Gold out; gold in; or gold in and in the wait zone |
| $q$ | Free slots |
| $\ell$ | Slots locked by a gold |

The other $K - q - \ell$ slots are busy with a blue, turquoise or purple. The chain doesn't follow one random
path: it carries a probability for every state (4,620 of them), so a single pass gives exact expectations.

Each step has two parts.

**1. Releases.** Slots whose cooldowns ended during the last step come free (next section).

**2. One draw time.**

| In state | What happens | Goes to |
| --- | --- | --- |
| Gold in, $q \ge 1$ | Announce and draw | With chance $1/r$ the gold: gold out, $q-1$, $\ell+1$. Otherwise a turquoise, purple or blue at the box's odds: $q-1$, $r-1$, entering the zone with chance $e_r$ |
| Gold in, in the zone, $q = 0$ | Wait | Unchanged; the step counts as waiting |
| Gold in, outside the zone, $q = 0$ | Draw unannounced | With chance $1/r$: gold out. Otherwise $r-1$, entering the zone with chance $e_r$ |
| Gold out | Draw | $r-1$ |

After the 70th ball the box refills: $r = 70$, gold in, in the zone with chance $\zeta_{70}$ (1 only for
$W \ge 91$).

### Releases: fixed cooldowns, shared out

A slot used for a ball of colour $x$ at step $s$ is free again from step $s + d_x$:

$$d_b = \lceil c/\tau \rceil,\quad d_t = \lceil 2c/\tau \rceil,\quad d_p = \lceil 3c/\tau \rceil,\quad d_g = \lceil 6c/\tau \rceil .$$

With $a_x(s)$ the expected number of colour-$x$ announcements at step $s$, the releases due at step $s$ are

$$R(s) = a_b(s - d_b) + a_t(s - d_t) + a_p(s - d_p), \qquad R_g(s) = a_g(s - d_g) .$$

The state doesn't say which slot was used when, so the model shares these releases out: each busy slot comes
free with chance $h(s) = R(s)/B(s)$, independently, where $B(s)$ is the expected number of busy slots
(likewise $h_g(s) = R_g(s)/B_g(s)$ for gold locks). From a state with $n = K - q - \ell$ busy slots,

$$i \sim \text{Binomial}(n,\ h(s)), \quad j \sim \text{Binomial}(\ell,\ h_g(s)): \qquad (q,\ \ell) \to (q + i + j,\ \ell - j) .$$

**This is the model's one approximation.** It keeps the timing of releases right on average, including the
burst each morning when all six slots are used within minutes and come free together about $c$ later. What it
loses is the link between a slot and the point in the cycle where it was used.

### Days and nights

Cooldowns keep running overnight ($24 - T = 10$ h). Blue, turquoise and purple cooldowns are at most $3c$,
so they always end before morning (this needs $3c < 24 - T$, true for $c$ up to 3.3 h). A gold lock ends
overnight unless it was announced less than $6c$ before the next window opens. That can only happen when
$6c > 24 - T$, so for $c$ above 1.67 h; such locks carry into the next day and end at their due step. The box
carries over unchanged.

The first day starts at a random point in a cycle with every slot free. The chain runs 6 days and averages the
last 4; more days change the result by less than 0.1%.

### Outputs

Per day: gold $G = \sum_s a_g(s)$; announcements, turquoise and purple the same way; draws; drawing time
(draws × $\tau$); and waiting time (waiting steps × $\tau$).

## Checks

### Two cases with exact answers

- **Never wait** ($W = 0$): every step is a draw, so $\lceil T/\tau \rceil$ draws a day (560 at 1.5 minutes).
- **Always wait** ($W = 91$): every gold is caught, so there is one gold per 70 draws.

The model gives both exactly (`test/model.test.js`). Always waiting also has a rough closed form. A caught gold
takes on average 35.5 announcements: 34.5 non-gold, with mean cooldown $\tfrac{85}{69}c$, plus the gold's
$6c$. That is $48.5c$ hours of slot time per gold. Six slots give about $T + 1$ hours each a day (the last
cooldowns run on into the night), so

$$G_{\text{always wait}} \approx \frac{K\,(T + 1)}{48.5\,c} \approx \frac{1.85}{c} ,$$

with $c$ in hours. This is within 4% of the simulation across the ranges above.

### Against the simulation

`node sim/model-check.js` compares the two over 150 cases: draw times 0.75, 1, 1.5, 2 and 3 minutes;
cooldowns 1.5, 1.75 and 2 hours; and W of 16, 24, 32, 40, 48, 56, 62, 70, 80 and 91 (simulation: 20,000
days each).

| W | Largest gold difference | Largest draws difference |
| --- | --- | --- |
| 24–91 | 2.6% | 4.1% |
| 16 | 5.0% | 2.8% |

At the default player (1.5 minutes, 1.6 hours):

| W | Gold, simulation | Gold, model | Draws, simulation | Draws, model |
| --- | --- | --- | --- | --- |
| 24 | 1.82 | 1.85 | 441 | 429 |
| 32 | 1.90 | 1.91 | 355 | 345 |
| 48 | 1.73 | 1.74 | 220 | 217 |
| 62 | 1.51 | 1.51 | 149 | 149 |
| 91 | 1.16 | 1.16 | 81 | 81 |

### Where it's off

Below W ≈ 16 most announcements are "whenever a slot is free", and then the cycle position each slot comes
back at matters, which the shared-out releases don't track. It depends on how one blue cooldown compares
with one cycle of drawing, $c / 70\tau$:

- At 1.5 minutes and 1.75 hours the ratio is exactly 1. A slot used at the start of a cycle comes back at the
  start of the next, where an announcement is worth only 1/70, and it keeps doing so. Never waiting then gets
  0.62 gold a day; the model says 0.79 (+26%).
- At 1.5 minutes and 1.6 hours the ratio is 0.91. Slots come back about 6 balls before a cycle ends, where an
  announcement is worth about 1/6. Never waiting gets 1.00; the model says 0.85 (−15%).

Once you wait, waiting paces the slots and this lock-step breaks up, so it fades by W ≈ 16 and is gone by 24.

## What it says for different players

`node sim/best-w.js` (target 1.5 gold a day):

| Draw time | Cooldown | Most gold: W | Gold a day | Drawing time | 1.5 gold a day: W | Drawing time |
| --- | --- | --- | --- | --- | --- | --- |
| 0.75 min | 1.5 h | 25 | 2.57 | 8.1 h | 74 | 1.6 h |
| 0.75 min | 1.75 h | 23 | 2.33 | 8.2 h | 59 | 2.0 h |
| 0.75 min | 2 h | 22 | 2.15 | 8.1 h | 50 | 2.4 h |
| 1 min | 1.5 h | 28 | 2.30 | 8.3 h | 72 | 2.2 h |
| 1 min | 1.75 h | 26 | 2.09 | 8.3 h | 57 | 2.8 h |
| 1 min | 2 h | 24 | 1.94 | 8.5 h | 49 | 3.2 h |
| 1.5 min | 1.5 h | 32 | 1.97 | 8.8 h | 69 | 3.3 h |
| 1.5 min | 1.75 h | 30 | 1.80 | 8.7 h | 54 | 4.3 h |
| 1.5 min | 2 h | 28 | 1.66 | 8.8 h | 44 | 5.2 h |
| 2 min | 1.5 h | 36 | 1.76 | 8.9 h | 64 | 4.7 h |
| 2 min | 1.75 h | 33 | 1.60 | 9.0 h | 48 | 6.1 h |
| 2 min | 2 h | 31 | 1.50 | 9.1 h | just out of reach | |
| 3 min | 1.5 h | 42 | 1.50 | 9.4 h | just out of reach | |
| 3 min | 1.75 h | 39 | 1.37 | 9.3 h | out of reach | |
| 3 min | 2 h | 37 | 1.27 | 9.2 h | out of reach | |

- **The best W for most gold moves with draw time**, from about 22–25 for fast drawers to 37–42 for slow ones.
  A slow drawer has fewer draws to spare, so waits earlier rather than spending draws on long shots.
- **Drawing time at the peak hardly moves**: 8–9.5 hours a day, whoever the player.
- **A longer cooldown lowers the most gold**, by about 15% from 1.5 to 2 hours, **and the W for it**.
- **The 1.5-gold W falls fast with cooldown**, because there is less to spare above the target. Two pairs peak
  just below 1.5 (1.497 and 1.498).
- **Gold a day steps down where a whole number of blue cooldowns fills the window**: 7 of 2 h, 8 of 1 h 45 min,
  9 of 1 h 33 min. There the last round of slots comes free as the window closes, too late to use; a minute
  shorter, it comes free in time. Gold a day can drop by 8% from one minute of cooldown to the next: always
  waiting at 1 minute a draw, the simulation gives 1.012 gold a day at 1 h 59 min and 0.930 at 2 h (the model
  0.999 and 0.927). With slower draws the step comes a minute or two earlier, as a slot is only used again at
  the start of a draw. Two of the cooldowns in the table above, 1.75 and 2 hours, sit right on a step, so a
  player a minute or two either side can do noticeably better or worse than their row.

## Using it

```js
import { model, bestW } from './js/model.js';

model({ drawMinutes: 2, cooldownHours: 1.8, W: 40 });
// → { gold, turquoise, purple, blue, announcements, draws, cycles, drawingHours, waitingHours, drawsPerGold, idle }

bestW({ drawMinutes: 2, cooldownHours: 1.8 }, { target: 1.5 });
// → { most: { W, gold, ... }, target: { W, gold, ... } or null, evaluations }
```

From the command line:

```sh
node sim/best-w.js --draw=2 --cooldown=1.8                  # one player
node sim/model-check.js --draws=2 --cooldowns=1.8 --waits=32,62
node sim/cooldowns.js run --draw=2 --cooldown=1.8 --wait=40 # the simulation, same player
```

One `model` call takes 0.2–2 seconds, depending on the machine (longer for faster draws, which mean more
steps); `bestW` makes 12–20 of them. That's too slow to follow a slider, so the page's strategy guide reads a
table instead. `node sim/guide-table.js` runs the model for every W from 0 to 91, for draw times of 45 seconds
to 3 minutes every 15 seconds and for every whole minute of cooldown from 1 h 30 min to 2 h (every minute,
because of the steps above), once for each number of slots from 4 to 8, and writes one table for each,
`js/model-tables/slots-4.js` to `slots-8.js`. The guide loads the one for the player's slots, and `js/guide.js`
reads it, interpolating between draw times in draws an hour. On the table's draw times it gives the model's
results; between them it stays within 3% of the model (`test/guide.test.js`). Against the simulation, with
6 slots at 12 players off the table's draw times and W of 24, 40, 62 and 91, it was within 2.2% on gold a day
and 5.1% on draws a day, about as close as the model itself.

## Limits

- **Draw time is the same for every draw.** If it varies, the average is a good stand-in while the spread is
  small next to a cooldown (one blue cooldown is 30–160 draws). To model it properly the step would become a
  draw of random length, with the cooldown delays $d_x$ spread over several steps.
- **The cooldown multiples 1 : 2 : 3 : 6 are the same for everyone.** If a player's differ, `WEIGHT` changes,
  and with it the points.
- **The cycle start is known, and the log is exact.** With `w` or `*` in the current cycle, the page shows the
  points as a range; the model doesn't say which end to use.
- **Only gold counts**, as in the simulation.
- **Low W** (below about 16): see [Where it's off](#where-its-off).
