import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { sanitize, pickLog, sameLog, loadLog, saveLog } from '../js/store.js';

describe('sanitize', () => {
  test('an empty or broken log starts with the cycle start unknown', () => {
    const empty = { seq: '', start: null, first: 0, updatedAt: 0 };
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
});

test('pickLog keeps only the log fields', () => {
  assert.deepEqual(pickLog({ seq: 'b', start: null, first: 0, updatedAt: 5, extra: 1 }), { seq: 'b', start: null, first: 0, updatedAt: 5 });
});

test('sameLog ignores when the logs were saved', () => {
  const a = { seq: 'bt', start: 3, first: 0, updatedAt: 1 };
  assert.equal(sameLog(a, { ...a, updatedAt: 2 }), true);
  assert.equal(sameLog(a, { ...a, start: null }), false);
  assert.equal(sameLog(a, { ...a, seq: 'bb' }), false);
});

describe('browser storage', () => {
  afterEach(() => { delete globalThis.localStorage; });

  test('round-trips a log, unknown start included', () => {
    const store = new Map();
    globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
    const log = { seq: 'btw*', start: null, first: 30, updatedAt: 99 };
    assert.equal(saveLog(log), true);
    assert.deepEqual(loadLog(), log);
  });

  test('without storage, saving reports failure and loading starts empty', () => {
    delete globalThis.localStorage;
    assert.equal(saveLog({ seq: 'b', start: 1, first: 0, updatedAt: 1 }), false);
    assert.deepEqual(loadLog(), { seq: '', start: null, first: 0, updatedAt: 0 });
  });
});
