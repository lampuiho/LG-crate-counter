import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { sanitize, pickLog, sameLog, loadLog, saveLog, startTracking, loadPrefs, savePrefs } from '../js/store.js';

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

  test('tracking starts on the text box’s first line', () => {
    assert.equal(sanitize({ first: 40, from: 47 }).from, 47);
    assert.equal(sanitize({ first: 40, from: 50 }).from, 50);
    // Anything else, or a log saved before tracking starts were set, starts at the text box.
    for (const from of [40, 51, 45.5, 'abc', undefined]) assert.equal(sanitize({ first: 40, from }).from, 41, String(from));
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
    assert.deepEqual(loadPrefs(), { ignoreW: false });
    assert.equal(savePrefs({ ignoreW: true, extra: 1 }), true);
    assert.deepEqual(loadPrefs(), { ignoreW: true });
    assert.deepEqual(loadLog(), { seq: '', start: null, first: 0, from: 1, updatedAt: 0 });
    store.set('draw-log:prefs:v1', 'not json');
    assert.deepEqual(loadPrefs(), { ignoreW: false });
  });

  test('without storage, saving reports failure and loading starts empty', () => {
    delete globalThis.localStorage;
    assert.equal(saveLog({ seq: 'b', start: 1, first: 0, from: 1, updatedAt: 1 }), false);
    assert.deepEqual(loadLog(), { seq: '', start: null, first: 0, from: 1, updatedAt: 0 });
  });
});
