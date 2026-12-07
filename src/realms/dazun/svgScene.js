import { getCanvasPalette } from '../../core/theme.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

function getAssetUrl(relPath) {
  const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${relPath.replace(/^\/+/, '')}`;
}

/**
 * Layered Ink-Wash SVG Scene for Realm 3 (游 · 大樽升维).
 * Combines Song-dynasty transparent WebP ink-wash artwork (Mi-style mist mountains
 * and hand-painted five-dan giant gourd) with vector water choreography,
 * theme-adaptive SVG color filters, clipped-artwork shatter shards, and native
 * hover/click drifting gourds.
 */
export function createDazunSvgScene({ mountEl, getThemeId, getGourds, onClickDriftingGourd }) {
  let active = false;
  let sceneEpoch = 0;
  let shatterTimers = [];
  let effectTimers = [];
  let prevGourdIds = new Set();

  const mtnSrc = getAssetUrl('assets/dazun/mountains-mist.webp');
  const waterSrc = getAssetUrl('assets/dazun/water-strokes.webp');
  const heroGourdSrc = getAssetUrl('assets/dazun/gourd-hero.webp');
  const miniGourdSrc = getAssetUrl('assets/dazun/gourd-mini.webp');

  mountEl.innerHTML = `
    <svg id="dazun-svg" class="dazun-svg" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" aria-label="江面五石大樽水墨画卷">
      <defs>
        <style>
          @keyframes dzSurgeSweepInk {
            0% { opacity: 0; transform: translateX(-340px) scaleX(0.92); }
            22% { opacity: 0.92; }
            68% { opacity: 0.72; }
            100% { opacity: 0; transform: translateX(1180px) scaleX(1.08); }
          }
          @keyframes dzSurgeSweepLag {
            0% { opacity: 0; transform: translateX(-420px) translateY(18px); }
            28% { opacity: 0.78; }
            74% { opacity: 0.56; }
            100% { opacity: 0; transform: translateX(1120px) translateY(-10px); }
          }
          @keyframes dzWakeFade {
            0% { opacity: 0; stroke-dashoffset: 38; transform: translateX(0px) scaleX(0.75); }
            28% { opacity: 0.44; stroke-dashoffset: 0; }
            100% { opacity: 0; stroke-dashoffset: -24; transform: translateX(46px) scaleX(1.22); }
          }
          @keyframes dzDriftBob {
            0% { transform: translateY(0px) rotate(-1deg); }
            28% { transform: translateY(-7px) rotate(4deg); }
            58% { transform: translateY(3px) rotate(8deg); }
            84% { transform: translateY(-5px) rotate(11deg); }
            100% { transform: translateY(-2px) rotate(14deg); }
          }
          .dz-surge-wave-ink { animation: dzSurgeSweepInk 2.65s cubic-bezier(0.22, 0.55, 0.36, 1) forwards; }
          .dz-surge-wave-lag { animation: dzSurgeSweepLag 2.95s cubic-bezier(0.24, 0.52, 0.38, 1) forwards; }
          .dz-wake-stroke {
            transform-box: fill-box;
            transform-origin: center;
            stroke-dasharray: 42 18;
            animation: dzWakeFade 2.1s ease-out forwards;
          }
          .dz-drifting-gourd.is-exiting {
            transform: translate(1240px, 438px) scale(0.18) !important;
            transition: transform 5.8s cubic-bezier(0.26, 0.08, 0.32, 1), opacity 4.8s ease-in 0.9s !important;
          }
          .dz-drifting-gourd.is-exiting .dz-mini-bob { animation: dzDriftBob 5.8s ease-in-out forwards; }
          .dz-drifting-gourd.is-washed {
            transform: translate(1300px, 456px) scale(0.22) !important;
            transition: transform 2.55s cubic-bezier(0.22, 0.14, 0.35, 0.96), opacity 2.1s ease-in 0.35s !important;
          }
          .dz-drifting-gourd.is-washed .dz-mini-bob { animation: dzDriftBob 2.55s ease-in-out forwards; }
          @media (prefers-reduced-motion: reduce) {
            .dz-surge-wave-ink,
            .dz-surge-wave-lag,
            .dz-wake-stroke,
            .dz-drifting-gourd.is-exiting .dz-mini-bob,
            .dz-drifting-gourd.is-washed .dz-mini-bob {
              animation-duration: 240ms !important;
              animation-iteration-count: 1 !important;
            }
            .dz-drifting-gourd.is-exiting,
            .dz-drifting-gourd.is-washed {
              transition-duration: 240ms !important;
              transition-delay: 0ms !important;
            }
          }
        </style>
        <linearGradient id="dz-surge-veil" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="var(--ink)" stop-opacity="0"/>
          <stop offset="35%" stop-color="var(--ink)" stop-opacity="0.045"/>
          <stop offset="70%" stop-color="var(--ink)" stop-opacity="0.06"/>
          <stop offset="100%" stop-color="var(--ink)" stop-opacity="0"/>
        </linearGradient>

        <!-- Sky paper wash -->
        <linearGradient id="dz-sky-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--paper)"/>
          <stop offset="100%" stop-color="var(--paper-bottom)"/>
        </linearGradient>

        <!-- Misty sun / moon halo -->
        <radialGradient id="dz-orb-grad" cx="50%" cy="50%" r="50%">
          <stop offset="0%" class="dz-orb-stop" stop-color="#FFFDF6" stop-opacity="0.72"/>
          <stop offset="48%" class="dz-orb-stop" stop-color="#FFFDF6" stop-opacity="0.22"/>
          <stop offset="100%" class="dz-orb-stop" stop-color="#FFFDF6" stop-opacity="0"/>
        </radialGradient>

        <!-- Seamless Xuan-paper water mist (计白当黑，无生硬水平切割线) -->
        <linearGradient id="dz-river-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" class="dz-water-top" stop-color="#88928C" stop-opacity="0"/>
          <stop offset="38%" class="dz-water-mid" stop-color="#7B827B" stop-opacity="0.04"/>
          <stop offset="100%" class="dz-water-bot" stop-color="#6A7068" stop-opacity="0.11"/>
        </linearGradient>

        <!-- Night-mode silver-mist tint for monochrome ink mountains (夜宣) -->
        <filter id="dz-night-mtn" color-interpolation-filters="sRGB">
          <feColorMatrix type="matrix" values="
            0 0 0 0 0.74
            0 0 0 0 0.78
            0 0 0 0 0.80
            0 0 0 0.44 0"/>
        </filter>

        <!-- Night-mode silver-ink tint for calligraphic water ripples (夜宣) -->
        <filter id="dz-night-water" color-interpolation-filters="sRGB">
          <feColorMatrix type="matrix" values="
            0 0 0 0 0.76
            0 0 0 0 0.80
            0 0 0 0 0.82
            0 0 0 0.48 0"/>
        </filter>

        <!-- Subtle moonlit dimming for painted gourd in 夜宣 -->
        <filter id="dz-night-gourd" color-interpolation-filters="sRGB">
          <feColorMatrix type="matrix" values="
            0.84 0    0    0 0
            0    0.84 0    0 0
            0    0    0.88 0 0
            0    0    0    1 0"/>
        </filter>

        <!-- Shatter shard clip paths cutting directly through the painted gourd artwork -->
        <clipPath id="dz-shard-clip-0"><path d="M -60 -116 L 16 -116 L 26 -38 L -56 -34 Z"/></clipPath>
        <clipPath id="dz-shard-clip-1"><path d="M 16 -116 L 90 -96 L 62 -24 L 22 -38 Z"/></clipPath>
        <clipPath id="dz-shard-clip-2"><path d="M -88 -34 L -12 -38 L -14 26 L -92 22 Z"/></clipPath>
        <clipPath id="dz-shard-clip-3"><path d="M -12 -38 L 78 -28 L 96 34 L -10 28 Z"/></clipPath>
        <clipPath id="dz-shard-clip-4"><path d="M -92 22 L -12 26 L -16 92 L -84 86 Z"/></clipPath>
        <clipPath id="dz-shard-clip-5"><path d="M -12 26 L 86 30 L 76 92 L -16 92 Z"/></clipPath>
        <clipPath id="dz-shard-clip-6"><path d="M -4 -128 L 58 -128 L 48 -84 L -8 -86 Z"/></clipPath>

        <!-- Reusable painted miniature drifting gourd artwork -->
        <symbol id="dz-mini-gourd" viewBox="-48 -68 96 124">
          <ellipse cx="-2" cy="41" rx="22" ry="4.5" fill="var(--ink)" fill-opacity="0.07"/>
          <image class="dz-mini-gourd-img" href="${miniGourdSrc}" x="-42" y="-56" width="84" height="106" preserveAspectRatio="xMidYMid meet"/>
          <path d="M -26 42 Q -6 47 16 42" fill="none" stroke="var(--ink)" stroke-opacity="0.28" stroke-width="1.2" stroke-linecap="round"/>
          <path d="M -14 46 Q 4 49 24 45" fill="none" stroke="var(--ink)" stroke-opacity="0.16" stroke-width="0.9" stroke-linecap="round"/>
        </symbol>
      </defs>

      <!-- 1. Sky Wash -->
      <rect width="1200" height="800" fill="url(#dz-sky-grad)"/>

      <!-- 2. Pale Sun / Moon Orb -->
      <circle cx="290" cy="168" r="142" fill="url(#dz-orb-grad)"/>
      <circle id="dz-moon-disc" cx="290" cy="168" r="34" fill="#F2EDDC" opacity="0"/>

      <!-- 3. Layered Song-Dynasty Mi-Style Ink Mountains (米氏云山透明水墨层) -->
      <g id="dz-mtn-layer" pointer-events="none">
        <image id="dz-mtn-img"
               href="${mtnSrc}"
               x="-40" y="96"
               width="1280" height="414"
               opacity="0.68"
               preserveAspectRatio="xMidYMax slice"/>
      </g>

      <!-- 4. Seamless Xuan-Paper River Atmosphere -->
      <rect x="0" y="340" width="1200" height="460" fill="url(#dz-river-grad)"/>

      <!-- Hand-Painted Song-Dynasty Calligraphic Water Ripples (马远细波笔意) -->
      <g id="dz-water-ink-layer" pointer-events="none">
        <image class="dz-water-img dz-wave-slow"
               href="${waterSrc}"
               x="-60" y="340"
               width="1320" height="390"
               opacity="0.46"
               preserveAspectRatio="xMidYMid slice"/>
        <image class="dz-water-img dz-wave-med"
               href="${waterSrc}"
               x="-120" y="395"
               width="1380" height="360"
               opacity="0.72"
               preserveAspectRatio="xMidYMid slice"/>
      </g>

      <!-- 5. Dynamic Ripples & Surge Wave Layer -->
      <g id="dz-ripples-layer"></g>
      <g id="dz-surge-layer"></g>

      <!-- 6. Up to 7 Clickable Drifting River Gourds -->
      <g id="dz-drifting-layer"></g>

      <!-- 7. Centerpiece Hand-Painted Five-Dan Giant Gourd (五石大樽水墨主体) -->
      <g id="dz-hero-anchor" transform="translate(600, 412)" pointer-events="none">
        <!-- Soft ink-wash contact shadow & organic calligraphic waterline wisps -->
        <g class="dz-hero-waterline">
          <ellipse cx="-8" cy="78" rx="74" ry="11" fill="var(--ink)" fill-opacity="0.06"/>
          <path d="M -86 78 Q -38 86 12 81 T 92 77" fill="none" stroke="var(--ink)" stroke-opacity="0.28" stroke-width="1.3" stroke-linecap="round"/>
          <path d="M -112 88 Q -42 95 28 89 T 118 86" fill="none" stroke="var(--ink)" stroke-opacity="0.16" stroke-width="1.0" stroke-linecap="round"/>
        </g>

        <!-- Intact Bobbing Giant Gourd -->
        <g id="dz-hero-intact" class="dz-hero-bob">
          <image id="dz-hero-img"
                 href="${heroGourdSrc}"
                 x="-98" y="-128"
                 width="210" height="220"
                 preserveAspectRatio="xMidYMid meet"/>

          <!-- Front gentle waterline wave overlapping gourd base -->
          <path d="M -62 72 Q -20 79 14 74 T 66 73" fill="none" stroke="var(--paper)" stroke-opacity="0.56" stroke-width="2.4" stroke-linecap="round"/>

          <!-- Jagged Calligraphic Fracture Cracks (hidden unless cracking) -->
          <g id="dz-cracks" class="dz-cracks" fill="none" stroke="var(--ink)" stroke-linecap="round" stroke-linejoin="round">
            <path d="M -4 -66 L 8 -28 L -14 12 L 16 48 L 4 76" stroke-width="2.8"/>
            <path d="M 8 -28 L 36 -8 L 48 12" stroke-width="2.1"/>
            <path d="M -14 12 L -46 30 L -54 46" stroke-width="2.1"/>
            <path d="M 16 48 L 42 52" stroke-width="1.6"/>
          </g>
        </g>

        <!-- Shattered Shards Layer (populated during 剖之为瓢) -->
        <g id="dz-shards-layer"></g>
      </g>
    </svg>
  `;

  const svgEl = mountEl.querySelector('#dazun-svg');
  const mtnImg = mountEl.querySelector('#dz-mtn-img');
  const waterInkLayer = mountEl.querySelector('#dz-water-ink-layer');
  const heroImg = mountEl.querySelector('#dz-hero-img');
  const heroIntact = mountEl.querySelector('#dz-hero-intact');
  const cracksEl = mountEl.querySelector('#dz-cracks');
  const shardsLayer = mountEl.querySelector('#dz-shards-layer');
  const driftingLayer = mountEl.querySelector('#dz-drifting-layer');
  const ripplesLayer = mountEl.querySelector('#dz-ripples-layer');
  const surgeLayer = mountEl.querySelector('#dz-surge-layer');
  const moonDisc = mountEl.querySelector('#dz-moon-disc');

  function syncPaletteStops() {
    const themeId = getThemeId();
    const pal = getCanvasPalette(themeId);
    const isNight = themeId === 'ink';

    svgEl.querySelectorAll('.dz-orb-stop').forEach((s) => s.setAttribute('stop-color', isNight ? '#F2EDDC' : '#FFFDF6'));
    if (moonDisc) moonDisc.setAttribute('opacity', isNight ? '0.84' : '0');

    svgEl.querySelectorAll('.dz-water-top, .dz-water-mid, .dz-water-bot').forEach((s) =>
      s.setAttribute('stop-color', isNight ? '#5C6F7C' : pal.inkSecondary)
    );

    if (mtnImg) {
      if (isNight) {
        mtnImg.setAttribute('filter', 'url(#dz-night-mtn)');
        mtnImg.setAttribute('opacity', '0.92');
      } else {
        mtnImg.removeAttribute('filter');
        mtnImg.setAttribute('opacity', themeId === 'antique' ? '0.64' : '0.68');
      }
    }

    if (waterInkLayer) {
      if (isNight) {
        waterInkLayer.setAttribute('filter', 'url(#dz-night-water)');
      } else {
        waterInkLayer.removeAttribute('filter');
      }
    }

    if (heroImg) {
      if (isNight) {
        heroImg.setAttribute('filter', 'url(#dz-night-gourd)');
      } else {
        heroImg.removeAttribute('filter');
      }
    }

    if (driftingLayer) {
      if (isNight) {
        driftingLayer.setAttribute('filter', 'url(#dz-night-gourd)');
      } else {
        driftingLayer.removeAttribute('filter');
      }
    }
  }

  function spawnRipple(cx, cy, maxRx = 140) {
    const ring = createSvgEl('ellipse', {
      cx,
      cy,
      rx: 20,
      ry: 4.6,
      fill: 'none',
      stroke: 'var(--ink)',
      'stroke-opacity': '0.26',
      'stroke-width': '1.15',
      'stroke-linecap': 'round',
      'stroke-dasharray': '16 7 24 10 12 14',
      class: 'dz-ripple-ring'
    });
    ring.style.setProperty('--max-scale', String((maxRx / 20).toFixed(2)));
    ripplesLayer.appendChild(ring);
    setTimeout(() => ring.remove(), 1700);
  }

  function spawnDriftWake(startX, startY, count = 4, spacingMs = 260) {
    for (let i = 0; i < count; i++) {
      const t = setTimeout(() => {
        if (!active) return;
        const wx = startX + i * 72;
        const wy = startY - i * 8 + (i % 2 === 0 ? 4 : -3);
        const g = createSvgEl('g', { fill: 'none', stroke: 'var(--ink)', 'stroke-linecap': 'round' });
        const w1 = createSvgEl('path', {
          d: `M ${wx - 34} ${wy} Q ${wx} ${wy + 7} ${wx + 38} ${wy - 2}`,
          'stroke-width': '1.25',
          class: 'dz-wake-stroke'
        });
        const w2 = createSvgEl('path', {
          d: `M ${wx - 18} ${wy + 10} Q ${wx + 14} ${wy + 14} ${wx + 48} ${wy + 7}`,
          'stroke-width': '0.9',
          class: 'dz-wake-stroke'
        });
        w2.style.animationDelay = '120ms';
        g.appendChild(w1);
        g.appendChild(w2);
        ripplesLayer.appendChild(g);
        setTimeout(() => g.remove(), 2400);
      }, i * spacingMs);
      effectTimers.push(t);
    }
  }

  function getResponsiveSlots() {
    const rect = mountEl.getBoundingClientRect();
    const visibleW =
      rect.width > 0 && rect.height > 0
        ? Math.min(1200, (rect.width / rect.height) * 800)
        : 1200;

    if (visibleW >= 840) {
      return [
        { x: 405, y: 492, scale: 0.74 },
        { x: 795, y: 486, scale: 0.72 },
        { x: 325, y: 544, scale: 0.86 },
        { x: 878, y: 548, scale: 0.84 },
        { x: 458, y: 562, scale: 0.66 },
        { x: 742, y: 568, scale: 0.68 },
        { x: 255, y: 496, scale: 0.6 }
      ];
    }

    const half = Math.max(115, visibleW / 2 - 36);
    let dockTopSvgY = 560;
    const dockEl = mountEl.parentElement?.querySelector('.dazun-dock');
    const ctm = svgEl.getScreenCTM?.();
    if (dockEl && ctm) {
      const dockRect = dockEl.getBoundingClientRect();
      if (dockRect.height > 0 && dockRect.top > 0) {
        const pt = svgEl.createSVGPoint();
        pt.x = rect.left + rect.width / 2;
        pt.y = dockRect.top;
        dockTopSvgY = pt.matrixTransform(ctm.inverse()).y;
      }
    }
    const maxY = Math.min(528, Math.max(422, dockTopSvgY - 38));
    const midY = Math.round(Math.max(388, (maxY + 350) / 2));
    const farY = Math.round(Math.max(346, Math.min(354, midY - 40)));
    const loY = Math.round(maxY);

    return [
      { x: Math.round(600 - half * 0.86), y: midY, scale: 0.38 },
      { x: Math.round(600 + half * 0.86), y: midY + 2, scale: 0.38 },
      { x: Math.round(600 - half * 0.82), y: loY, scale: 0.40 },
      { x: Math.round(600 + half * 0.84), y: loY, scale: 0.40 },
      { x: Math.round(600 - half * 0.90), y: farY + 2, scale: 0.32 },
      { x: Math.round(600 + half * 0.90), y: farY + 4, scale: 0.32 },
      { x: Math.round(600 - half * 0.50), y: Math.max(344, farY - 2), scale: 0.28 }
    ];
  }

  function syncDriftingGourds() {
    const gourds = getGourds();
    const nextIds = new Set(gourds.map((g) => g.id));

    driftingLayer.querySelectorAll('.dz-drifting-gourd[data-id]').forEach((node) => {
      const id = node.getAttribute('data-id');
      if (!nextIds.has(id) && !node.classList.contains('is-exiting') && !node.classList.contains('is-washed')) {
        const m = /translate\(([\d.-]+)px,\s*([\d.-]+)px\)/.exec(node.style.transform || '');
        const sx = m ? parseFloat(m[1]) : 460;
        const sy = m ? parseFloat(m[2]) : 510;
        node.getBoundingClientRect();
        node.classList.add('is-exiting');
        spawnDriftWake(sx + 12, sy + 24, 5, 420);
        setTimeout(() => node.remove(), 6200);
      }
    });

    const slots = getResponsiveSlots();

    gourds.forEach((g, idx) => {
      const slot = slots[idx % slots.length];
      let group = driftingLayer.querySelector(`.dz-drifting-gourd[data-id="${g.id}"]`);
      if (!group) {
        group = createSvgEl('g', {
          class: 'dz-drifting-gourd',
          'data-id': g.id,
          role: 'button',
          tabindex: '0',
          'aria-label': `查看浮游笺：${g.title}`
        });
        const bobWrap = createSvgEl('g', {
          class: 'dz-mini-bob',
          style: `animation-delay: -${(idx * 1.1).toFixed(1)}s`
        });
        const useEl = createSvgEl('use', {
          href: '#dz-mini-gourd',
          x: -44,
          y: -60,
          width: 88,
          height: 112
        });
        const titleEl = createSvgEl('title');
        titleEl.textContent = `${g.title} · ${g.dimension}`;
        bobWrap.appendChild(useEl);
        group.appendChild(titleEl);
        group.appendChild(bobWrap);

        group.addEventListener('click', (e) => {
          e.stopPropagation();
          onClickDriftingGourd(g.id);
        });
        group.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClickDriftingGourd(g.id);
          }
        });
        driftingLayer.appendChild(group);
        if (prevGourdIds.size > 0) {
          group.style.opacity = '0';
          group.style.transform = 'translate(600px, 468px) scale(0.32)';
          group.getBoundingClientRect();
          group.style.opacity = '';
        }
      }

      group.style.transform = `translate(${slot.x}px, ${slot.y}px) scale(${slot.scale})`;
    });

    prevGourdIds = nextIds;
  }

  function clearShatterTimers() {
    shatterTimers.forEach((id) => clearTimeout(id));
    shatterTimers = [];
  }

  function clearEffectTimers() {
    effectTimers.forEach((id) => clearTimeout(id));
    effectTimers = [];
  }

  function resetShatterVisuals() {
    clearShatterTimers();
    shardsLayer.innerHTML = '';
    cracksEl.classList.remove('visible');
    heroIntact.classList.remove('is-cracking', 'is-hidden', 'is-recovering');
  }

  function triggerShatter() {
    resetShatterVisuals();
    const epoch = sceneEpoch;
    const isNight = getThemeId() === 'ink';
    heroIntact.classList.add('is-cracking');
    cracksEl.classList.add('visible');
    spawnRipple(600, 476, 175);

    const t1 = setTimeout(() => {
      if (!active || sceneEpoch !== epoch) return;
      heroIntact.classList.remove('is-cracking');
      heroIntact.classList.add('is-hidden');
      cracksEl.classList.remove('visible');

      // Spawn 7 clipped pieces of the painted giant gourd tumbling & sinking into ink river
      const shardSpecs = [
        { clip: 'dz-shard-clip-0', dx: -68, dy: -32, rot: -55 },
        { clip: 'dz-shard-clip-1', dx: 74, dy: -28, rot: 62 },
        { clip: 'dz-shard-clip-2', dx: -102, dy: 28, rot: -78 },
        { clip: 'dz-shard-clip-3', dx: 96, dy: 22, rot: 70 },
        { clip: 'dz-shard-clip-4', dx: -62, dy: 64, rot: -42 },
        { clip: 'dz-shard-clip-5', dx: 66, dy: 62, rot: 48 },
        { clip: 'dz-shard-clip-6', dx: 24, dy: -72, rot: 120 }
      ];

      shardSpecs.forEach((sp, i) => {
        const g = createSvgEl('g', { class: 'dz-shard' });
        g.style.setProperty('--dx', `${sp.dx}px`);
        g.style.setProperty('--dy', `${sp.dy}px`);
        g.style.setProperty('--rot', `${sp.rot}deg`);
        g.style.animationDelay = `${i * 18}ms`;

        const imgAttrs = {
          href: heroGourdSrc,
          x: -98,
          y: -128,
          width: 210,
          height: 220,
          preserveAspectRatio: 'xMidYMid meet',
          'clip-path': `url(#${sp.clip})`
        };
        if (isNight) imgAttrs.filter = 'url(#dz-night-gourd)';

        g.appendChild(createSvgEl('image', imgAttrs));
        shardsLayer.appendChild(g);
      });

      // Ink water splash droplets
      for (let i = 0; i < 10; i++) {
        const drop = createSvgEl('circle', {
          cx: (i - 4.5) * 14,
          cy: 48,
          r: 2.2 + (i % 3) * 1.1,
          fill: 'var(--ink)',
          'fill-opacity': '0.45',
          class: 'dz-splash-drop'
        });
        drop.style.setProperty('--dx', `${(i - 4.5) * 28}px`);
        drop.style.setProperty('--dy', `${-35 - (i % 4) * 18}px`);
        shardsLayer.appendChild(drop);
      }

      spawnRipple(600, 478, 215);
    }, 340);

    const t2 = setTimeout(() => {
      if (!active || sceneEpoch !== epoch) return;
      shardsLayer.innerHTML = '';
      heroIntact.classList.remove('is-hidden');
      heroIntact.classList.add('is-recovering');
      spawnRipple(600, 476, 140);
    }, 2700);

    const t3 = setTimeout(() => {
      if (sceneEpoch !== epoch) return;
      heroIntact.classList.remove('is-recovering');
    }, 3650);

    shatterTimers.push(t1, t2, t3);
  }

  function triggerFloatBloom() {
    const epoch = sceneEpoch;
    spawnRipple(600, 476, 220);
    effectTimers.push(
      setTimeout(() => {
        if (active && sceneEpoch === epoch) spawnRipple(600, 478, 155);
      }, 280)
    );
    syncDriftingGourds();
  }

  function triggerCongestionWash(keptIds = []) {
    const epoch = sceneEpoch;
    const keepSet = new Set(keptIds);
    const nodes = Array.from(driftingLayer.querySelectorAll('.dz-drifting-gourd[data-id]'));

    nodes.forEach((node, idx) => {
      const nudgeX = 520 + (idx % 4) * 52 + (idx % 2 === 0 ? -14 : 14);
      const nudgeY = 486 + (idx % 3) * 26;
      node.classList.add('is-crowding');
      node.style.transform = `translate(${nudgeX}px, ${nudgeY}px) scale(0.7)`;
    });
    spawnRipple(600, 488, 190);

    effectTimers.push(
      setTimeout(() => {
        if (!active || sceneEpoch !== epoch) return;
        const isNight = getThemeId() === 'ink';
        surgeLayer.innerHTML = '';

        const waveGroup = createSvgEl('g', { class: 'dz-surge-wave-ink' });
        if (isNight) waveGroup.setAttribute('filter', 'url(#dz-night-water)');
        waveGroup.appendChild(createSvgEl('rect', {
          x: -180, y: 390, width: 760, height: 290,
          fill: 'url(#dz-surge-veil)'
        }));
        waveGroup.appendChild(createSvgEl('image', {
          href: waterSrc,
          x: -220, y: 365, width: 880, height: 320,
          opacity: '0.88',
          preserveAspectRatio: 'xMidYMid slice'
        }));
        waveGroup.appendChild(createSvgEl('path', {
          d: 'M -120 474 Q 40 460 190 478 T 480 468',
          fill: 'none',
          stroke: 'var(--ink)',
          'stroke-opacity': '0.22',
          'stroke-width': '1.35',
          'stroke-linecap': 'round',
          'stroke-dasharray': '48 16 72 22'
        }));
        surgeLayer.appendChild(waveGroup);

        const lagGroup = createSvgEl('g', { class: 'dz-surge-wave-lag' });
        if (isNight) lagGroup.setAttribute('filter', 'url(#dz-night-water)');
        lagGroup.appendChild(createSvgEl('image', {
          href: waterSrc,
          x: -280, y: 418, width: 920, height: 280,
          opacity: '0.58',
          preserveAspectRatio: 'xMidYMid slice'
        }));
        surgeLayer.appendChild(lagGroup);

        nodes.forEach((node, idx) => {
          node.classList.remove('is-crowding');
          const id = node.getAttribute('data-id');
          if (!keepSet.has(id)) {
            const m = /translate\(([\d.-]+)px,\s*([\d.-]+)px\)/.exec(node.style.transform || '');
            const sx = m ? parseFloat(m[1]) : 540;
            const sy = m ? parseFloat(m[2]) : 500;
            node.classList.add('is-washed');
            spawnDriftWake(sx + 16, sy + 20, 4, 210 + idx * 40);
            setTimeout(() => node.remove(), 2750);
          }
        });

        effectTimers.push(
          setTimeout(() => {
            if (sceneEpoch !== epoch) return;
            surgeLayer.innerHTML = '';
            if (active) syncDriftingGourds();
          }, 2950)
        );
      }, 640)
    );
  }

  svgEl.addEventListener('click', (e) => {
    const pt = svgEl.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = svgEl.getScreenCTM();
    if (!ctm) return;
    const local = pt.matrixTransform(ctm.inverse());
    spawnRipple(local.x, Math.max(438, local.y), 115);
  });

  syncPaletteStops();

  return {
    start() {
      active = true;
      sceneEpoch += 1;
      svgEl.classList.remove('is-paused');
      resetShatterVisuals();
      syncPaletteStops();
      syncDriftingGourds();
    },
    stop() {
      active = false;
      sceneEpoch += 1;
      svgEl.classList.add('is-paused');
      resetShatterVisuals();
      clearEffectTimers();
      surgeLayer.innerHTML = '';
      driftingLayer.querySelectorAll('.dz-drifting-gourd.is-crowding').forEach((n) => {
        n.classList.remove('is-crowding');
      });
    },
    onThemeChange() {
      syncPaletteStops();
    },
    resize() {
      if (active) syncDriftingGourds();
    },
    syncDriftingGourds,
    triggerShatter,
    triggerFloatBloom,
    triggerCongestionWash
  };
}
