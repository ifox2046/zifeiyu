import '@fontsource/noto-serif-sc/400.css';
import '@fontsource/noto-serif-sc/600.css';
import { loadSettings, saveSettings } from './core/storage.js';
import { createCrossRealmBus } from './core/bus.js';
import { applyTheme, resolveEffectiveTheme } from './core/theme.js';
import { GlobalSoundscapeEngine } from './core/audio.js';
import { createDialogFocusController } from './core/focus.js';
import { fetchAvailableModels, isLlmConfigured, normalizeBaseUrl, testLlmConnection } from './core/llm.js';
import { createLetheRealm } from './realms/lethe/index.js';
import { createOakRealm } from './realms/oak/index.js';
import { createDazunRealm } from './realms/dazun/index.js';

const PROVIDER_PRESETS = {
  ollama: {
    baseUrl: 'http://localhost:11434/v1',
    model: 'qwen2.5:7b',
    requiresKey: false,
    hint: '已选本地 Ollama（免密钥）；浏览器访问请以 OLLAMA_ORIGINS="*" 启动服务'
  },
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    requiresKey: true,
    hint: '已选 OpenAI 兼容接口，填入 API Key 后即可三境同步生效'
  },
  deepseek: {
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    requiresKey: true,
    hint: '已选 DeepSeek，填入密钥后可点「加载模型」或直接运行'
  },
  qwen: {
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
    requiresKey: true,
    hint: '已选通义千问（百炼兼容模式）'
  },
  glm: {
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4-flash',
    requiresKey: true,
    hint: '已选智谱 GLM 开放平台'
  },
  kimi: {
    baseUrl: 'https://api.moonshot.cn/v1',
    model: 'moonshot-v1-8k',
    requiresKey: true,
    hint: '已选 Kimi (Moonshot)'
  }
};

// Register PWA Service Worker only on Web builds (skip inside Electron/Capacitor native shells
// where all HTML/JS/CSS/fonts/Song-ink WebP assets are already bundled locally).
const isNativeShell =
  typeof window !== 'undefined' &&
  (window.location.protocol === 'app:' ||
    window.location.protocol === 'file:' ||
    Boolean(window.__ZIFEIYU_DESKTOP__) ||
    Boolean(window.Capacitor?.isNativePlatform?.()) ||
    /\bElectron\b/i.test(navigator.userAgent || ''));

if (typeof window !== 'undefined' && !isNativeShell && 'serviceWorker' in navigator && import.meta.env?.PROD) {
  let swReloading = false;
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || swReloading) return;
    swReloading = true;
    window.location.reload();
  });

  const warmOfflineCaches = async () => {
    if (typeof caches === 'undefined') return;
    try {
      // Warm current entry HTML so first-install immediate offline reload still works with NetworkFirst
      const pageCache = await caches.open('zifeiyu-pages');
      const pageUrl = new URL('./', window.location.href).href;
      try {
        const pageRes = await fetch(pageUrl, { cache: 'no-cache' });
        if (pageRes && pageRes.ok) {
          await pageCache.put(pageUrl, pageRes.clone());
          if (window.location.href !== pageUrl) {
            await pageCache.put(window.location.href, pageRes);
          }
        }
      } catch {
        // Ignore if already offline
      }

      if (typeof performance === 'undefined') return;
      const artUrls = Array.from(
        new Set(
          performance
            .getEntriesByType('resource')
            .map((e) => e.name)
            .filter((url) => /\.webp(?:\?|$)/i.test(url))
        )
      );
      if (artUrls.length) {
        const artCache = await caches.open('zifeiyu-song-art');
        await Promise.all(
          artUrls.map(async (url) => {
            const hit = await artCache.match(url, { ignoreVary: true });
            if (!hit) {
              try {
                const res = await fetch(url);
                if (res && res.ok) await artCache.put(url, res);
              } catch {
                // Ignore offline/aborted art
              }
            }
          })
        );
      }

      await document.fonts?.ready;
      const fontUrls = Array.from(
        new Set(
          performance
            .getEntriesByType('resource')
            .map((e) => e.name)
            .filter((url) => /\.woff2(?:\?|$)/i.test(url))
        )
      );
      if (!fontUrls.length) return;
      const cache = await caches.open('zifeiyu-noto-serif-sc');
      await Promise.all(
        fontUrls.map(async (url) => {
          const req = new Request(url, { mode: 'cors', credentials: 'same-origin' });
          const hit = await cache.match(req, { ignoreVary: true });
          if (!hit) {
            try {
              const res = await fetch(req);
              if (res && res.ok) {
                await cache.put(req, res);
              }
            } catch {
              // Ignore individual offline/aborted slices
            }
          }
        })
      );
    } catch {
      // Cache API unavailable
    }
  };

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        reg.update().catch(() => {});
        return navigator.serviceWorker.ready;
      })
      .then(() => {
        void warmOfflineCaches();
      })
      .catch(() => {});
  });
}

const settings = loadSettings();
settings.soundEnabled = false;

const bus = createCrossRealmBus();
const audio = new GlobalSoundscapeEngine(settings.volumes);
const colorSchemeMedia = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

function getEffectiveTheme() {
  return resolveEffectiveTheme(settings.theme, settings.autoNight, Boolean(colorSchemeMedia?.matches));
}

function setSwitchChecked(el, checked) {
  if (!el) return;
  el.setAttribute('aria-checked', String(Boolean(checked)));
}

const els = {
  realmButtons: Array.from(document.querySelectorAll('[data-realm]')),
  panels: {
    lethe: document.getElementById('realm-lethe'),
    oak: document.getElementById('realm-oak'),
    dazun: document.getElementById('realm-dazun')
  },
  soundBtn: document.getElementById('global-sound-btn'),
  soundLabel: document.getElementById('global-sound-label'),
  settingsBtn: document.getElementById('global-settings-btn'),
  settingsDrawer: document.getElementById('settings-drawer'),
  settingsBackdrop: document.getElementById('settings-backdrop'),
  settingsTitle: document.getElementById('settings-title'),
  debugSection: document.getElementById('debug-section'),
  closeSettingsBtn: document.getElementById('close-settings-btn'),
  themeButtons: Array.from(document.querySelectorAll('[data-theme-pick]')),
  optAutoNight: document.getElementById('opt-auto-night'),
  optSoundEnabled: document.getElementById('opt-sound-enabled'),
  volWind: document.getElementById('vol-wind'),
  volGuqin: document.getElementById('vol-guqin'),
  volRain: document.getElementById('vol-rain'),
  volBell: document.getElementById('vol-bell'),
  providerButtons: Array.from(document.querySelectorAll('[data-provider]')),
  clearByokBtn: document.getElementById('clear-byok-btn'),
  byokBaseUrl: document.getElementById('byok-base-url'),
  byokApiKey: document.getElementById('byok-api-key'),
  byokModel: document.getElementById('byok-model'),
  byokModelList: document.getElementById('byok-model-list'),
  fetchModelsBtn: document.getElementById('fetch-models-btn'),
  testByokBtn: document.getElementById('test-byok-btn'),
  saveByokBtn: document.getElementById('save-byok-btn'),
  byokDirtyHint: document.getElementById('byok-dirty-hint'),
  byokStatus: document.getElementById('byok-status'),
  optDebugMode: document.getElementById('opt-debug-mode'),
  debugFastForwardBtn: document.getElementById('debug-fast-forward-btn'),
  debugDebateBtn: document.getElementById('debug-debate-btn'),
  reseedOakBtn: document.getElementById('reseed-oak-btn')
};

function setByokStatus(msg, tone = 'neutral') {
  els.byokStatus.textContent = msg;
  els.byokStatus.classList.toggle('is-ok', tone === 'ok');
  els.byokStatus.classList.toggle('is-err', tone === 'err');
}

function getDraftByok() {
  return {
    apiBaseUrl: els.byokBaseUrl.value.trim(),
    apiKey: els.byokApiKey.value.trim(),
    apiModel: els.byokModel.value.trim()
  };
}

function syncByokDirtyState() {
  const d = getDraftByok();
  const dirty =
    d.apiBaseUrl !== (settings.apiBaseUrl || '') ||
    d.apiKey !== (settings.apiKey || '') ||
    d.apiModel !== (settings.apiModel || '');
  els.byokDirtyHint?.classList.toggle('hidden', !dirty);
}

function syncTheme() {
  const effective = getEffectiveTheme();
  applyTheme(effective);
  els.themeButtons.forEach((btn) => {
    const isSelected = btn.getAttribute('data-theme-pick') === effective;
    btn.classList.toggle('active', isSelected);
    btn.setAttribute('aria-checked', String(isSelected));
  });
  setSwitchChecked(els.optAutoNight, settings.autoNight);
  if (typeof realms !== 'undefined' && realms.dazun?.onThemeChange) {
    realms.dazun.onThemeChange();
  }
}

function syncAudioUI() {
  const on = isEffectiveSoundEnabled();
  els.soundLabel.textContent = on ? '声起' : '听声';
  els.soundBtn.classList.toggle('active', on);
  els.soundBtn.setAttribute('aria-pressed', String(on));
  setSwitchChecked(els.optSoundEnabled, on);
  els.volWind.value = String(settings.volumes.wind);
  els.volGuqin.value = String(settings.volumes.guqin);
  els.volRain.value = String(settings.volumes.rain);
  els.volBell.value = String(settings.volumes.bell);
}

function syncProviderPresetHighlight() {
  const norm = normalizeBaseUrl(els.byokBaseUrl.value || settings.apiBaseUrl);
  els.providerButtons.forEach((btn) => {
    const key = btn.getAttribute('data-provider');
    const preset = PROVIDER_PRESETS[key];
    btn.classList.toggle('active', Boolean(preset && norm && preset.baseUrl === norm));
  });
}

function syncSettingsInputs() {
  els.byokBaseUrl.value = settings.apiBaseUrl || '';
  els.byokApiKey.value = settings.apiKey || '';
  els.byokModel.value = settings.apiModel || '';
  setSwitchChecked(els.optDebugMode, settings.debugMode);
  syncProviderPresetHighlight();
  syncByokDirtyState();
  setByokStatus(
    isLlmConfigured(settings)
      ? `状态：三境已启用模型 ${settings.apiModel}`
      : '状态：纯本地诗意算法运行中（三境完整可用）'
  );
}

const settingsFocus = createDialogFocusController(els.settingsDrawer);

function setDrawerOpen(open) {
  els.settingsDrawer.classList.toggle('open', open);
  els.settingsBackdrop.classList.toggle('open', open);
  els.settingsBackdrop.setAttribute('aria-hidden', String(!open));
  if (open) {
    settingsFocus.activate();
  } else {
    settingsFocus.deactivate();
  }
}

// Mount the three realms
let activeRealmId = null;

const realms = {
  lethe: createLetheRealm({
    container: els.panels.lethe,
    getSettings: () => settings,
    bus,
    audio,
    onSendToDazun(text) {
      switchRealm('dazun');
      realms.dazun.receiveFromLethe(text);
    }
  }),
  oak: createOakRealm({
    container: els.panels.oak,
    getSettings: () => settings,
    getEffectiveTheme,
    bus,
    audio,
    onRestChange() {},
    onRainWindChange(enabled) {
      handleOakRainWindSound(enabled);
    },
    onStatusChange: setByokStatus
  }),
  dazun: createDazunRealm({
    container: els.panels.dazun,
    getSettings: () => settings,
    getEffectiveTheme,
    bus,
    audio,
    onStatusChange: setByokStatus
  })
};

function switchRealm(nextId) {
  if (!realms[nextId] || activeRealmId === nextId) return;

  if (activeRealmId) {
    realms[activeRealmId].deactivate();
  }

  activeRealmId = nextId;
  settings.lastRealm = nextId;
  saveSettings(settings);

  // Guarantee strictly one realm panel is ever active (prevents fixed child overlap on cold boot)
  for (const [id, panel] of Object.entries(els.panels)) {
    panel.classList.toggle('active', id === nextId);
  }
  els.realmButtons.forEach((btn) => {
    const isTarget = btn.getAttribute('data-realm') === nextId;
    btn.classList.toggle('active', isTarget);
    btn.setAttribute('aria-selected', String(isTarget));
  });

  audio.setRealm(nextId);
  syncEffectiveAudio();
  realms[nextId].activate();
}

els.realmButtons.forEach((btn) => {
  btn.addEventListener('click', () => switchRealm(btn.getAttribute('data-realm')));
});

// Sound toggle & sliders (keep settings strictly as user preference; Oak 微雨听风 uses a non-persisted per-track runtime overlay)
let oakRainWindActive = false;
let oakRainWindAudioOverlay = false;
let oakRainWindRainOverride = false;
let oakRainWindWindOverride = false;

function isOakRainWindOverlayActive() {
  return oakRainWindActive && oakRainWindAudioOverlay && activeRealmId === 'oak';
}

function isEffectiveSoundEnabled() {
  return Boolean(settings.soundEnabled || isOakRainWindOverlayActive());
}

function syncEffectiveAudio() {
  const overlay = isOakRainWindOverlayActive();
  const effectiveEnabled = Boolean(settings.soundEnabled || overlay);
  const effectiveRain =
    overlay && oakRainWindRainOverride ? Math.max(settings.volumes.rain || 0, 0.62) : (settings.volumes.rain || 0);
  const effectiveWind =
    overlay && oakRainWindWindOverride ? Math.max(settings.volumes.wind || 0, 0.52) : (settings.volumes.wind || 0);

  audio.setTrackVolume('rain', effectiveRain);
  audio.setTrackVolume('wind', effectiveWind);
  if (audio.enabled !== effectiveEnabled) {
    audio.setEnabled(effectiveEnabled);
  }
  syncAudioUI();
}

function toggleSound(explicit) {
  const currentEffective = isEffectiveSoundEnabled();
  const next = typeof explicit === 'boolean' ? explicit : !currentEffective;
  if (!next) {
    oakRainWindAudioOverlay = false;
    oakRainWindRainOverride = false;
    oakRainWindWindOverride = false;
  }
  settings.soundEnabled = next;
  syncEffectiveAudio();
  saveSettings(settings);
}

function handleOakRainWindSound(enabled) {
  oakRainWindActive = Boolean(enabled);
  oakRainWindAudioOverlay = oakRainWindActive;
  oakRainWindRainOverride = oakRainWindActive;
  oakRainWindWindOverride = oakRainWindActive;
  syncEffectiveAudio();
}

els.soundBtn.addEventListener('click', () => toggleSound());
els.optSoundEnabled.addEventListener('click', () => toggleSound());

const bindVol = (el, track) => {
  el.addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    settings.volumes[track] = val;
    if (!isEffectiveSoundEnabled() && val > 0.05) {
      settings.soundEnabled = true;
    }
    if (track === 'rain') {
      oakRainWindRainOverride = false;
      syncEffectiveAudio();
    } else if (track === 'wind') {
      oakRainWindWindOverride = false;
      syncEffectiveAudio();
    } else {
      audio.setTrackVolume(track, val);
      syncEffectiveAudio();
    }
    saveSettings(settings);
  });
};
bindVol(els.volWind, 'wind');
bindVol(els.volGuqin, 'guqin');
bindVol(els.volRain, 'rain');
bindVol(els.volBell, 'bell');

// Theme & Auto-Night
els.themeButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const picked = btn.getAttribute('data-theme-pick');
    settings.theme = picked;
    if (picked !== 'ink') settings.dayTheme = picked;
    if (settings.autoNight) settings.autoNight = false;
    syncTheme();
    saveSettings(settings);
  });
});

els.optAutoNight.addEventListener('click', () => {
  settings.autoNight = !settings.autoNight;
  if (settings.autoNight && settings.theme === 'ink') {
    settings.theme = settings.dayTheme || 'xuan';
  }
  syncTheme();
  saveSettings(settings);
});

colorSchemeMedia?.addEventListener?.('change', () => {
  if (settings.autoNight) syncTheme();
});

// Unified BYOK config bindings
let byokOpToken = 0;

function commitByokInputs(explicitSave = false) {
  byokOpToken += 1;
  const d = getDraftByok();
  const nextSettings = {
    ...settings,
    apiBaseUrl: d.apiBaseUrl ? normalizeBaseUrl(d.apiBaseUrl) : '',
    apiKey: d.apiKey,
    apiModel: d.apiModel
  };
  const saved = saveSettings(nextSettings);
  if (!saved) {
    setByokStatus('本地存储空间不足或被禁用，未能保存当前配置', 'err');
    return false;
  }
  settings.apiBaseUrl = nextSettings.apiBaseUrl;
  settings.apiKey = nextSettings.apiKey;
  settings.apiModel = nextSettings.apiModel;
  els.byokBaseUrl.value = settings.apiBaseUrl;
  syncProviderPresetHighlight();
  syncByokDirtyState();
  if (isLlmConfigured(settings)) {
    setByokStatus(
      explicitSave
        ? `已落定保存：三境将优先调用 ${settings.apiModel}`
        : `状态：三境已启用模型 ${settings.apiModel}`,
      explicitSave ? 'ok' : 'neutral'
    );
  } else {
    setByokStatus(
      explicitSave
        ? '已落定保存：当前使用纯本地诗意算法（三境完整可用）'
        : '状态：纯本地诗意算法运行中（三境完整可用）',
      explicitSave ? 'ok' : 'neutral'
    );
  }
  return true;
}

els.byokBaseUrl.addEventListener('input', () => {
  syncProviderPresetHighlight();
  syncByokDirtyState();
});
els.byokApiKey.addEventListener('input', syncByokDirtyState);
els.byokModel.addEventListener('input', syncByokDirtyState);

els.saveByokBtn.addEventListener('click', () => {
  commitByokInputs(true);
});

els.testByokBtn.addEventListener('click', async () => {
  const token = ++byokOpToken;
  const draft = getDraftByok();
  els.testByokBtn.disabled = true;
  els.testByokBtn.textContent = '试墨中…';
  setByokStatus('正在试墨测通…');
  try {
    const res = await testLlmConnection(draft);
    if (token !== byokOpToken) return;
    const suffix = res.ok && !els.byokDirtyHint.classList.contains('hidden') ? '（请点「落定保存」生效）' : '';
    setByokStatus(`${res.message}${suffix}`, res.ok ? 'ok' : 'err');
  } finally {
    els.testByokBtn.disabled = false;
    els.testByokBtn.textContent = '试墨测通';
  }
});

els.providerButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    byokOpToken += 1;
    const key = btn.getAttribute('data-provider');
    const preset = PROVIDER_PRESETS[key];
    if (!preset) return;
    els.byokBaseUrl.value = preset.baseUrl;
    els.byokModel.value = preset.model;
    if (!preset.requiresKey) {
      els.byokApiKey.value = '';
    }
    syncProviderPresetHighlight();
    syncByokDirtyState();
    setByokStatus(`${preset.hint}（填完请点「落定保存」）`);
  });
});

els.clearByokBtn.addEventListener('click', () => {
  byokOpToken += 1;
  els.byokBaseUrl.value = '';
  els.byokApiKey.value = '';
  els.byokModel.value = '';
  els.byokModelList.replaceChildren();
  if (commitByokInputs(true)) {
    setByokStatus('已恢复纯本地诗意算法，无需外部模型亦可完整体验三境', 'ok');
  }
});

els.fetchModelsBtn.addEventListener('click', async () => {
  const token = ++byokOpToken;
  const draft = getDraftByok();
  setByokStatus('正在加载模型列表…');
  try {
    const ids = await fetchAvailableModels(draft);
    if (token !== byokOpToken) return;
    const frag = document.createDocumentFragment();
    for (const id of ids) {
      const opt = document.createElement('option');
      opt.value = id;
      frag.appendChild(opt);
    }
    els.byokModelList.replaceChildren(frag);
    if (ids.length && !els.byokModel.value.trim()) {
      els.byokModel.value = ids[0];
    }
    syncByokDirtyState();
    setByokStatus(
      ids.length ? `已加载 ${ids.length} 个模型，可在模型名称输入框中选用后点「落定保存」` : '接口返回为空，请手动填写模型名',
      ids.length ? 'ok' : 'neutral'
    );
  } catch (err) {
    if (token !== byokOpToken) return;
    setByokStatus(`加载失败：${err?.message || '请检查地址或跨域配置'}`, 'err');
  }
});

// Global Debug Mode (hidden by default; 5 taps on 「设 置」 or ?debug=1 reveals)
let debugPanelUnlocked =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('debug') === '1';

if (debugPanelUnlocked) {
  els.debugSection?.classList.remove('hidden');
} else if (settings.debugMode) {
  // Keep production clean unless explicitly unlocked
  settings.debugMode = false;
  saveSettings(settings);
}

let titleTapTimestamps = [];
els.settingsTitle?.addEventListener('click', () => {
  const now = Date.now();
  titleTapTimestamps = titleTapTimestamps.filter((ts) => now - ts < 2500);
  titleTapTimestamps.push(now);
  if (titleTapTimestamps.length >= 5) {
    titleTapTimestamps = [];
    debugPanelUnlocked = !debugPanelUnlocked;
    els.debugSection?.classList.toggle('hidden', !debugPanelUnlocked);
    if (!debugPanelUnlocked && settings.debugMode) {
      settings.debugMode = false;
      setSwitchChecked(els.optDebugMode, false);
      saveSettings(settings);
      realms.lethe.onSettingsChanged();
      realms.oak.onSettingsChanged();
    }
    setByokStatus(debugPanelUnlocked ? '已唤出开发者「时辰试炼」面板' : '已收起「时辰试炼」面板');
  }
});

els.optDebugMode.addEventListener('click', () => {
  settings.debugMode = !settings.debugMode;
  if (settings.debugMode && !settings.debugStartedAt) {
    settings.debugStartedAt = Date.now();
  }
  setSwitchChecked(els.optDebugMode, settings.debugMode);
  saveSettings(settings);
  realms.lethe.onSettingsChanged();
  realms.oak.onSettingsChanged();
});

els.debugFastForwardBtn.addEventListener('click', () => {
  if (!settings.debugMode) {
    settings.debugMode = true;
    settings.debugStartedAt = Date.now();
    setSwitchChecked(els.optDebugMode, true);
  }
  settings.debugTimeOffsetMs = (settings.debugTimeOffsetMs || 0) + 3 * 60 * 1000;
  saveSettings(settings);
  realms.lethe.fastForwardWeathering();
  setByokStatus('忘境已快进三日风化周期（可在「忘 · 过往」查看）');
});

els.debugDebateBtn.addEventListener('click', () => {
  commitByokInputs();
  if (activeRealmId !== 'oak') switchRealm('oak');
  setDrawerOpen(false);
  realms.oak.triggerDebateNow();
});

// Reseed Oak (two-step confirmation)
let awaitingReseed = false;
let reseedTimer = null;
els.reseedOakBtn.addEventListener('click', () => {
  if (!awaitingReseed) {
    awaitingReseed = true;
    els.reseedOakBtn.textContent = '再点一次确认新植';
    reseedTimer = setTimeout(() => {
      awaitingReseed = false;
      els.reseedOakBtn.textContent = '新植一株散木';
    }, 3500);
    return;
  }
  clearTimeout(reseedTimer);
  awaitingReseed = false;
  els.reseedOakBtn.textContent = '新植一株散木';
  if (activeRealmId !== 'oak') switchRealm('oak');
  realms.oak.reseed();
  setDrawerOpen(false);
});

// Drawer & Escape key
els.settingsBtn.addEventListener('click', () => setDrawerOpen(true));
els.closeSettingsBtn.addEventListener('click', () => setDrawerOpen(false));
els.settingsBackdrop.addEventListener('click', () => setDrawerOpen(false));

document.addEventListener('pointerup', (e) => {
  const btn = e.target instanceof Element ? e.target.closest('button') : null;
  if (btn) {
    requestAnimationFrame(() => btn.blur());
  }
});

window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (els.settingsDrawer.classList.contains('open')) {
    setDrawerOpen(false);
    return;
  }
  realms[activeRealmId]?.handleEscape?.();
});

window.addEventListener('resize', () => {
  realms.oak.onResize();
  realms.dazun.onResize();
});

document.addEventListener('visibilitychange', () => {
  realms[activeRealmId]?.onVisibilityChange?.(document.hidden);
});

// Bootstrap
syncTheme();
syncAudioUI();
syncSettingsInputs();
switchRealm(settings.lastRealm || 'oak');
