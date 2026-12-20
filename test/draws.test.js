import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { analyze, numbering, clean, format, lettersBefore, caretFor, mod, lastCyclesStart } from '../js/draws.js';
import { FULL_CYCLE } from './helpers.js';

const cycleAt = (a, cs) => a.cycles.get(cs);

describe('text helpers', () => {
  test('clean keeps only draw letters, lower-cased', () => {
    assert.equal(clean('B t\nx*W 9p g'), 'bt*wpg');
    assert.equal(clean(''), '');
  });

  test('format breaks the log into lines of 10', () => {
    assert.equal(format('b'.repeat(25)), 'bbbbbbbbbb\nbbbbbbbbbb\nbbbbb');
    assert.equal(format('b'.repeat(10)), 'bbbbbbbbbb');
    assert.equal(format(''), '');
  });

  test('lettersBefore counts draw letters before the caret, skipping line breaks', () => {
    assert.equal(lettersBefore('bbbbbbbbbb\nbt', 13), 12);
    assert.equal(lettersBefore('bbbbbbbbbb\nbt', 11), 10);
    assert.equal(lettersBefore('bt', 0), 0);
  });

  test('caretFor is the inverse of lettersBefore on formatted text', () => {
    const text = format('b'.repeat(35));
    for (let n = 0; n <= 35; n++) assert.equal(lettersBefore(text, caretFor(n)), n);
    assert.equal(caretFor(10), 10);
    assert.equal(caretFor(11), 12);
  });

  test('mod is never negative', () => {
    assert.equal(mod(-1, 70), 69);
    assert.equal(mod(140, 70), 0);
  });
});

describe('analyze', () => {
  test('a full cycle adds up and the next one starts fresh', () => {
    const a = analyze(FULL_CYCLE, 1, 0);
    const c = cycleAt(a, 1);
    assert.equal(c.complete, true);
    assert.deepEqual(c.errors, []);
    const cur = a.current;
    assert.equal(cur.cs, 71);
    assert.equal(cur.ce, 140);
    assert.equal(cur.left, 70);
    assert.deepEqual([cur.g, cur.p, cur.t, cur.b], [[1, 1], [3, 3], [10, 10], [56, 56]]);
    assert.deepEqual(cur.points, [56 + 2 * 10 + 3 * 3 + 6, 56 + 2 * 10 + 3 * 3 + 6]);
    assert.equal(cur.goldState, 'in');
  });

  test('cycles follow the start, whatever cycle it names', () => {
    for (const S of [5, 75, 145]) {
      const a = analyze('b'.repeat(10), S, 0);
      assert.deepEqual([...a.cycles.keys()].sort((x, y) => x - y), [-65, 5]);
    }
  });

  test('too many of a colour is an error on that colour', () => {
    const c = cycleAt(analyze('gg', 1, 0), 1);
    assert.deepEqual(c.errors, [{ kinds: 'g', text: '2 gold, but a cycle has only 1', tb: false }]);
    assert.equal(cycleAt(analyze('pppp', 1, 0), 1).errors[0].kinds, 'p');
    assert.equal(cycleAt(analyze('t'.repeat(11), 1, 0), 1).errors[0].kinds, 't');
    assert.equal(cycleAt(analyze('b'.repeat(57), 1, 0), 1).errors[0].kinds, 'b');
  });

  test('a finished cycle missing a colour is an error', () => {
    // 3 purple, 10 turquoise, 55 blue and 2 w: no room for the gold.
    const seq = 'ppp' + 't'.repeat(10) + 'b'.repeat(55) + 'ww';
    const c = cycleAt(analyze(seq, 1, 0), 1);
    assert.deepEqual(c.errors, [{ kinds: '', text: 'missing 1 gold', tb: false }]);
  });

  test('marks the errors only about the turquoise and blue counts', () => {
    const tb = (seq) => cycleAt(analyze(seq, 1, 0), 1).errors.map((e) => [e.kinds, e.tb]);
    assert.deepEqual(tb('t'.repeat(11)), [['t', true]]);
    assert.deepEqual(tb('b'.repeat(57)), [['b', true]]);
    assert.deepEqual(tb('pppp'), [['p', false]]);
    assert.deepEqual(tb('gg' + 't'.repeat(11)), [['g', false], ['t', true]]);
    // 67 turquoise, blue or w with 3 draws left can't leave room for the gold and purples.
    assert.deepEqual(tb('b'.repeat(56) + 't'.repeat(10) + 'w'), [['', true]]);
  });

  test('a w is settled when the counts leave one colour', () => {
    const asT = cycleAt(analyze('g' + 'ppp' + 't'.repeat(9) + 'w' + 'b'.repeat(56), 1, 0), 1);
    assert.equal(asT.res, 't');
    const asB = cycleAt(analyze('g' + 'ppp' + 't'.repeat(10) + 'w' + 'b'.repeat(55), 1, 0), 1);
    assert.equal(asB.res, 'b');
  });

  test('two w’s that must be one of each stay unsettled', () => {
    const c = cycleAt(analyze('g' + 'ppp' + 't'.repeat(9) + 'b'.repeat(55) + 'ww', 1, 0), 1);
    assert.deepEqual(c.errors, []);
    assert.equal(c.res, null);
    assert.equal(c.lo, 1);
    assert.equal(c.hi, 1);
  });

  test('draws before the text box count as unseen', () => {
    // The log starts at draw 11, so draws 1–10 of the first cycle weren't seen.
    const a = analyze(FULL_CYCLE.slice(10), 1, 10);
    const c = cycleAt(a, 1);
    assert.equal(c.s, 10);
    assert.deepEqual(c.errors, []);
  });

  test('an unseen draw leaves the gold maybe still in', () => {
    const cur = analyze('*', 1, 0).current;
    assert.equal(cur.left, 69);
    assert.equal(cur.goldState, 'maybe');
    assert.equal(cur.goldOdds, 70);
    assert.equal(cur.goldChance, 69 / 70);
    assert.deepEqual(cur.g, [0, 1]);
  });

  test('once the gold is drawn it is out', () => {
    const cur = analyze('bg', 1, 0).current;
    assert.equal(cur.goldState, 'out');
    assert.deepEqual(cur.g, [0, 0]);
    assert.equal(cur.left, 68);
  });

  test('without e’s a cycle’s draw numbers are its pool numbers', () => {
    const a = analyze(FULL_CYCLE, 1, 0);
    assert.deepEqual([a.current.from, a.current.to], [71, 140]);
    assert.deepEqual([cycleAt(a, 1).from, cycleAt(a, 1).to], [1, 70]);
  });
});

describe('e draws', () => {
  test('clean keeps e', () => {
    assert.equal(clean('bEt'), 'bet');
  });

  test('take a draw number but no ball, so the cycle runs a draw longer', () => {
    // An e among the first cycle's draws: 71 draws, 70 of them from the pool.
    const seq = FULL_CYCLE.slice(0, 10) + 'e' + FULL_CYCLE.slice(10);
    const a = analyze(seq, 1, 0);
    const c = cycleAt(a, 1);
    assert.deepEqual(c.errors, []);
    assert.equal(c.complete, true);
    assert.deepEqual([c.from, c.to], [1, 71]);
    const cur = a.current;
    assert.equal(cur.left, 70);
    assert.deepEqual([cur.from, cur.to], [72, 141]);
    assert.deepEqual(cur.points, [56 + 2 * 10 + 3 * 3 + 6, 56 + 2 * 10 + 3 * 3 + 6]);
  });

  test('leave what is left in the box alone', () => {
    const cur = analyze('bebe', 1, 0).current;
    assert.equal(cur.left, 68);
    assert.deepEqual(cur.b, [54, 54]);
    assert.deepEqual([cur.from, cur.to], [1, 72]);
  });

  test('the start is a pool number, shown by its draw number', () => {
    // b e b g: pool draw 2 is the b at draw 3.
    const a = analyze('bebg', 2, 0);
    assert.equal(a.drawOf(a.S), 3);
    assert.deepEqual([a.current.from, a.current.to], [3, 72]);
    // A draw number typed onto the e means the pool draw after it.
    assert.equal(a.poolOf(2), 2);
  });

  test('a start ahead of the log stays on the same ball when e’s are logged', () => {
    // 135 draws, and the next cycle starts at pool draw 141: 5 balls left either way.
    const seq = FULL_CYCLE + FULL_CYCLE.slice(0, 65);
    const before = analyze(seq, 141, 0).current, after = analyze(seq + 'e', 141, 0).current;
    assert.equal(before.left, 5);
    assert.equal(after.left, 5);
    assert.deepEqual([before.cs, before.to], [71, 140]);
    assert.deepEqual([after.cs, after.to], [71, 141]);
    assert.equal(analyze(seq + 'e', 141, 0).drawOf(141), 142);
  });

  test('cycles are 70 pool draws, however many e’s are among them', () => {
    // 2 golds 70 pool draws apart, with an e before each draw between them: draws 1 and 140.
    const seq = 'g' + 'e*'.repeat(69) + 'g';
    const a = analyze(seq, 1, 0);
    const c1 = cycleAt(a, 1), c2 = cycleAt(a, 71);
    assert.deepEqual(c1.errors, []);
    assert.deepEqual([c1.g, c1.s, c1.from, c1.to], [1, 69, 1, 139]);
    assert.deepEqual([c2.g, c2.from, c2.to], [1, 140, 209]);
  });
});

describe('numbering', () => {
  test('converts between draw numbers and pool numbers, which skip the e’s', () => {
    // Draws 21–25 are b e e t e: pool draws 21 and 22, then more after the log.
    const n = numbering('beete', 20);
    assert.equal(n.pool, 'bt');
    assert.deepEqual([n.lastDraw, n.lastPool], [25, 22]);
    assert.deepEqual([20, 21, 22, 23, 24, 25, 26, 30].map(n.poolOf), [20, 21, 22, 22, 22, 23, 23, 27]);
    assert.deepEqual([20, 21, 22, 23, 27].map(n.drawOf), [20, 21, 24, 26, 30]);
  });

  test('is the same number without e’s', () => {
    const n = numbering('bt*', 10);
    for (const k of [5, 11, 13, 20]) {
      assert.equal(n.poolOf(k), k);
      assert.equal(n.drawOf(k), k);
    }
  });
});

describe('lastCyclesStart', () => {
  test('is the first draw of the cycle before the one the last draw is in', () => {
    // Three full cycles and 5 draws: the last draw is in 211–280, so the last 2 start at 141.
    assert.equal(lastCyclesStart(FULL_CYCLE.repeat(3) + 'bbbbb', 1, 0, 2), 141);
    assert.equal(lastCyclesStart(FULL_CYCLE.repeat(3) + 'bbbbb', 1, 0, 1), 211);
  });

  test('counts the cycles with draws in, so a cycle just finished is the last one', () => {
    assert.equal(lastCyclesStart(FULL_CYCLE.repeat(3), 1, 0, 2), 71);
  });

  test('follows the start, whatever cycle it names', () => {
    // Cycles at 6, 76, 146: draw 150 is in the one from 146.
    const seq = '*'.repeat(150);
    for (const S of [6, 76, 146, 286]) assert.equal(lastCyclesStart(seq, S, 0, 2), 76, String(S));
  });

  test('is at or before the log’s start when the log is shorter', () => {
    assert.ok(lastCyclesStart(FULL_CYCLE + 'b', 1, 0, 2) <= 1);
    assert.ok(lastCyclesStart('bb', 1, 0, 2) <= 1);
    assert.ok(lastCyclesStart('', 1, 40, 2) <= 41);
  });

  test('skips the e’s, which belong to no cycle', () => {
    // An e after each of the first two cycles: pool draw 71 is draw 72.
    assert.equal(lastCyclesStart(FULL_CYCLE + 'e' + FULL_CYCLE + 'ebb', 1, 0, 2), 72);
    // A start set as pool draw 71 is the same ball.
    assert.equal(lastCyclesStart(FULL_CYCLE + 'e' + FULL_CYCLE + 'ebb', 71, 0, 2), 72);
  });
});
