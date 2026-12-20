import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { analyze, numbering, CYCLE, mod } from '../js/draws.js';
import { track, startFits, cycleFits, SHOW_BELOW } from '../js/tracker.js';
import { rng, realLog, noiseLog, withExtras } from './helpers.js';

// Draw numbers 1–70 that still fit.
const fitting = (tr) => tr.possible.flatMap((ok, i) => (ok ? [i + 1] : []));

// A log of `len` unseen draws with the given letters at the given draw numbers (first = 0).
function logWith(len, marks) {
  const a = Array(len).fill('*');
  for (const [draw, ch] of Object.entries(marks)) a[draw - 1] = ch;
  return a.join('');
}

describe('cycleFits', () => {
  test('fits while every colour is within its count', () => {
    assert.equal(cycleFits(0, 0, 0, 0, 0), true);
    assert.equal(cycleFits(1, 3, 10, 56, 0), true);
  });

  test('any colour over its count rules the cycle out', () => {
    assert.equal(cycleFits(2, 0, 0, 0, 0), false);
    assert.equal(cycleFits(0, 4, 0, 0, 0), false);
    assert.equal(cycleFits(0, 0, 11, 0, 0), false);
    assert.equal(cycleFits(0, 0, 0, 57, 0), false);
  });

  test('w can be turquoise or blue, whichever the counts allow', () => {
    assert.equal(cycleFits(1, 3, 9, 56, 1), true); //  the w is turquoise
    assert.equal(cycleFits(1, 3, 10, 55, 1), true); // the w is blue
    assert.equal(cycleFits(1, 3, 5, 51, 10), true); // 5 of the w's each way
    assert.equal(cycleFits(0, 0, 0, 56, 10), true); // all 10 w's turquoise
    // With 10 turquoise and 56 blue already, a w can be neither.
    assert.equal(cycleFits(0, 0, 10, 56, 1), false);
    // 11 w's next to 56 blue: 10 can be turquoise, but the 11th would be a 57th blue.
    assert.equal(cycleFits(0, 0, 0, 56, 11), false);
  });
});

describe('track', () => {
  test('an empty log fits every start and offers none', () => {
    const tr = track('', 0);
    assert.equal(tr.count, CYCLE);
    assert.equal(tr.possible.length, CYCLE);
    assert.equal(tr.picks, null);
  });

  test('two golds in a row put a cycle start between them', () => {
    const tr = track('gg', 0);
    assert.deepEqual(fitting(tr), [2]);
    assert.deepEqual(tr.picks, [2]);
  });

  test('three golds within three draws fit nowhere', () => {
    const tr = track('ggg', 0);
    assert.equal(tr.count, 0);
    assert.equal(tr.picks, null);
  });

  test('11 turquoise in a row leave 10 starts, too many to offer', () => {
    const tr = track('t'.repeat(11), 0);
    assert.deepEqual(fitting(tr), [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    assert.equal(tr.picks, null);
  });

  test('w counts as either colour, so 10 turquoise and a w rule nothing out', () => {
    assert.equal(track('t'.repeat(10) + 'w', 0).count, CYCLE);
    // A turquoise after the w makes 11 turquoise or w: still fine with the w as blue,
    // but 12 turquoise in a row need a start between them.
    assert.equal(track('t'.repeat(10) + 'wt', 0).count, 11);
  });

  test('* draws rule nothing out on their own', () => {
    assert.equal(track('*'.repeat(500), 0).count, CYCLE);
    assert.equal(track('*'.repeat(500), 120).count, CYCLE);
  });

  test('starts side by side across draw 70 and 71 are offered as one run', () => {
    // Golds at 69 and 72: the start is 70, 71 or 72, which is 70, 1 or 2 within a cycle.
    const tr = track(logWith(72, { 69: 'g', 72: 'g' }), 0);
    assert.deepEqual(fitting(tr), [1, 2, 70]);
    assert.deepEqual(tr.picks, [70, 71, 72]);
  });

  test('picks follow the text box start', () => {
    const seq = logWith(72, { 69: 'g', 72: 'g' });
    assert.deepEqual(track(seq, 100).picks, [170, 171, 172]);
    assert.deepEqual(fitting(track(seq, 100)), [30, 31, 32]);
  });

  test('picks are the latest run that begins by the last draw', () => {
    // Golds at 2 and 3, then 200 unseen draws: the start is draw 3, 73, 143 or 213 (last draw 203).
    const tr = track('*gg' + '*'.repeat(200), 0);
    assert.deepEqual(tr.picks, [143]);
  });

  test('a few starts that are not side by side are not offered', () => {
    // Golds at 60 and 76 allow 61–70 and 1–6; golds at 212 and 271 allow 3–61. Together: 61 and 3–6.
    const tr = track(logWith(271, { 60: 'g', 76: 'g', 212: 'g', 271: 'g' }), 0);
    assert.deepEqual(fitting(tr), [3, 4, 5, 6, 61]);
    assert.ok(tr.count < SHOW_BELOW);
    assert.equal(tr.picks, null);
  });

  test('offers starts only once fewer than 6 are left', () => {
    assert.equal(SHOW_BELOW, 6);
    // Golds at 1 and n + 1 leave n starts (2 to n + 1).
    for (let n = 1; n <= 8; n++) {
      const tr = track(logWith(n + 1, { 1: 'g', [n + 1]: 'g' }), 0);
      assert.equal(tr.count, n);
      assert.equal(tr.picks !== null, n < 6, `n = ${n}`);
    }
  });

  test('57 blue in a row need a start between them', () => {
    assert.equal(track('b'.repeat(56), 0).count, CYCLE);
    assert.equal(track('b'.repeat(57), 0).count, 56);
  });

  test('the text box start only shifts which draws the starts are', () => {
    const rand = rng(5);
    for (let trial = 0; trial < 30; trial++) {
      const seq = realLog(rand, 50 + rand.int(250), rand.int(CYCLE), 0.1, 0.05);
      const base = track(seq, 0);
      const first = 10 * (1 + rand.int(30));
      const moved = track(seq, first);
      assert.equal(moved.count, base.count);
      for (let i = 0; i < CYCLE; i++) assert.equal(moved.possible[mod(i + first, CYCLE)], base.possible[i]);
      if (base.picks) assert.deepEqual(moved.picks, base.picks.map((d) => d + first));
    }
  });
});

describe('startFits', () => {
  test('checks one start, and every 70 draws on from it', () => {
    assert.equal(startFits('gg', 1, 0), false);
    assert.equal(startFits('gg', 2, 0), true);
    assert.equal(startFits('gg', 72, 0), true);
    assert.equal(startFits('gg', 142, 0), true);
  });

  test('counts draws from the text box start', () => {
    // With the log starting at draw 31, the golds are draws 31 and 32.
    assert.equal(startFits('gg', 32, 30), true);
    assert.equal(startFits('gg', 2, 30), false);
  });
});

describe('agrees with the cycle checks in draws.js', () => {
  const noErrors = (seq, S, first) => [...analyze(seq, S, first).cycles.values()].every((c) => !c.errors.length);

  test('on random logs, for every start', () => {
    const rand = rng(1);
    for (let trial = 0; trial < 150; trial++) {
      const first = 10 * rand.int(20);
      const seq = trial % 2
        ? withExtras(rand, realLog(rand, rand.int(400), rand.int(CYCLE), rand() * 0.3, rand() * 0.1), trial % 3 ? 0.05 : 0)
        : noiseLog(rand, rand.int(300));
      const tr = track(seq, first);
      const { drawOf } = numbering(seq, first);
      // Each of the 70 starts, named by its first draw (pool draw q).
      for (let q = 1; q <= CYCLE; q++) {
        const S = drawOf(q);
        const want = noErrors(seq, S, first);
        const where = `trial ${trial}, start ${S}, first ${first}, ${seq.length} draws`;
        assert.equal(startFits(seq, S, first), want, where);
        assert.equal(tr.possible[q - 1], want, where);
      }
    }
  });
});

describe('e draws', () => {
  test('come from outside the pool, so they never rule a start out', () => {
    assert.equal(track('e'.repeat(200), 0).count, CYCLE);
    // 56 blue with e's among them are still only 56 blue.
    assert.equal(track('eb'.repeat(56) + 'e', 0).count, CYCLE);
  });

  test('take a draw number, so picks after them move on by one each', () => {
    // Golds at pool draws 1 and 2 put the start at the second; an e between them makes that draw 3.
    assert.deepEqual(track('gg', 0).picks, [2]);
    assert.deepEqual(track('geg', 0).picks, [3]);
    assert.deepEqual(track('eegg', 0).picks, [4]);
  });

  test('an e can’t start a cycle: a start typed on one means the pool draw after it', () => {
    assert.equal(startFits('geg', 2, 0), true); // the e at draw 2, so the gold at draw 3
    assert.equal(startFits('geg', 3, 0), true);
    assert.equal(startFits('geg', 1, 0), false);
  });

  test('leave which pool draws fit as they were', () => {
    const rand = rng(6);
    for (let trial = 0; trial < 60; trial++) {
      const first = 10 * rand.int(10);
      const seq = realLog(rand, 50 + rand.int(300), rand.int(CYCLE), 0.1, 0.05);
      const withE = withExtras(rand, seq, 0.08);
      const base = track(seq, first), tr = track(withE, first);
      const where = `trial ${trial}`;
      assert.equal(tr.count, base.count, where);
      assert.deepEqual(tr.possible, base.possible, where);
      const { drawOf } = numbering(withE, first);
      assert.deepEqual(tr.picks, base.picks && base.picks.map(drawOf), where);
    }
  });
});

describe('on real draws', () => {
  // A cycle starts at log index mod(-into, 70), which is draw first + 1 + that.
  const trueStart = (first, into) => mod(first + mod(-into, CYCLE), CYCLE) + 1;

  test('never rules out the real start, even with w and * in the log', () => {
    const rand = rng(2);
    for (let trial = 0; trial < 120; trial++) {
      const first = 10 * rand.int(10), into = rand.int(CYCLE);
      const seq = realLog(rand, 500, into, trial % 2 ? 0.15 : 0, trial % 3 ? 0.03 : 0);
      const S = trueStart(first, into);
      for (let n = 0; n <= seq.length; n += 25) {
        assert.ok(track(seq.slice(0, n), first).possible[S - 1], `trial ${trial}, ${n} draws`);
      }
    }
  });

  test('picks are consecutive, all fit, and the first is in the log', () => {
    const rand = rng(3);
    let offered = 0;
    for (let trial = 0; trial < 120; trial++) {
      const first = 10 * rand.int(10);
      const seq = realLog(rand, 400, rand.int(CYCLE), 0.05);
      for (let n = 50; n <= seq.length; n += 10) {
        const tr = track(seq.slice(0, n), first);
        if (!tr.picks) continue;
        offered++;
        assert.equal(tr.picks.length, tr.count);
        tr.picks.forEach((d, k) => {
          assert.ok(tr.possible[mod(d - 1, CYCLE)], `pick ${d} fits`);
          if (k) assert.equal(d, tr.picks[k - 1] + 1);
        });
        assert.ok(tr.picks[0] <= first + n, 'first pick is a draw already logged');
        assert.ok(tr.picks[0] > first + n - CYCLE, 'and the latest such draw');
      }
    }
    assert.ok(offered > 0, 'some logs got far enough to offer starts');
  });

  test('narrows to the real start given enough clean draws', () => {
    const rand = rng(4);
    // 3000 draws is about 43 cycles, enough that every start but the real one is ruled out.
    for (let trial = 0; trial < 10; trial++) {
      const into = rand.int(CYCLE);
      const tr = track(realLog(rand, 3000, into), 0);
      assert.deepEqual(fitting(tr), [trueStart(0, into)]);
    }
  });
});
