export const ZIFEIYU_KEYS = {
  SETTINGS: 'zifeiyu_settings',
  LETHE_NOTES: 'zifeiyu_lethe_notes',
  OAK_STATE: 'zifeiyu_oak_state',
  DAZUN_GOURDS: 'zifeiyu_dazun_gourds',
  CROSS_EVENTS: 'zifeiyu_cross_events'
};

export const MAX_DAZUN_GOURDS = 7;
const MAX_CROSS_EVENTS = 24;
const VALID_THEMES = new Set(['xuan', 'ink', 'bamboo', 'antique']);
const VALID_REALMS = new Set(['lethe', 'oak', 'dazun']);

function getStore(override) {
  if (override) return override;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function clamp(val, min, max, fallback) {
  if (typeof val !== 'number' || Number.isNaN(val) || !Number.isFinite(val)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, val));
}

export function createDefaultSettings() {
  return {
    theme: 'xuan',
    dayTheme: 'xuan',
    autoNight: false,
    soundEnabled: false,
    volumes: {
      wind: 0.65,
      guqin: 0.7,
      rain: 0.0,
      bell: 0.0
    },
    apiBaseUrl: '',
    apiKey: '',
    apiModel: '',
    debugMode: false,
    debugStartedAt: null,
    debugTimeOffsetMs: 0,
    lastRealm: 'oak'
  };
}

export function createDefaultOakState(now = Date.now(), seed = Math.floor(Math.random() * 90000) + 10000) {
  return {
    seed,
    gnarlLevel: 0,
    extraBranches: [],
    years: 1280,
    shade: 320,
    burdensCount: 0,
    totalRestSeconds: 0,
    hangingTags: [],
    lastVisitAt: now
  };
}

function sanitizeSettings(raw) {
  const base = createDefaultSettings();
  if (!raw || typeof raw !== 'object') return base;

  const theme = VALID_THEMES.has(raw.theme) ? raw.theme : base.theme;
  const dayTheme =
    VALID_THEMES.has(raw.dayTheme) && raw.dayTheme !== 'ink'
      ? raw.dayTheme
      : theme !== 'ink'
        ? theme
        : 'xuan';
  const vol = raw.volumes && typeof raw.volumes === 'object' ? raw.volumes : {};

  return {
    theme,
    dayTheme,
    autoNight: Boolean(raw.autoNight),
    soundEnabled: Boolean(raw.soundEnabled),
    volumes: {
      wind: clamp(vol.wind, 0, 1, base.volumes.wind),
      guqin: clamp(vol.guqin, 0, 1, base.volumes.guqin),
      rain: clamp(vol.rain, 0, 1, base.volumes.rain),
      bell: clamp(vol.bell, 0, 1, base.volumes.bell)
    },
    apiBaseUrl: typeof raw.apiBaseUrl === 'string' ? raw.apiBaseUrl.trim() : '',
    apiKey: typeof raw.apiKey === 'string' ? raw.apiKey.trim() : '',
    apiModel: typeof raw.apiModel === 'string' ? raw.apiModel.trim() : '',
    debugMode: Boolean(raw.debugMode),
    debugStartedAt: typeof raw.debugStartedAt === 'number' && Number.isFinite(raw.debugStartedAt)
      ? raw.debugStartedAt
      : null,
    debugTimeOffsetMs: clamp(raw.debugTimeOffsetMs, 0, 365 * 24 * 60 * 60 * 1000, 0),
    lastRealm: VALID_REALMS.has(raw.lastRealm) ? raw.lastRealm : 'oak'
  };
}

function sanitizeOakState(raw, now = Date.now()) {
  const base = createDefaultOakState(now);
  if (!raw || typeof raw !== 'object') return base;

  const extraBranches = Array.isArray(raw.extraBranches)
    ? raw.extraBranches
        .filter((b) => b && typeof b === 'object')
        .slice(0, 32)
        .map((b) => ({
          parentIndex: Math.max(0, Math.floor(clamp(b.parentIndex, 0, 9999, 0))),
          angleOffset: clamp(b.angleOffset, -1.6, 1.6, 0.6),
          lenScale: clamp(b.lenScale, 0.35, 1.5, 0.75),
          seed: Math.floor(clamp(b.seed, 1, 2147483647, 1337))
        }))
    : [];

  const hangingTags = Array.isArray(raw.hangingTags)
    ? raw.hangingTags
        .filter((t) => t && typeof t.text === 'string' && t.text.trim().length > 0)
        .slice(-8)
        .map((t) => ({
          id: typeof t.id === 'string' ? t.id : `tag_${Math.random().toString(36).slice(2, 8)}`,
          text: t.text.trim().slice(0, 24),
          branchIndex: Math.max(0, Math.floor(clamp(t.branchIndex, 0, 9999, 0))),
          createdAt: clamp(t.createdAt, 0, now + 60_000, now),
          ttlMs: clamp(t.ttlMs, 30_000, 600_000, 145_000),
          phase: clamp(t.phase, 0, Math.PI * 2, 0)
        }))
        .filter((t) => now - t.createdAt < t.ttlMs)
    : [];

  return {
    seed: Math.floor(clamp(raw.seed, 1, 9999999, base.seed)),
    gnarlLevel: Math.floor(clamp(raw.gnarlLevel, 0, 999, 0)),
    extraBranches,
    years: Math.floor(clamp(raw.years, 100, 999999, base.years)),
    shade: Math.floor(clamp(raw.shade, 50, 99999, base.shade)),
    burdensCount: Math.floor(clamp(raw.burdensCount, 0, 999999, 0)),
    totalRestSeconds: Math.floor(clamp(raw.totalRestSeconds, 0, 99999999, 0)),
    hangingTags,
    lastVisitAt: clamp(raw.lastVisitAt, 0, now + 60_000, now)
  };
}

function sanitizeLetheNotes(raw, now = Date.now()) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((n) => n && typeof n === 'object' && typeof n.id === 'string')
    .map((n) => ({
      id: n.id,
      content: typeof n.content === 'string' ? n.content : '',
      stage: [1, 2, 3, 4].includes(n.stage) ? n.stage : 1,
      createdAt: clamp(n.createdAt, 0, now + 60_000, now),
      viewCount: Math.max(0, Math.floor(clamp(n.viewCount, 0, 999, 0))),
      seed: clamp(n.seed, 0, 1, 0.5)
    }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

function sanitizeDazunGourds(raw, now = Date.now()) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((g) => g && typeof g === 'object' && typeof g.id === 'string' && typeof g.title === 'string')
    .map((g) => ({
      id: g.id,
      rawText: typeof g.rawText === 'string' ? g.rawText.slice(0, 120) : '',
      title: g.title.trim().slice(0, 16),
      dimension: typeof g.dimension === 'string' ? g.dimension.trim().slice(0, 12) : '山海奇观',
      body: typeof g.body === 'string' ? g.body.trim().slice(0, 320) : '',
      seal: typeof g.seal === 'string' ? g.seal.trim().slice(0, 4) : '浮游江海',
      createdAt: clamp(g.createdAt, 0, now + 60_000, now)
    }))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, MAX_DAZUN_GOURDS);
}

function sanitizeCrossEvents(raw, now = Date.now()) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((e) => e && typeof e === 'object' && typeof e.type === 'string')
    .map((e) => ({
      id: typeof e.id === 'string' ? e.id : `ev_${Math.random().toString(36).slice(2, 8)}`,
      type: e.type,
      payload: e.payload && typeof e.payload === 'object' ? e.payload : {},
      timestamp: clamp(e.timestamp, 0, now + 60_000, now)
    }))
    .slice(-MAX_CROSS_EVENTS);
}

function readJson(key, store) {
  if (!store) return null;
  try {
    const str = store.getItem(key);
    return str ? JSON.parse(str) : null;
  } catch {
    return null;
  }
}

function writeJson(key, value, store) {
  if (!store) return false;
  try {
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadSettings(override) {
  const store = getStore(override);
  return sanitizeSettings(readJson(ZIFEIYU_KEYS.SETTINGS, store));
}

export function saveSettings(settings, override) {
  return writeJson(ZIFEIYU_KEYS.SETTINGS, sanitizeSettings(settings), getStore(override));
}

export function loadLetheNotes(override, now = Date.now()) {
  return sanitizeLetheNotes(readJson(ZIFEIYU_KEYS.LETHE_NOTES, getStore(override)), now);
}

export function saveLetheNotes(notes, override) {
  return writeJson(ZIFEIYU_KEYS.LETHE_NOTES, sanitizeLetheNotes(notes), getStore(override));
}

/**
 * Multi-tab-safe append: reads freshest stored notes before prepending newNote.
 * Returns { ok, notes } so callers can keep drafts intact when storage quota fails.
 */
export function appendLetheNote(newNote, override, now = Date.now()) {
  const existing = loadLetheNotes(override, now);
  const next = existing.some((n) => n.id === newNote.id)
    ? existing
    : [newNote, ...existing];
  const sanitized = sanitizeLetheNotes(next, now);
  const ok = writeJson(ZIFEIYU_KEYS.LETHE_NOTES, sanitized, getStore(override));
  return { ok, notes: ok ? sanitized : existing };
}

/**
 * Multi-tab-safe single-note update by ID: reads freshest stored notes,
 * applies updater(note) without overwriting concurrent notes from other tabs.
 */
export function updateLetheNoteById(id, updater, override, now = Date.now()) {
  const existing = loadLetheNotes(override, now);
  const target = existing.find((n) => n.id === id);
  if (!target) {
    return { ok: false, changed: false, notes: existing, note: null };
  }
  const mutated = updater(target);
  if (mutated === false) {
    return { ok: true, changed: false, notes: existing, note: target };
  }
  const sanitized = sanitizeLetheNotes(existing, now);
  const ok = writeJson(ZIFEIYU_KEYS.LETHE_NOTES, sanitized, getStore(override));
  const updatedNote = sanitized.find((n) => n.id === id) || null;
  return { ok, changed: true, notes: ok ? sanitized : loadLetheNotes(override, now), note: updatedNote };
}

export function loadOakState(override, now = Date.now()) {
  return sanitizeOakState(readJson(ZIFEIYU_KEYS.OAK_STATE, getStore(override)), now);
}

export function saveOakState(state, override) {
  return writeJson(ZIFEIYU_KEYS.OAK_STATE, sanitizeOakState(state), getStore(override));
}

export function loadDazunGourds(override, now = Date.now()) {
  return sanitizeDazunGourds(readJson(ZIFEIYU_KEYS.DAZUN_GOURDS, getStore(override)), now);
}

export function saveDazunGourds(gourds, override) {
  return writeJson(ZIFEIYU_KEYS.DAZUN_GOURDS, sanitizeDazunGourds(gourds), getStore(override));
}

export function loadCrossEvents(override, now = Date.now()) {
  return sanitizeCrossEvents(readJson(ZIFEIYU_KEYS.CROSS_EVENTS, getStore(override)), now);
}

export function saveCrossEvents(events, override) {
  return writeJson(ZIFEIYU_KEYS.CROSS_EVENTS, sanitizeCrossEvents(events), getStore(override));
}
