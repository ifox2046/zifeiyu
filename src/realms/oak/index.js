import { loadOakState, saveOakState, createDefaultOakState } from '../../core/storage.js';
import { getThemeMeta } from '../../core/theme.js';
import { exportOakPostcard } from '../../core/export.js';
import { createDialogFocusController } from '../../core/focus.js';
import { buildTreeGeometry, addExtraGnarlBranch, applyOfflineGrowth, resolveTagPositions } from './tree.js';
import { renderOakScene } from './renderer.js';
import { OakEcologyEngine, formatOfflineGrowthPhenology, getShichen } from './ecology.js';
import {
  UTILITY_VERDICTS,
  AXE_RESPONSES,
  PRESET_BURDENS,
  BURDEN_RESPONSES,
  ANTI_DISTURBANCE_WHISPERS,
  RAIN_WIND_ENTER_WHISPERS,
  RAIN_WIND_EXIT_WHISPERS,
  CROSS_REALM_WHISPERS
} from './dialogues.js';

export class AntiDisturbanceController {
  constructor({ windowMs = 10_000, maxClicks = 5, sleepMs = 30_000 } = {}) {
    this.windowMs = windowMs;
    this.maxClicks = maxClicks;
    this.sleepMs = sleepMs;
    this.timestamps = [];
    this.sleepingUntil = 0;
  }

  isSleeping(now = Date.now()) {
    return now < this.sleepingUntil;
  }

  getRemainingMs(now = Date.now()) {
    return Math.max(0, this.sleepingUntil - now);
  }

  recordInteraction(now = Date.now()) {
    if (this.isSleeping(now)) {
      return { blocked: true, triggered: false, remainingMs: this.getRemainingMs(now) };
    }
    const cutoff = now - this.windowMs;
    this.timestamps = this.timestamps.filter((ts) => ts >= cutoff);
    this.timestamps.push(now);

    if (this.timestamps.length > this.maxClicks) {
      this.timestamps = [];
      this.sleepingUntil = now + this.sleepMs;
      return { blocked: true, triggered: true, remainingMs: this.sleepMs };
    }
    return { blocked: false, triggered: false, remainingMs: 0 };
  }

  reset() {
    this.timestamps = [];
    this.sleepingUntil = 0;
  }
}

function formatDuration(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function formatRestSummary(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  if (mins < 1) return `${Math.floor(totalSeconds)} 秒`;
  if (mins < 60) return `${mins} 分`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem ? `${hrs} 时 ${rem} 分` : `${hrs} 时`;
}

/**
 * Realm 2: 栖（电子栎树）controller.
 */
export function createOakRealm({ container, getSettings, getEffectiveTheme, bus, audio, onRestChange, onRainWindChange, onStatusChange }) {
  let treeState = loadOakState();
  const offlineGrowth = applyOfflineGrowth(treeState, Date.now());
  saveOakState(treeState);

  let active = false;
  let firstActivate = true;
  let activationEpoch = 0;
  let whisperTimer = null;
  let crossWhisperTimers = [];
  let sleepWakeTimer = null;
  const reducedMotionMedia = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  const rt = {
    width: 0,
    height: 0,
    dpr: 1,
    time: 0,
    windStrength: 0.45,
    windTarget: 0.45,
    restMode: false,
    restSeconds: 0,
    restTimerId: null,
    verdictIdx: 0,
    axeIdx: 0,
    rainEnterIdx: 0,
    rainExitIdx: 0,
    rainWindMode: false,
    rainVisualLevel: 0,
    geometry: null,
    leaves: [],
    fireflies: [],
    ripples: [],
    rainDrops: [],
    rainRipples: [],
    measureEffect: null,
    axeEffect: null,
    sproutBlooms: [],
    smoothGrowth: null,
    sleepDimAlpha: 0,
    rafId: null,
    lastFrameMs: 0,
    latestWhisper: null
  };

  const antiDisturbance = new AntiDisturbanceController({
    windowMs: 10_000,
    maxClicks: 5,
    sleepMs: 30_000
  });

  container.innerHTML = `
    <div class="oak-shell">
      <div class="oak-canvas-wrap">
        <canvas id="oak-canvas" class="full-canvas"></canvas>
      </div>

      <!-- Left-Top Vermilion Seal (houses hidden stats & Zhuangzi lore) -->
      <div class="oak-seal-anchor ui-fade">
        <button id="oak-seal-btn" class="seal-btn" type="button" title="观「散木之荫」寿元与《庄子·人间世》原文">
          <span>散</span><span>木</span><span>之</span><span>荫</span>
        </button>
      </div>

      <!-- Frameless Ink Whisper Stream -->
      <div id="oak-whisper-stream" class="whisper-stream" role="status" aria-live="polite">
        <div id="oak-whisper-speaker" class="whisper-speaker"></div>
        <div id="oak-whisper-quote" class="whisper-quote"></div>
        <div id="oak-whisper-sub" class="whisper-sub"></div>
      </div>

      <!-- Sleep Indicator -->
      <div id="oak-sleep-pill" class="sleep-pill" aria-live="polite">
        <span class="sleep-dot"></span>
        <span>古栎闭目休眠中</span>
      </div>

      <!-- Rest Mode Counter -->
      <div id="oak-rest-banner" class="rest-banner">
        <span>已虚度光阴 <strong id="oak-wasted-time" class="font-mono-meta">00:00</strong></span>
        <button id="oak-exit-rest-btn" class="rest-exit-btn" type="button">起身</button>
      </div>

      <!-- Minimal Bottom Action Bar (Zero Emojis, Flat Paper Craft) -->
      <div class="oak-bottom-dock ui-fade">
        <div class="action-bar" role="toolbar" aria-label="古栎交互">
          <button id="oak-btn-measure" class="action-btn" type="button">匠石量材</button>
          <button id="oak-btn-axe" class="action-btn" type="button">试以斧斤</button>
          <button id="oak-btn-burden" class="action-btn primary-seal" type="button">执念挂签</button>
          <button id="oak-btn-wind" class="action-btn" type="button" aria-pressed="false" title="开启或收起微雨听风意境">微雨听风</button>
          <button id="oak-btn-rest" class="action-btn" type="button">树下小憩</button>
          <button id="oak-btn-export" class="action-btn" type="button" title="拓印 3:4 水墨明信片 PNG">拓印</button>
        </div>
        <div class="hint-caption">轻触树冠可生歪枝 · 切莫频频催扰 · 点左上朱印观散木寿元</div>
      </div>

      <!-- Preset Burden Modal (Zero Input Box!) -->
      <div id="oak-burden-modal" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="oak-burden-title">
        <div class="modal-card">
          <div class="modal-header">
            <h2 id="oak-burden-title" class="modal-title">执念挂签</h2>
            <button class="text-close-btn" type="button" data-oak-close="oak-burden-modal">合卷</button>
          </div>
          <p class="modal-desc">
            挑一枚“必须有用”的预设执念轻悬枝头。它不求解决，只随微风渐淡，终化落叶归土。
          </p>
          <div id="oak-preset-chips" class="preset-chips"></div>
          <div class="modal-actions">
            <button type="button" class="paper-btn" data-oak-close="oak-burden-modal">且罢</button>
          </div>
        </div>
      </div>

      <!-- Seal Details & Zhuangzi Lore Modal -->
      <div id="oak-lore-modal" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="oak-lore-title">
        <div class="modal-card modal-card-wide">
          <div class="modal-header">
            <h2 id="oak-lore-title" class="modal-title">散木之荫 · 栎社树志</h2>
            <button class="text-close-btn" type="button" data-oak-close="oak-lore-modal">合卷</button>
          </div>
          <div class="seal-stats-grid">
            <div class="seal-stat">
              <span class="seal-stat-label">世俗有用度</span>
              <span id="oak-stat-utility" class="seal-stat-value useless">0%（不材）</span>
            </div>
            <div class="seal-stat">
              <span class="seal-stat-label">免斧斤寿元</span>
              <span id="oak-stat-years" class="seal-stat-value">1,280 岁</span>
            </div>
            <div class="seal-stat">
              <span class="seal-stat-label">树荫广度</span>
              <span id="oak-stat-shade" class="seal-stat-value">320 顷</span>
            </div>
            <div class="seal-stat">
              <span class="seal-stat-label">累计虚度</span>
              <span id="oak-stat-rest" class="seal-stat-value">0 秒</span>
            </div>
          </div>
          <div class="zhuangzi-passage">
            匠石之齐，至于曲辕，见栎社树。其大蔽数千牛，絜之百围，其高临山，十仞而后有枝，其可以为舟者旁十数。观者如市，匠伯不顾，遂行不辍。<br><br>
            曰：“已矣，勿言之矣！散木也，以为舟则沉，以为棺椁则速腐，以为器则速毁，以为门户则液樠，以为柱则蠹。是不材之木也，无所可用，故能若是之寿。”
          </div>
          <div class="modal-actions modal-actions-split">
            <span id="oak-stat-seed" class="seed-meta font-mono-meta">木纹 #00000</span>
            <button type="button" class="paper-btn-seal-solid" data-oak-close="oak-lore-modal">且坐树荫下</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const canvas = container.querySelector('#oak-canvas');
  const ctx = canvas.getContext('2d');
  const els = {
    dock: container.querySelector('.oak-bottom-dock'),
    sealBtn: container.querySelector('#oak-seal-btn'),
    whisperStream: container.querySelector('#oak-whisper-stream'),
    whisperSpeaker: container.querySelector('#oak-whisper-speaker'),
    whisperQuote: container.querySelector('#oak-whisper-quote'),
    whisperSub: container.querySelector('#oak-whisper-sub'),
    wastedTime: container.querySelector('#oak-wasted-time'),
    exitRestBtn: container.querySelector('#oak-exit-rest-btn'),
    btnMeasure: container.querySelector('#oak-btn-measure'),
    btnAxe: container.querySelector('#oak-btn-axe'),
    btnBurden: container.querySelector('#oak-btn-burden'),
    btnWind: container.querySelector('#oak-btn-wind'),
    btnRest: container.querySelector('#oak-btn-rest'),
    btnExport: container.querySelector('#oak-btn-export'),
    presetChips: container.querySelector('#oak-preset-chips'),
    statUtility: container.querySelector('#oak-stat-utility'),
    statYears: container.querySelector('#oak-stat-years'),
    statShade: container.querySelector('#oak-stat-shade'),
    statRest: container.querySelector('#oak-stat-rest'),
    statSeed: container.querySelector('#oak-stat-seed')
  };

  function showWhisper({ speaker = '', quote = '', sub = '', durationMs = 4700 }) {
    clearTimeout(whisperTimer);
    els.whisperSpeaker.textContent = speaker;
    els.whisperQuote.textContent = quote;
    els.whisperSub.textContent = sub;
    els.whisperStream.classList.add('visible');
    whisperTimer = setTimeout(() => {
      els.whisperStream.classList.remove('visible');
    }, durationMs);
  }

  function syncStats() {
    els.statUtility.textContent = treeState.gnarlLevel > 3 ? '0%（大散木）' : '0%（不材）';
    els.statYears.textContent = `${treeState.years.toLocaleString('zh-CN')} 岁`;
    els.statShade.textContent = `${treeState.shade.toLocaleString('zh-CN')} 顷`;
    els.statRest.textContent = formatRestSummary(treeState.totalRestSeconds || 0);
    els.statSeed.textContent = `木纹 #${treeState.seed} · 已卸 ${treeState.burdensCount} 念`;
  }

  function persistTree() {
    treeState.lastVisitAt = Date.now();
    saveOakState(treeState);
    syncStats();
  }

  function spawnLeaves(x, y, count, inkLeaf = false) {
    for (let i = 0; i < count; i++) {
      rt.leaves.push({
        x: x + (Math.random() - 0.5) * 56,
        y: y + (Math.random() - 0.5) * 34,
        vx: (Math.random() - 0.3) * 0.9 + rt.windStrength * 0.85,
        vy: 0.45 + Math.random() * 0.78,
        size: 4 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.05,
        alpha: 0.78 + Math.random() * 0.22,
        swayPhase: Math.random() * Math.PI * 2,
        inkLeaf
      });
    }
    if (rt.leaves.length > 110) rt.leaves.splice(0, rt.leaves.length - 110);
  }

  function shakeCanopyLeaves(burstCount = 18, inkLeaf = false) {
    const clusters = rt.geometry?.canopyClusters;
    if (!clusters?.length) return;
    for (let i = 0; i < burstCount; i++) {
      const c = clusters[Math.floor(Math.random() * clusters.length)];
      spawnLeaves(c.x, c.y, 1, inkLeaf);
    }
  }

  function initFireflies() {
    rt.fireflies = Array.from({ length: 24 }, () => ({
      x: Math.random() * rt.width,
      y: rt.height * (0.18 + Math.random() * 0.65),
      r: 1.4 + Math.random() * 2.2,
      phase: Math.random() * Math.PI * 2,
      speed: 0.25 + Math.random() * 0.45
    }));
  }

  function computeSafeGroundRatio() {
    const defaultRatio = 0.84;
    if (!rt.width || !rt.height) return defaultRatio;
    const dockRect = els.dock?.getBoundingClientRect?.();
    if (!dockRect || dockRect.height <= 0 || dockRect.top <= 0) {
      return rt.width < 640 ? 0.75 : defaultRatio;
    }
    const approxScale = Math.min(rt.width, rt.height) / 680;
    // Leave generous breathing room below groundY for sprawling roots (up to ~38*scale) + seated traveler
    const rootClearance = Math.round(38 * approxScale + 20);
    const safeGroundY = Math.min(rt.height * defaultRatio, dockRect.top - rootClearance);
    return Math.max(0.58, Math.min(defaultRatio, safeGroundY / rt.height));
  }

  function rebuildGeometry() {
    if (!rt.width || !rt.height) return;
    rt.geometry = buildTreeGeometry(treeState, {
      width: rt.width,
      height: rt.height,
      groundRatio: computeSafeGroundRatio()
    });
  }

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    rt.width = Math.max(320, rect.width);
    rt.height = Math.max(320, rect.height);
    rt.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(rt.width * rt.dpr);
    canvas.height = Math.floor(rt.height * rt.dpr);
    ctx.setTransform(rt.dpr, 0, 0, rt.dpr, 0, 0);
    rebuildGeometry();
    initFireflies();
  }

  const modalFocusMap = {
    'oak-burden-modal': createDialogFocusController(container.querySelector('#oak-burden-modal .modal-card')),
    'oak-lore-modal': createDialogFocusController(container.querySelector('#oak-lore-modal .modal-card'))
  };

  function openModal(id) {
    container.querySelector(`#${id}`)?.classList.add('open');
    modalFocusMap[id]?.activate();
  }

  function closeModal(id) {
    const el = container.querySelector(`#${id}`);
    if (!el || !el.classList.contains('open')) return;
    el.classList.remove('open');
    modalFocusMap[id]?.deactivate();
  }

  function closeAllModals() {
    closeModal('oak-burden-modal');
    closeModal('oak-lore-modal');
  }

  function triggerSleepCooldown() {
    document.body.classList.add('sleep-mode');
    rt.windTarget = 2.8;
    if (!reducedMotionMedia?.matches) shakeCanopyLeaves(24);
    ecology.stopPlayback();
    syncRainWindButton();

    const msg = ANTI_DISTURBANCE_WHISPERS[Math.floor(Math.random() * ANTI_DISTURBANCE_WHISPERS.length)];
    rt.latestWhisper = { type: 'single', quote: msg, sub: '' };
    showWhisper({ quote: msg, durationMs: 5200 });

    clearTimeout(sleepWakeTimer);
    sleepWakeTimer = setTimeout(() => {
      document.body.classList.remove('sleep-mode');
      sleepWakeTimer = null;
      syncRainWindButton();
    }, antiDisturbance.sleepMs + 120);
  }

  function checkDisturbance() {
    const res = antiDisturbance.recordInteraction(Date.now());
    if (res.triggered) {
      triggerSleepCooldown();
      return false;
    }
    return !res.blocked;
  }

  function setRestMode(next) {
    rt.restMode = Boolean(next);
    document.body.classList.toggle('rest-mode', rt.restMode);
    onRestChange(rt.restMode);

    if (rt.restTimerId) {
      clearInterval(rt.restTimerId);
      rt.restTimerId = null;
    }

    if (rt.restMode) {
      rt.restSeconds = 0;
      els.wastedTime.textContent = '00:00';
      const quote = '「无何有之乡，广莫之野，彷徨乎无为其侧，逍遥乎寝卧其下。」';
      const sub = '此刻无需做任何有用之事，只管在树荫里虚度光阴。';
      rt.latestWhisper = { type: 'single', quote, sub };
      showWhisper({ quote, sub, durationMs: 5400 });
      audio.playGuqinNote(2);

      rt.restTimerId = setInterval(() => {
        rt.restSeconds += 1;
        treeState.totalRestSeconds = (treeState.totalRestSeconds || 0) + 1;
        els.wastedTime.textContent = formatDuration(rt.restSeconds);
        if (rt.restSeconds % 10 === 0) {
          treeState.years += 5;
          treeState.shade += 2;
          persistTree();
        }
      }, 1000);
    } else {
      persistTree();
      const quote = '起身拍去衣上落叶。';
      const sub = `方才已安然虚度 ${formatDuration(rt.restSeconds)}。`;
      rt.latestWhisper = { type: 'single', quote, sub };
      showWhisper({ quote, sub, durationMs: 4200 });
    }
  }

  function hangBurden(label) {
    const outer = rt.geometry.branches.filter((b) => !b.isRoot && b.depth >= 2);
    // Spread charms cleanly alternating left & right across the 8 painted Song-oak boughs
    const usedAnchors = new Set(treeState.hangingTags.map((t) => (typeof t.branchIndex === 'number' ? t.branchIndex % 8 : -1)));
    const freeAnchors = [0, 1, 2, 3, 4, 5, 6, 7].filter((idx) => !usedAnchors.has(idx));
    const branchIndex = freeAnchors.length ? freeAnchors[0] : treeState.burdensCount % 8;
    const now = Date.now();

    treeState.hangingTags.push({
      id: `tag_${now}_${Math.random().toString(36).slice(2, 6)}`,
      text: label,
      branchIndex,
      createdAt: now,
      ttlMs: 115_000 + Math.floor(Math.random() * 45_000),
      phase: Math.random() * Math.PI * 2
    });
    if (treeState.hangingTags.length > 7) treeState.hangingTags.shift();

    treeState.burdensCount += 1;
    treeState.years += 25;
    treeState.shade += 10;
    rt.windTarget = 1.45;
    persistTree();

    const chosen = outer[branchIndex];
    if (chosen) spawnLeaves(chosen.x2, chosen.y2, 8);
    audio.playGuqinNote(4);

    const sub = BURDEN_RESPONSES[treeState.burdensCount % BURDEN_RESPONSES.length];
    const quote = `「${label}」已轻悬枝头`;
    rt.latestWhisper = { type: 'single', quote, sub };
    showWhisper({ quote, sub, durationMs: 4600 });
  }

  function clearCrossWhisperTimers() {
    for (const id of crossWhisperTimers) clearTimeout(id);
    crossWhisperTimers = [];
  }

  /**
   * Consume queued cross-realm poetic events whenever user enters Oak (栖).
   * Never swallows Dazun whispers when Lethe's note_dissolved is also queued:
   * Lethe plays first, and Dazun is consumed & played right after (or preserved in queue if user leaves early).
   */
  function consumeCrossRealmLinkages() {
    const epoch = activationEpoch;
    const dissolvedEvents = bus.consumeCrossEvents(['note_dissolved']);
    const hasDissolved = dissolvedEvents.length > 0;
    const dazunTypes = ['gourd_shattered', 'gourd_floated', 'gourd_drifted_away'];

    const playDazunLinkage = () => {
      if (!active || activationEpoch !== epoch) return false;
      const dazunEvents = bus.consumeCrossEvents(dazunTypes);
      if (!dazunEvents.length) return false;
      const driftedEvent = [...dazunEvents].reverse().find((e) => e.type === 'gourd_drifted_away');
      const lastDazun =
        driftedEvent ||
        [...dazunEvents].reverse().find((e) => e.type === 'gourd_shattered' || e.type === 'gourd_floated');
      const quote = lastDazun ? CROSS_REALM_WHISPERS[lastDazun.type] : '';
      if (!quote) return false;
      rt.latestWhisper = { type: 'single', quote, sub: '' };
      showWhisper({ quote, durationMs: 5600 });
      return true;
    };

    if (hasDissolved) {
      // Linkage #1: 落叶归根 (忘 → 栖)
      treeState.years += 18;
      treeState.shade += 6;
      rt.windTarget = 1.6;
      persistTree();
      shakeCanopyLeaves(18, true);
      const quote = CROSS_REALM_WHISPERS.note_dissolved;
      rt.latestWhisper = { type: 'single', quote, sub: '' };
      crossWhisperTimers.push(
        setTimeout(() => {
          if (active && activationEpoch === epoch) {
            showWhisper({ quote, durationMs: 5200 });
          }
        }, 450)
      );

      // If Dazun events are also queued, keep them in storage until Lethe's whisper finishes, then consume & play
      const hasQueuedDazun = bus.peekCrossEvents().some((e) => dazunTypes.includes(e.type));
      if (hasQueuedDazun) {
        crossWhisperTimers.push(
          setTimeout(() => {
            playDazunLinkage();
          }, 6100)
        );
      }
      return true;
    }

    const hasQueuedDazun = bus.peekCrossEvents().some((e) => dazunTypes.includes(e.type));
    if (hasQueuedDazun) {
      crossWhisperTimers.push(
        setTimeout(() => {
          playDazunLinkage();
        }, 550)
      );
      return true;
    }

    return false;
  }

  function getEffectiveRainLevel() {
    const s = getSettings();
    const soundRain = s.soundEnabled ? s.volumes.rain : 0;
    return Math.max(rt.rainWindMode ? 0.68 : 0, soundRain);
  }

  function syncRainWindButton() {
    const sleeping = antiDisturbance.isSleeping(Date.now());
    els.btnWind.classList.toggle('is-active', rt.rainWindMode);
    els.btnWind.setAttribute('aria-pressed', String(rt.rainWindMode));
    // During sleep cooldown, still allow stopping active rain/wind while disabling fresh start
    els.btnWind.disabled = sleeping && !rt.rainWindMode;
    els.btnWind.title = rt.rainWindMode ? '再次点击雨歇归晴' : '开启微雨听风意境';
  }

  function setRainWindMode(next) {
    const target = Boolean(next);
    if (rt.rainWindMode === target) return;
    rt.rainWindMode = target;
    syncRainWindButton();
    onRainWindChange?.(rt.rainWindMode);

    if (rt.rainWindMode) {
      rt.windTarget = 2.35;
      if (!reducedMotionMedia?.matches) shakeCanopyLeaves(14);
      audio.playGuqinNote(5);
      const w = RAIN_WIND_ENTER_WHISPERS[rt.rainEnterIdx % RAIN_WIND_ENTER_WHISPERS.length];
      rt.rainEnterIdx += 1;
      rt.latestWhisper = { type: 'single', quote: w.quote, sub: w.sub };
      showWhisper({ quote: w.quote, sub: w.sub, durationMs: 4800 });
    } else {
      rt.windTarget = 0.72;
      audio.playGuqinNote(2);
      const w = RAIN_WIND_EXIT_WHISPERS[rt.rainExitIdx % RAIN_WIND_EXIT_WHISPERS.length];
      rt.rainExitIdx += 1;
      rt.latestWhisper = { type: 'single', quote: w.quote, sub: w.sub };
      showWhisper({ quote: w.quote, sub: w.sub, durationMs: 4400 });
    }
  }

  const ecology = new OakEcologyEngine({
    getSettings,
    getThemeId: getEffectiveTheme,
    getThemeLabel: () => getThemeMeta(getEffectiveTheme()).label,
    getRainLevel: getEffectiveRainLevel,
    isSleeping: () => antiDisturbance.isSleeping(Date.now()),
    onPhenology(line) {
      if (!active) return;
      rt.latestWhisper = { type: 'single', quote: line, sub: '' };
      showWhisper({ quote: line, durationMs: 5200 });
    },
    onDebateLine(line, idx, allLines) {
      if (!active) return;
      rt.latestWhisper = { type: 'debate', lines: allLines };
      showWhisper({ speaker: line.speaker, quote: line.text, durationMs: 4700 });
      if (idx === 0) audio.playGuqinNote();
    },
    onStatusChange
  });

  // Populate preset burden chips
  for (const label of PRESET_BURDENS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.textContent = label;
    btn.addEventListener('click', () => {
      hangBurden(label);
      closeModal('oak-burden-modal');
    });
    els.presetChips.appendChild(btn);
  }

  // Recompute tree ground line if mobile action bar wraps or changes height after font load
  if (typeof ResizeObserver !== 'undefined' && els.dock) {
    let lastDockHeight = 0;
    const dockObserver = new ResizeObserver((entries) => {
      const h = entries[0]?.contentRect?.height || 0;
      if (Math.abs(h - lastDockHeight) > 1) {
        lastDockHeight = h;
        if (active && rt.width && rt.height) {
          rebuildGeometry();
        }
      }
    });
    dockObserver.observe(els.dock);
  }

  // Event bindings
  els.sealBtn.addEventListener('click', () => {
    syncStats();
    openModal('oak-lore-modal');
  });

  els.btnMeasure.addEventListener('click', () => {
    if (!checkDisturbance()) return;
    const v = UTILITY_VERDICTS[rt.verdictIdx % UTILITY_VERDICTS.length];
    rt.verdictIdx += 1;
    treeState.gnarlLevel += 1;
    treeState.years += 60;
    treeState.shade += 18;
    const tip = addExtraGnarlBranch(treeState, rt.geometry);
    rebuildGeometry();
    rt.windTarget = 1.35;
    rt.measureEffect = { startedAt: Date.now(), durationMs: 2200, verdict: v.quote };
    shakeCanopyLeaves(10);
    spawnLeaves(tip.x, tip.y, 6);
    persistTree();
    audio.playGuqinNote(1);
    rt.latestWhisper = { type: 'single', quote: v.quote, sub: v.sub };
    showWhisper({ quote: v.quote, sub: v.sub, durationMs: 4800 });
  });

  els.btnAxe.addEventListener('click', () => {
    if (!checkDisturbance()) return;
    treeState.gnarlLevel += 1;
    treeState.years += 100;
    treeState.shade += 24;
    rt.windTarget = 2.35;
    const tip = addExtraGnarlBranch(treeState, rt.geometry);
    rebuildGeometry();
    const nowMs = Date.now();
    rt.axeEffect = { startedAt: nowMs, durationMs: 1750, strikeIndex: treeState.gnarlLevel };
    rt.sproutBlooms.push({
      slotIndex: treeState.gnarlLevel,
      startedAt: nowMs,
      durationMs: 1200
    });
    if (rt.sproutBlooms.length > 8) rt.sproutBlooms.shift();
    shakeCanopyLeaves(16);
    spawnLeaves(tip.x, tip.y, 10);
    persistTree();
    audio.playGuqinNote(3);
    const resp = AXE_RESPONSES[rt.axeIdx % AXE_RESPONSES.length];
    rt.axeIdx += 1;
    rt.latestWhisper = { type: 'single', quote: resp.quote, sub: resp.sub };
    showWhisper({ quote: resp.quote, sub: resp.sub, durationMs: 4800 });
  });

  els.btnBurden.addEventListener('click', () => openModal('oak-burden-modal'));

  els.btnWind.addEventListener('click', () => {
    if (antiDisturbance.isSleeping(Date.now()) && !rt.rainWindMode) return;
    setRainWindMode(!rt.rainWindMode);
  });

  els.btnRest.addEventListener('click', () => setRestMode(!rt.restMode));
  els.exitRestBtn.addEventListener('click', () => setRestMode(false));

  els.btnExport.addEventListener('click', () => {
    exportOakPostcard({
      treeState,
      themeId: getEffectiveTheme(),
      latestWhisper: rt.latestWhisper,
      shichen: getShichen(),
      rainLevel: getEffectiveRainLevel()
    }).then((ok) => {
      if (ok) {
        showWhisper({ quote: '已拓印一幅散木水墨。', sub: '3:4 竖版明信片已存至本地。', durationMs: 3600 });
      }
    });
  });

  canvas.addEventListener('click', (e) => {
    if (!checkDisturbance()) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    rt.ripples.push({ x, y, r: 6, alpha: 0.55 });
    spawnLeaves(x, y, 6);
    audio.playGuqinNote();

    if (y < rt.height * 0.74) {
      treeState.gnarlLevel += 1;
      treeState.years += 15;
      treeState.shade += 6;
      addExtraGnarlBranch(treeState, rt.geometry, x, y);
      rt.sproutBlooms.push({
        slotIndex: treeState.gnarlLevel,
        targetX: x,
        targetY: y,
        startedAt: Date.now(),
        durationMs: 1100
      });
      if (rt.sproutBlooms.length > 8) rt.sproutBlooms.shift();
      rebuildGeometry();
      rt.smoothGrowth = null;
      persistTree();
    }
  });

  container.querySelectorAll('[data-oak-close]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.getAttribute('data-oak-close')));
  });
  container.querySelectorAll('.modal-backdrop').forEach((bd) => {
    bd.addEventListener('click', (e) => {
      if (e.target === bd && bd.id) closeModal(bd.id);
    });
  });

  function step(dt, now) {
    const sleeping = antiDisturbance.isSleeping(now);
    const reduced = Boolean(reducedMotionMedia?.matches);
    rt.time += dt * (reduced ? 0.08 : sleeping ? 0.35 : 1);

    const windBaseline = rt.rainWindMode ? 1.28 + Math.sin(rt.time * 0.55) * 0.28 : 0.45;
    rt.windStrength += (rt.windTarget - rt.windStrength) * Math.min(1, dt * 2.2);
    if (rt.windTarget > windBaseline) {
      rt.windTarget += (windBaseline - rt.windTarget) * Math.min(1, dt * 0.75);
    } else if (rt.rainWindMode) {
      rt.windTarget = windBaseline;
    }
    audio.updateWind(rt.windStrength);

    rt.sleepDimAlpha += ((sleeping ? 1 : 0) - rt.sleepDimAlpha) * Math.min(1, dt * 2.5);

    const resolved = resolveTagPositions(treeState.hangingTags, rt.geometry);
    const activeTags = [];
    let tagsChanged = false;
    for (let i = treeState.hangingTags.length - 1; i >= 0; i--) {
      const tag = treeState.hangingTags[i];
      const pos = resolved[i];
      if (rt.windStrength > 1.2) {
        tag.createdAt -= dt * 1000 * (rt.windStrength - 1.0) * 1.4;
      }
      const life = 1 - (now - tag.createdAt) / (tag.ttlMs || 145_000);
      if (life <= 0) {
        if (pos) spawnLeaves(pos.x, pos.y + 24, 2);
        treeState.hangingTags.splice(i, 1);
        tagsChanged = true;
      } else {
        activeTags.push({ ...pos, alpha: Math.min(1, life * 1.15) });
      }
    }
    if (tagsChanged) saveOakState(treeState);

    if (!sleeping && !reduced && Math.random() < (0.032 + rt.windStrength * 0.038) * (dt * 60)) {
      const clusters = rt.geometry.canopyClusters;
      if (clusters.length) {
        const c = clusters[Math.floor(Math.random() * clusters.length)];
        spawnLeaves(c.x, c.y, 1);
      }
    }

    const stepMul = dt * 60;
    if (reduced) {
      if (rt.leaves.length) rt.leaves.length = 0;
    } else {
      for (let i = rt.leaves.length - 1; i >= 0; i--) {
        const lf = rt.leaves[i];
        lf.x += (lf.vx + Math.sin(rt.time * 1.8 + lf.swayPhase) * 0.55 + rt.windStrength * 0.45) * stepMul;
        lf.y += lf.vy * stepMul;
        lf.rot += lf.vrot * stepMul;
        if (lf.y > rt.height * 0.88) lf.alpha -= 0.02 * stepMul;
        if (lf.alpha <= 0 || lf.x > rt.width + 40 || lf.x < -40) rt.leaves.splice(i, 1);
      }
    }

    const targetRain = getEffectiveRainLevel();
    rt.rainVisualLevel = reduced
      ? targetRain
      : rt.rainVisualLevel + (targetRain - rt.rainVisualLevel) * Math.min(1, dt * 2.4);
    const desiredDrops = rt.rainVisualLevel > 0.04 ? Math.floor(28 + rt.rainVisualLevel * 72) : 0;
    while (rt.rainDrops.length < desiredDrops) {
      const layer = Math.random() < 0.42 ? 1 : 0;
      rt.rainDrops.push({
        x: Math.random() * (rt.width + 160),
        y: Math.random() * rt.height,
        len: layer ? 16 + Math.random() * 20 : 10 + Math.random() * 14,
        speed: layer ? 9.5 + Math.random() * 5 : 6.5 + Math.random() * 3.5,
        layer
      });
    }
    if (rt.rainDrops.length > desiredDrops) rt.rainDrops.length = desiredDrops;
    const slantFactor = 0.2 + Math.min(0.18, rt.windStrength * 0.065);
    if (!reduced) {
      for (const d of rt.rainDrops) {
        d.x -= d.speed * slantFactor * stepMul;
        d.y += d.speed * stepMul;
        if (d.y > rt.height + 20 || d.x < -30) {
          d.x = Math.random() * (rt.width + 180);
          d.y = -20 - Math.random() * 60;
        }
      }
      if (rt.rainVisualLevel > 0.12 && rt.geometry && Math.random() < (0.06 + rt.rainVisualLevel * 0.12) * stepMul) {
        const gY = rt.geometry.groundY;
        const sc = rt.geometry.scale || 1;
        rt.rainRipples.push({
          x: rt.width * (0.14 + Math.random() * 0.72),
          y: gY + (Math.random() - 0.35) * 42 * sc,
          rx: 2.5,
          maxRx: 14 + Math.random() * 18,
          alpha: 0.72
        });
        if (rt.rainRipples.length > 22) rt.rainRipples.shift();
      }
      for (let i = rt.rainRipples.length - 1; i >= 0; i--) {
        const rr = rt.rainRipples[i];
        rr.rx += 0.48 * stepMul;
        rr.alpha -= 0.024 * stepMul;
        if (rr.alpha <= 0 || rr.rx >= rr.maxRx) rt.rainRipples.splice(i, 1);
      }
    } else if (rt.rainRipples.length) {
      rt.rainRipples.length = 0;
    }

    const themeId = getEffectiveTheme();
    if (!reduced && (themeId === 'ink' || rt.restMode)) {
      for (const f of rt.fireflies) {
        f.x += Math.sin(rt.time * f.speed + f.phase) * 0.35 * stepMul;
        f.y += Math.cos(rt.time * f.speed * 0.8 + f.phase) * 0.25 * stepMul;
      }
    }

    for (let i = rt.ripples.length - 1; i >= 0; i--) {
      const rp = rt.ripples[i];
      rp.r += 1.6 * stepMul;
      rp.alpha -= 0.022 * stepMul;
      if (rp.alpha <= 0) rt.ripples.splice(i, 1);
    }

    const targetGrowth =
      1 +
      Math.min(
        0.22,
        Math.max(0, (treeState.shade - 320) / 1500) + Math.min(0.14, (treeState.gnarlLevel || 0) * 0.018)
      );
    if (rt.smoothGrowth === null || reduced) {
      rt.smoothGrowth = targetGrowth;
    } else {
      rt.smoothGrowth += (targetGrowth - rt.smoothGrowth) * Math.min(1, dt * 3.8);
    }

    if (rt.measureEffect && now - rt.measureEffect.startedAt > rt.measureEffect.durationMs) {
      rt.measureEffect = null;
    }
    if (rt.axeEffect && now - rt.axeEffect.startedAt > rt.axeEffect.durationMs) {
      rt.axeEffect = null;
    }
    if (rt.sproutBlooms.length) {
      rt.sproutBlooms = rt.sproutBlooms.filter((b) => now - b.startedAt <= b.durationMs);
    }

    return activeTags;
  }

  function animate(frameMs) {
    if (!active || document.hidden) {
      rt.rafId = null;
      return;
    }
    const dt = rt.lastFrameMs ? Math.min(0.05, (frameMs - rt.lastFrameMs) / 1000) : 0.016;
    rt.lastFrameMs = frameMs;
    const now = Date.now();
    const activeTags = step(dt, now);

    renderOakScene(ctx, {
      width: rt.width,
      height: rt.height,
      themeId: getEffectiveTheme(),
      geometry: rt.geometry,
      shade: treeState.shade,
      gnarlLevel: treeState.gnarlLevel || 0,
      growthFactor: rt.smoothGrowth ?? 1,
      time: rt.time,
      nowMs: now,
      windStrength: rt.windStrength,
      resolvedTags: activeTags,
      leaves: rt.leaves,
      fireflies: rt.fireflies,
      ripples: rt.ripples,
      rainDrops: rt.rainDrops,
      rainRipples: rt.rainRipples,
      rainLevel: rt.rainVisualLevel,
      measureEffect: rt.measureEffect,
      axeEffect: rt.axeEffect,
      sproutBlooms: rt.sproutBlooms,
      restMode: rt.restMode,
      sleepDimAlpha: rt.sleepDimAlpha,
      reducedMotion: Boolean(reducedMotionMedia?.matches),
      drawSky: true
    });
    rt.rafId = requestAnimationFrame(animate);
  }

  function startLoop() {
    if (rt.rafId !== null) return;
    rt.lastFrameMs = 0;
    rt.rafId = requestAnimationFrame(animate);
  }

  function stopLoop() {
    if (rt.rafId !== null) {
      cancelAnimationFrame(rt.rafId);
      rt.rafId = null;
    }
  }

  return {
    activate() {
      active = true;
      activationEpoch += 1;
      clearCrossWhisperTimers();
      resize();
      syncStats();
      startLoop();
      ecology.start();

      const consumedCross = consumeCrossRealmLinkages();
      if (firstActivate) {
        firstActivate = false;
        if (!consumedCross) {
          const epoch = activationEpoch;
          crossWhisperTimers.push(
            setTimeout(() => {
              if (!active || activationEpoch !== epoch || document.hidden) return;
              const offlineLine = formatOfflineGrowthPhenology(offlineGrowth);
              if (offlineLine) {
                rt.latestWhisper = { type: 'single', quote: offlineLine, sub: '' };
                showWhisper({ quote: offlineLine, durationMs: 5600 });
              } else {
                const quote = '「是不材之木也，无所可用，故能若是之寿。」';
                const sub = '且坐树荫下，无事发生。';
                rt.latestWhisper = { type: 'single', quote, sub };
                showWhisper({ quote, sub, durationMs: 5000 });
              }
            }, 600)
          );
        }
      }
    },
    deactivate() {
      active = false;
      activationEpoch += 1;
      clearCrossWhisperTimers();
      if (rt.restMode) setRestMode(false);
      closeAllModals();
      stopLoop();
      ecology.pause();
      saveOakState({ ...treeState, lastVisitAt: Date.now() });
    },
    onResize() {
      if (active) resize();
    },
    onVisibilityChange(hidden) {
      if (!active) return;
      if (hidden) {
        stopLoop();
        saveOakState({ ...treeState, lastVisitAt: Date.now() });
        ecology.onVisibilityChange(true);
      } else {
        startLoop();
        ecology.onVisibilityChange(false);
      }
    },
    onSettingsChanged() {
      ecology.reschedule();
    },
    triggerDebateNow() {
      void ecology.triggerDebate({ manual: true });
    },
    reseed() {
      const nextSeed = Math.floor(Math.random() * 90000) + 10000;
      treeState = createDefaultOakState(Date.now(), nextSeed);
      treeState.years = 800 + Math.floor(Math.random() * 900);
      treeState.shade = 240 + Math.floor(Math.random() * 180);
      antiDisturbance.reset();
      clearTimeout(sleepWakeTimer);
      sleepWakeTimer = null;
      document.body.classList.remove('sleep-mode');
      syncRainWindButton();
      rebuildGeometry();
      rt.smoothGrowth = null;
      persistTree();
      audio.playGuqinNote(0);
      const quote = '新植一株散木，各自曲折，皆不中绳墨。';
      const sub = '每一棵无用之树，都有自己独一无二的歪斜。';
      rt.latestWhisper = { type: 'single', quote, sub };
      showWhisper({ quote, sub, durationMs: 4800 });
    },
    handleEscape() {
      const anyOpen = Boolean(container.querySelector('.modal-backdrop.open'));
      closeAllModals();
      return anyOpen;
    }
  };
}
