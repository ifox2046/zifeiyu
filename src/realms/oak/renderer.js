import { getCanvasPalette, getPaperTile } from '../../core/theme.js';

export function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function getAssetUrl(relPath) {
  const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${relPath.replace(/^\/+/, '')}`;
}

function parseHexRgb(hex) {
  const clean = String(hex || '#332E28').replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function lerpHex(hexA, hexB, t) {
  const clamped = Math.max(0, Math.min(1, t));
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  return `rgb(${Math.round(r1 + (r2 - r1) * clamped)}, ${Math.round(g1 + (g2 - g1) * clamped)}, ${Math.round(b1 + (b2 - b1) * clamped)})`;
}

// ---------------------------------------------------------------------------
// Lazy-loaded Song-dynasty transparent WebP asset bank + night-ink tint cache
// ---------------------------------------------------------------------------
const assetBank = {
  trunk: null,
  foliage: null,
  mtn: null,
  traveler: null,
  shade: null,
  started: false
};
const nightTintCache = new Map();

function ensureOakAssetsLoaded() {
  if (assetBank.started || typeof Image === 'undefined') return;
  assetBank.started = true;

  const entries = [
    ['trunk', getAssetUrl('assets/oak/oak-trunk.webp')],
    ['foliage', getAssetUrl('assets/oak/oak-foliage.webp')],
    ['mtn', getAssetUrl('assets/oak/mountains-mist.webp')],
    ['traveler', getAssetUrl('assets/oak/oak-traveler.webp')],
    ['shade', getAssetUrl('assets/oak/oak-shade.webp')]
  ];

  for (const [key, src] of entries) {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    assetBank[key] = img;
  }
}

export function waitForOakAssets() {
  ensureOakAssetsLoaded();
  const list = [assetBank.trunk, assetBank.foliage, assetBank.mtn, assetBank.traveler, assetBank.shade].filter(Boolean);
  return Promise.all(
    list.map((img) => {
      if (img.complete) return Promise.resolve();
      return new Promise((resolve) => {
        img.addEventListener('load', resolve, { once: true });
        img.addEventListener('error', resolve, { once: true });
      });
    })
  );
}

function isImgReady(img) {
  return Boolean(img && img.complete && img.naturalWidth > 0);
}

/**
 * Create an offscreen moonlit silver-ink tinted version of a Song-dynasty asset for 夜宣 (themeId === 'ink').
 */
function getNightTintedCanvas(key, img, targetRgb, alphaScale = 0.9) {
  if (typeof document === 'undefined' || !isImgReady(img)) return null;
  const cacheKey = `${key}:${targetRgb.join(',')}:${alphaScale}`;
  if (nightTintCache.has(cacheKey)) return nightTintCache.get(cacheKey);

  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);

  try {
    const imgData = g.getImageData(0, 0, w, h);
    const d = imgData.data;
    const [tr, tg, tb] = targetRgb;
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3];
      if (a === 0) continue;
      const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
      const shade = 0.46 + (1 - lum) * 0.48;
      d[i] = Math.min(255, Math.round(tr * shade));
      d[i + 1] = Math.min(255, Math.round(tg * shade));
      d[i + 2] = Math.min(255, Math.round(tb * shade));
      d[i + 3] = Math.min(255, Math.round(a * alphaScale));
    }
    g.putImageData(imgData, 0, 0);
  } catch {
    // Graceful fallback if canvas readback is restricted
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = `rgb(${targetRgb.join(',')})`;
    g.fillRect(0, 0, w, h);
  }

  nightTintCache.set(cacheKey, c);
  return c;
}

/**
 * Draw dynamically grown extra crooked limbs (from 试以斧斤) so the tree keeps growing wilder.
 */
function drawCalligraphicBranch(ctx, b, dx, dy, pal, scale) {
  const x1 = b.x1 + dx * 0.35;
  const y1 = b.y1 + dy * 0.35;
  const cx = b.cx + dx * 0.7;
  const cy = b.cy + dy * 0.7;
  const x2 = b.x2 + dx;
  const y2 = b.y2 + dy;

  const steps = b.depth <= 1 ? 10 : 7;
  const leftPts = [];
  const rightPts = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    const px = inv * inv * x1 + 2 * inv * t * cx + t * t * x2;
    const py = inv * inv * y1 + 2 * inv * t * cy + t * t * y2;

    const tx = 2 * inv * (cx - x1) + 2 * t * (x2 - cx);
    const ty = 2 * inv * (cy - y1) + 2 * t * (y2 - cy);
    const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len;
    const ny = tx / len;

    const gnarlWave =
      b.isRoot || b.depth > 2
        ? 1
        : 1 + Math.sin(t * Math.PI * 3 + b.phase) * 0.11 + Math.cos(t * Math.PI * 5 + b.phase) * 0.05;
    const halfW = ((b.w1 * (1 - t) + b.w2 * t) * 0.5) * gnarlWave;

    leftPts.push({ x: px + nx * halfW, y: py + ny * halfW });
    rightPts.push({ x: px - nx * halfW, y: py - ny * halfW });
  }

  const startColor = lerpHex(pal.trunk, pal.trunkEdge, 0.2);
  const endColor = lerpHex(pal.trunk, pal.trunkEdge, 0.62);
  const branchGrad = ctx.createLinearGradient(x1, y1, x2, y2);
  branchGrad.addColorStop(0, startColor);
  branchGrad.addColorStop(1, endColor);

  ctx.fillStyle = branchGrad;
  ctx.beginPath();
  ctx.moveTo(leftPts[0].x, leftPts[0].y);
  for (let i = 1; i < leftPts.length; i++) ctx.lineTo(leftPts[i].x, leftPts[i].y);
  for (let i = rightPts.length - 1; i >= 0; i--) ctx.lineTo(rightPts[i].x, rightPts[i].y);
  ctx.closePath();
  ctx.fill();
}

function drawRestingTraveler(ctx, x, y, scale, pal) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = pal.figure;

  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.ellipse(-2, 4.5, 18, 5.5, -0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(0, -18.5, 4.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-9, 2.5);
  ctx.quadraticCurveTo(-7, -11, 0, -13.5);
  ctx.quadraticCurveTo(9, -11, 11.5, 2.5);
  ctx.quadraticCurveTo(2, 4.5, -9, 2.5);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = pal.figure;
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-16.5, 1.5);
  ctx.quadraticCurveTo(-8.5, -5.5, -0.5, 1.5);
  ctx.stroke();

  ctx.restore();
}

// Curated anchor layout wrapping the Song-dynasty gnarled oak crown naturally
const CROWN_FOLIAGE_SLOTS = [
  { rx: -0.29, ry: -0.46, size: 0.37, rot: -0.28, flip: false, layer: 'back', phase: 0.4 },
  { rx: -0.14, ry: -0.68, size: 0.41, rot: 0.18, flip: true, layer: 'back', phase: 1.5 },
  { rx: 0.16, ry: -0.66, size: 0.40, rot: -0.14, flip: false, layer: 'back', phase: 2.7 },
  { rx: 0.30, ry: -0.45, size: 0.36, rot: 0.32, flip: true, layer: 'back', phase: 3.9 },
  { rx: -0.02, ry: -0.76, size: 0.45, rot: 0.05, flip: false, layer: 'front', phase: 1.1 },
  { rx: -0.22, ry: -0.58, size: 0.38, rot: -0.22, flip: true, layer: 'front', phase: 2.2 },
  { rx: 0.21, ry: -0.53, size: 0.39, rot: 0.24, flip: false, layer: 'front', phase: 4.4 },
  { rx: -0.05, ry: -0.54, size: 0.34, rot: -0.08, flip: true, layer: 'front', phase: 5.2 }
];

// Additional Song-ink foliage clusters distributed across 16 varied outer-limb spots (alternating left/right/top)
const EXTRA_CROWN_FOLIAGE_SLOTS = [
  { rx: -0.38, ry: -0.42, size: 0.27, rot: -0.36, flip: true, phase: 0.9 },
  { rx: 0.37, ry: -0.44, size: 0.27, rot: 0.34, flip: false, phase: 2.1 },
  { rx: -0.23, ry: -0.76, size: 0.29, rot: -0.16, flip: false, phase: 3.3 },
  { rx: 0.26, ry: -0.72, size: 0.29, rot: 0.20, flip: true, phase: 4.5 },
  { rx: -0.35, ry: -0.58, size: 0.28, rot: -0.25, flip: false, phase: 5.1 },
  { rx: 0.35, ry: -0.58, size: 0.28, rot: 0.28, flip: true, phase: 1.8 },
  { rx: -0.11, ry: -0.83, size: 0.27, rot: -0.12, flip: true, phase: 4.1 },
  { rx: 0.43, ry: -0.50, size: 0.24, rot: 0.40, flip: true, phase: 3.6 },
  { rx: -0.43, ry: -0.50, size: 0.24, rot: -0.42, flip: false, phase: 2.8 },
  { rx: 0.13, ry: -0.81, size: 0.27, rot: 0.14, flip: false, phase: 0.6 },
  { rx: -0.28, ry: -0.36, size: 0.24, rot: -0.30, flip: true, phase: 5.7 },
  { rx: 0.29, ry: -0.38, size: 0.24, rot: 0.32, flip: false, phase: 1.3 },
  { rx: -0.31, ry: -0.68, size: 0.26, rot: -0.22, flip: true, phase: 2.4 },
  { rx: 0.31, ry: -0.66, size: 0.26, rot: 0.24, flip: false, phase: 4.9 },
  { rx: -0.17, ry: -0.62, size: 0.25, rot: -0.10, flip: false, phase: 1.5 },
  { rx: 0.19, ry: -0.60, size: 0.25, rot: 0.12, flip: true, phase: 3.9 }
];

const AXE_STRIKE_POINTS = [
  { rx: -0.04, ry: -0.28, badgeRx: -0.23 },
  { rx: 0.06, ry: -0.34, badgeRx: 0.24 },
  { rx: -0.08, ry: -0.38, badgeRx: -0.25 },
  { rx: 0.02, ry: -0.22, badgeRx: 0.23 }
];

// Curated undersides of visible painted boughs on oak-trunk.webp for 执念挂签 (alternating left/right, wide spread)
const HANGING_BRANCH_ANCHORS = [
  { rx: -0.37, ry: -0.43 }, // 0: far-left lower drooping bough
  { rx: 0.37, ry: -0.45 },  // 1: far-right outer branch tip
  { rx: -0.23, ry: -0.46 }, // 2: mid-left crooked limb arch
  { rx: 0.25, ry: -0.39 },  // 3: right sweeping main bough underside
  { rx: -0.32, ry: -0.58 }, // 4: left mid-high bough
  { rx: 0.31, ry: -0.58 },  // 5: right mid-high bough
  { rx: -0.15, ry: -0.53 }, // 6: inner-left upper arch
  { rx: 0.16, ry: -0.50 }   // 7: inner-right mid branch
];

export function renderOakScene(ctx, options) {
  ensureOakAssetsLoaded();

  const {
    width,
    height,
    themeId,
    geometry,
    shade = 320,
    gnarlLevel = 0,
    growthFactor = null,
    time = 0,
    nowMs = Date.now(),
    windStrength = 0.45,
    resolvedTags = [],
    leaves = [],
    fireflies = [],
    ripples = [],
    rainDrops = [],
    rainRipples = [],
    rainLevel = 0,
    measureEffect = null,
    axeEffect = null,
    sproutBlooms = [],
    restMode = false,
    sleepDimAlpha = 0,
    reducedMotion = false,
    drawSky = true,
    orbPosition = { xRatio: 0.76, yRatio: 0.22 }
  } = options;

  const pal = getCanvasPalette(themeId);
  const groundY = geometry.groundY;
  const cx = geometry.cx;
  const scale = geometry.scale || 1;
  const isNight = themeId === 'ink';

  // 0. Sky + Xuan paper texture
  if (drawSky) {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
    skyGrad.addColorStop(0, pal.bgTop);
    skyGrad.addColorStop(1, pal.bgBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.clearRect(0, 0, width, height);
  }

  const tile = getPaperTile(themeId);
  if (tile) {
    const pat = ctx.createPattern(tile, 'repeat');
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, width, height);
    }
  }

  // 1. Pale misty sun or moon
  const orbX = width * orbPosition.xRatio;
  const orbY = height * orbPosition.yRatio;
  const orbR = Math.min(width, height) * 0.062;
  const orbGrad = ctx.createRadialGradient(orbX, orbY, orbR * 0.2, orbX, orbY, orbR * 2.8);
  orbGrad.addColorStop(0, pal.moon);
  orbGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = orbGrad;
  ctx.beginPath();
  ctx.arc(orbX, orbY, orbR * 2.8, 0, Math.PI * 2);
  ctx.fill();

  if (isNight) {
    ctx.fillStyle = pal.moon;
    ctx.beginPath();
    ctx.arc(orbX, orbY, orbR * 0.72, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Song-dynasty Mi-style distant ink mountains (matching Dazun handscroll)
  if (isImgReady(assetBank.mtn)) {
    const mtnDraw = isNight
      ? getNightTintedCanvas('mtn', assetBank.mtn, [186, 198, 204], 0.42)
      : assetBank.mtn;
    if (mtnDraw) {
      const mtnW = Math.max(width * 1.06, 860 * scale);
      const mtnH = mtnW * (assetBank.mtn.naturalHeight / assetBank.mtn.naturalWidth);
      ctx.save();
      ctx.globalAlpha = isNight ? 0.88 : themeId === 'antique' ? 0.42 : 0.48;
      ctx.drawImage(mtnDraw, (width - mtnW) * 0.5, groundY - mtnH * 0.86, mtnW, mtnH);
      ctx.restore();
    }
  }

  // 2b. Subtle mountain rain-mist veil when 微雨听风 is active
  if (rainLevel > 0.03) {
    ctx.save();
    const mistGrad = ctx.createLinearGradient(0, 0, 0, groundY + 40 * scale);
    if (isNight) {
      mistGrad.addColorStop(0, `rgba(176, 196, 202, ${(0.065 * rainLevel).toFixed(4)})`);
      mistGrad.addColorStop(0.6, `rgba(148, 168, 174, ${(0.04 * rainLevel).toFixed(4)})`);
      mistGrad.addColorStop(1, 'rgba(148, 168, 174, 0)');
    } else {
      mistGrad.addColorStop(0, `rgba(74, 96, 102, ${(0.058 * rainLevel).toFixed(4)})`);
      mistGrad.addColorStop(0.55, `rgba(92, 112, 116, ${(0.035 * rainLevel).toFixed(4)})`);
      mistGrad.addColorStop(1, 'rgba(92, 112, 116, 0)');
    }
    ctx.fillStyle = mistGrad;
    ctx.fillRect(0, 0, width, groundY + 40 * scale);
    ctx.restore();
  }

  // Song-dynasty wet-on-wet dappled ink tree shade (破墨晕染斑驳树荫)
  const shadeW = Math.min(width * 0.84, (360 + shade * 0.48) * scale);
  if (isImgReady(assetBank.shade)) {
    const shadeDraw = isNight
      ? getNightTintedCanvas('shade', assetBank.shade, [10, 14, 18], 0.92)
      : assetBank.shade;
    if (shadeDraw) {
      const shadeH = shadeW * (assetBank.shade.naturalHeight / assetBank.shade.naturalWidth);
      ctx.save();
      ctx.globalAlpha = isNight ? 0.52 : themeId === 'antique' ? 0.24 : 0.22;
      ctx.drawImage(shadeDraw, cx - shadeW * 0.5, groundY - shadeH * 0.22 + 12 * scale, shadeW, shadeH);
      ctx.restore();
    }
  }

  // Compute responsive tree dimensions: starts slightly compact so real growth from
  // 试以斧斤 / 匠石量材 / offline time stays permanently larger without ever colliding with whisper text
  const isPostcard = height >= 1400 && height > width;
  const whisperClearY = isPostcard ? 320 : width < 640 ? 196 : 178;
  const maxTreeHForSky = Math.max(210, (groundY - whisperClearY) / 1.01);
  const computedGrowth =
    growthFactor ??
    1 + Math.min(0.22, Math.max(0, (shade - 320) / 1500) + Math.min(0.14, gnarlLevel * 0.018));

  let axeShake = 0;
  let axeProgress = -1;
  if (axeEffect && nowMs >= axeEffect.startedAt) {
    axeProgress = (nowMs - axeEffect.startedAt) / (axeEffect.durationMs || 1750);
    if (axeProgress <= 1) {
      // Brief bark impact tremor on strike; growth itself is permanent (never shrinks back)
      if (!reducedMotion && axeProgress < 0.24) {
        axeShake = Math.sin(axeProgress * Math.PI * 16) * (1 - axeProgress / 0.24) * 0.022;
      }
    } else {
      axeProgress = -1;
    }
  }
  const baseTreeH = Math.min(height * 0.51, 365 * scale);
  const treeH = Math.min(maxTreeHForSky, baseTreeH * computedGrowth);
  const trunkImg = assetBank.trunk;
  const foliageImg = assetBank.foliage;
  const treeW = isImgReady(trunkImg)
    ? treeH * (trunkImg.naturalWidth / trunkImg.naturalHeight)
    : treeH * 1.33;
  const trunkBaseY = groundY + 24 * scale;
  const trunkSwayRad = reducedMotion ? 0 : Math.sin(time * 0.65) * 0.0045 * windStrength + axeShake;

  const foliageSource = isImgReady(foliageImg)
    ? isNight
      ? getNightTintedCanvas('foliage', foliageImg, [158, 182, 174], 0.88)
      : foliageImg
    : null;

  function drawPaintedFoliageCluster(x, y, drawSize, baseRot, flipX, phase, swayScale, alpha) {
    if (!foliageSource) return;
    const swayX = reducedMotion ? 0 : Math.sin(time * 1.05 + phase) * (3.2 + windStrength * 6.0) * scale * swayScale;
    const swayY = reducedMotion ? 0 : Math.cos(time * 0.85 + phase) * 1.8 * scale;
    const rot = reducedMotion ? baseRot : baseRot + Math.sin(time * 0.7 + phase) * 0.032 * windStrength;
    const h = drawSize * (foliageImg.naturalHeight / foliageImg.naturalWidth);

    ctx.save();
    ctx.translate(x + swayX, y + swayY);
    ctx.rotate(rot);
    if (flipX) ctx.scale(-1, 1);
    ctx.globalAlpha = alpha;
    ctx.drawImage(foliageSource, -drawSize * 0.5, -h * 0.5, drawSize, h);
    ctx.restore();
  }

  // 3. Back Song-dynasty foliage wash layer (淡墨远叶)
  for (const slot of CROWN_FOLIAGE_SLOTS) {
    if (slot.layer !== 'back') continue;
    drawPaintedFoliageCluster(
      cx + slot.rx * treeW,
      groundY + slot.ry * treeH,
      slot.size * treeW,
      slot.rot,
      slot.flip,
      slot.phase,
      0.88,
      isNight ? 0.68 : 0.76
    );
  }

  // 4. Song-dynasty hand-painted ancient gnarled oak trunk (李成郭熙枯木主干)
  const { branches = [] } = geometry;
  const extraCount = branches.filter((b) => b.isExtra).length;
  if (isImgReady(trunkImg)) {
    const trunkDraw = isNight
      ? getNightTintedCanvas('trunk', trunkImg, [182, 178, 166], 0.94)
      : trunkImg;
    if (trunkDraw) {
      ctx.save();
      ctx.translate(cx, trunkBaseY);
      // Gentle living breathing sway + defiant spring recoil on axe strike
      ctx.rotate(trunkSwayRad);
      ctx.drawImage(trunkDraw, -treeW * 0.5, -treeH, treeW, treeH);
      ctx.restore();
    }
  } else {
    // Graceful vector fallback before WebP decodes (or offline without art cache)
    for (const b of branches) {
      drawCalligraphicBranch(ctx, b, 0, 0, pal, scale);
    }
  }

  // 5. Front concentrated Song-dynasty ink foliage clusters (浓墨点叶)
  for (const slot of CROWN_FOLIAGE_SLOTS) {
    if (slot.layer !== 'front') continue;
    drawPaintedFoliageCluster(
      cx + slot.rx * treeW,
      groundY + slot.ry * treeH,
      slot.size * treeW,
      slot.rot,
      slot.flip,
      slot.phase,
      1.06,
      isNight ? 0.78 : 0.86
    );
  }

  // 6. Lush Song-ink foliage expansion across varied outer limbs (never repeating the same spot)
  const slotCount = EXTRA_CROWN_FOLIAGE_SLOTS.length;
  const bloomMap = new Map();
  for (const bl of sproutBlooms) {
    let idx = Math.abs(bl.slotIndex || 0) % slotCount;
    // If user clicked the canopy directly, bloom at the nearest outer-limb slot to their tap
    if (typeof bl.targetX === 'number' && typeof bl.targetY === 'number') {
      let bestDist = Infinity;
      for (let s = 0; s < slotCount; s++) {
        const sl = EXTRA_CROWN_FOLIAGE_SLOTS[s];
        const d = Math.hypot(cx + sl.rx * treeW - bl.targetX, groundY + sl.ry * treeH - bl.targetY);
        if (d < bestDist) {
          bestDist = d;
          idx = s;
        }
      }
    }
    const p = Math.max(0, Math.min(1, (nowMs - bl.startedAt) / (bl.durationMs || 1100)));
    bloomMap.set(idx, p);
  }
  const visibleExtra = Math.min(slotCount, Math.max(extraCount, gnarlLevel));
  if (visibleExtra > 0 || bloomMap.size > 0) {
    for (let i = 0; i < slotCount; i++) {
      const isActiveBloom = bloomMap.has(i);
      if (i >= visibleExtra && !isActiveBloom) continue;
      const slot = EXTRA_CROWN_FOLIAGE_SLOTS[i];
      const bp = isActiveBloom && !reducedMotion ? bloomMap.get(i) : 1;
      const bloomScale = bp < 1 ? 0.18 + Math.sin(bp * Math.PI * 0.65) * 0.96 : 1;
      const fx = cx + slot.rx * treeW;
      const fy = groundY + slot.ry * treeH;
      drawPaintedFoliageCluster(
        fx,
        fy,
        slot.size * treeW * bloomScale,
        slot.rot,
        slot.flip,
        slot.phase,
        1.1,
        (isNight ? 0.70 : 0.78) * Math.min(1, bp * 1.45)
      );
      if (!reducedMotion && bp < 0.92) {
        ctx.save();
        ctx.strokeStyle = isNight ? 'rgba(180, 212, 196, 0.48)' : 'rgba(66, 98, 78, 0.42)';
        ctx.globalAlpha = (1 - bp) * 0.9;
        ctx.lineWidth = 1.3;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(fx, fy, (16 + bp * 40) * scale, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // 6b. 「试以斧斤」calligraphic axe deflection arc, rebound rings & crisp floating seal mark
  if (axeProgress >= 0 && axeProgress <= 1) {
    const spSpec = AXE_STRIKE_POINTS[Math.abs(axeEffect?.strikeIndex || 0) % AXE_STRIKE_POINTS.length];
    const strikeX = cx + treeW * spSpec.rx;
    const strikeY = groundY + treeH * spSpec.ry;
    ctx.save();
    if (!reducedMotion && axeProgress < 0.5) {
      const sp = axeProgress / 0.5;
      // Primary vermilion ink slash bouncing off the gnarled bark
      ctx.strokeStyle = pal.sealRed;
      ctx.globalAlpha = (1 - sp) * 0.92;
      ctx.lineWidth = 3.2 * (1 - sp * 0.45);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(strikeX - 58 * scale, strikeY - 28 * scale);
      ctx.quadraticCurveTo(strikeX - 8 * scale, strikeY - 6 * scale, strikeX + 52 * scale, strikeY + 24 * scale);
      ctx.stroke();

      // Rebound spark flicks flying off the trunk
      ctx.lineWidth = 1.6;
      const flick = (14 + sp * 46) * scale;
      ctx.beginPath();
      ctx.moveTo(strikeX - flick * 0.5, strikeY - flick * 0.6);
      ctx.lineTo(strikeX - flick * 0.9, strikeY - flick * 1.1);
      ctx.moveTo(strikeX + flick * 0.5, strikeY - flick * 0.4);
      ctx.lineTo(strikeX + flick * 1.0, strikeY - flick * 0.85);
      ctx.stroke();
    }
    // Double rebounding ink-wash concentric rings
    if (!reducedMotion) {
      const ringAlpha = Math.max(0, 1 - axeProgress);
      ctx.strokeStyle = isNight ? 'rgba(232, 226, 214, 0.65)' : 'rgba(148, 52, 43, 0.48)';
      ctx.globalAlpha = ringAlpha * 0.85;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([14, 8, 20, 9]);
      ctx.beginPath();
      ctx.arc(strikeX, strikeY, (16 + axeProgress * 98) * scale, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Subtle rising Xuan-paper badge alternating sides of trunk
    const noteAlpha = axeProgress < 0.15 ? axeProgress / 0.15 : Math.max(0, 1 - (axeProgress - 0.35) / 0.65);
    if (noteAlpha > 0.02) {
      const badgeX = cx + treeW * spSpec.badgeRx;
      const badgeY = reducedMotion
        ? groundY - treeH * 0.22
        : groundY - treeH * 0.19 - axeProgress * 26 * scale;
      ctx.setLineDash([]);
      ctx.globalAlpha = noteAlpha * 0.92;
      ctx.font = '500 13px "Noto Serif SC", "Songti SC", "SimSun", "NSimSun", serif';
      const label = '不可伐 · 寿 +100 岁';
      const bw = ctx.measureText(label).width + 18;
      ctx.fillStyle = pal.tagBg;
      ctx.strokeStyle = pal.sealRed;
      ctx.lineWidth = 1;
      roundRectPath(ctx, badgeX - bw / 2, badgeY - 12, bw, 24, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = pal.sealRed;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, badgeX, badgeY);
    }
    ctx.restore();
  }

  // 6c. 「匠石量材」outer-perimeter ink-line drafting calipers (墨斗准绳) resting on clean Xuan-paper sky
  if (measureEffect && nowMs >= measureEffect.startedAt) {
    const mp = (nowMs - measureEffect.startedAt) / (measureEffect.durationMs || 2200);
    if (mp >= 0 && mp <= 1) {
      const fadeIn = Math.min(1, mp / 0.16);
      const fadeOut = mp > 0.72 ? Math.max(0, (1 - mp) / 0.28) : 1;
      const alpha = fadeIn * fadeOut;
      const sweep = reducedMotion ? 1 : Math.min(1, mp / 0.38);

      const spanHalfMax = Math.min(width * 0.43, treeW * 0.45);
      const spanHalf = spanHalfMax * sweep;
      const topBarY = Math.max(158, groundY - treeH * 0.98 - 10 * scale);
      const sideBarX = Math.min(width - 26, cx + spanHalfMax + 14 * scale);
      const sideBottomY = topBarY + (groundY - topBarY) * sweep;

      ctx.save();
      ctx.globalAlpha = alpha * 0.88;
      ctx.strokeStyle = pal.sealRed;
      ctx.lineWidth = 1.25;
      ctx.setLineDash([6, 5]);

      // Horizontal canopy span caliper cleanly ABOVE the crown on open Xuan paper
      ctx.beginPath();
      ctx.moveTo(cx - spanHalf, topBarY);
      ctx.lineTo(cx + spanHalf, topBarY);
      // Vertical height plumb line cleanly OUTSIDE the right edge of the canopy
      ctx.moveTo(sideBarX, topBarY);
      ctx.lineTo(sideBarX, sideBottomY);
      ctx.stroke();

      // Solid end ticks & corner register marks
      ctx.setLineDash([]);
      const tick = 7 * scale;
      ctx.beginPath();
      ctx.moveTo(cx - spanHalf, topBarY - tick);
      ctx.lineTo(cx - spanHalf, topBarY + tick);
      ctx.moveTo(cx + spanHalf, topBarY - tick);
      ctx.lineTo(cx + spanHalf, topBarY + tick);
      ctx.moveTo(sideBarX - tick, topBarY);
      ctx.lineTo(sideBarX + tick, topBarY);
      ctx.moveTo(sideBarX - tick, sideBottomY);
      ctx.lineTo(sideBarX + tick, sideBottomY);
      ctx.stroke();

      // Crisp Song-edition caliper paper tags on open sky (100% legible)
      if (mp > 0.14) {
        ctx.font = '500 12.5px "Noto Serif SC", "Songti SC", "SimSun", "NSimSun", serif';
        const topLabel = '絜之百围 · 不中绳墨 · 有用度 0%';
        const tw = ctx.measureText(topLabel).width + 18;
        ctx.fillStyle = pal.tagBg;
        ctx.strokeStyle = pal.sealRed;
        ctx.lineWidth = 1;
        roundRectPath(ctx, cx - tw / 2, topBarY - 12, tw, 24, 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pal.sealRed;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(topLabel, cx, topBarY);
      }
      ctx.restore();
    }
  }

  // 7. Song-dynasty jianbi seated scholar resting under the oak shade (宋画减笔高士小憩)
  if (isImgReady(assetBank.traveler)) {
    const travDraw = isNight
      ? getNightTintedCanvas('traveler', assetBank.traveler, [188, 184, 174], 0.92)
      : assetBank.traveler;
    if (travDraw) {
      const tw = 96 * scale;
      const th = tw * (assetBank.traveler.naturalHeight / assetBank.traveler.naturalWidth);
      ctx.save();
      ctx.globalAlpha = isNight ? 0.90 : 0.95;
      ctx.drawImage(travDraw, cx + 68 * scale, groundY - th * 0.68 + 18 * scale, tw, th);
      ctx.restore();
    }
  } else {
    drawRestingTraveler(ctx, cx + 68 * scale, groundY + 14 * scale, Math.max(0.84, Math.min(1.28, scale)), pal);
  }

  // 8. Hanging burden charms (执念挂签) tied directly to painted Song-oak boughs & dissolving in breeze
  const cosSway = Math.cos(trunkSwayRad);
  const sinSway = Math.sin(trunkSwayRad);
  for (let i = 0; i < resolvedTags.length; i++) {
    const tag = resolvedTags[i];
    const alpha = Math.max(0, Math.min(1, tag.alpha ?? 1));
    if (alpha <= 0.01) continue;

    let tx = tag.x;
    let ty = tag.y;
    if (isImgReady(trunkImg)) {
      const anchor = HANGING_BRANCH_ANCHORS[(typeof tag.branchIndex === 'number' ? tag.branchIndex : i) % HANGING_BRANCH_ANCHORS.length];
      const lx = anchor.rx * treeW;
      const ly = anchor.ry * treeH;
      tx = cx + lx * cosSway - ly * sinSway;
      ty = trunkBaseY + lx * sinSway + ly * cosSway;
    }

    const swing = reducedMotion
      ? 0
      : Math.sin(time * 1.45 + tag.phase) * (0.09 + windStrength * 0.16 + (1 - alpha) * 0.08);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(tx, ty);
    ctx.rotate(swing);

    // Tiny vermilion silk knot tied right onto the painted limb
    ctx.fillStyle = pal.sealRed;
    ctx.beginPath();
    ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = pal.sealRed;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 20);
    ctx.stroke();

    const text = tag.text.length > 8 ? `${tag.text.slice(0, 8)}…` : tag.text;
    ctx.font = '11px "Noto Serif SC", "Songti SC", "SimSun", "NSimSun", serif';
    const tw = ctx.measureText(text).width + 14;
    ctx.fillStyle = pal.tagBg;
    ctx.strokeStyle = 'rgba(148, 52, 43, 0.45)';
    ctx.lineWidth = 1;
    roundRectPath(ctx, -tw / 2, 20, tw, 22, 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pal.tagText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 31);
    ctx.restore();
  }

  // 9. Fine slanted ink drizzle (two calligraphic depth layers + ground moisture ripples)
  if (rainDrops.length) {
    const slant = reducedMotion ? 0.22 : 0.2 + Math.min(0.18, windStrength * 0.065);
    const rainStrokeScale = Math.max(1, scale * 0.76);
    ctx.save();
    ctx.strokeStyle = pal.rain;
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.85 * rainStrokeScale;
    ctx.globalAlpha = 0.68;
    ctx.beginPath();
    for (let i = 0; i < rainDrops.length; i++) {
      const drop = rainDrops[i];
      if ((drop.layer || 0) !== 0) continue;
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x - drop.len * slant, drop.y + drop.len);
    }
    ctx.stroke();

    ctx.lineWidth = 1.15 * rainStrokeScale;
    ctx.globalAlpha = 0.96;
    ctx.beginPath();
    for (let i = 0; i < rainDrops.length; i++) {
      const drop = rainDrops[i];
      if ((drop.layer || 0) === 0) continue;
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x - drop.len * slant, drop.y + drop.len);
    }
    ctx.stroke();
    ctx.restore();
  }

  if (!reducedMotion && rainRipples.length) {
    ctx.save();
    ctx.lineWidth = 0.95;
    ctx.lineCap = 'round';
    for (const rr of rainRipples) {
      ctx.strokeStyle = isNight
        ? `rgba(196, 212, 208, ${(rr.alpha * 0.42).toFixed(4)})`
        : `rgba(74, 102, 98, ${(rr.alpha * 0.36).toFixed(4)})`;
      ctx.beginPath();
      ctx.ellipse(rr.x, rr.y, rr.rx, rr.rx * 0.24, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 10. Tapered calligraphic falling oak leaves
  if (!reducedMotion) {
    for (const lf of leaves) {
      ctx.save();
      ctx.translate(lf.x, lf.y);
      ctx.rotate(lf.rot);
      ctx.globalAlpha = Math.max(0, lf.alpha);
      ctx.fillStyle = lf.inkLeaf ? pal.trunk : pal.leaf;
      ctx.beginPath();
      ctx.moveTo(-lf.size * 1.15, 0);
      ctx.quadraticCurveTo(0, -lf.size * 0.62, lf.size * 1.15, 0);
      ctx.quadraticCurveTo(0, lf.size * 0.56, -lf.size * 1.15, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // 11. Night fireflies / rest-mode motes
  if ((isNight || restMode) && fireflies.length) {
    for (const f of fireflies) {
      const glow = 0.28 + 0.52 * (0.5 + 0.5 * Math.sin(time * 2.2 + f.phase));
      ctx.fillStyle = isNight
        ? `rgba(235, 224, 152, ${glow})`
        : `rgba(120, 148, 126, ${glow * 0.55})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 12. Broken calligraphic tap ink ripples
  for (const rp of ripples) {
    ctx.save();
    ctx.strokeStyle = isNight
      ? `rgba(210, 220, 214, ${rp.alpha})`
      : `rgba(74, 107, 93, ${rp.alpha})`;
    ctx.lineWidth = 1.15;
    ctx.lineCap = 'round';
    ctx.setLineDash([14, 7, 22, 9]);
    ctx.beginPath();
    ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 13. Anti-disturbance sleep soft dimming
  if (sleepDimAlpha > 0.005) {
    ctx.save();
    ctx.fillStyle = `rgba(12, 14, 16, ${sleepDimAlpha * 0.34})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
}
