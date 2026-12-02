import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { analyze, clean, format, lettersBefore, caretFor, mod } from '../js/draws.js';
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
    assert.deepEqual(c.errors, [{ kinds: 'g', text: '2 gold, but a cycle has only 1' }]);
    assert.equal(cycleAt(analyze('pppp', 1, 0), 1).errors[0].kinds, 'p');
    assert.equal(cycleAt(analyze('t'.repeat(11), 1, 0), 1).errors[0].kinds, 't');
    assert.equal(cycleAt(analyze('b'.repeat(57), 1, 0), 1).errors[0].kinds, 'b');
  });

  test('a finished cycle missing a colour is an error', () => {
    // 3 purple, 10 turquoise, 55 blue and 2 w: no room for the gold.
    const seq = 'ppp' + 't'.repeat(10) + 'b'.repeat(55) + 'ww';
    const c = cycleAt(analyze(seq, 1, 0), 1);
    assert.deepEqual(c.errors, [{ kinds: '', text: 'missing 1 gold' }]);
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
});
