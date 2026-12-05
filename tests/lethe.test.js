import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY_MS, MINUTE_MS, computeTargetStage, getNoteAgeUnits, pickFlashbackCandidate } from '../src/realms/lethe/entropy.js';
import {
  ALL_STAGE_3_FRAGMENTS,
  STAGE_3_FRAGMENT_POOLS,
  degradeToStage2Local,
  degradeToStage3Local
} from '../src/realms/lethe/fallback.js';

test('Lethe 4-stage weathering thresholds work in both normal and debug modes', () => {
  const t0 = 1_700_000_000_000;
  assert.equal(computeTargetStage(t0, t0 + 2 * DAY_MS, false), 1);
  assert.equal(computeTargetStage(t0, t0 + 3 * DAY_MS, false), 2);
  assert.equal(computeTargetStage(t0, t0 + 7 * DAY_MS, false), 3);
  assert.equal(computeTargetStage(t0, t0 + 30 * DAY_MS, false), 4);

  // Debug mode: 1 day == 1 minute, protecting older pre-debug notes via debugStartedAt
  assert.equal(computeTargetStage(t0, t0 + 3 * MINUTE_MS, true, t0), 2);
  assert.equal(computeTargetStage(t0, t0 + 7 * MINUTE_MS, true, t0), 3);
  assert.equal(computeTargetStage(t0, t0 + 30 * MINUTE_MS, true, t0), 4);

  const preDebugCreated = t0 - 1 * DAY_MS;
  const ageUnits = getNoteAgeUnits(preDebugCreated, t0 + 1 * MINUTE_MS, true, t0);
  assert.equal(Math.round(ageUnits), 2); // 1 real day + 1 debug minute, NOT 1441!
});

test('Lethe local corpus has 96 fragments <= 20 chars and strips utilitarian jargon in Stage 2', () => {
  assert.equal(ALL_STAGE_3_FRAGMENTS.length, 96);
  assert.equal(Object.keys(STAGE_3_FRAGMENT_POOLS).length, 4);
  for (const frag of ALL_STAGE_3_FRAGMENTS) {
    assert.ok(Array.from(frag).length <= 20, `Fragment too long: ${frag}`);
  }

  const s2 = degradeToStage2Local('今天下午3点前必须交付Q4 OKR汇报，好焦虑，指标还有200万元缺口');
  assert.ok(!/OKR|Q4|200/.test(s2));
  assert.ok(s2.length > 0);

  const s2NamesTodo = degradeToStage2Local('张三确认交付清单。王小明记得买药。周五18:30，KPI达成80%。');
  assert.ok(!/张三|王小明|买药|确认|清单|KPI/.test(s2NamesTodo), `Unexpected detail leaked: ${s2NamesTodo}`);
  assert.ok(s2NamesTodo.length > 0);

  const s2Encounter = degradeToStage2Local('我碰见王小明坐在门口，忽然有些难过。');
  assert.ok(!/王小明/.test(s2Encounter), `Name leaked: ${s2Encounter}`);
  const s2Ship = degradeToStage2Local('把样本寄到南宁。');
  assert.ok(!/南宁|寄到/.test(s2Ship), `Todo/destination leaked: ${s2Ship}`);

  const avoid = new Set([STAGE_3_FRAGMENT_POOLS.wind[0]]);
  const s3 = degradeToStage3Local('好焦虑啊今天有DDL', 0.2, avoid);
  assert.ok(Array.from(s3).length <= 20);
  assert.ok(!avoid.has(s3));
});

test('pickFlashbackCandidate selects only Stage 3 notes', () => {
  const notes = [
    { id: '1', stage: 1, content: 'hi' },
    { id: '2', stage: 3, content: '暮色沉竹影，鱼相忘于江' },
    { id: '3', stage: 4, content: '' }
  ];
  const picked = pickFlashbackCandidate(notes, true, () => 0);
  assert.equal(picked.id, '2');
});
