// ============================================================================
// Elderwild Collapsible Square Radar Compass (Overworld) — Live View
// ============================================================================
import { store, getTrackedLead, setCompassTarget } from "./state.js";
import { viewState, axialDist, wrapQ, shortestDeltaQ, compassBearing, fmtMiles } from "./world.js";
import { classifyLandmarkCategory } from "./render-icons.js";

const RADAR_STORAGE_KEY = "elderwild_radar_ui_v1";
export const RADAR_RANGES = [12, 24, 48];
export const RADAR_FILTER_KEYS = ["quest", "home", "town", "landmark", "actor", "enemy", "mount"];

const RADAR_FILTER_META = [
  { key: "quest", label: "Quest", color: "#facc15" },
  { key: "home", label: "Home", color: "#34d399" },
  { key: "town", label: "Towns", color: "#fbbf24" },
  { key: "landmark", label: "Sites", color: "#c084fc" },
  { key: "actor", label: "NPCs", color: "#38bdf8" },
  { key: "enemy", label: "Foes", color: "#ef4444" },
  { key: "mount", label: "Mounts", color: "#fde68a" },
];

const DEFAULT_FILTERS = {
  quest: true,
  home: true,
  town: true,
  landmark: true,
  actor: true,
  enemy: true,
  mount: true,
};

const DEFAULT_RADAR_STATE = {
  collapsed: false,
  rangeHexes: 24,
  filters: { ...DEFAULT_FILTERS },
};

const RADAR_CANVAS_SIZE = 248;

let _radarState = null;
let _dom = null;
let _lastBlips = [];
let _hoveredKey = null;
let _memo = {
  visible: null,
  collapsed: null,
  rangeText: "",
  miniText: "",
  readoutText: "",
  readoutColor: "",
  clearVisible: null,
  toggleText: "",
  filtersKey: "",
};

function normalizeFilters(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const out = {};
  for (const k of RADAR_FILTER_KEYS) {
    out[k] = src[k] === undefined ? true : Boolean(src[k]);
  }
  return out;
}

function normalizeRadarState(raw) {
  const obj = raw && typeof raw === "object" ? raw : {};
  const collapsed = Boolean(obj.collapsed);
  const r = Number(obj.rangeHexes);
  const rangeHexes = RADAR_RANGES.includes(r) ? r : DEFAULT_RADAR_STATE.rangeHexes;
  const filters = normalizeFilters(obj.filters);
  return { collapsed, rangeHexes, filters };
}

function cloneState(st) {
  return {
    collapsed: st.collapsed,
    rangeHexes: st.rangeHexes,
    filters: { ...st.filters },
  };
}

function saveRadarState(next) {
  _radarState = normalizeRadarState(next);
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(RADAR_STORAGE_KEY, JSON.stringify(_radarState));
    }
  } catch (_) {}
  return cloneState(_radarState);
}

export function getRadarState() {
  if (_radarState) return cloneState(_radarState);
  let parsed = null;
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(RADAR_STORAGE_KEY);
      if (raw) parsed = JSON.parse(raw);
    }
  } catch (_) {}
  _radarState = normalizeRadarState(parsed);
  return cloneState(_radarState);
}

export function setRadarCollapsed(collapsed) {
  const cur = getRadarState();
  return saveRadarState({ ...cur, collapsed: Boolean(collapsed) });
}

export function cycleRadarRange() {
  const cur = getRadarState();
  const idx = RADAR_RANGES.indexOf(cur.rangeHexes);
  const nextRange = RADAR_RANGES[(idx + 1) % RADAR_RANGES.length];
  return saveRadarState({ ...cur, rangeHexes: nextRange });
}

export function setRadarFilter(key, enabled) {
  if (!RADAR_FILTER_KEYS.includes(key)) return getRadarState();
  const cur = getRadarState();
  return saveRadarState({
    ...cur,
    filters: { ...cur.filters, [key]: Boolean(enabled) },
  });
}

export function toggleRadarFilter(key) {
  if (!RADAR_FILTER_KEYS.includes(key)) return getRadarState();
  const cur = getRadarState();
  return setRadarFilter(key, !cur.filters[key]);
}

export function resetRadarStateForTests() {
  _radarState = null;
  _hoveredKey = null;
  _lastBlips = [];
  _memo.filtersKey = "";
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(RADAR_STORAGE_KEY);
    }
  } catch (_) {}
}

function _asSet(val) {
  if (val instanceof Set) return val;
  if (Array.isArray(val)) return new Set(val);
  return new Set();
}

function _projectHexRelative(pos, tq, tr, rangeHexes) {
  const wq = wrapQ(tq);
  const dq = shortestDeltaQ(pos.q, wq);
  const dr = tr - pos.r;
  const hx = dq + dr * 0.5;
  const hy = dr * (Math.sqrt(3) / 2);
  const nx = hx / rangeHexes;
  const ny = hy / rangeHexes;
  const normDist = Math.hypot(nx, ny);
  const angle = Math.atan2(ny, nx);
  const clamped = normDist > 1;
  const plotX = clamped ? (nx / normDist) : nx;
  const plotY = clamped ? (ny / normDist) : ny;
  const distHexes = axialDist(pos, { q: wq, r: tr });
  const bearing = compassBearing(pos, { q: wq, r: tr });
  return { wq, r: tr, nx, ny, normDist, angle, clamped, plotX, plotY, distHexes, bearing };
}

export function computeRadarBlips(opts = {}) {
  const pos = opts.playerPos || store.atlasState?.playerPos || { q: 0, r: 0 };
  const st = getRadarState();
  const rangeHexes = Number(opts.rangeHexes) > 0 ? Number(opts.rangeHexes) : st.rangeHexes;
  const filters = normalizeFilters(opts.filters ? { ...DEFAULT_FILTERS, ...opts.filters } : st.filters);
  const tracked = opts.tracked !== undefined ? opts.tracked : getTrackedLead();
  const homeBase = opts.homeBase !== undefined ? opts.homeBase : store.homeBase;
  const nodesObj = opts.nodes !== undefined ? opts.nodes : (store.atlasState?.nodes || {});
  const livingActors = opts.livingActors !== undefined ? opts.livingActors : (store.atlasState?.livingActors || []);
  const roamingEnemies = opts.roamingEnemies !== undefined ? opts.roamingEnemies : (store.atlasState?.roamingEnemies || []);
  const revSet = _asSet(opts.revealed !== undefined ? opts.revealed : store.atlasState?.revealed);
  const visSet = _asSet(opts.visible !== undefined ? opts.visible : viewState.owVisible);
  const parkedHorse = opts.parkedHorse !== undefined
    ? opts.parkedHorse
    : (store.character?.transport?.mode !== "horse" ? store.character?.transport?.parkedHorse : null);
  const parkedBoat = opts.parkedBoat !== undefined
    ? opts.parkedBoat
    : (store.character?.transport?.mode !== "boat" ? store.character?.transport?.parkedBoat : null);

  const isRevealed = (wq, r, distHexes) => {
    const k = `${wq},${r}`;
    return revSet.has(k) || visSet.has(k) || distHexes <= 2;
  };

  const hasHome = Boolean(homeBase && !homeBase.packed && typeof homeBase.q === "number" && typeof homeBase.r === "number");
  const homeWq = hasHome ? wrapQ(homeBase.q) : null;
  const homeR = hasHome ? homeBase.r : null;

  const isTurnIn = Boolean(tracked && tracked.kind === "contract" && tracked.status === "ready");
  const trackedQ = tracked ? (isTurnIn ? tracked.turnInQ : tracked.targetQ) : null;
  const trackedR = tracked ? (isTurnIn ? tracked.turnInR : tracked.targetR) : null;
  const hasTracked = Boolean(tracked && typeof trackedQ === "number" && typeof trackedR === "number");
  const trackedWq = hasTracked ? wrapQ(trackedQ) : null;

  const blips = [];

  // 1. Revealed Landmarks & Settlements (clamped to circle edge when outside range)
  if (filters.town || filters.landmark) {
    const nodeList = Array.isArray(nodesObj) ? nodesObj : Object.values(nodesObj || {});
    for (const n of nodeList) {
      if (!n || typeof n.q !== "number" || typeof n.r !== "number") continue;
      const p = _projectHexRelative(pos, n.q, n.r, rangeHexes);
      if (p.distHexes <= 0) continue;
      if (hasHome && p.wq === homeWq && p.r === homeR) continue;
      if (!isRevealed(p.wq, p.r, p.distHexes)) continue;
      const cat = classifyLandmarkCategory(n);
      const isSettlement = cat === "town" || cat === "castle";
      if (isSettlement && !filters.town) continue;
      if (!isSettlement && !filters.landmark) continue;
      const color = isSettlement ? "#fbbf24" : ((cat === "camp" || cat === "tower") ? "#94a3b8" : "#c084fc");
      blips.push({
        key: `lm:${p.wq},${p.r}`,
        id: n.id || `town_${p.wq}_${p.r}`,
        kind: isSettlement ? "settlement" : "landmark",
        name: n.name || (isSettlement ? "Settlement" : "Landmark"),
        q: p.wq,
        r: p.r,
        color,
        shape: isSettlement ? "square" : "dot",
        trackable: true,
        clamped: p.clamped,
        plotX: p.plotX,
        plotY: p.plotY,
        normDist: p.normDist,
        angle: p.angle,
        distHexes: p.distHexes,
        bearing: p.bearing,
      });
    }
  }

  // 2. Parked Mount / Moored Boat (clamped to circle edge when outside range)
  if (filters.mount) {
    if (parkedHorse && typeof parkedHorse.q === "number" && typeof parkedHorse.r === "number") {
      const p = _projectHexRelative(pos, parkedHorse.q, parkedHorse.r, rangeHexes);
      if (p.distHexes > 0) {
        blips.push({
          key: `mount:horse:${p.wq},${p.r}`,
          kind: "mount",
          name: "Tethered Horse",
          icon: "🐎",
          q: p.wq,
          r: p.r,
          color: "#fde68a",
          shape: "dot",
          trackable: false,
          clamped: p.clamped,
          plotX: p.plotX,
          plotY: p.plotY,
          normDist: p.normDist,
          angle: p.angle,
          distHexes: p.distHexes,
          bearing: p.bearing,
        });
      }
    }
    if (parkedBoat && typeof parkedBoat.q === "number" && typeof parkedBoat.r === "number") {
      const p = _projectHexRelative(pos, parkedBoat.q, parkedBoat.r, rangeHexes);
      if (p.distHexes > 0) {
        blips.push({
          key: `mount:boat:${p.wq},${p.r}`,
          kind: "mount",
          name: "Moored Boat",
          icon: "⛵",
          q: p.wq,
          r: p.r,
          color: "#7dd3fc",
          shape: "dot",
          trackable: false,
          clamped: p.clamped,
          plotX: p.plotX,
          plotY: p.plotY,
          normDist: p.normDist,
          angle: p.angle,
          distHexes: p.distHexes,
          bearing: p.bearing,
        });
      }
    }
  }

  // 3. Revealed Living Actors (clamped to circle edge when outside range)
  if (filters.actor) {
    for (const act of (livingActors || [])) {
      if (!act || typeof act.q !== "number" || typeof act.r !== "number") continue;
      const p = _projectHexRelative(pos, act.q, act.r, rangeHexes);
      if (p.distHexes <= 0) continue;
      if (!isRevealed(p.wq, p.r, p.distHexes)) continue;
      const isCaravan = act.type === "caravan";
      const isPatrol = act.type === "patrol";
      blips.push({
        key: `act:${act.id || `${p.wq},${p.r}`}`,
        kind: "actor",
        name: act.name || (isCaravan ? "Caravan" : (isPatrol ? "Warden Patrol" : "Traveler")),
        icon: isCaravan ? "🚐" : (isPatrol ? "🛡️" : (act.icon || "🧑")),
        q: p.wq,
        r: p.r,
        color: isCaravan ? "#f59e0b" : (isPatrol ? "#38bdf8" : "#a7f3d0"),
        shape: isCaravan ? "diamond" : "dot",
        trackable: false,
        clamped: p.clamped,
        plotX: p.plotX,
        plotY: p.plotY,
        normDist: p.normDist,
        angle: p.angle,
        distHexes: p.distHexes,
        bearing: p.bearing,
      });
    }
  }

  // 4. Revealed Roaming Enemies (clamped to circle edge when outside range)
  if (filters.enemy) {
    for (const re of (roamingEnemies || [])) {
      if (!re || typeof re.q !== "number" || typeof re.r !== "number") continue;
      const p = _projectHexRelative(pos, re.q, re.r, rangeHexes);
      if (p.distHexes <= 0) continue;
      if (!isRevealed(p.wq, p.r, p.distHexes)) continue;
      blips.push({
        key: `enemy:${re.id || `${p.wq},${p.r}`}`,
        kind: "enemy",
        name: re.name || "Hostile",
        icon: re.aquatic ? "🌊" : "⚔️",
        q: p.wq,
        r: p.r,
        color: re.aggro ? "#fb7185" : "#ef4444",
        shape: "dot",
        aggro: Boolean(re.aggro),
        trackable: false,
        clamped: p.clamped,
        plotX: p.plotX,
        plotY: p.plotY,
        normDist: p.normDist,
        angle: p.angle,
        distHexes: p.distHexes,
        bearing: p.bearing,
      });
    }
  }

  // 5. Home Settlement (always pinned on circle edge when out of range)
  let homeBlip = null;
  if (filters.home && hasHome) {
    const sameAsTracked = filters.quest && hasTracked && trackedWq === homeWq && trackedR === homeR;
    const p = _projectHexRelative(pos, homeBase.q, homeBase.r, rangeHexes);
    if (!sameAsTracked && p.distHexes > 0) {
      homeBlip = {
        key: "home_base",
        id: "home_base",
        kind: "home",
        name: homeBase.name || "Home Settlement",
        icon: "🏠",
        q: p.wq,
        r: p.r,
        color: "#34d399",
        shape: "home",
        trackable: true,
        clamped: p.clamped,
        plotX: p.plotX,
        plotY: p.plotY,
        normDist: p.normDist,
        angle: p.angle,
        distHexes: p.distHexes,
        bearing: p.bearing,
      };
      blips.push(homeBlip);
    }
  }

  // 6. Tracked Quest / Compass Destination (ALWAYS last / topmost)
  let trackedBlip = null;
  if (filters.quest && hasTracked) {
    const p = _projectHexRelative(pos, trackedQ, trackedR, rangeHexes);
    if (p.distHexes > 0) {
      const labelBase = isTurnIn
        ? `Turn In: ${tracked.turnInName || "Quest"}`
        : (tracked.targetName || tracked.text || "Tracked Target");
      trackedBlip = {
        key: `tracked:${p.wq},${p.r}`,
        id: tracked.id || `tracked_${p.wq}_${p.r}`,
        kind: "tracked",
        name: String(labelBase),
        icon: isTurnIn ? "✅" : "★",
        q: p.wq,
        r: p.r,
        color: isTurnIn ? "#4ade80" : "#facc15",
        shape: "star",
        trackable: false,
        clamped: p.clamped,
        plotX: p.plotX,
        plotY: p.plotY,
        normDist: p.normDist,
        angle: p.angle,
        distHexes: p.distHexes,
        bearing: p.bearing,
      };
      blips.push(trackedBlip);
    }
  }

  const primaryReadout = trackedBlip || homeBlip || null;
  return { blips, primaryReadout };
}

function _drawStar(ctx, x, y, outerR, innerR) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = -Math.PI / 2 + i * (Math.PI / 4);
    const r = (i % 2 === 0) ? outerR : innerR;
    const px = x + Math.cos(ang) * r;
    const py = y + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function drawRadarCanvas(ctx, size, blips = [], opts = {}) {
  if (!ctx || !(size > 0)) return;
  const hoveredKey = opts.hoveredKey || null;
  const cx = size / 2;
  const cy = size / 2;
  const R = size * 0.42;

  ctx.save();
  ctx.clearRect(0, 0, size, size);

  // Dark obsidian-emerald live scope background (no sweep animation)
  const bg = ctx.createRadialGradient(cx, cy, size * 0.04, cx, cy, size * 0.72);
  bg.addColorStop(0, "#0e221b");
  bg.addColorStop(1, "#07110e");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle tactical grid inside the square
  ctx.strokeStyle = "rgba(74, 222, 128, 0.08)";
  ctx.lineWidth = 1;
  const step = size / 6;
  ctx.beginPath();
  for (let i = 1; i < 6; i++) {
    const pos = Math.round(i * step) + 0.5;
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, size);
    ctx.moveTo(0, pos);
    ctx.lineTo(size, pos);
  }
  ctx.stroke();

  // Concentric range circles
  ctx.strokeStyle = "rgba(74, 222, 128, 0.22)";
  ctx.lineWidth = 1;
  for (const frac of [1 / 3, 2 / 3]) {
    ctx.beginPath();
    ctx.arc(cx, cy, R * frac, 0, Math.PI * 2);
    ctx.stroke();
  }

  // N-S / E-W crosshairs
  ctx.strokeStyle = "rgba(74, 222, 128, 0.18)";
  ctx.beginPath();
  ctx.moveTo(cx, cy - R);
  ctx.lineTo(cx, cy + R);
  ctx.moveTo(cx - R, cy);
  ctx.lineTo(cx + R, cy);
  ctx.stroke();

  // Outer brass-tinted scope ring (also acts as the rim for out-of-range blips)
  ctx.strokeStyle = "rgba(217, 179, 108, 0.52)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.stroke();

  // Cardinal labels
  ctx.font = "700 10.5px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fde047";
  ctx.fillText("N", cx, Math.max(8, cy - R - 10));
  ctx.fillStyle = "rgba(167, 243, 208, 0.72)";
  ctx.fillText("S", cx, Math.min(size - 8, cy + R + 10));
  ctx.fillText("W", Math.max(8, cx - R - 11), cy);
  ctx.fillText("E", Math.min(size - 8, cx + R + 11), cy);

  // Prominent dashed bearing line to tracked quest destination
  const trackedBlip = blips.find((b) => b && b.kind === "tracked");
  if (trackedBlip) {
    const tx = cx + trackedBlip.plotX * R;
    const ty = cy + trackedBlip.plotY * R;
    ctx.save();
    ctx.strokeStyle = trackedBlip.color || "#facc15";
    ctx.globalAlpha = 0.58;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Plot all blips back-to-front and cache canvas coords for hit-testing
  for (const b of blips) {
    if (!b) continue;
    const bx = cx + b.plotX * R;
    const by = cy + b.plotY * R;
    b._sx = bx;
    b._sy = by;

    const isHov = hoveredKey && b.key === hoveredKey;
    ctx.save();
    ctx.fillStyle = b.color || "#f8fafc";
    ctx.strokeStyle = "#06100d";

    if (b.kind === "tracked") {
      // Prominent quest destination marker (in-range star or circle-edge arrow)
      if (b.clamped) {
        ctx.save();
        ctx.globalAlpha = 0.24;
        ctx.beginPath();
        ctx.arc(bx, by, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.translate(bx, by);
        ctx.rotate(b.angle || 0);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(11.5, 0);
        ctx.lineTo(-7, -7.5);
        ctx.lineTo(-3.5, 0);
        ctx.lineTo(-7, 7.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.save();
        ctx.globalAlpha = 0.22;
        ctx.beginPath();
        ctx.arc(bx, by, 12.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.strokeStyle = b.color || "#facc15";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(bx, by, 12.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        ctx.lineWidth = 1.8;
        _drawStar(ctx, bx, by, 9.5, 4.4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(bx, by, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (b.clamped) {
      if (b.kind === "home") {
        // Medium outward emerald chevron for Home Settlement
        ctx.translate(bx, by);
        ctx.rotate(b.angle || 0);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(7.5, 0);
        ctx.lineTo(-4.8, -5);
        ctx.lineTo(-2.4, 0);
        ctx.lineTo(-4.8, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        // Compact rim indicator for out-of-range towns, landmarks, NPCs, foes, mounts
        ctx.globalAlpha = 0.88;
        ctx.lineWidth = 1.15;
        if (b.shape === "square") {
          ctx.beginPath();
          ctx.rect(bx - 2.75, by - 2.75, 5.5, 5.5);
          ctx.fill();
          ctx.stroke();
        } else if (b.shape === "diamond") {
          ctx.beginPath();
          ctx.moveTo(bx, by - 3.6);
          ctx.lineTo(bx + 3.6, by);
          ctx.lineTo(bx, by + 3.6);
          ctx.lineTo(bx - 3.6, by);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    } else if (b.shape === "home") {
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(bx, by - 5.8);
      ctx.lineTo(bx + 5.4, by - 1);
      ctx.lineTo(bx + 4.2, by + 4.8);
      ctx.lineTo(bx - 4.2, by + 4.8);
      ctx.lineTo(bx - 5.4, by - 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (b.shape === "square") {
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.rect(bx - 3.6, by - 3.6, 7.2, 7.2);
      ctx.fill();
      ctx.stroke();
    } else if (b.shape === "diamond") {
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(bx, by - 4.6);
      ctx.lineTo(bx + 4.6, by);
      ctx.lineTo(bx, by + 4.6);
      ctx.lineTo(bx - 4.6, by);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.lineWidth = 1.25;
      const dr = b.kind === "enemy" ? (b.aggro ? 4 : 3.3) : (b.kind === "landmark" ? 3.2 : 3);
      ctx.beginPath();
      ctx.arc(bx, by, dr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    if (isHov) {
      ctx.save();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(bx, by, b.kind === "tracked" ? 15 : 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Crisp center player diamond
  ctx.save();
  ctx.fillStyle = "#fefce8";
  ctx.strokeStyle = "#06100d";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 5.4);
  ctx.lineTo(cx + 4.8, cy);
  ctx.lineTo(cx, cy + 5.4);
  ctx.lineTo(cx - 4.8, cy);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

function _findNearestBlip(ev) {
  if (!_dom?.canvas || !_lastBlips.length) return null;
  const rect = _dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const mx = ((ev.clientX - rect.left) / rect.width) * RADAR_CANVAS_SIZE;
  const my = ((ev.clientY - rect.top) / rect.height) * RADAR_CANVAS_SIZE;
  let best = null;
  let bestDist = 13;
  for (let i = _lastBlips.length - 1; i >= 0; i--) {
    const b = _lastBlips[i];
    if (!b || typeof b._sx !== "number" || typeof b._sy !== "number") continue;
    const d = Math.hypot(mx - b._sx, my - b._sy);
    if (d <= bestDist) {
      bestDist = d;
      best = b;
    }
  }
  return best;
}

function _ensureRadarDOM() {
  if (typeof document === "undefined") return null;
  if (_dom && document.body.contains(_dom.root)) return _dom;

  const existing = document.getElementById("ew-radar-compass");
  if (existing) existing.remove();

  const filterChipsHTML = RADAR_FILTER_META.map(
    (f) => `<button type="button" class="ew-radar-filter-btn" data-radar-filter="${f.key}" aria-pressed="true" title="Toggle ${f.label} on radar"><i style="background:${f.color}"></i><span>${f.label}</span></button>`
  ).join("");

  const root = document.createElement("aside");
  root.id = "ew-radar-compass";
  root.className = "ew-radar-compass hidden";
  root.setAttribute("aria-label", "Overworld Radar Compass");
  root.innerHTML = `
    <div class="ew-radar-head">
      <span class="ew-radar-title">🧭 Radar<span id="ew-radar-mini-summary" class="ew-radar-mini"></span></span>
      <div class="ew-radar-head-btns">
        <button id="ew-radar-range" type="button" class="ew-radar-btn" title="Cycle radar range (12h / 24h / 48h)">24h</button>
        <button id="ew-radar-toggle" type="button" class="ew-radar-btn" title="Collapse / expand radar">−</button>
      </div>
    </div>
    <div class="ew-radar-body">
      <canvas id="ew-radar-canvas" class="ew-radar-canvas" width="${RADAR_CANVAS_SIZE}" height="${RADAR_CANVAS_SIZE}"></canvas>
      <div class="ew-radar-readout">
        <span id="ew-radar-readout-text" class="ew-radar-readout-text">All quiet nearby</span>
        <button id="ew-radar-clear" type="button" class="ew-radar-clear" title="Clear tracked target" style="display:none">×</button>
      </div>
      <div class="ew-radar-filters" role="group" aria-label="Radar categories">${filterChipsHTML}</div>
    </div>
  `;

  document.body.appendChild(root);

  const canvas = root.querySelector("#ew-radar-canvas");
  const head = root.querySelector(".ew-radar-head");
  const toggleBtn = root.querySelector("#ew-radar-toggle");
  const rangeBtn = root.querySelector("#ew-radar-range");
  const clearBtn = root.querySelector("#ew-radar-clear");
  const miniEl = root.querySelector("#ew-radar-mini-summary");
  const readoutEl = root.querySelector("#ew-radar-readout-text");
  const filterBtns = Array.from(root.querySelectorAll("[data-radar-filter]"));

  const dpr = Math.min(typeof window !== "undefined" ? (window.devicePixelRatio || 1) : 1, 2);
  canvas.width = Math.round(RADAR_CANVAS_SIZE * dpr);
  canvas.height = Math.round(RADAR_CANVAS_SIZE * dpr);
  const ctx = canvas.getContext("2d");

  toggleBtn.addEventListener("click", (ev) => {
    ev.stopPropagation();
    setRadarCollapsed(!getRadarState().collapsed);
  });

  head.addEventListener("click", (ev) => {
    if (ev.target.closest("button")) return;
    if (getRadarState().collapsed) setRadarCollapsed(false);
  });

  rangeBtn.addEventListener("click", (ev) => {
    ev.stopPropagation();
    cycleRadarRange();
  });

  clearBtn.addEventListener("click", (ev) => {
    ev.stopPropagation();
    setCompassTarget(null);
    if (Array.isArray(store.leads)) {
      store.leads.forEach((l) => { if (l && typeof l === "object") l.tracked = false; });
    }
    _hoveredKey = null;
  });

  for (const fb of filterBtns) {
    fb.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const key = fb.dataset.radarFilter;
      toggleRadarFilter(key);
    });
  }

  canvas.addEventListener("mousemove", (ev) => {
    const hit = _findNearestBlip(ev);
    _hoveredKey = hit ? hit.key : null;
    canvas.style.cursor = hit && hit.trackable ? "pointer" : "default";
  });

  canvas.addEventListener("mouseleave", () => {
    _hoveredKey = null;
    canvas.style.cursor = "default";
  });

  canvas.addEventListener("click", (ev) => {
    const hit = _findNearestBlip(ev);
    if (!hit || !hit.trackable) return;
    const cur = store.compassTarget;
    if (cur && wrapQ(cur.targetQ) === hit.q && cur.targetR === hit.r) {
      setCompassTarget(null);
    } else {
      setCompassTarget({
        id: hit.id || (hit.kind === "home" ? "home_base" : `town_${hit.q}_${hit.r}`),
        kind: hit.kind === "home" ? "home_base" : "town",
        text: hit.kind === "home" ? `🏠 ${hit.name}` : `🧭 ${hit.name}`,
        targetQ: hit.q,
        targetR: hit.r,
        tracked: true,
      });
    }
  });

  _dom = { root, canvas, ctx, dpr, toggleBtn, rangeBtn, clearBtn, miniEl, readoutEl, filterBtns };
  _memo = {
    visible: null,
    collapsed: null,
    rangeText: "",
    miniText: "",
    readoutText: "",
    readoutColor: "",
    clearVisible: null,
    toggleText: "",
    filtersKey: "",
  };
  return _dom;
}

export function hideRadarCompass() {
  if (!_dom) {
    if (typeof document === "undefined") return;
    const el = document.getElementById("ew-radar-compass");
    if (el) el.classList.add("hidden");
    return;
  }
  if (_memo.visible !== false) {
    _dom.root.classList.add("hidden");
    _memo.visible = false;
  }
}

export function syncRadarCompass(_now = performance.now()) {
  if (typeof document === "undefined") return;
  const stage = document.getElementById("game-stage");
  const shouldShow = Boolean(store.character && viewState.mode === "overworld" && stage && !stage.classList.contains("hidden"));
  if (!shouldShow) {
    hideRadarCompass();
    return;
  }

  const dom = _ensureRadarDOM();
  if (!dom) return;

  if (_memo.visible !== true) {
    dom.root.classList.remove("hidden");
    _memo.visible = true;
  }

  const st = getRadarState();
  if (_memo.collapsed !== st.collapsed) {
    dom.root.classList.toggle("collapsed", st.collapsed);
    dom.rangeBtn.style.display = st.collapsed ? "none" : "inline-flex";
    dom.miniEl.style.display = st.collapsed ? "inline" : "none";
    _memo.collapsed = st.collapsed;
  }

  const toggleText = st.collapsed ? "+" : "−";
  if (_memo.toggleText !== toggleText) {
    dom.toggleBtn.textContent = toggleText;
    dom.toggleBtn.title = st.collapsed ? "Expand radar compass" : "Collapse radar compass";
    _memo.toggleText = toggleText;
  }

  const rangeText = `${st.rangeHexes}h`;
  if (_memo.rangeText !== rangeText) {
    dom.rangeBtn.textContent = rangeText;
    _memo.rangeText = rangeText;
  }

  const filtersKey = RADAR_FILTER_KEYS.map((k) => (st.filters[k] ? "1" : "0")).join("");
  if (_memo.filtersKey !== filtersKey) {
    for (const fb of dom.filterBtns) {
      const key = fb.dataset.radarFilter;
      const on = Boolean(st.filters[key]);
      fb.classList.toggle("off", !on);
      fb.setAttribute("aria-pressed", on ? "true" : "false");
    }
    _memo.filtersKey = filtersKey;
  }

  const { blips, primaryReadout } = computeRadarBlips({ rangeHexes: st.rangeHexes, filters: st.filters });
  _lastBlips = blips;

  if (st.collapsed) {
    const miniText = primaryReadout
      ? ` · ${fmtMiles(primaryReadout.distHexes)} ${primaryReadout.bearing}`
      : "";
    if (_memo.miniText !== miniText) {
      dom.miniEl.textContent = miniText;
      _memo.miniText = miniText;
    }
    return;
  }

  if (dom.ctx) {
    dom.ctx.setTransform(dom.dpr, 0, 0, dom.dpr, 0, 0);
    drawRadarCanvas(dom.ctx, RADAR_CANVAS_SIZE, blips, { hoveredKey: _hoveredKey });
  }

  const hoveredBlip = _hoveredKey ? blips.find((b) => b && b.key === _hoveredKey) : null;
  const active = hoveredBlip || primaryReadout;
  const readoutText = active
    ? `${active.name.slice(0, 22)} · ${fmtMiles(active.distHexes)} ${active.bearing}`
    : `Range ${st.rangeHexes}h · Clear`;
  const readoutColor = active ? (active.color || "#fef3c7") : "#94a3b8";

  if (_memo.readoutText !== readoutText) {
    dom.readoutEl.textContent = readoutText;
    dom.readoutEl.title = active ? `${active.name} (${fmtMiles(active.distHexes)} ${active.bearing})` : "";
    _memo.readoutText = readoutText;
  }
  if (_memo.readoutColor !== readoutColor) {
    dom.readoutEl.style.color = readoutColor;
    _memo.readoutColor = readoutColor;
  }

  const showClear = Boolean(getTrackedLead() || store.compassTarget);
  if (_memo.clearVisible !== showClear) {
    dom.clearBtn.style.display = showClear ? "inline-flex" : "none";
    _memo.clearVisible = showClear;
  }
}
