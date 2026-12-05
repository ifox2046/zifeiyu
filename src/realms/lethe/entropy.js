export const DAY_MS = 24 * 60 * 60 * 1000;
export const MINUTE_MS = 60 * 1000;

export const STAGE_THRESHOLDS = {
  STAGE_2: 3,  // 3 days (or 3 minutes in Debug Mode)
  STAGE_3: 7,  // 7 days (or 7 minutes in Debug Mode)
  STAGE_4: 30  // 30 days (or 30 minutes in Debug Mode)
};

export const OBSESSION_VIEW_LIMIT = 3;
export const FLASHBACK_PROBABILITY = 0.15;

export function getEffectiveNow(settings, realNow = Date.now()) {
  if (!settings?.debugMode) {
    return realNow;
  }
  return realNow + Math.max(0, settings.debugTimeOffsetMs || 0);
}

/**
 * Compute note age in entropy units (days in normal mode, minutes in debug mode).
 * Pre-existing notes retain real-day elapsed time prior to debugStartedAt.
 */
export function getNoteAgeUnits(createdAt, effectiveNow, debugMode, debugStartedAt = null) {
  if (!debugMode) {
    return Math.max(0, effectiveNow - createdAt) / DAY_MS;
  }
  if (debugStartedAt !== null && createdAt < debugStartedAt) {
    const realPartMs = Math.max(0, Math.min(effectiveNow, debugStartedAt) - createdAt);
    const debugPartMs = Math.max(0, effectiveNow - debugStartedAt);
    return realPartMs / DAY_MS + debugPartMs / MINUTE_MS;
  }
  return Math.max(0, effectiveNow - createdAt) / MINUTE_MS;
}

export function computeTargetStage(createdAt, effectiveNow, debugMode, debugStartedAt = null) {
  const age = getNoteAgeUnits(createdAt, effectiveNow, debugMode, debugStartedAt);
  if (age >= STAGE_THRESHOLDS.STAGE_4) return 4;
  if (age >= STAGE_THRESHOLDS.STAGE_3) return 3;
  if (age >= STAGE_THRESHOLDS.STAGE_2) return 2;
  return 1;
}

export function computeNoteInkOpacity(note, effectiveNow, debugMode, debugStartedAt = null) {
  if (note.stage === 1) {
    const age = getNoteAgeUnits(note.createdAt, effectiveNow, debugMode, debugStartedAt);
    const progress = Math.min(1, Math.max(0, age / STAGE_THRESHOLDS.STAGE_2));
    return Number(Math.max(0.72, Math.min(0.96, 0.96 - progress * 0.24)).toFixed(3));
  }
  if (note.stage === 2) return 0.78;
  if (note.stage === 3) return 0.72;
  return 0.22;
}

export function formatApproximateAge(createdAt, effectiveNow, debugMode, debugStartedAt = null) {
  const age = getNoteAgeUnits(createdAt, effectiveNow, debugMode, debugStartedAt);
  if (debugMode) {
    if (age < 1) return '方才';
    if (age < 3) return '片刻前';
    if (age < 7) return '数刻前';
    if (age < 30) return '稍早前';
    return '久远';
  }
  if (age < 1) return '今日';
  if (age < 3) return '近两日';
  if (age < 7) return '数日前';
  if (age < 30) return '七日外';
  return '逾月';
}

export function pickFlashbackCandidate(notes, force = false, randomFn = Math.random) {
  const stage3Notes = notes.filter((n) => n.stage === 3 && n.content.trim().length > 0);
  if (!stage3Notes.length) return null;
  if (!force && randomFn() >= FLASHBACK_PROBABILITY) return null;
  const idx = Math.floor(randomFn() * stage3Notes.length) % stage3Notes.length;
  return stage3Notes[idx] ?? null;
}
