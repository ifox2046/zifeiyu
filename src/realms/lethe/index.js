import { ZIFEIYU_KEYS, loadLetheNotes, appendLetheNote, updateLetheNoteById } from '../../core/storage.js';
import { isLlmConfigured, weatherNoteWithLLM } from '../../core/llm.js';
import { createDialogFocusController } from '../../core/focus.js';
import {
  OBSESSION_VIEW_LIMIT,
  computeTargetStage,
  computeNoteInkOpacity,
  formatApproximateAge,
  getEffectiveNow,
  pickFlashbackCandidate
} from './entropy.js';
import { degradeToStage2Local, degradeToStage3Local } from './fallback.js';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getExcerpt(content, maxChars = 96) {
  const normalized = String(content || '').replace(/\s+/g, ' ').trim();
  const chars = Array.from(normalized);
  return chars.length <= maxChars ? normalized : `${chars.slice(0, maxChars).join('')}……`;
}

function findNoteIdFromNode(node) {
  let cur = node;
  while (cur) {
    if (cur instanceof HTMLElement) {
      const id = cur.getAttribute('data-note-id');
      if (id) return id;
    }
    cur = cur.parentNode;
  }
  return null;
}

function buildEvaporatedSvg(seed) {
  const widthPct = 36 + Math.round(seed * 32);
  const offsetPct = Math.round(((seed * 17) % 1) * 16);
  const curveY = 8 + Math.round(seed * 6);
  return `
    <div class="lethe-evaporated" aria-hidden="true" style="padding-left:${offsetPct}%">
      <div class="lethe-evaporated-inner" style="width:${widthPct}%">
        <svg viewBox="0 0 180 18" class="lethe-evaporated-svg" fill="none">
          <path d="M 0 ${curveY} Q 54 ${18 - curveY} 112 ${curveY - 1} T 180 ${curveY + 1}"
                stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-dasharray="2 7"/>
        </svg>
        <div class="lethe-evaporated-trace"></div>
      </div>
    </div>
  `;
}

function buildDustParticlesHtml(seed) {
  let html = '';
  for (let i = 0; i < 22; i++) {
    const n = Math.sin(seed * 997 + i * 73.13) * 10000;
    const r1 = n - Math.floor(n);
    const n2 = Math.cos(seed * 613 + i * 41.7) * 10000;
    const r2 = n2 - Math.floor(n2);
    const left = (8 + r1 * 84).toFixed(1);
    const top = (18 + r2 * 64).toFixed(1);
    const size = 2 + (i % 3);
    const dx = ((r1 - 0.35) * 70).toFixed(1);
    const dy = (-35 - r2 * 65).toFixed(1);
    const dur = 1150 + Math.round(r1 * 500);
    const delay = Math.round(r2 * 240);
    html += `<span class="ink-dust-particle" style="left:${left}%;top:${top}%;width:${size}px;height:${size}px;--dx:${dx}px;--dy:${dy}px;--dur:${dur}ms;--delay:${delay}ms"></span>`;
  }
  return html;
}

/**
 * Realm 1: 忘（忘川笔记）controller.
 */
export function createLetheRealm({ container, getSettings, bus, audio, onSendToDazun }) {
  let notes = loadLetheNotes();
  let subView = 'write'; // 'write' | 'stream'
  let active = false;
  let draft = '';
  let sinking = false;
  let openNoteId = null;
  let readerCollapsing = false;
  let pendingObsessionNoteId = null;
  let obsessionTimer = null;
  let weatheringRunning = false;
  let activeWeatheringIds = new Set();
  let streamWhispers = new Map();
  let streamDissolvingIds = new Set();
  let flashbackNoteId = null;
  let flashbackChecked = false;
  let debugInterval = null;

  container.innerHTML = `
    <div class="lethe-shell">
      <div class="lethe-subnav" role="tablist" aria-label="忘川视图">
        <span class="lethe-brand">忘川</span>
        <div class="lethe-tabs-group">
          <button type="button" class="lethe-tab active" data-lethe-tab="write" role="tab" aria-selected="true">落笔</button>
          <button type="button" class="lethe-tab" data-lethe-tab="stream" role="tab" aria-selected="false">过往</button>
        </div>
      </div>

      <!-- Write View -->
      <section class="lethe-write-view" data-lethe-view="write">
        <div class="lethe-paper-area">
          <textarea
            id="lethe-textarea"
            class="lethe-textarea"
            placeholder="落笔即忘……"
            aria-label="忘川宣纸输入框"
            spellcheck="false"
          ></textarea>
        </div>

        <div class="lethe-write-footer">
          <div id="lethe-footer-hint" class="lethe-footer-hint">
            三日去执 · 七日成诗 · 三十日归空 · 莫复制、莫屡顾
          </div>
          <div id="lethe-write-actions" class="lethe-write-actions hidden">
            <button type="button" id="lethe-to-dazun-btn" class="lethe-ghost-btn" title="顺水滑入「游 · 大樽升维」，换维重构">入樽</button>
            <button type="button" id="lethe-sink-btn" class="lethe-seal-action" title="将此念沉入忘川时间流">沉入</button>
          </div>
        </div>
      </section>

      <!-- Stream View -->
      <section class="lethe-stream-view hidden" data-lethe-view="stream">
        <div id="lethe-stream-list" class="lethe-stream-list"></div>
      </section>

      <!-- Flashback Corner Remnant -->
      <aside id="lethe-flashback" class="lethe-flashback hidden" aria-label="余烬闪回">
        <p id="lethe-flashback-text" class="lethe-flashback-text"></p>
        <div class="lethe-flashback-bar">
          <span>拂去后将彻底归空</span>
          <button type="button" id="lethe-flashback-dismiss" class="lethe-flashback-btn">拂去归空</button>
        </div>
      </aside>

      <!-- Reader Modal -->
      <div id="lethe-reader-backdrop" class="modal-backdrop" role="dialog" aria-modal="true" aria-label="阅读残卷">
        <div id="lethe-reader-card" class="lethe-reader-card">
          <div id="lethe-reader-particles" class="lethe-particles-layer" aria-hidden="true"></div>
          <div class="lethe-reader-head">
            <span id="lethe-reader-whisper" class="lethe-reader-whisper" role="status" aria-live="polite"></span>
            <button type="button" id="lethe-reader-close" class="text-close-btn">合卷</button>
          </div>
          <div class="lethe-reader-body">
            <p id="lethe-reader-text" class="lethe-reader-text"></p>
          </div>
        </div>
      </div>
    </div>
  `;

  const els = {
    tabs: Array.from(container.querySelectorAll('[data-lethe-tab]')),
    writeView: container.querySelector('[data-lethe-view="write"]'),
    streamView: container.querySelector('[data-lethe-view="stream"]'),
    textarea: container.querySelector('#lethe-textarea'),
    footerHint: container.querySelector('#lethe-footer-hint'),
    writeActions: container.querySelector('#lethe-write-actions'),
    toDazunBtn: container.querySelector('#lethe-to-dazun-btn'),
    sinkBtn: container.querySelector('#lethe-sink-btn'),
    streamList: container.querySelector('#lethe-stream-list'),
    flashback: container.querySelector('#lethe-flashback'),
    flashbackText: container.querySelector('#lethe-flashback-text'),
    flashbackDismiss: container.querySelector('#lethe-flashback-dismiss'),
    readerBackdrop: container.querySelector('#lethe-reader-backdrop'),
    readerCard: container.querySelector('#lethe-reader-card'),
    readerParticles: container.querySelector('#lethe-reader-particles'),
    readerWhisper: container.querySelector('#lethe-reader-whisper'),
    readerClose: container.querySelector('#lethe-reader-close'),
    readerText: container.querySelector('#lethe-reader-text')
  };

  const readerFocus = createDialogFocusController(els.readerCard);

  function usedStage3Set(excludeId) {
    const set = new Set();
    for (const n of notes) {
      if (n.id !== excludeId && n.stage === 3 && n.content.trim()) {
        set.add(n.content.trim());
      }
    }
    return set;
  }

  async function computeDegradedText(content, seed, id, targetStage) {
    const settings = getSettings();
    if (isLlmConfigured(settings)) {
      try {
        return await weatherNoteWithLLM(settings, content, targetStage);
      } catch {
        // Silent graceful fallback to local poetic degradation
      }
    }
    if (targetStage === 2) {
      return degradeToStage2Local(content);
    }
    return degradeToStage3Local(content, seed, usedStage3Set(id));
  }

  async function runWeatheringPass() {
    if (weatheringRunning) return;
    weatheringRunning = true;
    try {
      const settings = getSettings();
      const effectiveNow = getEffectiveNow(settings);
      // Snapshot candidates by ID so re-entering Lethe mid-await never loses updates or mutates stale refs
      notes = loadLetheNotes();
      const candidates = notes
        .filter((n) => n.stage < 4)
        .map((n) => ({
          id: n.id,
          stage: n.stage,
          content: n.content,
          seed: n.seed,
          createdAt: n.createdAt
        }));

      for (const snap of candidates) {
        const target = computeTargetStage(snap.createdAt, effectiveNow, settings.debugMode, settings.debugStartedAt);
        if (target <= snap.stage) continue;

        if (target >= 4) {
          const res = updateLetheNoteById(snap.id, (fresh) => {
            if (fresh.stage >= 4) return false;
            fresh.stage = 4;
            fresh.content = '';
            return true;
          });
          notes = res.notes;
          if (res.changed) {
            bus.publishCrossEvent('note_dissolved', { reason: 'evaporated' });
            renderStream();
          }
          continue;
        }

        activeWeatheringIds.add(snap.id);
        renderStream();

        const nextText = await computeDegradedText(snap.content, snap.seed, snap.id, target);
        activeWeatheringIds.delete(snap.id);

        // Enforce strict stage monotonicity: never overwrite if note already collapsed to >= target
        const res = updateLetheNoteById(snap.id, (fresh) => {
          if (fresh.stage >= target) return false;
          fresh.stage = target;
          fresh.content = nextText;
          return true;
        });
        notes = res.notes;
        renderStream();
      }
    } finally {
      activeWeatheringIds.clear();
      weatheringRunning = false;
    }
  }

  async function forceCollapseNoteById(noteId, reason = 'obsession') {
    const latest = loadLetheNotes();
    const snap = latest.find((n) => n.id === noteId);
    if (!snap || snap.stage >= 3) {
      notes = latest;
      return snap || null;
    }
    const nextText = await computeDegradedText(snap.content, snap.seed, snap.id, 3);
    const res = updateLetheNoteById(noteId, (fresh) => {
      if (fresh.stage >= 3) return false;
      fresh.stage = 3;
      fresh.content = nextText;
      return true;
    });
    notes = res.notes;
    if (res.changed) {
      // Cross-realm Linkage #1: 落叶归根 (忘 → 栖)
      bus.publishCrossEvent('note_dissolved', { reason });
    }
    return res.note;
  }

  function autoGrowTextarea() {
    els.textarea.style.height = 'auto';
    els.textarea.style.height = `${Math.max(180, els.textarea.scrollHeight)}px`;
  }

  function syncWriteFooter(echoText = null) {
    const hasText = draft.trim().length > 0;
    els.writeActions.classList.toggle('hidden', !hasText);
    if (echoText) {
      els.footerHint.textContent = echoText;
      els.footerHint.classList.add('is-echo');
    } else {
      els.footerHint.classList.remove('is-echo');
      els.footerHint.textContent = hasText
        ? ''
        : '三日去执 · 七日成诗 · 三十日归空 · 莫复制、莫屡顾';
    }
  }

  function switchSubView(next) {
    subView = next;
    els.tabs.forEach((btn) => {
      const isActive = btn.getAttribute('data-lethe-tab') === next;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });
    els.writeView.classList.toggle('hidden', next !== 'write');
    els.streamView.classList.toggle('hidden', next !== 'stream');

    if (next === 'stream') {
      renderStream();
      void runWeatheringPass();
    } else if (active) {
      setTimeout(() => els.textarea.focus(), 40);
    }
  }

  function renderStream() {
    const settings = getSettings();
    const effectiveNow = getEffectiveNow(settings);
    const activeNoteBtn =
      document.activeElement instanceof HTMLElement && els.streamList.contains(document.activeElement)
        ? document.activeElement.closest('[data-open-note]')
        : null;
    const preservedFocusNoteId = activeNoteBtn?.getAttribute('data-open-note') || null;

    if (!notes.length) {
      els.streamList.innerHTML = `
        <div class="lethe-empty">
          <p>纸上无痕，水中无影</p>
          <button type="button" class="lethe-empty-btn" data-return-write>回到案前</button>
        </div>
      `;
      els.streamList.querySelector('[data-return-write]')?.addEventListener('click', () => switchSubView('write'));
      return;
    }

    els.streamList.innerHTML = notes
      .map((note) => {
        if (note.stage === 4) {
          return `<div class="lethe-item" data-stage="4">${buildEvaporatedSvg(note.seed)}</div>`;
        }
        const opacity = computeNoteInkOpacity(note, effectiveNow, settings.debugMode, settings.debugStartedAt);
        const ageLabel = formatApproximateAge(note.createdAt, effectiveNow, settings.debugMode, settings.debugStartedAt);
        const isWeathering = activeWeatheringIds.has(note.id);
        const isDissolving = streamDissolvingIds.has(note.id);
        const whisper = streamWhispers.get(note.id) || '';
        const status = isWeathering ? '风化中' : note.stage === 3 ? '残句' : note.stage === 2 ? '已去执' : '';
        const text = note.stage === 3 ? note.content : getExcerpt(note.content);
        const stageClass = note.stage === 3 ? 'is-stage3' : note.stage === 2 ? 'is-stage2' : '';

        return `
          <article class="lethe-item" data-note-id="${note.id}" data-stage="${note.stage}">
            <button type="button" class="lethe-item-btn" data-open-note="${note.id}" ${isDissolving ? 'disabled' : ''}>
              <div class="lethe-item-meta">
                <span class="${whisper ? 'lethe-whisper-alert' : ''}">${escapeHtml(whisper || ageLabel)}</span>
                ${status && !isDissolving ? `<span class="${isWeathering ? 'ink-breathe' : ''}">${status}</span>` : ''}
              </div>
              <p class="lethe-item-text ${stageClass} ${isDissolving ? 'ink-dissolve' : ''}" style="--ink-opacity:${isDissolving ? 1 : opacity}">
                ${escapeHtml(text)}
              </p>
            </button>
          </article>
        `;
      })
      .join('');

    els.streamList.querySelectorAll('[data-open-note]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-open-note');
        const target = notes.find((n) => n.id === id);
        if (target && target.stage < 4) openReader(target);
      });
    });

    if (preservedFocusNoteId && !openNoteId && active && subView === 'stream') {
      const restored = els.streamList.querySelector(`[data-open-note="${preservedFocusNoteId}"]`);
      if (restored instanceof HTMLElement) {
        restored.focus({ preventScroll: true });
      }
    }
  }

  async function triggerStreamCopyPenalty(note) {
    if (!note || note.stage >= 4 || streamDissolvingIds.has(note.id)) return;
    if (note.stage >= 3) {
      streamWhispers.set(note.id, '残影难留，莫再强求');
      renderStream();
      setTimeout(() => {
        streamWhispers.delete(note.id);
        renderStream();
      }, 2400);
      return;
    }

    streamDissolvingIds.add(note.id);
    streamWhispers.set(note.id, '执念过重，试图留存之字已散');
    renderStream();

    await Promise.all([
      forceCollapseNoteById(note.id, 'copy_penalty'),
      new Promise((r) => setTimeout(r, 1300))
    ]);

    streamDissolvingIds.delete(note.id);
    renderStream();
    setTimeout(() => {
      streamWhispers.delete(note.id);
      renderStream();
    }, 2200);
  }

  function openReader(note) {
    openNoteId = note.id;
    readerCollapsing = false;
    clearTimeout(obsessionTimer);
    pendingObsessionNoteId = null;

    const inc = updateLetheNoteById(note.id, (fresh) => {
      fresh.viewCount = (fresh.viewCount || 0) + 1;
      return true;
    });
    notes = inc.notes;
    const current = inc.note || note;

    const settings = getSettings();
    const effectiveNow = getEffectiveNow(settings);
    const opacity = Math.max(0.76, computeNoteInkOpacity(current, effectiveNow, settings.debugMode, settings.debugStartedAt));

    els.readerParticles.innerHTML = '';
    els.readerText.className = `lethe-reader-text ${current.stage === 3 ? 'is-stage3' : ''}`;
    els.readerText.style.opacity = String(opacity);
    els.readerText.textContent = current.content;
    els.readerWhisper.textContent =
      current.viewCount === OBSESSION_VIEW_LIMIT && current.stage < 3 ? '屡屡回望，墨意将散' : '';

    els.readerBackdrop.classList.add('open');
    readerFocus.activate();

    if (current.viewCount > OBSESSION_VIEW_LIMIT && current.stage < 3) {
      pendingObsessionNoteId = current.id;
      obsessionTimer = setTimeout(() => {
        obsessionTimer = null;
        if (pendingObsessionNoteId !== current.id) return;
        pendingObsessionNoteId = null;
        if (openNoteId === current.id) {
          void triggerReaderObsessionPenalty(current, '反复回望，执念已深，字句随之散去');
        } else {
          void forceCollapseNoteById(current.id, 'obsession_penalty').then(() => renderStream());
        }
      }, 280);
    }
  }

  function closeReader() {
    const closedId = openNoteId;
    const closingPendingId = pendingObsessionNoteId;
    if (closingPendingId) {
      clearTimeout(obsessionTimer);
      obsessionTimer = null;
      pendingObsessionNoteId = null;
      // Closing quickly with Esc or click cannot bypass the 4th-view forced dissolution
      void forceCollapseNoteById(closingPendingId, 'obsession_penalty').then(() => renderStream());
    }
    openNoteId = null;
    readerCollapsing = false;
    els.readerBackdrop.classList.remove('open');
    renderStream();
    const reopenedBtn = closedId
      ? els.streamList.querySelector(`[data-open-note="${closedId}"]`)
      : null;
    if (reopenedBtn instanceof HTMLElement && active && subView === 'stream') {
      readerFocus.deactivate({ restoreFocus: false });
      requestAnimationFrame(() => reopenedBtn.focus({ preventScroll: true }));
    } else {
      readerFocus.deactivate();
    }
  }

  async function triggerReaderObsessionPenalty(note, message) {
    if (readerCollapsing || !note) return;
    if (note.stage >= 3) {
      els.readerWhisper.textContent = '残影难留，莫再强求';
      return;
    }

    readerCollapsing = true;
    els.readerWhisper.textContent = message;
    els.readerParticles.innerHTML = buildDustParticlesHtml(note.seed || 0.5);
    els.readerText.classList.add('ink-dissolve');

    const [updated] = await Promise.all([
      forceCollapseNoteById(note.id, 'obsession_penalty'),
      new Promise((r) => setTimeout(r, 1400))
    ]);

    if (openNoteId !== note.id) return;
    els.readerParticles.innerHTML = '';
    els.readerText.className = 'lethe-reader-text is-stage3 ink-emerge';
    els.readerText.style.opacity = '0.92';
    els.readerText.textContent = updated?.content || '';
    renderStream();
  }

  function maybeShowFlashback() {
    if (flashbackChecked) return;
    flashbackChecked = true;
    const candidate = pickFlashbackCandidate(notes, false);
    if (!candidate) return;
    flashbackNoteId = candidate.id;
    els.flashbackText.textContent = candidate.content;
    els.flashback.classList.remove('hidden');
  }

  async function handleSink() {
    const trimmed = draft.trim();
    if (!trimmed || sinking) return;
    sinking = true;
    els.textarea.classList.add('paper-sink');
    audio.playWaterSink();

    await new Promise((r) => setTimeout(r, 560));

    const newNote = {
      id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      content: trimmed,
      stage: 1,
      createdAt: Date.now(),
      viewCount: 0,
      seed: Math.random()
    };
    const saved = appendLetheNote(newNote);
    els.textarea.classList.remove('paper-sink');
    sinking = false;

    if (!saved.ok) {
      notes = saved.notes;
      syncWriteFooter('本地存储已满或受限，草稿已保留，未能沉入');
      return;
    }

    notes = saved.notes;
    draft = '';
    els.textarea.value = '';
    autoGrowTextarea();
    syncWriteFooter('已沉入过往');
    if (subView === 'stream') {
      renderStream();
    }
    setTimeout(() => {
      if (!draft.trim()) syncWriteFooter(null);
    }, 2200);
  }

  async function handleSendToDazun() {
    const trimmed = draft.trim();
    if (!trimmed || sinking) return;
    sinking = true;
    els.textarea.classList.add('paper-drift-right');
    audio.playWaterSink();

    await new Promise((r) => setTimeout(r, 420));

    draft = '';
    els.textarea.value = '';
    els.textarea.classList.remove('paper-drift-right');
    autoGrowTextarea();
    sinking = false;
    syncWriteFooter(null);

    // Cross-realm Linkage #2: 顺水入樽 (忘 → 游)
    onSendToDazun(trimmed);
  }

  // Event listeners
  els.tabs.forEach((btn) => {
    btn.addEventListener('click', () => switchSubView(btn.getAttribute('data-lethe-tab')));
  });

  els.textarea.addEventListener('input', () => {
    draft = els.textarea.value;
    autoGrowTextarea();
    syncWriteFooter(null);
  });

  els.textarea.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      void handleSink();
    }
  });

  els.sinkBtn.addEventListener('click', () => void handleSink());
  els.toDazunBtn.addEventListener('click', () => void handleSendToDazun());
  els.readerClose.addEventListener('click', closeReader);
  els.readerBackdrop.addEventListener('click', (e) => {
    if (e.target === els.readerBackdrop) closeReader();
  });

  els.flashbackDismiss.addEventListener('click', () => {
    const id = flashbackNoteId;
    els.flashback.classList.add('hidden');
    flashbackNoteId = null;
    if (id) {
      const res = updateLetheNoteById(id, (fresh) => {
        if (fresh.stage >= 4) return false;
        fresh.stage = 4;
        fresh.content = '';
        return true;
      });
      notes = res.notes;
      if (res.changed) {
        bus.publishCrossEvent('note_dissolved', { reason: 'flashback_dismissed' });
        renderStream();
      }
    }
  });

  // Keep open Lethe tabs in sync when another tab writes or weathers notes
  window.addEventListener('storage', (e) => {
    if (e.key === ZIFEIYU_KEYS.LETHE_NOTES) {
      notes = loadLetheNotes();
      if (active && subView === 'stream') renderStream();
    }
  });

  // Full-chain anti-obsession copy/cut interception (desktop + mobile WebView menus)
  function handleGlobalCopyOrCut(e) {
    if (!active) return;

    // 1. Inside Reader Modal
    if (openNoteId) {
      e.preventDefault();
      e.clipboardData?.setData('text/plain', '');
      window.getSelection()?.removeAllRanges();
      const target = notes.find((n) => n.id === openNoteId);
      if (target) {
        void triggerReaderObsessionPenalty(target, '执念过重，试图留存之字已散');
      }
      return;
    }

    // 2. Inside Stream List
    if (subView === 'stream') {
      const targetIds = new Set();
      const fromTarget = findNoteIdFromNode(e.target instanceof Node ? e.target : null);
      if (fromTarget) targetIds.add(fromTarget);

      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        const sId = findNoteIdFromNode(range.startContainer);
        const eId = findNoteIdFromNode(range.endContainer);
        if (sId) targetIds.add(sId);
        if (eId) targetIds.add(eId);
        els.streamList.querySelectorAll('article[data-note-id]').forEach((el) => {
          try {
            if (range.intersectsNode(el)) {
              const id = el.getAttribute('data-note-id');
              if (id) targetIds.add(id);
            }
          } catch {
            // ignore detached range
          }
        });
      }

      if (targetIds.size > 0) {
        e.preventDefault();
        e.clipboardData?.setData('text/plain', '');
        sel?.removeAllRanges();
        for (const id of targetIds) {
          const matched = notes.find((n) => n.id === id);
          if (matched && matched.stage < 4) {
            void triggerStreamCopyPenalty(matched);
          }
        }
      }
    }
  }

  document.addEventListener('copy', handleGlobalCopyOrCut, true);
  document.addEventListener('cut', handleGlobalCopyOrCut, true);

  function startDebugPolling() {
    stopDebugPolling();
    if (getSettings().debugMode) {
      debugInterval = setInterval(() => {
        if (active && !document.hidden) {
          void runWeatheringPass();
        }
      }, 15_000);
    }
  }

  function stopDebugPolling() {
    if (debugInterval) {
      clearInterval(debugInterval);
      debugInterval = null;
    }
  }

  return {
    activate() {
      active = true;
      notes = loadLetheNotes();
      void runWeatheringPass();
      maybeShowFlashback();
      startDebugPolling();
      if (subView === 'stream') {
        renderStream();
      } else {
        autoGrowTextarea();
        syncWriteFooter(null);
      }
    },
    deactivate() {
      active = false;
      closeReader();
      stopDebugPolling();
    },
    onSettingsChanged() {
      if (active) {
        startDebugPolling();
        void runWeatheringPass();
        if (subView === 'stream') renderStream();
      }
    },
    onVisibilityChange(hidden) {
      if (!hidden && active) {
        void runWeatheringPass();
      }
    },
    fastForwardWeathering() {
      void runWeatheringPass();
    },
    handleEscape() {
      if (openNoteId) {
        closeReader();
        return true;
      }
      return false;
    }
  };
}
