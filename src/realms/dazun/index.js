import { loadDazunGourds, saveDazunGourds, MAX_DAZUN_GOURDS } from '../../core/storage.js';
import { isLlmConfigured, elevateGourdWithLLM } from '../../core/llm.js';
import { exportDazunPostcard } from '../../core/export.js';
import { createDialogFocusController } from '../../core/focus.js';
import { getShichen } from '../oak/ecology.js';
import { createDazunSvgScene } from './svgScene.js';
import {
  DAZUN_DIMENSIONS,
  PRESET_IDLE_THOUGHTS,
  SHATTER_ERROR_MESSAGES,
  CONGESTION_MESSAGES,
  createLocalDazunGenerator
} from './templates.js';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function addGourdWithEviction(list, item, limit = MAX_DAZUN_GOURDS) {
  const combined = [item, ...list];
  return {
    list: combined.slice(0, limit),
    evicted: combined.slice(limit)
  };
}

export function addGourdWithLimit(list, item, limit = MAX_DAZUN_GOURDS) {
  return addGourdWithEviction(list, item, limit).list;
}

/**
 * Pure anti-flood river congestion controller.
 * If user floats > maxFloats gourds within windowMs (1 min), triggers a wave wash
 * leaving only the newest 2 gourds and pauses rapid floating briefly to save BYOK tokens.
 */
export class DazunCongestionController {
  constructor({ windowMs = 60_000, maxFloats = 5, cooldownMs = 15_000 } = {}) {
    this.windowMs = windowMs;
    this.maxFloats = maxFloats;
    this.cooldownMs = cooldownMs;
    this.timestamps = [];
    this.pausedUntil = 0;
  }

  isPaused(now = Date.now()) {
    return now < this.pausedUntil;
  }

  recordFloat(now = Date.now()) {
    if (this.isPaused(now)) {
      return { blocked: true, triggered: false, remainingMs: this.pausedUntil - now };
    }
    const cutoff = now - this.windowMs;
    this.timestamps = this.timestamps.filter((ts) => ts >= cutoff);
    this.timestamps.push(now);

    if (this.timestamps.length > this.maxFloats) {
      this.timestamps = [];
      this.pausedUntil = now + this.cooldownMs;
      return { blocked: true, triggered: true, remainingMs: this.cooldownMs };
    }
    return { blocked: false, triggered: false, remainingMs: 0 };
  }

  reset() {
    this.timestamps = [];
    this.pausedUntil = 0;
  }
}

/**
 * Realm 3: 游（大樽升维）controller.
 */
export function createDazunRealm({ container, getSettings, getEffectiveTheme, bus, audio, onStatusChange }) {
  let gourds = loadDazunGourds();
  let selectedDimension = 'random';
  let active = false;
  let activationEpoch = 0;
  let busy = false;
  let presetIndex = 0;
  let shatterIndex = 0;
  let congestionIndex = 0;
  let activeCardGourd = null;
  let pendingFloatReveal = null; // { beforeGourds, record, evictedTitle } frozen until 「浮游笺」 closes
  let pendingRevealInTimer = null; // Reveal armed in 180ms revealTimer so fast realm switch never drops events
  let revealTimer = null;
  let receiveTimer = null;
  let toastTimer = null;

  const generateLocal = createLocalDazunGenerator();
  const congestion = new DazunCongestionController({
    windowMs: 60_000,
    maxFloats: 5,
    cooldownMs: 15_000
  });

  container.innerHTML = `
    <div class="dazun-shell">
      <div id="dazun-scene-mount" class="dazun-canvas-wrap"></div>

      <!-- Shatter / Status Ink Toast -->
      <div id="dazun-toast" class="whisper-stream" role="status" aria-live="polite">
        <div id="dazun-toast-text" class="whisper-quote"></div>
      </div>

      <!-- Bottom Input & Confrontation Panel -->
      <div class="dazun-dock">
        <!-- Drifting River Gourds Strip (max 7) -->
        <div id="dazun-drift-strip" class="dazun-drift-strip" aria-label="江面漂流葫芦"></div>

        <div class="dazun-composer">
          <div class="dazun-input-row">
            <input
              id="dazun-input"
              class="dazun-input"
              type="text"
              maxlength="100"
              placeholder="投入一句闲念（100字以内），系腰浮游于江湖……"
              autocomplete="off"
            />
            <button id="dazun-preset-btn" class="dazun-preset-btn" type="button" title="随手拾一念">随手拾一念</button>
          </div>

          <div class="dazun-controls-row">
            <div class="dazun-dim-pills" role="group" aria-label="升维维度">
              <button type="button" class="dim-pill active" data-dim="random">随缘</button>
              ${DAZUN_DIMENSIONS.map((d) => `<button type="button" class="dim-pill" data-dim="${d}">${d}</button>`).join('')}
            </div>

            <div class="dazun-action-pair">
              <button id="dazun-shatter-btn" class="action-btn dazun-trap-btn" type="button" title="实用主义分析陷阱：剖大葫芦作水瓢">
                剖之为瓢
              </button>
              <button id="dazun-float-btn" class="paper-btn-seal-solid" type="button" title="按所选维度将这句闲念放大十倍，生成浮游笺">
                系腰浮游
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- 浮游笺 Card Modal -->
      <div id="dazun-card-backdrop" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="dazun-card-title">
        <article class="dazun-slip-card">
          <div class="dazun-slip-head">
            <span id="dazun-card-dim" class="dazun-slip-dim">山海奇观</span>
            <button id="dazun-card-close" class="text-close-btn" type="button">合卷</button>
          </div>

          <p id="dazun-card-raw" class="dazun-slip-raw"></p>
          <h2 id="dazun-card-title" class="dazun-slip-title"></h2>
          <p id="dazun-card-body" class="dazun-slip-body"></p>

          <div class="dazun-slip-foot">
            <div class="dazun-slip-foot-left">
              <button id="dazun-export-btn" class="paper-btn" type="button">拓印一幅（3:4）</button>
              <span class="dazun-keep-hint">江面仅留七樽，偏爱可拓印存留</span>
            </div>
            <div id="dazun-card-seal" class="dazun-slip-seal" aria-label="浮游朱印"></div>
          </div>
        </article>
      </div>
    </div>
  `;

  const sceneMount = container.querySelector('#dazun-scene-mount');
  const els = {
    toast: container.querySelector('#dazun-toast'),
    toastText: container.querySelector('#dazun-toast-text'),
    driftStrip: container.querySelector('#dazun-drift-strip'),
    input: container.querySelector('#dazun-input'),
    presetBtn: container.querySelector('#dazun-preset-btn'),
    dimPills: Array.from(container.querySelectorAll('[data-dim]')),
    shatterBtn: container.querySelector('#dazun-shatter-btn'),
    floatBtn: container.querySelector('#dazun-float-btn'),
    cardBackdrop: container.querySelector('#dazun-card-backdrop'),
    cardEl: container.querySelector('.dazun-slip-card'),
    cardDim: container.querySelector('#dazun-card-dim'),
    cardRaw: container.querySelector('#dazun-card-raw'),
    cardTitle: container.querySelector('#dazun-card-title'),
    cardBody: container.querySelector('#dazun-card-body'),
    cardSeal: container.querySelector('#dazun-card-seal'),
    cardClose: container.querySelector('#dazun-card-close'),
    exportBtn: container.querySelector('#dazun-export-btn')
  };

  function showToast(text, durationMs = 4600) {
    clearTimeout(toastTimer);
    els.toastText.textContent = text;
    els.toast.classList.add('visible');
    toastTimer = setTimeout(() => {
      els.toast.classList.remove('visible');
    }, durationMs);
  }

  function renderSealHtml(sealText) {
    const chars = Array.from(String(sealText || '浮游江海').padEnd(4, '游')).slice(0, 4);
    return chars.map((c) => `<span>${escapeHtml(c)}</span>`).join('');
  }

  const cardFocus = createDialogFocusController(els.cardEl);

  function openGourdCard(gourd) {
    activeCardGourd = gourd;
    els.cardDim.textContent = `${gourd.dimension} · 浮游笺`;
    els.cardRaw.textContent = `起念：「${gourd.rawText || '无名一念'}」`;
    els.cardTitle.textContent = gourd.title;
    els.cardBody.textContent = gourd.body;
    els.cardSeal.innerHTML = renderSealHtml(gourd.seal);
    els.cardBackdrop.classList.add('open');
    cardFocus.activate();
  }

  function flushPendingEvents(reveal) {
    if (!reveal) return;
    if (reveal.record) {
      bus.publishCrossEvent('gourd_floated', {
        title: reveal.record.title,
        dimension: reveal.record.dimension
      });
    }
    if (reveal.evictedTitle) {
      bus.publishCrossEvent('gourd_drifted_away', {
        title: reveal.evictedTitle,
        reason: 'fifo'
      });
    }
  }

  function closeGourdCard({ silent = false } = {}) {
    const wasOpen = els.cardBackdrop.classList.contains('open');
    activeCardGourd = null;
    els.cardBackdrop.classList.remove('open');
    if (wasOpen) {
      cardFocus.deactivate({ restoreFocus: !silent });
    }

    if (pendingFloatReveal) {
      const reveal = pendingFloatReveal;
      pendingFloatReveal = null;
      clearTimeout(revealTimer);
      if (pendingRevealInTimer) {
        flushPendingEvents(pendingRevealInTimer);
        pendingRevealInTimer = null;
      }
      if (silent || !active) {
        // User left Dazun without closing the scroll: still persist cross-realm echo cleanly
        flushPendingEvents(reveal);
        return;
      }
      const epoch = activationEpoch;
      pendingRevealInTimer = reveal;
      // Wait briefly for modal backdrop fade-out so the river is fully unobstructed
      // before the new gourd settles, the oldest gourd begins drifting eastward, and cross-events publish
      revealTimer = setTimeout(() => {
        revealTimer = null;
        const armed = pendingRevealInTimer;
        pendingRevealInTimer = null;
        if (!armed) return;
        if (!active || activationEpoch !== epoch) {
          flushPendingEvents(armed);
          return;
        }
        renderDriftStrip();
        riverScene.triggerFloatBloom();
        audio.playGourdSplash();
        flushPendingEvents(armed);
        if (armed.evictedTitle) {
          showToast(`旧樽「${armed.evictedTitle}」已顺流东去。`, 4600);
        }
      }, 180);
    }
  }

  function renderDriftStrip(listOverride) {
    const visibleGourds = listOverride || (pendingFloatReveal ? pendingFloatReveal.beforeGourds : gourds);
    if (!visibleGourds.length) {
      els.driftStrip.innerHTML = '';
      return;
    }
    els.driftStrip.innerHTML = visibleGourds
      .map(
        (g) => `
        <button type="button" class="drift-chip" data-gourd-id="${g.id}" title="${escapeHtml(g.rawText)}">
          <span class="drift-chip-seal">${escapeHtml(g.seal.slice(0, 2))}</span>
          <span>${escapeHtml(g.title)}</span>
        </button>
      `
      )
      .join('');

    els.driftStrip.querySelectorAll('[data-gourd-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const g = gourds.find((item) => item.id === btn.getAttribute('data-gourd-id'));
        if (g) openGourdCard(g);
      });
    });
  }

  const riverScene = createDazunSvgScene({
    mountEl: sceneMount,
    getThemeId: getEffectiveTheme,
    getGourds: () => (pendingFloatReveal ? pendingFloatReveal.beforeGourds : gourds),
    onClickDriftingGourd(id) {
      const found = gourds.find((g) => g.id === id);
      if (found) openGourdCard(found);
    }
  });

  function handleShatter() {
    if (busy) return;
    riverScene.triggerShatter();
    audio.playGourdShatter();

    const msg = SHATTER_ERROR_MESSAGES[shatterIndex % SHATTER_ERROR_MESSAGES.length];
    shatterIndex += 1;
    showToast(msg, 4800);

    // Cross-realm Linkage #3: 江湖余韵 (游 → 栖)
    bus.publishCrossEvent('gourd_shattered', {
      rawText: els.input.value.trim().slice(0, 40)
    });
  }

  async function handleFloatUpgrade(overrideText, { bypassCongestion = false } = {}) {
    if (busy) return;

    // Short-term high-frequency anti-flood easter egg (saves BYOK tokens too!)
    if (!bypassCongestion) {
      const gate = congestion.recordFloat(Date.now());
      if (gate.triggered) {
        const prevCount = gourds.length;
        const kept = gourds.slice(0, 2);
        const washedCount = Math.max(0, prevCount - kept.length);
        gourds = kept;
        saveDazunGourds(gourds);
        renderDriftStrip();
        audio.playGourdSplash();
        riverScene.triggerCongestionWash(kept.map((g) => g.id));

        const msg = CONGESTION_MESSAGES[congestionIndex % CONGESTION_MESSAGES.length];
        congestionIndex += 1;
        showToast(msg, 5200);

        if (washedCount > 0) {
          bus.publishCrossEvent('gourd_drifted_away', { reason: 'congestion', count: washedCount });
        }
        return;
      }
      if (gate.blocked) {
        showToast('水窄樽多，暂且听波。', 3600);
        return;
      }
    }

    let rawText = typeof overrideText === 'string' ? overrideText.trim() : els.input.value.trim();
    if (!rawText) {
      rawText = PRESET_IDLE_THOUGHTS[presetIndex % PRESET_IDLE_THOUGHTS.length];
      presetIndex += 1;
      els.input.value = rawText;
    }
    rawText = rawText.slice(0, 100);

    const startEpoch = activationEpoch;
    busy = true;
    els.floatBtn.disabled = true;
    els.floatBtn.textContent = '浮游升维中…';

    const chosenDim =
      selectedDimension === 'random'
        ? DAZUN_DIMENSIONS[Math.floor(Math.random() * DAZUN_DIMENSIONS.length)]
        : selectedDimension;

    let result = null;
    const settings = getSettings();

    try {
      if (isLlmConfigured(settings)) {
        onStatusChange(`游境：正在以「${chosenDim}」释放大模型升维…`);
        try {
          result = await elevateGourdWithLLM(settings, rawText, chosenDim);
          onStatusChange(`游境：已由 BYOK（${settings.apiModel}）生成浮游笺`);
        } catch (err) {
          const reason = err?.name === 'AbortError' ? '超时' : err?.message || '连接失败';
          onStatusChange(`游境 BYOK 回退本地模板（${reason}）`);
        }
      }

      if (!result) {
        result = generateLocal(rawText, chosenDim);
      }

      const record = {
        id: `gourd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        rawText,
        title: result.title,
        dimension: result.dimension,
        body: result.body,
        seal: result.seal,
        createdAt: Date.now()
      };

      const prevGourds = gourds.slice();
      const { list: nextGourds, evicted } = addGourdWithEviction(gourds, record, MAX_DAZUN_GOURDS);
      const saved = saveDazunGourds(nextGourds);
      if (!saved) {
        if (active && activationEpoch === startEpoch) {
          showToast('本地存储空间不足，草稿已保留，未能放流此樽。', 4600);
        }
        return;
      }

      gourds = nextGourds;
      els.input.value = '';

      // If user left Dazun while BYOK was in-flight, do NOT reopen modal behind another realm;
      // if they already returned to Dazun before the response landed, refresh strip & river silently.
      if (!active || activationEpoch !== startEpoch) {
        flushPendingEvents({
          record,
          evictedTitle: evicted.length > 0 ? evicted[0].title : ''
        });
        if (active) {
          renderDriftStrip();
          riverScene.triggerFloatBloom();
        }
        return;
      }

      // Freeze BOTH the SVG river, bottom drift strip, and FIFO cross-event until 「浮游笺」 closes
      clearTimeout(revealTimer);
      pendingFloatReveal = {
        beforeGourds: prevGourds,
        record,
        evictedTitle: evicted.length > 0 ? evicted[0].title : ''
      };

      openGourdCard(record);
    } finally {
      busy = false;
      els.floatBtn.disabled = false;
      els.floatBtn.textContent = '系腰浮游';
    }
  }

  // Event listeners
  els.presetBtn.addEventListener('click', () => {
    const sample = PRESET_IDLE_THOUGHTS[presetIndex % PRESET_IDLE_THOUGHTS.length];
    presetIndex += 1;
    els.input.value = sample;
    els.input.focus();
  });

  els.dimPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      selectedDimension = pill.getAttribute('data-dim') || 'random';
      els.dimPills.forEach((p) => p.classList.toggle('active', p === pill));
    });
  });

  els.shatterBtn.addEventListener('click', handleShatter);
  els.floatBtn.addEventListener('click', () => void handleFloatUpgrade());
  els.input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      void handleFloatUpgrade();
    }
  });

  els.cardClose.addEventListener('click', closeGourdCard);
  els.cardBackdrop.addEventListener('click', (e) => {
    if (e.target === els.cardBackdrop) closeGourdCard();
  });

  els.exportBtn.addEventListener('click', () => {
    if (!activeCardGourd) return;
    exportDazunPostcard({
      gourd: activeCardGourd,
      themeId: getEffectiveTheme(),
      shichen: getShichen()
    }).then((ok) => {
      if (ok) showToast('已拓印一幅大樽浮游笺（3:4）', 3600);
    });
  });

  return {
    activate() {
      active = true;
      activationEpoch += 1;
      gourds = loadDazunGourds();
      renderDriftStrip();
      riverScene.start();
    },
    deactivate() {
      active = false;
      activationEpoch += 1;
      clearTimeout(revealTimer);
      clearTimeout(receiveTimer);
      revealTimer = null;
      receiveTimer = null;
      if (pendingRevealInTimer) {
        flushPendingEvents(pendingRevealInTimer);
        pendingRevealInTimer = null;
      }
      closeGourdCard({ silent: true });
      riverScene.stop();
    },
    onThemeChange() {
      riverScene.onThemeChange();
    },
    onResize() {
      if (active) riverScene.resize();
    },
    onVisibilityChange(hidden) {
      if (!active) return;
      if (hidden) riverScene.stop();
      else riverScene.start();
    },
    /**
     * Cross-realm Linkage #2: 顺水入樽 (忘 → 游)
     */
    receiveFromLethe(text) {
      const clean = String(text || '').trim().slice(0, 100);
      els.input.value = clean;
      clearTimeout(receiveTimer);
      const targetEpoch = activationEpoch;
      receiveTimer = setTimeout(() => {
        receiveTimer = null;
        if (active && activationEpoch === targetEpoch) {
          void handleFloatUpgrade(clean, { bypassCongestion: true });
        }
      }, 360);
    },
    handleEscape() {
      if (activeCardGourd) {
        closeGourdCard();
        return true;
      }
      return false;
    }
  };
}
