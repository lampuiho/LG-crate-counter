import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { sanitize, pickLog, sameLog, loadLog, saveLog, startTracking, trackedFrom, loadPrefs, savePrefs } from '../js/store.js';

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
    assert.deepEqual(loadPrefs(), { ignoreW: false, cycle: null });
    assert.equal(savePrefs({ ignoreW: true, cycle: 71, extra: 1 }), true);
    assert.deepEqual(loadPrefs(), { ignoreW: true, cycle: 71 });
    assert.deepEqual(loadLog(), { seq: '', start: null, first: 0, from: 1, updatedAt: 0 });
    store.set('draw-log:prefs:v1', '{"ignoreW":true,"cycle":"x"}');
    assert.deepEqual(loadPrefs(), { ignoreW: true, cycle: null });
    store.set('draw-log:prefs:v1', 'not json');
    assert.deepEqual(loadPrefs(), { ignoreW: false, cycle: null });
  });

  test('without storage, saving reports failure and loading starts empty', () => {
    delete globalThis.localStorage;
    assert.equal(saveLog({ seq: 'b', start: 1, first: 0, from: 1, updatedAt: 1 }), false);
    assert.deepEqual(loadLog(), { seq: '', start: null, first: 0, from: 1, updatedAt: 0 });
  });
});
