// iceloc — DaisyDisk-style interactive Sunburst frontend (zero dependencies)

const MAX_RINGS = 6;
const MIN_ARC_RAD = 0.015; // ~0.86 deg; smaller siblings collapse into "other"
const ZOOM_MS = 300;
const START_ANGLE = -Math.PI / 2;
const FULL_CIRCLE = Math.PI * 2;

// 12-hue high-harmony palette for Module coloring
const MODULE_HUES = [
  { h: 214, s: 78, l: 55 }, // azure
  { h: 162, s: 66, l: 44 }, // emerald
  { h: 35,  s: 88, l: 54 }, // amber
  { h: 342, s: 76, l: 58 }, // rose
  { h: 262, s: 68, l: 60 }, // violet
  { h: 190, s: 78, l: 45 }, // cyan
  { h: 14,  s: 82, l: 56 }, // coral
  { h: 92,  s: 56, l: 46 }, // moss
  { h: 292, s: 62, l: 58 }, // plum
  { h: 48,  s: 86, l: 50 }, // gold
  { h: 176, s: 64, l: 42 }, // teal
  { h: 235, s: 70, l: 62 }, // indigo
];

const RECENCY_STOPS = [
  { t: 0.00, r: 92,  g: 111, b: 140 }, // > 1y: cool slate
  { t: 0.28, r: 78,  g: 154, b: 159 }, // ~2-3mo: teal
  { t: 0.56, r: 227, g: 168, b: 66  }, // ~2wk: warm gold
  { t: 0.80, r: 238, g: 108, b: 59  }, // ~2d: tangerine
  { t: 1.00, r: 229, g: 57,  b: 69  }, // today: hot coral
];

// ---------- DOM refs ----------
const canvas = document.getElementById("sunburstCanvas");
const ctx = canvas.getContext("2d");
const canvasStage = document.getElementById("canvasStage");
const breadcrumbsEl = document.getElementById("breadcrumbs");
const langChipsEl = document.getElementById("langChips");
const scanMetaEl = document.getElementById("scanMeta");
const ignoreToggleEl = document.getElementById("ignoreToggle");
const ignoredBadgeEl = document.getElementById("ignoredBadge");
const rescanBtnEl = document.getElementById("rescanBtn");
const themeBtnEl = document.getElementById("themeBtn");
const legendBarEl = document.getElementById("legendBar");
const inspectorCardEl = document.getElementById("inspectorCard");
const listTitleEl = document.getElementById("listTitle");
const listCountEl = document.getElementById("listCount");
const rankedListEl = document.getElementById("rankedList");
const centerHubEl = document.getElementById("centerHub");
const centerTitleEl = document.getElementById("centerTitle");
const centerSlocEl = document.getElementById("centerSloc");
const centerSubEl = document.getElementById("centerSub");
const chartEmptyEl = document.getElementById("chartEmpty");
const tooltipEl = document.getElementById("tooltip");
const loadingBarEl = document.getElementById("loadingBar");

// ---------- App State ----------
const state = {
  scan: null,
  langMap: new Map(), // id -> { id, name, color, sloc, files }
  useIgnore: true,
  colorMode: "module", // "module" | "language" | "recency"
  activeLangs: new Set(), // empty => All
  tree: null,
  focusPath: "",
  pinnedNode: null, // file or synthetic "other" node
  hoveredNode: null,
  arcs: [], // current laid out arcs for hit testing
  geom: { cx: 0, cy: 0, innerR: 60, ringWidths: [], maxR: 200 },
  anim: null, // active zoom transition
  dpr: window.devicePixelRatio || 1,
  stageW: 0,
  stageH: 0,
};

// ---------- Theme Init ----------
function initTheme() {
  const saved = localStorage.getItem("iceloc-theme");
  const dark = saved ? saved === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  localStorage.setItem("iceloc-theme", next);
  if (state.tree) {
    renderAllViews(false);
  } else {
    drawScene();
  }
}

// ---------- Formatting Helpers ----------
function fmtNum(n) {
  return Number(n || 0).toLocaleString("en-US");
}

function fmtCompact(n) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${(n / 1000).toFixed(1)}k`;
  if (n >= 1000) return `${(n / 1000).toFixed(2)}k`;
  return String(n);
}

function fmtPct(part, total) {
  if (!total) return "0%";
  const pct = (part / total) * 100;
  if (pct >= 10) return `${pct.toFixed(1)}%`;
  if (pct >= 1) return `${pct.toFixed(1)}%`;
  if (pct >= 0.1) return `${pct.toFixed(2)}%`;
  return "<0.1%";
}

function fmtBytes(b) {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

function fmtAge(epochSec, nowSec) {
  if (!epochSec) return "unknown";
  const diff = Math.max(0, nowSec - epochSec);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 86400 * 30) return `${Math.floor(diff / 86400)}d ago`;
  if (diff < 86400 * 365) return `${Math.floor(diff / (86400 * 30))}mo ago`;
  return `${(diff / (86400 * 365)).toFixed(1)}y ago`;
}

function fmtDate(epochSec) {
  if (!epochSec) return "—";
  return new Date(epochSec * 1000).toLocaleString();
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

// ---------- Color Helpers ----------
function hslToRgb(h, s, l) {
  const hn = ((h % 360) + 360) % 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const hp = hn / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let r = 0, g = 0, b = 0;
  if (hp < 1) [r, g, b] = [c, x, 0];
  else if (hp < 2) [r, g, b] = [x, c, 0];
  else if (hp < 3) [r, g, b] = [0, c, x];
  else if (hp < 4) [r, g, b] = [0, x, c];
  else if (hp < 5) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const m = ln - c / 2;
  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
  };
}

function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  const n = Number.parseInt(clean, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToCss({ r, g, b }, alpha = 1) {
  if (alpha < 1) return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  return `rgb(${r}, ${g}, ${b})`;
}

function rgbToHsl({ r, g, b }) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
  }
  return { h, s: s * 100, l: l * 100 };
}

function contrastTextColor(rgb) {
  const yiq = (rgb.r * 299 + rgb.g * 587 + rgb.b * 114) / 1000;
  return yiq >= 150 ? "#111827" : "#F8FAFC";
}

function recencyScore(mtimeSec, nowSec) {
  if (!mtimeSec) return 0;
  const ageDays = Math.max(0, (nowSec - mtimeSec) / 86400);
  return 1 - Math.min(1, Math.log1p(ageDays) / Math.log1p(365));
}

function recencyColor(t) {
  const clamped = Math.max(0, Math.min(1, t));
  for (let i = 0; i < RECENCY_STOPS.length - 1; i++) {
    const a = RECENCY_STOPS[i];
    const b = RECENCY_STOPS[i + 1];
    if (clamped >= a.t && clamped <= b.t) {
      const u = (clamped - a.t) / (b.t - a.t || 1);
      return {
        r: Math.round(a.r + (b.r - a.r) * u),
        g: Math.round(a.g + (b.g - a.g) * u),
        b: Math.round(a.b + (b.b - a.b) * u),
      };
    }
  }
  const last = RECENCY_STOPS[RECENCY_STOPS.length - 1];
  return { r: last.r, g: last.g, b: last.b };
}

function getArcColor(node, depth, moduleIdx, siblingIdx) {
  const isDark = document.documentElement.dataset.theme === "dark";

  if (node.isOther) {
    return isDark ? { r: 75, g: 82, b: 96 } : { r: 168, g: 174, b: 186 };
  }

  if (state.colorMode === "language") {
    const langId = node.isDir ? node.dominantLang : node.lang;
    const spec = state.langMap.get(langId);
    const baseRgb = spec ? hexToRgb(spec.color) : { r: 120, g: 130, b: 145 };
    const hsl = rgbToHsl(baseRgb);
    const shift = (depth - 1) * (isDark ? -2.5 : 3.2) + (siblingIdx % 2 === 0 ? 1.5 : -1.5);
    const l = Math.max(26, Math.min(74, hsl.l + shift));
    const s = Math.max(24, hsl.s - (node.isDir ? 6 : 0));
    return hslToRgb(hsl.h, s, l);
  }

  if (state.colorMode === "recency") {
    const nowSec = state.scan?.scannedAt || Math.floor(Date.now() / 1000);
    const score = node.isDir ? node.recencyAvg : recencyScore(node.mtime, nowSec);
    return recencyColor(score);
  }

  // Default: "module" mode — distinct hue per top-level module under focus root
  const palette = MODULE_HUES[Math.abs(moduleIdx) % MODULE_HUES.length];
  const depthStep = isDark ? -3.2 : 4.2;
  const siblingShift = siblingIdx % 2 === 0 ? 2.4 : -2.4;
  const h = palette.h + (depth - 1) * 3.5;
  const s = Math.max(38, palette.s - (depth - 1) * 4.5);
  const l = Math.max(28, Math.min(78, palette.l + (depth - 1) * depthStep + siblingShift));
  return hslToRgb(h, s, l);
}

// ---------- Tree Building & Filtering ----------
function buildFilteredTree() {
  if (!state.scan) return null;
  const nowSec = state.scan.scannedAt;
  const filterOn = state.activeLangs.size > 0;

  const root = {
    id: "",
    name: state.scan.rootName,
    relPath: "",
    isDir: true,
    sloc: 0,
    totalLines: 0,
    blankLines: 0,
    commentLines: 0,
    size: 0,
    totalFiles: 0,
    children: [],
    childMap: new Map(),
    parent: null,
    langCounts: new Map(),
    dominantLang: null,
    recencyWeightedSum: 0,
    recencyAvg: 0,
    maxMtime: 0,
  };

  for (const f of state.scan.files) {
    if (filterOn && !state.activeLangs.has(f.l)) continue;

    const parts = f.p.split("/");
    let cur = root;
    let acc = "";

    for (let i = 0; i < parts.length - 1; i++) {
      const seg = parts[i];
      acc = acc ? `${acc}/${seg}` : seg;
      let dir = cur.childMap.get(seg);
      if (!dir) {
        dir = {
          id: acc,
          name: seg,
          relPath: acc,
          isDir: true,
          sloc: 0,
          totalLines: 0,
          blankLines: 0,
          commentLines: 0,
          size: 0,
          totalFiles: 0,
          children: [],
          childMap: new Map(),
          parent: cur,
          langCounts: new Map(),
          dominantLang: null,
          recencyWeightedSum: 0,
          recencyAvg: 0,
          maxMtime: 0,
        };
        cur.childMap.set(seg, dir);
        cur.children.push(dir);
      }
      cur = dir;
    }

    const fileName = parts[parts.length - 1];
    const fileNode = {
      id: f.p,
      name: fileName,
      relPath: f.p,
      isDir: false,
      lang: f.l,
      sloc: f.c,
      totalLines: f.t,
      blankLines: f.b,
      commentLines: f.g,
      size: f.s,
      mtime: f.m,
      totalFiles: 1,
      children: [],
      parent: cur,
      dominantLang: f.l,
      recencyAvg: recencyScore(f.m, nowSec),
      maxMtime: f.m,
    };
    cur.children.push(fileNode);
  }

  function finalize(node) {
    if (!node.isDir) return;
    for (const c of node.children) {
      finalize(c);
      node.sloc += c.sloc;
      node.totalLines += c.totalLines;
      node.blankLines += c.blankLines;
      node.commentLines += c.commentLines;
      node.size += c.size;
      node.totalFiles += c.totalFiles;
      if (c.maxMtime > node.maxMtime) node.maxMtime = c.maxMtime;
      node.recencyWeightedSum += (c.isDir ? c.recencyWeightedSum : c.recencyAvg * c.sloc);

      if (c.isDir) {
        for (const [lid, val] of c.langCounts) {
          node.langCounts.set(lid, (node.langCounts.get(lid) || 0) + val);
        }
      } else {
        node.langCounts.set(c.lang, (node.langCounts.get(c.lang) || 0) + c.sloc);
      }
    }

    node.recencyAvg = node.sloc > 0 ? node.recencyWeightedSum / node.sloc : 0;

    let bestLang = null;
    let bestVal = -1;
    for (const [lid, val] of node.langCounts) {
      if (val > bestVal) {
        bestVal = val;
        bestLang = lid;
      }
    }
    node.dominantLang = bestLang;

    node.children.sort((a, b) => {
      if (b.sloc !== a.sloc) return b.sloc - a.sloc;
      return a.name.localeCompare(b.name);
    });
    delete node.childMap;
  }

  finalize(root);
  return root;
}

function findNodeByPath(root, relPath) {
  if (!root || !relPath) return root;
  const parts = relPath.split("/");
  let cur = root;
  for (const part of parts) {
    if (!cur.children) return null;
    const next = cur.children.find((c) => c.name === part);
    if (!next) return null;
    cur = next;
  }
  return cur;
}

function getFocusNode() {
  if (!state.tree) return null;
  const found = findNodeByPath(state.tree, state.focusPath);
  if (found && found.isDir) return found;
  state.focusPath = "";
  return state.tree;
}

// ---------- Sunburst Layout ----------
function layoutSunburst(focusNode, startAngle = START_ANGLE, endAngle = START_ANGLE + FULL_CIRCLE) {
  const arcs = [];
  if (!focusNode || focusNode.sloc <= 0 || !focusNode.children.length) {
    return arcs;
  }

  function walk(parentNode, depth, pStart, pEnd, moduleIdx) {
    if (depth > MAX_RINGS) return;
    const pSpan = pEnd - pStart;
    if (pSpan < 0.004) return;
    const total = parentNode.sloc;
    if (total <= 0) return;

    const big = [];
    const small = [];
    for (let i = 0; i < parentNode.children.length; i++) {
      const child = parentNode.children[i];
      const span = pSpan * (child.sloc / total);
      if (span >= MIN_ARC_RAD) {
        big.push({ child, span });
      } else {
        small.push(child);
      }
    }

    // Ensure at least the top item renders if parent itself is visible enough
    if (big.length === 0 && small.length > 0 && pSpan >= MIN_ARC_RAD) {
      const top = small.shift();
      big.push({ child: top, span: pSpan * (top.sloc / total) });
    }

    const otherSloc = small.reduce((acc, c) => acc + c.sloc, 0);
    const otherSpan = small.length > 0 ? pSpan * (otherSloc / total) : 0;

    let cursor = pStart;
    for (let i = 0; i < big.length; i++) {
      const { child, span } = big[i];
      const modIdx = depth === 1 ? i : moduleIdx;
      const a0 = cursor;
      const a1 = cursor + span;
      cursor = a1;

      const rgb = getArcColor(child, depth, modIdx, i);
      const arc = {
        id: child.id,
        node: child,
        depth,
        a0,
        a1,
        moduleIdx: modIdx,
        siblingIdx: i,
        rgb,
      };
      arcs.push(arc);

      if (child.isDir && child.children.length > 0) {
        walk(child, depth + 1, a0, a1, modIdx);
      }
    }

    if (small.length > 0 && otherSpan >= 0.002) {
      const a0 = cursor;
      const a1 = pEnd;
      const otherNode = {
        id: `${parentNode.id}::__other__`,
        name: `Other (${small.length})`,
        relPath: parentNode.relPath ? `${parentNode.relPath}/+${small.length} items` : `+${small.length} items`,
        isDir: false,
        isOther: true,
        sloc: otherSloc,
        totalLines: small.reduce((s, c) => s + c.totalLines, 0),
        blankLines: small.reduce((s, c) => s + c.blankLines, 0),
        commentLines: small.reduce((s, c) => s + c.commentLines, 0),
        size: small.reduce((s, c) => s + c.size, 0),
        totalFiles: small.reduce((s, c) => s + c.totalFiles, 0),
        children: small,
        parent: parentNode,
        maxMtime: small.reduce((m, c) => Math.max(m, c.maxMtime || 0), 0),
      };
      arcs.push({
        id: otherNode.id,
        node: otherNode,
        depth,
        a0,
        a1,
        moduleIdx,
        siblingIdx: big.length,
        rgb: getArcColor(otherNode, depth, moduleIdx, big.length),
      });
    }
  }

  walk(focusNode, 1, startAngle, endAngle, 0);
  return arcs;
}

function computeGeometry(w, h) {
  const size = Math.min(w, h);
  const cx = w / 2;
  const cy = h / 2;
  const maxR = Math.max(90, size * 0.465);
  const innerR = Math.max(46, Math.min(82, maxR * 0.27));
  const avail = maxR - innerR;
  // Slight taper outward: [1.15, 1.08, 1.02, 0.96, 0.91, 0.88]
  const weights = [1.16, 1.08, 1.02, 0.96, 0.91, 0.87];
  const weightSum = weights.reduce((a, b) => a + b, 0);
  const ringWidths = weights.map((wt) => (avail * wt) / weightSum);

  // Compute cumulative inner/outer radii per depth (1..MAX_RINGS)
  const radii = [{ r0: 0, r1: innerR }];
  let curR = innerR;
  for (let d = 0; d < MAX_RINGS; d++) {
    const rw = ringWidths[d];
    radii.push({ r0: curR, r1: curR + rw });
    curR += rw;
  }

  return { cx, cy, innerR, maxR, radii };
}

function updateCenterHubSize(innerR) {
  const d = Math.max(82, Math.floor(innerR * 1.84));
  centerHubEl.style.width = `${d}px`;
  centerHubEl.style.height = `${d}px`;
}

// ---------- Animation & Drawing ----------
function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function startZoomAnimation(fromMap, toArcs, direction) {
  state.anim = {
    start: performance.now(),
    duration: ZOOM_MS,
    fromMap,
    toArcs,
    direction, // "in" | "out"
  };

  function tick(now) {
    if (!state.anim) return;
    const raw = (now - state.anim.start) / state.anim.duration;
    const t = Math.min(1, Math.max(0, raw));
    drawScene(easeOutCubic(t));
    if (t < 1) {
      requestAnimationFrame(tick);
    } else {
      state.anim = null;
      drawScene(1);
    }
  }
  requestAnimationFrame(tick);
}

function isDescendantOrSelf(node, maybeAncestor) {
  let cur = node;
  while (cur) {
    if (cur === maybeAncestor) return true;
    cur = cur.parent;
  }
  return false;
}

function drawScene(animProgress = 1) {
  const { stageW, stageH, dpr } = state;
  if (!stageW || !stageH) return;

  const targetW = Math.floor(stageW * dpr);
  const targetH = Math.floor(stageH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, stageW, stageH);

  const geom = computeGeometry(stageW, stageH);
  state.geom = geom;
  updateCenterHubSize(geom.innerR);

  const focusNode = getFocusNode();
  const hasContent = focusNode && focusNode.sloc > 0 && state.arcs.length > 0;
  chartEmptyEl.classList.toggle("hidden", Boolean(hasContent));
  centerHubEl.classList.toggle("hidden", !hasContent);

  if (!hasContent) {
    ctx.restore();
    return;
  }

  const isDark = document.documentElement.dataset.theme === "dark";
  const sepColor = isDark ? "#101217" : "#F6F5F1";
  const activeHover = state.hoveredNode || state.pinnedNode;

  // Build interpolated draw list if animating
  let drawArcs = state.arcs;
  if (state.anim && animProgress < 1) {
    const p = animProgress;
    const { fromMap, toArcs } = state.anim;
    drawArcs = toArcs.map((arc) => {
      const prev = fromMap.get(arc.id);
      if (prev) {
        return {
          ...arc,
          a0: prev.a0 + (arc.a0 - prev.a0) * p,
          a1: prev.a1 + (arc.a1 - prev.a1) * p,
          r0: prev.r0 + (geom.radii[arc.depth].r0 - prev.r0) * p,
          r1: prev.r1 + (geom.radii[arc.depth].r1 - prev.r1) * p,
          alpha: 1,
        };
      }
      // Fade in new deeper or sibling arcs
      const targetR = geom.radii[arc.depth];
      return {
        ...arc,
        r0: targetR.r0,
        r1: targetR.r1,
        alpha: p,
      };
    });
  } else {
    drawArcs = state.arcs.map((arc) => ({
      ...arc,
      r0: geom.radii[arc.depth].r0,
      r1: geom.radii[arc.depth].r1,
      alpha: 1,
    }));
  }

  // Subtle backdrop track rings
  ctx.save();
  ctx.strokeStyle = isDark ? "rgba(255,255,255,0.035)" : "rgba(17,24,39,0.035)";
  ctx.lineWidth = 1;
  for (let d = 1; d <= MAX_RINGS; d++) {
    ctx.beginPath();
    ctx.arc(geom.cx, geom.cy, geom.radii[d].r1, 0, FULL_CIRCLE);
    ctx.stroke();
  }
  ctx.restore();

  // Draw sectors
  for (const arc of drawArcs) {
    const span = arc.a1 - arc.a0;
    if (span <= 0.001) continue;

    let alpha = arc.alpha;
    let isHighlighted = false;
    if (activeHover) {
      if (activeHover === arc.node) {
        isHighlighted = true;
      } else if (isDescendantOrSelf(activeHover, arc.node)) {
        // Ancestor chain stays bright
        alpha *= 0.96;
      } else if (isDescendantOrSelf(arc.node, activeHover)) {
        // Descendants of hovered directory stay bright
        alpha *= 0.98;
      } else {
        alpha *= 0.28;
      }
    }

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(geom.cx, geom.cy, arc.r1, arc.a0, arc.a1);
    ctx.arc(geom.cx, geom.cy, arc.r0, arc.a1, arc.a0, true);
    ctx.closePath();

    ctx.fillStyle = rgbToCss(arc.rgb);
    ctx.fill();

    ctx.strokeStyle = sepColor;
    ctx.lineWidth = isHighlighted ? 2.2 : 1.5;
    ctx.stroke();

    if (isHighlighted) {
      ctx.strokeStyle = isDark ? "rgba(255,255,255,0.85)" : "rgba(17,24,39,0.75)";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Draw crisp tangential labels on wide-enough arcs
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "600 11px 'Avenir Next', 'Segoe UI', -apple-system, sans-serif";

  for (const arc of drawArcs) {
    const span = arc.a1 - arc.a0;
    const midR = (arc.r0 + arc.r1) / 2;
    const thick = arc.r1 - arc.r0;
    const arcLen = span * midR;
    if (arcLen < 42 || thick < 16 || arc.alpha < 0.7) continue;

    let alpha = 1;
    if (activeHover && activeHover !== arc.node && !isDescendantOrSelf(activeHover, arc.node) && !isDescendantOrSelf(arc.node, activeHover)) {
      alpha = 0.28;
    }

    const midA = (arc.a0 + arc.a1) / 2;
    const tx = geom.cx + Math.cos(midA) * midR;
    const ty = geom.cy + Math.sin(midA) * midR;

    // Orient tangentially and flip bottom half so text is always upright
    let rot = midA + Math.PI / 2;
    const norm = ((rot % FULL_CIRCLE) + FULL_CIRCLE) % FULL_CIRCLE;
    if (norm > Math.PI / 2 && norm < (Math.PI * 3) / 2) {
      rot += Math.PI;
    }

    const maxTextW = arcLen - 12;
    let label = arc.node.name;
    if (ctx.measureText(label).width > maxTextW) {
      while (label.length > 2 && ctx.measureText(`${label}…`).width > maxTextW) {
        label = label.slice(0, -1);
      }
      label = label.length > 1 ? `${label}…` : "";
    }
    if (!label) continue;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(tx, ty);
    ctx.rotate(rot);
    ctx.fillStyle = contrastTextColor(arc.rgb);
    ctx.fillText(label, 0, 0);
    ctx.restore();
  }
  ctx.restore();

  // Center disc backdrop
  ctx.save();
  ctx.beginPath();
  ctx.arc(geom.cx, geom.cy, geom.innerR - 2, 0, FULL_CIRCLE);
  ctx.fillStyle = isDark ? "#171A21" : "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = isDark ? "rgba(255,255,255,0.09)" : "rgba(17,24,39,0.08)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

// ---------- Hit Testing ----------
function hitTestCanvas(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  const { cx, cy, innerR, radii } = state.geom;
  const dx = x - cx;
  const dy = y - cy;
  const dist = Math.hypot(dx, dy);

  if (dist <= innerR) {
    return { kind: "center" };
  }

  let angle = Math.atan2(dy, dx);
  if (angle < START_ANGLE) angle += FULL_CIRCLE;

  for (const arc of state.arcs) {
    const r = radii[arc.depth];
    if (!r) continue;
    if (dist >= r.r0 && dist <= r.r1 && angle >= arc.a0 && angle <= arc.a1) {
      return { kind: "arc", arc };
    }
  }
  return null;
}

// ---------- UI Rendering ----------
function renderCenterHub() {
  const focus = getFocusNode();
  const display = state.hoveredNode || state.pinnedNode || focus;
  if (!display) return;

  const canGoUp = Boolean(state.focusPath);
  centerHubEl.classList.toggle("is-clickable", canGoUp);

  const viewTotal = focus ? focus.sloc : 0;
  centerTitleEl.textContent = display.name || "/";
  centerSlocEl.textContent = fmtCompact(display.sloc);
  if (display === focus) {
    const share = state.tree && state.tree.sloc > 0 && display !== state.tree
      ? ` · ${fmtPct(display.sloc, state.tree.sloc)}`
      : "";
    centerSubEl.textContent = `${fmtNum(display.totalFiles)} files${share}`;
  } else {
    centerSubEl.textContent = `${fmtPct(display.sloc, viewTotal)} · ${fmtNum(display.totalFiles)} files`;
  }
}

function renderBreadcrumbs() {
  const rootName = state.scan?.rootName || "root";
  const parts = state.focusPath ? state.focusPath.split("/") : [];

  const nodes = [];
  nodes.push(`<button type="button" class="crumb-btn ${parts.length === 0 ? "is-current" : ""}" data-path="">${escapeHtml(rootName)}</button>`);

  let acc = "";
  for (let i = 0; i < parts.length; i++) {
    acc = acc ? `${acc}/${parts[i]}` : parts[i];
    const isLast = i === parts.length - 1;
    nodes.push(`<span class="crumb-sep">/</span>`);
    nodes.push(`<button type="button" class="crumb-btn ${isLast ? "is-current" : ""}" data-path="${escapeHtml(acc)}">${escapeHtml(parts[i])}</button>`);
  }
  breadcrumbsEl.innerHTML = nodes.join("");
}

function renderLanguageBar() {
  if (!state.scan) return;
  const totalSloc = state.scan.totalSloc || 1;
  const allActive = state.activeLangs.size === 0;

  const chips = [
    `<button type="button" class="lang-chip ${allActive ? "is-active" : ""}" data-lang="__all__">All <span class="lang-pct">${fmtCompact(state.scan.totalSloc)}</span></button>`,
  ];

  for (const lang of state.scan.languages) {
    const isActive = state.activeLangs.has(lang.id);
    const pct = fmtPct(lang.sloc, totalSloc);
    chips.push(
      `<button type="button" class="lang-chip ${isActive ? "is-active" : ""}" data-lang="${escapeHtml(lang.id)}">` +
        `<span class="lang-dot" style="background:${escapeHtml(lang.color)}"></span>` +
        `<span>${escapeHtml(lang.name)}</span>` +
        `<span class="lang-pct">${pct}</span>` +
      `</button>`,
    );
  }

  langChipsEl.innerHTML = chips.join("");
  scanMetaEl.textContent = `${fmtNum(state.scan.totalFiles)} files · ${fmtNum(state.scan.totalSloc)} sloc · ${state.scan.durationMs}ms`;
}

function renderLegend() {
  if (state.colorMode === "module") {
    legendBarEl.innerHTML = `
      <span class="legend-item">Hue = top-level module</span>
      <span class="legend-item">·</span>
      <span class="legend-item">Rings = directory depth (up to ${MAX_RINGS})</span>
      <span class="legend-item">·</span>
      <span class="legend-item">Angle = SLOC share</span>
    `;
    return;
  }

  if (state.colorMode === "language") {
    const langs = (state.scan?.languages || []).slice(0, 7);
    legendBarEl.innerHTML = langs.map((l) => `
      <span class="legend-item">
        <span class="legend-swatch" style="background:${escapeHtml(l.color)}"></span>
        <span>${escapeHtml(l.name)}</span>
      </span>
    `).join("");
    return;
  }

  const srcLabel = state.scan?.timeSource === "git" ? "Git commits + dirty mtime" : "Filesystem mtime";
  legendBarEl.innerHTML = `
    <span class="legend-item">&gt; 1y</span>
    <span class="recency-ramp" aria-hidden="true"></span>
    <span class="legend-item">Today</span>
    <span class="legend-item">·</span>
    <span class="legend-item">${escapeHtml(srcLabel)}</span>
  `;
}

function renderInspectorCard() {
  const focus = getFocusNode();
  const target = state.pinnedNode || focus;
  if (!target) {
    inspectorCardEl.innerHTML = "";
    return;
  }

  const nowSec = state.scan?.scannedAt || Math.floor(Date.now() / 1000);
  const totalLines = target.totalLines || 1;
  const codePct = (target.sloc / totalLines) * 100;
  const commentPct = (target.commentLines / totalLines) * 100;
  const blankPct = (target.blankLines / totalLines) * 100;

  let kindLabel = target.isDir ? "Directory" : "File";
  if (target.isOther) kindLabel = "Collapsed Group";
  else if (!target.isDir && target.lang) {
    kindLabel = state.langMap.get(target.lang)?.name || target.lang;
  }

  const viewTotal = focus?.sloc || 1;
  const thirdLabel = target.isDir || target.isOther ? "Files" : "Updated";
  const thirdVal = target.isDir || target.isOther
    ? fmtNum(target.totalFiles)
    : fmtAge(target.mtime, nowSec);

  const showClear = Boolean(state.pinnedNode);

  inspectorCardEl.innerHTML = `
    <div class="insp-head">
      <div class="insp-title-wrap">
        <div class="insp-kind">${escapeHtml(kindLabel)}</div>
        <div class="insp-name" title="${escapeHtml(target.name)}">${escapeHtml(target.name)}</div>
        <div class="insp-path" title="${escapeHtml(target.relPath || "/")}">${escapeHtml(target.relPath || "/")}</div>
      </div>
      ${showClear ? `<button type="button" id="unpinBtn" class="insp-clear">← Folder</button>` : ""}
    </div>
    <div class="insp-metrics">
      <div class="metric-box">
        <div class="metric-label">Code (SLOC)</div>
        <div class="metric-val">${fmtNum(target.sloc)}</div>
      </div>
      <div class="metric-box">
        <div class="metric-label">${target === focus ? "Repo Share" : "View Share"}</div>
        <div class="metric-val">${fmtPct(target.sloc, target === focus ? (state.tree?.sloc || 1) : viewTotal)}</div>
      </div>
      <div class="metric-box">
        <div class="metric-label">${thirdLabel}</div>
        <div class="metric-val" title="${escapeHtml(fmtDate(target.mtime || target.maxMtime))}">${escapeHtml(thirdVal)}</div>
      </div>
    </div>
    <div class="ratio-bar" title="Code / Comment / Blank lines">
      <div class="ratio-code" style="width:${codePct.toFixed(1)}%"></div>
      <div class="ratio-comment" style="width:${commentPct.toFixed(1)}%"></div>
      <div class="ratio-blank" style="width:${blankPct.toFixed(1)}%"></div>
    </div>
    <div class="ratio-legend">
      <span>Code ${codePct.toFixed(0)}%</span>
      <span>Comment ${commentPct.toFixed(0)}%</span>
      <span>Blank ${blankPct.toFixed(0)}%</span>
    </div>
  `;

  const unpinBtn = document.getElementById("unpinBtn");
  if (unpinBtn) {
    unpinBtn.addEventListener("click", () => {
      state.pinnedNode = null;
      renderAllViews(false);
    });
  }
}

const FOLDER_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" opacity="0.72"><path d="M3 6a2 2 0 0 1 2-2h4.6a2 2 0 0 1 1.4.58l1.4 1.42H19a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6Z"/></svg>`;
const FILE_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><polyline points="14 2 14 8 20 8"/></svg>`;

function renderRankedList() {
  const focus = getFocusNode();
  if (!focus) {
    rankedListEl.innerHTML = "";
    return;
  }

  const showingOther = Boolean(state.pinnedNode?.isOther);
  const items = showingOther ? state.pinnedNode.children : focus.children;
  const denom = showingOther ? (state.pinnedNode.sloc || 1) : (focus.sloc || 1);
  const maxSloc = items.length > 0 ? items[0].sloc || 1 : 1;
  const nowSec = state.scan?.scannedAt || Math.floor(Date.now() / 1000);

  listTitleEl.textContent = showingOther ? "Collapsed items" : "Contents";
  listCountEl.textContent = `${items.length} ${items.length === 1 ? "item" : "items"}`;

  if (items.length === 0) {
    rankedListEl.innerHTML = `<div style="padding:20px 12px;color:var(--text-faint);text-align:center;">No files to display</div>`;
    return;
  }

  const arcById = new Map(state.arcs.map((a) => [a.id, a]));

  rankedListEl.innerHTML = items.map((item, idx) => {
    const arc = arcById.get(item.id);
    const rgb = arc ? arc.rgb : getArcColor(item, 1, idx, idx);
    const barPct = Math.max(2, (item.sloc / maxSloc) * 100);
    const isSel = state.pinnedNode === item;
    const isHov = state.hoveredNode === item;

    let subText;
    if (item.isDir) {
      subText = `${fmtNum(item.totalFiles)} files · ${fmtAge(item.maxMtime, nowSec)}`;
    } else {
      const langName = state.langMap.get(item.lang)?.name || item.lang;
      subText = `${langName} · ${fmtAge(item.mtime, nowSec)} · ${fmtBytes(item.size)}`;
    }

    return `
      <div class="rank-row ${isSel ? "is-selected" : ""} ${isHov ? "is-hovered" : ""}" data-id="${escapeHtml(item.id)}" role="listitem">
        <div class="rank-row-bar" style="width:${barPct.toFixed(1)}%"></div>
        <div class="rank-left">
          <span class="rank-swatch" style="background:${rgbToCss(rgb)}"></span>
          <span class="rank-icon">${item.isDir ? FOLDER_SVG : FILE_SVG}</span>
          <div class="rank-name-wrap">
            <span class="rank-name">${escapeHtml(item.name)}</span>
            <span class="rank-sub">${escapeHtml(subText)}</span>
          </div>
        </div>
        <div class="rank-right">
          <span class="rank-sloc">${fmtNum(item.sloc)}</span>
          <span class="rank-pct">${fmtPct(item.sloc, denom)}</span>
        </div>
      </div>
    `;
  }).join("");
}

function syncListHoverState() {
  const hovId = state.hoveredNode?.id;
  for (const row of rankedListEl.querySelectorAll(".rank-row")) {
    row.classList.toggle("is-hovered", Boolean(hovId && row.dataset.id === hovId));
  }
}

function showTooltip(node, clientX, clientY) {
  if (!node) {
    tooltipEl.classList.add("hidden");
    return;
  }

  const focus = getFocusNode();
  const nowSec = state.scan?.scannedAt || Math.floor(Date.now() / 1000);
  const viewTotal = focus?.sloc || 1;
  const langLabel = node.isDir
    ? `${fmtNum(node.totalFiles)} files`
    : node.isOther
      ? `${fmtNum(node.children.length)} hidden items`
      : `${state.langMap.get(node.lang)?.name || node.lang} · ${fmtBytes(node.size)}`;
  const age = fmtAge(node.isDir || node.isOther ? node.maxMtime : node.mtime, nowSec);

  tooltipEl.innerHTML = `
    <div class="tt-path">${escapeHtml(node.relPath || node.name)}</div>
    <div class="tt-main">
      <span>${escapeHtml(node.name)}</span>
      <span class="tt-sloc">${fmtNum(node.sloc)} sloc (${fmtPct(node.sloc, viewTotal)})</span>
    </div>
    <div class="tt-meta">${escapeHtml(langLabel)} · updated ${escapeHtml(age)}</div>
  `;
  tooltipEl.classList.remove("hidden");

  const pad = 14;
  const rect = tooltipEl.getBoundingClientRect();
  let left = clientX + pad;
  let top = clientY + pad;
  if (left + rect.width > window.innerWidth - 10) {
    left = Math.max(10, clientX - rect.width - pad);
  }
  if (top + rect.height > window.innerHeight - 10) {
    top = Math.max(10, clientY - rect.height - pad);
  }
  tooltipEl.style.left = `${left}px`;
  tooltipEl.style.top = `${top}px`;
}

// ---------- Navigation & Drill-down ----------
function buildArcSnapshotMap(arcs, geom) {
  const map = new Map();
  for (const arc of arcs) {
    const r = geom.radii[arc.depth];
    if (!r) continue;
    map.set(arc.id, { a0: arc.a0, a1: arc.a1, r0: r.r0, r1: r.r1 });
  }
  return map;
}

function navigateTo(nextPath) {
  if (!state.tree || nextPath === state.focusPath) return;
  const fromMap = buildArcSnapshotMap(state.arcs, state.geom);
  const goingDeeper = nextPath.length > state.focusPath.length;

  state.focusPath = nextPath;
  state.pinnedNode = null;
  state.hoveredNode = null;
  tooltipEl.classList.add("hidden");

  const focus = getFocusNode();
  state.arcs = layoutSunburst(focus);

  renderBreadcrumbs();
  renderCenterHub();
  renderInspectorCard();
  renderRankedList();

  startZoomAnimation(fromMap, state.arcs, goingDeeper ? "in" : "out");
}

function zoomUp() {
  if (!state.focusPath) return;
  const idx = state.focusPath.lastIndexOf("/");
  navigateTo(idx === -1 ? "" : state.focusPath.slice(0, idx));
}

function renderAllViews(animate = false) {
  const focus = getFocusNode();
  state.arcs = layoutSunburst(focus);
  renderBreadcrumbs();
  renderLanguageBar();
  renderLegend();
  renderCenterHub();
  renderInspectorCard();
  renderRankedList();
  if (!animate) {
    state.anim = null;
    drawScene(1);
  }
}

// ---------- Data Fetching ----------
async function fetchScan({ ignore = state.useIgnore, refresh = false } = {}) {
  loadingBarEl.classList.remove("hidden");
  rescanBtnEl.classList.add("is-spinning");
  try {
    const url = `/api/scan?ignore=${ignore ? "1" : "0"}${refresh ? "&refresh=1" : ""}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = await res.json();

    state.scan = payload;
    state.useIgnore = payload.useIgnore;
    state.langMap = new Map(payload.languages.map((l) => [l.id, l]));

    // Prune active language filters that no longer exist in scan
    for (const lid of [...state.activeLangs]) {
      if (!state.langMap.has(lid)) state.activeLangs.delete(lid);
    }

    ignoreToggleEl.classList.toggle("is-on", state.useIgnore);
    ignoredBadgeEl.textContent = fmtCompact(payload.ignoredCount || 0);

    state.tree = buildFilteredTree();
    state.pinnedNode = null;
    state.hoveredNode = null;
    renderAllViews(false);
  } finally {
    loadingBarEl.classList.add("hidden");
    rescanBtnEl.classList.remove("is-spinning");
  }
}

// ---------- Event Wiring ----------
function wireEvents() {
  // ResizeObserver for crisp HiDPI canvas
  const ro = new ResizeObserver((entries) => {
    for (const entry of entries) {
      state.stageW = Math.floor(entry.contentRect.width);
      state.stageH = Math.floor(entry.contentRect.height);
      state.dpr = window.devicePixelRatio || 1;
      drawScene(1);
    }
  });
  ro.observe(canvasStage);

  // Canvas mouse interactions
  canvas.addEventListener("mousemove", (e) => {
    const hit = hitTestCanvas(e.clientX, e.clientY);
    const nextHover = hit?.kind === "arc" ? hit.arc.node : null;
    canvas.style.cursor = hit ? "pointer" : "default";

    if (nextHover !== state.hoveredNode) {
      state.hoveredNode = nextHover;
      renderCenterHub();
      syncListHoverState();
      drawScene(1);
    }
    showTooltip(nextHover, e.clientX, e.clientY);
  });

  canvas.addEventListener("mouseleave", () => {
    if (state.hoveredNode) {
      state.hoveredNode = null;
      renderCenterHub();
      syncListHoverState();
      drawScene(1);
    }
    tooltipEl.classList.add("hidden");
  });

  canvas.addEventListener("click", (e) => {
    const hit = hitTestCanvas(e.clientX, e.clientY);
    if (!hit) return;
    if (hit.kind === "center") {
      zoomUp();
      return;
    }
    const node = hit.arc.node;
    if (node.isDir) {
      navigateTo(node.relPath);
    } else {
      state.pinnedNode = state.pinnedNode === node ? null : node;
      renderCenterHub();
      renderInspectorCard();
      renderRankedList();
      drawScene(1);
    }
  });

  centerHubEl.addEventListener("click", () => zoomUp());

  // Breadcrumb navigation
  breadcrumbsEl.addEventListener("click", (e) => {
    const btn = e.target.closest(".crumb-btn");
    if (!btn) return;
    navigateTo(btn.dataset.path || "");
  });

  // Color mode segmented buttons
  for (const btn of document.querySelectorAll(".seg-btn")) {
    btn.addEventListener("click", () => setColorMode(btn.dataset.mode));
  }

  // .gitignore toggle
  ignoreToggleEl.addEventListener("click", () => {
    fetchScan({ ignore: !state.useIgnore });
  });

  // Rescan
  rescanBtnEl.addEventListener("click", () => {
    fetchScan({ ignore: state.useIgnore, refresh: true });
  });

  // Theme toggle
  themeBtnEl.addEventListener("click", toggleTheme);

  // Language filter chips
  langChipsEl.addEventListener("click", (e) => {
    const chip = e.target.closest(".lang-chip");
    if (!chip) return;
    const langId = chip.dataset.lang;
    if (langId === "__all__") {
      state.activeLangs.clear();
    } else if (state.activeLangs.size === 0) {
      state.activeLangs.add(langId);
    } else if (state.activeLangs.has(langId)) {
      state.activeLangs.delete(langId);
    } else {
      state.activeLangs.add(langId);
    }
    state.tree = buildFilteredTree();
    state.pinnedNode = null;
    state.hoveredNode = null;
    renderAllViews(false);
  });

  // Right-hand ranked list hover & click sync
  rankedListEl.addEventListener("mousemove", (e) => {
    const row = e.target.closest(".rank-row");
    const id = row?.dataset.id;
    const focus = getFocusNode();
    const list = state.pinnedNode?.isOther ? state.pinnedNode.children : focus?.children || [];
    const target = id ? list.find((c) => c.id === id) || null : null;
    if (target !== state.hoveredNode) {
      state.hoveredNode = target;
      renderCenterHub();
      syncListHoverState();
      drawScene(1);
    }
  });

  rankedListEl.addEventListener("mouseleave", () => {
    if (state.hoveredNode) {
      state.hoveredNode = null;
      renderCenterHub();
      syncListHoverState();
      drawScene(1);
    }
  });

  rankedListEl.addEventListener("click", (e) => {
    const row = e.target.closest(".rank-row");
    if (!row) return;
    const id = row.dataset.id;
    const focus = getFocusNode();
    const list = state.pinnedNode?.isOther ? state.pinnedNode.children : focus?.children || [];
    const target = list.find((c) => c.id === id);
    if (!target) return;

    if (target.isDir) {
      navigateTo(target.relPath);
    } else {
      state.pinnedNode = state.pinnedNode === target ? null : target;
      renderCenterHub();
      renderInspectorCard();
      renderRankedList();
      drawScene(1);
    }
  });

  // Keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "1") setColorMode("module");
    else if (e.key === "2") setColorMode("language");
    else if (e.key === "3") setColorMode("recency");
    else if (e.key === "Escape" || e.key === "Backspace") {
      if (state.pinnedNode) {
        state.pinnedNode = null;
        renderAllViews(false);
      } else {
        zoomUp();
      }
    } else if (e.key.toLowerCase() === "g") {
      fetchScan({ ignore: !state.useIgnore });
    } else if (e.key.toLowerCase() === "r") {
      fetchScan({ ignore: state.useIgnore, refresh: true });
    } else if (e.key.toLowerCase() === "t") {
      toggleTheme();
    }
  });
}

function setColorMode(mode) {
  if (!["module", "language", "recency"].includes(mode)) return;
  state.colorMode = mode;
  for (const btn of document.querySelectorAll(".seg-btn")) {
    btn.classList.toggle("is-active", btn.dataset.mode === mode);
  }
  state.arcs = layoutSunburst(getFocusNode());
  renderLegend();
  renderRankedList();
  drawScene(1);
}

// ---------- Boot ----------
initTheme();
wireEvents();
fetchScan({ ignore: true });
