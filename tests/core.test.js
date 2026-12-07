import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ZIFEIYU_KEYS,
  loadSettings,
  saveSettings,
  loadOakState,
  saveOakState,
  loadLetheNotes,
  appendLetheNote,
  updateLetheNoteById,
  loadDazunGourds,
  saveDazunGourds,
  createDefaultSettings,
  createDefaultOakState,
  MAX_DAZUN_GOURDS
} from '../src/core/storage.js';
import { createCrossRealmBus } from '../src/core/bus.js';
import { PAPER_THEMES, resolveEffectiveTheme } from '../src/core/theme.js';
import {
  normalizeBaseUrl,
  isLlmConfigured,
  assertSafeLlmEndpoint,
  parseOakDebateJson,
  parseDazunUpgradeJson,
  sanitizeLetheStageOutput
} from '../src/core/llm.js';

function createMemoryStore() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k)
  };
}

test('storage isolates zifeiyu_* namespaces, defaults to oak realm, and enforces 7 gourd max', () => {
  const store = createMemoryStore();
  const s = loadSettings(store);
  assert.equal(s.theme, 'xuan');
  assert.equal(s.lastRealm, 'oak');

  s.theme = 'bamboo';
  s.autoNight = true;
  s.apiBaseUrl = 'http://localhost:11434/v1';
  s.apiModel = 'qwen2.5:7b';
  saveSettings(s, store);

  const s2 = loadSettings(store);
  assert.equal(s2.theme, 'bamboo');
  assert.equal(s2.autoNight, true);
  assert.equal(isLlmConfigured(s2), true);

  const manyGourds = Array.from({ length: 10 }, (_, i) => ({
    id: `g_${i}`,
    rawText: `念${i}`,
    title: `标题${i}`,
    dimension: '山海奇观',
    body: '正文内容',
    seal: '浮游江海',
    createdAt: 1000 + i * 10
  }));
  saveDazunGourds(manyGourds, store);
  const loadedGourds = loadDazunGourds(store, 5000);
  assert.equal(loadedGourds.length, MAX_DAZUN_GOURDS);
  assert.equal(loadedGourds[0].id, 'g_9');

  // Corrupted JSON recovery
  store.setItem(ZIFEIYU_KEYS.OAK_STATE, '{bad');
  const recoveredOak = loadOakState(store, 5000);
  assert.equal(recoveredOak.years, 1280);
});

test('cross-realm bus persists events and consumes only requested types', () => {
  const store = createMemoryStore();
  const bus = createCrossRealmBus(store);

  bus.publishCrossEvent('note_dissolved', { reason: 'evaporated' }, 1000);
  bus.publishCrossEvent('gourd_shattered', { rawText: 'kpi' }, 2000);
  bus.publishCrossEvent('custom_other', {}, 3000);

  const consumed = bus.consumeCrossEvents(['note_dissolved', 'gourd_shattered']);
  assert.equal(consumed.length, 2);
  assert.equal(consumed[0].type, 'note_dissolved');
  assert.equal(consumed[1].type, 'gourd_shattered');

  const remaining = bus.peekCrossEvents();
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].type, 'custom_other');
});

test('theme module provides 4 Eastern skins and respects auto-night', () => {
  assert.equal(PAPER_THEMES.length, 4);
  assert.equal(resolveEffectiveTheme('bamboo', true, true), 'ink');
  assert.equal(resolveEffectiveTheme('bamboo', true, false), 'bamboo');
  assert.equal(resolveEffectiveTheme('antique', false, true), 'antique');
});

test('unified LLM parsers normalize URLs and validate Oak/Dazun/Lethe outputs', () => {
  assert.equal(normalizeBaseUrl('localhost:11434/v1/'), 'http://localhost:11434/v1');
  assert.equal(normalizeBaseUrl('api.openai.com/v1'), 'https://api.openai.com/v1');

  const debate = parseOakDebateJson('```json\n[{"speaker":"行者","text":"风往哪去？"},{"speaker":"古栎","text":"风不填考勤。"}]\n```');
  assert.equal(debate.length, 2);
  assert.equal(debate[1].speaker, '古栎');

  const gourd = parseDazunUpgradeJson(
    JSON.stringify({
      title: '浮云牧场志',
      dimension: '山海奇观',
      body: '一二三四五六七八九十'.repeat(6),
      seal: '云海牧心'
    })
  );
  assert.equal(gourd.title, '浮云牧场志');
  assert.equal(gourd.seal, '云海牧心');
  assert.equal(parseDazunUpgradeJson('{"title":"太短","body":"短"}'), null);

  assert.equal(sanitizeLetheStageOutput('「一二三四五六七八九十一二三四五六七八九十多余字」', 3).length, 20);

  // Security: refuse sending Bearer API key over non-loopback HTTP
  assert.doesNotThrow(() => assertSafeLlmEndpoint('http://localhost:11434/v1', ''));
  assert.doesNotThrow(() => assertSafeLlmEndpoint('https://api.openai.com/v1', 'sk-test'));
  assert.throws(() => assertSafeLlmEndpoint('http://0.0.0.0:11434/v1', 'sk-secret'), /HTTPS/);
  assert.throws(() => assertSafeLlmEndpoint('http://192.168.1.5:8000/v1', 'sk-secret'), /HTTPS/);
  assert.throws(() => assertSafeLlmEndpoint('http://example.com/v1', 'sk-secret'), /HTTPS/);
});

test('appendLetheNote and updateLetheNoteById preserve multi-tab notes and report write failures', () => {
  const store = createMemoryStore();
  const r1 = appendLetheNote({ id: 'n_a', content: '页签A的纸', stage: 1, createdAt: 1000, viewCount: 0, seed: 0.2 }, store, 2000);
  const r2 = appendLetheNote({ id: 'n_b', content: '页签B的纸', stage: 1, createdAt: 1500, viewCount: 0, seed: 0.3 }, store, 2000);
  assert.equal(r1.ok, true);
  assert.equal(r2.ok, true);
  assert.equal(loadLetheNotes(store, 2000).length, 2);

  const upd = updateLetheNoteById(
    'n_a',
    (note) => {
      note.stage = 3;
      note.content = '暮色沉竹影，鱼相忘于江';
      return true;
    },
    store,
    2000
  );
  assert.equal(upd.ok, true);
  assert.equal(upd.changed, true);
  const all = loadLetheNotes(store, 2000);
  assert.equal(all.length, 2);
  assert.equal(all.find((n) => n.id === 'n_a').stage, 3);
  assert.equal(all.find((n) => n.id === 'n_b').content, '页签B的纸');

  const failingStore = {
    getItem: () => null,
    setItem: () => {
      throw new Error('QuotaExceededError');
    }
  };
  const failed = appendLetheNote({ id: 'n_fail', content: '保留草稿', stage: 1, createdAt: 1000, viewCount: 0, seed: 0.5 }, failingStore, 2000);
  assert.equal(failed.ok, false);
});
