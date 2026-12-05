import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mulberry32,
  buildTreeGeometry,
  addExtraGnarlBranch,
  applyOfflineGrowth,
  MAX_EXTRA_BRANCHES
} from '../src/realms/oak/tree.js';
import { getShichen, createLocalDebatePicker, formatAwayPhenology } from '../src/realms/oak/ecology.js';
import { LOCAL_DEBATES } from '../src/realms/oak/dialogues.js';
import { AntiDisturbanceController } from '../src/realms/oak/index.js';
import { createDefaultOakState } from '../src/core/storage.js';

test('Oak tree geometry is deterministic and offline growth scales with elapsed time', () => {
  const s = createDefaultOakState(1_700_000_000_000, 33333);
  const vp = { width: 1200, height: 800 };
  const g1 = buildTreeGeometry(s, vp);
  addExtraGnarlBranch(s, g1, 600, 300);
  assert.deepEqual(buildTreeGeometry(s, vp).branches, buildTreeGeometry(s, vp).branches);

  const shortRes = applyOfflineGrowth(s, 1_700_000_000_000 + 3600_000);
  assert.equal(shortRes.grew, false);

  const longRes = applyOfflineGrowth(s, 1_700_000_000_000 + 72 * 3600_000);
  assert.equal(longRes.grew, true);
  assert.ok(longRes.addedBranches >= 1 && longRes.addedBranches <= 2);
  assert.ok(s.extraBranches.length <= MAX_EXTRA_BRANCHES);
});

test('Oak Shichen mapping, 46-entry debate corpus, and LRU picker work cleanly', () => {
  assert.equal(getShichen(new Date(2026, 1, 1, 23, 15)), '子');
  assert.equal(getShichen(new Date(2026, 1, 1, 12, 0)), '午');
  assert.match(formatAwayPhenology(65 * 60_000), /半个时辰/);
  assert.ok(LOCAL_DEBATES.length >= 40);

  const pick = createLocalDebatePicker(LOCAL_DEBATES, 15);
  const seen = new Set();
  for (let i = 0; i < 15; i++) {
    const d = pick(() => 0);
    assert.ok(!seen.has(d[0].text));
    seen.add(d[0].text);
  }
});

test('AntiDisturbanceController sleeps 30s on 6th click within 10s', () => {
  const ctrl = new AntiDisturbanceController({ windowMs: 10_000, maxClicks: 5, sleepMs: 30_000 });
  const t0 = 50_000;
  for (let i = 0; i < 5; i++) {
    assert.equal(ctrl.recordInteraction(t0 + i * 400).blocked, false);
  }
  const res = ctrl.recordInteraction(t0 + 2500);
  assert.equal(res.triggered, true);
  assert.equal(ctrl.isSleeping(t0 + 10_000), true);
  assert.equal(ctrl.isSleeping(t0 + 32_600), false);
});
