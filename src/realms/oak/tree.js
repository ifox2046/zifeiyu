export const MAX_EXTRA_BRANCHES = 28;

export function mulberry32(a) {
  let state = a >>> 0;
  return function () {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildTreeGeometry(treeState, viewport) {
  const width = viewport.width;
  const height = viewport.height;
  const groundRatio = viewport.groundRatio ?? 0.84;
  const centerXRatio = viewport.centerXRatio ?? 0.5;
  const scaleMultiplier = viewport.scaleMultiplier ?? 1;

  const rand = mulberry32(treeState.seed);
  const branches = [];
  const canopyClusters = [];
  const burls = [];

  const cx = width * centerXRatio;
  const groundY = height * groundRatio;
  const scale = (Math.min(width, height) / 680) * scaleMultiplier;

  const effectiveGnarl = Math.min(treeState.gnarlLevel || 0, 18);
  const girthBonus = 1 + effectiveGnarl * 0.018;
  const baseLen = Math.max(88, Math.min(185, 138 * scale));
  const baseWidth = Math.max(22, Math.min(54, 34 * scale * girthBonus));

  const rootCount = 5;
  for (let i = 0; i < rootCount; i++) {
    const t = i / (rootCount - 1) - 0.5;
    const dir = t * 2.1 + (rand() - 0.5) * 0.25;
    const rLen = baseLen * (0.48 + rand() * 0.34);
    branches.push({
      x1: cx + t * baseWidth * 0.7,
      y1: groundY - 10 * scale,
      cx: cx + dir * rLen * 0.55,
      cy: groundY + (12 + rand() * 14) * scale,
      x2: cx + dir * rLen,
      y2: groundY + (18 + rand() * 20) * scale,
      w1: baseWidth * 0.34,
      w2: Math.max(2, 2.5 * scale),
      depth: 0,
      isRoot: true,
      phase: rand() * Math.PI * 2
    });
  }

  function growBranch(x, y, angle, length, branchWidth, depth, maxDepth) {
    const gnarlBias = 0.28 + Math.min(effectiveGnarl, 12) * 0.032;
    const bend = (rand() - 0.5) * gnarlBias * 2.2;
    const endAngle = angle + bend;
    const x2 = x + Math.cos(endAngle) * length;
    const y2 = y + Math.sin(endAngle) * length;

    const perp = endAngle + Math.PI / 2;
    const curveAmt = (rand() - 0.5) * length * (0.38 + Math.min(effectiveGnarl, 12) * 0.02);
    const ctrlX = (x + x2) * 0.5 + Math.cos(perp) * curveAmt;
    const ctrlY = (y + y2) * 0.5 + Math.sin(perp) * curveAmt;

    const branch = {
      x1: x,
      y1: y,
      cx: ctrlX,
      cy: ctrlY,
      x2,
      y2,
      w1: branchWidth,
      w2: Math.max(1.4, branchWidth * (0.64 + rand() * 0.08)),
      depth,
      isRoot: false,
      phase: rand() * Math.PI * 2
    };
    branches.push(branch);

    if (depth <= 2 && rand() < 0.58 + Math.min(effectiveGnarl, 10) * 0.035) {
      const bt = 0.3 + rand() * 0.5;
      const bx = (1 - bt) * (1 - bt) * x + 2 * (1 - bt) * bt * ctrlX + bt * bt * x2;
      const by = (1 - bt) * (1 - bt) * y + 2 * (1 - bt) * bt * ctrlY + bt * bt * y2;
      burls.push({
        x: bx + (rand() - 0.5) * branchWidth * 0.5,
        y: by + (rand() - 0.5) * branchWidth * 0.3,
        rx: branchWidth * (0.36 + rand() * 0.28),
        ry: branchWidth * (0.28 + rand() * 0.22),
        rot: rand() * Math.PI
      });
    }

    if (depth >= maxDepth) {
      const clusterCount = 3 + Math.floor(rand() * 3);
      for (let c = 0; c < clusterCount; c++) {
        canopyClusters.push({
          x: x2 + (rand() - 0.5) * 46 * scale,
          y: y2 + (rand() - 0.5) * 32 * scale,
          r: (20 + rand() * 26) * scale * (1 + Math.min(effectiveGnarl, 8) * 0.03),
          tone: rand(),
          phase: rand() * Math.PI * 2,
          depth
        });
      }
      return;
    }

    const subCount = depth === 0 ? 3 : depth < 3 ? 2 + (rand() < 0.45 ? 1 : 0) : 2;
    for (let i = 0; i < subCount; i++) {
      const spread = depth === 0 ? 1.15 : 0.92;
      const offset =
        subCount === 1
          ? (rand() - 0.5) * 0.5
          : (i / (subCount - 1) - 0.5) * spread + (rand() - 0.5) * 0.32;
      const nextAngle = endAngle + offset;
      const nextLen = length * (0.68 + rand() * 0.16);
      growBranch(x2, y2, nextAngle, nextLen, branch.w2, depth + 1, maxDepth);
    }

    if (depth >= maxDepth - 1) {
      canopyClusters.push({
        x: x2 + (rand() - 0.5) * 30 * scale,
        y: y2 + (rand() - 0.5) * 22 * scale,
        r: (18 + rand() * 22) * scale,
        tone: rand(),
        phase: rand() * Math.PI * 2,
        depth
      });
    }
  }

  const initialLean = (rand() - 0.5) * 0.28;
  growBranch(cx, groundY, -Math.PI / 2 + initialLean, baseLen, baseWidth, 0, 4);

  const baseCandidates = branches.filter((b) => !b.isRoot && b.depth >= 1 && b.depth <= 3);
  const extraList = Array.isArray(treeState.extraBranches) ? treeState.extraBranches : [];

  for (const spec of extraList) {
    if (!baseCandidates.length) break;
    const parent = baseCandidates[spec.parentIndex % baseCandidates.length];
    const bRand = mulberry32(spec.seed);
    const baseAngle = Math.atan2(parent.y2 - parent.y1, parent.x2 - parent.x1);
    const angle = baseAngle + spec.angleOffset;
    const len = (52 * spec.lenScale + bRand() * 24) * scale;
    const x2 = parent.x2 + Math.cos(angle) * len;
    const y2 = parent.y2 + Math.sin(angle) * len;
    const ctrlX = (parent.x2 + x2) * 0.5 + (bRand() - 0.5) * 34 * scale;
    const ctrlY = (parent.y2 + y2) * 0.5 + (bRand() - 0.5) * 28 * scale;

    branches.push({
      x1: parent.x2,
      y1: parent.y2,
      cx: ctrlX,
      cy: ctrlY,
      x2,
      y2,
      w1: Math.max(3 * scale, parent.w2 * 0.88),
      w2: Math.max(1.4, 1.7 * scale),
      depth: 4,
      isRoot: false,
      isExtra: true,
      phase: bRand() * Math.PI * 2
    });

    burls.push({
      x: parent.x2,
      y: parent.y2,
      rx: Math.max(5 * scale, parent.w2 * 0.68),
      ry: Math.max(4 * scale, parent.w2 * 0.52),
      rot: bRand() * Math.PI
    });

    for (let i = 0; i < 4; i++) {
      canopyClusters.push({
        x: x2 + (bRand() - 0.5) * 44 * scale,
        y: y2 + (bRand() - 0.5) * 30 * scale,
        r: (18 + bRand() * 24) * scale,
        tone: bRand(),
        phase: bRand() * Math.PI * 2,
        depth: 4
      });
    }
  }

  return { branches, canopyClusters, burls, scale, cx, groundY };
}

export function addExtraGnarlBranch(treeState, geometry, targetX, targetY) {
  const candidates = geometry.branches.filter((b) => !b.isRoot && b.depth >= 1 && b.depth <= 3);
  if (!candidates.length) {
    return { x: geometry.cx, y: geometry.groundY - 120 };
  }

  const branchSeed =
    (treeState.seed * 31 +
      (treeState.gnarlLevel + 1) * 97 +
      (treeState.extraBranches.length + 1) * 389) >>>
    0;
  const rand = mulberry32(branchSeed);

  let parentIndex = Math.floor(rand() * candidates.length);
  if (typeof targetX === 'number' && typeof targetY === 'number') {
    let bestDist = Infinity;
    for (let i = 0; i < candidates.length; i++) {
      const b = candidates[i];
      const d = Math.hypot(b.x2 - targetX, b.y2 - targetY);
      if (d < bestDist) {
        bestDist = d;
        parentIndex = i;
      }
    }
  }

  const spec = {
    parentIndex,
    angleOffset: (rand() > 0.5 ? 1 : -1) * (0.45 + rand() * 0.7),
    lenScale: 0.72 + rand() * 0.6,
    seed: branchSeed
  };

  if (treeState.extraBranches.length < MAX_EXTRA_BRANCHES) {
    treeState.extraBranches.push(spec);
  } else {
    treeState.extraBranches[treeState.gnarlLevel % MAX_EXTRA_BRANCHES] = spec;
  }

  const parent = candidates[parentIndex];
  const baseAngle = Math.atan2(parent.y2 - parent.y1, parent.x2 - parent.x1);
  const angle = baseAngle + spec.angleOffset;
  const len = 62 * spec.lenScale * geometry.scale;
  return {
    x: parent.x2 + Math.cos(angle) * len,
    y: parent.y2 + Math.sin(angle) * len
  };
}

export function applyOfflineGrowth(treeState, now = Date.now()) {
  const lastVisitAt = treeState.lastVisitAt || now;
  const elapsedMs = Math.max(0, now - lastVisitAt);
  const elapsedHours = elapsedMs / 3_600_000;

  treeState.lastVisitAt = now;
  if (elapsedHours < 2) {
    return { grew: false, elapsedHours, addedYears: 0, addedShade: 0, addedBranches: 0 };
  }

  const rand = mulberry32((treeState.seed + Math.floor(now / 3_600_000)) >>> 0);
  const addedYears = Math.min(360, Math.max(6, Math.round(elapsedHours * 3.5)));
  const addedShade = Math.min(120, Math.max(2, Math.round(elapsedHours * 1.15)));

  let addedBranches = 0;
  if (elapsedHours >= 48) {
    addedBranches = rand() < 0.7 ? 2 : 1;
  } else if (elapsedHours >= 18) {
    addedBranches = 1;
  } else if (elapsedHours >= 6) {
    addedBranches = rand() < 0.65 ? 1 : 0;
  }

  treeState.years += addedYears;
  treeState.shade += addedShade;
  treeState.gnarlLevel += Math.max(1, addedBranches);

  let actuallyAdded = 0;
  for (let i = 0; i < addedBranches; i++) {
    if (treeState.extraBranches.length >= MAX_EXTRA_BRANCHES) break;
    const specSeed = (treeState.seed * 17 + Math.floor(now / 60_000) + i * 733) >>> 0;
    const r = mulberry32(specSeed);
    treeState.extraBranches.push({
      parentIndex: Math.floor(r() * 48),
      angleOffset: (r() > 0.5 ? 1 : -1) * (0.48 + r() * 0.68),
      lenScale: 0.75 + r() * 0.55,
      seed: specSeed
    });
    actuallyAdded += 1;
  }

  return { grew: true, elapsedHours, addedYears, addedShade, addedBranches: actuallyAdded };
}

export function resolveTagPositions(hangingTags, geometry) {
  const outerBranches = geometry.branches.filter((b) => !b.isRoot && b.depth >= 2);
  if (!outerBranches.length) return [];
  return hangingTags.map((tag, idx) => {
    const bIdx = typeof tag.branchIndex === 'number' ? tag.branchIndex : idx * 7 + 3;
    const b = outerBranches[bIdx % outerBranches.length];
    return { ...tag, x: b.x2, y: b.y2 };
  });
}
