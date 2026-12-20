import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { model, boxStats, bestW, CYCLE } from '../js/model.js';
import { simulate, playerRules } from '../sim/cooldowns.js';

const close = (a, b, rel, msg) => assert.ok(Math.abs(a - b) <= rel * Math.abs(b), `${msg}: ${a} vs ${b}`);

describe('boxStats', () => {
  test('the wait zone grows as balls come out, and covers a full box only from 91 points', () => {
    for (const W of [10, 32, 62, 90, 91]) {
      const { zeta, enter } = boxStats(W);
      for (let r = 2; r <= CYCLE; r++) {
        assert.ok(zeta[r - 1] >= zeta[r] - 1e-12, `W ${W}, r ${r}`);
        assert.ok(enter[r] >= 0 && enter[r] <= 1 + 1e-12);
      }
      assert.equal(zeta[CYCLE] === 1, W >= 91);
    }
    // With r balls left and the gold in, points are at least 6 + (r − 1): never at most W below that.
    const { zeta } = boxStats(30);
    assert.equal(zeta[26], 0);
    assert.ok(zeta[25] > 0);
  });
});

describe('model', () => {
  test('never waiting draws every draw time of the window', () => {
    const m = model({ drawMinutes: 1.5, cooldownHours: 1.6, W: 0 });
    close(m.draws, 560, 1e-9, 'draws');
    assert.equal(m.idle, 0);
  });

  test('always waiting catches every gold: one gold per 70 draws', () => {
    for (const [drawMinutes, cooldownHours] of [[0.75, 1.5], [3, 2]]) {
      const m = model({ drawMinutes, cooldownHours, W: 91 });
      close(m.drawsPerGold, CYCLE, 0.005, `draw ${drawMinutes}, cooldown ${cooldownHours}`);
    }
  });

  test('matches the simulation', () => {
    for (const [drawMinutes, cooldownHours, W] of [[1.5, 1.6, 62], [1.5, 1.6, 32], [3, 2, 48]]) {
      const m = model({ drawMinutes, cooldownHours, W });
      const s = simulate(playerRules({ drawMinutes, cooldownHours }), { announceAt: 91, waitAt: W }, { days: 6000, seed: 5 });
      close(m.gold, s.gold, 0.03, `gold, draw ${drawMinutes}, cooldown ${cooldownHours}, W ${W}`);
      close(m.draws, s.draws, 0.05, `draws, draw ${drawMinutes}, cooldown ${cooldownHours}, W ${W}`);
    }
  });
});

describe('bestW', () => {
  test('finds the peak, and the largest W that still reaches the target', () => {
    const b = bestW({ drawMinutes: 1.5, cooldownHours: 1.6 }, { target: 1.5 });
    assert.ok(b.most.W >= 28 && b.most.W <= 38, `most at ${b.most.W}`);
    assert.ok(b.target.W >= 58 && b.target.W <= 66, `target at ${b.target.W}`);
    assert.ok(b.target.gold >= 1.5);
    assert.ok(model({ drawMinutes: 1.5, cooldownHours: 1.6, W: b.target.W + 1 }).gold < 1.5);
  });

  test('says when a target is out of reach', () => {
    assert.equal(bestW({ drawMinutes: 3, cooldownHours: 2 }, { target: 5 }).target, null);
  });
});
