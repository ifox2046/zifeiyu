export const PAPER_THEMES = [
  {
    id: 'xuan',
    label: '生宣',
    desc: '暖白宣纸',
    paperColor: '#F7F5F0',
    paperBottom: '#EAE3D3',
    inkColor: '#2B2926',
    sealColor: '#94342B',
    isDark: false
  },
  {
    id: 'ink',
    label: '夜宣',
    desc: '松烟暗色',
    paperColor: '#1C1E1F',
    paperBottom: '#15181B',
    inkColor: '#E8E2D6',
    sealColor: '#D66559',
    isDark: true
  },
  {
    id: 'bamboo',
    label: '竹青',
    desc: '淡青竹纸',
    paperColor: '#EDF2EE',
    paperBottom: '#DCE5DD',
    inkColor: '#222A24',
    sealColor: '#933830',
    isDark: false
  },
  {
    id: 'antique',
    label: '旧笺',
    desc: '茶染古宣',
    paperColor: '#EFE8D8',
    paperBottom: '#DFD2B8',
    inkColor: '#2E241B',
    sealColor: '#8F3127',
    isDark: false
  }
];

export function getThemeMeta(themeId) {
  return PAPER_THEMES.find((t) => t.id === themeId) || PAPER_THEMES[0];
}

export function systemPrefersDark() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function resolveEffectiveTheme(themeId, autoNight, prefersDark = systemPrefersDark()) {
  if (autoNight && prefersDark) {
    return 'ink';
  }
  return getThemeMeta(themeId).id;
}

export function applyTheme(themeId) {
  const meta = getThemeMeta(themeId);
  if (typeof document === 'undefined') return meta;

  document.documentElement.dataset.theme = meta.id;
  document.documentElement.style.colorScheme = meta.isDark ? 'dark' : 'light';
  document.body.setAttribute('data-theme', meta.id);

  let themeMeta = document.querySelector('meta[name="theme-color"]');
  if (!themeMeta) {
    themeMeta = document.createElement('meta');
    themeMeta.setAttribute('name', 'theme-color');
    document.head.appendChild(themeMeta);
  }
  themeMeta.setAttribute('content', meta.paperColor);

  return meta;
}

/**
 * Calibrated Canvas palette shared across Oak (栖), Dazun (游), and 3:4 Postcard Export.
 */
export function getCanvasPalette(themeId) {
  if (themeId === 'ink') {
    return {
      bgTop: '#1C1E1F',
      bgBottom: '#14171A',
      inkPrimary: '#E8E2D6',
      inkSecondary: '#B3ACA0',
      inkMuted: '#888A8E',
      sealRed: '#D66559',
      hillFar: 'rgba(54, 62, 68, 0.44)',
      hillNear: 'rgba(38, 45, 51, 0.72)',
      ground: 'rgba(28, 33, 38, 0.92)',
      trunk: '#363C42',
      trunkEdge: '#4D565F',
      burl: '#24292E',
      canopy: [
        'rgba(62, 86, 82, 0.52)',
        'rgba(48, 66, 72, 0.54)',
        'rgba(82, 106, 98, 0.44)'
      ],
      leaf: 'rgba(154, 188, 172, 0.82)',
      moon: 'rgba(242, 237, 220, 0.86)',
      tagBg: 'rgba(235, 226, 206, 0.90)',
      tagText: '#23201B',
      figure: 'rgba(222, 224, 220, 0.76)',
      rain: 'rgba(196, 212, 218, 0.24)',
      waterFar: 'rgba(52, 64, 72, 0.34)',
      waterMid: 'rgba(40, 52, 60, 0.48)',
      waterLine: 'rgba(218, 224, 228, 0.16)',
      gourdFill: '#C5A26E',
      gourdShade: '#8B6D43',
      gourdStroke: '#E8DFCC',
      paperSpeckDark: 'rgba(0, 0, 0, 0.08)',
      paperSpeckLight: 'rgba(232, 226, 214, 0.035)',
      paperFiber: 'rgba(212, 216, 220, 0.04)'
    };
  }

  if (themeId === 'bamboo') {
    return {
      bgTop: '#EDF2EE',
      bgBottom: '#DCE5DD',
      inkPrimary: '#222A24',
      inkSecondary: '#4A584E',
      inkMuted: '#657569',
      sealRed: '#933830',
      hillFar: 'rgba(130, 152, 138, 0.25)',
      hillNear: 'rgba(98, 122, 108, 0.34)',
      ground: 'rgba(88, 106, 94, 0.36)',
      trunk: '#2B332D',
      trunkEdge: '#445047',
      burl: '#1E2420',
      canopy: [
        'rgba(58, 92, 76, 0.44)',
        'rgba(78, 112, 92, 0.38)',
        'rgba(44, 72, 60, 0.46)'
      ],
      leaf: 'rgba(72, 110, 84, 0.82)',
      moon: 'rgba(250, 255, 250, 0.68)',
      tagBg: 'rgba(248, 252, 248, 0.92)',
      tagText: '#222A24',
      figure: 'rgba(34, 42, 36, 0.80)',
      rain: 'rgba(64, 88, 76, 0.18)',
      waterFar: 'rgba(112, 140, 126, 0.24)',
      waterMid: 'rgba(84, 114, 102, 0.30)',
      waterLine: 'rgba(42, 66, 54, 0.16)',
      gourdFill: '#C8A872',
      gourdShade: '#967643',
      gourdStroke: '#2D3830',
      paperSpeckDark: 'rgba(34, 48, 38, 0.048)',
      paperSpeckLight: 'rgba(255, 255, 255, 0.13)',
      paperFiber: 'rgba(72, 94, 80, 0.055)'
    };
  }

  if (themeId === 'antique') {
    return {
      bgTop: '#EFE8D8',
      bgBottom: '#DFD1B6',
      inkPrimary: '#2E241B',
      inkSecondary: '#5B4B3C',
      inkMuted: '#786655',
      sealRed: '#8F3127',
      hillFar: 'rgba(154, 132, 104, 0.28)',
      hillNear: 'rgba(124, 100, 76, 0.38)',
      ground: 'rgba(104, 84, 64, 0.44)',
      trunk: '#382A20',
      trunkEdge: '#544032',
      burl: '#261C15',
      canopy: [
        'rgba(88, 86, 60, 0.46)',
        'rgba(116, 92, 62, 0.40)',
        'rgba(66, 74, 54, 0.48)'
      ],
      leaf: 'rgba(138, 92, 56, 0.80)',
      moon: 'rgba(252, 236, 206, 0.62)',
      tagBg: 'rgba(250, 243, 228, 0.92)',
      tagText: '#2E241B',
      figure: 'rgba(46, 36, 27, 0.80)',
      rain: 'rgba(86, 68, 52, 0.19)',
      waterFar: 'rgba(138, 118, 92, 0.26)',
      waterMid: 'rgba(112, 92, 68, 0.32)',
      waterLine: 'rgba(66, 50, 36, 0.16)',
      gourdFill: '#C29A5C',
      gourdShade: '#8E6936',
      gourdStroke: '#382A20',
      paperSpeckDark: 'rgba(64, 46, 28, 0.056)',
      paperSpeckLight: 'rgba(255, 249, 236, 0.10)',
      paperFiber: 'rgba(96, 74, 48, 0.068)'
    };
  }

  // Default: xuan (生宣)
  return {
    bgTop: '#F7F5F0',
    bgBottom: '#EAE3D3',
    inkPrimary: '#2B2926',
    inkSecondary: '#575148',
    inkMuted: '#787065',
    sealRed: '#94342B',
    hillFar: 'rgba(155, 162, 152, 0.24)',
    hillNear: 'rgba(126, 134, 122, 0.32)',
    ground: 'rgba(112, 108, 96, 0.36)',
    trunk: '#332E28',
    trunkEdge: '#4D463D',
    burl: '#24201B',
    canopy: [
      'rgba(66, 88, 76, 0.44)',
      'rgba(86, 104, 88, 0.40)',
      'rgba(52, 66, 58, 0.46)'
    ],
    leaf: 'rgba(84, 108, 86, 0.82)',
    moon: 'rgba(255, 253, 246, 0.68)',
    tagBg: 'rgba(252, 249, 242, 0.92)',
    tagText: '#2B2926',
    figure: 'rgba(43, 41, 38, 0.78)',
    rain: 'rgba(72, 86, 78, 0.18)',
    waterFar: 'rgba(136, 146, 140, 0.24)',
    waterMid: 'rgba(108, 120, 114, 0.30)',
    waterLine: 'rgba(54, 52, 48, 0.15)',
    gourdFill: '#CBA96F',
    gourdShade: '#967642',
    gourdStroke: '#332E28',
    paperSpeckDark: 'rgba(44, 38, 30, 0.048)',
    paperSpeckLight: 'rgba(255, 253, 248, 0.12)',
    paperFiber: 'rgba(82, 74, 60, 0.058)'
  };
}

const paperTileCache = new Map();

/**
 * Lightweight cached procedural Xuan paper fiber + mineral grain tile (256x256).
 */
export function getPaperTile(themeId) {
  if (typeof document === 'undefined') return null;
  const id = getThemeMeta(themeId).id;
  if (paperTileCache.has(id)) {
    return paperTileCache.get(id);
  }

  const tile = document.createElement('canvas');
  tile.width = 256;
  tile.height = 256;
  const tctx = tile.getContext('2d');
  const pal = getCanvasPalette(id);

  let s = id === 'ink' ? 9137 : id === 'antique' ? 4219 : id === 'bamboo' ? 6353 : 1723;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  for (let i = 0; i < 900; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 0.4 + rand() * 1.1;
    tctx.fillStyle = rand() > 0.45 ? pal.paperSpeckDark : pal.paperSpeckLight;
    tctx.fillRect(x, y, r, r);
  }

  tctx.strokeStyle = pal.paperFiber;
  tctx.lineWidth = 0.75;
  for (let i = 0; i < 68; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const angle = rand() * Math.PI * 2;
    const len = 6 + rand() * 18;
    const cx = x + Math.cos(angle + 0.4) * (len * 0.5);
    const cy = y + Math.sin(angle + 0.4) * (len * 0.5);
    tctx.beginPath();
    tctx.moveTo(x, y);
    tctx.quadraticCurveTo(cx, cy, x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    tctx.stroke();
  }

  paperTileCache.set(id, tile);
  return tile;
}
