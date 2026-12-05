import { getCanvasPalette, getPaperTile } from './theme.js';
import { buildTreeGeometry, mulberry32, resolveTagPositions } from '../realms/oak/tree.js';
import { renderOakScene, roundRectPath } from '../realms/oak/renderer.js';
import { ZHUANGZI_FALLBACK_QUOTES } from '../realms/oak/dialogues.js';

const POSTCARD_WIDTH = 1200;
const POSTCARD_HEIGHT = 1600; // Exact 3:4 portrait ratio
const UNIFIED_COLOPHON = '子非鱼 · 安知鱼之乐';

function wrapText(ctx, text, maxWidth) {
  const lines = [];
  let current = '';
  for (const ch of String(text || '')) {
    if (ch === '\n') {
      if (current) lines.push(current);
      current = '';
      continue;
    }
    const candidate = current + ch;
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = ch;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function drawVermilionSeal(ctx, x, y, size, sealText, pal) {
  const chars = Array.from(String(sealText || '散木之荫').padEnd(4, '乐')).slice(0, 4);
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = pal.sealRed;
  roundRectPath(ctx, 0, 0, size, size, 8);
  ctx.fill();

  ctx.strokeStyle = 'rgba(249, 245, 236, 0.36)';
  ctx.lineWidth = 2;
  roundRectPath(ctx, 4, 4, size - 8, size - 8, 5);
  ctx.stroke();

  ctx.fillStyle = '#FAF7F0';
  ctx.font = `600 ${Math.round(size * 0.34)}px "Noto Serif SC", "Songti SC", "SimSun", "NSimSun", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const c1 = size * 0.3;
  const c2 = size * 0.7;
  const r1 = size * 0.31;
  const r2 = size * 0.71;

  ctx.fillText(chars[0], c1, r1);
  ctx.fillText(chars[1], c2, r1);
  ctx.fillText(chars[2], c1, r2);
  ctx.fillText(chars[3], c2, r2);

  // Subtle weathered printmaking flecks
  const rand = mulberry32(8421);
  ctx.fillStyle = 'rgba(247, 245, 240, 0.20)';
  for (let i = 0; i < 16; i++) {
    ctx.fillRect(rand() * size, rand() * size, 1.5 + rand() * 2, 1.5 + rand() * 2);
  }
  ctx.restore();
}

function downloadCanvasPNG(canvas, filename) {
  return new Promise((resolve) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => {
        if (!blob) {
          resolve(false);
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        resolve(true);
      }, 'image/png');
    } else {
      const link = document.createElement('a');
      link.href = canvas.toDataURL('image/png');
      link.download = filename;
      link.click();
      resolve(true);
    }
  });
}

/**
 * Export 3:4 high-res (1200x1600) ink postcard for Realm 2: Oak (栖).
 */
export async function exportOakPostcard({ treeState, themeId, latestWhisper, shichen = '未', rainLevel = 0 }) {
  try {
    await globalThis.document?.fonts?.ready;
  } catch {
    // ignore
  }
  const canvas = document.createElement('canvas');
  canvas.width = POSTCARD_WIDTH;
  canvas.height = POSTCARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  const pal = getCanvasPalette(themeId);

  const viewport = {
    width: POSTCARD_WIDTH,
    height: POSTCARD_HEIGHT,
    groundRatio: 0.79,
    centerXRatio: 0.5,
    scaleMultiplier: 1.06
  };

  const geometry = buildTreeGeometry(treeState, viewport);
  const now = Date.now();
  const resolvedTags = resolveTagPositions(treeState.hangingTags || [], geometry).map((tag) => ({
    ...tag,
    alpha: Math.max(0, 1 - (now - tag.createdAt) / (tag.ttlMs || 145_000))
  }));

  const rand = mulberry32(treeState.seed + 519);
  const leaves = [];
  for (let i = 0; i < 14; i++) {
    const cluster = geometry.canopyClusters[Math.floor(rand() * geometry.canopyClusters.length)];
    if (!cluster) continue;
    leaves.push({
      x: cluster.x + (rand() - 0.5) * 260,
      y: cluster.y + rand() * 340,
      size: 6 + rand() * 6,
      rot: rand() * Math.PI * 2,
      alpha: 0.55 + rand() * 0.35
    });
  }

  const rainDrops = [];
  if (rainLevel > 0.05) {
    for (let i = 0; i < Math.floor(45 * rainLevel); i++) {
      rainDrops.push({
        x: rand() * POSTCARD_WIDTH,
        y: rand() * POSTCARD_HEIGHT * 0.85,
        len: 22 + rand() * 34
      });
    }
  }

  const fireflies = [];
  if (themeId === 'ink') {
    for (let i = 0; i < 24; i++) {
      fireflies.push({
        x: rand() * POSTCARD_WIDTH,
        y: POSTCARD_HEIGHT * (0.2 + rand() * 0.58),
        r: 2 + rand() * 3,
        phase: rand() * Math.PI * 2
      });
    }
  }

  renderOakScene(ctx, {
    width: POSTCARD_WIDTH,
    height: POSTCARD_HEIGHT,
    themeId,
    geometry,
    shade: treeState.shade,
    time: 1.8,
    windStrength: 0.42,
    resolvedTags,
    leaves,
    fireflies,
    ripples: [],
    rainDrops,
    restMode: false,
    sleepDimAlpha: 0,
    drawSky: true,
    orbPosition: { xRatio: 0.78, yRatio: 0.2 }
  });

  // Mounting frame hairline
  ctx.save();
  ctx.strokeStyle = themeId === 'ink' ? 'rgba(232, 226, 214, 0.14)' : 'rgba(54, 46, 38, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(42, 42, POSTCARD_WIDTH - 84, POSTCARD_HEIGHT - 84);
  ctx.restore();

  // Upper poetic whitespace
  ctx.save();
  const textX = 96;
  const maxW = POSTCARD_WIDTH - 192;
  let y = 122;

  ctx.fillStyle = pal.inkMuted;
  ctx.font = '500 22px "Noto Serif SC", "Songti SC", "SimSun", "NSimSun", serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('栖 · 电子栎树', textX, y);
  y += 54;

  if (latestWhisper?.type === 'debate' && Array.isArray(latestWhisper.lines) && latestWhisper.lines.length) {
    ctx.font = '400 30px "Noto Serif SC", "Songti SC", "SimSun", "NSimSun", serif';
    for (const line of latestWhisper.lines.slice(0, 4)) {
      const prefix = `${line.speaker}：`;
      ctx.fillStyle = pal.inkMuted;
      ctx.fillText(prefix, textX, y);
      const pw = ctx.measureText(prefix).width;
      ctx.fillStyle = pal.inkPrimary;
      const wrapped = wrapText(ctx, line.text, maxW - pw);
      wrapped.forEach((seg, idx) => {
        ctx.fillText(seg, textX + (idx === 0 ? pw : 0), y);
        y += 46;
      });
      y += 8;
    }
  } else {
    const mainQuote =
      latestWhisper?.quote || ZHUANGZI_FALLBACK_QUOTES[treeState.seed % ZHUANGZI_FALLBACK_QUOTES.length];
    const subQuote = latestWhisper?.sub || '';

    ctx.fillStyle = pal.inkPrimary;
    ctx.font = '500 34px "Noto Serif SC", "Songti SC", "SimSun", "NSimSun", serif';
    for (const seg of wrapText(ctx, mainQuote, maxW)) {
      ctx.fillText(seg, textX, y);
      y += 52;
    }
    if (subQuote) {
      y += 10;
      ctx.fillStyle = pal.inkSecondary;
      ctx.font = '400 24px "Noto Serif SC", "Songti SC", "SimSun", "NSimSun", serif';
      for (const seg of wrapText(ctx, subQuote, maxW)) {
        ctx.fillText(seg, textX, y);
        y += 38;
      }
    }
  }
  ctx.restore();

  // Footer colophon & vermilion seal
  const sealSize = 92;
  drawVermilionSeal(ctx, POSTCARD_WIDTH - 92 - sealSize, POSTCARD_HEIGHT - 86 - sealSize, sealSize, '散木之荫', pal);

  ctx.save();
  ctx.fillStyle = pal.inkMuted;
  ctx.font = '400 22px "Noto Serif SC", "Songti SC", "SimSun", "NSimSun", serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  const yearsText = (treeState.years || 1280).toLocaleString('zh-CN');
  ctx.fillText(UNIFIED_COLOPHON, 96, POSTCARD_HEIGHT - 122);
  ctx.font = '400 20px "Noto Serif SC", "Songti SC", "SimSun", "NSimSun", serif';
  ctx.fillText(`${shichen}时 · 寿 ${yearsText} 岁 · 世俗有用度 0%`, 96, POSTCARD_HEIGHT - 88);
  ctx.restore();

  const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return downloadCanvasPNG(canvas, `zifeiyu-oak-${treeState.seed}-${dateStamp}.png`);
}

/**
 * Export 3:4 high-res (1200x1600) ink postcard for Realm 3: Dazun (游 · 浮游笺).
 */
export async function exportDazunPostcard({ gourd, themeId, shichen = '未' }) {
  try {
    await globalThis.document?.fonts?.ready;
  } catch {
    // ignore
  }
  const canvas = document.createElement('canvas');
  canvas.width = POSTCARD_WIDTH;
  canvas.height = POSTCARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  const pal = getCanvasPalette(themeId);

  // 1. Sky + Xuan paper texture
  const bg = ctx.createLinearGradient(0, 0, 0, POSTCARD_HEIGHT);
  bg.addColorStop(0, pal.bgTop);
  bg.addColorStop(1, pal.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, POSTCARD_WIDTH, POSTCARD_HEIGHT);

  const tile = getPaperTile(themeId);
  if (tile) {
    const pat = ctx.createPattern(tile, 'repeat');
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, POSTCARD_WIDTH, POSTCARD_HEIGHT);
    }
  }

  // 2. Mist-faded ink mountain & river wash at bottom third
  const horizonY = POSTCARD_HEIGHT * 0.72;
  const mtnGrad = ctx.createLinearGradient(0, horizonY - 95, 0, horizonY + 24);
  mtnGrad.addColorStop(0, pal.hillFar);
  mtnGrad.addColorStop(0.7, pal.hillFar);
  mtnGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = mtnGrad;
  ctx.beginPath();
  ctx.moveTo(0, horizonY + 24);
  for (let x = 0; x <= POSTCARD_WIDTH; x += 36) {
    const y = horizonY - 46 - Math.sin(x * 0.005 + 0.8) * 32 - Math.cos(x * 0.011) * 14;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(POSTCARD_WIDTH, horizonY + 24);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = pal.waterFar;
  ctx.fillRect(0, horizonY, POSTCARD_WIDTH, POSTCARD_HEIGHT - horizonY);

  // Flowing water ink lines
  ctx.strokeStyle = pal.waterLine;
  ctx.lineWidth = 1.6;
  for (let r = 0; r < 9; r++) {
    const wy = horizonY + 38 + r * 38;
    ctx.beginPath();
    for (let x = 60; x <= POSTCARD_WIDTH - 60; x += 28) {
      const yy = wy + Math.sin(x * 0.012 + r * 1.3) * 6;
      if (x === 60) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }

  // Sculpted double-bulb giant gourd drifting gracefully on the lower-right river
  ctx.save();
  ctx.translate(POSTCARD_WIDTH * 0.75, horizonY + 62);
  ctx.rotate(-0.14);
  ctx.scale(1.12, 1.12);

  // Water reflection ellipse
  ctx.fillStyle = pal.inkPrimary;
  ctx.globalAlpha = 0.09;
  ctx.beginPath();
  ctx.ellipse(0, 62, 62, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  // Organic double-bulb gourd body
  ctx.globalAlpha = 0.72;
  const gGrad = ctx.createRadialGradient(-18, -14, 10, 0, 10, 74);
  gGrad.addColorStop(0, pal.gourdFill);
  gGrad.addColorStop(1, pal.gourdShade);
  ctx.fillStyle = gGrad;
  ctx.strokeStyle = pal.gourdStroke;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(2, -74);
  ctx.bezierCurveTo(30, -74, 38, -36, 19, -15);
  ctx.bezierCurveTo(50, -3, 62, 40, 39, 57);
  ctx.bezierCurveTo(18, 70, -20, 70, -40, 56);
  ctx.bezierCurveTo(-63, 38, -50, -4, -18, -15);
  ctx.bezierCurveTo(-36, -37, -27, -74, 2, -74);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Twisted gourd stem
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(1, -74);
  ctx.bezierCurveTo(4, -88, 12, -94, 20, -90);
  ctx.stroke();

  // Vermilion waist silk cord & trailing tassels
  ctx.globalAlpha = 0.86;
  ctx.strokeStyle = pal.sealRed;
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(-20, -15);
  ctx.quadraticCurveTo(0, -7, 20, -15);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(18, -14);
  ctx.bezierCurveTo(30, -5, 36, 8, 39, 24);
  ctx.moveTo(16, -12);
  ctx.bezierCurveTo(24, 2, 26, 14, 24, 30);
  ctx.stroke();
  ctx.restore();

  // Outer hairline mount frame
  ctx.save();
  ctx.strokeStyle = themeId === 'ink' ? 'rgba(232, 226, 214, 0.14)' : 'rgba(54, 46, 38, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(42, 42, POSTCARD_WIDTH - 84, POSTCARD_HEIGHT - 84);
  ctx.restore();

  // 3. Typography: original idle thought -> dimension tag -> title -> elevation body
  const left = 104;
  const maxW = POSTCARD_WIDTH - 208;
  let y = 118;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  ctx.fillStyle = pal.inkMuted;
  ctx.font = '500 22px "Noto Serif SC", "Songti SC", "SimSun", "NSimSun", serif';
  ctx.fillText(`游 · 大樽浮游笺 · ${gourd.dimension}`, left, y);
  y += 58;

  // Original idle thought block
  ctx.fillStyle = pal.inkMuted;
  ctx.font = '400 22px "Noto Serif SC", "Songti SC", "SimSun", "NSimSun", serif';
  ctx.fillText('起念：', left, y);
  y += 38;

  ctx.fillStyle = pal.inkSecondary;
  ctx.font = '400 26px "Noto Serif SC", "Songti SC", "SimSun", "NSimSun", serif';
  for (const seg of wrapText(ctx, `「${gourd.rawText || '无名一念'}」`, maxW)) {
    ctx.fillText(seg, left, y);
    y += 42;
  }

  // Divider hairline
  y += 26;
  ctx.strokeStyle = themeId === 'ink' ? 'rgba(232, 226, 214, 0.18)' : 'rgba(54, 46, 38, 0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.lineTo(left + 160, y);
  ctx.stroke();
  y += 44;

  // Elevated Title
  ctx.fillStyle = pal.inkPrimary;
  ctx.font = '600 46px "Noto Serif SC", "Songti SC", "SimSun", "NSimSun", serif';
  ctx.fillText(gourd.title || '浮游江海', left, y);
  y += 80;

  // Elevated Body (120-200 chars)
  ctx.fillStyle = pal.inkPrimary;
  ctx.font = '400 30px "Songti SC", "STSong", "Noto Serif SC", serif';
  for (const seg of wrapText(ctx, gourd.body || '', maxW)) {
    if (y > POSTCARD_HEIGHT - 270) break;
    ctx.fillText(seg, left, y);
    y += 54;
  }

  // 4. Unified Footer & Dynamic 4-char Vermilion Seal
  const sealSize = 96;
  drawVermilionSeal(
    ctx,
    POSTCARD_WIDTH - 96 - sealSize,
    POSTCARD_HEIGHT - 86 - sealSize,
    sealSize,
    gourd.seal || '浮游江海',
    pal
  );

  ctx.fillStyle = pal.inkMuted;
  ctx.font = '400 22px "Noto Serif SC", "Songti SC", "SimSun", "NSimSun", serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText(UNIFIED_COLOPHON, left, POSTCARD_HEIGHT - 122);
  ctx.font = '400 20px "Noto Serif SC", "Songti SC", "SimSun", "NSimSun", serif';
  ctx.fillText(`${shichen}时 · ${gourd.dimension} · 五石之瓠`, left, POSTCARD_HEIGHT - 88);

  const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return downloadCanvasPNG(canvas, `zifeiyu-dazun-${dateStamp}.png`);
}
