import { upgradeLegacyQuestLead } from "./economy.js";
import { store, saveState, recordChapterChecklistProgress } from "./state.js";
import { getWeatherEffects } from "./weather.js";

export const OVERWORLD_R = 46;
export const WORLD_WIDTH = 192;
export const MAX_R = 56;
export function isArcticBorder(r) {
  return Math.abs(Number(r) || 0) >= MAX_R;
}
export function wrapQ(q) {
  const n = Number(q) || 0;
  return ((n % WORLD_WIDTH) + WORLD_WIDTH) % WORLD_WIDTH;
}
export function clampR(r) {
  const n = Number(r) || 0;
  return Math.max(-MAX_R, Math.min(MAX_R, n));
}
export function shortestDeltaQ(fromQ, toQ) {
  let dq = wrapQ(toQ) - wrapQ(fromQ);
  if (dq > WORLD_WIDTH / 2) dq -= WORLD_WIDTH;
  if (dq < -WORLD_WIDTH / 2) dq += WORLD_WIDTH;
  return dq;
}

export const DETAIL_R = 36;
export const DET_W = Math.sqrt(3) * DETAIL_R;

export const BIOME_STYLE = {
  forest:     { name: "Forest",           fill: "#5a7f49", stroke: "#36502b", tpl: "wilderness" },
  mtn:        { name: "Highlands",        fill: "#8f8576", stroke: "#595146", tpl: "wilderness" },
  crag:       { name: "Impassable Crags", fill: "#5b5550", stroke: "#2e2a27", tpl: "wilderness", impassable: true },
  arctic_mtn: { name: "Arctic Peaks",     fill: "#bad2e3", stroke: "#6586a0", tpl: "wilderness", impassable: true },
  taiga:      { name: "Boreal Taiga",     fill: "#3f6556", stroke: "#233f35", tpl: "wilderness" },
  tundra:     { name: "Frost Tundra",     fill: "#a6bab8", stroke: "#677c7e", tpl: "wilderness" },
  badlands:   { name: "Ash Badlands",     fill: "#b36f4e", stroke: "#703f29", tpl: "wilderness" },
  moor:       { name: "Moorland",         fill: "#697954", stroke: "#455236", tpl: "wilderness" },
  meadow:     { name: "Meadow",           fill: "#97b364", stroke: "#617a3b", tpl: "wilderness" },
  river:      { name: "Deep Water",       fill: "#3a7896", stroke: "#214b62", tpl: "wilderness" },
  lake:       { name: "Lake",             fill: "#306c8e", stroke: "#1b445d", tpl: "wilderness" },
  sea:        { name: "Open Sea",         fill: "#214e72", stroke: "#12304a", tpl: "wilderness" },
  ford:       { name: "River Ford",       fill: "#669ba8", stroke: "#3c6c78", tpl: "wilderness" },
  ruin:       { name: "Ruins",            fill: "#928775", stroke: "#5a5042", tpl: "dungeon" },
  delve:      { name: "Dungeon",          fill: "#7f7366", stroke: "#4c4339", tpl: "dungeon" },
  town:       { name: "Settlement",       fill: "#ccb889", stroke: "#876931", tpl: "village" },
  castle:     { name: "Keep",             fill: "#a59d8f", stroke: "#5b5449", tpl: "village" },
  cave:       { name: "Cave",             fill: "#7d7265", stroke: "#4b4238", accent: "#5c4a38" },
  altar:      { name: "Altar",            fill: "#9b8c9d", stroke: "#5c4c61", accent: "#7c3aed" },
  shrine:     { name: "Shrine",           fill: "#9b8c9d", stroke: "#5c4c61", accent: "#7c3aed" },
  tower:      { name: "Watchtower",       fill: "#b0a285", stroke: "#6c5d41", accent: "#b45309" },
  camp:       { name: "Camp",             fill: "#a9946b", stroke: "#6d5833", accent: "#c2410c" },
  dock:       { name: "Crossing",         fill: "#669ba8", stroke: "#3c6c78", accent: "#0369a1" },
  grove:      { name: "Sacred Cairn",     fill: "#6b935b", stroke: "#3b5d31", accent: "#15803d" },
  home_base:  { name: "Home Settlement",  fill: "#749c60", stroke: "#2e6b47", tpl: "homebase", accent: "#10b981" },
};

export const DETAIL_TERRAIN = {
  neutral:    { fill: "#23262e", stroke: "#393e4a" },
  cover:      { fill: "#2d3b2b", stroke: "#56744f" },
  high:       { fill: "#2d4332", stroke: "#588b61" },
  blocking:   { fill: "#30343e", stroke: "#4a505e" },
  border:     { fill: "#16181f", stroke: "#292d38" },
  grass:      { fill: "#2d4a2d", stroke: "#426c40" },
  road:       { fill: "#6a5943", stroke: "#8a7558" },
  plaza:      { fill: "#56514b", stroke: "#756e65" },
  roof:       { fill: "#7c422c", stroke: "#4a2417" },
  palisade:   { fill: "#513926", stroke: "#312115" },
  fence:      { fill: "#2d4a2d", stroke: "#9c754d" },
  water_well: { fill: "#465864", stroke: "#7a95a6" }
};

export const viewState = {
  mode: "overworld", // "overworld" | "explore" | "combat"
  inDetailMap: false,
  landmarkHex: null,
  entryFromHex: null,
  hoveredHex: null,
  cam: { x: 0, y: 0, tx: 0, ty: 0 },
  pan: { x: 0, y: 0 },
  zoom: 1,
  stepsSinceEncounter: 0,
  stepMotion: {
    active: false, fromX: 0, fromY: 0, toX: 0, toY: 0,
    startMs: 0, durMs: 0, lockUntil: 0, ringColor: "#fb923c",
    flashText: "", flashUntil: 0
  },
  // Detail map fields
  cols: 20, rows: 14,
  submapKey: "", submapTitle: "", submapTemplate: "wilderness", submapLevel: 1,
  fogEnabled: false, visionRadius: 5, explored: new Set(), visible: new Set(),
  terrain: {}, pois: [], stairsHex: null,
  player: { x: 2, y: 7 }, escapeHex: { x: 1, y: 7 },
  biomeKey: "forest", biomeName: "Forest"
};

export function axialDist(a, b, c, d) {
  let aq, ar, bq, br;
  if (typeof a === "object" && a) { aq = a.q || 0; ar = a.r || 0; bq = b?.q || 0; br = b?.r || 0; }
  else { aq = a || 0; ar = b || 0; bq = c || 0; br = d || 0; }
  const dq = shortestDeltaQ(aq, bq);
  const dr = (br) - (ar);
  return (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
}

export function getOwTiltY() {
  if (typeof window === "undefined") return 0.82;
  const m = window.__ewOwViewMode;
  if (m === "flat") return 1;
  if (m === "iso") return 0.62;
  if (m === "hybrid") return 0.82;
  return window.__ewOw25D === false ? 1 : 0.82;
}

export function owHexToPx(q, r) {
  return {
    x: OVERWORLD_R * Math.sqrt(3) * (q + r / 2),
    y: OVERWORLD_R * 1.5 * r * getOwTiltY()
  };
}

export function pxToOwHex(wx, wy) {
  const uy = wy / getOwTiltY();
  const qf = (Math.sqrt(3) / 3 * wx - 1 / 3 * uy) / OVERWORLD_R;
  const rf = (2 / 3 * uy) / OVERWORLD_R;
  const sf = -qf - rf;
  let rq = Math.round(qf), rr = Math.round(rf), rs = Math.round(sf);
  const qd = Math.abs(rq - qf), rd = Math.abs(rr - rf), sd = Math.abs(rs - sf);
  if (qd > rd && qd > sd) rq = -rr - rs;
  else if (rd > sd) rr = -rq - rs;
  return { q: rq, r: rr };
}

export function detHexToPx(x, y) {
  return { x: x * DET_W + ((y & 1) ? DET_W / 2 : 0), y: y * (DETAIL_R * 1.5) };
}

export function oddrToCube(x, y) {
  const q = x - ((y - (y & 1)) >> 1);
  return { q, r: y, s: -q - y };
}

export function distDet(a, b) {
  const ca = oddrToCube(a.x, a.y), cb = oddrToCube(b.x, b.y);
  return Math.max(Math.abs(ca.q - cb.q), Math.abs(ca.r - cb.r), Math.abs(ca.s - cb.s));
}

export function getDetNeighbors(x, y) {
  const even = (y & 1) === 0;
  const dirs = even
    ? [[-1, 0], [1, 0], [-1, -1], [0, -1], [-1, 1], [0, 1]]
    : [[-1, 0], [1, 0], [0, -1], [1, -1], [0, 1], [1, 1]];
  return dirs.map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
    .filter((p) => p.x >= 0 && p.x < viewState.cols && p.y >= 0 && p.y < viewState.rows);
}

export const tKey = (x, y) => `${x},${y}`;
export const getTerrain = (x, y) => viewState.terrain[tKey(x, y)] || "neutral";
export const isBlocked = (x, y) => { const t = getTerrain(x, y); return t === "blocking" || t === "border" || t === "roof" || t === "palisade" || t === "fence" || t === "water_well"; };
export const isEdgeDet = (x, y) => x <= 1 || x >= viewState.cols - 2 || y <= 1 || y >= viewState.rows - 2;

function hash2(q, r, salt = 0) {
  let h = (q * 374761393 + r * 668265263 + salt * 1442695041) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2D(x, y, salt = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const h = (ix, iy) => hash2(ix, iy, salt);
  const n00 = h(xi, yi), n10 = h(xi + 1, yi);
  const n01 = h(xi, yi + 1), n11 = h(xi + 1, yi + 1);
  const nx0 = n00 + (n10 - n00) * u;
  const nx1 = n01 + (n11 - n01) * u;
  return nx0 + (nx1 - nx0) * v;
}

function axialNeighborsWrapped(q, r) {
  const wq = typeof wrapQ === "function" ? wrapQ(q) : q;
  const dirs = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  return dirs.map(([dq, dr]) => ({
    q: typeof wrapQ === "function" ? wrapQ(wq + dq) : (wq + dq),
    r: r + dr
  }));
}

function riverScoreAt(q, r, seed) {
  const wq = typeof wrapQ === "function" ? wrapQ(q) : q;
  const warpQ = (valueNoise2D(wq / 18, r / 18, (seed % 7919) + 701) - 0.5) * 7.5;
  const warpR = (valueNoise2D(wq / 18 + 41.2, r / 18 - 17.8, (seed % 7919) + 709) - 0.5) * 6.5;
  const phase = (wq + warpQ) * 0.145 - (r + warpR) * 0.115;
  return 1 - Math.abs(Math.sin(phase));
}

export function waterFeatureAt(q, r) {
  if (typeof isArcticBorder === "function" && isArcticBorder(r)) return null;
  const seed = store.atlasState?.worldSeed || 1337;
  const d0 = axialDist({ q: 0, r: 0 }, { q, r });
  if (d0 <= 2) return null;

  const wq = typeof wrapQ === "function" ? wrapQ(q) : q;
  const maxR = typeof MAX_R === "number" ? MAX_R : 56;
  const absR = Math.abs(Number(r) || 0);

  // Macro seas: broad continental basins
  const seaField = valueNoise2D(wq / 44, r / 26, (seed % 104729) + 907) * 0.72
                 + valueNoise2D(wq / 20 - 11.4, r / 14 + 8.2, (seed % 104729) + 911) * 0.28;
  if (absR < maxR - 4 && d0 > 12 && seaField > 0.75) {
    return "sea";
  }

  // Enclosed lakes with occasional single-hex islands
  const lakeField = valueNoise2D(wq / 13 + 73.1, r / 10 - 29.3, (seed % 104729) + 919);
  if (absR < maxR - 3 && d0 > 5 && lakeField > 0.80) {
    const isIslandSpot = (Math.abs(Math.imul(wq + 43, 73856093) ^ Math.imul(r + 71, 19349663)) % 29) === 0;
    const allNbsLake = isIslandSpot && axialNeighborsWrapped(wq, r).every((nb) => {
      const nLake = valueNoise2D(nb.q / 13 + 73.1, nb.r / 10 - 29.3, (seed % 104729) + 919);
      return Math.abs(nb.r) < maxR - 3 && nLake > 0.80;
    });
    if (!allNbsLake) return "lake";
  }

  // 1-hex-wide rivers (ridge-thinned)
  const score = riverScoreAt(q, r, seed);
  if (score > 0.962) {
    const nbs = axialNeighborsWrapped(q, r);
    const isRidge = nbs.every((nb) => riverScoreAt(nb.q, nb.r, seed) <= score + 0.002);
    if (isRidge) {
      const isFord = (Math.abs(Math.imul(wq + 17, 73856093) ^ Math.imul(r + 31, 19349663)) % 6) === 0;
      return isFord ? "ford" : "river";
    }
  }
  return null;
}

export function isLakeIsland(q, r) {
  if (waterFeatureAt(q, r) !== null) return false;
  return axialNeighborsWrapped(q, r).every((nb) => waterFeatureAt(nb.q, nb.r) === "lake");
}

export function isNearSea(q, r, maxDist = 2) {
  const wq = typeof wrapQ === "function" ? wrapQ(q) : q;
  for (let dr = -maxDist; dr <= maxDist; dr++) {
    for (let dq = -maxDist; dq <= maxDist; dq++) {
      if (axialDist({ q: 0, r: 0 }, { q: dq, r: dr }) > maxDist) continue;
      const nq = typeof wrapQ === "function" ? wrapQ(wq + dq) : (wq + dq);
      if (waterFeatureAt(nq, r + dr) === "sea") return true;
    }
  }
  return false;
}

export function biomeAt(q, r) {
  if (typeof isArcticBorder === "function" && isArcticBorder(r)) return "arctic_mtn";
  const seed = store.atlasState?.worldSeed || 1337;
  const d0 = axialDist({ q: 0, r: 0 }, { q, r });
  if (d0 <= 2) return "forest";

  const wq = typeof wrapQ === "function" ? wrapQ(q) : q;
  const water = waterFeatureAt(q, r);
  if (water) return water;

  // Polar transition belt right before impassable Arctic Peaks
  const maxR = typeof MAX_R === "number" ? MAX_R : 56;
  const absR = Math.abs(Number(r) || 0);
  const edgeNoise = (valueNoise2D(wq / 14, r / 8, (seed % 7919) + 17) - 0.5) * 4;
  if (absR + edgeNoise >= maxR - 2) return "tundra";
  if (absR + edgeNoise >= maxR - 7) return "taiga";

  // Stretched regional patches: ~25 hexes E/W, ~15 hexes N/S
  const regA = valueNoise2D(wq / 25, r / 15, (seed % 104729) + 101);
  const regB = valueNoise2D(wq / 16 + 37.3, r / 11 - 19.7, (seed % 104729) + 307);
  const moisture = valueNoise2D(wq / 22 - 13.1, r / 14 + 29.4, (seed % 104729) + 509);

  if (moisture > 0.72 && regB < 0.52) return "swamp";
  if (regA > 0.68 && moisture < 0.36) return "badlands";
  if (regA > 0.60) return "mtn";
  if (regB > 0.62) return "moor";
  if (moisture > 0.52) return "meadow";
  return "forest";
}

export function classifyWaterKind(info) {
  if (!info) return "none";
  if (info.kind === "ford") return "ford";
  const txt = `${info.kind || ""} ${info.name || ""}`.toLowerCase();
  if (/\b(dock|ferry|ford|shallow|bridge)\b/.test(txt)) return "ford";
  if (/\b(river|water|lake|sea|loch)\b/.test(txt)) return "deep";
  return "none";
}

export function isMountainTerrain(info) {
  if (!info) return false;
  return info.kind === "mtn" || /\b(mtn|mountain|highland|peak|crag|ridge)\b/i.test(info.name || "");
}

export function nearOrOnWater() {
  const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
  const isW = (q, r) => {
    const k = biomeAt(q, r);
    return k === "river" || k === "ford";
  };
  if (isW(pos.q, pos.r)) return true;
  const dirs = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  return dirs.some(([dq, dr]) => isW(pos.q + dq, pos.r + dr));
}

let __inCragRoadCheck = false;
function isImpassableCrag(wq, r) {
  if (axialDist({ q: 0, r: 0 }, { q: wq, r }) <= 3) return false;
  const pPos = store.atlasState?.playerPos;
  if (pPos && wrapQ(pPos.q || 0) === wq && (pPos.r || 0) === r) return false;
  const tr = store.character?.transport;
  if (tr?.parkedHorse && wrapQ(tr.parkedHorse.q || 0) === wq && tr.parkedHorse.r === r) return false;
  if (tr?.parkedBoat && wrapQ(tr.parkedBoat.q || 0) === wq && tr.parkedBoat.r === r) return false;

  // Never overwrite any road hex (checks both saved masks and live road network)
  const key = `${wq},${r}`;
  if (store.atlasState?.roadMasks && store.atlasState.roadMasks[key]) return false;
  if (!__inCragRoadCheck && typeof isRoadHex === "function") {
    __inCragRoadCheck = true;
    try {
      if (isRoadHex(wq, r)) return false;
    } catch (_) {
    } finally {
      __inCragRoadCheck = false;
    }
  }

  // Deterministic clustered ridge spines inside highlands (~24% of mountain interior)
  const seed = store.atlasState?.worldSeed || 1337;
  const ridge = Math.sin((wq + seed * 0.13) * 0.52 + r * 0.37) * Math.cos((r - seed * 0.09) * 0.48 - wq * 0.21);
  const jitter = hash2(wq, r, (seed % 997) + 41);
  return ridge > 0.32 && jitter > 0.42;
}

export function getOverworldHexInfo(q, r) {
  const wq = wrapQ(q);
  const nodes = store.atlasState?.nodes || {};
  const node = Object.values(nodes).find((n) => wrapQ(n.q || 0) === wq && (n.r || 0) === r) || null;
  const polar = isArcticBorder(r);
  let kind = polar ? "arctic_mtn" : (node ? (node.kind || "town") : biomeAt(wq, r));
  if (!polar && !node && kind === "mtn" && isImpassableCrag(wq, r)) kind = "crag";
  const style = BIOME_STYLE[kind] || BIOME_STYLE.forest;
  const impassable = Boolean(polar || style.impassable);
  return { q: wq, r, key: `${wq},${r}`, node: polar ? null : node, kind, name: polar ? style.name : (node ? node.name : style.name), isLandmark: Boolean(node && !polar), impassable, style };
}

export function canEnterHex(info, hex) {
  if (!info) return false;
  if (info.isLandmark) return true;
  if (hex && store.encounterHexKey === `${hex.q},${hex.r}`) return true;
  return false;
}

export function maybeSpawnLandmark(q, r) {
  if (isArcticBorder(r)) return;
  const nodes = store.atlasState.nodes || {};
  if (axialDist({ q: 0, r: 0 }, { q, r }) < 10) return;
  if (["river", "lake", "sea"].includes(biomeAt(q, r))) return;
  const lakeIsland = isLakeIsland(q, r);
  const nearSea = !lakeIsland && isNearSea(q, r, 2);
  const minSpacing = lakeIsland ? 6 : (nearSea ? 10 : 14);
  if (Object.values(nodes).some((n) => axialDist({ q, r }, n) < minSpacing)) return;

  const roll = hash2(q, r, (store.atlasState.worldSeed || 1) + 99);
  const threshold = lakeIsland ? 0.65 : (nearSea ? 0.085 : 0.045);
  if (roll > threshold) return;

  const prefixes = ["Grey", "Iron", "Briar", "Stone", "Mist", "Thorn", "Raven", "Moss", "Frost", "Oakhaven", "Red", "Hollow"];
  const pfx = prefixes[Math.floor(hash2(q, r, 11) * prefixes.length)];
  let kind = "ruin", suffix = "Ruins";
  if (roll < 0.012) { kind = "town"; suffix = ["Village", "Stead", "Crossing", "Hamlet"][Math.floor(hash2(q, r, 12) * 4)]; }
  else if (roll < 0.024) { kind = "castle"; suffix = ["Keep", "Watchtower", "Hold"][Math.floor(hash2(q, r, 13) * 3)]; }
  else if (roll < 0.036) { kind = "delve"; suffix = ["Barrow", "Crypt", "Cavern"][Math.floor(hash2(q, r, 14) * 3)]; }

  const id = `proc_${q}_${r}`;
  nodes[id] = { id, name: `${pfx} ${suffix}`, kind, status: "discovered", q, r };
}

export function revealOverworldAround(q, r, radius = 2) {
  const a = store.atlasState;
  const wq0 = wrapQ(q), wr0 = clampR(r);
  const k0 = `${wq0},${wr0}`;
  if (!a.visited.includes(k0)) a.visited.push(k0);
  for (let dq = -radius; dq <= radius; dq++) {
    for (let dr = -radius; dr <= radius; dr++) {
      if (axialDist({ q: 0, r: 0 }, { q: dq, r: dr }) > radius) continue;
      const nq = wrapQ(wq0 + dq), nr = clampR(wr0 + dr), key = `${nq},${nr}`;
      if (!a.revealed.includes(key)) {
        a.revealed.push(key);
        maybeSpawnLandmark(nq, nr);
      }
    }
  }
}

const STARTER_VILLAGE_NAMES = [
  "Millbrook Village",
  "Briarstead Village",
  "Willowford Hamlet",
  "Thornfield Village",
  "Ashford Hamlet",
  "Fernhollow Village",
  "Reedwick Hamlet",
  "Oakmere Village"
];

export function ensureStarterVillage() {
  if (!store.atlasState) return null;
  if (!store.atlasState.nodes || typeof store.atlasState.nodes !== "object") {
    store.atlasState.nodes = {};
  }
  if (!Array.isArray(store.atlasState.revealed)) {
    store.atlasState.revealed = [];
  }
  const nodes = store.atlasState.nodes;
  const origin = { q: 0, r: 0 };

  const revealVillageAndRoad = (vNode) => {
    revealOverworldAround(0, 0, 3);
    revealOverworldAround(vNode.q, vNode.r, 1);
    const roadPath = typeof _rdRouteLeg === "function" ? _rdRouteLeg(origin, vNode) : _rdHexLine(origin, vNode);
    for (const h of roadPath) {
      const k = `${wrapQ(h.q)},${clampR(h.r)}`;
      if (!store.atlasState.revealed.includes(k)) {
        store.atlasState.revealed.push(k);
      }
    }
    // Ensure road cache refreshes immediately with the new village hub
    getOverworldRoadEdges();
  };

  // Reuse any existing non-origin settlement already within 6 hexes of Aldervale
  const existing = Object.values(nodes).find((n) => {
    if (!n || n.id === "aldervale") return false;
    const isOrigin = wrapQ(n.q || 0) === 0 && (n.r || 0) === 0;
    if (isOrigin) return false;
    const isSettlement = n.kind === "town" || /\b(village|hamlet|town)\b/i.test(`${n.kind || ""} ${n.name || ""}`);
    if (!isSettlement) return false;
    return axialDist(origin, n) <= 6;
  });
  if (existing) {
    if (!existing.status || existing.status === "hidden") existing.status = "discovered";
    revealVillageAndRoad(existing);
    saveState();
    return existing;
  }

  const seed = store.atlasState.worldSeed || 1;
  const pickCandidate = (minD, maxD, allowCragOrMtn = false) => {
    let best = null;
    for (let dq = -maxD; dq <= maxD; dq++) {
      for (let dr = -maxD; dr <= maxD; dr++) {
        const d = axialDist(origin, { q: dq, r: dr });
        if (d < minD || d > maxD) continue;
        const nq = wrapQ(dq);
        const nr = clampR(dr);
        if (isArcticBorder(nr)) continue;
        const occupied = Object.values(nodes).some((n) => n && wrapQ(n.q || 0) === nq && (n.r || 0) === nr);
        if (occupied) continue;
        const b = biomeAt(nq, nr);
        if (b === "river" || b === "lake" || b === "sea") continue;
        const isCrag = b === "mtn" && isImpassableCrag(nq, nr);
        if (!allowCragOrMtn && isCrag) continue;

        let score = hash2(nq, nr, seed + 313);
        if (d === 5) score += 2;
        else if (d === 4) score += 1.5;
        else if (d === 6) score += 1;

        if (b === "meadow" || b === "forest" || b === "moor") score += 3;
        else if (b === "taiga" || b === "tundra" || b === "badlands" || b === "ford") score += 1;
        else if (b === "mtn") score -= 2;

        if (!best || score > best.score) {
          best = { q: nq, r: nr, d, score };
        }
      }
    }
    return best;
  };

  const best = pickCandidate(4, 6, false) || pickCandidate(3, 6, true);
  if (!best) return null;

  const nameIdx = Math.floor(hash2(best.q, best.r, seed + 77) * STARTER_VILLAGE_NAMES.length) % STARTER_VILLAGE_NAMES.length;
  const village = {
    id: "starter_village",
    name: STARTER_VILLAGE_NAMES[nameIdx],
    kind: "town",
    status: "discovered",
    q: best.q,
    r: best.r
  };
  nodes.starter_village = village;
  _rdCacheSig = "";
  revealVillageAndRoad(village);
  saveState();
  return village;
}

export function pickStarterOverworldHex(villageNode = null) {
  const dirs = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  const candidates = [];
  for (const [dq, dr] of dirs) {
    const nq = wrapQ(dq);
    const nr = clampR(dr);
    const info = getOverworldHexInfo(nq, nr);
    if (!info.impassable && !info.isLandmark && classifyWaterKind(info) === "none") {
      candidates.push({ q: nq, r: nr });
    }
  }
  if (!candidates.length) return { q: 1, r: 0 };
  if (villageNode && typeof villageNode.q === "number" && typeof villageNode.r === "number") {
    candidates.sort((a, b) => axialDist(a, villageNode) - axialDist(b, villageNode));
  }
  return candidates[0];
}

export function triggerStepTrudge(fromHex, toHex, durMs, ringColor, flashText = "") {
  // ROAD_HORSE_SPEED: treat road hexes as mounted speed with no terrain slowdowns
  try {
    const onRoad = (typeof isRoadHex === "function") && (
      (toHex && isRoadHex(toHex.q, toHex.r)) || (fromHex && isRoadHex(fromHex.q, fromHex.r))
    );
    if (onRoad && typeof durMs === "number") {
      durMs = Math.min(durMs, 240);
    }
  } catch (_) {}

  const fp = owHexToPx(fromHex.q, fromHex.r);
  const tp = owHexToPx(toHex.q, toHex.r);
  const sm = viewState.stepMotion;
  sm.active = true;
  sm.fromX = fp.x; sm.fromY = fp.y;
  sm.toX = tp.x; sm.toY = tp.y;
  sm.startMs = performance.now();
  let effDur = durMs;
  if (store.character?.transport?.mode === "horse") {
    effDur = Math.max(80, Math.round(effDur * 0.5));
    try {
      const edges = typeof getOverworldRoadEdges === "function" ? getOverworldRoadEdges() : [];
      const onRoad = edges.some((e) =>
        (e.a.q === toHex.q && e.a.r === toHex.r) || (e.b.q === toHex.q && e.b.r === toHex.r)
      );
      if (onRoad) effDur = Math.max(60, Math.round(effDur * 0.75));
    } catch (_) {}
  }
  sm.durMs = effDur;
  sm.lockUntil = Date.now() + effDur;
  sm.ringColor = ringColor;
  if (flashText) {
    sm.flashText = flashText;
    sm.flashUntil = Date.now() + Math.max(1000, durMs);
  }
}

export function flashNotice(text, ms = 1600) {
  viewState.stepMotion.flashText = text;
  viewState.stepMotion.flashUntil = Date.now() + ms;
}

export function updateCameraTarget(snap = false) {
  if (viewState.mode === "overworld") {
    const pos = store.atlasState.playerPos || { q: 0, r: 0 };
    const p = owHexToPx(pos.q, pos.r);
    viewState.cam.tx = p.x;
    viewState.cam.ty = p.y;
  } else {
    const p = detHexToPx(viewState.player.x, viewState.player.y);
    viewState.cam.tx = p.x;
    viewState.cam.ty = p.y;
  }
  if (snap) {
    viewState.cam.x = viewState.cam.tx;
    viewState.cam.y = viewState.cam.ty;
  }
}

// --- Painterly 96x96 procedural biome tile patterns ---
const patternCache = {};
function _biomeRng(key) {
  let seed = 2166136261 >>> 0;
  for (let i = 0; i < key.length; i++) {
    seed ^= key.charCodeAt(i);
    seed = Math.imul(seed, 16777619) >>> 0;
  }
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function getBiomeFill(ctx, kind) {
  const k = BIOME_STYLE[kind] ? kind : "forest";
  if (patternCache[k]) return patternCache[k];
  if (typeof document === "undefined" || !ctx || typeof ctx.createPattern !== "function") {
    return BIOME_STYLE[k].fill;
  }
  const S = 96;
  const off = document.createElement("canvas");
  off.width = S; off.height = S;
  const c = off.getContext("2d");
  if (!c) return BIOME_STYLE[k].fill;
  const rnd = _biomeRng(k);

  c.fillStyle = BIOME_STYLE[k].fill;
  c.fillRect(0, 0, S, S);

  // Soft painterly mottling (wrapped softly with sunlit + shaded ellipses)
  const isWater = k === "river" || k === "lake" || k === "sea" || k === "ford" || k === "dock";
  for (let i = 0; i < 20; i++) {
    const mx = rnd() * S, my = rnd() * S;
    const rx = 8 + rnd() * 14, ry = 5 + rnd() * 10;
    c.fillStyle = i % 2 === 0
      ? (isWater ? "rgba(180, 232, 255, 0.08)" : "rgba(255, 248, 214, 0.09)")
      : (isWater ? "rgba(10, 32, 52, 0.14)" : "rgba(28, 24, 18, 0.10)");
    c.beginPath();
    c.ellipse(mx, my, rx, ry, rnd() * Math.PI, 0, Math.PI * 2);
    c.fill();
  }

  // Fine organic mineral/soil grain
  for (let i = 0; i < 65; i++) {
    c.fillStyle = rnd() > 0.5 ? "rgba(255, 250, 230, 0.06)" : "rgba(20, 18, 14, 0.08)";
    c.fillRect(rnd() * S, rnd() * S, 1.5 + rnd() * 1.5, 1.5 + rnd() * 1.5);
  }

  c.lineCap = "round";
  c.lineJoin = "round";

  if (k === "forest" || k === "grove") {
    // Organic matte scalloped woodland canopies (no glossy spheres) wrapped cleanly across tile edges
    const drawCanopy = (tx, ty, rad, seedOff) => {
      for (const ox of [0, -S, S]) {
        for (const oy of [0, -S, S]) {
          const cx = tx + ox, cy = ty + oy;
          if (cx < -16 || cx > S + 16 || cy < -16 || cy > S + 16) continue;
          // Soft diffuse ground shadow
          c.fillStyle = "rgba(22, 34, 18, 0.24)";
          c.beginPath(); c.ellipse(cx + 2.5, cy + rad * 0.72, rad * 1.15, rad * 0.52, 0, 0, Math.PI * 2); c.fill();
          // Tiny bark trunk peek
          c.fillStyle = "#3f2e1f";
          c.fillRect(cx - 1.2, cy + rad * 0.15, 2.4, rad * 0.58);
          // Irregular overlapping leafy lobes (dark base)
          const lobes = [
            [-0.45, 0.12, 0.68],
            [0.44, 0.16, 0.64],
            [-0.12, -0.34, 0.72],
            [0.24, -0.22, 0.58],
            [0, 0.18, 0.62],
          ];
          c.fillStyle = "#3a5b32";
          for (const [lx, ly, lr] of lobes) {
            c.beginPath();
            c.arc(cx + lx * rad + (seedOff ? 0.4 : -0.3), cy + ly * rad, lr * rad, 0, Math.PI * 2);
            c.fill();
          }
          // Midtone foliage cluster
          c.fillStyle = "#4a6f3f";
          for (const [lx, ly, lr] of [[-0.28, -0.04, 0.52], [0.22, -0.06, 0.48], [-0.04, -0.28, 0.50]]) {
            c.beginPath();
            c.arc(cx + lx * rad, cy + ly * rad, lr * rad, 0, Math.PI * 2);
            c.fill();
          }
          // Gentle matte sunlit NW crown dapple (no bright specular dot)
          c.fillStyle = "#5a814b";
          c.beginPath();
          c.arc(cx - rad * 0.2, cy - rad * 0.26, rad * 0.38, 0, Math.PI * 2);
          c.fill();
        }
      }
    };
    // Subtle mossy forest floor leaf litter
    for (let i = 0; i < 24; i++) {
      c.fillStyle = i % 2 === 0 ? "rgba(62, 86, 44, 0.18)" : "rgba(110, 92, 54, 0.12)";
      c.beginPath(); c.ellipse(rnd() * S, rnd() * S, 3.5, 2, rnd() * 3, 0, Math.PI * 2); c.fill();
    }
    const trees = [
      [14, 17, 7.2, 0], [43, 12, 6.0, 1], [73, 21, 8.0, 0],
      [29, 44, 6.4, 1], [61, 47, 7.6, 0], [87, 52, 6.2, 1],
      [12, 69, 7.4, 0], [41, 78, 8.2, 1], [76, 81, 6.6, 0]
    ];
    for (const [tx, ty, rad, sOff] of trees) drawCanopy(tx, ty, rad, sOff);
  } else if (k === "taiga") {
    // Softer varied-height boreal spruce conifers (no white specular dots)
    const pines = [
      [15, 20, 0.92], [44, 14, 0.80], [74, 24, 1.05],
      [27, 48, 0.86], [59, 45, 0.98], [86, 56, 0.78],
      [16, 76, 1.0], [48, 80, 0.88], [78, 83, 0.94]
    ];
    for (const [px, py, sc] of pines) {
      c.fillStyle = "rgba(14, 26, 24, 0.24)";
      c.beginPath(); c.ellipse(px + 2, py + 7 * sc, 6.5 * sc, 2.8 * sc, 0, 0, Math.PI * 2); c.fill();
      for (const [offY, halfW, hTri, col] of [
        [5 * sc, 7.2 * sc, 7.5 * sc, "#254437"],
        [0.5 * sc, 5.8 * sc, 7.5 * sc, "#335949"],
        [-4 * sc, 4.2 * sc, 6.5 * sc, "#446e5b"]
      ]) {
        c.fillStyle = col;
        c.beginPath();
        c.moveTo(px - halfW, py + offY);
        c.lineTo(px, py + offY - hTri);
        c.lineTo(px + halfW, py + offY);
        c.closePath();
        c.fill();
      }
    }
  } else if (k === "meadow" || k === "home_base") {
    // Soft rolling grass washes + fine delicate grass wisps
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 === 0 ? "rgba(176, 198, 114, 0.14)" : "rgba(110, 134, 62, 0.12)";
      c.beginPath(); c.ellipse(rnd() * S, rnd() * S, 16, 8, rnd() * 0.4, 0, Math.PI * 2); c.fill();
    }
    c.strokeStyle = "rgba(62, 92, 34, 0.32)";
    c.lineWidth = 1.1;
    for (let i = 0; i < 14; i++) {
      const gx = 8 + rnd() * (S - 16), gy = 10 + rnd() * (S - 16);
      c.beginPath();
      c.moveTo(gx, gy); c.lineTo(gx - 2.5, gy - 4.5);
      c.moveTo(gx, gy); c.lineTo(gx + 0.5, gy - 5.5);
      c.moveTo(gx, gy); c.lineTo(gx + 3, gy - 4);
      c.stroke();
    }
    for (let i = 0; i < 5; i++) {
      c.fillStyle = i % 2 === 0 ? "rgba(240, 224, 132, 0.48)" : "rgba(246, 249, 226, 0.45)";
      c.beginPath(); c.arc(rnd() * S, rnd() * S, 1.1, 0, Math.PI * 2); c.fill();
    }
  } else if (k === "moor") {
    // Dark bog pools, moss hummocks, and marsh reed clusters
    for (const [bx, by, rx, ry] of [[24, 26, 13, 6], [68, 66, 15, 7], [28, 76, 10, 5]]) {
      c.fillStyle = "rgba(32, 58, 56, 0.44)";
      c.beginPath(); c.ellipse(bx, by, rx, ry, 0.15, 0, Math.PI * 2); c.fill();
      c.strokeStyle = "rgba(130, 168, 152, 0.25)"; c.lineWidth = 1;
      c.beginPath(); c.ellipse(bx, by, rx * 0.65, ry * 0.5, 0.15, 0, Math.PI * 2); c.stroke();
    }
    c.strokeStyle = "rgba(48, 62, 34, 0.55)"; c.lineWidth = 1.2;
    for (const [rx, ry] of [[14, 28], [36, 22], [58, 68], [80, 62], [62, 24], [18, 56]]) {
      c.beginPath();
      c.moveTo(rx, ry); c.lineTo(rx - 2, ry - 7);
      c.moveTo(rx + 3, ry); c.lineTo(rx + 4, ry - 6);
      c.stroke();
    }
  } else if (k === "mtn") {
    // Faceted granite mountain ridges with sunlit NW & shaded SE slopes
    for (const [mx, my, w, h] of [[20, 30, 14, 15], [64, 28, 15, 16], [42, 64, 17, 18], [78, 76, 12, 13]]) {
      c.fillStyle = "rgba(244, 236, 218, 0.36)";
      c.beginPath(); c.moveTo(mx - w, my); c.lineTo(mx, my - h); c.lineTo(mx + 2, my); c.closePath(); c.fill();
      c.fillStyle = "rgba(38, 32, 26, 0.38)";
      c.beginPath(); c.moveTo(mx, my - h); c.lineTo(mx + w, my); c.lineTo(mx + 2, my); c.closePath(); c.fill();
      c.strokeStyle = "rgba(44, 38, 30, 0.52)"; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(mx - w, my); c.lineTo(mx, my - h); c.lineTo(mx + w, my); c.stroke();
    }
  } else if (k === "crag") {
    // Jagged dark basalt spires with snow-dusted high ridges
    for (const [mx, my, w, h] of [[22, 34, 13, 21], [66, 32, 14, 22], [44, 72, 15, 23], [80, 82, 11, 16]]) {
      c.fillStyle = "rgba(20, 18, 16, 0.42)";
      c.beginPath(); c.moveTo(mx - w, my); c.lineTo(mx - 1, my - h); c.lineTo(mx + w, my); c.closePath(); c.fill();
      c.fillStyle = "rgba(218, 226, 236, 0.34)";
      c.beginPath(); c.moveTo(mx - 5, my - h * 0.65); c.lineTo(mx - 1, my - h); c.lineTo(mx + 3, my - h * 0.68); c.closePath(); c.fill();
      c.strokeStyle = "rgba(24, 20, 18, 0.68)"; c.lineWidth = 1.3;
      c.beginPath(); c.moveTo(mx - w, my); c.lineTo(mx - 1, my - h); c.lineTo(mx + w, my); c.stroke();
    }
  } else if (k === "arctic_mtn") {
    // Snow-capped glacial peaks + icy cerulean facets
    for (const [mx, my, w, h] of [[22, 32, 15, 19], [66, 30, 16, 20], [44, 68, 17, 21]]) {
      c.fillStyle = "rgba(245, 251, 255, 0.72)";
      c.beginPath(); c.moveTo(mx - w, my); c.lineTo(mx, my - h); c.lineTo(mx + 1, my); c.closePath(); c.fill();
      c.fillStyle = "rgba(64, 112, 148, 0.42)";
      c.beginPath(); c.moveTo(mx, my - h); c.lineTo(mx + w, my); c.lineTo(mx + 1, my); c.closePath(); c.fill();
      c.strokeStyle = "rgba(44, 78, 108, 0.45)"; c.lineWidth = 1.15;
      c.beginPath(); c.moveTo(mx - w, my); c.lineTo(mx, my - h); c.lineTo(mx + w, my); c.stroke();
    }
  } else if (k === "tundra") {
    // Windswept frost drifts + sage lichen patches
    c.strokeStyle = "rgba(240, 248, 255, 0.36)"; c.lineWidth = 2.4;
    for (let y = 14; y < S; y += 24) {
      c.beginPath(); c.moveTo(4, y); c.quadraticCurveTo(S * 0.5, y - 5, S - 4, y + 2); c.stroke();
    }
    for (let i = 0; i < 8; i++) {
      c.fillStyle = "rgba(130, 152, 134, 0.34)";
      c.beginPath(); c.ellipse(rnd() * S, rnd() * S, 6, 3.2, rnd() * 2, 0, Math.PI * 2); c.fill();
    }
  } else if (k === "badlands") {
    // Terracotta canyon strata & dry cracked earth
    c.strokeStyle = "rgba(232, 174, 126, 0.28)"; c.lineWidth = 2.2;
    for (let y = 12; y < S; y += 20) {
      c.beginPath(); c.moveTo(0, y); c.quadraticCurveTo(32, y + 6, 64, y - 3); c.lineTo(S, y + 2); c.stroke();
    }
    c.strokeStyle = "rgba(74, 34, 20, 0.36)"; c.lineWidth = 1.1;
    for (let i = 0; i < 7; i++) {
      const cx = 12 + rnd() * (S - 24), cy = 12 + rnd() * (S - 24);
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + 8, cy + 5); c.lineTo(cx + 4, cy + 12); c.stroke();
    }
  } else if (k === "sea") {
    // Deep swells & sunlit wave glints
    for (let y = 10; y < S; y += 18) {
      c.strokeStyle = "rgba(10, 28, 48, 0.34)"; c.lineWidth = 2;
      c.beginPath();
      c.moveTo(0, y + 2); c.quadraticCurveTo(24, y - 4, 48, y + 2); c.quadraticCurveTo(72, y + 8, 96, y + 2);
      c.stroke();
      c.strokeStyle = "rgba(155, 218, 250, 0.24)"; c.lineWidth = 1.25;
      c.beginPath();
      c.moveTo(8, y - 1); c.quadraticCurveTo(24, y - 6, 40, y - 1);
      c.moveTo(54, y + 4); c.quadraticCurveTo(72, y - 1, 88, y + 4);
      c.stroke();
    }
  } else if (k === "lake") {
    // Calm shimmering turquoise ripples
    c.strokeStyle = "rgba(180, 234, 252, 0.26)"; c.lineWidth = 1.2;
    for (let y = 14; y < S; y += 20) {
      c.beginPath();
      c.moveTo(10, y); c.quadraticCurveTo(28, y - 3, 46, y);
      c.moveTo(52, y + 8); c.quadraticCurveTo(70, y + 5, 88, y + 8);
      c.stroke();
    }
  } else if (k === "river") {
    // Directional flowing water ribbons + faint foam threads
    for (let y = 10; y < S; y += 16) {
      c.strokeStyle = y % 32 === 10 ? "rgba(216, 244, 255, 0.28)" : "rgba(16, 48, 66, 0.26)";
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(0, y); c.quadraticCurveTo(24, y - 5, 48, y); c.quadraticCurveTo(72, y + 5, 96, y);
      c.stroke();
    }
  } else if (k === "ford" || k === "dock") {
    // Smooth submerged river pebbles + bright riffles
    for (let i = 0; i < 14; i++) {
      c.fillStyle = i % 2 === 0 ? "rgba(196, 186, 158, 0.34)" : "rgba(96, 118, 120, 0.34)";
      c.beginPath(); c.ellipse(rnd() * S, rnd() * S, 4 + rnd() * 3, 2.5 + rnd() * 1.5, rnd() * 3, 0, Math.PI * 2); c.fill();
    }
    c.strokeStyle = "rgba(235, 248, 252, 0.42)"; c.lineWidth = 1.3;
    for (let y = 16; y < S; y += 24) {
      c.beginPath(); c.moveTo(4, y); c.quadraticCurveTo(28, y - 4, 54, y); c.stroke();
    }
  } else if (k === "town" || k === "castle" || k === "tower") {
    // Warm cobbled stone blocks with subtle mortar joints
    const rowH = 16, colW = 24;
    for (let y = 0; y < S; y += rowH) {
      const offX = ((y / rowH) % 2) * 12;
      for (let x = -12; x < S + 12; x += colW) {
        c.fillStyle = rnd() > 0.5 ? "rgba(255, 248, 224, 0.08)" : "rgba(42, 34, 24, 0.09)";
        c.fillRect(x + offX + 1, y + 1, colW - 2, rowH - 2);
        c.strokeStyle = "rgba(56, 46, 32, 0.24)"; c.lineWidth = 1;
        c.strokeRect(x + offX, y, colW, rowH);
      }
    }
  } else {
    // Ruins / dungeon / cave / altar / shrine: weathered cracked flagstones + moss seams
    for (let y = 0; y < S; y += 24) {
      const offX = ((y / 24) % 2) * 16;
      for (let x = -16; x < S + 16; x += 32) {
        c.strokeStyle = "rgba(38, 32, 26, 0.28)"; c.lineWidth = 1.1;
        c.strokeRect(x + offX, y, 32, 24);
      }
    }
    for (let i = 0; i < 8; i++) {
      c.fillStyle = "rgba(86, 118, 66, 0.22)";
      c.beginPath(); c.ellipse(rnd() * S, rnd() * S, 4, 2.5, rnd() * 2, 0, Math.PI * 2); c.fill();
    }
  }

  const pat = ctx.createPattern(off, "repeat");
  patternCache[k] = pat || BIOME_STYLE[k].fill;
  return patternCache[k];
}

// --- Detail Map Builder ---
export function buildSubmap(info, level = 1) {
  let tpl = info.style.tpl;
  if (/\b(village|town|vale|hamlet|outpost|keep|castle|stead|crossing)\b/i.test(info.name)) tpl = "village";
  else if (/\b(barrow|crypt|tomb|cavern|delve|dungeon|ruin|watchtower|vault)\b/i.test(info.name)) tpl = "dungeon";

  const cols = tpl === "dungeon" ? 26 : (tpl === "village" ? 22 : 20);
  const rows = tpl === "dungeon" ? 18 : (tpl === "village" ? 16 : 14);
  let terrain = {};
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      terrain[tKey(x, y)] = (x === 0 || x === cols - 1 || y === 0 || y === rows - 1) ? "border" : "neutral";
    }
  }

  const midY = Math.floor(rows / 2);
  let player = { x: 2, y: midY };
  let escapeHex = { x: 1, y: midY };
  let stairsHex = null;
  let pois = [];
  let fogEnabled = tpl !== "village";
  let visionRadius = tpl === "dungeon" ? 5 : 4;

  const arch = info.archetype || (tpl === "village" ? "village" : "cave");

  if (arch === "sacred") {
    // Bright, torch-free compact sanctum ring (no fog, no physical loot drops)
    fogEnabled = false;
    terrain = {};
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const dCenter = Math.hypot(x - 12, y - midY);
        terrain[tKey(x, y)] = dCenter > 7.5 ? "border" : (Math.abs(dCenter - 5.2) < 0.65 ? "high" : "neutral");
      }
    }
    terrain[tKey(2, midY)] = "neutral";
    player = { x: 3, y: midY };
    escapeHex = { x: 2, y: midY };
    stairsHex = null;
    pois = [
      { id: "sacred_altar", x: 12, y: midY, name: "Sanctum Rite Altar", kind: "sacred_altar", icon: "✨" },
      { id: "sacred_warden", x: 10, y: midY - 2, name: "Sanctum Warden", kind: "npc", role: "warden", icon: "🕯️" }
    ];
  } else if (arch === "ruin") {
    // Single-level cemetery/crypt floorplan (undead chase, broken/locked/hidden inspections, mundane loot only)
    fogEnabled = true;
    visionRadius = 5;
    for (let y = 1; y < rows - 1; y++) for (let x = 1; x < cols - 1; x++) terrain[tKey(x, y)] = "blocking";
    const carveR = (x, y, t = "neutral") => { if (x > 0 && x < cols - 1 && y > 0 && y < rows - 1) terrain[tKey(x, y)] = t; };
    const crypts = [
      { cx: 3, cy: midY, rx: 1, ry: 2 },
      { cx: 9, cy: 5, rx: 2, ry: 2 },
      { cx: 9, cy: 12, rx: 2, ry: 2 },
      { cx: 16, cy: midY, rx: 3, ry: 2 },
      { cx: 21, cy: 8, rx: 2, ry: 2 }
    ];
    crypts.forEach((rm) => {
      for (let y = rm.cy - rm.ry; y <= rm.cy + rm.ry; y++) for (let x = rm.cx - rm.rx; x <= rm.cx + rm.rx; x++) carveR(x, y);
    });
    const linkR = (a, b) => {
      let x = a.cx, y = a.cy;
      while (x !== b.cx) { carveR(x, y); x += (b.cx > x ? 1 : -1); }
      while (y !== b.cy) { carveR(x, y); y += (b.cy > y ? 1 : -1); }
    };
    linkR(crypts[0], crypts[1]); linkR(crypts[0], crypts[2]);
    linkR(crypts[1], crypts[3]); linkR(crypts[2], crypts[3]); linkR(crypts[3], crypts[4]);
    carveR(2, midY);
    player = { x: 3, y: midY };
    escapeHex = { x: 2, y: midY };
    stairsHex = null; // Strictly 1-level floorplan
    pois = [
      { id: "ruin_s1", x: 9, y: 4, name: "Broken Coffin", kind: "ruin_inspect", icon: "⚰️" },
      { id: "ruin_s2", x: 9, y: 13, name: "Sealed Crypt Niche", kind: "ruin_inspect", icon: "🏛️" },
      { id: "ruin_s3", x: 17, y: midY - 1, name: "Cracked Vault Wall", kind: "ruin_inspect", icon: "🧱" },
      { id: "ruin_s4", x: 21, y: 8, name: "Hidden Ossuary", kind: "ruin_inspect", icon: "💀" }
    ];
  } else if (arch === "castle" || arch === "royal_castle") {
    // Ascending castle/keep floors (full visibility, no fog, named Lord + 1:1 Rasputin Court Wizard)
    fogEnabled = false;
    terrain = {};
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        terrain[tKey(x, y)] = (x <= 1 || x >= cols - 2 || y <= 1 || y >= rows - 2) ? "border" : "neutral";
      }
    }
    terrain[tKey(1, midY)] = "neutral";
    player = { x: 3, y: midY };
    escapeHex = { x: 2, y: midY };
    const maxFloor = 2;
    stairsHex = level < maxFloor ? { x: cols - 4, y: midY } : null;
    if (stairsHex) terrain[tKey(stairsHex.x, stairsHex.y)] = "high";
    pois = [
      { id: `lord_${level}`, x: 12, y: midY - 2, name: `${info.lordName} (Lord)`, kind: "npc", role: "lord", icon: "👑" },
      { id: `wiz_${level}`, x: 15, y: midY + 2, name: `${info.wizardName} (Court Wizard)`, kind: "npc", role: "wizard", icon: "🧙" },
      { id: `knight_${level}`, x: 8, y: midY + 1, name: "Realm Knight", kind: "npc", role: "guard", icon: "🛡️" },
      { id: `steward_${level}`, x: 11, y: midY + 3, name: "Royal Steward", kind: "npc", icon: "📜" }
    ];
  } else if (arch === "watchtower") {
    fogEnabled = false;
    // Compact 8x8 tower footprint centered inside the submap, 3 ascending floors
    const x0 = Math.floor((cols - 8) / 2);
    const x1 = x0 + 7;
    const y0 = Math.floor((rows - 8) / 2);
    const y1 = y0 + 7;
    const tMidY = y0 + 4;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        terrain[tKey(x, y)] = (x >= x0 && x <= x1 && y >= y0 && y <= y1) ? "neutral" : "border";
      }
    }
    escapeHex = { x: x0, y: tMidY };
    player = { x: x0 + 1, y: tMidY };
    stairsHex = level < 3 ? { x: x1, y: tMidY } : null;
    if (stairsHex) terrain[tKey(stairsHex.x, stairsHex.y)] = "high";
    if (level === 1) {
      pois = [
        { id: "wt_cmd_1", x: x0 + 4, y: y0 + 2, name: "Tower Captain", kind: "npc", role: "guard", icon: "🗼" },
        { id: "wt_grd_1", x: x0 + 3, y: y0 + 6, name: "Sentry", kind: "npc", role: "guard", icon: "🛡️" }
      ];
    } else if (level === 2) {
      pois = [
        { id: "wt_grd_2", x: x0 + 4, y: y0 + 2, name: "Barracks Sentry", kind: "npc", role: "guard", icon: "🛡️" },
        { id: "wt_chest_2", x: x0 + 4, y: y0 + 6, name: "Supply Chest", kind: "chest", icon: "🧰" }
      ];
    } else {
      pois = [
        { id: "wt_look_3", x: x0 + 4, y: y0 + 2, name: "Tower Lookout", kind: "npc", role: "guard", icon: "👁️" },
        { id: "wt_braz_3", x: x0 + 4, y: y0 + 5, name: "Signal Brazier", kind: "shrine", icon: "🔥" }
      ];
    }
  } else if (arch === "inn") {
    fogEnabled = false;
    for (let y = 1; y < rows - 1; y++) for (let x = 1; x < cols - 1; x++) {
      terrain[tKey(x, y)] = (x <= 4 || x >= cols - 5 || y <= 3 || y >= rows - 4) ? "border" : "neutral";
    }
    terrain[tKey(4, midY)] = "neutral";
    player = { x: 6, y: midY };
    escapeHex = { x: 5, y: midY };
    stairsHex = null;
    pois = [
      { id: "inn_keep", x: 12, y: midY - 1, name: "Innkeeper", kind: "building", icon: "🍺" },
      { id: "inn_rec", x: 14, y: midY + 1, name: "Wayfarer", kind: "npc", icon: "👤" }
    ];
  } else if (arch === "camp") {
    fogEnabled = false;
    player = { x: 3, y: midY };
    escapeHex = { x: 2, y: midY };
    stairsHex = null;
    const isSoldiers = (Math.abs((info.q || 0) + (info.r || 0)) % 2) === 0;
    pois = [
      {
        id: "camp_hostile", x: 13, y: midY,
        name: isSoldiers ? "Border Patrol" : "Outlaw Encampment",
        kind: "enemy", icon: isSoldiers ? "⚔️" : "🏴",
        enemies: isSoldiers
          ? [{ name: "Veteran Soldier", hp: 12, ac: 13, atk: 3, dmg: 4, range: 1, role: "melee" }]
          : [{ name: "Outlaw Raider", hp: 10, ac: 11, atk: 3, dmg: 4, range: 1, role: "stalker" }]
      }
    ];
  } else if (arch === "toll") {
    fogEnabled = false;
    player = { x: 3, y: midY };
    escapeHex = { x: 2, y: midY };
    stairsHex = null;
    pois = [
      { id: "toll_op", x: 12, y: midY, name: "Tollmaster (Unofficial)", kind: "toll_npc", icon: "🪙" }
    ];
  } else if (arch === "abbey") {
    fogEnabled = false;
    for (let y = 1; y < rows - 1; y++) for (let x = 1; x < cols - 1; x++) {
      terrain[tKey(x, y)] = (x <= 2 || x >= cols - 3 || y <= 2 || y >= rows - 3) ? "border" : "neutral";
    }
    terrain[tKey(2, midY)] = "neutral";
    player = { x: 4, y: midY };
    escapeHex = { x: 3, y: midY };
    stairsHex = null;
    pois = [
      { id: "abbey_prior", x: 13, y: midY - 1, name: "Cloister Prior", kind: "abbey_npc", icon: "🕯️" },
      { id: "abbey_relic", x: 15, y: midY + 1, name: "Reliquary Pedestal", kind: "abbey_relic", icon: "✝️" }
    ];
  } else if (tpl === "village") {
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        if (x === 1 || x === cols - 2 || y === 1 || y === rows - 2) terrain[tKey(x, y)] = "border";
      }
    }
    terrain[tKey(1, midY)] = "neutral";
    terrain[tKey(2, midY)] = "neutral";
    const isCity = arch === "city";
    const isTown = arch === "town";
    pois = [
      { id: "poi_tavern",   x: 6,  y: 4,    name: "Tavern",        kind: "building", icon: "🍺" },
      { id: "poi_guard",    x: 5,  y: midY - 2, name: "Gate Guard",   kind: "npc", role: "guard", icon: "👤" },
      { id: "poi_scout",    x: 9,  y: 7,    name: "Local Scout",   kind: "npc",      icon: "👤" }
    ];
    if (isTown || isCity) {
      pois.push(
        { id: "poi_smithy",   x: 12, y: 4,    name: "Smithy",        kind: "building", icon: "⚒️" },
        { id: "poi_herbal",   x: 6,  y: 12,   name: "Herbalist",     kind: "building", icon: "🌿" },
        { id: "poi_keep",     x: 17, y: midY, name: "Elder's Hall",  kind: "building", icon: "🏰" },
        { id: "poi_guard_m",  x: 10, y: 10,       name: "Market Guard", kind: "npc", role: "guard", icon: "👤" }
      );
    }
    if (isCity) {
      pois.push(
        { id: "poi_market",   x: 12, y: 11,   name: "Grand Market",  kind: "building", icon: "⛺" },
        { id: "poi_stables",  x: 15, y: 12,   name: "Royal Stables", kind: "building", icon: "🐎" },
        { id: "poi_guard_h",  x: 15, y: midY - 2, name: "City Watch",   kind: "npc", role: "guard", icon: "👤" }
      );
    }
  } else if (tpl === "dungeon") {
    // Deterministic PRNG seeded by overworld coordinates/name + floor level
    const seedStr = `${info.name || "cave"}:${info.q ?? 0},${info.r ?? 0}:L${level}`;
    let seed = 2166136261 >>> 0;
    for (let i = 0; i < seedStr.length; i++) {
      seed ^= seedStr.charCodeAt(i);
      seed = Math.imul(seed, 16777619) >>> 0;
    }
    const rand = () => {
      seed = (seed + 0x6D2B79F5) >>> 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const randInt = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));

    // Shallow caves (2 levels) vs deep delves (3 levels)
    const maxLevels = (Math.abs((info.q ?? 0) * 7 + (info.r ?? 0) * 13) % 3 === 0) ? 3 : 2;

    for (let y = 1; y < rows - 1; y++) for (let x = 1; x < cols - 1; x++) terrain[tKey(x, y)] = "blocking";
    const carve = (x, y, t = "neutral") => { if (x > 0 && x < cols - 1 && y > 0 && y < rows - 1) terrain[tKey(x, y)] = t; };

    const rooms = [
      { cx: 3, cy: randInt(7, 11), rx: 1, ry: 2 },
      { cx: randInt(8, 10), cy: randInt(4, 6), rx: 2, ry: 2 },
      { cx: randInt(8, 10), cy: randInt(12, 14), rx: 2, ry: 2 },
      { cx: randInt(14, 16), cy: randInt(7, 11), rx: 2 + randInt(0, 1), ry: 2 },
      { cx: randInt(19, 21), cy: randInt(4, 7), rx: 2, ry: 2 },
      { cx: randInt(19, 21), cy: randInt(11, 14), rx: 2, ry: 2 }
    ];
    rooms.forEach((rm) => {
      for (let y = rm.cy - rm.ry; y <= rm.cy + rm.ry; y++) {
        for (let x = rm.cx - rm.rx; x <= rm.cx + rm.rx; x++) carve(x, y);
      }
      // Light tactical cover/pillar scatter inside larger rooms
      if (rm.rx >= 2 && rand() < 0.65) {
        const px = rm.cx + (rand() < 0.5 ? -1 : 1);
        const py = rm.cy + (rand() < 0.5 ? -1 : 1);
        if (px !== rm.cx || py !== rm.cy) terrain[tKey(px, py)] = rand() < 0.5 ? "cover" : "blocking";
      }
    });
    const connect = (a, b) => {
      let x = a.cx, y = a.cy;
      while (x !== b.cx) { carve(x, y); x += (b.cx > x ? 1 : -1); }
      while (y !== b.cy) { carve(x, y); y += (b.cy > y ? 1 : -1); }
      carve(x, y);
    };
    connect(rooms[0], rooms[1]); connect(rooms[0], rooms[2]);
    connect(rooms[1], rooms[3]); connect(rooms[2], rooms[3]);
    connect(rooms[3], rooms[4]); connect(rooms[3], rooms[5]);
    if (rand() < 0.7) connect(rooms[4], rooms[5]); // Risk-reward loop

    const ent = rooms[0];
    carve(ent.cx - 1, ent.cy);
    carve(ent.cx, ent.cy);
    player = { x: ent.cx, y: ent.cy };
    escapeHex = { x: ent.cx - 1, y: ent.cy };

    const deepRoom = rooms[5];
    if (level < maxLevels) {
      stairsHex = { x: deepRoom.cx + 1, y: deepRoom.cy };
      carve(stairsHex.x, stairsHex.y, "high");
    } else {
      stairsHex = null;
    }

    pois = [
      { id: `stash_${level}_1`, x: rooms[1].cx, y: Math.max(2, rooms[1].cy - 1), name: "Forgotten Stash", kind: "stash", icon: "📦" },
      { id: `stash_${level}_2`, x: rooms[4].cx, y: rooms[4].cy, name: "Ironbound Coffer", kind: "stash", icon: "📦" },
      { id: `shortcut_${level}`, x: rooms[2].cx, y: rooms[2].cy + 1, name: "Shortcut Gate", kind: "shortcut", icon: "🚪", destX: player.x, destY: player.y }
    ];
    if (level === maxLevels) {
      const bossNames = ["Barrow-Wight Lord", "Hollow Stalker Alpha", "Crypt Revenant", "Pale Broodmother"];
      const bName = bossNames[Math.floor(rand() * bossNames.length)];
      pois.push({
        id: `delve_boss_${level}`,
        x: deepRoom.cx,
        y: deepRoom.cy,
        kind: "enemy",
        isBoss: true,
        name: bName,
        enemies: [
          { name: bName, hp: 16 + level * 2, ac: 13, atk: 3, dmg: 4, range: 1, role: /broodmother|stalker/i.test(bName) ? "beast" : "melee" },
          { name: "Crypt Stalker", hp: 7, ac: 11, atk: 2, dmg: 3, range: 1, role: "stalker" }
        ]
      });
    }
  } else {
    pois = [
      { id: "poi_w1", x: 6, y: 4, name: "Old Waystone", kind: "shrine", icon: "🪨" },
      { id: "poi_w2", x: 11, y: 9, name: "Scout's Camp", kind: "building", icon: "🏕️" },
      { id: "poi_w3", x: 15, y: 5, name: "Hidden Cache", kind: "chest", icon: "📦" }
    ];
    for (let y = 2; y < rows - 2; y++) {
      for (let x = 3; x < cols - 2; x++) {
        if (pois.some((p) => p.x === x && p.y === y)) continue;
        if (Math.abs(x - player.x) <= 1 && Math.abs(y - player.y) <= 1) continue;
        const r = Math.random();
        if (r < 0.035) terrain[tKey(x, y)] = "cover";       // Sparse brown defensive hexes (+2 DEF)
        else if (r < 0.07) terrain[tKey(x, y)] = "high";    // Sparse green offensive hexes (+2 ATK)
        else if (r < 0.105) terrain[tKey(x, y)] = "blocking"; // Light smattering of impassable boulders
      }
    }
  }

  return {
    cols, rows, title: info.name, template: tpl, level,
    biomeKey: info.kind, biomeName: info.style.name,
    fogEnabled, visionRadius, terrain, player, escapeHex, stairsHex, pois, explored: [], wtLayout: arch === "watchtower" ? "8x8_3f" : undefined
  };
}


export function openEncounterRoom(targetHex, opts = {}) {
  const pos = targetHex ? { q: targetHex.q, r: targetHex.r } : (store.atlasState?.playerPos || { q: 0, r: 0 });
  const info = getOverworldHexInfo(pos.q, pos.r);
  const cols = 6, rows = 6;
  const terrain = {};
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const isEdge = x === 0 || y === 0 || x === cols - 1 || y === rows - 1;
      terrain[tKey(x, y)] = isEdge ? "blocking" : "neutral";
    }
  }
  const escapeHex = { x: 0, y: 3 };
  terrain[tKey(escapeHex.x, escapeHex.y)] = "neutral";
  const player = { x: 1, y: 3 };
  terrain[tKey(player.x, player.y)] = "neutral";
  terrain[tKey(3, 2)] = "cover";

  const hasEnemy = opts.hasEnemy !== false;
  const enemy = opts.enemy || {
    name: /mtn|mountain/i.test(info.kind) ? "Ridge War-Hound" : "Cave Stalker",
    role: "beast",
    enemies: [{ name: "Ridge War-Hound", hp: 10, ac: 12, atk: 3, dmg: 4, range: 1, role: "beast" }]
  };

  const pois = [];
  if (hasEnemy) {
    pois.push({
      id: `enc_foe_${Date.now()}`,
      x: 4,
      y: 3,
      kind: "enemy",
      name: enemy.name,
      aggro: true,
      enemies: (enemy.enemies || [{ name: enemy.name, hp: 10, ac: 12, atk: 3, dmg: 4, range: 1, role: enemy.role || "beast" }]).map((e) => ({ ...e }))
    });
  }

  viewState.mode = "explore";
  viewState.inDetailMap = true;
  viewState.landmarkHex = { q: pos.q, r: pos.r };
  viewState.entryFromHex = opts.fromHex ? { q: opts.fromHex.q, r: opts.fromHex.r } : null;
  viewState.cols = cols;
  viewState.rows = rows;
  viewState.submapKey = `enc:${pos.q},${pos.r}:${Date.now()}`;
  viewState.submapTitle = opts.title || `${info.name} — Tight Pocket`;
  viewState.submapTemplate = "encounter_room";
  viewState.submapLevel = 1;
  viewState.biomeKey = info.kind;
  viewState.biomeName = info.style?.name || "Cave Pocket";
  viewState.fogEnabled = true;
  viewState.visionRadius = viewState.delveLit ? 6 : 3;
  viewState.terrain = terrain;
  viewState.player = player;
  viewState.escapeHex = escapeHex;
  viewState.stairsHex = null;
  viewState.pois = pois;
  viewState.explored = new Set();
  viewState.pan = { x: 0, y: 0 };
  store.encounterLocked = false;
  store.encounterHexKey = null;

  revealDetailAroundPlayer();
  updateCameraTarget(true);
}


function ensureStandardTownBuildings(saved, info) {
  if (!saved || !saved.terrain) return;
  if (saved.isCastle || saved.template === "castle") return;
  if (saved.template !== "village" && saved.template !== "town" && saved.template !== "city") return;

  const title = String(saved.title || info?.name || "");
  // Keep Aldervale's custom 30x22 layout and Roadside Inns untouched
  if (/aldervale/i.test(title) || /\binn\b/i.test(title)) return;
  if ((saved.standardBuildingsVersion || 0) >= 2) return;

  const cols = saved.cols || 22;
  const rows = saved.rows || 16;
  const midY = Math.floor(rows / 2);
  const midX = Math.floor(cols / 2);

  const kindStr = `${saved.template || ""} ${info?.kind || ""} ${info?.archetype || ""} ${title}`.toLowerCase();
  const isCity = saved.template === "city" || /\b(city|capital|citadel)\b/.test(kindStr);
  const isTown = !isCity && (saved.template === "town" || /\btown\b/.test(kindStr));

  if (!Array.isArray(saved.pois)) saved.pois = [];

  const hasVenue = (re) => saved.pois.some((p) => p && p.kind === "building" && re.test(`${p.id || ""} ${p.name || ""}`));

  // Standard building definitions with clean grid positions around the main road & plaza
  const roster = [
    { re: /tavern|inn|ale/i,         id: "poi_tavern",    x: 6,            y: Math.max(3, midY - 4),        name: "Tavern",                 icon: "🍺", tier: "village" },
    { re: /market|general/i,         id: "poi_market",    x: midX - 2,     y: Math.min(rows - 4, midY + 3), name: "General Store",          icon: "⛺", tier: "village" },
    { re: /smith|forge|armory/i,     id: "poi_smithy",    x: midX + 2,     y: Math.max(3, midY - 4),        name: "Smithy",                 icon: "⚒️", tier: "village" },
    { re: /herb|apothecar/i,         id: "poi_herbal",    x: 6,            y: Math.min(rows - 4, midY + 4), name: "Herbalist",              icon: "🌿", tier: "village" },
    { re: /elder|hall|keep/i,        id: "poi_keep",      x: cols - 5,     y: midY,                         name: "Elder's Hall",           icon: "🏛️", tier: "village" },

    { re: /stable|livery/i,          id: "poi_stables",   x: cols - 7,     y: Math.min(rows - 4, midY + 4), name: "Stables",                icon: "🐎", tier: "town" },
    { re: /chapel|temple|shrine/i,   id: "poi_chapel",    x: midX + 2,     y: Math.min(rows - 4, midY + 4), name: "Chapel of the Dawn",     icon: "⛪", tier: "town" },
    { re: /fletcher|leather|bow/i,   id: "poi_fletcher",  x: midX - 2,     y: Math.max(3, midY - 4),        name: "Fletcher & Leatherworks",icon: "🏹", tier: "town" },

    { re: /arcane|emporium|mage|wandwright|wand\s*shop/i, id: "poi_arcane",    x: cols - 7,     y: Math.max(3, midY - 4),        name: "Wandwright & Arcane", icon: "🪄", tier: "village" },
    { re: /jewel|curio/i,            id: "poi_jeweler",   x: midX + 5,     y: Math.min(rows - 4, midY + 3), name: "Jeweler & Curios",       icon: "💎", tier: "city" },
    { re: /guild|mercenary/i,        id: "poi_guildhall", x: midX - 5,     y: Math.max(3, midY - 3),        name: "Mercenary Guildhall",    icon: "⚔️", tier: "city" },
    { re: /scribe|cartograph/i,      id: "poi_scribe",    x: cols - 5,     y: Math.max(3, midY - 3),        name: "Scribe & Cartographer",  icon: "📜", tier: "city" }
  ];

  const allowedTiers = isCity
    ? new Set(["village", "town", "city"])
    : (isTown ? new Set(["village", "town"]) : new Set(["village"]));

  const taken = new Set(saved.pois.map((p) => tKey(p.x, p.y)));
  if (saved.escapeHex) taken.add(tKey(saved.escapeHex.x, saved.escapeHex.y));
  if (saved.player) taken.add(tKey(saved.player.x, saved.player.y));

  let addedAny = false;
  for (const b of roster) {
    if (!allowedTiers.has(b.tier)) continue;
    if (hasVenue(b.re)) continue;

    let bx = Math.max(3, Math.min(cols - 4, b.x));
    let by = Math.max(3, Math.min(rows - 4, b.y));
    if (taken.has(tKey(bx, by))) {
      // Nudge to a nearby free tile if occupied
      for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[2,0],[-2,0]]) {
        const nx = Math.max(3, Math.min(cols - 4, bx + dx));
        const ny = Math.max(3, Math.min(rows - 4, by + dy));
        if (!taken.has(tKey(nx, ny))) { bx = nx; by = ny; break; }
      }
    }
    taken.add(tKey(bx, by));
    saved.pois.push({ id: b.id, x: bx, y: by, name: b.name, kind: "building", icon: b.icon });
    addedAny = true;
  }

  saved.standardBuildingsVersion = 2;
  // Re-run decorateTownSubmap so new buildings get cobblestone paths and roof hexes
  if (addedAny) saved.townVisualVersion = 0;
}

function decorateTownSubmap(saved) {
  if (!saved || !saved.terrain) return;
  if (saved.template !== "village" && saved.template !== "town") return;
  const isAldervale = /aldervale/i.test(String(saved.title || ""));
  const titleStr = String(saved.title || "");
  saved.settlementTier = (saved.template === "city" || /\b(city|citadel|capital|metropolis)\b/i.test(titleStr))
    ? "city"
    : (isAldervale || saved.template === "town" || /\b(town|burg|haven|port|keep|crossing|vale)\b/i.test(titleStr) ? "town" : "village");
  const targetVer = isAldervale ? 3 : 2;
  if (saved.townVisualVersion === targetVer) return;

  if (isAldervale) {
    saved.cols = 30;
    saved.rows = 22;
    saved.terrain = {};
    const midY = Math.floor(saved.rows / 2); // 11
    saved.escapeHex = { x: 1, y: midY };
    if (!saved.player || saved.player.x < 2 || saved.player.x > 26 || saved.player.y < 2 || saved.player.y > 19) {
      saved.player = { x: 3, y: midY };
    }

    // Preserve any non-building NPCs/contracts, replace buildings with full 12-venue RPG town layout
    const nonBuildings = (saved.pois || []).filter((p) => p && p.kind !== "building");
    const aldervaleBuildings = [
      // North Row (y = 5, roofs behind at y = 4)
      { id: "poi_tavern",    x: 5,  y: 5,  name: "Hearth & Ale Tavern",     kind: "building", icon: "🍺" },
      { id: "poi_smithy",    x: 11, y: 5,  name: "Ironforge Smithy",        kind: "building", icon: "⚒️" },
      { id: "poi_fletcher",  x: 17, y: 5,  name: "Fletcher & Leatherworks", kind: "building", icon: "🏹" },
      { id: "poi_guildhall", x: 23, y: 5,  name: "Mercenary Guildhall",     kind: "building", icon: "⚔️" },
      // Central Plaza & East Civic Quarter
      { id: "poi_market",    x: 13, y: 10, name: "Frontier General Store",  kind: "building", icon: "⛺" },
      { id: "poi_scribe",    x: 20, y: 9,  name: "Scribe & Cartographer",   kind: "building", icon: "📜" },
      { id: "poi_keep",      x: 25, y: 11, name: "Elder's Hall",            kind: "building", icon: "🏛️" },
      // South Row (y = 16, roofs behind at y = 17)
      { id: "poi_herbal",    x: 5,  y: 16, name: "Herbalist & Apothecary",  kind: "building", icon: "🌿" },
      { id: "poi_arcane",    x: 10, y: 16, name: "Wandwright & Arcane",     kind: "building", icon: "🪄" },
      { id: "poi_chapel",    x: 15, y: 16, name: "Chapel of the Dawn",      kind: "building", icon: "⛪" },
      { id: "poi_jeweler",   x: 20, y: 16, name: "Jeweler & Curios",        kind: "building", icon: "💎" },
      { id: "poi_stables",   x: 24, y: 16, name: "Aldervale Stables",       kind: "building", icon: "🐎" }
    ];

    // Keep guards & scouts on clean road/plaza spots
    const npcSpots = {
      poi_guard:   { x: 4,  y: 10 },
      poi_guard_m: { x: 12, y: 12 },
      poi_guard_h: { x: 23, y: 10 },
      poi_scout:   { x: 9,  y: 10 }
    };
    nonBuildings.forEach((n) => {
      if (npcSpots[n.id]) {
        n.x = npcSpots[n.id].x;
        n.y = npcSpots[n.id].y;
      }
    });
    saved.pois = [...aldervaleBuildings, ...nonBuildings];
  }

  const cols = saved.cols || 22;
  const rows = saved.rows || 16;
  const midY = Math.floor(rows / 2);
  const t = saved.terrain;

  const keepOpen = new Set();
  if (saved.player) keepOpen.add(tKey(saved.player.x, saved.player.y));
  if (saved.escapeHex) keepOpen.add(tKey(saved.escapeHex.x, saved.escapeHex.y));
  if (saved.stairsHex) keepOpen.add(tKey(saved.stairsHex.x, saved.stairsHex.y));
  (saved.pois || []).forEach((p) => { if (p) keepOpen.add(tKey(p.x, p.y)); });

  // 1. Meadow grass interior + timber palisade perimeter
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const k = tKey(x, y);
      const cur = t[k] || "neutral";
      const isPerim = x === 0 || x === cols - 1 || y === 0 || y === rows - 1;
      if (isPerim || cur === "border") {
        t[k] = keepOpen.has(k) ? "road" : "palisade";
      } else if (cur === "neutral" || isAldervale) {
        t[k] = "grass";
      }
    }
  }

  const setWalk = (x, y, kind) => {
    if (x <= 0 || x >= cols - 1 || y <= 0 || y >= rows - 1) return;
    const k = tKey(x, y);
    if (t[k] === "palisade" && !keepOpen.has(k)) return;
    t[k] = kind;
  };

  // 2. Main cobblestone boulevard from West Gate to Elder's Hall
  for (let x = 1; x <= cols - 4; x++) setWalk(x, midY, "road");
  if (saved.escapeHex) setWalk(saved.escapeHex.x, saved.escapeHex.y, "road");

  // 3. Central Market Plaza
  const plazaCx = Math.floor(cols / 2);
  for (let y = midY - 1; y <= midY + 2; y++) {
    for (let x = plazaCx - 3; x <= plazaCx + 2; x++) {
      setWalk(x, y, "plaza");
    }
  }

  // 4. Branching cobblestone streets to every building POI
  const buildings = (saved.pois || []).filter((p) => p && p.kind === "building");
  for (const b of buildings) {
    let cx = b.x, cy = b.y;
    setWalk(cx, cy, "road");
    while (cy !== midY) {
      cy += cy < midY ? 1 : -1;
      setWalk(cx, cy, "road");
    }
    const stepX = cx < plazaCx ? 1 : -1;
    while (cx !== plazaCx && cx > 1 && cx < cols - 2) {
      setWalk(cx, midY, "road");
      cx += stepX;
    }
  }

  // 5. Central stone well in the plaza
  const wellSpot = { x: plazaCx, y: midY + 1 };
  if (!keepOpen.has(tKey(wellSpot.x, wellSpot.y))) {
    t[tKey(wellSpot.x, wellSpot.y)] = "water_well";
  }

  // Place a clickable Plaza Noticeboard beside the stone well
  if (!(saved.pois || []).some((p) => p && p.id === "poi_noticeboard")) {
    const nbSpot = { x: Math.max(2, wellSpot.x - 1), y: wellSpot.y };
    if (!keepOpen.has(tKey(nbSpot.x, nbSpot.y))) {
      saved.pois = saved.pois || [];
      saved.pois.push({
        id: "poi_noticeboard",
        x: nbSpot.x,
        y: nbSpot.y,
        name: "Town Noticeboard",
        kind: "noticeboard",
        icon: "📌"
      });
      keepOpen.add(tKey(nbSpot.x, nbSpot.y));
    }
  }

  // 6. Multi-hex roof footprints & stable corral fences
  const tryStamp = (x, y, kind) => {
    if (x <= 1 || x >= cols - 2 || y <= 1 || y >= rows - 2) return;
    const k = tKey(x, y);
    if (keepOpen.has(k)) return;
    if (t[k] === "road" || t[k] === "plaza" || t[k] === "palisade" || t[k] === "water_well") return;
    t[k] = kind;
  };

  for (const b of buildings) {
    const id = String(b.id || "").toLowerCase();
    const nm = String(b.name || "").toLowerCase();
    if (id.includes("market") || nm.includes("market") || nm.includes("general store")) {
      for (const [dx, dy] of [[-1,0],[1,0],[0,-1],[0,1]]) setWalk(b.x + dx, b.y + dy, "plaza");
      continue;
    }
    if (id.includes("stables") || nm.includes("stable")) {
      tryStamp(b.x, b.y + 1, "roof");
      tryStamp(b.x + 1, b.y + 1, "roof");
      tryStamp(b.x + 1, b.y, "fence");
      tryStamp(b.x + 2, b.y, "fence");
      tryStamp(b.x + 2, b.y + 1, "fence");
      continue;
    }
    if (id.includes("keep") || nm.includes("elder") || nm.includes("hall")) {
      tryStamp(b.x + 1, b.y - 1, "roof");
      tryStamp(b.x + 1, b.y, "roof");
      tryStamp(b.x + 1, b.y + 1, "roof");
      tryStamp(b.x + 2, b.y - 1, "roof");
      tryStamp(b.x + 2, b.y, "roof");
      tryStamp(b.x + 2, b.y + 1, "roof");
      continue;
    }
    const awayY = b.y < midY ? -1 : 1;
    tryStamp(b.x, b.y + awayY, "roof");
    tryStamp(b.x - 1, b.y + awayY, "roof");
    tryStamp(b.x + 1, b.y + awayY, "roof");
  }

  saved.townVisualVersion = targetVer;
}


const TOWN_ROAMING_NPCS = [
  { id: "npc_crier",      name: "Bram, Town Crier",            role: "herald",     icon: "📣" },
  { id: "npc_urchin",     name: "Pip, Street Urchin",          role: "informant",  icon: "🧢" },
  { id: "npc_bard",       name: "Maren, Wandering Bard",       role: "bard",       icon: "🪕" },
  { id: "npc_gambler",    name: "Sly Vex, Dice Hustler",       role: "gambler",    icon: "🎲" },
  { id: "npc_fence",      name: "Dara, Hooded Fence",          role: "fence",      icon: "🗡️" },
  { id: "npc_veteran",    name: "Old Corvus, Retired Veteran", role: "trainer",    icon: "🛡️" },
  { id: "npc_appraiser",  name: "Sera, Relic Appraiser",       role: "appraiser",  icon: "🔎" },
  { id: "npc_pilgrim",    name: "Tamsin, Road Pilgrim",        role: "pilgrim",    icon: "🕯️" },
  { id: "npc_sellsword",  name: "Fenn, Off-Duty Sellsword",    role: "mercenary",  icon: "⚔️" },
  { id: "npc_caravan",    name: "Orin, Caravan Driver",        role: "merchant",   icon: "🛞" },
  { id: "npc_bounty",     name: "Gideon, Bounty Hunter",       role: "questgiver", icon: "📜" },
  { id: "npc_tinker",     name: "Nora, Traveling Tinker",      role: "tinker",     icon: "🎒" }
];

function scatterTownNpcs(saved) {
  if (!saved || !saved.terrain) return;
  if (saved.template !== "village" && saved.template !== "town") return;

  const cols = saved.cols || 22;
  const rows = saved.rows || 16;
  const t = saved.terrain;
  const esc = saved.escapeHex || { x: 1, y: Math.floor(rows / 2) };
  const pl = saved.player || { x: 3, y: Math.floor(rows / 2) };

  // Keep buildings & permanent NPCs (guards, scout, quest NPCs), refresh roaming townsfolk each visit
  const basePois = (saved.pois || []).filter((p) => p && !p.roamingTownNpc && !p.visitingCaravan);

  // Pick 6 random townsfolk for this visit
  const pool = [...TOWN_ROAMING_NPCS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const count = cols >= 26 ? 7 : 5;
  const visitors = pool.slice(0, count).map((n) => ({
    ...n,
    kind: "npc",
    roamingTownNpc: true,
    x: pl.x,
    y: pl.y
  }));

  saved.pois = [...basePois, ...visitors];

  // Collect reserved hexes (buildings, player, exit, stairs)
  const reserved = new Set();
  reserved.add(tKey(pl.x, pl.y));
  reserved.add(tKey(esc.x, esc.y));
  if (saved.stairsHex) reserved.add(tKey(saved.stairsHex.x, saved.stairsHex.y));
  saved.pois.forEach((p) => {
    if (p && p.kind !== "npc") reserved.add(tKey(p.x, p.y));
  });

  // Build candidate walkable spots well clear of the exit gate (preferring streets & plaza)
  const primeSpots = [];
  const lawnSpots = [];
  for (let y = 2; y < rows - 2; y++) {
    for (let x = 2; x < cols - 2; x++) {
      const k = tKey(x, y);
      if (reserved.has(k)) continue;
      if (Math.hypot(x - esc.x, y - esc.y) < 4) continue;
      const cell = t[k] || "neutral";
      if (cell === "road" || cell === "plaza") primeSpots.push({ x, y });
      else if (cell === "grass" || cell === "neutral") lawnSpots.push({ x, y });
    }
  }

  const shuffle = (arr) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };
  shuffle(primeSpots);
  shuffle(lawnSpots);

  // Place every NPC (guards, scouts, and roaming townsfolk) in a fresh random spot
  const used = new Set(reserved);
  const pickSpot = (preferPrime = true) => {
    const lists = preferPrime ? [primeSpots, lawnSpots] : [lawnSpots, primeSpots];
    for (const list of lists) {
      while (list.length) {
        const s = list.pop();
        const k = tKey(s.x, s.y);
        if (!used.has(k)) {
          used.add(k);
          return s;
        }
      }
    }
    return null;
  };

  // ~25% chance on each town visit to park a Visiting Merchant Caravan in the Market Plaza
  saved.caravanSeed = 0;
  if (Math.random() < 0.25) {
    const plazaSpots = [];
    for (let y = 2; y < rows - 2; y++) {
      for (let x = 2; x < cols - 2; x++) {
        const k = tKey(x, y);
        if (!used.has(k) && t[k] === "plaza") plazaSpots.push({ x, y });
      }
    }
    const cSpot = plazaSpots.length
      ? plazaSpots[Math.floor(Math.random() * plazaSpots.length)]
      : pickSpot(true);
    if (cSpot) {
      used.add(tKey(cSpot.x, cSpot.y));
      saved.caravanSeed = Math.floor(Math.random() * 1e9) + 1;
      saved.pois.push({
        id: "poi_caravan",
        x: cSpot.x,
        y: cSpot.y,
        name: "Visiting Merchant Caravan",
        kind: "building",
        icon: "🚐",
        visitingCaravan: true,
        caravanSeed: saved.caravanSeed
      });
    }
  }

  saved.pois.forEach((p) => {
    if (!p || p.kind !== "npc") return;
    const isLawnType = p.role === "pilgrim" || p.role === "trainer" || p.role === "tinker";
    const spot = pickSpot(!isLawnType || Math.random() < 0.65);
    if (spot) {
      p.x = spot.x;
      p.y = spot.y;
    }
  });
}

export function openDetailMap(level = 1, targetHex = null, fromHex = null) {
  const pos = targetHex ? { q: targetHex.q, r: targetHex.r } : (store.atlasState.playerPos || { q: 0, r: 0 });
  const info = getOverworldHexInfo(pos.q, pos.r);
  const subKey = `${pos.q},${pos.r}:L${level}`;
  if (!store.atlasState.submaps) store.atlasState.submaps = {};
  let saved = store.atlasState.submaps[subKey];
  if (!saved || !saved.cols) {
    saved = buildSubmap(info, level);
    store.atlasState.submaps[subKey] = saved;
  }

  viewState.mode = "explore";
  viewState.inDetailMap = true;
  viewState.landmarkHex = { q: pos.q, r: pos.r };
  if (fromHex && axialDist(pos, fromHex) === 1) {
    viewState.entryFromHex = { q: fromHex.q, r: fromHex.r };
  } else if (level === 1 && (!viewState.entryFromHex || axialDist(pos, viewState.entryFromHex) !== 1)) {
    viewState.entryFromHex = null;
  }

  ensureStandardTownBuildings(saved, info);
  decorateTownSubmap(saved);
  scatterTownNpcs(saved);
  viewState.cols = saved.cols; viewState.rows = saved.rows;
  viewState.settlementTier = saved.settlementTier || "town";
  viewState.submapKey = subKey; viewState.submapTitle = saved.title;
  viewState.submapTemplate = saved.template; viewState.submapLevel = saved.level;
  viewState.biomeKey = saved.biomeKey; viewState.biomeName = saved.biomeName;
  viewState.fogEnabled = saved.fogEnabled; viewState.visionRadius = saved.visionRadius;
  if (level === 1 && fromHex) viewState.delveLit = false;
  viewState.terrain = saved.terrain; viewState.player = { ...saved.player };
  if ((saved.template === "village" || saved.template === "town") && Array.isArray(saved.pois)) {
    saved.pois = saved.pois.filter((p) => p && (p.kind !== "enemy" || p.contractId));
    const midY = Math.floor((saved.rows || 16) / 2);
    const guardRoster = [
      { id: "poi_guard",   x: 5,  y: midY - 2, name: "Gate Guard",   kind: "npc", role: "guard", icon: "👤" },
      { id: "poi_guard_m", x: 10, y: 10,       name: "Market Guard", kind: "npc", role: "guard", icon: "👤" },
      { id: "poi_guard_h", x: 15, y: midY - 2, name: "Hall Guard",   kind: "npc", role: "guard", icon: "👤" }
    ];
    for (const g of guardRoster) {
      const existing = saved.pois.find((p) => p.id === g.id);
      if (existing) {
        existing.role = "guard";
        if (g.id === "poi_guard" && existing.x <= 4 && existing.y === midY) {
          existing.x = g.x; existing.y = g.y;
        }
      } else {
        saved.pois.push({ ...g });
      }
    }
    const isAldervale = (pos && pos.q === 0 && pos.r === 0) || /aldervale/i.test(String(saved.title || info?.name || ""));
    if (isAldervale) {
      const vCandidates = [
        { x: 2, y: midY + 1 },
        { x: 2, y: midY - 1 },
        { x: 3, y: midY }
      ];
      const vSpot = vCandidates.find((pt) => !saved.pois.some((p) => p.id !== "poi_verna" && p.x === pt.x && p.y === pt.y)) || vCandidates[0];
      if (saved.terrain) {
        saved.terrain[tKey(2, midY)] = "neutral";
        saved.terrain[tKey(vSpot.x, vSpot.y)] = "neutral";
      }
      const existingVerna = saved.pois.find((p) => p.id === "poi_verna" || /mother verna/i.test(String(p.name || "")));
      if (existingVerna) {
        existingVerna.id = "poi_verna";
        existingVerna.name = "Mother Verna";
        existingVerna.kind = "npc";
        existingVerna.role = "healer";
        existingVerna.icon = "🕊️";
        existingVerna.noRecruit = true;
        existingVerna.x = vSpot.x;
        existingVerna.y = vSpot.y;
      } else {
        saved.pois.push({ id: "poi_verna", x: vSpot.x, y: vSpot.y, name: "Mother Verna", kind: "npc", role: "healer", icon: "🕊️", noRecruit: true });
      }
      const existingKeep = saved.pois.find((p) => p.id === "poi_keep" || /elder'?s?\s*hall/i.test(String(p.name || "")));
      if (!existingKeep) {
        const kCandidates = [
          { x: 17, y: midY },
          { x: 16, y: midY },
          { x: 17, y: midY - 1 },
          { x: 17, y: midY + 1 },
        ];
        const kSpot = kCandidates.find((pt) => !saved.pois.some((p) => p.x === pt.x && p.y === pt.y)) || kCandidates[0];
        if (saved.terrain) saved.terrain[tKey(kSpot.x, kSpot.y)] = "neutral";
        saved.pois.push({ id: "poi_keep", x: kSpot.x, y: kSpot.y, name: "Elder's Hall", kind: "building", icon: "🏰" });
      }
    }
  }
  viewState.escapeHex = { ...saved.escapeHex }; viewState.stairsHex = saved.stairsHex ? { ...saved.stairsHex } : null;
  seedCastleInterior(saved, info);
  viewState.isCastle = Boolean(saved.isCastle);
  viewState.isRoyalCastle = Boolean(saved.isRoyalCastle);
  viewState.castleLord = saved.castleLord || null;
  if (saved.isCastle) {
    viewState.fogEnabled = false;
    viewState.settlementTier = saved.settlementTier || "castle";
    viewState.terrain = saved.terrain;
    viewState.escapeHex = saved.escapeHex ? { ...saved.escapeHex } : viewState.escapeHex;
    viewState.stairsHex = saved.stairsHex ? { ...saved.stairsHex } : null;
    viewState.player = { ...saved.player };
  }
  seedUnderworldEnemies(saved, info, pos);
  seedChapterBossInSubmap(saved, info, pos);
  seedActiveQuestObjectives(saved, info, pos);
  viewState.pois = saved.pois || [];
  viewState.explored = new Set(saved.explored || []);
  viewState.pan = { x: 0, y: 0 };

  revealDetailAroundPlayer();
  persistSubmap();
  updateCameraTarget(true);
}

function cubeRound(qf, rf, sf) {
  let rq = Math.round(qf), rr = Math.round(rf), rs = Math.round(sf);
  const qd = Math.abs(rq - qf), rd = Math.abs(rr - rf), sd = Math.abs(rs - sf);
  if (qd > rd && qd > sd) rq = -rr - rs;
  else if (rd > sd) rr = -rq - rs;
  else rs = -rq - rr;
  return { q: rq, r: rr, s: rs };
}

function cubeToOddr(q, r) {
  return { x: q + ((r - (r & 1)) >> 1), y: r };
}

export function hasLineOfSight(from, to) {
  if (!from || !to) return false;
  if (from.x === to.x && from.y === to.y) return true;
  const n = distDet(from, to);
  if (n <= 1) return true;

  const a = oddrToCube(from.x, from.y);
  const b = oddrToCube(to.x, to.y);

  // Cast two slightly nudged rays to prevent hex-edge grazing artifacts
  const castRay = (eps) => {
    const aq = a.q + eps, ar = a.r + eps * 2, as = a.s - eps * 3;
    const bq = b.q + eps, br = b.r + eps * 2, bs = b.s - eps * 3;
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const c = cubeRound(aq + (bq - aq) * t, ar + (br - ar) * t, as + (bs - as) * t);
      const p = cubeToOddr(c.q, c.r);
      if (isBlocked(p.x, p.y)) return false;
    }
    return true;
  };
  return castRay(1e-6) || castRay(-1e-6);
}

export function revealDetailAroundPlayer() {
  viewState.visible = new Set();
  if (!viewState.fogEnabled) return;
  const isCave = viewState.submapTemplate === "dungeon";
  const wx = isCave ? null : getWeatherEffects(viewState);
  const rad = isCave ? (viewState.delveLit ? 6 : 2) : Math.max(3, (viewState.visionRadius || 5) + (wx?.submapVisionDelta || 0));
  for (let y = 0; y < viewState.rows; y++) {
    for (let x = 0; x < viewState.cols; x++) {
      const target = { x, y };
      if (distDet(viewState.player, target) <= rad && hasLineOfSight(viewState.player, target)) {
        const k = tKey(x, y);
        viewState.visible.add(k);
        viewState.explored.add(k);
      }
    }
  }
}

export function persistSubmap() {
  if (!viewState.inDetailMap || !viewState.submapKey) return;
  const _prevSub = store.atlasState.submaps[viewState.submapKey] || {};
  store.atlasState.submaps[viewState.submapKey] = {
    ..._prevSub,
    cols: viewState.cols, rows: viewState.rows,
    title: viewState.submapTitle, template: viewState.submapTemplate, level: viewState.submapLevel,
    biomeKey: viewState.biomeKey, biomeName: viewState.biomeName,
    fogEnabled: viewState.fogEnabled, visionRadius: viewState.visionRadius,
    terrain: viewState.terrain, player: { ...viewState.player },
    escapeHex: { ...viewState.escapeHex }, stairsHex: viewState.stairsHex,
    pois: viewState.pois, explored: Array.from(viewState.explored)
  };
  saveState();
}

export function findExitHexOutside(landmarkHex, preferredHex = null) {
  const lm = landmarkHex || store.atlasState?.playerPos || { q: 0, r: 0 };
  if (preferredHex && axialDist(lm, preferredHex) === 1) {
    const prefInfo = getOverworldHexInfo(preferredHex.q, preferredHex.r);
    if (!prefInfo.isLandmark) return { q: preferredHex.q, r: preferredHex.r };
  }
  const dirs = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
  // Prefer a dry, non-landmark adjacent hex
  for (const [dq, dr] of dirs) {
    const cq = lm.q + dq, cr = lm.r + dr;
    const info = getOverworldHexInfo(cq, cr);
    if (!info.isLandmark && biomeAt(cq, cr) !== "river") return { q: cq, r: cr };
  }
  // Fallback to any non-landmark adjacent hex
  for (const [dq, dr] of dirs) {
    const cq = lm.q + dq, cr = lm.r + dr;
    if (!getOverworldHexInfo(cq, cr).isLandmark) return { q: cq, r: cr };
  }
  return { q: lm.q + 1, r: lm.r };
}

export function exitToOverworld() {
  // castle_l2_down_bound: Level 2 of a castle returns to Level 1, never straight to overworld
  if (
    viewState?.inDetailMap &&
    Number(viewState.submapLevel || 1) >= 2 &&
    (viewState.isCastle || viewState.submapTemplate === "castle" || /\b(castle|keep|citadel|mistwall|redoubt|hold|watchtower)\b/i.test(String(viewState.submapTitle || "")))
  ) {
    if (typeof persistSubmap === "function") persistSubmap();
    if (typeof openDetailMap === "function") openDetailMap(1, viewState.landmarkHex || null, null);
    return null;
  }

  viewState.townWatchAlert = false;
  viewState.delveLit = false;
  persistSubmap();
  const lm = viewState.landmarkHex || store.atlasState?.playerPos || { q: 0, r: 0 };
  const outHex = findExitHexOutside(lm, viewState.entryFromHex);
  store.atlasState.playerPos = { q: outHex.q, r: outHex.r };
  revealOverworldAround(outHex.q, outHex.r, 2);

  // Immediately board a boat or mount a horse if exiting directly onto one
  if (store.character) {
    const tr = store.character.transport || (store.character.transport = {
      mode: "foot", hasBoat: false, hasHorse: false, parkedHorse: null, parkedBoat: null
    });
    const wq = wrapQ(outHex.q), wr = clampR(outHex.r);
    const boats = store.atlasState?.worldBoats || {};
    const boatEntry = Object.entries(boats).find(([, b]) => b && wrapQ(b.q) === wq && b.r === wr);
    const parkedBoatHit = tr.parkedBoat && wrapQ(tr.parkedBoat.q) === wq && tr.parkedBoat.r === wr;

    if (boatEntry || parkedBoatHit) {
      if (tr.mode === "horse") tr.parkedHorse = { q: wq, r: wr };
      tr.mode = "boat";
      tr.hasBoat = true;
      if (boatEntry) delete boats[boatEntry[0]];
      if (parkedBoatHit) tr.parkedBoat = null;
      flashNotice("⛵ Boarded the boat!", 2200);
    } else if (tr.parkedHorse && wrapQ(tr.parkedHorse.q) === wq && tr.parkedHorse.r === wr) {
      tr.mode = "horse";
      tr.hasHorse = true;
      tr.parkedHorse = null;
      flashNotice("🐎 Remounted your horse!", 2200);
    } else {
      const wilds = store.atlasState?.wildMounts || {};
      const wildEntry = Object.entries(wilds).find(([, wh]) => wh && wrapQ(wh.q) === wq && wh.r === wr);
      if (wildEntry && tr.mode !== "horse") {
        tr.mode = "horse";
        tr.hasHorse = true;
        delete wilds[wildEntry[0]];
        flashNotice("🐎 Mounted the horse!", 2200);
      }
    }
  }
  calmOverworldChasers();
  ensureOverworldRoamingEnemies();
  store.activeVenue = null;
  store.activeInterlocutor = null;
  viewState.mode = "overworld";
  viewState.inDetailMap = false;
  viewState.landmarkHex = null;
  viewState.entryFromHex = null;
  viewState.pan = { x: 0, y: 0 };
  updateCameraTarget(true);
  saveState();
  return outHex;
}


export function compassBearing(fromHex, toHex) {
  const dq = shortestDeltaQ(fromHex?.q || 0, toHex?.q || 0);
  const dr = (toHex?.r || 0) - (fromHex?.r || 0);
  const x = Math.sqrt(3) * (dq + dr / 2);
  const y = 1.5 * dr;
  if (Math.hypot(x, y) < 0.001) return "HERE";
  const deg = (Math.atan2(y, x) * 180) / Math.PI;
  const dirs = ["E", "SE", "SW", "W", "NW", "NE"];
  const idx = Math.round(((deg % 360) + 360) % 360 / 60) % 6;
  return dirs[idx];
}

export function offsetHexByDir(fromHex, dir = "NE", dist = 14) {
  const d = Math.max(4, Math.min(28, Math.round(Number(dist) || 14)));
  const fq = fromHex?.q || 0;
  const fr = fromHex?.r || 0;
  const key = String(dir || "NE").trim().toUpperCase();
  let q = fq, r = fr;
  if (key === "E")       { q += d; }
  else if (key === "W")  { q -= d; }
  else if (key === "NE") { q += d; r -= d; }
  else if (key === "NW") { r -= d; }
  else if (key === "SE") { r += d; }
  else if (key === "SW") { q -= d; r += d; }
  else if (key === "N")  { q += Math.floor(d / 2); r -= d; }
  else if (key === "S")  { q -= Math.floor(d / 2); r += d; }
  else                   { q += d; r -= d; }

  // Nudge off deep water if needed
  const nudges = [[0,0],[1,0],[-1,0],[0,1],[0,-1],[1,-1],[-1,1],[2,0],[-2,0]];
  for (const [nq, nr] of nudges) {
    const cq = q + nq, cr = r + nr;
    if (biomeAt(cq, cr) !== "river") return { q: cq, r: cr };
  }
  return { q, r };
}

export function spawnHiddenLandmarkAt(fromHex, dir, dist, name, kind = "ruin") {
  if (!store.atlasState) return null;
  if (!store.atlasState.nodes) store.atlasState.nodes = {};
  const cleanName = String(name || "").trim();
  if (!cleanName) return null;

  // Reuse existing landmark if same name already exists
  const existing = Object.values(store.atlasState.nodes).find(
    (n) => n && n.name && n.name.toLowerCase() === cleanName.toLowerCase()
  );
  if (existing) {
    return { q: existing.q, r: existing.r, name: existing.name, id: existing.id };
  }

  const rawSpot = offsetHexByDir(fromHex || store.atlasState.playerPos || { q: 0, r: 0 }, dir, dist);
  const spot = { q: wrapQ(rawSpot.q), r: clampR(rawSpot.r) };
  const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 32) || "site";
  const id = `lead_${slug}_${spot.q}_${spot.r}`;
  const validKind = BIOME_STYLE[kind] ? kind : "ruin";
  store.atlasState.nodes[id] = {
    id, name: cleanName, kind: validKind, status: "hidden", q: spot.q, r: spot.r, fromLead: true
  };
  saveState();
  return { q: spot.q, r: spot.r, name: cleanName, id };
}


export function matchKnownLandmarkInText(text) {
  const low = String(text || "").toLowerCase();
  if (!low || !store.atlasState?.nodes) return null;
  const nodes = Object.values(store.atlasState.nodes)
    .filter((n) => n && n.name && n.name.length >= 4)
    .sort((a, b) => b.name.length - a.name.length);
  for (const n of nodes) {
    if (low.includes(n.name.toLowerCase())) return n;
  }
  return null;
}

export function extractDirFromText(text) {
  const s = String(text || "");
  if (/\bnortheast\b|\bNE\b/i.test(s)) return "NE";
  if (/\bnorthwest\b|\bNW\b/i.test(s)) return "NW";
  if (/\bsoutheast\b|\bSE\b/i.test(s)) return "SE";
  if (/\bsouthwest\b|\bSW\b/i.test(s)) return "SW";
  if (/\bnorth\b/i.test(s)) return "N";
  if (/\bsouth\b/i.test(s)) return "S";
  if (/\beast\b/i.test(s)) return "E";
  if (/\bwest\b/i.test(s)) return "W";
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return dirs[h % dirs.length];
}

export function fmtMiles(hexes) {
  const mi = Math.max(0, Number(hexes) || 0) * 0.25;
  return `${Number(mi.toFixed(2))} mi`;
}


// ============================================================================
// Underworld Hostile POIs & Overworld Roaming / Chasing Enemies
// ============================================================================
const UNDERWORLD_ENEMY_POOLS = {
  cave:   [
    { name: "Cave Goblin",     enemies: [{ name: "Cave Goblin", hp: 7, ac: 12, atk: 2, dmg: 3, range: 1 }, { name: "Goblin Slinger", hp: 6, ac: 11, atk: 2, dmg: 2, range: 3 }] },
    { name: "Crypt Wight",     enemies: [{ name: "Crypt Wight", hp: 13, ac: 13, atk: 3, dmg: 4, range: 1 }] },
    { name: "Mire Crawler",    enemies: [{ name: "Mire Crawler", hp: 10, ac: 12, atk: 2, dmg: 3, range: 1 }] }
  ],
  ruin:   [
    { name: "Orc Raider",      enemies: [{ name: "Orc Raider", hp: 11, ac: 12, atk: 3, dmg: 4, range: 1 }] },
    { name: "Ruin Scavenger",  enemies: [{ name: "Ruin Scavenger", hp: 8, ac: 12, atk: 2, dmg: 3, range: 1 }, { name: "Scavenger Archer", hp: 7, ac: 11, atk: 2, dmg: 3, range: 3 }] },
    { name: "Restless Shade",  enemies: [{ name: "Restless Shade", hp: 10, ac: 13, atk: 3, dmg: 3, range: 2 }] }
  ],
  castle: [
    { name: "Ironhand Guard",  enemies: [{ name: "Ironhand Guard", hp: 12, ac: 14, atk: 3, dmg: 4, range: 1 }] },
    { name: "Rogue Crossbow",  enemies: [{ name: "Rogue Crossbow", hp: 8, ac: 12, atk: 3, dmg: 3, range: 3 }] }
  ],
  altar:  [
    { name: "River Cultist",   enemies: [{ name: "River Cultist", hp: 9, ac: 12, atk: 2, dmg: 3, range: 2 }, { name: "Cult Zealot", hp: 10, ac: 12, atk: 3, dmg: 3, range: 1 }] },
    { name: "Blight Hound",    enemies: [{ name: "Blight Hound", hp: 9, ac: 13, atk: 3, dmg: 3, range: 1 }] }
  ],
  default: [
    { name: "Wary Brigand",    enemies: [{ name: "Wary Brigand", hp: 9, ac: 12, atk: 2, dmg: 3, range: 1 }] },
    { name: "Orc Scout",       enemies: [{ name: "Orc Scout", hp: 10, ac: 12, atk: 3, dmg: 3, range: 1 }] },
    { name: "Feral Warg",      enemies: [{ name: "Feral Warg", hp: 11, ac: 13, atk: 3, dmg: 4, range: 1 }] }
  ]
};

const OVERWORLD_ROAM_POOLS = {
  forest: [
    { name: "Dire Wolves",     enemies: [{ name: "Dire Wolf", hp: 9, ac: 12, atk: 3, dmg: 3, range: 1 }, { name: "Timber Wolf", hp: 7, ac: 12, atk: 2, dmg: 2, range: 1 }] },
    { name: "Goblin Prowlers", enemies: [{ name: "Goblin Prowler", hp: 7, ac: 12, atk: 2, dmg: 3, range: 1 }, { name: "Goblin Archer", hp: 6, ac: 11, atk: 2, dmg: 2, range: 3 }] }
  ],
  mtn: [
    { name: "Orc Outriders",   enemies: [{ name: "Orc Outrider", hp: 12, ac: 13, atk: 3, dmg: 4, range: 1 }] },
    { name: "Crag Raiders",    enemies: [{ name: "Crag Raider", hp: 10, ac: 12, atk: 3, dmg: 3, range: 1 }, { name: "Crag Slinger", hp: 8, ac: 11, atk: 2, dmg: 3, range: 3 }] }
  ],
  swamp: [
    { name: "Moor Stalkers",   enemies: [{ name: "Moor Stalker", hp: 10, ac: 12, atk: 3, dmg: 4, range: 1 }] },
    { name: "Barrow Wights",   enemies: [{ name: "Barrow Wight", hp: 12, ac: 13, atk: 3, dmg: 4, range: 1 }] }
  ],
  default: [
    { name: "Highway Bandits", enemies: [{ name: "Highwayman", hp: 9, ac: 12, atk: 2, dmg: 3, range: 1 }, { name: "Bandit Scout", hp: 7, ac: 11, atk: 2, dmg: 2, range: 3 }] },
    { name: "River Cultists",  enemies: [{ name: "River Cultist", hp: 9, ac: 12, atk: 2, dmg: 3, range: 2 }] },
    { name: "Orc Foragers",    enemies: [{ name: "Orc Forager", hp: 11, ac: 12, atk: 3, dmg: 4, range: 1 }] }
  ]
};

const OVERWORLD_AQUATIC_POOLS = {
  sea: [
    { name: "Abyssal Sea Serpent", enemies: [{ name: "Sea Serpent", hp: 13, ac: 12, atk: 3, dmg: 4, range: 1, role: "beast" }, { name: "Reef Viper", hp: 7, ac: 12, atk: 2, dmg: 2, range: 1, role: "beast" }] },
    { name: "Kraken Spawn",        enemies: [{ name: "Kraken Spawn", hp: 14, ac: 12, atk: 3, dmg: 4, range: 2, role: "beast" }] },
    { name: "Tide Leviathan",      enemies: [{ name: "Tide Leviathan", hp: 16, ac: 13, atk: 3, dmg: 5, range: 1, role: "beast" }] },
    { name: "Siren Covey",         enemies: [{ name: "Tidecaller Siren", hp: 9, ac: 12, atk: 2, dmg: 3, range: 2, role: "caster" }, { name: "Kelp Lurker", hp: 8, ac: 11, atk: 2, dmg: 3, range: 1, role: "beast" }] }
  ],
  freshwater: [
    { name: "Loch Serpent",        enemies: [{ name: "Loch Serpent", hp: 12, ac: 12, atk: 3, dmg: 4, range: 1, role: "beast" }] },
    { name: "River Drake",         enemies: [{ name: "River Drake", hp: 10, ac: 12, atk: 3, dmg: 3, range: 1, role: "beast" }, { name: "Snapper Eel", hp: 6, ac: 12, atk: 2, dmg: 2, range: 1, role: "beast" }] },
    { name: "Drowned Kelpie",      enemies: [{ name: "Lake Kelpie", hp: 10, ac: 12, atk: 3, dmg: 3, range: 1, role: "beast" }, { name: "Water Sprite", hp: 7, ac: 11, atk: 2, dmg: 2, range: 2, role: "caster" }] }
  ]
};


function computeCastleLord(info, isRoyal) {
  const name = String(info?.name || "Castle");
  let h = 2166136261 >>> 0;
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  const lords = ["Lord Vance", "Lady Maris", "Lord Aldric", "Baroness Tessa", "Lord Corin", "Lady Rowena"];
  const kings = ["King Aurelius", "High Sovereign Valen", "Queen Seraphina"];
  const baseLvl = isRoyal ? 10 : 5;
  const spread = isRoyal ? 4 : 3;
  const level = baseLvl + (h % spread);
  const title = isRoyal ? "High King" : "Lord Castellan";
  const lordName = isRoyal ? kings[h % kings.length] : lords[h % lords.length];
  return {
    name: `${lordName} (${title}, Lv. ${level})`,
    shortName: lordName,
    title,
    level,
    hp: level * 14,
    ac: 14 + Math.floor(level / 3)
  };
}

function isCastleSubmapRecord(saved, info) {
  const arch = info?.archetype || info?.kind || "";
  const tpl = saved?.template || info?.style?.tpl || "";
  const title = String(saved?.title || info?.name || "");
  return Boolean(
    saved?.isCastle ||
    saved?.isRoyalCastle ||
    saved?.castleLayout === "keep_v2" ||
    tpl === "castle" ||
    arch === "castle" ||
    arch === "royal_castle" ||
    /\b(castle|keep|citadel|mistwall|redoubt|hold|watchtower)\b/i.test(title)
  );
}

function stampCastleBuildingEnclosure(terrain, poi, cols, rows, midX, midY, protectedKeys) {
  if (!terrain || !poi) return;
  const cx = poi.x;
  const cy = poi.y;
  const dirs = [
    [1, 0], [1, -1], [0, -1],
    [-1, 0], [-1, 1], [0, 1],
  ];
  const openDx = Math.sign(midX - cx);
  const openDy = Math.sign(midY - cy);

  for (const [dx, dy] of dirs) {
    const nx = cx + dx;
    const ny = cy + dy;
    if (nx < 1 || nx > cols - 2 || ny < 1 || ny > rows - 2) continue;

    // Leave a doorway facing the central courtyard/roads
    const facesCenter =
      (openDx !== 0 && dx === openDx && Math.abs(dy) <= 1 && Math.abs(midY - cy) <= 2) ||
      (openDy !== 0 && dy === openDy && Math.abs(dx) <= 1 && Math.abs(midX - cx) <= 2) ||
      (nx === midX || ny === midY);
    if (facesCenter) continue;

    const key = tKey(nx, ny);
    if (protectedKeys.has(key)) continue;
    terrain[key] = "border";
  }
}

function seedCastleInterior(saved, info) {
  if (!saved || !Array.isArray(saved.pois)) return;
  const arch = info?.archetype || info?.kind || "";
  const titleOrName = String(saved.title || info?.name || "");
  const isRoyal = arch === "royal_castle" || /\b(grand\s+castle|royal|high\s+keep|citadel|crown)\b/i.test(titleOrName);
  const isCastle = isRoyal || arch === "castle" || /\b(castle|keep|mistwall|redoubt|hold|watchtower)\b/i.test(titleOrName);
  if (!isCastle) return;

  const curLevel = Number(saved.level || 1);
  const wantLayout = curLevel >= 2 ? "keep_l2_v3" : "keep_v4";
  saved.fogEnabled = false;
  saved.isCastle = true;
  saved.isRoyalCastle = isRoyal;
  if (!saved.castleLord) saved.castleLord = computeCastleLord(info, isRoyal);
  if (saved.castleLayout === wantLayout && saved.terrain && Object.keys(saved.terrain).length > 10) return;

  const cols = Math.max(16, saved.cols || 24);
  const rows = Math.max(12, saved.rows || 18);
  const midX = Math.floor(cols / 2);
  const midY = Math.floor(rows / 2);
  const lord = saved.castleLord;

  saved.settlementTier = isRoyal ? "royal_castle" : "castle";

  // Stone-gray pavers throughout: curtain wall border, gate entry, paved wards & courtyard
  if (!saved.terrain) saved.terrain = {};
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const isEdge = x <= 1 || x >= cols - 2 || y <= 1 || y >= rows - 2;
      const isGate = y === midY && x <= 3;
      saved.terrain[tKey(x, y)] = (isEdge && !isGate) ? "border" : "plaza";
    }
  }
  for (let x = 2; x <= cols - 3; x++) saved.terrain[tKey(x, midY)] = "road";
  for (let y = 3; y <= rows - 4; y++) saved.terrain[tKey(midX, y)] = "road";

  // Preserve any active contract boss
  const preserved = (saved.pois || []).filter((p) => p && p.kind === "enemy" && p.contractId);

  if (curLevel >= 2) {
    const wizardName = isRoyal ? "Arch-Magister Malakor (Court Wizard)" : "Master Vane (Court Wizard)";
    const upperPois = [
      { id: "castle_l2_solar",    x: midX - 4, y: midY - 3, kind: "building", venue: "castle_solar",    name: "Wizard's Arcane Solar", icon: "🔮" },
      { id: "castle_l2_vault",    x: midX + 4, y: midY - 3, kind: "building", venue: "castle_vault",    name: "Royal Armory Vault",    icon: "⚔️" },
      { id: "castle_l2_chancery", x: midX + 4, y: midY + 3, kind: "building", venue: "castle_chancery", name: "Chancery & Writ Desk",  icon: "📜" },
      { id: "castle_l2_wizard",   x: midX - 3, y: midY - 2, kind: "npc",      role: "wizard",           name: wizardName,              icon: "🧙" },
      { id: "castle_l2_chamber",  x: midX + 3, y: midY + 2, kind: "npc",      role: "official",         name: "Lord Chamberlain",      icon: "🪶" },
      { id: "castle_l2_knight_a", x: midX - 2, y: midY + 2, kind: "npc",      role: "guard",            name: "Honor Knight",          icon: "🛡️" },
      { id: "castle_l2_envoy",    x: midX + 2, y: midY - 2, kind: "npc",      role: "envoy",            name: "Border Envoy",          icon: "👤" },
      { id: "castle_l2_page",     x: midX,     y: midY - 3, kind: "npc",      role: "retainer",         name: "Solar Acolyte",         icon: "👤" }
    ];
    saved.castleLayout = wantLayout;
    saved.stairsHex = null;
    saved.returnToLevel = 1;
    saved.escapeHex = { x: 2, y: midY };
    saved.player = { x: 3, y: midY };
    saved.terrain[tKey(saved.escapeHex.x, saved.escapeHex.y)] = "stairs_down";
    saved.pois = [...preserved, ...upperPois];
    if (typeof stampCastleBuildingEnclosure === "function") {
      const pKeys = new Set([
        tKey(midX, midY),
        tKey(saved.escapeHex.x, saved.escapeHex.y),
        tKey(saved.player.x, saved.player.y),
        ...saved.pois.map((p) => tKey(p.x, p.y)),
      ]);
      const l2Enclosed = new Set(["castle_l2_solar", "castle_l2_vault", "castle_l2_chancery"]);
      for (const p of saved.pois) {
        if (l2Enclosed.has(p.id)) {
          stampCastleBuildingEnclosure(saved.terrain, p, cols, rows, midX, midY, pKeys);
        }
      }
    }
    return;
  }

  // Level 1: Bailey & Courtyard
  const castlePois = [
    { id: "castle_gatehouse",  x: 4,        y: midY - 2, kind: "building", role: "hall",                  name: "Gatehouse & Muster",     icon: "🏰" },
    { id: "castle_armory",     x: midX - 4, y: midY - 3, kind: "building", venue: "castle_armory",        name: "Castle Armory & Forge",  icon: "⚔️" },
    { id: "castle_quarter",    x: midX - 4, y: midY + 3, kind: "building", venue: "castle_quartermaster", name: "Royal Quartermaster",    icon: "📦" },
    { id: "castle_chapel",     x: midX + 4, y: midY + 3, kind: "building", venue: "chapel",               name: "Keep Reliquary Chapel",  icon: "🕯️" },
    { id: "castle_great_hall", x: midX + 4, y: midY - 3, kind: "building", role: "hall",                  name: isRoyal ? "Throne Hall" : "Great Hall", icon: "👑" },

    // Castle merchants (open their matching castle shop directly)
    { id: "castle_merch_arms", x: midX - 3, y: midY - 2, kind: "npc", role: "merchant", venue: "castle_armory",        name: "Master Armorer",        icon: "🛡️" },
    { id: "castle_merch_qm",   x: midX - 3, y: midY + 2, kind: "npc", role: "merchant", venue: "castle_quartermaster", name: "Quartermaster Steward", icon: "⚖️" },
    { id: "castle_merch_apot", x: midX + 3, y: midY + 2, kind: "npc", role: "merchant", venue: "castle_apothecary",    name: "Court Apothecary",      icon: "🧪" },

    // Lord in charge + garrison guards
    { id: "castle_lord",       x: midX + 3, y: midY - 2, kind: "npc", role: "lord",  level: lord.level, name: lord.name,            icon: "🤴" },
    { id: "castle_captain",    x: 6,        y: midY - 1, kind: "npc", role: "guard",                    name: "Captain of the Guard", icon: "🛡️" },
    { id: "castle_warden_s",   x: midX,     y: midY + 2, kind: "npc", role: "guard",                    name: "Courtyard Sentinel",   icon: "🛡️" }
  ];

  saved.castleLayout = wantLayout;
  saved.pois = [...preserved, ...castlePois];
  if (saved.escapeHex) {
    saved.player = { x: Math.min(cols - 3, (saved.escapeHex.x || 1) + 1), y: saved.escapeHex.y || midY };
  }
  if (typeof stampCastleBuildingEnclosure === "function") {
    const protectedKeys = new Set([
      tKey(midX, midY),
      ...(saved.escapeHex ? [tKey(saved.escapeHex.x, saved.escapeHex.y)] : []),
      ...(saved.stairsHex ? [tKey(saved.stairsHex.x, saved.stairsHex.y)] : []),
      ...(saved.player ? [tKey(saved.player.x, saved.player.y)] : []),
      ...saved.pois.map((p) => tKey(p.x, p.y)),
    ]);
    const enclosedIds = new Set(["castle_armory", "castle_quarter", "castle_chapel", "castle_great_hall"]);
    for (const p of saved.pois) {
      if (enclosedIds.has(p.id)) {
        stampCastleBuildingEnclosure(saved.terrain, p, cols, rows, midX, midY, protectedKeys);
      }
    }
  }
}


function seedUnderworldEnemies(saved, info, pos) {
  if (!saved || saved.template === "town" || saved.template === "village" || ["sacred","castle","royal_castle","watchtower","inn","toll","abbey","town","city","village"].includes(info.archetype || info.kind)) return;
  if (!Array.isArray(saved.pois)) saved.pois = [];

  const occupied = new Set(saved.pois.map((p) => tKey(p.x, p.y)));
  if (saved.player) occupied.add(tKey(saved.player.x, saved.player.y));
  if (saved.escapeHex) occupied.add(tKey(saved.escapeHex.x, saved.escapeHex.y));
  if (saved.stairsHex) occupied.add(tKey(saved.stairsHex.x, saved.stairsHex.y));

  const candidates = [];
  for (let y = 1; y < (saved.rows || 0) - 1; y++) {
    for (let x = 1; x < (saved.cols || 0) - 1; x++) {
      const k = tKey(x, y);
      if (occupied.has(k) || isBlocked(x, y)) continue;
      const d = distDet(saved.player || { x: 0, y: 0 }, { x, y });
      const dEsc = saved.escapeHex ? distDet(saved.escapeHex, { x, y }) : 99;
      if (d >= 3 && dEsc >= 2) candidates.push({ x, y, d });
    }
  }
  // Shuffle candidates
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  // Check if an active bounty contract targets this landmark
    // Purge any bogus legacy enemy_boss_ POIs created for chest/sabotage/typed quests
  if (Array.isArray(saved.pois)) {
    saved.pois = saved.pois.filter((p) => {
      if (!p || !String(p.id || "").startsWith("enemy_boss_")) return true;
      const matchedLead = (store.leads || []).find((l) => l && l.id === p.contractId);
      if (matchedLead && (matchedLead.objectiveType || matchedLead.chapterGate || matchedLead.isMainQuest)) return false;
      if (/^(recover|clear|slay|hunt|purge|quest:)/i.test(String(p.name || ""))) return false;
      return true;
    });
  }

  const activeContract = (store.leads || []).find(
    (l) => l && l.kind === "contract" && l.status === "active" && !l.objectiveType && !l.debtContract && !l.chapterGate && !l.isMainQuest && !String(l.id || "").startsWith("ch_gate_lair_") && l.targetQ === pos.q && l.targetR === pos.r
  );

  if (activeContract && !saved.pois.some((p) => p.contractId === activeContract.id) && candidates.length) {
    // Place contract boss deeper into the map
    candidates.sort((a, b) => b.d - a.d);
    const spot = candidates.shift();
    const bossTitle = activeContract.text.replace(/^(clear|slay|hunt|purge|recover[^a-z]+at)\s+/i, "").slice(0, 28).trim() || "Bounty Target";
    saved.pois.push({
      id: `enemy_boss_${activeContract.id}`,
      x: spot.x,
      y: spot.y,
      kind: "enemy",
      name: bossTitle,
      contractId: activeContract.id,
      enemies: [
        { name: bossTitle, hp: 14, ac: 13, atk: 3, dmg: 4, range: 1 },
        { name: "Raider Flanker", hp: 8, ac: 12, atk: 2, dmg: 3, range: 2 }
      ]
    });
    occupied.add(tKey(spot.x, spot.y));
  }

  // Guaranteed Gilded Hoard + Keeper inside Treasure Map sites
  const activeTreasureLead = (store.leads || []).find(
    (l) => l && l.source === "treasure_map" && l.status !== "done" && l.targetQ === pos.q && l.targetR === pos.r
  );
  const isTreasureSite = Boolean(info?.node?.isTreasureSite || activeTreasureLead);
  if (isTreasureSite && !saved.treasureHoardSeeded && candidates.length) {
    saved.treasureHoardSeeded = true;
    candidates.sort((a, b) => b.d - a.d);
    const hoardSpot = candidates.shift();
    saved.pois.push({
      id: `treasure_hoard_${pos.q}_${pos.r}`,
      x: hoardSpot.x,
      y: hoardSpot.y,
      kind: "stash",
      isTreasureHoard: true,
      name: "Gilded Hoard",
      treasureSiteId: info?.node?.id || activeTreasureLead?.nodeId || "",
      siteName: info?.name || activeTreasureLead?.targetName || "Hidden Vault"
    });
    occupied.add(tKey(hoardSpot.x, hoardSpot.y));

    if (candidates.length) {
      candidates.sort((a, b) => distDet(a, hoardSpot) - distDet(b, hoardSpot));
      const guardSpot = candidates.shift();
      const lv = Math.max(1, Number(store.character?.level) || 1);
      const keeperNames = ["Vault Warden", "Gilded Revenant", "Hoard Keeper", "Ironbound Sentinel"];
      const keeperName = keeperNames[(Math.abs(pos.q * 7 + pos.r * 13)) % keeperNames.length];
      saved.pois.push({
        id: `treasure_keeper_${pos.q}_${pos.r}`,
        x: guardSpot.x,
        y: guardSpot.y,
        kind: "enemy",
        isBoss: true,
        name: keeperName,
        enemies: [
          { name: keeperName, hp: 11 + lv * 3, ac: 12 + Math.min(3, Math.floor(lv / 2)), atk: 2 + Math.floor(lv / 2), dmg: 3 + Math.floor(lv / 2), range: 1 },
          { name: "Vault Skirmisher", hp: 7 + lv * 2, ac: 11 + Math.min(2, Math.floor(lv / 2)), atk: 2, dmg: 2 + Math.floor(lv / 3), range: 2 }
        ]
      });
      occupied.add(tKey(guardSpot.x, guardSpot.y));
    }
  }

  if (saved.enemiesSeeded) return;
  saved.enemiesSeeded = true;

  const poolKey = (info.kind === "delve" || info.kind === "cave") ? "cave"
    : (UNDERWORLD_ENEMY_POOLS[info.kind] ? info.kind : "default");
  const pool = UNDERWORLD_ENEMY_POOLS[poolKey];
  const want = Math.min(candidates.length, 2 + (Math.random() < 0.45 ? 1 : 0));
  let placed = 0;
  for (const spot of candidates) {
    if (placed >= want) break;
    // Keep enemy tokens spaced apart
    if (saved.pois.some((p) => p.kind === "enemy" && distDet(p, spot) < 3)) continue;
    const tpl = pool[Math.floor(Math.random() * pool.length)];
    saved.pois.push({
      id: `enemy_${Date.now()}_${placed}_${spot.x}_${spot.y}`,
      x: spot.x,
      y: spot.y,
      kind: "enemy",
      name: tpl.name,
      enemies: tpl.enemies.map((e) => ({ ...e }))
    });
    placed++;
  }
}

export function getRoamingEnemyAt(q, r) {
  const list = store.atlasState?.roamingEnemies || [];
  return list.find((e) => e && wrapQ(e.q) === wrapQ(q) && e.r === r) || null;
}

export function calmOverworldChasers() {
  const list = store.atlasState?.roamingEnemies || [];
  list.forEach((e) => {
    if (e && e.aggro) {
      e.aggro = false;
      e.chaseLeft = 0;
      e.cooldown = 3;
    }
  });
}

export function isOverworldWaterHex(q, r, info = null) {
  const b = biomeAt(q, r);
  if (b === "river" || b === "lake" || b === "sea" || b === "ford" || b === "water") return true;
  const hexInfo = info || getOverworldHexInfo(q, r);
  return classifyWaterKind(hexInfo) !== "none";
}

export function canAquaticEnemyEnterHex(q, r) {
  if (isArcticBorder(r)) return false;
  const wq = wrapQ(q);
  const info = getOverworldHexInfo(wq, r);
  if (!info || info.isLandmark) return false;
  const b = biomeAt(wq, r);
  return b === "sea" || b === "lake" || b === "river";
}

export function canRoamingEnemyEnterHex(q, r, aquatic = false) {
  if (aquatic) return canAquaticEnemyEnterHex(q, r);
  if (isArcticBorder(r)) return false;
  const wq = wrapQ(q);
  const info = getOverworldHexInfo(wq, r);
  if (!info || info.isLandmark || info.impassable) return false;
  if (isOverworldWaterHex(wq, r, info)) return false;
  return true;
}

export function ensureOverworldRoamingEnemies() {
  if (!store.atlasState) return;
  if (!Array.isArray(store.atlasState.roamingEnemies)) store.atlasState.roamingEnemies = [];
  const pos = store.atlasState.playerPos || { q: 0, r: 0 };

  // Cull enemies that drifted far away or ended up in the wrong domain (land vs water)
  store.atlasState.roamingEnemies = store.atlasState.roamingEnemies.filter(
    (e) => e && typeof e.q === "number" && typeof e.r === "number" && axialDist(pos, e) <= 18 && canRoamingEnemyEnterHex(e.q, e.r, Boolean(e.aquatic))
  );

  const list = store.atlasState.roamingEnemies;
  const targetLand = 6;
  let landCount = list.filter((e) => !e.aquatic).length;
  let attempts = 0;
  while (landCount < targetLand && attempts < 80) {
    attempts++;
    const dq = Math.floor(Math.random() * 21) - 10;
    const dr = Math.floor(Math.random() * 21) - 10;
    const cq = wrapQ(pos.q + dq), cr = pos.r + dr;
    if (!canRoamingEnemyEnterHex(cq, cr, false)) continue;
    const d = axialDist(pos, { q: cq, r: cr });
    if (d < 3 || d > 11) continue;
    const info = getOverworldHexInfo(cq, cr);
    if (list.some((e) => axialDist(e, { q: cq, r: cr }) < 2)) continue;

    const bKey = OVERWORLD_ROAM_POOLS[info.kind] ? info.kind : "default";
    const pool = OVERWORLD_ROAM_POOLS[bKey];
    const tpl = pool[Math.floor(Math.random() * pool.length)];
    list.push({
      id: `roam_${Date.now()}_${attempts}_${cq}_${cr}`,
      name: tpl.name,
      q: cq,
      r: cr,
      aquatic: false,
      aggro: false,
      chaseLeft: 0,
      maxChase: 5,
      detectRange: 1,
      cooldown: 0,
      enemies: tpl.enemies.map((e) => ({ ...e }))
    });
    landCount++;
  }

  // Spawn sea monsters strictly inside bodies of water (sea, lake, river)
  const targetAquatic = 4;
  let aqCount = list.filter((e) => Boolean(e.aquatic)).length;
  let aqAttempts = 0;
  while (aqCount < targetAquatic && aqAttempts < 140) {
    aqAttempts++;
    const dq = Math.floor(Math.random() * 27) - 13;
    const dr = Math.floor(Math.random() * 27) - 13;
    const cq = wrapQ(pos.q + dq), cr = pos.r + dr;
    if (!canAquaticEnemyEnterHex(cq, cr)) continue;
    const d = axialDist(pos, { q: cq, r: cr });
    if (d < 3 || d > 13) continue;
    if (list.some((e) => axialDist(e, { q: cq, r: cr }) < 2)) continue;

    const b = biomeAt(cq, cr);
    const pool = OVERWORLD_AQUATIC_POOLS[b === "sea" ? "sea" : "freshwater"];
    const tpl = pool[Math.floor(Math.random() * pool.length)];
    list.push({
      id: `sea_${Date.now()}_${aqAttempts}_${cq}_${cr}`,
      name: tpl.name,
      q: cq,
      r: cr,
      aquatic: true,
      aggro: false,
      chaseLeft: 0,
      maxChase: 5,
      detectRange: 1,
      cooldown: 0,
      enemies: tpl.enemies.map((e) => ({ ...e }))
    });
    aqCount++;
  }
}

export function tickOverworldRoamingEnemies(playerPos) {
  ensureOverworldRoamingEnemies();
  const list = store.atlasState?.roamingEnemies || [];
  const dirs = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
  const alerts = [];
  let caughtBy = null;
  const playerOnWater = isOverworldWaterHex(playerPos.q, playerPos.r);

  for (const e of list) {
    if (!e) continue;
    const isAq = Boolean(e.aquatic);
    if (e.cooldown > 0) e.cooldown--;
    const dNow = axialDist(e, playerPos);
    const trModeNow = store.character?.transport?.mode || "foot";
    if (dNow <= 1) {
      e.adjTurns = (e.adjTurns || 0) + 1;
    } else {
      e.adjTurns = 0;
    }
    const horseProtected = trModeNow === "horse" && (e.adjTurns || 0) < 2;

    // 1. Check detection radius (Fog lowers roaming aggro to 0; sea monsters only aggro players on water)
    const _owWx = getWeatherEffects({ mode: "overworld" });
    e.detectRange = _owWx.roamingAggroRadius;
    if (!e.aggro && e.cooldown === 0 && dNow <= _owWx.roamingAggroRadius && (!isAq || playerOnWater)) {
      e.aggro = true;
      e.chaseLeft = Math.min(e.maxChase || 5, _owWx.roamingChaseCap);
      if (trModeNow === "horse" && !isAq) {
        e.horseHeadStart = 2;
        alerts.push(`⚠️ ${e.name} spotted you! Spur ahead — 2-move mounted head start!`);
        continue;
      }
      e.horseHeadStart = 0;
      alerts.push(isAq ? `🌊 ${e.name} surfaced nearby! (${fmtMiles(dNow)})` : `⚠️ ${e.name} spotted you! (${fmtMiles(dNow)})`);
    }

    // 2. Chase behavior (double-turn pursuit if player is trudging in slow terrain without horse/boat)
    if (e.aggro) {
      if (isAq && !playerOnWater) {
        e.aggro = false;
        e.chaseLeft = 0;
        e.horseHeadStart = 0;
        e.cooldown = 3;
        alerts.push(`${e.name} slipped back beneath the waves.`);
        continue;
      }
      if (e.chaseLeft <= 0 || dNow > 7) {
        e.aggro = false;
        e.chaseLeft = 0;
        e.horseHeadStart = 0;
        e.cooldown = 3;
        alerts.push(`${e.name} broke off the chase.`);
        continue;
      }

      if (trModeNow === "horse" && (e.horseHeadStart || 0) > 0) {
        e.horseHeadStart = Math.max(0, e.horseHeadStart - 1);
        continue;
      }
      if (trModeNow !== "horse" && e.horseHeadStart) {
        e.horseHeadStart = 0;
      }

      const pInfo = getOverworldHexInfo(playerPos.q, playerPos.r);
      const trMode = store.character?.transport?.mode || "foot";
      const isWaterSlow = ["river", "ford", "water"].includes(pInfo.kind);
      const isLandSlow = ["swamp", "marsh", "bog", "mtn", "mountain"].includes(pInfo.kind);
      const slowedOnFoot = (isLandSlow && trMode !== "horse") || (isWaterSlow && trMode !== "boat");
      const chaseSteps = slowedOnFoot ? 2 : 1;

      for (let st = 0; st < chaseSteps; st++) {
        const curDist = axialDist(e, playerPos);
        let best = null;
        let bestDist = curDist;
        for (const [dq, dr] of dirs) {
          const nq = wrapQ(e.q + dq), nr = e.r + dr;
          if (!canRoamingEnemyEnterHex(nq, nr, isAq)) continue;
          if (list.some((o) => o !== e && wrapQ(o.q) === nq && o.r === nr)) continue;
          const nd = axialDist({ q: nq, r: nr }, playerPos);
          if (horseProtected && nd === 0) continue;
          if (nd < bestDist) {
            bestDist = nd;
            best = { q: nq, r: nr };
          }
        }
        if (best) {
          e.q = wrapQ(best.q);
          e.r = best.r;
        }
        if (wrapQ(e.q) === wrapQ(playerPos.q) && e.r === playerPos.r && !horseProtected) {
          caughtBy = e;
          break;
        }
      }

      e.chaseLeft = Math.max(0, e.chaseLeft - 1);
      if (caughtBy) break;

      if (e.chaseLeft <= 0) {
        e.aggro = false;
        e.cooldown = 3;
        alerts.push(isAq ? `${e.name} slipped back beneath the waves.` : `${e.name} stopped chasing you.`);
      }
      continue;
    }

    // 3. Passive wandering (45% chance per player step)
    if (Math.random() < 0.45) {
      const shuffled = [...dirs].sort(() => Math.random() - 0.5);
      for (const [dq, dr] of shuffled) {
        const nq = wrapQ(e.q + dq), nr = e.r + dr;
        if (nq === wrapQ(playerPos.q) && nr === playerPos.r) continue;
        if (!canRoamingEnemyEnterHex(nq, nr, isAq)) continue;
        if (list.some((o) => o !== e && wrapQ(o.q) === nq && o.r === nr)) continue;
        e.q = nq;
        e.r = nr;
        // If wandering brought them within 1 hex, spot player now (sea monsters only if on water)
        if (e.cooldown === 0 && axialDist(e, playerPos) <= 1 && (!isAq || playerOnWater)) {
          e.aggro = true;
          e.chaseLeft = e.maxChase || 5;
          alerts.push(isAq ? `🌊 ${e.name} surfaced nearby!` : `⚠️ ${e.name} spotted you!`);
        }
        break;
      }
    }
  }

  // Safety net: never allow a roaming enemy to share playerPos without engaging

  if (!caughtBy && playerPos && (store.character?.transport?.mode || 'foot') !== 'horse') {

    const onPlayer = getRoamingEnemyAt(playerPos.q, playerPos.r);

    if (onPlayer && (!onPlayer.aquatic || playerOnWater)) caughtBy = onPlayer;

  }

  return { caughtBy, alerts };
}


export function discoverAndEnterUnderworld(name = "Hidden Cavern", kind = "cave") {
  if (!store.atlasState) return null;
  if (!store.atlasState.nodes) store.atlasState.nodes = {};
  const pos = store.atlasState.playerPos || { q: 0, r: 0 };
  const cleanName = String(name || "Hidden Cavern").trim().slice(0, 32) || "Hidden Cavern";
  const validKind = BIOME_STYLE[kind] ? kind : "cave";

  // Reuse existing landmark at this hex if one is already present
  let node = Object.values(store.atlasState.nodes).find(
    (n) => n && n.q === pos.q && n.r === pos.r
  );
  if (!node) {
    const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 28) || "site";
    const id = `disc_${slug}_${pos.q}_${pos.r}`;
    node = {
      id,
      name: cleanName,
      kind: validKind,
      status: "visited",
      q: pos.q,
      r: pos.r,
      discoveredInChat: true
    };
    store.atlasState.nodes[id] = node;
  } else {
    node.status = "visited";
  }

  store.atlasState.currentNodeId = node.id;
  store.encounterLocked = false;
  store.encounterHexKey = null;
  store.activeVenue = null;
  store.activeInterlocutor = null;
  revealOverworldAround(pos.q, pos.r, 2);
  openDetailMap(1, pos, null);
  saveState();
  return node;
}


// ============================================================================
// Batch 3: Winding Overworld Road Network + Rare Wild Horses & Moored Boats
// ============================================================================
const _OW_DIRS = [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
let _roadCacheSig = "";
let _roadCacheEdges = [];

function _hashCoords(q, r, salt = 0) {
  let h = (q * 374761393 + r * 668265263 + salt * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function _isRoadHub(node) {
  if (!node || typeof node.q !== "number" || typeof node.r !== "number") return false;
  const blob = `${node.kind || ""} ${node.type || ""} ${node.name || ""}`.toLowerCase();
  if (/(ruin|crypt|tomb|barrow|cairn|cave|delve|camp|shrine|altar|lair|den|marsh|bog|rift)/.test(blob)) return false;
  return /(village|town|city|watchtower|keep|castle)/.test(blob);
}

function _findWindingRoad(start, goal) {
  const maxExpansions = 420;
  const startKey = `${start.q},${start.r}`;
  const goalKey = `${goal.q},${goal.r}`;
  const open = [{ q: start.q, r: start.r, g: 0, f: axialDist(start, goal) }];
  const cameFrom = new Map();
  const gScore = new Map([[startKey, 0]]);
  let expansions = 0;

  while (open.length > 0 && expansions < maxExpansions) {
    open.sort((a, b) => a.f - b.f);
    const cur = open.shift();
    const ck = `${cur.q},${cur.r}`;
    if (ck === goalKey) {
      const path = [{ q: cur.q, r: cur.r }];
      let k = ck;
      while (cameFrom.has(k)) {
        const prev = cameFrom.get(k);
        path.push(prev);
        k = `${prev.q},${prev.r}`;
      }
      return path.reverse();
    }
    expansions++;
    for (const [dq, dr] of _OW_DIRS) {
      const nq = cur.q + dq, nr = cur.r + dr;
      const nk = `${nq},${nr}`;
      const info = getOverworldHexInfo(nq, nr);
      let stepCost = 1.0 + _hashCoords(nq, nr, 77) * 0.75; // deterministic jitter for winding curves
      if (info.kind === "river") stepCost += 9.0;
      else if (info.kind === "ford") stepCost += 1.4;
      else if (info.kind === "mtn") stepCost += 2.6;
      else if (info.kind === "meadow" || info.kind === "town") stepCost -= 0.15;
      const ng = (gScore.get(ck) ?? 1e9) + Math.max(0.5, stepCost);
      if (ng < (gScore.get(nk) ?? 1e9)) {
        cameFrom.set(nk, { q: cur.q, r: cur.r });
        gScore.set(nk, ng);
        open.push({ q: nq, r: nr, g: ng, f: ng + axialDist({ q: nq, r: nr }, goal) * 1.05 });
      }
    }
  }
  return [];
}

const BOAT_WATER_KINDS = new Set(["river", "ford", "lake", "sea"]);

function isNavigableBoatHex(q, r, minConnected = 4) {
  const wq0 = wrapQ(q);
  if (isArcticBorder(r) || !BOAT_WATER_KINDS.has(biomeAt(wq0, r))) return false;
  const dirs = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

  // Require at least one reachable dry shore hex adjacent so boats don't float in open mid-sea
  let touchesShore = false;
  for (const [dq, dr] of dirs) {
    const nq = wrapQ(wq0 + dq), nr = r + dr;
    if (isArcticBorder(nr)) continue;
    const nbKind = biomeAt(nq, nr);
    if (!BOAT_WATER_KINDS.has(nbKind)) {
      touchesShore = true;
      break;
    }
  }
  if (!touchesShore) return false;

  // BFS flood-fill to ensure this water hex belongs to a river/lake/sea of >= minConnected hexes
  const startKey = `${wq0},${r}`;
  const seen = new Set([startKey]);
  const queue = [{ q: wq0, r }];
  while (queue.length > 0 && seen.size < minConnected) {
    const cur = queue.shift();
    for (const [dq, dr] of dirs) {
      const nq = wrapQ(cur.q + dq), nr = cur.r + dr;
      if (isArcticBorder(nr)) continue;
      const nk = `${nq},${nr}`;
      if (seen.has(nk)) continue;
      if (BOAT_WATER_KINDS.has(biomeAt(nq, nr))) {
        seen.add(nk);
        if (seen.size >= minConnected) return true;
        queue.push({ q: nq, r: nr });
      }
    }
  }
  return seen.size >= minConnected;
}

export function ensureOverworldMountsAndBoats() {
  if (!store.atlasState) return;
  if (!store.atlasState.wildMounts || typeof store.atlasState.wildMounts !== "object") store.atlasState.wildMounts = {};
  if (!store.atlasState.worldBoats || typeof store.atlasState.worldBoats !== "object") store.atlasState.worldBoats = {};
  if (!store.atlasState.mountChecked || typeof store.atlasState.mountChecked !== "object") store.atlasState.mountChecked = {};

  const rev = new Set([...(store.atlasState.revealed || []), ...(store.atlasState.visited || [])]);
  let changed = false;

  // Prune any previously saved puddle boats on tiny (<4 hex) or landlocked ponds
  for (const [bKey, b] of Object.entries(store.atlasState.worldBoats)) {
    if (!b || typeof b.q !== "number" || typeof b.r !== "number" || !isNavigableBoatHex(b.q, b.r, 4)) {
      delete store.atlasState.worldBoats[bKey];
      changed = true;
    }
  }

  // One-time rescan of revealed lake/sea shorelines for existing saves
  const needShoreRescan = !store.atlasState.boatNavFilterV1;
  if (needShoreRescan) {
    store.atlasState.boatNavFilterV1 = true;
    changed = true;
  }

  for (const key of rev) {
    const alreadyChecked = Boolean(store.atlasState.mountChecked[key]);
    if (alreadyChecked && !needShoreRescan) continue;

    const [q, r] = key.split(",").map(Number);
    if (Number.isNaN(q) || Number.isNaN(r) || (q === 0 && r === 0)) continue;
    const info = getOverworldHexInfo(q, r);
    if (info.isLandmark) {
      store.atlasState.mountChecked[key] = true;
      continue;
    }

    if (!alreadyChecked) {
      store.atlasState.mountChecked[key] = true;
      // Rare wild horses (~1.8% on open land)
      if (["meadow", "forest", "moor"].includes(info.kind)) {
        if (_hashCoords(q, r, 313) < 0.018) {
          store.atlasState.wildMounts[key] = { q, r, name: "Wild Horse" };
          changed = true;
        }
      }
    }

    // Moored boats (~3.2% on navigable rivers, large lakes, and sea shores with >=4 connected water hexes)
    if (BOAT_WATER_KINDS.has(info.kind) && isNavigableBoatHex(q, r, 4)) {
      if (!store.atlasState.worldBoats[key] && _hashCoords(q, r, 619) < 0.032) {
        const boatName = (info.kind === "sea" || info.kind === "lake") ? "Coastal Skiff" : "River Skiff";
        store.atlasState.worldBoats[key] = { q, r, name: boatName };
        changed = true;
      }
    }
  }
  if (changed) saveState();
}


// ============================================================================
// Reactive Town Watch: Flip friendly town guards hostile
// ============================================================================
function isGuardedSettlementWorld() {
  return Boolean(
    viewState?.isCastle ||
    viewState?.submapTemplate === "village" ||
    viewState?.submapTemplate === "town" ||
    viewState?.submapTemplate === "city" ||
    viewState?.submapTemplate === "castle" ||
    viewState?.settlementTier === "castle" ||
    viewState?.settlementTier === "royal_castle" ||
    /\b(castle|keep|citadel|mistwall|redoubt|hold|watchtower)\b/i.test(String(viewState?.submapTitle || ""))
  );
}

export function makeTownGuardsHostile() {
  viewState.townWatchAlert = true;
  if (!isGuardedSettlementWorld()) return [];
  const turned = [];
  for (const p of (viewState.pois || [])) {
    if (!p) continue;
    const isGuard = p.role === "guard" || /\b(guard|sentinel|knight|warden|watch|captain)\b/i.test(p.name || "");
    if (!isGuard) continue;
    p.role = "guard";
    p.kind = "enemy";
    p.enemies = [
      { name: p.name || "Town Guard", hp: 13, ac: 14, atk: 3, dmg: 4, range: 1 }
    ];
    turned.push(p);
  }
  return turned;
}


// ============================================================================
// Town Watch Pursuit & Reinforcements
// ============================================================================
function _detNeighbors(x, y) {
  // Odd-q / even-r safe 6-neighbor lookup using distDet === 1
  const out = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx, ny = y + dy;
      if (nx <= 0 || ny <= 0 || nx >= (viewState.cols || 20) - 1 || ny >= (viewState.rows || 16) - 1) continue;
      if (distDet({ x, y }, { x: nx, y: ny }) === 1) out.push({ x: nx, y: ny });
    }
  }
  return out;
}

export function stepHostileTownGuards() {
  if (!viewState.townWatchAlert) return null;
  if (!isGuardedSettlementWorld()) return null;

  const px = viewState.player?.x ?? 0;
  const py = viewState.player?.y ?? 0;
  const esc = viewState.escapeHex;
  const guards = (viewState.pois || []).filter(
    (p) => p && p.kind === "enemy" && (p.role === "guard" || /\b(guard|sentinel|knight|warden|watch|captain)\b/i.test(p.name || ""))
  );
  if (!guards.length) return null;

  let caughtBy = null;
  for (const g of guards) {
    const curD = distDet(g, { x: px, y: py });
    if (curD <= 1) {
      caughtBy = g;
      continue;
    }

    const occupied = new Set((viewState.pois || []).filter((p) => p && p !== g).map((p) => tKey(p.x, p.y)));
    const steps = _detNeighbors(g.x, g.y).filter((n) => {
      if (isBlocked(n.x, n.y)) return false;
      if (occupied.has(tKey(n.x, n.y))) return false;
      // Never step onto the green exit gate itself so the player can always flee
      if (esc && n.x === esc.x && n.y === esc.y) return false;
      return true;
    });

    steps.sort((a, b) => distDet(a, { x: px, y: py }) - distDet(b, { x: px, y: py }));
    if (steps.length && distDet(steps[0], { x: px, y: py }) <= curD) {
      g.x = steps[0].x;
      g.y = steps[0].y;
    }

    if (distDet(g, { x: px, y: py }) <= 1 && !caughtBy) {
      caughtBy = g;
    }
  }

  persistSubmap();
  return caughtBy;
}

export function spawnTownGuardReinforcement() {
  if (!viewState.townWatchAlert) return null;
  if (!isGuardedSettlementWorld()) return null;

  const px = viewState.player?.x ?? 0;
  const py = viewState.player?.y ?? 0;
  const esc = viewState.escapeHex || { x: 1, y: 8 };
  const occupied = new Set((viewState.pois || []).map((p) => tKey(p.x, p.y)));
  occupied.add(tKey(px, py));
  occupied.add(tKey(esc.x, esc.y));

  const candidates = [];
  for (let y = 2; y < (viewState.rows || 16) - 2; y++) {
    for (let x = 2; x < (viewState.cols || 20) - 2; x++) {
      if (occupied.has(tKey(x, y)) || isBlocked(x, y)) continue;
      const dPlayer = distDet({ x, y }, { x: px, y: py });
      const dEsc = distDet({ x, y }, esc);
      if (dPlayer >= 3 && dEsc >= 3) {
        candidates.push({ x, y, dPlayer });
      }
    }
  }
  if (!candidates.length) return null;

  // Prefer spawning ~4-6 hexes away so they visibly rush in to chase
  candidates.sort((a, b) => Math.abs(a.dPlayer - 5) - Math.abs(b.dPlayer - 5));
  const spot = candidates[0];
  const guard = {
    id: `poi_guard_reinf_${Date.now()}_${Math.floor(Math.random() * 999)}`,
    x: spot.x,
    y: spot.y,
    name: "Watch Reinforcement",
    kind: "enemy",
    role: "guard",
    icon: "⚔️",
    enemies: [{ name: "Watch Reinforcement", hp: 14, ac: 14, atk: 3, dmg: 4, range: 1 }]
  };
  viewState.pois.push(guard);
  persistSubmap();
  return guard;
}


export function findOverworldPath(start, goal, maxSteps = 26) {
  if (!start || !goal) return [];
  const W = (typeof WORLD_WIDTH === "number" && WORLD_WIDTH > 0) ? WORLD_WIDTH : 192;
  const wrap = (q) => (typeof wrapQ === "function" ? wrapQ(q) : (((q % W) + W) % W));
  const deltaQ = (a, b) => {
    if (typeof shortestDeltaQ === "function") return shortestDeltaQ(a, b);
    let d = wrap(b) - wrap(a);
    if (d > W / 2) d -= W;
    if (d < -W / 2) d += W;
    return d;
  };
  const dist = (a, b) => {
    if (typeof axialDist === "function") {
      const d = axialDist(a, b);
      if (typeof d === "number" && Number.isFinite(d)) return d;
    }
    const dq = deltaQ(a.q || 0, b.q || 0);
    const dr = (b.r || 0) - (a.r || 0);
    return (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
  };

  const sx = wrap(start.q || 0), sy = start.r || 0;
  const gx = wrap(goal.q || 0), gy = goal.r || 0;
  if (sx === gx && sy === gy) return [];

  const totalDist = dist({ q: sx, r: sy }, { q: gx, r: gy });
  const maxSpan = Math.max(12, Math.ceil(totalDist * 1.85 + 14));
  const dirs = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

  const trMode = store?.character?.transport?.mode || "foot";
  const hasBoat = trMode === "boat" || Boolean(store?.character?.transport?.hasBoat);
  const hasHorse = trMode === "horse";

  const roadCheck = (q, r) => {
    if (typeof isRoadHex !== "function") return false;
    try { return Boolean(isRoadHex(q, r)); } catch (_) { return false; }
  };

  const stepCost = (nq, nr, isGoal) => {
    if (typeof isArcticBorder === "function" && isArcticBorder(nr)) return 1e6;
    const info = (typeof getOverworldHexInfo === "function") ? getOverworldHexInfo(nq, nr) : null;
    if (info?.impassable) return 1e6;

    // Roads are always the path of least resistance for auto-walk
    if (roadCheck(nq, nr)) return 0.25;

    const kind = String(info?.kind || (typeof biomeAt === "function" ? biomeAt(nq, nr) : "meadow")).toLowerCase();
    const wKind = (typeof classifyWaterKind === "function" && info) ? classifyWaterKind(info) : "none";
    if (wKind === "deep" || kind === "ocean" || kind === "deep_water" || kind === "water" || kind === "lake") {
      return hasBoat ? 0.85 : 7.5;
    }
    if (wKind === "ford" || kind === "river" || kind === "ford") {
      return hasBoat ? 0.75 : (hasHorse ? 1.1 : 2.6);
    }
    if (kind === "mtn" || kind === "mountain") return hasHorse ? 1.3 : 3.4;
    if (kind === "swamp" || kind === "marsh" || kind === "bog" || kind === "moor") return hasHorse ? 1.25 : 2.8;
    if (isGoal && info?.isLandmark) return 0.8;
    return hasHorse ? 0.85 : 1.35;
  };

  const sk = `${sx},${sy}`;
  const gk = `${gx},${gy}`;
  const open = [{ q: sx, r: sy, g: 0, f: dist({ q: sx, r: sy }, { q: gx, r: gy }) * 0.6 }];
  const came = new Map();
  const gScore = new Map([[sk, 0]]);
  const closed = new Set();

  let guard = 0;
  while (open.length > 0 && guard++ < 7000) {
    open.sort((a, b) => a.f - b.f);
    const cur = open.shift();
    const ck = `${cur.q},${cur.r}`;
    if (ck === gk) {
      const path = [];
      let p = { q: cur.q, r: cur.r };
      while (p) {
        const pk = `${p.q},${p.r}`;
        if (pk === sk) break;
        path.push(p);
        p = came.get(pk);
      }
      path.reverse();
      return path.slice(0, maxSteps);
    }
    if (closed.has(ck)) continue;
    closed.add(ck);

    for (const [dq, dr] of dirs) {
      const nq = wrap(cur.q + dq);
      const nr = cur.r + dr;
      const nk = `${nq},${nr}`;
      if (closed.has(nk)) continue;
      if (dist({ q: sx, r: sy }, { q: nq, r: nr }) > maxSpan) continue;

      const isGoal = (nq === gx && nr === gy);
      const c = stepCost(nq, nr, isGoal);
      if (c >= 1e5) continue;

      const ng = (gScore.get(ck) ?? 1e9) + c;
      if (ng < (gScore.get(nk) ?? 1e9)) {
        came.set(nk, { q: cur.q, r: cur.r });
        gScore.set(nk, ng);
        open.push({ q: nq, r: nr, g: ng, f: ng + dist({ q: nq, r: nr }, { q: gx, r: gy }) * 0.6 });
      }
    }
  }

  const fallback = [];
  let cq = sx, cr = sy;
  for (let s = 0; s < Math.min(maxSteps, Math.max(1, Math.ceil(totalDist))); s++) {
    if (cq === gx && cr === gy) break;
    let best = null, bestD = dist({ q: cq, r: cr }, { q: gx, r: gy });
    for (const [dq, dr] of dirs) {
      const nq = wrap(cq + dq), nr = cr + dr;
      const d = dist({ q: nq, r: nr }, { q: gx, r: gy });
      if (d < bestD) { bestD = d; best = { q: nq, r: nr }; }
    }
    if (!best) break;
    fallback.push(best);
    cq = best.q; cr = best.r;
  }
  return fallback;
}


// ============================================================================
// Batch 5A: Cave/Delve 3-Hex Aggro & Relentless Pursuit (No Leash Reset)
// ============================================================================
export function stepUnderworldEnemies() {
  if (viewState.mode !== "explore" || !Array.isArray(viewState.pois)) return { caughtBy: null, alerts: [] };
  if (!["dungeon", "ruin", "encounter_room"].includes(viewState.submapTemplate)) return { caughtBy: null, alerts: [] };

  const player = viewState.player;
  const alerts = [];
  let caughtBy = null;
  const occupied = new Set(viewState.pois.filter((p) => p && p.kind === "enemy").map((p) => tKey(p.x, p.y)));

  for (const poi of viewState.pois) {
    if (!poi || poi.kind !== "enemy") continue;
    const dNow = distDet(poi, player);

    // 3-hex cave/ruin aggro radius (open-air Fog lowers ruins to 2 hexes; caves stay sheltered at 3)
    const _subWx = getWeatherEffects(viewState);
    if (!poi.aggro && dNow <= _subWx.ruinAggroRadius) {
      poi.aggro = true;
      alerts.push(`⚠️ ${poi.name} sensed you in the dark!`);
    }
    if (!poi.aggro) continue;

    // Already adjacent or on player -> ambushed!
    if (dNow <= 1) {
      caughtBy = poi;
      break;
    }

    // BFS 1 step toward player
    const q = [{ x: poi.x, y: poi.y, first: null }];
    const seen = new Set([tKey(poi.x, poi.y)]);
    let best = null;
    while (q.length) {
      const cur = q.shift();
      if (cur.x === player.x && cur.y === player.y) { best = cur.first; break; }
      for (const nb of getDetNeighbors(cur.x, cur.y)) {
        const nk = tKey(nb.x, nb.y);
        if (seen.has(nk) || isBlocked(nb.x, nb.y)) continue;
        if (nk !== tKey(player.x, player.y) && occupied.has(nk)) continue;
        seen.add(nk);
        q.push({ x: nb.x, y: nb.y, first: cur.first || nb });
      }
    }
    if (best) {
      occupied.delete(tKey(poi.x, poi.y));
      poi.x = best.x;
      poi.y = best.y;
      occupied.add(tKey(poi.x, poi.y));
      if (distDet(poi, player) <= 1) {
        caughtBy = poi;
        break;
      }
    }
  }
  return { caughtBy, alerts };
}


let _townStepTick = 0;
export function stepTownNpcs() {
  stepCastleNpcs(viewState.player);
  if (viewState.mode !== "detail" && viewState.mode !== "explore") return;
  if (!isGuardedSettlementWorld() && viewState.submapTemplate !== "city") return;
  _townStepTick++;
  // wander every player move

  const pois = viewState.pois || [];
  const t = viewState.terrain || {};
  const occ = new Set();
  occ.add(tKey(viewState.player.x, viewState.player.y));
  if (viewState.escapeHex) occ.add(tKey(viewState.escapeHex.x, viewState.escapeHex.y));
  if (viewState.stairsHex) occ.add(tKey(viewState.stairsHex.x, viewState.stairsHex.y));
  for (const p of pois) if (p) occ.add(tKey(p.x, p.y));

  // Favorite hangout anchors (well, Tavern, Market) where locals like to pause
  const hangouts = [];
  for (const p of pois) {
    if (p && (p.id === "poi_tavern" || p.id === "poi_market" || p.id === "poi_noticeboard")) {
      hangouts.push({ x: p.x, y: p.y });
    }
  }

  const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
  for (const p of pois) {
    if (!p || p.kind !== "npc") continue;
    // Pause occasionally, especially when near the well, Tavern, or Market
    const nearHangout = hangouts.some((h) => Math.hypot(p.x - h.x, p.y - h.y) <= 2.2);
    if (Math.random() < (nearHangout ? 0.65 : 0.45)) continue;

    const candidates = [];
    for (const [dx, dy] of dirs) {
      const nx = p.x + dx, ny = p.y + dy;
      if (nx <= 1 || nx >= viewState.cols - 2 || ny <= 1 || ny >= viewState.rows - 2) continue;
      if (viewState.escapeHex && Math.hypot(nx - viewState.escapeHex.x, ny - viewState.escapeHex.y) < 3) continue;
      const k = tKey(nx, ny);
      if (occ.has(k)) continue;
      const cell = t[k] || "neutral";
      if (cell === "road" || cell === "plaza") candidates.push({ x: nx, y: ny });
    }
    if (!candidates.length) continue;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    occ.delete(tKey(p.x, p.y));
    p.x = pick.x;
    p.y = pick.y;
    occ.add(tKey(p.x, p.y));
  }
}


function getChapterBossInteriorRoster(chapterNum) {
  const ch = Number(chapterNum) || 1;
  if (ch === 1) {
    return [
      { name: "Bog-Reaver Captain", hp: 26, atk: 5, dmg: 6, range: 1, role: "melee" },
      { name: "Bog-Reaver Brute",   hp: 12, atk: 3, dmg: 4, range: 1, role: "melee" },
      { name: "Bog-Reaver Slinger", hp: 9,  atk: 3, dmg: 3, range: 3, role: "archer" }
    ];
  }
  if (ch === 2) {
    return [
      { name: "Vault-Keeper Vane",  hp: 30, atk: 5, dmg: 6, range: 1, role: "stalker" },
      { name: "Cipher Assassin",    hp: 13, atk: 4, dmg: 4, range: 1, role: "stalker" },
      { name: "Vault Crossbowman",  hp: 11, atk: 4, dmg: 4, range: 3, role: "archer" },
      { name: "Bribed Hedge-Mage",  hp: 10, atk: 3, dmg: 3, range: 2, role: "healer" }
    ];
  }
  if (ch === 3) {
    return [
      { name: "Ford Warband Chief",    hp: 34, atk: 6, dmg: 7, range: 1, role: "melee" },
      { name: "Ford Warband Vanguard", hp: 16, atk: 4, dmg: 5, range: 1, role: "melee" },
      { name: "Ford Warband Archer",   hp: 12, atk: 4, dmg: 4, range: 3, role: "archer" },
      { name: "Ford Warband Shaman",   hp: 11, atk: 3, dmg: 3, range: 2, role: "healer" }
    ];
  }
  return [
    { name: "Wayfinder's Warden", hp: 42, atk: 7, dmg: 8, range: 1, role: "melee" },
    { name: "Sanctum Knight",     hp: 20, atk: 5, dmg: 6, range: 1, role: "melee" },
    { name: "Ash-Veil Arcanist",  hp: 14, atk: 5, dmg: 5, range: 3, role: "archer" },
    { name: "Blighted Mender",    hp: 14, atk: 4, dmg: 4, range: 2, role: "healer" }
  ];
}

function seedChapterBossInSubmap(saved, info, pos) {
  if (Array.isArray(saved?.pois)) {
    saved.pois = saved.pois.filter((p) => !(
      p && (
        /^(quest_boss|enemy_boss)_ch_gate_lair_/i.test(String(p.id || "")) ||
        String(p.contractId || "").startsWith("ch_gate_lair_") ||
        String(p.questLeadId || "").startsWith("ch_gate_lair_")
      )
    ));
  }
  // Record delve exploration for Chapter 3 checklist
  if (saved && (saved.template === "dungeon" || info?.kind === "ruin" || info?.kind === "cave" || info?.kind === "delve")) {
    recordChapterChecklistProgress("explore_delve", 1);
  }
  const gate = store.chapterGate;
  if (!gate || gate.stage !== "boss_active" || gate.targetDefeated) return;
  const sameCoords = typeof gate.targetQ === "number" && typeof gate.targetR === "number" &&
    wrapQ(pos.q) === wrapQ(gate.targetQ) && pos.r === gate.targetR;
  const sameName = gate.lairName && info?.name && info.name.toLowerCase() === gate.lairName.toLowerCase();
  if (!sameCoords && !sameName) return;

  if (!Array.isArray(saved.pois)) saved.pois = [];
  if (saved.pois.some((p) => p && p.id === "poi_chapter_boss")) return;

  // Pick a walkable floor tile far from the entrance
  const cols = saved.cols || 18, rows = saved.rows || 14;
  const start = saved.player || { x: 2, y: Math.floor(rows / 2) };
  const taken = new Set(saved.pois.map((p) => tKey(p.x, p.y)));
  taken.add(tKey(start.x, start.y));
  if (saved.escapeHex) taken.add(tKey(saved.escapeHex.x, saved.escapeHex.y));

  let best = null, bestD = -1;
  for (let y = 2; y < rows - 2; y++) {
    for (let x = 2; x < cols - 2; x++) {
      const k = tKey(x, y);
      const tv = saved.terrain?.[k];
      if (!tv || tv === "blocking" || tv === "border" || tv === "wall" || taken.has(k)) continue;
      const d = distDet(start, { x, y });
      if (d > bestD) { bestD = d; best = { x, y }; }
    }
  }
  if (!best) best = { x: Math.max(3, cols - 4), y: Math.floor(rows / 2) };

  saved.pois.push({
    id: "poi_chapter_boss",
    x: best.x,
    y: best.y,
    name: gate.bossName || gate.targetName || "Chapter Boss",
    kind: "enemy",
    isBoss: true,
    isChapterBoss: true,
    icon: "☠️",
    enemies: getChapterBossInteriorRoster(gate.chapter)
  });
}


function seedActiveQuestObjectives(saved, info, pos) {
  if (!saved || !Array.isArray(store.leads)) return;
  if (!Array.isArray(saved.pois)) saved.pois = [];

  const cols = saved.cols || 18, rows = saved.rows || 14;
  const start = saved.player || { x: 2, y: Math.floor(rows / 2) };

  const pickDeepTiles = (count = 1) => {
    const taken = new Set(saved.pois.map((p) => tKey(p.x, p.y)));
    taken.add(tKey(start.x, start.y));
    if (saved.escapeHex) taken.add(tKey(saved.escapeHex.x, saved.escapeHex.y));
    const cands = [];
    for (let y = 2; y < rows - 2; y++) {
      for (let x = 2; x < cols - 2; x++) {
        const k = tKey(x, y);
        const tv = saved.terrain?.[k];
        if (!tv || tv === "blocking" || tv === "border" || tv === "wall" || taken.has(k)) continue;
        cands.push({ x, y, d: distDet(start, { x, y }) });
      }
    }
    cands.sort((a, b) => b.d - a.d);
    const chosen = [];
    for (const c of cands) {
      if (chosen.length >= count) break;
      if (chosen.every((o) => distDet(o, c) >= 3)) chosen.push(c);
    }
    while (chosen.length < count && cands.length > chosen.length) {
      const next = cands.find((c) => !chosen.includes(c));
      if (!next) break;
      chosen.push(next);
    }
    return chosen.length ? chosen : [{ x: Math.max(3, cols - 4), y: Math.floor(rows / 2) }];
  };

  for (const rawLead of store.leads) {
    if (!rawLead || typeof rawLead !== "object" || rawLead.status !== "active") continue;
    if (!rawLead.charterId && rawLead.kind !== "contract") continue;
    if (rawLead.debtContract || rawLead.chapterGate || rawLead.isMainQuest || String(rawLead.id || "").startsWith("ch_gate_lair_")) continue;
    const lead = upgradeLegacyQuestLead(rawLead);
    if (lead.objectiveType === "cull") continue;

    const sameCoords = typeof lead.targetQ === "number" && typeof lead.targetR === "number" &&
      wrapQ(pos.q) === wrapQ(lead.targetQ) && pos.r === lead.targetR;
    const sameName = lead.targetName && info?.name &&
      info.name.toLowerCase().includes(lead.targetName.toLowerCase());
    if (!sameCoords && !sameName) continue;

    if (lead.objectiveType === "delivery") {
      lead.status = "ready";
      saveState();
      continue;
    }

    if (lead.objectiveType === "sabotage") {
      const total = Math.max(1, Number(lead.targetCount) || 3);
      const doneIds = new Set(Array.isArray(lead.sabotagedIds) ? lead.sabotagedIds : []);
      const neededIndices = [];
      for (let i = 1; i <= total; i++) {
        const sid = `quest_sabotage_${lead.id}_${i}`;
        if (!doneIds.has(sid) && !saved.pois.some((p) => p && p.id === sid)) {
          neededIndices.push(i);
        }
      }
      if (neededIndices.length) {
        const spots = pickDeepTiles(neededIndices.length);
        neededIndices.forEach((num, idx) => {
          const spot = spots[idx % spots.length];
          saved.pois.push({
            id: `quest_sabotage_${lead.id}_${num}`,
            x: spot.x,
            y: spot.y,
            kind: "quest_sabotage",
            name: `${lead.sabotageObjectName || "Supply Crate"} #${num}`,
            icon: "🔥",
            questLeadId: lead.id
          });
        });
      }
      continue;
    }

    if (lead.objectiveType === "chest_loot") {
      const chestId = `quest_chest_${lead.id}`;
      if (saved.pois.some((p) => p && p.id === chestId)) continue;
      const spot = pickDeepTiles(1)[0];
      saved.pois.push({
        id: chestId,
        x: spot.x,
        y: spot.y,
        kind: "quest_chest",
        name: lead.chestName || "Hidden Quest Chest",
        icon: "📦",
        questLeadId: lead.id,
        questItem: lead.questItem || "Quest Artifact"
      });
    } else {
      const bossId = `quest_boss_${lead.id}`;
      if (saved.pois.some((p) => p && (p.id === bossId || p.contractId === lead.id))) continue;
      const spot = pickDeepTiles(1)[0];
      const bName = lead.bossName || lead.text.replace(/^(clear|slay|hunt|purge|recover[^a-z]+at)\s+/i, "").slice(0, 28).trim() || "Quest Target";
      const isBeast = /warg|wolf|beast|fang|ravager|matriarch|terror|hound|bear/i.test(bName);
      saved.pois.push({
        id: bossId,
        x: spot.x,
        y: spot.y,
        kind: "enemy",
        isBoss: true,
        name: bName,
        contractId: lead.id,
        questLeadId: lead.id,
        questItem: lead.questItem || "",
        icon: "☠️",
        enemies: [
          { name: bName, hp: 16, atk: 3, dmg: 4, range: 1, role: isBeast ? "beast" : "melee" },
          { name: isBeast ? "Pack Stalker" : "Raider Guard", hp: 9, atk: 2, dmg: 3, range: isBeast ? 1 : 2, role: isBeast ? "beast" : "archer" }
        ]
      });
    }
  }
}

export function stepCastleNpcs(playerPos) {
  if (!viewState?.inDetailMap || (viewState.mode !== "detail" && viewState.mode !== "explore")) return;
  const isCastle = Boolean(
    viewState.isCastle ||
    viewState.submapTemplate === "castle" ||
    /\b(castle|keep|citadel|mistwall|redoubt|hold|watchtower)\b/i.test(String(viewState.submapTitle || ""))
  );
  if (!isCastle || !Array.isArray(viewState.pois)) return;

  const cols = viewState.cols || 24;
  const rows = viewState.rows || 18;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]];
  const anchoredRoles = new Set(["lord", "king", "wizard", "merchant"]);
  const occupied = new Set(
    viewState.pois.filter(Boolean).map((p) => tKey(p.x, p.y))
  );
  if (playerPos) occupied.add(tKey(playerPos.x, playerPos.y));

  for (const p of viewState.pois) {
    if (!p || p.kind !== "npc" || anchoredRoles.has(p.role)) continue;
    if (Math.random() < 0.55) continue;
    const shuffled = [...dirs].sort(() => Math.random() - 0.5);
    for (const [dx, dy] of shuffled) {
      const nx = p.x + dx;
      const ny = p.y + dy;
      if (nx <= 1 || nx >= cols - 2 || ny <= 1 || ny >= rows - 2) continue;
      const k = tKey(nx, ny);
      if (occupied.has(k) || isBlocked(nx, ny)) continue;
      if (viewState.escapeHex && Math.hypot(nx - viewState.escapeHex.x, ny - viewState.escapeHex.y) < 2) continue;
      if (viewState.stairsHex && nx === viewState.stairsHex.x && ny === viewState.stairsHex.y) continue;
      occupied.delete(tKey(p.x, p.y));
      p.x = nx;
      p.y = ny;
      occupied.add(k);
      break;
    }
  }
}

// BEGIN_ROAD_DESIRE_V1
const _RD_DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const _RD_HUB_RE = /\b(aldervale|village|town|city|keep|castle|watchtower|elder\s*hall|waystation)\b/i;
const _RD_EXCLUDE_RE = /\b(ruin|crypt|tomb|barrow|cairn|cave|delve|camp|shrine|altar|lair|den|marsh|bog|rift)\b/i;

let _rdCacheSig = "";
let _rdCache = { edges: [], hexSet: new Set() };

function _rdWrapQ(q) {
  if (typeof wrapQ === "function") return wrapQ(q);
  const W = (typeof WORLD_WIDTH === "number" && WORLD_WIDTH > 0) ? WORLD_WIDTH : 192;
  return ((q % W) + W) % W;
}

function _rdDeltaQ(a, b) {
  if (typeof shortestDeltaQ === "function") return shortestDeltaQ(a, b);
  const W = (typeof WORLD_WIDTH === "number" && WORLD_WIDTH > 0) ? WORLD_WIDTH : 192;
  let d = _rdWrapQ(b) - _rdWrapQ(a);
  if (d > W / 2) d -= W;
  if (d < -W / 2) d += W;
  return d;
}

function _rdDist(a, b) {
  if (typeof axialDist === "function") {
    try {
      const d = axialDist(a, b);
      if (typeof d === "number" && Number.isFinite(d)) return d;
    } catch (_) {}
  }
  const dq = _rdDeltaQ(a.q || 0, b.q || 0);
  const dr = (b.r || 0) - (a.r || 0);
  return (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
}

function _rdIsDiscoveredHub(node) {
  if (!node || typeof node.q !== "number" || typeof node.r !== "number") return false;
  const status = String(node.status || "").toLowerCase();
  const isOrigin = (_rdWrapQ(node.q) === 0 && (node.r || 0) === 0);
  if (!isOrigin && status !== "discovered" && status !== "visited") return false;
  const blob = `${node.kind || ""} ${node.type || ""} ${node.name || ""}`.toLowerCase();
  if (_RD_EXCLUDE_RE.test(blob)) return false;
  return isOrigin || _RD_HUB_RE.test(blob);
}

function _rdHexLine(a, b) {
  const dqTotal = _rdDeltaQ(a.q, b.q);
  const drTotal = (b.r || 0) - (a.r || 0);
  const steps = Math.max(1, Math.round(_rdDist(a, b)));
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const qf = a.q + dqTotal * t;
    const rf = (a.r || 0) + drTotal * t;
    const sf = -qf - rf;
    let rq = Math.round(qf), rr = Math.round(rf), rs = Math.round(sf);
    const qd = Math.abs(rq - qf), rd = Math.abs(rr - rf), sd = Math.abs(rs - sf);
    if (qd > rd && qd > sd) rq = -rr - rs;
    else if (rd > sd) rr = -rq - rs;
    const wq = _rdWrapQ(rq);
    if (!pts.length || pts[pts.length - 1].q !== wq || pts[pts.length - 1].r !== rr) {
      pts.push({ q: wq, r: rr });
    }
  }
  return pts;
}

function _rdRouteLeg(a, b) {
  const dist = _rdDist(a, b);
  if (dist > 65) return _rdHexLine(a, b);

  const start = { q: _rdWrapQ(a.q), r: a.r || 0 };
  const goal = { q: _rdWrapQ(b.q), r: b.r || 0 };
  const sk = `${start.q},${start.r}`;
  const gk = `${goal.q},${goal.r}`;
  if (sk === gk) return [start];

  const open = [{ q: start.q, r: start.r, g: 0, f: _rdDist(start, goal) }];
  const came = new Map();
  const gScore = new Map([[sk, 0]]);
  const closed = new Set();
  const maxSpan = Math.ceil(dist * 1.6 + 6);

  let guard = 0;
  while (open.length && guard++ < 2400) {
    open.sort((x, y) => x.f - y.f);
    const cur = open.shift();
    const ck = `${cur.q},${cur.r}`;
    if (ck === gk) {
      const path = [];
      let p = { q: cur.q, r: cur.r };
      while (p) {
        path.push(p);
        const pk = `${p.q},${p.r}`;
        if (pk === sk) break;
        p = came.get(pk);
      }
      return path.reverse();
    }
    if (closed.has(ck)) continue;
    closed.add(ck);

    for (const [dq, dr] of _RD_DIRS) {
      const nq = _rdWrapQ(cur.q + dq);
      const nr = cur.r + dr;
      const nk = `${nq},${nr}`;
      if (closed.has(nk)) continue;
      if (_rdDist(start, { q: nq, r: nr }) > maxSpan) continue;

      const info = (typeof getOverworldHexInfo === "function") ? getOverworldHexInfo(nq, nr) : null;
      if (info?.impassable) continue;
      const kind = String(info?.kind || (typeof biomeAt === "function" ? biomeAt(nq, nr) : "meadow")).toLowerCase();
      let step = 1.0;
      if (kind === "ocean" || kind === "deep_water" || kind === "water" || kind === "lake") step = 14.0;
      else if (kind === "mtn" || kind === "mountain" || kind === "arctic_mtn") step = 5.5;
      else if (kind === "swamp" || kind === "marsh" || kind === "bog") step = 4.2;
      else if (kind === "river" || kind === "ford") step = 2.6;
      else if (kind === "forest" || kind === "woods") step = 1.25;

      const ng = (gScore.get(ck) ?? 1e9) + step;
      if (ng < (gScore.get(nk) ?? 1e9)) {
        came.set(nk, { q: cur.q, r: cur.r });
        gScore.set(nk, ng);
        open.push({ q: nq, r: nr, g: ng, f: ng + _rdDist({ q: nq, r: nr }, goal) * 1.15 });
      }
    }
  }
  return _rdHexLine(a, b);
}

export function getWayStations() {
  const list = (typeof store !== "undefined" && Array.isArray(store?.atlasState?.wayStations))
    ? store.atlasState.wayStations
    : [];
  return list.filter((w) => w && typeof w.q === "number" && typeof w.r === "number");
}

export function hasWayStationAt(q, r) {
  const wq = _rdWrapQ(q);
  return getWayStations().some((w) => _rdWrapQ(w.q) === wq && w.r === r);
}

export function establishWayStation(q, r) {
  if (typeof store === "undefined" || !store?.atlasState) return false;
  const wq = _rdWrapQ(q);
  if (!isRoadHex(wq, r)) return false;
  if (hasWayStationAt(wq, r)) return false;
  if (!Array.isArray(store.atlasState.wayStations)) store.atlasState.wayStations = [];
  store.atlasState.wayStations.push({ q: wq, r });
  _rdCacheSig = "";
  return true;
}

export function removeRoadAtHex(q, r) {
  if (typeof store === "undefined" || !store?.atlasState) return false;
  const wq = _rdWrapQ(q);
  const key = `${wq},${r}`;
  const hadRoad = isRoadHex(wq, r);
  const hadWs = hasWayStationAt(wq, r);
  if (!hadRoad && !hadWs) return false;

  if (!Array.isArray(store.atlasState.removedRoadHexes)) store.atlasState.removedRoadHexes = [];
  if (!store.atlasState.removedRoadHexes.includes(key)) {
    store.atlasState.removedRoadHexes.push(key);
  }
  if (hadWs && Array.isArray(store.atlasState.wayStations)) {
    store.atlasState.wayStations = store.atlasState.wayStations.filter(
      (w) => !(_rdWrapQ(w.q) === wq && w.r === r)
    );
  }
  _rdCacheSig = "";
  return true;
}

export function getOverworldRoadEdges() {
  const nodesMap = (typeof store !== "undefined" && store?.atlasState?.nodes) || {};
  const removedList = (typeof store !== "undefined" && Array.isArray(store?.atlasState?.removedRoadHexes))
    ? store.atlasState.removedRoadHexes
    : [];
  const removedSet = new Set(removedList);
  const wayStations = getWayStations();

  const rawHubs = Object.values(nodesMap).filter(_rdIsDiscoveredHub);
  const seenHubKeys = new Set(rawHubs.map((h) => `${_rdWrapQ(h.q)},${h.r}`));
  for (const ws of wayStations) {
    const wk = `${_rdWrapQ(ws.q)},${ws.r}`;
    if (!seenHubKeys.has(wk)) {
      seenHubKeys.add(wk);
      rawHubs.push({ q: _rdWrapQ(ws.q), r: ws.r, status: "discovered", kind: "waystation" });
    }
  }

  const hubs = rawHubs.sort((a, b) => `${_rdWrapQ(a.q)},${a.r}`.localeCompare(`${_rdWrapQ(b.q)},${b.r}`));

  if (hubs.length < 2) {
    _rdCacheSig = "";
    _rdCache = { edges: [], hexSet: new Set() };
    return [];
  }

  const sig = [
    hubs.map((h) => `${_rdWrapQ(h.q)},${h.r}:${h.status || ""}`).join("|"),
    removedList.slice().sort().join(","),
  ].join("##");

  if (sig === _rdCacheSig) return _rdCache.edges;
  _rdCacheSig = sig;

  // MST over discovered hubs + player way stations
  const connected = new Set([0]);
  const pairs = [];
  while (connected.size < hubs.length) {
    let best = null;
    for (const i of connected) {
      for (let j = 0; j < hubs.length; j++) {
        if (connected.has(j)) continue;
        const d = _rdDist(hubs[i], hubs[j]);
        if (!best || d < best.d) best = { i, j, d };
      }
    }
    if (!best) break;
    connected.add(best.j);
    pairs.push([hubs[best.i], hubs[best.j]]);
  }

  // One short loop chord per hub when a nearby hub exists (2..28 hexes)
  const seen = new Set(pairs.map(([a, b]) => {
    const k1 = `${_rdWrapQ(a.q)},${a.r}`, k2 = `${_rdWrapQ(b.q)},${b.r}`;
    return k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
  }));
  for (let i = 0; i < hubs.length; i++) {
    const peer = hubs
      .map((b, j) => ({ b, j, d: _rdDist(hubs[i], b) }))
      .filter((x) => x.j !== i && x.d >= 2 && x.d <= 28)
      .sort((x, y) => x.d - y.d)[0];
    if (peer) {
      const k1 = `${_rdWrapQ(hubs[i].q)},${hubs[i].r}`, k2 = `${_rdWrapQ(peer.b.q)},${peer.b.r}`;
      const ek = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
      if (!seen.has(ek)) {
        seen.add(ek);
        pairs.push([hubs[i], peer.b]);
      }
    }
  }

  const edgeMap = new Map();
  const hexSet = new Set();
  for (const [a, b] of pairs) {
    const path = _rdRouteLeg(a, b);
    for (let i = 0; i < path.length - 1; i++) {
      const p1 = path[i];
      const p2 = path[i + 1];
      const k1 = `${p1.q},${p1.r}`;
      const k2 = `${p2.q},${p2.r}`;
      if (k1 === k2) continue;
      // Skip any segment touching a player-removed road hex
      if (removedSet.has(k1) || removedSet.has(k2)) continue;
      const ek = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
      if (!edgeMap.has(ek)) {
        edgeMap.set(ek, { a: p1, b: p2, from: p1, to: p2 });
      }
      hexSet.add(k1);
      hexSet.add(k2);
    }
  }

  _rdCache = { edges: Array.from(edgeMap.values()), hexSet };
  return _rdCache.edges;
}

export function isRoadHex(q, r) {
  getOverworldRoadEdges();
  return _rdCache.hexSet.has(`${_rdWrapQ(q)},${r}`);
}
// END_ROAD_DESIRE_V1

export function isNearRoadHex(q, r, radius = 1) {
  try {
    if (typeof isRoadHex === "function" && isRoadHex(q, r)) return true;
    const edges = typeof getOverworldRoadEdges === "function" ? getOverworldRoadEdges() : [];
    const wq = typeof wrapQ === "function" ? wrapQ(q) : q;
    const center = { q: wq, r };
    const distFn = (a, b) => {
      if (typeof axialDist === "function") return axialDist(a, b);
      const dq = (b.q || 0) - (a.q || 0);
      const dr = (b.r || 0) - (a.r || 0);
      return (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
    };
    for (const e of edges) {
      for (const pt of [e?.a || e?.from, e?.b || e?.to]) {
        if (!pt || typeof pt.q !== "number") continue;
        const pWrap = { q: typeof wrapQ === "function" ? wrapQ(pt.q) : pt.q, r: pt.r || 0 };
        if (distFn(center, pWrap) <= radius) return true;
      }
    }
  } catch (_) {}
  return false;
}
