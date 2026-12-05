import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAZUN_DIMENSIONS,
  LOCAL_ELEVATION_TEMPLATES,
  SHATTER_ERROR_MESSAGES,
  CONGESTION_MESSAGES,
  createLocalDazunGenerator
} from '../src/realms/dazun/templates.js';
import {
  addGourdWithLimit,
  addGourdWithEviction,
  DazunCongestionController
} from '../src/realms/dazun/index.js';
import { CROSS_REALM_WHISPERS } from '../src/realms/oak/dialogues.js';

test('Dazun has 40+ structured templates across all 4 dimensions and congestion messages', () => {
  assert.equal(DAZUN_DIMENSIONS.length, 4);
  assert.ok(LOCAL_ELEVATION_TEMPLATES.length >= 40);
  assert.ok(SHATTER_ERROR_MESSAGES.length >= 8);
  assert.ok(CONGESTION_MESSAGES.length >= 3);
  assert.match(CROSS_REALM_WHISPERS.gourd_drifted_away, /顺流东去/);

  for (const dim of DAZUN_DIMENSIONS) {
    const count = LOCAL_ELEVATION_TEMPLATES.filter((t) => t.dimension === dim).length;
    assert.ok(count >= 10, `Expected >=10 templates for ${dim}, got ${count}`);
  }

  const gen = createLocalDazunGenerator();
  for (const dim of DAZUN_DIMENSIONS) {
    const slip = gen('想把周一折进茶壶里', dim);
    assert.equal(slip.dimension, dim);
    assert.ok(slip.title.length >= 4 && slip.title.length <= 10);
    assert.equal(Array.from(slip.seal).length, 4);
    assert.ok(slip.body.length >= 100 && slip.body.length <= 240);
    assert.ok(slip.body.includes('想把周一折进茶壶里'));
  }
});

test('addGourdWithEviction enforces strict 7-gourd FIFO cap and returns evicted oldest gourd', () => {
  let list = [];
  let lastEvicted = [];
  for (let i = 1; i <= 8; i++) {
    const res = addGourdWithEviction(list, { id: `g${i}`, title: `笺${i}` }, 7);
    list = res.list;
    lastEvicted = res.evicted;
  }
  assert.equal(list.length, 7);
  assert.equal(list[0].id, 'g8');
  assert.equal(list[6].id, 'g2');
  assert.equal(lastEvicted.length, 1);
  assert.equal(lastEvicted[0].id, 'g1');

  // Backward-compatible helper still returns trimmed list
  assert.equal(addGourdWithLimit(list, { id: 'g9' }, 7).length, 7);
});

test('DazunCongestionController allows 5 floats per minute, triggers wash on 6th, and recovers after cooldown', () => {
  const ctrl = new DazunCongestionController({
    windowMs: 60_000,
    maxFloats: 5,
    cooldownMs: 15_000
  });
  const t0 = 100_000;
  for (let i = 0; i < 5; i++) {
    const res = ctrl.recordFloat(t0 + i * 3000);
    assert.equal(res.blocked, false);
    assert.equal(res.triggered, false);
  }

  // 6th rapid float within 1 min triggers congestion wash
  const hit = ctrl.recordFloat(t0 + 20_000);
  assert.equal(hit.blocked, true);
  assert.equal(hit.triggered, true);
  assert.equal(ctrl.isPaused(t0 + 25_000), true);

  // Blocked softly during cooldown
  const during = ctrl.recordFloat(t0 + 25_000);
  assert.equal(during.blocked, true);
  assert.equal(during.triggered, false);

  // Recovers cleanly after 15s cooldown
  const after = ctrl.recordFloat(t0 + 36_000);
  assert.equal(after.blocked, false);
  assert.equal(after.triggered, false);
});
