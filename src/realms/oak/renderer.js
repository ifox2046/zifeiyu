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

function makeSeedRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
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
  const r = Math.round(r1 + (r2 - r1) * clamped);
  const g = Math.round(g1 + (g2 - g1) * clamped);
  const b = Math.round(b1 + (b2 - b1) * clamped);
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Offscreen pre-rendered Sumi-e organic ink-leaf foliage stamps (破墨点叶笔刷).
 * Replaces geometric radial circles with genuine tapered brush leaves & wet ink wash.
 */
const foliageStampCache = new Map();

function getFoliageStamps(themeId) {
  if (typeof document === 'undefined') return null;
  if (foliageStampCache.has(themeId)) {
    return foliageStampCache.get(themeId);
  }

  const pal = getCanvasPalette(themeId);
  const stamps = [];
  const size = 180;
  const cx = size * 0.5;
  const cy = size * 0.5;

  for (let variant = 0; variant < 4; variant++) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    const rand = makeSeedRand(104729 + variant * 7919 + themeId.charCodeAt(0) * 131);

    // 1. Soft irregular wet-ink wash underlayer (3 offset faint blobs, never a single hard circle)
    const washColor = pal.canopy[variant % pal.canopy.length];
    for (let w = 0; w < 3; w++) {
      const wx = cx + (rand() - 0.5) * 34;
      const wy = cy + (rand() - 0.5) * 26;
      const wr = 34 + rand() * 24;
      const grad = g.createRadialGradient(wx, wy, wr * 0.1, wx, wy, wr);
      grad.addColorStop(0, washColor);
      grad.addColorStop(0.55, washColor);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.save();
      g.globalAlpha = 0.26;
      g.fillStyle = grad;
      g.beginPath();
      g.ellipse(wx, wy, wr * 1.18, wr * 0.82, (rand() - 0.5) * 0.8, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }

    // 2. Layered Chinese ink-painting dot-leaves (介字点 / 攒点法)
    const leafCount = 34 + variant * 4;
    for (let i = 0; i < leafCount; i++) {
      const angle = rand() * Math.PI * 2;
      // Bias density toward center with ragged organic perimeter
      const dist = Math.pow(rand(), 0.72) * 56;
      const lx = cx + Math.cos(angle) * dist * 1.15;
      const ly = cy + Math.sin(angle) * dist * 0.86;
      const leafLen = 9 + rand() * 14;
      const leafWid = 3.2 + rand() * 4.4;
      const rot = (rand() - 0.5) * 2.2 + (lx < cx ? -0.4 : 0.4);
      const toneIdx = Math.floor(rand() * pal.canopy.length);

      g.save();
      g.translate(lx, ly);
      g.rotate(rot);
      g.fillStyle = pal.canopy[toneIdx];
      g.globalAlpha = 0.46 + rand() * 0.44;

      // Tapered brushwork leaf stroke (pointed tip & curved belly)
      g.beginPath();
      g.moveTo(-leafLen * 0.55, 0);
      g.quadraticCurveTo(-leafLen * 0.05, -leafWid, leafLen * 0.55, 0);
      g.quadraticCurveTo(leafLen * 0.05, leafWid * 0.85, -leafLen * 0.55, 0);
      g.closePath();
      g.fill();
      g.restore();
    }

    // 3. Crisp dark ink accent twigs / concentrated ink flecks (焦墨点睛)
    g.fillStyle = pal.trunk;
    for (let k = 0; k < 10; k++) {
      const angle = rand() * Math.PI * 2;
      const dist = rand() * 44;
      const lx = cx + Math.cos(angle) * dist;
      const ly = cy + Math.sin(angle) * dist * 0.8;
      g.save();
      g.translate(lx, ly);
      g.rotate(rand() * Math.PI);
      g.globalAlpha = 0.22 + rand() * 0.24;
      g.beginPath();
      g.ellipse(0, 0, 5 + rand() * 5, 1.8 + rand() * 1.6, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }

    stamps.push(c);
  }

  foliageStampCache.set(themeId, stamps);
  return stamps;
}

/**
 * Draw a single organic variable-width calligraphic trunk/branch polygon with dry-brush bark strokes.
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
  const centerPts = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    const px = inv * inv * x1 + 2 * inv * t * cx + t * t * x2;
    const py = inv * inv * y1 + 2 * inv * t * cy + t * t * y2;

    // Tangent vector of quadratic bezier
    const tx = 2 * inv * (cx - x1) + 2 * t * (x2 - cx);
    const ty = 2 * inv * (cy - y1) + 2 * t * (y2 - cy);
    const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len;
    const ny = tx / len;

    // Subtle organic gnarled bark contour wobble
    const gnarlWave =
      b.isRoot || b.depth > 2
        ? 1
        : 1 + Math.sin(t * Math.PI * 3 + b.phase) * 0.11 + Math.cos(t * Math.PI * 5 + b.phase) * 0.05;
    // Slight flare at trunk base
    const baseFlare = b.depth === 0 && !b.isRoot ? 1 + Math.pow(1 - t, 3) * 0.24 : 1;
    const halfW = ((b.w1 * (1 - t) + b.w2 * t) * 0.5) * gnarlWave * baseFlare;

    leftPts.push({ x: px + nx * halfW, y: py + ny * halfW });
    rightPts.push({ x: px - nx * halfW, y: py - ny * halfW });
    centerPts.push({ x: px, y: py, nx, ny, halfW });
  }

  // Continuous sumi-e ink gradation across trunk -> primary limbs -> twigs (seamless at every fork)
  const depthStops = [
    [0.0, 0.16],
    [0.16, 0.34],
    [0.34, 0.54],
    [0.54, 0.78]
  ];
  const [t0, t1] = b.isRoot ? [0.0, 0.22] : depthStops[Math.min(depthStops.length - 1, Math.max(0, b.depth || 0))];
  const startColor = lerpHex(pal.trunk, pal.trunkEdge, t0);
  const endColor = lerpHex(pal.trunk, pal.trunkEdge, t1);
  const branchGrad = ctx.createLinearGradient(x1, y1, x2, y2);
  branchGrad.addColorStop(0, startColor);
  branchGrad.addColorStop(1, endColor);

  // Fill organic tapered calligraphic silhouette
  ctx.fillStyle = branchGrad;
  ctx.beginPath();
  ctx.moveTo(leftPts[0].x, leftPts[0].y);
  for (let i = 1; i < leftPts.length; i++) {
    ctx.lineTo(leftPts[i].x, leftPts[i].y);
  }
  for (let i = rightPts.length - 1; i >= 0; i--) {
    ctx.lineTo(rightPts[i].x, rightPts[i].y);
  }
  ctx.closePath();
  ctx.fill();

  // Seamless rounded collar at fork base so child limbs blend organically into parent bark
  if (!b.isRoot && b.depth > 0 && b.w1 > 2.2 * scale) {
    ctx.fillStyle = startColor;
    ctx.beginPath();
    ctx.arc(x1, y1, b.w1 * 0.48, 0, Math.PI * 2);
    ctx.fill();
  }

  // Unified dry-brush bark texture & light/shadow creases (披麻皴) scaling smoothly from trunk to mid-branches
  if (!b.isRoot && b.w1 > 3.2 * scale) {
    const texStrength = Math.min(1, (b.w1 - 3.2 * scale) / (10 * scale));
    ctx.save();
    ctx.lineCap = 'round';

    // Pale dry-brush inner highlight (飞白质感)
    ctx.strokeStyle = pal.bgTop;
    ctx.globalAlpha = 0.07 + texStrength * 0.08;
    ctx.lineWidth = Math.max(0.85, b.w1 * 0.1);
    ctx.beginPath();
    for (let i = 1; i < centerPts.length - 1; i++) {
      const pt = centerPts[i];
      const ox = pt.x + pt.nx * pt.halfW * 0.34;
      const oy = pt.y + pt.ny * pt.halfW * 0.34;
      if (i === 1) ctx.moveTo(ox, oy);
      else ctx.lineTo(ox, oy);
    }
    ctx.stroke();

    // Deep ink bark crease along shaded side
    ctx.strokeStyle = pal.burl;
    ctx.globalAlpha = 0.18 + texStrength * 0.22;
    ctx.lineWidth = Math.max(0.9, b.w1 * 0.085);
    ctx.beginPath();
    for (let i = 0; i < centerPts.length - 1; i++) {
      const pt = centerPts[i];
      const ox = pt.x - pt.nx * pt.halfW * 0.42;
      const oy = pt.y - pt.ny * pt.halfW * 0.42;
      if (i === 0) ctx.moveTo(ox, oy);
      else ctx.lineTo(ox, oy);
    }
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Draw mist-faded Shan-shui ink mountain silhouette (云气留白).
 */
function drawMistyMountain(ctx, width, height, baseY, color, amp1, freq1, phase1, amp2, freq2, scale) {
  const grad = ctx.createLinearGradient(0, baseY - amp1 * 2.2, 0, baseY + 55 * scale);
  grad.addColorStop(0, color);
  grad.addColorStop(0.68, color);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, baseY + 55 * scale);
  const step = Math.max(20, Math.floor(width / 38));
  for (let x = 0; x <= width + step; x += step) {
    const y =
      baseY -
      Math.sin(x * freq1 + phase1) * amp1 -
      Math.cos(x * freq2 + phase1 * 0.6) * amp2 -
      Math.sin(x * freq1 * 2.3) * (amp2 * 0.35);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(width, baseY + 55 * scale);
  ctx.closePath();
  ctx.fill();
}

/**
 * Refined sumi-e seated traveler with flowing robe & bamboo hat (斗笠).
 */
function drawRestingTraveler(ctx, x, y, scale, pal) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = pal.figure;

  // Mossy resting stone with soft brush edge
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.ellipse(-2, 4.5, 19, 6.2, -0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Seated wide-sleeved scholar silhouette
  ctx.beginPath();
  ctx.arc(0, -18.5, 4.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-9, 2.5);
  ctx.quadraticCurveTo(-7, -11, 0, -13.5);
  ctx.quadraticCurveTo(9, -11, 11.5, 2.5);
  ctx.quadraticCurveTo(2, 4.5, -9, 2.5);
  ctx.closePath();
  ctx.fill();

  // Bamboo rain hat resting beside him (斗笠)
  ctx.strokeStyle = pal.figure;
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-16.5, 1.5);
  ctx.quadraticCurveTo(-8.5, -5.5, -0.5, 1.5);
  ctx.stroke();

  ctx.restore();
}

export function renderOakScene(ctx, options) {
  const {
    width,
    height,
    themeId,
    geometry,
    shade = 320,
    time = 0,
    windStrength = 0.45,
    resolvedTags = [],
    leaves = [],
    fireflies = [],
    ripples = [],
    rainDrops = [],
    restMode = false,
    sleepDimAlpha = 0,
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
    ctx.arc(orbX, orbY, orbR * 0.74, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Layered mist-faded Shan-shui ink mountains (云气留白)
  drawMistyMountain(ctx, width, height, groundY - 56 * scale, pal.hillFar, 36 * scale, 0.0052, 1.1, 15 * scale, 0.011, scale);
  drawMistyMountain(ctx, width, height, groundY - 14 * scale, pal.hillNear, 22 * scale, 0.0075, 3.2, 9 * scale, 0.015, scale);

  // Soft ink earth bank & shrine mound (社坛)
  const earthGrad = ctx.createLinearGradient(0, groundY - 10 * scale, 0, height);
  earthGrad.addColorStop(0, 'rgba(0,0,0,0)');
  earthGrad.addColorStop(0.28, pal.hillFar);
  earthGrad.addColorStop(1, pal.hillNear);
  ctx.fillStyle = earthGrad;
  ctx.fillRect(0, groundY - 10 * scale, width, height - groundY + 10 * scale);

  const moundGrad = ctx.createRadialGradient(cx, groundY + 14 * scale, 18 * scale, cx, groundY + 18 * scale, width * 0.34);
  moundGrad.addColorStop(0, pal.ground);
  moundGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = moundGrad;
  ctx.beginPath();
  ctx.ellipse(cx, groundY + 16 * scale, width * 0.34, 38 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Soft shade pool beneath canopy
  const shadeRadius = Math.min(width * 0.42, (150 + shade * 0.28) * scale);
  ctx.fillStyle = isNight ? 'rgba(8, 12, 16, 0.42)' : 'rgba(42, 38, 32, 0.09)';
  ctx.beginPath();
  ctx.ellipse(cx, groundY + 16 * scale, shadeRadius, 20 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  const { canopyClusters, branches, burls } = geometry;
  const stamps = getFoliageStamps(themeId);

  // Helper to stamp organic ink-leaf foliage cluster
  function drawFoliageStamp(c, idx, swayScale, alpha) {
    const swayX = Math.sin(time * 1.1 + c.phase) * (3.5 + windStrength * 6.5) * scale * swayScale;
    const swayY = Math.cos(time * 0.9 + c.phase) * 2.0 * scale;
    const drawSize = c.r * 3.05;

    ctx.save();
    ctx.translate(c.x + swayX, c.y + swayY);
    ctx.rotate((c.tone - 0.5) * 1.1 + Math.sin(time * 0.7 + c.phase) * 0.03 * windStrength);
    ctx.globalAlpha = alpha;
    if (stamps && stamps.length) {
      const stamp = stamps[idx % stamps.length];
      ctx.drawImage(stamp, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
    }
    ctx.restore();
  }

  // 3. Back foliage ink-wash layer (淡墨远叶)
  for (let i = 0; i < canopyClusters.length; i++) {
    if (i % 2 !== 0) continue;
    drawFoliageStamp(canopyClusters[i], i, 0.9, 0.76);
  }

  // 4. Variable-width calligraphic gnarled trunk, roots & crooked limbs
  for (const b of branches) {
    const swayFactor = b.isRoot ? 0 : b.depth * 0.85;
    const dx = Math.sin(time * 1.05 + b.phase) * windStrength * swayFactor * 1.5 * scale;
    const dy = Math.cos(time * 0.85 + b.phase) * windStrength * swayFactor * 0.48 * scale;
    drawCalligraphicBranch(ctx, b, dx, dy, pal, scale);
  }

  // 5. Gnarled burls & hollow wood-knots (树瘤皴纹) harmonized with bark ink tone
  const burlFill = lerpHex(pal.trunk, pal.trunkEdge, 0.24);
  for (const burl of burls) {
    ctx.save();
    ctx.translate(burl.x, burl.y);
    ctx.rotate(burl.rot);
    ctx.fillStyle = burlFill;
    ctx.beginPath();
    ctx.ellipse(0, 0, burl.rx, burl.ry, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = pal.burl;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = Math.max(1.0, 1.25 * scale);
    ctx.beginPath();
    ctx.ellipse(0, 0, burl.rx * 0.56, burl.ry * 0.5, 0, 0.25, Math.PI * 1.75);
    ctx.stroke();

    ctx.strokeStyle = pal.bgTop;
    ctx.globalAlpha = 0.14;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, burl.rx * 0.76, burl.ry * 0.68, 0, Math.PI * 1.1, Math.PI * 1.8);
    ctx.stroke();
    ctx.restore();
  }

  // 6. Front concentrated ink foliage clusters (浓墨点叶)
  for (let i = 0; i < canopyClusters.length; i++) {
    if (i % 2 === 0) continue;
    drawFoliageStamp(canopyClusters[i], i + 1, 1.08, 0.9);
  }

  // 7. Quiet resting traveler under the oak shade
  drawRestingTraveler(ctx, cx + 52 * scale, groundY + 10 * scale, Math.max(0.84, Math.min(1.32, scale)), pal);

  // 8. Hanging burden charms swaying & dissolving in breeze
  for (const tag of resolvedTags) {
    const alpha = Math.max(0, Math.min(1, tag.alpha ?? 1));
    if (alpha <= 0.01) continue;
    const swing = Math.sin(time * 1.45 + tag.phase) * (0.09 + windStrength * 0.16 + (1 - alpha) * 0.08);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(tag.x, tag.y);
    ctx.rotate(swing);

    ctx.strokeStyle = pal.sealRed;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 18);
    ctx.stroke();

    const text = tag.text.length > 8 ? `${tag.text.slice(0, 8)}…` : tag.text;
    ctx.font = '11px "Noto Serif SC", "Songti SC", "SimSun", "NSimSun", serif';
    const tw = ctx.measureText(text).width + 14;
    ctx.fillStyle = pal.tagBg;
    ctx.strokeStyle = 'rgba(148, 52, 43, 0.45)';
    ctx.lineWidth = 1;
    roundRectPath(ctx, -tw / 2, 18, tw, 22, 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pal.tagText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 29);
    ctx.restore();
  }

  // 9. Fine slanted ink drizzle
  if (rainDrops.length) {
    ctx.save();
    ctx.strokeStyle = pal.rain;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const drop of rainDrops) {
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x - drop.len * 0.22, drop.y + drop.len);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 10. Tapered calligraphic falling oak leaves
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

  // 12. Tap ink ripples
  for (const rp of ripples) {
    ctx.strokeStyle = isNight
      ? `rgba(210, 220, 214, ${rp.alpha})`
      : `rgba(74, 107, 93, ${rp.alpha})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 13. Anti-disturbance sleep soft dimming
  if (sleepDimAlpha > 0.005) {
    ctx.save();
    ctx.fillStyle = `rgba(12, 14, 16, ${sleepDimAlpha * 0.34})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
}
