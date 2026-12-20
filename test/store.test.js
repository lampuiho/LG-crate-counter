import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { sanitize, pickLog, sameLog, loadLog, saveLog, startTracking, trackedFrom, keepFrom, loadPrefs, savePrefs, loadGuide, saveGuide } from '../js/store.js';
import { analyze, lastCyclesStart } from '../js/draws.js';
import { FULL_CYCLE, rng, realLog, withExtras } from './helpers.js';

describe('sanitize', () => {
  test('an empty or broken log starts with the cycle start unknown', () => {
    const empty = { seq: '', start: null, first: 0, from: 1, updatedAt: 0 };
    assert.deepEqual(sanitize({}), empty);
    assert.deepEqual(sanitize(null), empty);
    assert.deepEqual(sanitize('nonsense'), empty);
  });

  test('keeps a cycle start of 1 or more, as a whole number', () => {
    assert.equal(sanitize({ start: 12 }).start, 12);
    assert.equal(sanitize({ start: '12' }).start, 12);
    assert.equal(sanitize({ start: 5.7 }).start, 5);
  });

  test('anything else means the start is unknown', () => {
    for (const start of [0, -4, null, undefined, 'abc', NaN]) assert.equal(sanitize({ start }).start, null, String(start));
  });

  test('the text box start must be a multiple of 10', () => {
    assert.equal(sanitize({ first: 20 }).first, 20);
    assert.equal(sanitize({ first: 15 }).first, 0);
    assert.equal(sanitize({ first: -10 }).first, 0);
  });

  test('cleans the draws', () => {
    assert.equal(sanitize({ seq: 'B x T*' }).seq, 'bt*');
  });

  test('tracking starts on the text box’s first line, after its * filling', () => {
    assert.equal(sanitize({ seq: '******b', first: 40, from: 47 }).from, 47);
    assert.equal(sanitize({ seq: '*'.repeat(9), first: 40, from: 50 }).from, 50);
    // Filling that has gone moves it back.
    assert.equal(sanitize({ seq: '**b', first: 40, from: 47 }).from, 43);
    // Anything else starts at the text box.
    for (const from of [40, 51, 45.5, 'abc', undefined]) assert.equal(sanitize({ first: 40, from }).from, 41, String(from));
  });

  test('a log without a tracking start counts the *’s it starts with as filling', () => {
    // Saved before tracking starts were set, with the filling typed by hand, or by an older page.
    assert.equal(sanitize({ seq: '*btb', first: 10 }).from, 12);
    assert.equal(sanitize({ seq: '*'.repeat(12) + 'b', first: 10 }).from, 20); // the first line only
    assert.equal(sanitize({ seq: 'b*', first: 10 }).from, 11);
  });
});

describe('trackedFrom', () => {
  test('keeps a tracking start while its filling is there', () => {
    assert.equal(trackedFrom('****bt', 10, 15), 15);
    assert.equal(trackedFrom('*****bt', 10, 15), 15); // a logged * after the filling
  });

  test('moves it back as the filling is undone or deleted', () => {
    assert.equal(trackedFrom('***', 10, 15), 14);
    assert.equal(trackedFrom('', 10, 15), 11);
    assert.equal(trackedFrom('b', 10, 15), 11);
  });

  test('never moves it on: a * logged after the filling went is a draw', () => {
    assert.equal(trackedFrom('*b', 10, 11), 11);
  });
});

describe('startTracking', () => {
  const log = (seq, first, from) => ({ seq, first, from, start: null, updatedAt: 0 });

  test('starting at 11 means 10 draws before the text box, which starts empty', () => {
    assert.deepEqual(startTracking(log('', 0, 1), 11), { seq: '', first: 10, from: 11 });
  });

  test('starting at 12 puts one * in front for draw 11', () => {
    assert.deepEqual(startTracking(log('', 0, 1), 12), { seq: '*', first: 10, from: 12 });
  });

  test('the text box starts at the multiple of 10 before the start', () => {
    assert.deepEqual(startTracking(log('', 0, 1), 1), { seq: '', first: 0, from: 1 });
    assert.deepEqual(startTracking(log('', 0, 1), 20), { seq: '*'.repeat(9), first: 10, from: 20 });
    assert.deepEqual(startTracking(log('', 0, 1), 47), { seq: '******', first: 40, from: 47 });
  });

  test('moves the draws already logged to start at the new start', () => {
    // Tracked from 12: * then b, t. From 25 instead: b and t become draws 25 and 26.
    assert.deepEqual(startTracking(log('*bt', 10, 12), 25), { seq: '****bt', first: 20, from: 25 });
    assert.deepEqual(startTracking(log('****bt', 20, 25), 1), { seq: 'bt', first: 0, from: 1 });
  });

  test('keeps the *’s logged after the start', () => {
    // Tracked from 11 with the first draw unseen: that * is a draw, not filling.
    assert.deepEqual(startTracking(log('*b', 10, 11), 21), { seq: '*b', first: 20, from: 21 });
    // Only the filling is replaced, even if it was edited shorter.
    assert.deepEqual(startTracking(log('**b', 10, 15), 12), { seq: '*b', first: 10, from: 12 });
  });

  test('a * logged after undoing the filling stays a draw', () => {
    // Start at 15, undo the 4 *'s, log * and b, with the page's check after each edit: the start
    // follows the filling back to 11 and stays there.
    let from = 15;
    for (const seq of ['***', '**', '*', '', '*', '*b']) from = trackedFrom(seq, 10, from);
    assert.equal(from, 11);
    assert.deepEqual(startTracking(log('*b', 10, from), 20), { seq: '**********b', first: 10, from: 20 });
  });

  test('works for very large draw numbers', () => {
    const big = 2 ** 53 - 1;
    assert.deepEqual(startTracking(log('', 0, 1), big), { seq: '', first: big - 1, from: big });
    assert.deepEqual(startTracking(log('', 0, 1), 2 ** 52 + 9), { seq: '****', first: 2 ** 52 + 4, from: 2 ** 52 + 9 });
  });
});

describe('keepFrom', () => {
  const log = (seq, first, from, start) => ({ seq, first, from, start, updatedAt: 0 });

  test('drops the draws before it, and tracking starts there', () => {
    const kept = keepFrom(log(FULL_CYCLE.repeat(3) + 'bbbbb', 0, 1, 1), 141);
    assert.deepEqual(kept, { seq: FULL_CYCLE + 'bbbbb', first: 140, from: 141, start: 141 });
  });

  test('fills the text box’s first line with *’s up to it', () => {
    const kept = keepFrom(log('****' + FULL_CYCLE + FULL_CYCLE + 'tt', 0, 5, 5), 75);
    assert.deepEqual(kept, { seq: '****' + FULL_CYCLE + 'tt', first: 70, from: 75, start: 75 });
    assert.equal(trackedFrom(kept.seq, kept.first, kept.from), 75);
  });

  test('moves the cycle start onto the first cycle from there', () => {
    // Set as 1, or as a draw still ahead of the log: either way the kept cycle starts at 71.
    for (const start of [1, 211]) assert.equal(keepFrom(log(FULL_CYCLE.repeat(2) + 'b', 0, 1, start), 71).start, 71, String(start));
    // Cut part way through a cycle: the next one starts at 71.
    assert.equal(keepFrom(log(FULL_CYCLE.repeat(2) + 'b', 0, 1, 1), 31).start, 71);
  });

  test('keeps the start on its ball when e’s before it go', () => {
    // Pool draw 71 is draw 73, after two e's. With those gone it is pool draw 73 too.
    const kept = keepFrom(log(FULL_CYCLE + 'ee' + FULL_CYCLE + 'eb', 0, 1, 1), 73);
    assert.deepEqual(kept, { seq: '**' + FULL_CYCLE + 'eb', first: 70, from: 73, start: 73 });
  });

  test('leaves an unknown start unknown', () => {
    assert.equal(keepFrom(log(FULL_CYCLE.repeat(2), 0, 1, null), 71).start, null);
  });

  test('leaves the box and the cycles kept as they were', () => {
    const rand = rng(1234);
    for (let run = 0; run < 200; run++) {
      const first = 10 * rand.int(50);
      const seq = withExtras(rand, realLog(rand, 1 + rand.int(400), rand.int(70), 0.2, 0.05), 0.05);
      const S = 1 + rand.int(70);
      const d = lastCyclesStart(seq, S, first, 2);
      const before = { seq, first, from: first + 1, start: S, updatedAt: 0 };
      if (d <= before.from) continue;
      const kept = keepFrom(before, d);
      const label = `${seq} ${first} ${S}`;
      assert.equal(trackedFrom(kept.seq, kept.first, kept.from), d, label);
      assert.deepEqual(sanitize(kept), { ...kept, updatedAt: 0 }, label);
      assert.equal(kept.first + kept.seq.length, first + seq.length, label); // same last draw

      const a = analyze(seq, S, first), b = analyze(kept.seq, kept.start, kept.first);
      const box = ({ cs, ce, ...rest }) => rest; // pool numbers move on by the e's removed
      assert.deepEqual(box(b.current), box(a.current), label);
      const cycles = (x) => [...x.cycles.values()].filter((c) => c.from >= d).map(({ cs, ce, ...rest }) => rest);
      assert.deepEqual(cycles(b), cycles(a), label);
      assert.equal(cycles(b).length, 2, label);
    }
  });
});

test('pickLog keeps only the log fields', () => {
  assert.deepEqual(pickLog({ seq: 'b', start: null, first: 0, from: 1, updatedAt: 5, extra: 1 }), { seq: 'b', start: null, first: 0, from: 1, updatedAt: 5 });
});

test('sameLog ignores when the logs were saved', () => {
  const a = { seq: 'bt', start: 3, first: 0, from: 1, updatedAt: 1 };
  assert.equal(sameLog(a, { ...a, updatedAt: 2 }), true);
  assert.equal(sameLog(a, { ...a, start: null }), false);
  assert.equal(sameLog(a, { ...a, seq: 'bb' }), false);
  assert.equal(sameLog(a, { ...a, from: 2 }), false);
});

describe('browser storage', () => {
  afterEach(() => { delete globalThis.localStorage; });

  test('round-trips a log, unknown start included', () => {
    const store = new Map();
    globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
    const log = { seq: '**btw*e', start: null, first: 30, from: 33, updatedAt: 99 };
    assert.equal(saveLog(log), true);
    assert.deepEqual(loadLog(), log);
  });

  test('keeps this browser’s settings apart from the log', () => {
    const store = new Map();
    globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
    assert.deepEqual(loadPrefs(), { ignoreW: false, cycle: null, sound: true });
    assert.equal(savePrefs({ ignoreW: true, cycle: 71, sound: false, extra: 1 }), true);
    assert.deepEqual(loadPrefs(), { ignoreW: true, cycle: 71, sound: false });
    assert.deepEqual(loadLog(), { seq: '', start: null, first: 0, from: 1, updatedAt: 0 });
    // Settings saved before the sound was added leave it on.
    store.set('draw-log:prefs:v1', '{"ignoreW":true,"cycle":"x"}');
    assert.deepEqual(loadPrefs(), { ignoreW: true, cycle: null, sound: true });
    store.set('draw-log:prefs:v1', 'not json');
    assert.deepEqual(loadPrefs(), { ignoreW: false, cycle: null, sound: true });
  });

  test('keeps the guide’s inputs, each in range', () => {
    const store = new Map();
    globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
    assert.deepEqual(loadGuide(), { drawSeconds: 90, cooldownMinutes: 96, W: 62, target: 1.5 });
    assert.equal(saveGuide({ drawSeconds: 75, cooldownMinutes: 105, W: 40, target: 2, extra: 1 }), true);
    assert.deepEqual(loadGuide(), { drawSeconds: 75, cooldownMinutes: 105, W: 40, target: 2 });
    assert.deepEqual(loadLog(), { seq: '', start: null, first: 0, from: 1, updatedAt: 0 });
    store.set('draw-log:guide:v1', '{"drawSeconds":500,"cooldownMinutes":"x","W":40.4}');
    assert.deepEqual(loadGuide(), { drawSeconds: 180, cooldownMinutes: 96, W: 40, target: 1.5 });
    store.set('draw-log:guide:v1', 'not json');
    assert.deepEqual(loadGuide(), { drawSeconds: 90, cooldownMinutes: 96, W: 62, target: 1.5 });
  });

  test('without storage, saving reports failure and loading starts empty', () => {
    delete globalThis.localStorage;
    assert.equal(saveLog({ seq: 'b', start: 1, first: 0, from: 1, updatedAt: 1 }), false);
    assert.deepEqual(loadLog(), { seq: '', start: null, first: 0, from: 1, updatedAt: 0 });
  });
});
