import { getCanvasPalette } from '../../core/theme.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

/**
 * Fine Calligraphic Ink-Wash SVG Scene for Realm 3 (游 · 大樽升维).
 * Crisp on every DPI, pure vector brushwork, native hover/click drifting gourds,
 * and zero-CPU-when-paused CSS/SMIL-free animation choreography.
 */
export function createDazunSvgScene({ mountEl, getThemeId, getGourds, onClickDriftingGourd }) {
  let active = false;
  let sceneEpoch = 0;
  let shatterTimers = [];
  let effectTimers = [];
  let prevGourdIds = new Set();

  mountEl.innerHTML = `
    <svg id="dazun-svg" class="dazun-svg" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" aria-label="江面五石大樽水墨画卷">
      <defs>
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

        <!-- Mist-faded far & near Shan-shui mountains (云气留白) -->
        <linearGradient id="dz-mtn-far" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" class="dz-mtn-far-c" stop-color="#8F988E" stop-opacity="0.34"/>
          <stop offset="72%" class="dz-mtn-far-c" stop-color="#8F988E" stop-opacity="0.14"/>
          <stop offset="100%" class="dz-mtn-far-c" stop-color="#8F988E" stop-opacity="0"/>
        </linearGradient>

        <linearGradient id="dz-mtn-near" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" class="dz-mtn-near-c" stop-color="#6F7A72" stop-opacity="0.38"/>
          <stop offset="78%" class="dz-mtn-near-c" stop-color="#6F7A72" stop-opacity="0.16"/>
          <stop offset="100%" class="dz-mtn-near-c" stop-color="#6F7A72" stop-opacity="0"/>
        </linearGradient>

        <!-- Ink river wash -->
        <linearGradient id="dz-river-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" class="dz-water-top" stop-color="#88928C" stop-opacity="0.16"/>
          <stop offset="45%" class="dz-water-mid" stop-color="#6C7872" stop-opacity="0.28"/>
          <stop offset="100%" class="dz-water-bot" stop-color="#58645E" stop-opacity="0.36"/>
        </linearGradient>

        <!-- Sculpted watercolor gourd shading -->
        <radialGradient id="dz-gourd-body" cx="36%" cy="32%" r="68%">
          <stop offset="0%" class="dz-gourd-hi" stop-color="#E3CA96"/>
          <stop offset="48%" class="dz-gourd-mid" stop-color="#C49F62"/>
          <stop offset="86%" class="dz-gourd-lo" stop-color="#8C6B3B"/>
          <stop offset="100%" class="dz-gourd-edge" stop-color="#6F5129"/>
        </radialGradient>

        <radialGradient id="dz-gourd-highlight" cx="34%" cy="28%" r="42%">
          <stop offset="0%" stop-color="#FFFBF0" stop-opacity="0.46"/>
          <stop offset="100%" stop-color="#FFFBF0" stop-opacity="0"/>
        </radialGradient>

        <!-- Reusable miniature drifting gourd artwork -->
        <symbol id="dz-mini-gourd" viewBox="-48 -68 96 124">
          <ellipse cx="0" cy="40" rx="30" ry="7.5" fill="var(--ink)" fill-opacity="0.12"/>
          <path d="M 1 -46 C 17 -46, 22 -22, 11 -9 C 30 -1, 36 25, 22 36 C 10 44, -12 44, -23 35 C -37 24, -29 -1, -11 -9 C -21 -22, -16 -46, 1 -46 Z"
                fill="url(#dz-gourd-body)" stroke="var(--ink)" stroke-opacity="0.72" stroke-width="2.1"/>
          <path d="M 1 -46 Q 5 -56 12 -53" fill="none" stroke="var(--ink)" stroke-opacity="0.78" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M -11 -9 Q 0 -4 11 -9" fill="none" stroke="var(--seal)" stroke-width="2.8" stroke-linecap="round"/>
          <path d="M 10 -8 Q 18 -1 20 7" fill="none" stroke="var(--seal)" stroke-width="1.6" stroke-linecap="round"/>
          <path d="M -22 37 Q 0 43 22 37" fill="none" stroke="var(--paper)" stroke-opacity="0.45" stroke-width="2"/>
        </symbol>
      </defs>

      <!-- 1. Sky Wash -->
      <rect width="1200" height="800" fill="url(#dz-sky-grad)"/>

      <!-- 2. Pale Sun / Moon Orb -->
      <circle cx="290" cy="170" r="140" fill="url(#dz-orb-grad)"/>
      <circle id="dz-moon-disc" cx="290" cy="170" r="34" fill="#F2EDDC" opacity="0"/>

      <!-- 3. Layered Mist-Faded Ink Mountains -->
      <path d="M -20 430 L -20 350 Q 95 292 215 332 T 470 308 T 760 338 T 1020 296 T 1220 336 L 1220 430 Z"
            fill="url(#dz-mtn-far)"/>
      <path d="M -20 442 L -20 392 Q 140 348 295 384 T 625 364 T 935 390 T 1220 366 L 1220 442 Z"
            fill="url(#dz-mtn-near)"/>

      <!-- 4. Wide Ink River Surface -->
      <rect x="0" y="424" width="1200" height="376" fill="url(#dz-river-grad)"/>

      <!-- Calligraphic Flowing River Wave Strokes -->
      <g class="dz-waves-layer" fill="none" stroke="var(--ink)" stroke-linecap="round">
        <path class="dz-wave dz-wave-slow" d="M -60 446 Q 180 439 420 447 T 900 445 T 1280 448" stroke-opacity="0.11" stroke-width="1.2"/>
        <path class="dz-wave dz-wave-med"  d="M -80 478 Q 220 486 510 476 T 1040 482 T 1300 478" stroke-opacity="0.13" stroke-width="1.3"/>
        <path class="dz-wave dz-wave-slow" d="M -50 518 Q 160 510 390 520 T 860 515 T 1260 522" stroke-opacity="0.12" stroke-width="1.4"/>
        <path class="dz-wave dz-wave-med"  d="M -90 564 Q 260 574 580 562 T 1120 570 T 1320 564" stroke-opacity="0.11" stroke-width="1.3"/>
        <path class="dz-wave dz-wave-slow" d="M -40 616 Q 210 607 490 618 T 980 612 T 1280 618" stroke-opacity="0.09" stroke-width="1.2"/>
        <path class="dz-wave dz-wave-med"  d="M -70 676 Q 240 684 560 674 T 1080 682 T 1300 676" stroke-opacity="0.08" stroke-width="1.1"/>
        <!-- Subtle shore mist highlights -->
        <path d="M 120 462 Q 210 458 295 463" stroke="var(--paper)" stroke-opacity="0.34" stroke-width="1.4"/>
        <path d="M 860 494 Q 950 490 1055 495" stroke="var(--paper)" stroke-opacity="0.30" stroke-width="1.4"/>
      </g>

      <!-- 5. Dynamic Ripples & Surge Wave Layer -->
      <g id="dz-ripples-layer"></g>
      <g id="dz-surge-layer"></g>

      <!-- 6. Up to 7 Clickable Drifting River Gourds -->
      <g id="dz-drifting-layer"></g>

      <!-- 7. Centerpiece Sculpted Five-Dan Giant Gourd (五石大葫芦) -->
      <g id="dz-hero-anchor" transform="translate(600, 404)" pointer-events="none">
        <!-- Soft submerged reflection & waterline cradle -->
        <g class="dz-hero-waterline">
          <ellipse cx="0" cy="64" rx="88" ry="18" fill="var(--ink)" fill-opacity="0.12"/>
          <ellipse cx="0" cy="66" rx="116" ry="23" fill="none" stroke="var(--ink)" stroke-opacity="0.14" stroke-width="1.1" stroke-dasharray="32 14 58 18"/>
          <ellipse cx="0" cy="68" rx="64" ry="12" fill="none" stroke="var(--paper)" stroke-opacity="0.38" stroke-width="1.4"/>
        </g>

        <!-- Intact Bobbing Giant Gourd -->
        <g id="dz-hero-intact" class="dz-hero-bob">
          <!-- Watercolor double-bulb body (asymmetric hand-painted contour) -->
          <path d="M 2 -84
                   C 34 -84, 43 -42, 22 -18
                   C 56 -5, 69 44, 44 63
                   C 21 78, -24 78, -46 62
                   C -71 42, -57 -6, -21 -18
                   C -41 -43, -31 -84, 2 -84 Z"
                fill="url(#dz-gourd-body)"/>

          <!-- Soft sunlit Xuan-paper crescent highlight -->
          <path d="M -8 -74 C -24 -68, -28 -36, -15 -22 C -42 -6, -52 34, -34 52 C -26 24, -18 0, -4 -14 C -14 -32, -16 -56, -8 -74 Z"
                fill="url(#dz-gourd-highlight)"/>

          <!-- Wet-ink bottom belly shadow wash -->
          <path d="M 20 -14 C 50 0, 60 40, 38 58 C 18 71, -18 71, -38 57 C -10 66, 20 58, 34 40 C 44 22, 36 0, 20 -14 Z"
                fill="var(--ink)" fill-opacity="0.16"/>

          <!-- Organic mineral skin speckles -->
          <g fill="var(--ink)" fill-opacity="0.14">
            <circle cx="-24" cy="24" r="1.4"/>
            <circle cx="-14" cy="38" r="1.1"/>
            <circle cx="24" cy="18" r="1.5"/>
            <circle cx="16" cy="42" r="1.2"/>
            <circle cx="-6" cy="-48" r="1.1"/>
            <circle cx="12" cy="-36" r="1.3"/>
            <circle cx="30" cy="32" r="1.0"/>
          </g>

          <!-- Variable-width calligraphic brush outline (thick base, delicate neck, dry-brush breaks) -->
          <path d="M 2 -84
                   C 34 -84, 43 -42, 22 -18
                   C 56 -5, 69 44, 44 63
                   C 21 78, -24 78, -46 62
                   C -71 42, -57 -6, -21 -18
                   C -41 -43, -31 -84, 2 -84 Z"
                fill="none" stroke="var(--ink)" stroke-opacity="0.78" stroke-width="2.2" stroke-linecap="round"
                stroke-dasharray="158 5 190 4 140"/>
          <!-- Weighted calligraphic lower-belly ink stroke -->
          <path d="M 55 24 C 57 46, 44 61, 24 69 C 2 76, -24 75, -44 62 C -54 55, -60 44, -60 32"
                fill="none" stroke="var(--ink)" stroke-opacity="0.82" stroke-width="3.6" stroke-linecap="round"/>

          <!-- Twisted natural woody gourd stem (瓜蒂) -->
          <path d="M 1 -83 C 3 -98, 12 -106, 22 -101 C 28 -98, 26 -90, 20 -92"
                fill="none" stroke="var(--ink)" stroke-opacity="0.86" stroke-width="4.2" stroke-linecap="round"/>
          <path d="M -8 -84 Q 2 -79 12 -84" fill="none" stroke="var(--ink)" stroke-opacity="0.65" stroke-width="2.2" stroke-linecap="round"/>

          <!-- Hand-tied Vermilion Silk Waist Cord & Swaying Tassels (朱红腰绳) -->
          <path d="M -23 -19 Q 0 -9 23 -19" fill="none" stroke="var(--seal)" stroke-width="4.4" stroke-linecap="round"/>
          <path d="M -21 -15 Q 0 -6 21 -15" fill="none" stroke="var(--seal)" stroke-opacity="0.72" stroke-width="2.2" stroke-linecap="round"/>
          <circle cx="19" cy="-16" r="3.8" fill="var(--seal)"/>
          <g class="dz-ribbon-sway">
            <path d="M 20 -15 C 34 -6, 42 8, 46 26" fill="none" stroke="var(--seal)" stroke-width="2.5" stroke-linecap="round"/>
            <path d="M 18 -13 C 28 2, 30 16, 28 34" fill="none" stroke="var(--seal)" stroke-opacity="0.86" stroke-width="2.0" stroke-linecap="round"/>
          </g>

          <!-- Front gentle waterline wave overlapping gourd base -->
          <path d="M -54 62 Q -18 68 12 64 T 58 63" fill="none" stroke="var(--paper)" stroke-opacity="0.52" stroke-width="2.2" stroke-linecap="round"/>

          <!-- Jagged Calligraphic Fracture Cracks (hidden unless cracking) -->
          <g id="dz-cracks" class="dz-cracks" fill="none" stroke="var(--ink)" stroke-linecap="round" stroke-linejoin="round">
            <path d="M -8 -58 L 5 -26 L -12 8 L 14 44 L 4 68" stroke-width="2.8"/>
            <path d="M 5 -26 L 32 -6 L 44 12" stroke-width="2.1"/>
            <path d="M -12 8 L -42 26 L -50 42" stroke-width="2.1"/>
            <path d="M 14 44 L 38 48" stroke-width="1.6"/>
          </g>
        </g>

        <!-- Shattered Shards Layer (populated during 剖之为瓢) -->
        <g id="dz-shards-layer"></g>
      </g>
    </svg>
  `;

  const svgEl = mountEl.querySelector('#dazun-svg');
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

    svgEl.querySelectorAll('.dz-mtn-far-c').forEach((s) => s.setAttribute('stop-color', pal.inkMuted));
    svgEl.querySelectorAll('.dz-mtn-near-c').forEach((s) => s.setAttribute('stop-color', pal.inkSecondary));
    svgEl.querySelectorAll('.dz-water-top, .dz-water-mid, .dz-water-bot').forEach((s) =>
      s.setAttribute('stop-color', isNight ? '#5C6F7C' : pal.inkSecondary)
    );

    svgEl.querySelector('.dz-gourd-hi')?.setAttribute('stop-color', isNight ? '#D4B67E' : '#E5CB98');
    svgEl.querySelector('.dz-gourd-mid')?.setAttribute('stop-color', pal.gourdFill);
    svgEl.querySelector('.dz-gourd-lo')?.setAttribute('stop-color', pal.gourdShade);
    svgEl.querySelector('.dz-gourd-edge')?.setAttribute('stop-color', isNight ? '#5C4628' : '#6F5129');
  }

  function spawnRipple(cx, cy, maxRx = 140) {
    const ring = createSvgEl('ellipse', {
      cx,
      cy,
      rx: 18,
      ry: 5,
      fill: 'none',
      stroke: 'var(--ink)',
      'stroke-opacity': '0.32',
      'stroke-width': '1.4',
      class: 'dz-ripple-ring'
    });
    ring.style.setProperty('--max-scale', String((maxRx / 18).toFixed(2)));
    ripplesLayer.appendChild(ring);
    setTimeout(() => ring.remove(), 1700);
  }

  function getResponsiveSlots() {
    const rect = mountEl.getBoundingClientRect();
    const visibleW =
      rect.width > 0 && rect.height > 0
        ? Math.min(1200, (rect.width / rect.height) * 800)
        : 1200;

    // Desktop & wide screens: generous spread across wide ink river
    if (visibleW >= 840) {
      return [
        { x: 405, y: 492, scale: 0.72 },
        { x: 795, y: 486, scale: 0.7 },
        { x: 325, y: 544, scale: 0.84 },
        { x: 878, y: 548, scale: 0.82 },
        { x: 458, y: 562, scale: 0.64 },
        { x: 742, y: 568, scale: 0.66 },
        { x: 255, y: 496, scale: 0.58 }
      ];
    }

    // Narrow / mobile portrait viewports: keep all 7 gourds strictly inside the visible width
    // AND comfortably above .dazun-dock so every gourd remains unobstructed & clickable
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
    const maxY = Math.min(528, Math.max(418, dockTopSvgY - 38));
    const hiY = Math.round(Math.max(372, maxY - 52));
    const midY = Math.round(Math.max(396, maxY - 26));
    const loY = Math.round(maxY);

    return [
      { x: Math.round(600 - half * 0.86), y: hiY, scale: 0.42 },
      { x: Math.round(600 + half * 0.86), y: hiY, scale: 0.42 },
      { x: Math.round(600 - half * 0.48), y: midY, scale: 0.44 },
      { x: Math.round(600 + half * 0.48), y: midY, scale: 0.44 },
      { x: Math.round(600 - half * 0.88), y: loY, scale: 0.40 },
      { x: Math.round(600 + half * 0.88), y: loY, scale: 0.40 },
      { x: 600, y: loY, scale: 0.42 }
    ];
  }

  function syncDriftingGourds() {
    const gourds = getGourds();
    const nextIds = new Set(gourds.map((g) => g.id));

    // Smoothly shrink, fade ink, and drift evicted gourds slowly eastward off the river (~6.4s)
    driftingLayer.querySelectorAll('.dz-drifting-gourd[data-id]').forEach((node) => {
      const id = node.getAttribute('data-id');
      if (!nextIds.has(id) && !node.classList.contains('is-exiting') && !node.classList.contains('is-washed')) {
        // Force style flush so CSS transition starts cleanly from current resting coordinates
        node.getBoundingClientRect();
        node.classList.add('is-exiting');
        setTimeout(() => node.remove(), 6800);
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
          // Gently float newly released gourd out from the giant gourd waterline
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
    heroIntact.classList.add('is-cracking');
    cracksEl.classList.add('visible');
    spawnRipple(600, 468, 175);

    const t1 = setTimeout(() => {
      if (!active || sceneEpoch !== epoch) return;
      heroIntact.classList.remove('is-cracking');
      heroIntact.classList.add('is-hidden');
      cracksEl.classList.remove('visible');

      // Spawn 7 sculpted gourd shell shards tumbling & sinking into ink river
      const shardSpecs = [
        { d: 'M -18 -64 L 6 -66 L 12 -32 L -14 -28 Z', dx: -68, dy: -32, rot: -55 },
        { d: 'M 8 -62 L 26 -42 L 16 -18 L 2 -26 Z', dx: 74, dy: -28, rot: 62 },
        { d: 'M -36 -6 L -6 -14 L -8 24 L -48 20 Z', dx: -102, dy: 28, rot: -78 },
        { d: 'M -4 -12 L 30 -8 L 38 28 L 0 26 Z', dx: 96, dy: 22, rot: 70 },
        { d: 'M -46 26 L -8 28 L -12 62 L -38 54 Z', dx: -62, dy: 64, rot: -42 },
        { d: 'M -4 30 L 34 28 L 26 64 L -6 66 Z', dx: 66, dy: 62, rot: 48 },
        { d: 'M 2 -86 C 10 -100 20 -102 22 -94 L 8 -78 Z', dx: 24, dy: -72, rot: 120 }
      ];

      shardSpecs.forEach((sp, i) => {
        const g = createSvgEl('g', { class: 'dz-shard' });
        g.style.setProperty('--dx', `${sp.dx}px`);
        g.style.setProperty('--dy', `${sp.dy}px`);
        g.style.setProperty('--rot', `${sp.rot}deg`);
        g.style.animationDelay = `${i * 18}ms`;

        const p = createSvgEl('path', {
          d: sp.d,
          fill: 'url(#dz-gourd-body)',
          stroke: 'var(--ink)',
          'stroke-opacity': '0.78',
          'stroke-width': '1.6'
        });
        g.appendChild(p);
        shardsLayer.appendChild(g);
      });

      // Ink water splash droplets
      for (let i = 0; i < 10; i++) {
        const drop = createSvgEl('circle', {
          cx: (i - 4.5) * 14,
          cy: 42,
          r: 2.2 + (i % 3) * 1.1,
          fill: 'var(--ink)',
          'fill-opacity': '0.45',
          class: 'dz-splash-drop'
        });
        drop.style.setProperty('--dx', `${(i - 4.5) * 28}px`);
        drop.style.setProperty('--dy', `${-35 - (i % 4) * 18}px`);
        shardsLayer.appendChild(drop);
      }

      spawnRipple(600, 470, 215);
    }, 340);

    const t2 = setTimeout(() => {
      if (!active || sceneEpoch !== epoch) return;
      shardsLayer.innerHTML = '';
      heroIntact.classList.remove('is-hidden');
      heroIntact.classList.add('is-recovering');
      spawnRipple(600, 468, 140);
    }, 2700);

    const t3 = setTimeout(() => {
      if (sceneEpoch !== epoch) return;
      heroIntact.classList.remove('is-recovering');
    }, 3650);

    shatterTimers.push(t1, t2, t3);
  }

  function triggerFloatBloom() {
    const epoch = sceneEpoch;
    spawnRipple(600, 468, 220);
    effectTimers.push(
      setTimeout(() => {
        if (active && sceneEpoch === epoch) spawnRipple(600, 470, 155);
      }, 280)
    );
    syncDriftingGourds();
  }

  /**
   * Anti-flood congestion easter egg:
   * Phase 1: Floating gourds jostle & bump together near center.
   * Phase 2: A wide sweeping ink river surge washes excess older gourds eastward off-screen,
   *          leaving only the newest keptIds floating calmly.
   */
  function triggerCongestionWash(keptIds = []) {
    const epoch = sceneEpoch;
    const keepSet = new Set(keptIds);
    const nodes = Array.from(driftingLayer.querySelectorAll('.dz-drifting-gourd[data-id]'));

    // Phase 1: Gently crowd & bump together near river center
    nodes.forEach((node, idx) => {
      const nudgeX = 520 + (idx % 4) * 52 + (idx % 2 === 0 ? -14 : 14);
      const nudgeY = 486 + (idx % 3) * 26;
      node.classList.add('is-crowding');
      node.style.transform = `translate(${nudgeX}px, ${nudgeY}px) scale(0.7)`;
    });
    spawnRipple(600, 488, 190);

    // Phase 2: Wide ink surge sweeps across the river and washes away excess gourds
    effectTimers.push(
      setTimeout(() => {
        if (!active || sceneEpoch !== epoch) return;
        surgeLayer.innerHTML = '';
        const waveGroup = createSvgEl('g', { class: 'dz-surge-wave' });
        const crest = createSvgEl('path', {
          d: 'M -360 442 Q -220 404 -80 446 T 180 436 T 360 452 L 360 660 L -360 660 Z',
          fill: 'var(--ink)',
          'fill-opacity': '0.10'
        });
        const foam1 = createSvgEl('path', {
          d: 'M -320 468 Q -160 444 0 472 T 320 462',
          fill: 'none',
          stroke: 'var(--paper)',
          'stroke-opacity': '0.62',
          'stroke-width': '3',
          'stroke-linecap': 'round'
        });
        const foam2 = createSvgEl('path', {
          d: 'M -280 518 Q -120 496 40 524 T 300 512',
          fill: 'none',
          stroke: 'var(--ink)',
          'stroke-opacity': '0.22',
          'stroke-width': '2',
          'stroke-linecap': 'round'
        });
        waveGroup.appendChild(crest);
        waveGroup.appendChild(foam1);
        waveGroup.appendChild(foam2);
        surgeLayer.appendChild(waveGroup);

        nodes.forEach((node) => {
          node.classList.remove('is-crowding');
          const id = node.getAttribute('data-id');
          if (!keepSet.has(id)) {
            node.classList.add('is-washed');
            setTimeout(() => node.remove(), 2300);
          }
        });

        effectTimers.push(
          setTimeout(() => {
            if (sceneEpoch !== epoch) return;
            surgeLayer.innerHTML = '';
            if (active) syncDriftingGourds();
          }, 2350)
        );
      }, 680)
    );
  }

  // Click open river to cast a quiet ink ripple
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
