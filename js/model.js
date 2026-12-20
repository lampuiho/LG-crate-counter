// A mathematical model of the announcing strategy in docs/strategy.md: what a player who draws at a
// given pace, with a given cooldown, can expect per day for a given waiting level W. It gives the same
// numbers as the simulation (sim/cooldowns.js) without random draws. docs/model.md has the equations
// this code follows. Pure functions; runs in the page and in Node.
//
//   model({ drawMinutes, cooldownHours, W })           → gold, draws, hours and more per day
//   bestW({ drawMinutes, cooldownHours }, { target })  → the W for the most gold, and the W that
//                                                        reaches `target` gold a day with fewest draws
//
// The model is a Markov chain that steps one draw time at a time through the day. Its state is
//   r  balls left in the box (1–70), before the next draw
//   g  whether the gold is still in, and if so whether the points left are at most W (the wait zone)
//   q  slots free
//   l  slots locked by a gold (cooldown 6c)
// The other K − q − l slots are busy with a blue, turquoise or purple. The box and the rule are
// modelled exactly. The one approximation is how slots come free: the model knows exactly how many
// releases are due at each step (each announcement comes free a fixed cooldown after it was made),
// but shares them out over all the busy slots rather than tying each to the state it was used in.

export const CYCLE = 70;
export const BOX = { b: 56, t: 10, p: 3, g: 1 };   // a full box
export const WEIGHT = { b: 1, t: 2, p: 3, g: 6 };   // cooldowns in units of the blue cooldown c
export const FULL_POINTS = 91;

export const DEFAULTS = {
  drawMinutes: 1.5,     // τ: minutes one draw takes
  cooldownHours: 1.6,   // c: the blue cooldown; turquoise 2c, purple 3c, gold 6c
  W: 62,                // wait for a slot only at W points left or fewer
  slots: 6,             // K
  windowHours: 14,      // T: announcing (and drawing) only inside this daily window
  days: 6,              // days to run the chain; the first `burn` are left out of the averages
  burn: 2,
  maxLocks: 3,          // gold-locked slots tracked at once (a 4th is vanishingly rare)
};

function logChoose(n, k) {
  if (k < 0 || k > n) return -Infinity;
  let s = 0;
  for (let i = 0; i < k; i++) s += Math.log(n - i) - Math.log(i + 1);
  return s;
}

function binom(n, p) {
  const out = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) out[i] = Math.exp(logChoose(n, i)) * p ** i * (1 - p) ** (n - i);
  return out;
}

// With r balls left and the gold in, the other r − 1 balls are a random handful of the 69 non-gold
// balls, so their turquoise and purple counts (t, p) are hypergeometric, and the points left are
// 6 + (r − 1) + t + 2p. For each r this returns:
//   zeta[r]   chance the points left are at most W
//   enter[r]  chance of entering the wait zone with the next draw, from outside it
//   pT[k][r], pP[k][r]  chance the next non-gold ball is turquoise / purple, outside (k = 0) or
//                       inside (k = 1) the wait zone
export function boxStats(W) {
  const zeta = new Float64Array(CYCLE + 1), enter = new Float64Array(CYCLE + 1);
  const pT = [new Float64Array(CYCLE + 1), new Float64Array(CYCLE + 1)];
  const pP = [new Float64Array(CYCLE + 1), new Float64Array(CYCLE + 1)];
  const others = BOX.b + BOX.t + BOX.p;
  for (let r = 1; r <= CYCLE; r++) {
    const n = r - 1;
    const mass = [0, 0], et = [0, 0], ep = [0, 0];
    for (let t = 0; t <= BOX.t; t++) for (let p = 0; p <= BOX.p; p++) {
      const pr = Math.exp(logChoose(BOX.t, t) + logChoose(BOX.p, p) + logChoose(BOX.b, n - t - p) - logChoose(others, n));
      if (!(pr > 0)) continue;
      const k = WEIGHT.g + n + t + 2 * p <= W + 1e-9 ? 1 : 0;
      mass[k] += pr; et[k] += pr * t; ep[k] += pr * p;
    }
    zeta[r] = mass[1] > 1 - 1e-9 ? 1 : mass[1];             // a sum of floats: snap a certain zone to exactly 1
    for (const k of [0, 1]) {
      pT[k][r] = n > 0 && mass[k] > 0 ? et[k] / mass[k] / n : 0;
      pP[k][r] = n > 0 && mass[k] > 0 ? ep[k] / mass[k] / n : 0;
    }
  }
  // Points only go down as balls come out, so once in the wait zone you stay in it until the gold
  // is out. Entering it between r and r − 1 balls left: (zeta[r − 1] − zeta[r]) / (1 − zeta[r]).
  for (let r = 2; r <= CYCLE; r++) enter[r] = zeta[r] < 1 ? Math.min(1, Math.max(0, (zeta[r - 1] - zeta[r]) / (1 - zeta[r]))) : 1;
  return { zeta, enter, pT, pP };
}

export function model(options = {}) {
  const o = { ...DEFAULTS, ...options };
  const K = o.slots, L = o.maxLocks, L1 = L + 1;
  const tau = o.drawMinutes / 60, c = o.cooldownHours;
  if (!(tau > 0) || !(c > 0)) throw new Error('drawMinutes and cooldownHours must be positive');
  if (WEIGHT.p * c >= 24 - o.windowHours) throw new Error('model assumes every non-gold cooldown ends overnight');
  const S = Math.ceil(o.windowHours / tau - 1e-9);       // draws that can start in a day's window
  const { zeta, enter, pT, pP } = boxStats(o.W);

  // State index: ((r − 1) · 3 + gw) · QL + q · L1 + l, where gw is 0 gold out, 1 gold in, 2 gold in
  // and in the wait zone. Only q + l ≤ K is used.
  const QL = (K + 1) * L1, N = CYCLE * 3 * QL;
  const QLS = [];
  for (let q = 0; q <= K; q++) for (let l = 0; l <= L && q + l <= K; l++) QLS.push(q * L1 + l);
  const row = (r, gw) => ((r - 1) * 3 + gw) * QL;

  // Cooldowns in steps: a slot used at step s can be used again from step s + d.
  const steps = (h) => Math.ceil(h / tau - 1e-9);
  const dB = steps(WEIGHT.b * c), dT = steps(WEIGHT.t * c), dP = steps(WEIGHT.p * c);
  const dG = (WEIGHT.g * c) / tau, dayLen = 24 / tau;

  let cur = new Float64Array(N), nxt = new Float64Array(N);
  // Day 0 starts at a random point in a cycle, with every slot free.
  for (let r = 1; r <= CYCLE; r++) {
    const gin = r / CYCLE;
    cur[row(r, 2) + K * L1] += (gin * zeta[r]) / CYCLE;
    cur[row(r, 1) + K * L1] += (gin * (1 - zeta[r])) / CYCLE;
    cur[row(r, 0) + K * L1] += (1 - gin) / CYCLE;
  }

  // Where a draw from row (r, gw) leads when the ball is not the gold: up to two [row, chance] pairs.
  const ROWS = CYCLE * 3;
  const toRow = new Int32Array(ROWS * 2), toPr = new Float64Array(ROWS * 2), toN = new Uint8Array(ROWS);
  for (let r = 1; r <= CYCLE; r++) for (let gw = 0; gw < 3; gw++) {
    let list;
    if (r === 1) list = [[row(CYCLE, 2), zeta[CYCLE]], [row(CYCLE, 1), 1 - zeta[CYCLE]]]; // refill
    else if (gw === 0) list = [[row(r - 1, 0), 1]];
    else if (gw === 2) list = [[row(r - 1, 2), 1]];
    else list = [[row(r - 1, 2), enter[r]], [row(r - 1, 1), 1 - enter[r]]];
    list = list.filter(([, p]) => p > 0);
    const k = (r - 1) * 3 + gw;
    toN[k] = list.length;
    list.forEach(([rw, p], i) => { toRow[k * 2 + i] = rw; toPr[k * 2 + i] = p; });
  }
  const qOf = new Int32Array(QL), lOf = new Int32Array(QL);
  for (const ql of QLS) { qOf[ql] = Math.floor(ql / L1); lOf[ql] = ql % L1; }
  const nQL = QLS.length, QLA = Int32Array.from(QLS);
  // Release kernel, rebuilt each step: for each (q, l), the [offset, chance] pairs it moves to.
  const kStart = new Int32Array(nQL + 1), kOff = new Int32Array(nQL * (K + 1) * L1), kPr = new Float64Array(nQL * (K + 1) * L1);

  const keys = ['gold', 'turquoise', 'purple', 'blue', 'announcements', 'draws', 'idle'];
  const totals = Object.fromEntries(keys.map((k) => [k, 0]));
  let counted = 0;
  let carryG = new Float64Array(S + 1);                  // gold locks from yesterday that end today
  let lockedAtDawn = 0;

  for (let day = 0; day < o.days; day++) {
    const m = Object.fromEntries(keys.map((k) => [k, 0]));
    const relN = new Float64Array(S + 1);                // non-gold slots due to come free at each step
    const relG = carryG;                                  // gold locks due to end at each step
    carryG = new Float64Array(S + 1);
    let busyN = 0, busyG = lockedAtDawn;                  // expected busy slots, kept up to date

    for (let s = 0; s < S; s++) {
      // 1. Releases: relN[s] slots are due to come free, so each busy slot does with chance
      //    relN[s] / busyN, independently; likewise for gold locks.
      if (s > 0 && (relN[s] > 0 || relG[s] > 0)) {
        const hN = busyN > 1e-12 ? Math.min(1, relN[s] / busyN) : 0;
        const hG = busyG > 1e-12 ? Math.min(1, relG[s] / busyG) : 0;
        const bn = [], bg = [];
        for (let n = 0; n <= K; n++) bn.push(binom(n, hN));
        for (let l = 0; l <= L; l++) bg.push(binom(l, hG));
        let e = 0;
        for (let x = 0; x < nQL; x++) {
          kStart[x] = e;
          const q = qOf[QLA[x]], l = lOf[QLA[x]], a = bn[K - q - l], b = bg[l];
          for (let i = 0; i < a.length; i++) for (let j = 0; j <= l; j++) {
            const pr = a[i] * b[j];
            if (pr > 0) { kOff[e] = (q + i + j) * L1 + (l - j); kPr[e] = pr; e++; }
          }
        }
        kStart[nQL] = e;
        nxt.fill(0);
        for (let base = 0; base < N; base += QL) {
          for (let x = 0; x < nQL; x++) {
            const mass = cur[base + QLA[x]];
            if (!mass) continue;
            for (let k = kStart[x], end = kStart[x + 1]; k < end; k++) nxt[base + kOff[k]] += mass * kPr[k];
          }
        }
        [cur, nxt] = [nxt, cur];
        busyN -= busyN * hN;
        busyG -= busyG * hG;
      }

      // 2. One draw time: announce if the gold is in and a slot is free; otherwise wait if in the
      //    wait zone, or draw on unannounced.
      nxt.fill(0);
      let aB = 0, aT = 0, aP = 0, aG = 0, idle = 0, draws = 0;
      for (let r = 1; r <= CYCLE; r++) for (let gw = 0; gw < 3; gw++) {
        const k0 = (r - 1) * 3 + gw, base = k0 * QL, n2 = toN[k0];
        const r0 = toRow[k0 * 2], p0 = toPr[k0 * 2], r1 = toRow[k0 * 2 + 1], p1 = toPr[k0 * 2 + 1];
        const gRow = r === 1 ? -1 : row(r - 1, 0);       // after the gold comes out (-1: it was the last ball)
        const ptk = gw > 0 ? pT[gw - 1][r] : 0, ppk = gw > 0 ? pP[gw - 1][r] : 0;
        for (let x = 0; x < nQL; x++) {
          const ql = QLA[x], mass = cur[base + ql];
          if (!mass) continue;
          if (gw > 0 && qOf[ql] >= 1) {                   // announce
            const gold = mass / r, other = mass - gold;
            draws += mass; aG += gold;
            const t = other * ptk, p = other * ppk;
            aT += t; aP += p; aB += other - t - p;
            const lockQL = ql - L1 + (lOf[ql] < L ? 1 : 0);
            if (gRow < 0) { nxt[r0 + lockQL] += gold * p0; if (n2 > 1) nxt[r1 + lockQL] += gold * p1; }
            else nxt[gRow + lockQL] += gold;
            if (other > 0) { nxt[r0 + ql - L1] += other * p0; if (n2 > 1) nxt[r1 + ql - L1] += other * p1; }
          } else if (gw === 2) {                          // wait for a slot
            idle += mass;
            nxt[base + ql] += mass;
          } else if (gw === 1) {                          // draw on without announcing
            draws += mass;
            const gold = mass / r, other = mass - gold;
            if (gRow < 0) { nxt[r0 + ql] += gold * p0; if (n2 > 1) nxt[r1 + ql] += gold * p1; }
            else nxt[gRow + ql] += gold;
            if (other > 0) { nxt[r0 + ql] += other * p0; if (n2 > 1) nxt[r1 + ql] += other * p1; }
          } else {                                         // gold out: just draw
            draws += mass;
            nxt[r0 + ql] += mass * p0;
            if (n2 > 1) nxt[r1 + ql] += mass * p1;
          }
        }
      }
      [cur, nxt] = [nxt, cur];
      m.gold += aG; m.turquoise += aT; m.purple += aP; m.blue += aB;
      m.announcements += aG + aT + aP + aB; m.draws += draws; m.idle += idle;
      busyN += aB + aT + aP; busyG += aG;

      // Schedule when the slots just used come free: today, overnight, or (a late gold) tomorrow.
      if (s + dB < S) relN[s + dB] += aB;
      if (s + dT < S) relN[s + dT] += aT;
      if (s + dP < S) relN[s + dP] += aP;
      const due = s + dG, at = Math.ceil(due - 1e-9);
      if (at < S) relG[at] += aG;
      else if (due > dayLen) carryG[Math.min(S, Math.ceil(due - dayLen - 1e-9))] += aG;
    }

    // Night: every blue, turquoise and purple cooldown ends before morning; a gold lock lasts into
    // tomorrow only if it was announced less than 6c before the next window opens.
    let carried = 0;
    for (const x of carryG) carried += x;
    const keep = busyG > 1e-12 ? Math.min(1, carried / busyG) : 0;
    nxt.fill(0);
    const bk = [];
    for (let l = 0; l <= L; l++) bk.push(binom(l, keep));
    lockedAtDawn = 0;
    for (const ql of QLS) {
      const l = ql % L1;
      for (let base = 0; base < N; base += QL) {
        const mass = cur[base + ql];
        if (!mass) continue;
        for (let j = 0; j <= l; j++) if (bk[l][j]) { nxt[base + (K - j) * L1 + j] += mass * bk[l][j]; lockedAtDawn += mass * bk[l][j] * j; }
      }
    }
    [cur, nxt] = [nxt, cur];
    if (day >= o.burn) { for (const k of keys) totals[k] += m[k]; counted++; }
  }

  for (const k of keys) totals[k] /= counted;
  return {
    ...totals,
    cycles: totals.draws / CYCLE,
    drawingHours: totals.draws * tau,
    waitingHours: totals.idle * tau,
    drawsPerGold: totals.draws / totals.gold,
  };
}

// The W that gives the most gold a day, and the W that reaches `target` gold a day with the fewest
// draws (null if none does). Gold rises with W and then falls, while draws only fall, so both are
// found by narrowing W down in whole points rather than trying every value.
export function bestW(options = {}, { target = 1.5, lo = 8, hi = FULL_POINTS } = {}) {
  const cache = new Map();
  const run = (W) => {
    if (!cache.has(W)) cache.set(W, model({ ...options, W }));
    return cache.get(W);
  };
  let a = lo, b = hi;
  while (b - a > 3) {
    const m1 = Math.floor(a + (b - a) / 3), m2 = Math.ceil(b - (b - a) / 3);
    if (run(m1).gold < run(m2).gold) a = m1; else b = m2;
  }
  let most = a;
  for (let W = a; W <= b; W++) if (run(W).gold > run(most).gold) most = W;
  let cheapest = null;
  if (run(most).gold >= target) {
    if (run(hi).gold >= target) cheapest = hi;
    else {
      let good = most, bad = hi;
      while (bad - good > 1) {
        const mid = Math.floor((good + bad) / 2);
        if (run(mid).gold >= target) good = mid; else bad = mid;
      }
      cheapest = good;
    }
  }
  return {
    most: { W: most, ...run(most) },
    target: cheapest === null ? null : { W: cheapest, ...run(cheapest) },
    evaluations: cache.size,
  };
}
