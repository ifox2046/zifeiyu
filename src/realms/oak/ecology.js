import { LOCAL_DEBATES } from './dialogues.js';
import { isLlmConfigured, generateOakDebateWithLLM } from '../../core/llm.js';

const SHICHEN_LIST = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const CN_NUMS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

export function getShichen(date = new Date()) {
  const idx = Math.floor(((date.getHours() + 1) % 24) / 2);
  return SHICHEN_LIST[idx];
}

function toChineseTenths(level) {
  const tenths = Math.max(1, Math.min(10, Math.round(level * 10)));
  return tenths === 10 ? '满格' : `余${CN_NUMS[tenths]}成`;
}

export function formatAwayPhenology(awayMs) {
  const mins = awayMs / 60_000;
  if (mins < 3) return null;
  if (mins < 15) return `你切走窗口的片刻里，树下又落了${CN_NUMS[1 + (Math.floor(mins) % 3)]}片叶。`;
  if (mins < 55) return '你切走窗口的盏茶工夫，风往东挪了半尺。';
  if (mins < 150) return '你切走窗口的半个时辰里，树下又落了三片叶。';
  return '你离去良久，树荫替你照看了这片空地。';
}

export function formatOfflineGrowthPhenology(growth) {
  if (!growth || !growth.grew) return null;
  const { elapsedHours, addedBranches } = growth;
  let dur = '数个时辰';
  if (elapsedHours >= 48) {
    const days = Math.min(9, Math.round(elapsedHours / 24));
    dur = days < 10 ? `${CN_NUMS[days]}日` : `${Math.round(elapsedHours / 24)}日`;
  } else if (elapsedHours >= 20) {
    dur = '一整日';
  }
  if (addedBranches >= 2) return `你未曾打开的${dur}里，散木趁机长粗了一寸，又斜生出两枝。`;
  if (addedBranches === 1) return `你未曾打开的${dur}里，古栎悄悄添了年轮，横斜出一支歪枝。`;
  return `你未曾打开的${dur}里，树干又沉了一分，无事发生。`;
}

export function generatePhenologyLine({ date = new Date(), battery = null, rainLevel = 0, themeId = 'xuan' } = {}) {
  const shichen = getShichen(date);
  const hour = date.getHours();
  const list = [];

  if (battery && typeof battery.level === 'number') {
    const tenths = toChineseTenths(battery.level);
    if (battery.level <= 0.25 && !battery.charging) {
      list.push(`${shichen}时，电量${tenths}，枝干微沉，无事发生。`);
    } else if (battery.charging) {
      list.push(`${shichen}时，电流缓入，古栎并不关心。`);
    } else {
      list.push(`${shichen}时，电量${tenths}，风色如常。`);
    }
  }

  if (hour >= 23 || hour < 4) {
    list.push(`${shichen}时未眠，与我无关。`);
    list.push(`${shichen}时露重，树叶早已歇下。`);
  } else if (hour >= 5 && hour < 9) {
    list.push(`${shichen}时微明，纸面泛起一丝薄雾。`);
  } else if (hour >= 17 && hour < 20) {
    list.push(`${shichen}时日斜，树荫比方才宽了半寸。`);
  } else {
    list.push(`${shichen}时无风，枝头影子动也未动。`);
    list.push(`${shichen}时，百围树冠下依旧无事发生。`);
  }

  if (rainLevel > 0.15) list.push(`${shichen}时细雨微落，墨色略深了半分。`);
  if (themeId === 'ink') list.push(`${shichen}时月色清浅，萤火绕枝三匝而去。`);

  return list[Math.floor(Math.random() * list.length)];
}

export function createLocalDebatePicker(debates = LOCAL_DEBATES, historyLimit = 20) {
  const recent = [];
  const cap = Math.min(historyLimit, Math.max(0, debates.length - 1));

  return function pickNext(rng = Math.random) {
    if (!debates.length) return [];
    const available = [];
    for (let i = 0; i < debates.length; i++) {
      if (!recent.includes(i)) available.push(i);
    }
    const pool = available.length ? available : debates.map((_, i) => i);
    const idx = pool[Math.floor(rng() * pool.length)];
    recent.push(idx);
    if (recent.length > cap) recent.shift();
    return debates[idx].map((line) => ({ ...line }));
  };
}

export class OakEcologyEngine {
  constructor({ getSettings, getThemeId, getThemeLabel, getRainLevel, isSleeping, onPhenology, onDebateLine, onStatusChange }) {
    this.getSettings = getSettings;
    this.getThemeId = getThemeId;
    this.getThemeLabel = getThemeLabel;
    this.getRainLevel = getRainLevel;
    this.isSleeping = isSleeping;
    this.onPhenology = onPhenology;
    this.onDebateLine = onDebateLine;
    this.onStatusChange = onStatusChange || (() => {});

    this.pickLocal = createLocalDebatePicker(LOCAL_DEBATES, 20);
    this.battery = null;
    this.hiddenAt = null;
    this.paused = true;
    this.inFlight = false;
    this.playingDebate = false;
    this.phenologyTimer = null;
    this.debateTimer = null;
    this.awayTimer = null;
    this.playbackTimers = [];
    this.batteryCleanup = null;
    this.destroyed = false;

    this.probeBattery();
  }

  probeBattery() {
    if (typeof navigator === 'undefined' || typeof navigator.getBattery !== 'function') return;
    navigator
      .getBattery()
      .then((bat) => {
        if (this.destroyed) return;
        const sync = () => {
          this.battery = { level: bat.level, charging: bat.charging };
        };
        sync();
        bat.addEventListener?.('levelchange', sync);
        bat.addEventListener?.('chargingchange', sync);
        this.batteryCleanup = () => {
          bat.removeEventListener?.('levelchange', sync);
          bat.removeEventListener?.('chargingchange', sync);
        };
      })
      .catch(() => {
        this.battery = null;
      });
  }

  destroy() {
    this.destroyed = true;
    this.pause();
    this.batteryCleanup?.();
    this.batteryCleanup = null;
  }

  start() {
    if (!this.paused) return;
    this.paused = false;
    this.schedulePhenology();
    this.scheduleDebate();
  }

  pause() {
    this.paused = true;
    clearTimeout(this.phenologyTimer);
    clearTimeout(this.debateTimer);
    clearTimeout(this.awayTimer);
    this.phenologyTimer = null;
    this.debateTimer = null;
    this.awayTimer = null;
    this.stopPlayback();
  }

  reschedule() {
    if (!this.paused) {
      clearTimeout(this.debateTimer);
      this.scheduleDebate();
    }
  }

  onVisibilityChange(hidden) {
    if (hidden) {
      this.hiddenAt = Date.now();
      this.pause();
    } else {
      const awayMs = this.hiddenAt ? Date.now() - this.hiddenAt : 0;
      this.hiddenAt = null;
      this.start();
      const msg = formatAwayPhenology(awayMs);
      if (msg && !this.isSleeping()) {
        clearTimeout(this.awayTimer);
        this.awayTimer = setTimeout(() => {
          this.awayTimer = null;
          if (!this.paused && !this.isSleeping() && !this.playingDebate) {
            this.onPhenology(msg);
          }
        }, 1100);
      }
    }
  }

  schedulePhenology() {
    clearTimeout(this.phenologyTimer);
    this.phenologyTimer = setTimeout(() => {
      if (!this.paused && !this.isSleeping() && !this.playingDebate) {
        this.onPhenology(
          generatePhenologyLine({
            date: new Date(),
            battery: this.battery,
            rainLevel: this.getRainLevel(),
            themeId: this.getThemeId()
          })
        );
      }
      if (!this.paused) this.schedulePhenology();
    }, 95_000 + Math.random() * 60_000);
  }

  scheduleDebate() {
    clearTimeout(this.debateTimer);
    const isDebug = Boolean(this.getSettings()?.debugMode);
    const delay = isDebug ? 22_000 + Math.random() * 10_000 : 180_000 + Math.random() * 120_000;
    this.debateTimer = setTimeout(() => {
      if (!this.paused && !this.isSleeping()) {
        void this.triggerDebate({ manual: false });
      }
      if (!this.paused) this.scheduleDebate();
    }, delay);
  }

  async triggerDebate({ manual = false } = {}) {
    if (this.inFlight) return;
    if (!manual && (this.paused || this.isSleeping())) return;

    this.inFlight = true;
    const settings = this.getSettings();
    let lines = null;

    if (isLlmConfigured(settings)) {
      this.onStatusChange('栖境：正在请求大模型树下辩经…');
      try {
        lines = await generateOakDebateWithLLM(settings, {
          shichen: getShichen(),
          themeLabel: this.getThemeLabel(),
          rainLevel: this.getRainLevel()
        });
        this.onStatusChange(`栖境：已生成 BYOK 辩经（${settings.apiModel}）`);
      } catch (err) {
        const reason = err?.name === 'AbortError' ? '请求超时' : err?.message || '连接失败';
        this.onStatusChange(`栖境 BYOK 回退本地（${reason}）`);
      }
    } else if (manual) {
      this.onStatusChange('栖境：已从 46 组本地词库抽取辩经');
    }

    if (!lines) lines = this.pickLocal();
    this.inFlight = false;
    if (this.paused || (!manual && this.isSleeping())) return;

    this.playSequence(lines);
  }

  playSequence(lines) {
    this.stopPlayback();
    this.playingDebate = true;
    const STEP_MS = 5600;

    lines.forEach((line, idx) => {
      const id = setTimeout(() => {
        if (this.paused || this.isSleeping()) {
          this.stopPlayback();
          return;
        }
        this.onDebateLine(line, idx, lines);
      }, idx * STEP_MS);
      this.playbackTimers.push(id);
    });

    const endId = setTimeout(() => {
      this.playingDebate = false;
    }, lines.length * STEP_MS + 400);
    this.playbackTimers.push(endId);
  }

  stopPlayback() {
    for (const id of this.playbackTimers) clearTimeout(id);
    this.playbackTimers = [];
    this.playingDebate = false;
  }
}
