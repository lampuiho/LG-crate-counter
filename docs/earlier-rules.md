# Earlier versions of the rules

The rules changed twice while the strategy was being worked out. These results no longer describe the
game but are kept for reference, and the scripts still reproduce them.

## Version 1: a daily budget

**Rules:** up to 300 draws a day, of which up to 30 can be announced. No cooldowns. Cycle start known.

**Rule (gold only):** track the balls left and whether the gold is out.

- Announce when the gold is still in and the balls left are at most the smaller of 30 and your
  announcements left.
- Once the gold is out, stop announcing until the refill.
- Near the end of the day, if your announcements left are at least your draws left, announce every draw
  while the gold is in: unused announcements are lost.
- If you may stop early: when you run out of announcements with the gold in and 28 or fewer balls left,
  stop for the day and resume tomorrow with a fresh budget.

The window of 30 comes from the budget: announcing the last 30 balls of a cycle costs about 6.6
announcements per cycle on average (you stop when the gold appears), and 300 draws is about 4.3 cycles.

**Turquoise version** (one gold worth four turquoise): also count turquoise left, and announce only when
the balls left are at most 30 (0–2 turquoise left), 20 (3 left) or never (4 or more), still capped by
announcements left. "Never" at 4 or more is exact: from there the expected turquoise penalty is at least
the gold's value.

**Results** (`node sim/daily-cap.js`; "best possible" is the exact optimum from dynamic programming over
every box state, draw and budget):

| Strategy | Gold a day | Turquoise a day | Score | Best possible |
| --- | --- | --- | --- | --- |
| Announce 30 at random | 0.42 | 4.31 | 0.42 | |
| Gold-only rule | 1.43 | 3.20 | 1.43 | 1.44 |
| Gold-only rule, can stop early | 1.53 | 3.44 | 1.53 | 1.59 |
| Turquoise rule | 1.16 | 1.38 | 0.81 | 0.82 |
| Turquoise rule, can stop early | 1.24 | 1.53 | 0.85 | 0.88 |

Score is gold minus a quarter of the turquoise in the turquoise rows.

An earlier run (not in these scripts) also played the gold-only rule without knowing the cycle start,
using the odds from [finding-the-cycle.md](finding-the-cycle.md) to judge the box. It scored within
noise of knowing the start exactly (1.31 against 1.33 gold on the first day), because seeing the gold
come out is itself strong evidence of where the cycle is.

## Version 2: one cooldown for every ball

**Rules:** 6 slots, each busy for the same time after any announcement; 1.5 minutes per draw;
announcing inside a 14-hour window. With equal cooldowns, points are simply balls left.

### 1 h 40 min cooldown, staying at the box

Here the time spent was the whole session, waits included.

| Strategy | Gold a day | Turquoise | Draws | Waiting |
| --- | --- | --- | --- | --- |
| Announce the last 6, never wait | 0.68 | 0.25 | 560 | 0 |
| Announce the last 30, never wait | 0.72 | 2.69 | 560 | 0 |
| Announce whenever a slot is free, wait at ≤ 24 balls | 2.21 | 6.72 | 368 | 4.6 h |

`node sim/cooldowns.js --rules=flat100`. Shorter sessions with the same rule
(`node sim/cooldowns.js windows --rules=flat100`): 8 h gave 1.29 gold a day, 9¼ h about 1.5, 10 h 1.58,
12 h 1.90.

### 1 h 40 min cooldown, waiting free

With waiting free, wait for a slot unless the box is nearly full: waiting at ≤ 64 balls gave 1.49 gold a
day for 108 draws (2.7 hours). The floor is 105 draws for 1.5 gold, since each gold needs a full cycle.

### 1 h 45 min cooldown, waiting free

Within 14 hours, 6 slots that each take 1 h 45 min to recover allow at most 48 announcements a day, fewer
than catching every gold would need (about 53), so some golds slip by.

| Strategy | Gold a day | Draws | Drawing time |
| --- | --- | --- | --- |
| Announce whenever a slot is free, wait at ≤ 58 balls | 1.49 | 120 | 3.0 h |
| Announce at ≤ 61 balls, wait at ≤ 58 | 1.51 | 123 | 3.1 h |

`node sim/cooldowns.js --rules=flat105` and `node sim/cooldowns.js search --rules=flat105`.
