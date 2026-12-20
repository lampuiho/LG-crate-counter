import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { CYCLE, mod } from '../js/draws.js';
import { track } from '../js/tracker.js';
import { startOdds, nextDrawOdds, ballsLeft, refillWithin } from '../sim/start-odds.js';
import { rng, realLog } from './helpers.js';

const FULL = { g: 1, p: 3, t: 10, b: 56 };

// n × (n−1) × … (a terms), as a log; -Infinity when a > n.
const logFalling = (n, a) => {
  if (a > n) return -Infinity;
  let s = 0;
  for (let i = 0; i < a; i++) s += Math.log(n - i);
  return s;
};

// The chance of a fully known log (no w) under cycles starting at seq[o], straight from the
// formula: per cycle, (ways to pick the colours seen) / (ways to pick that many balls).
function directLogL(seq, o) {
  const chunks = new Map();
  for (let i = 0; i < seq.length; i++) {
    const id = Math.floor((i - o) / CYCLE);
    if (!chunks.has(id)) chunks.set(id, '');
    chunks.set(id, chunks.get(id) + seq[i]);
  }
  let L = 0;
  for (const chunk of chunks.values()) {
    const seen = chunk.replaceAll('*', '');
    for (const c of 'gptb') L += logFalling(FULL[c], [...seen].filter((x) => x === c).length);
    L -= logFalling(CYCLE, seen.length);
  }
  return L;
}

// Brute force over every way the w's could have gone.
function bruteOdds(seq, first) {
  const ws = [...seq].flatMap((ch, i) => (ch === 'w' ? [i] : []));
  const like = new Array(CYCLE).fill(0);
  for (let mask = 0; mask < 1 << ws.length; mask++) {
    const a = [...seq];
    ws.forEach((i, k) => { a[i] = mask & (1 << k) ? 't' : 'b'; });
    const s = a.join('');
    for (let o = 0; o < CYCLE; o++) like[mod(first + o, CYCLE)] += Math.exp(directLogL(s, o));
  }
  const total = like.reduce((x, y) => x + y, 0);
  return like.map((x) => x / total);
}

describe('startOdds', () => {
  test('matches the brute-force answer, with w and * in the log', () => {
    const rand = rng(41);
    for (let n = 0; n < 60; n++) {
      const len = 10 + rand.int(150);
      let seq = realLog(rand, len, rand.int(CYCLE), 0, 0.08);
      // A few w's, few enough to enumerate.
      const a = [...seq];
      for (let k = 0; k < 5; k++) {
        const i = rand.int(a.length);
        if (a[i] === 't' || a[i] === 'b') a[i] = 'w';
      }
      seq = a.join('');
      const first = 10 * rand.int(50);
      const got = startOdds(seq, first), want = bruteOdds(seq, first);
      for (let i = 0; i < CYCLE; i++) assert.ok(Math.abs(got[i] - want[i]) < 1e-9, `start ${i + 1}: ${got[i]} vs ${want[i]}`);
    }
  });

  test('a start has a chance exactly when js/tracker.js says it fits', () => {
    const rand = rng(42);
    for (let n = 0; n < 200; n++) {
      const seq = realLog(rand, 1 + rand.int(400), rand.int(CYCLE), 0.1, 0.05);
      const first = 10 * rand.int(100);
      const odds = startOdds(seq, first), fit = track(seq, first).possible;
      for (let i = 0; i < CYCLE; i++) assert.equal(odds[i] > 0, fit[i], `start ${i + 1}`);
      assert.ok(Math.abs(odds.reduce((x, y) => x + y, 0) - 1) < 1e-9);
    }
  });

  test('e draws are left out, as in js/tracker.js', () => {
    const rand = rng(45);
    for (let n = 0; n < 100; n++) {
      const a = [...realLog(rand, 1 + rand.int(300), rand.int(CYCLE), 0.1, 0.05)];
      for (let k = rand.int(6); k > 0; k--) a.splice(rand.int(a.length + 1), 0, 'e');
      const seq = a.join(''), first = 10 * rand.int(100);
      const odds = startOdds(seq, first), fit = track(seq, first).possible;
      for (let i = 0; i < CYCLE; i++) assert.equal(odds[i] > 0, fit[i], `start ${i + 1}`);
      const plain = startOdds(seq.replaceAll('e', ''), first);
      for (let i = 0; i < CYCLE; i++) assert.ok(Math.abs(odds[i] - plain[i]) < 1e-12);
    }
  });

  test('the true start keeps a chance, and long logs make it the favourite', () => {
    const rand = rng(43);
    let top = 0;
    for (let n = 0; n < 40; n++) {
      const into = rand.int(CYCLE);
      const seq = realLog(rand, 1400, into);
      // The log's first draw is `into` draws into a cycle, so a cycle starts at draw 71 - into.
      const truth = mod(CYCLE - into, CYCLE);
      const odds = startOdds(seq, 0);
      assert.ok(odds[truth] > 0, `run ${n}`);
      if (odds[truth] === Math.max(...odds)) top++;
    }
    // 20 cycles usually settle it; a neighbouring start can still tie now and then.
    assert.ok(top >= 36, `favourite in ${top} of 40 runs`);
  });
});

describe('nextDrawOdds and refills', () => {
  test('colour chances add up to 1 and match a fresh box with no log', () => {
    const o = nextDrawOdds('', 0);
    assert.ok(Math.abs(o.b - 56 / 70) < 1e-12 && Math.abs(o.g - 1 / 70) < 1e-12);
    const rand = rng(44);
    for (let n = 0; n < 50; n++) {
      const x = nextDrawOdds(realLog(rand, 1 + rand.int(300), rand.int(CYCLE), 0.1, 0.05), 0);
      assert.ok(Math.abs(x.b + x.t + x.p + x.g - 1) < 1e-9);
    }
  });

  test('balls left counts down to the refill', () => {
    assert.equal(ballsLeft(0, 0, 0), 70); // cycle starts at draw 1, nothing drawn yet
    assert.equal(ballsLeft(0, 1, 0), 69);
    assert.equal(ballsLeft(0, 70, 0), 70); // refilled
    assert.equal(ballsLeft(9, 0, 0), 9);   // cycle starts at draw 10: 9 draws before it
    assert.ok(Math.abs(refillWithin(70, 'bbb', 0) - 1) < 1e-12);
  });
});
