import { getCanvasPalette, getPaperTile } from './theme.js';
import { buildTreeGeometry, mulberry32, resolveTagPositions } from '../realms/oak/tree.js';
import { renderOakScene, roundRectPath, waitForOakAssets } from '../realms/oak/renderer.js';
import { ZHUANGZI_FALLBACK_QUOTES } from '../realms/oak/dialogues.js';

const POSTCARD_WIDTH = 1200;
const POSTCARD_HEIGHT = 1600; // Exact 3:4 portrait ratio
const UNIFIED_COLOPHON = '子非鱼 · 安知鱼之乐';

const imagePromiseCache = new Map();

function getAssetUrl(relPath) {
  const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${relPath.replace(/^\/+/, '')}`;
}

function loadExportImage(relPath) {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  const url = getAssetUrl(relPath);
  if (imagePromiseCache.has(url)) return imagePromiseCache.get(url);

  const promise = new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img.naturalWidth > 0 ? img : null);
    img.onerror = () => resolve(null);
    img.src = url;
  });
  imagePromiseCache.set(url, promise);
  return promise;
}

function tintImageForNight(img, targetRgb, alphaScale = 0.88) {
  if (!img || typeof document === 'undefined') return img;
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  try {
    const idata = g.getImageData(0, 0, w, h);
    const d = idata.data;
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
    g.putImageData(idata, 0, 0);
  } catch {
    // ignore readback restrictions
  }
  return c;
}

function dimGourdForNight(img) {
  if (!img || typeof document === 'undefined') return img;
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  try {
    const idata = g.getImageData(0, 0, w, h);
    const d = idata.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      d[i] = Math.round(d[i] * 0.84);
      d[i + 1] = Math.round(d[i + 1] * 0.84);
      d[i + 2] = Math.round(d[i + 2] * 0.88);
    }
    g.putImageData(idata, 0, 0);
  } catch {
    // ignore
  }
  return c;
}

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

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Blob read failed'));
    reader.readAsDataURL(blob);
  });
}

async function saveViaCapacitorPlugin(base64Png, filename) {
  const plugin = globalThis.window?.Capacitor?.Plugins?.ZifeiyuExport;
  if (!plugin || typeof plugin.savePng !== 'function') {
    return false;
  }
  try {
    const res = await plugin.savePng({ base64: base64Png, filename });
    return res?.status === 'saved';
  } catch {
    return false;
  }
}

function downloadCanvasPNG(canvas, filename) {
  return new Promise((resolve) => {
    const win = globalThis.window;
    const hasDesktopBridge = typeof win?.__ZIFEIYU_DESKTOP__?.savePng === 'function';
    const isCapacitorNative = Boolean(win?.Capacitor?.isNativePlatform?.());

    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob(async (blob) => {
        if (!blob) {
          resolve(false);
          return;
        }
        if (hasDesktopBridge) {
          try {
            const bytes = new Uint8Array(await blob.arrayBuffer());
            const res = await win.__ZIFEIYU_DESKTOP__.savePng(bytes, filename);
            resolve(res?.status === 'saved');
          } catch {
            resolve(false);
          }
          return;
        }
        if (isCapacitorNative) {
          try {
            const b64 = await blobToBase64(blob);
            const saved = await saveViaCapacitorPlugin(b64, filename);
            resolve(saved);
          } catch {
            resolve(false);
          }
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
      const dataUrl = canvas.toDataURL('image/png');
      if (isCapacitorNative) {
        const idx = dataUrl.indexOf(',');
        saveViaCapacitorPlugin(idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl, filename).then(resolve);
        return;
      }
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = filename;
      link.click();
      resolve(true);
    }
  });
}

/**
 * Export 3:4 high-res (1200x1600) Song-dynasty ink postcard for Realm 2: Oak (栖).
 */
export async function exportOakPostcard({ treeState, themeId, latestWhisper, shichen = '未', rainLevel = 0 }) {
  try {
    await Promise.all([globalThis.document?.fonts?.ready, waitForOakAssets()]);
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
    for (let i = 0; i < Math.floor(58 * rainLevel); i++) {
      rainDrops.push({
        x: rand() * POSTCARD_WIDTH,
        y: rand() * POSTCARD_HEIGHT * 0.85,
        len: 26 + rand() * 38,
        layer: i % 2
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
    rainLevel,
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
 * Export 3:4 high-res (1200x1600) Song-dynasty ink postcard for Realm 3: Dazun (游 · 浮游笺).
 */
export async function exportDazunPostcard({ gourd, themeId, shichen = '未' }) {
  const [mtnImg, waterImg, gourdImg] = await Promise.all([
    loadExportImage('assets/dazun/mountains-mist.webp'),
    loadExportImage('assets/dazun/water-strokes.webp'),
    loadExportImage('assets/dazun/gourd-hero.webp'),
    (async () => {
      try {
        await globalThis.document?.fonts?.ready;
      } catch {
        // ignore
      }
    })()
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = POSTCARD_WIDTH;
  canvas.height = POSTCARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  const pal = getCanvasPalette(themeId);
  const isNight = themeId === 'ink';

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

  // 2. Song-dynasty Mi-style distant mountains, Xuan-paper river mist & calligraphic water ripples
  const horizonY = POSTCARD_HEIGHT * 0.72;

  if (mtnImg) {
    const mtnDraw = isNight ? tintImageForNight(mtnImg, [186, 198, 204], 0.42) : mtnImg;
    const mW = POSTCARD_WIDTH * 1.04;
    const mH = mW * (mtnImg.naturalHeight / mtnImg.naturalWidth);
    ctx.save();
    ctx.globalAlpha = isNight ? 0.86 : themeId === 'antique' ? 0.48 : 0.54;
    ctx.drawImage(mtnDraw, -POSTCARD_WIDTH * 0.02, horizonY - mH * 0.82, mW, mH);
    ctx.restore();
  }

  // Seamless Xuan-paper river atmosphere (no hard horizontal cut)
  const riverMist = ctx.createLinearGradient(0, horizonY - 40, 0, POSTCARD_HEIGHT);
  riverMist.addColorStop(0, 'rgba(0, 0, 0, 0)');
  riverMist.addColorStop(0.45, isNight ? 'rgba(92, 111, 124, 0.06)' : 'rgba(106, 112, 104, 0.04)');
  riverMist.addColorStop(1, isNight ? 'rgba(92, 111, 124, 0.14)' : 'rgba(106, 112, 104, 0.10)');
  ctx.fillStyle = riverMist;
  ctx.fillRect(0, horizonY - 40, POSTCARD_WIDTH, POSTCARD_HEIGHT - horizonY + 40);

  if (waterImg) {
    const waterDraw = isNight ? tintImageForNight(waterImg, [192, 202, 208], 0.48) : waterImg;
    const wW = POSTCARD_WIDTH * 1.1;
    const wH = wW * (waterImg.naturalHeight / waterImg.naturalWidth);
    ctx.save();
    ctx.globalAlpha = isNight ? 0.72 : 0.64;
    ctx.drawImage(waterDraw, -POSTCARD_WIDTH * 0.05, horizonY - 24, wW, wH);
    ctx.restore();
  }

  // Hand-painted Five-Dan Giant Gourd drifting gracefully on the lower-right river
  if (gourdImg) {
    const gourdDraw = isNight ? dimGourdForNight(gourdImg) : gourdImg;
    const gw = 250;
    const gh = gw * (gourdImg.naturalHeight / gourdImg.naturalWidth);
    const gx = POSTCARD_WIDTH * 0.74;
    const gy = horizonY + 72;

    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(-0.08);
    // Soft ink-wash contact shadow & waterline wisps
    ctx.fillStyle = pal.inkPrimary;
    ctx.globalAlpha = 0.07;
    ctx.beginPath();
    ctx.ellipse(-6, gh * 0.44, gw * 0.36, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = isNight ? 0.90 : 0.94;
    ctx.drawImage(gourdDraw, -gw * 0.5, -gh * 0.52, gw, gh);

    ctx.strokeStyle = pal.inkPrimary;
    ctx.globalAlpha = 0.24;
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-gw * 0.4, gh * 0.44);
    ctx.quadraticCurveTo(0, gh * 0.5, gw * 0.42, gh * 0.43);
    ctx.stroke();
    ctx.restore();
  } else {
    // Graceful vector fallback if image unavailable
    ctx.save();
    ctx.translate(POSTCARD_WIDTH * 0.75, horizonY + 62);
    ctx.rotate(-0.14);
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = pal.gourdFill;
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
    ctx.restore();
  }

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

  y += 26;
  ctx.strokeStyle = themeId === 'ink' ? 'rgba(232, 226, 214, 0.18)' : 'rgba(54, 46, 38, 0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.lineTo(left + 160, y);
  ctx.stroke();
  y += 44;

  ctx.fillStyle = pal.inkPrimary;
  ctx.font = '600 46px "Noto Serif SC", "Songti SC", "SimSun", "NSimSun", serif';
  ctx.fillText(gourd.title || '浮游江海', left, y);
  y += 80;

  ctx.fillStyle = pal.inkPrimary;
  ctx.font = '400 30px "Noto Serif SC", "Songti SC", "SimSun", "NSimSun", serif';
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
