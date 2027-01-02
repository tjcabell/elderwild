// ============================================================================
// Elderwild Local Submap (Town / Castle / Dungeon) & Tactical Combat Renderer
// ============================================================================
import { store, SWORD_TECH_BY_ID, BOW_TECH_BY_ID, DAGGER_TECH_BY_ID } from "./state.js";
import { viewState, DETAIL_R, DETAIL_TERRAIN, detHexToPx, distDet, tKey, getTerrain, isBlocked, getBiomeFill, hasLineOfSight } from "./world.js";
import { combat, weaponInfo } from "./combat.js";
import { playDiceSfx } from "./audio.js";
import { DETAIL_POI_META, classifyDetailPoi, drawDetailPoiIcon, drawPlayerToken, classifyCombatRole, drawCombatUnitToken } from "./render-icons.js";
import { traceHex, isSubmapGlobeActive, submapCurvePt, getDetailTileLift, drawDetailHexSkirt, getSnowCoverAlpha, syncWeatherPill, drawOverworldWeather, drawNightLightingPass, drawFullMoonShimmer } from "./render-overworld.js";
import { isShelteredFromWeather, getTimeOfDayState, getOverworldWeatherState } from "./weather.js";
import { isSupportedCombatFxStyle, getCombatFxAnimState, getFireballAnimState, getSnowballAnimState, drawCombatFX } from "./render-combat-fx.js";
import { hideRadarCompass } from "./radar-compass.js";
export { getCombatFxAnimState, getFireballAnimState, getSnowballAnimState };

const COMBAT_ROLE_META = {
  melee:   { label: "Melee",    color: "#fecaca", allyColor: "#bfdbfe" },
  ranged:  { label: "Ranged",   color: "#fde68a", allyColor: "#bae6fd" },
  healer:  { label: "Healer",   color: "#86efac", allyColor: "#86efac" },
  caster:  { label: "Caster",   color: "#e9d5ff", allyColor: "#ddd6fe" },
  stalker: { label: "Skirmisher", color: "#fed7aa", allyColor: "#a5f3fc" },
  beast:   { label: "Beast", color: "#fca5a5", allyColor: "#a5f3fc" }
};


const COMBAT_BIOME_THEMES = {
  forest:  { base: "#243b2a", alt: "#2c4732", border: "#4d7c56", prop: "🌲", accent: "rgba(74, 222, 128, 0.08)" },
  plains:  { base: "#3a4a2b", alt: "#455833", border: "#7c9456", prop: "", accent: "rgba(250, 204, 21, 0.07)" },
  hills:   { base: "#3d3d45", alt: "#4a4954", border: "#787688", prop: "🪨", accent: "rgba(148, 163, 184, 0.08)" },
  swamp:   { base: "#23332d", alt: "#2b3f37", border: "#4b6b5c", prop: "🪷", accent: "rgba(45, 212, 191, 0.07)" },
  coast:   { base: "#2d4652", alt: "#365664", border: "#6798ad", prop: "🐚", accent: "rgba(125, 211, 252, 0.09)" },
  arctic:  { base: "#394856", alt: "#47596a", border: "#94b3cc", prop: "❄️", accent: "rgba(224, 242, 254, 0.12)" },
  desert:  { base: "#5b462a", alt: "#6b5332", border: "#b48a4a", prop: "🌵", accent: "rgba(251, 191, 36, 0.09)" },
  dungeon: { base: "#1d1b22", alt: "#26232d", border: "#575066", prop: "🦴", accent: "rgba(168, 85, 247, 0.06)" },
  town:    { base: "#3a352f", alt: "#474139", border: "#9c8762", prop: "🛢️", accent: "rgba(251, 191, 36, 0.09)" }
};

function getCombatArenaTheme() {
  const ctx = combat?.arenaContext || {};
  if (ctx.sourceMode === "detail") {
    if (ctx.submapTemplate === "dungeon") return COMBAT_BIOME_THEMES.dungeon;
    if (ctx.submapTemplate === "village" || ctx.submapTemplate === "town" || ctx.submapTemplate === "city") {
      return COMBAT_BIOME_THEMES.town;
    }
  }
  const key = String(ctx.biomeKey || "plains").toLowerCase();
  for (const k of Object.keys(COMBAT_BIOME_THEMES)) {
    if (key.includes(k)) return COMBAT_BIOME_THEMES[k];
  }
  return COMBAT_BIOME_THEMES.plains;
}


function drawBiomeEdgeTexture(ctx, sx, sy, radius, biomeKey) {
  const key = String(biomeKey || "plains").toLowerCase();
  const palettes = {
    forest: { fill: "#1b3624", stroke: "#3b6e4c", mark: "rgba(187, 247, 208, 0.22)" },
    meadow: { fill: "#3c4d2b", stroke: "#7a9658", mark: "rgba(236, 252, 203, 0.22)" },
    plains: { fill: "#474c2f", stroke: "#8a8f5c", mark: "rgba(254, 249, 195, 0.20)" },
    mtn:    { fill: "#373c47", stroke: "#6b7280", mark: "rgba(226, 232, 240, 0.22)" },
    moor:   { fill: "#283833", stroke: "#527369", mark: "rgba(153, 246, 228, 0.18)" },
    river:  { fill: "#1b394a", stroke: "#3e7d9e", mark: "rgba(186, 230, 253, 0.24)" },
    ford:   { fill: "#274452", stroke: "#5b91a8", mark: "rgba(224, 242, 254, 0.24)" },
    town:   { fill: "#3f382e", stroke: "#8c7756", mark: "rgba(254, 243, 199, 0.20)" }
  };
  const pal = palettes[key] || palettes.plains;

  ctx.save();
  traceHex(ctx, sx, sy, radius);
  ctx.fillStyle = pal.fill;
  ctx.fill();
  ctx.clip();

  ctx.strokeStyle = pal.mark;
  ctx.lineWidth = 1.25;
  if (key === "forest") {
    for (let i = -2; i <= 2; i++) {
      const ox = sx + i * 11;
      ctx.beginPath();
      ctx.moveTo(ox - 5, sy + 7);
      ctx.lineTo(ox, sy - 6);
      ctx.lineTo(ox + 5, sy + 7);
      ctx.stroke();
    }
  } else if (key === "river" || key === "ford") {
    for (let y = -14; y <= 14; y += 9) {
      ctx.beginPath();
      ctx.moveTo(sx - radius, sy + y);
      ctx.quadraticCurveTo(sx - radius * 0.35, sy + y - 3.5, sx, sy + y);
      ctx.quadraticCurveTo(sx + radius * 0.35, sy + y + 3.5, sx + radius, sy + y);
      ctx.stroke();
    }
  } else if (key === "mtn") {
    for (let i = -1; i <= 1; i++) {
      const ox = sx + i * 14;
      ctx.beginPath();
      ctx.moveTo(ox - 7, sy + 8);
      ctx.lineTo(ox, sy - 7);
      ctx.lineTo(ox + 7, sy + 8);
      ctx.stroke();
    }
  } else {
    ctx.beginPath();
    ctx.moveTo(sx - radius, sy - 6); ctx.lineTo(sx + radius, sy + 8);
    ctx.moveTo(sx - radius * 0.5, sy + 10); ctx.lineTo(sx + radius * 0.6, sy - 10);
    ctx.stroke();
  }

  ctx.restore();
  traceHex(ctx, sx, sy, radius);
  ctx.strokeStyle = pal.stroke;
  ctx.lineWidth = 1.3;
  ctx.stroke();
}


function drawCastleFortressOverlay(ctx, w, h, camX, camY) {
  const isCastleView = Boolean(
    viewState.isCastle ||
    /\b(castle|keep|citadel|mistwall|hold)\b/i.test(String(viewState.submapTitle || ""))
  );
  if (!isCastleView || viewState.mode === "overworld") return;

  const cols = viewState.cols || 24;
  const rows = viewState.rows || 18;
  const corners = [
    { x: 1, y: 1 },
    { x: cols - 2, y: 1 },
    { x: 1, y: rows - 2 },
    { x: cols - 2, y: rows - 2 }
  ];

  ctx.save();
  // Corner flag icons removed
  ctx.restore();
}


export function isCastleFullyLitView() {
  return Boolean(
    viewState.isCastle ||
    viewState.submapTemplate === "castle" ||
    viewState.settlementTier === "castle" ||
    viewState.settlementTier === "royal_castle" ||
    /\b(castle|keep|citadel|mistwall|redoubt|hold|watchtower)\b/i.test(String(viewState.submapTitle || ""))
  );
}

export function isCastleSubmapView() {
  return Boolean(
    viewState.isCastle ||
    viewState.submapTemplate === "castle" ||
    viewState.settlementTier === "castle" ||
    viewState.settlementTier === "royal_castle" ||
    /\b(castle|keep|citadel|mistwall|redoubt|hold)\b/i.test(String(viewState.submapTitle || ""))
  );
}

export function isRuinSubmapView(vs = viewState, arenaCtx = combat?.arenaContext) {
  if (vs === viewState && isCastleSubmapView()) return false;
  const tpl = String(vs?.submapTemplate || "").toLowerCase();
  const aTpl = String(arenaCtx?.submapTemplate || "").toLowerCase();
  if (["castle", "village", "town", "city", "camp"].includes(tpl) || ["castle", "village", "town", "city", "camp"].includes(aTpl)) {
    return false;
  }
  const title = String(vs?.submapTitle || arenaCtx?.title || "");
  if (/\b(cave|cavern|grotto|mine|den|castle|keep|citadel|watchtower|hold)\b/i.test(title) && !/\bruins?\b/i.test(title)) {
    return false;
  }
  return Boolean(
    tpl === "ruin" ||
    aTpl === "ruin" ||
    vs?.biomeKey === "ruin" ||
    arenaCtx?.biomeKey === "ruin" ||
    /\b(ruin|ruins|barrow|tomb|crypt|ossuary|temple|sanctum|vault|catacomb|monolith)\b/i.test(title)
  );
}

export function drawRuinWallHex(ctx, sx, sy, rHex, gx, gy, isCombat = false) {
  const h = (((gx * 73856093) ^ (gy * 19349663)) >>> 0);
  const baseShades = ["#6b604e", "#615747", "#736754", "#5a5142"];
  ctx.fillStyle = baseShades[h & 3];
  ctx.fill();

  ctx.save();
  ctx.clip();

  // Weathered irregular sandstone blocks with dark-umber mortar
  const brickH = Math.max(7, Math.round(rHex * 0.40));
  const brickW = Math.round(brickH * 1.65);
  let rowIdx = 0;
  for (let by = sy - rHex - brickH; by <= sy + rHex + brickH; by += brickH) {
    const xOff = (rowIdx % 2) * (brickW * 0.48) + (((h >> (rowIdx % 8)) & 3) - 1) * 1.6;
    let colIdx = 0;
    for (let bx = sx - rHex - brickW + xOff; bx <= sx + rHex + brickW; bx += brickW) {
      const cellH = ((h ^ ((rowIdx + 1) * 131 + (colIdx + 1) * 257)) >>> 0) % 10;
      if (cellH < 2) {
        ctx.fillStyle = "rgba(42, 34, 24, 0.34)";
        ctx.fillRect(bx + 1, by + 1, brickW - 2, brickH - 2);
      } else if (cellH === 9) {
        ctx.fillStyle = "rgba(232, 220, 192, 0.14)";
        ctx.fillRect(bx + 1, by + 1, brickW - 2, brickH - 2);
      }
      // Subtle sunlit top-left bevel catchlight
      ctx.strokeStyle = "rgba(232, 220, 192, 0.22)";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(bx + 1.5, by + brickH - 1.5);
      ctx.lineTo(bx + 1.5, by + 1.5);
      ctx.lineTo(bx + brickW - 1.5, by + 1.5);
      ctx.stroke();

      // Recessed dark-umber mortar seam
      ctx.strokeStyle = "rgba(34, 27, 20, 0.74)";
      ctx.lineWidth = 1.25;
      ctx.strokeRect(bx, by, brickW, brickH);
      colIdx++;
    }
    rowIdx++;
  }

  // Jagged diagonal fracture crack across the weathered masonry
  const flip = (h & 8) ? 1 : -1;
  ctx.strokeStyle = "rgba(20, 16, 12, 0.76)";
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.moveTo(sx - rHex * 0.58 * flip, sy - rHex * 0.55);
  ctx.lineTo(sx - rHex * 0.18 * flip, sy - rHex * 0.12);
  ctx.lineTo(sx + rHex * 0.08 * flip, sy + rHex * 0.06);
  ctx.lineTo(sx + rHex * 0.44 * flip, sy + rHex * 0.58);
  ctx.stroke();

  ctx.strokeStyle = "rgba(218, 200, 162, 0.20)";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(sx - rHex * 0.58 * flip + 1, sy - rHex * 0.55);
  ctx.lineTo(sx - rHex * 0.18 * flip + 1, sy - rHex * 0.12);
  ctx.lineTo(sx + rHex * 0.08 * flip + 1, sy + rHex * 0.06);
  ctx.lineTo(sx + rHex * 0.44 * flip + 1, sy + rHex * 0.58);
  ctx.stroke();

  // Subtle carved Warden geometric rune etched on ~22% of wall hexes
  if ((h % 100) < 22) {
    const rx = sx + ((h & 4) ? -3 : 3);
    const ry = sy + ((h & 16) ? -2 : 2);
    ctx.strokeStyle = "rgba(28, 22, 16, 0.55)";
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(rx, ry - 7);
    ctx.lineTo(rx + 5, ry);
    ctx.lineTo(rx, ry + 7);
    ctx.lineTo(rx - 5, ry);
    ctx.closePath();
    ctx.moveTo(rx, ry - 7);
    ctx.lineTo(rx, ry + 7);
    ctx.stroke();

    ctx.strokeStyle = "rgba(196, 174, 118, 0.44)";
    ctx.lineWidth = 0.95;
    ctx.stroke();
  }

  // Organic creeping sage/emerald moss tufts & small ivy tendril (~70% of walls)
  if ((h % 100) < 70) {
    const side = (h & 32) ? 1 : -1;
    const mx = sx + side * rHex * 0.42;
    const my = sy - rHex * 0.34;
    ctx.fillStyle = "#425e36";
    ctx.beginPath();
    ctx.arc(mx, my, 5.2, 0, Math.PI * 2);
    ctx.arc(mx - side * 5.2, my + 2.2, 3.8, 0, Math.PI * 2);
    ctx.arc(mx + side * 2.6, my + 5.8, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#537342";
    ctx.beginPath();
    ctx.arc(mx - side * 1.4, my - 1.2, 3.0, 0, Math.PI * 2);
    ctx.arc(mx - side * 5.6, my + 1.4, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#66874e";
    ctx.beginPath();
    ctx.arc(mx - side * 2.2, my - 2.0, 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Small creeping ivy tendril
    ctx.strokeStyle = "#425e36";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(mx + side * 2.2, my + 6.5);
    ctx.quadraticCurveTo(mx - side * 1.5, my + 12, mx + side * 1.2, my + 16.5);
    ctx.stroke();
  }

  ctx.restore();

  traceHex(ctx, sx, sy, rHex);
  ctx.strokeStyle = isCombat ? "rgba(214, 198, 165, 0.42)" : "rgba(214, 198, 165, 0.58)";
  ctx.lineWidth = 1.45;
  ctx.stroke();
}

export function drawRuinFloorHex(ctx, sx, sy, rHex, gx, gy, opts = {}) {
  const h = (((gx * 19349663) ^ (gy * 83492791)) >>> 0);
  const floorShades = ["#25211b", "#2a251e", "#221e19", "#2d2820"];
  ctx.fillStyle = floorShades[h & 3];
  ctx.fill();

  ctx.save();
  ctx.clip();

  // Irregular broken travertine flagstone slab seams
  const sx1 = sx + ((h % 7) - 3) * 1.6;
  const sy1 = sy + (((h >> 3) % 7) - 3) * 1.4;
  ctx.strokeStyle = "rgba(14, 11, 8, 0.52)";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(sx - rHex, sy1);
  ctx.lineTo(sx1, sy1 + 1.8);
  ctx.lineTo(sx + rHex, sy1 - 2.2);
  ctx.moveTo(sx1, sy - rHex);
  ctx.lineTo(sx1 - 1.5, sy1 + 1.8);
  ctx.lineTo(sx1 + 4.5, sy + rHex);
  ctx.stroke();

  ctx.strokeStyle = "rgba(214, 196, 162, 0.08)";
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(sx - rHex, sy1 + 1.1);
  ctx.lineTo(sx1, sy1 + 2.9);
  ctx.lineTo(sx + rHex, sy1 - 1.1);
  ctx.stroke();

  // Faded antique bronze-gold inlaid diamond mosaic (~22% of tiles)
  if ((h % 100) < 22) {
    ctx.strokeStyle = "rgba(186, 154, 92, 0.16)";
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(sx, sy - rHex * 0.56);
    ctx.lineTo(sx + rHex * 0.56, sy);
    ctx.lineTo(sx, sy + rHex * 0.56);
    ctx.lineTo(sx - rHex * 0.56, sy);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(sx, sy - rHex * 0.28);
    ctx.lineTo(sx + rHex * 0.28, sy);
    ctx.lineTo(sx, sy + rHex * 0.28);
    ctx.lineTo(sx - rHex * 0.28, sy);
    ctx.closePath();
    ctx.stroke();
  }

  // Subtle floor dressing only when tile is unoccupied
  if (!opts.occupied) {
    const roll = (h >>> 5) % 100;
    if (roll < 22) {
      // Corner moss tuft
      const side = (h & 4) ? 1 : -1;
      const mx = sx + side * rHex * 0.44;
      const my = sy + rHex * 0.34;
      ctx.fillStyle = "rgba(74, 108, 56, 0.55)";
      ctx.beginPath();
      ctx.arc(mx, my, 3.2, 0, Math.PI * 2);
      ctx.arc(mx - side * 2.8, my + 1.2, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (roll < 48) {
      // Scattered sandstone rubble chips + hairline crack
      ctx.fillStyle = "rgba(136, 122, 98, 0.45)";
      ctx.fillRect(sx - 6, sy + 5, 3.2, 2.4);
      ctx.fillRect(sx + 4, sy - 6, 2.6, 2.1);
      ctx.fillRect(sx + 1, sy + 7, 2.1, 1.8);
      ctx.strokeStyle = "rgba(14, 11, 8, 0.52)";
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(sx - 8, sy - 4);
      ctx.lineTo(sx - 2, sy + 1);
      ctx.lineTo(sx + 3, sy - 1);
      ctx.stroke();
    } else if (roll < 58) {
      // Faint broken column plinth ring near an edge
      const px = sx + ((h & 2) ? -1 : 1) * rHex * 0.28;
      const py = sy - rHex * 0.22;
      ctx.strokeStyle = "rgba(176, 156, 120, 0.24)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(px, py, 5.2, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  ctx.restore();

  traceHex(ctx, sx, sy, rHex);
  ctx.strokeStyle = opts.stroke || (opts.isCombat ? "rgba(239, 68, 68, 0.28)" : "rgba(176, 156, 120, 0.26)");
  ctx.lineWidth = opts.lineWidth || (opts.isCombat ? 1.25 : 1.0);
  ctx.stroke();
}

function drawCastleStoneHex(ctx, sx, sy, r, kind) {
  ctx.save();
  // Distinct contrast: solid walls read as raised light-gray masonry; passages/floors read as flat dark slate
  const isWall = (kind === "border" || kind === "wall" || kind === "blocked" || kind === "pillar");
  const baseFill = isWall
    ? "#475569"
    : (kind === "road" ? "#262a33" : (kind === "plaza" ? "#1e222a" : "#181b22"));
  const strokeCol = isWall ? "#94a3b8" : "#2f3542";
  const lineW = isWall ? 1.8 : 1.0;

  ctx.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = (Math.PI / 3) * k - Math.PI / 6;
    const px = sx + Math.cos(a) * r;
    const py = sy + Math.sin(a) * r;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = baseFill;
  ctx.fill();
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = lineW;
  ctx.stroke();

  if (isWall) {
    // Raised bevel masonry lines on solid wall hexes
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(sx - r * 0.45, sy - r * 0.15);
    ctx.lineTo(sx + r * 0.45, sy - r * 0.15);
    ctx.moveTo(sx - r * 0.5, sy + r * 0.22);
    ctx.lineTo(sx + r * 0.5, sy + r * 0.22);
    ctx.moveTo(sx - r * 0.1, sy - r * 0.52);
    ctx.lineTo(sx - r * 0.1, sy - r * 0.15);
    ctx.moveTo(sx + r * 0.18, sy - r * 0.15);
    ctx.lineTo(sx + r * 0.18, sy + r * 0.22);
    ctx.stroke();
  } else {
    // Subtle recessed flagstone seam on walkable passage hexes
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(sx - r * 0.35, sy);
    ctx.lineTo(sx + r * 0.35, sy);
    ctx.stroke();
  }
  ctx.restore();
}


// ============================================================================
// Full-Hex Procedural Tile Textures for Detail & Combat Maps
// ============================================================================
const _detailTexCache = new Map();

function getDetailTilePattern(ctx, biomeKey, tType = "neutral") {
  const b = String(biomeKey || "forest").toLowerCase();
  const t = String(tType || "neutral").toLowerCase();
  const cacheKey = `${b}|${t}`;
  if (_detailTexCache.has(cacheKey)) return _detailTexCache.get(cacheKey);

  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");

  // Biome-grounded rich dark palettes (keeps combat tokens & reachable rings crisp)
  let base = "#202721", grainA = "rgba(255,255,255,0.055)", grainB = "rgba(0,0,0,0.20)", motif = "turf";
  if (/dungeon|ruin|cave|delve|crypt|vault|castle|tower/.test(b)) {
    base = "#26262d"; grainA = "rgba(228,228,231,0.065)"; grainB = "rgba(0,0,0,0.26)"; motif = "stone";
  } else if (/mtn|high|crag|ridge|peak/.test(b)) {
    base = "#2e2d2b"; grainA = "rgba(218,214,205,0.075)"; grainB = "rgba(0,0,0,0.26)"; motif = "rock";
  } else if (/badlands/.test(b)) {
    base = "#3a251c"; grainA = "rgba(232,168,124,0.08)"; grainB = "rgba(0,0,0,0.24)"; motif = "rock";
  } else if (/tundra|arctic/.test(b)) {
    base = "#2f3c42"; grainA = "rgba(226,242,252,0.08)"; grainB = "rgba(0,0,0,0.20)"; motif = "rock";
  } else if (/moor|bog|mire|marsh|swamp/.test(b)) {
    base = "#1d2b24"; grainA = "rgba(154,210,180,0.065)"; grainB = "rgba(0,0,0,0.24)"; motif = "peat";
  } else if (/meadow|plains|vale|field/.test(b)) {
    base = "#2a311e"; grainA = "rgba(218,216,138,0.075)"; grainB = "rgba(0,0,0,0.18)"; motif = "turf";
  } else if (/taiga/.test(b)) {
    base = "#1a2924"; grainA = "rgba(148,204,180,0.065)"; grainB = "rgba(0,0,0,0.22)"; motif = "moss";
  } else if (/forest|woods|grove/.test(b)) {
    base = "#1c2a1f"; grainA = "rgba(142,208,148,0.065)"; grainB = "rgba(0,0,0,0.22)"; motif = "moss";
  } else if (/river|ford|water|dock|lake|sea/.test(b)) {
    base = "#162e3d"; grainA = "rgba(140,220,255,0.09)"; grainB = "rgba(0,0,0,0.22)"; motif = "water";
  }

  // Slight tonal shift for tactical terrain types
  if (t === "high") base = motif === "stone" ? "#34343e" : "#35392a";
  else if (t === "cover") base = motif === "stone" ? "#1e1f26" : "#18261a";

  g.fillStyle = base;
  g.fillRect(0, 0, size, size);

  // Deterministic PRNG per (biome, terrain)
  let seed = 2166136261 >>> 0;
  for (let i = 0; i < cacheKey.length; i++) {
    seed ^= cacheKey.charCodeAt(i);
    seed = Math.imul(seed, 16777619) >>> 0;
  }
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Soft sunlit/shaded mottling patches
  for (let i = 0; i < 18; i++) {
    g.fillStyle = i % 2 === 0 ? grainA : grainB;
    g.beginPath();
    g.ellipse(rnd() * size, rnd() * size, 10 + rnd() * 18, 6 + rnd() * 12, rnd() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }

  // Base organic speckle across entire tile
  for (let i = 0; i < 280; i++) {
    const x = rnd() * size, y = rnd() * size;
    const w = 1 + rnd() * 2.5, h = 1 + rnd() * 2.5;
    g.fillStyle = rnd() > 0.45 ? grainB : grainA;
    g.fillRect(x, y, w, h);
  }

  // Subtle biome surface texture strokes (seamless, low-contrast)
  g.lineWidth = 1;
  if (motif === "stone" || motif === "rock") {
    g.strokeStyle = grainA;
    for (let i = 0; i < 18; i++) {
      const x = rnd() * size, y = rnd() * size;
      const len = 10 + rnd() * 18;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + len, y + (rnd() - 0.5) * 6);
      g.stroke();
    }
    if (motif === "stone") {
      // Beveled flagstone seams
      for (let y = 0; y < size; y += 32) {
        g.strokeStyle = "rgba(0,0,0,0.28)";
        g.beginPath(); g.moveTo(0, y); g.lineTo(size, y); g.stroke();
        g.strokeStyle = "rgba(255,255,255,0.045)";
        g.beginPath(); g.moveTo(0, y + 1); g.lineTo(size, y + 1); g.stroke();
        const off = ((y / 32) % 2) * 16;
        for (let x = off; x < size; x += 32) {
          g.strokeStyle = "rgba(0,0,0,0.26)";
          g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke();
        }
      }
    }
  } else if (motif === "water") {
    g.strokeStyle = grainA;
    for (let y = 10; y < size; y += 18) {
      g.beginPath();
      for (let x = 0; x <= size; x += 8) {
        const wy = y + Math.sin((x / size) * Math.PI * 2 + y * 0.2) * 2.4;
        if (x === 0) g.moveTo(x, wy); else g.lineTo(x, wy);
      }
      g.stroke();
    }
  } else {
    // Turf / moss / peat: directional grass tufts + subtle wildflowers / fallen leaves
    g.strokeStyle = grainA;
    for (let i = 0; i < 60; i++) {
      const x = rnd() * size, y = rnd() * size;
      const h = 3.5 + rnd() * 4.5;
      const lean = (rnd() - 0.5) * 3.5;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + lean, y - h);
      g.stroke();
    }
    if (t === "cover") {
      for (let i = 0; i < 12; i++) {
        g.fillStyle = "rgba(180, 128, 62, 0.14)";
        g.beginPath(); g.ellipse(rnd() * size, rnd() * size, 2.5, 1.5, rnd() * 3, 0, Math.PI * 2); g.fill();
      }
    } else if (motif === "turf") {
      for (let i = 0; i < 8; i++) {
        g.fillStyle = "rgba(240, 224, 120, 0.18)";
        g.beginPath(); g.arc(rnd() * size, rnd() * size, 1.4, 0, Math.PI * 2); g.fill();
      }
    }
  }

  // Subtle contour hatch for high ground or dappled shade for cover
  if (t === "high") {
    g.strokeStyle = "rgba(255, 255, 255, 0.05)";
    for (let i = -size; i < size * 2; i += 12) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i + size, size); g.stroke();
    }
  } else if (t === "cover") {
    for (let i = 0; i < 18; i++) {
      g.fillStyle = "rgba(0, 0, 0, 0.16)";
      g.beginPath();
      g.arc(rnd() * size, rnd() * size, 3 + rnd() * 4, 0, Math.PI * 2);
      g.fill();
    }
  }

  const pat = ctx.createPattern(c, "repeat") || base;
  _detailTexCache.set(cacheKey, pat);
  return pat;
}


function getOverworldCombatTilePalette(biomeKey, tType, fallbackPal) {
  const b = String(biomeKey || "meadow").toLowerCase();
  const table = {
    meadow:   { neutral: ["#86aa54", "#607d39"], high: ["#a3c26e", "#769448"], rough: ["#6e8844", "#4f642f"], blocking: ["#4f5d44", "#35402e"] },
    plains:   { neutral: ["#a3b05d", "#7a8542"], high: ["#bcc876", "#8f9a54"], rough: ["#8a904b", "#646934"], blocking: ["#605e4a", "#414033"] },
    forest:   { neutral: ["#4f7841", "#35552c"], high: ["#689256", "#486a3a"], rough: ["#3f6135", "#2a4423"], blocking: ["#2d4528", "#1c2d19"] },
    taiga:    { neutral: ["#446958", "#2d4a3d"], high: ["#5c8472", "#3f6052"], rough: ["#375749", "#243b31"], blocking: ["#2b4038", "#1b2a25"] },
    moor:     { neutral: ["#5a6e4c", "#3f4f35"], high: ["#748761", "#546446"], rough: ["#48583e", "#313d2a"], blocking: ["#3a4437", "#262d24"] },
    swamp:    { neutral: ["#496348", "#324532"], high: ["#617b5b", "#455a41"], rough: ["#384d39", "#263627"], blocking: ["#2d3b2f", "#1d271f"] },
    marsh:    { neutral: ["#4c684f", "#344a37"], high: ["#658163", "#496048"], rough: ["#3b5340", "#28392c"], blocking: ["#314036", "#212c25"] },
    mtn:      { neutral: ["#8a8274", "#625c51"], high: ["#a49b8b", "#7a7367"], rough: ["#726b5f", "#514c44"], blocking: ["#4f4a44", "#34312d"] },
    crag:     { neutral: ["#66625d", "#484542"], high: ["#827c75", "#5f5a55"], rough: ["#54514d", "#3a3836"], blocking: ["#393735", "#242322"] },
    hills:    { neutral: ["#8f985c", "#697141"], high: ["#a9b274", "#7f8752"], rough: ["#767c4b", "#545935"], blocking: ["#565545", "#39392e"] },
    desert:   { neutral: ["#cfa865", "#9f7f46"], high: ["#e2c07e", "#b5955a"], rough: ["#b59052", "#886b39"], blocking: ["#856840", "#5d492d"] },
    badlands: { neutral: ["#b56d49", "#834c31"], high: ["#cc855f", "#996043"], rough: ["#98593c", "#6d3e28"], blocking: ["#663e2d", "#45291e"] },
    tundra:   { neutral: ["#9db2b0", "#718685"], high: ["#b9cdcb", "#8ba19f"], rough: ["#829796", "#5c6e6d"], blocking: ["#5b696b", "#3d484a"] },
    arctic:   { neutral: ["#d2e1ed", "#9fb4c6"], high: ["#e8f2f9", "#b8cce0"], rough: ["#b4c7d6", "#879cb0"], blocking: ["#768b9e", "#526373"] },
    river:    { neutral: ["#3e7a96", "#275469"], high: ["#6f958a", "#4e7066"], rough: ["#2f6480", "#1e4459"], blocking: ["#3e535d", "#28373e"] },
    ford:     { neutral: ["#5d939e", "#3f6d78"], high: ["#82a288", "#5f7a64"], rough: ["#497a87", "#30555f"], blocking: ["#465c62", "#2e3d42"] },
    lake:     { neutral: ["#346f91", "#204b66"], high: ["#668d86", "#466862"], rough: ["#285b7a", "#193d54"], blocking: ["#384d59", "#24333b"] },
    sea:      { neutral: ["#285a7c", "#183b54"], high: ["#5a7c82", "#3e5b61"], rough: ["#1e4766", "#112e45"], blocking: ["#314350", "#1f2c36"] },
  };
  const set = table[b] || table.meadow;
  const pair = set[tType] || set.neutral;
  if (!pair) return fallbackPal;

  // Frost over dry open-air battle tiles when snow is active
  const snowA = (typeof getSnowCoverAlpha === "function") ? getSnowCoverAlpha() : 0;
  const isWater = b === "river" || b === "ford" || b === "lake" || b === "sea";
  if (snowA > 0.25 && !isWater) {
    if (tType === "blocking") return { ...fallbackPal, fill: "#7a8b9c", stroke: "#58697a" };
    if (tType === "high")     return { ...fallbackPal, fill: "#e6f0fa", stroke: "#b0c6db" };
    if (tType === "rough")    return { ...fallbackPal, fill: "#c6d7e6", stroke: "#96aec4" };
    return { ...fallbackPal, fill: "#dce8f4", stroke: "#a8bfd4" };
  }
  return { ...fallbackPal, fill: pair[0], stroke: pair[1] };
}

export function drawDetailAndCombat(ctx, w, h, overlays = {}) {
  hideRadarCompass();
  if (typeof syncWeatherPill === "function") syncWeatherPill(combat.active ? combat.arenaContext : null);
  const __subW = w, __subH = h;
  const __sc = (x, y) => (typeof submapCurvePt === "function") ? submapCurvePt(x, y, __subW, __subH) : { x, y };
  const isCombat = viewState.mode === "combat" && combat.active;
  const wInfo = weaponInfo();
  const allyMap = new Map(combat.allies.filter((a) => a.hp > 0 && !a.escaped).map((a) => [tKey(a.x, a.y), a]));
  const enMap = new Map(combat.enemies.filter((e) => e.hp > 0 && !e.escaped).map((e) => [tKey(e.x, e.y), e]));
  const poiMap = new Map(viewState.pois.map((p) => [tKey(p.x, p.y), p]));

  const camX = viewState.cam.x - viewState.pan.x;
  const camY = viewState.cam.y - viewState.pan.y;
  const __isOwBattle = isCombat && combat.arenaContext?.sourceMode === "overworld";
  const __owBattleBiome = combat.arenaContext?.biomeKey || viewState.biomeKey || "meadow";
  const __owBattleSnowA = (__isOwBattle && typeof getSnowCoverAlpha === "function") ? getSnowCoverAlpha() : 0;
  const __owBattleWater = __owBattleBiome === "river" || __owBattleBiome === "ford" || __owBattleBiome === "lake" || __owBattleBiome === "sea";
  const __owBattleStroke = (__owBattleSnowA > 0.35 && !__owBattleWater) ? "rgba(176, 200, 222, 0.65)" : ((typeof BIOME_STYLE !== "undefined" && BIOME_STYLE[__owBattleBiome]?.stroke) || "rgba(74, 52, 28, 0.34)");
  const fillOwBattleHex = (tTypeLocal, strokeCol = __owBattleStroke, lineW = 1.1, tx = 0, ty = 0) => {
    ctx.save();
    ctx.translate(w / 2 - camX, h / 2 - camY);
    ctx.fillStyle = getBiomeFill(ctx, __owBattleBiome);
    ctx.fill();
    ctx.restore();
    // Subtle per-tile shade variation for organic battlefield ground
    const bVar = (((tx * 73856093) ^ (ty * 19349663)) >>> 0) % 100;
    if (bVar < 28) {
      ctx.fillStyle = "rgba(255, 248, 214, 0.055)";
      ctx.fill();
    } else if (bVar > 72) {
      ctx.fillStyle = "rgba(12, 18, 22, 0.07)";
      ctx.fill();
    }
    if (tTypeLocal === "high") {
      ctx.fillStyle = "rgba(255, 250, 214, 0.22)";
      ctx.fill();
    } else if (tTypeLocal === "rough") {
      ctx.fillStyle = "rgba(46, 36, 22, 0.16)";
      ctx.fill();
    } else if (tTypeLocal === "blocking" || tTypeLocal === "border") {
      ctx.fillStyle = "rgba(28, 24, 20, 0.24)";
      ctx.fill();
    }
    if (__owBattleSnowA > 0.01) {
      if (!__owBattleWater) {
        const isHighRock = __owBattleBiome === "crag" || __owBattleBiome === "mtn";
        ctx.fillStyle = isHighRock
          ? `rgba(222, 234, 246, ${(0.76 * __owBattleSnowA).toFixed(3)})`
          : `rgba(241, 247, 254, ${(0.86 * __owBattleSnowA).toFixed(3)})`;
      } else {
        ctx.fillStyle = `rgba(26, 50, 74, ${(0.34 * __owBattleSnowA).toFixed(3)})`;
      }
      ctx.fill();
    }
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = lineW;
    ctx.stroke();
  };

  // Fill viewport around open-air towns, castles & battlefields with surrounding biome hexes (no black void)
  const __isUnderworldMap = viewState.submapTemplate === "dungeon"
    || viewState.submapTemplate === "ruin"
    || combat?.arenaContext?.submapTemplate === "dungeon"
    || /\b(crypt|barrow|tomb|cavern|delve|dungeon|ruin)\b/i.test(String(viewState.submapTitle || ""));
  const __fillOuterApron = !__isUnderworldMap && (!viewState.fogEnabled || __isOwBattle);
  if (__fillOuterApron) {
    const __apronBiome = (isCombat ? combat?.arenaContext?.biomeKey : null) || viewState.biomeKey || "meadow";
    const __apronSnowA = (typeof getSnowCoverAlpha === "function") ? getSnowCoverAlpha() : 0;
    const __apronWater = __apronBiome === "river" || __apronBiome === "ford" || __apronBiome === "lake" || __apronBiome === "sea";
    const __apronStroke = (__apronSnowA > 0.35 && !__apronWater)
      ? "rgba(176, 200, 222, 0.55)"
      : ((typeof BIOME_STYLE !== "undefined" && BIOME_STYLE[__apronBiome]?.stroke) || "rgba(74, 52, 28, 0.32)");
    const __detW = Math.sqrt(3) * DETAIL_R;
    const __rowH = DETAIL_R * 1.5;
    const __minX = Math.floor((camX - w / 2) / __detW) - 2;
    const __maxX = Math.ceil((camX + w / 2) / __detW) + 2;
    const __minY = Math.floor((camY - h / 2) / __rowH) - 2;
    const __maxY = Math.ceil((camY + h / 2) / __rowH) + 2;
    const __apronFill = getBiomeFill(ctx, __apronBiome);

    for (let ay = __minY; ay <= __maxY; ay++) {
      for (let ax = __minX; ax <= __maxX; ax++) {
        if (ax >= 0 && ax < viewState.cols && ay >= 0 && ay < viewState.rows) continue;
        const ap = detHexToPx(ax, ay);
        const asx = w / 2 + (ap.x - camX);
        const asy = h / 2 + (ap.y - camY);
        if (asx < -DETAIL_R * 2 || asx > w + DETAIL_R * 2 || asy < -DETAIL_R * 2 || asy > h + DETAIL_R * 2) continue;

        ctx.save();
        traceHex(ctx, asx, asy, DETAIL_R + 0.35);
        ctx.save();
        ctx.translate(w / 2 - camX, h / 2 - camY);
        ctx.fillStyle = __apronFill;
        ctx.fill();
        ctx.restore();

        if (__apronSnowA > 0.01) {
          if (!__apronWater) {
            const isHighRock = __apronBiome === "crag" || __apronBiome === "mtn";
            ctx.fillStyle = isHighRock
              ? `rgba(222, 234, 246, ${(0.76 * __apronSnowA).toFixed(3)})`
              : `rgba(241, 247, 254, ${(0.86 * __apronSnowA).toFixed(3)})`;
          } else {
            ctx.fillStyle = `rgba(26, 50, 74, ${(0.34 * __apronSnowA).toFixed(3)})`;
          }
          ctx.fill();
        }

        // Subtle outskirts shading so playable town inside the walls pops cleanly
        ctx.fillStyle = "rgba(18, 16, 12, 0.14)";
        ctx.fill();
        ctx.strokeStyle = __apronStroke;
        ctx.lineWidth = 1.0;
        ctx.stroke();

        // Occasional inked tree/brush tuft outside town walls on wooded/meadow biomes
        const hSeed = Math.imul(ax * 73856093 ^ ay * 19349663, 2654435761) >>> 0;
        if (!__apronWater && (__apronBiome === "forest" || __apronBiome === "taiga" || __apronBiome === "meadow") && (hSeed % 5 === 0)) {
          ctx.translate(asx, asy);
          ctx.strokeStyle = "rgba(44, 34, 22, 0.72)";
          ctx.lineWidth = 1.2;
          ctx.fillStyle = __apronSnowA > 0.45 ? "#cbd5e1" : (__apronBiome === "taiga" ? "#4b6b56" : "#5e7348");
          ctx.beginPath();
          ctx.arc(-4, -2, 5.2, 0, Math.PI * 2);
          ctx.arc(4, -2.5, 4.8, 0, Math.PI * 2);
          ctx.arc(0, -6.2, 5.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "#5a422b";
          ctx.fillRect(-1.5, 1.5, 3, 5);
        }
        ctx.restore();
      }
    }
  }

  for (let y = 0; y < viewState.rows; y++) {
    for (let x = 0; x < viewState.cols; x++) {
      const p = detHexToPx(x, y);
      const __sp = __sc(w / 2 + (p.x - camX), h / 2 + (p.y - camY));
      const sx = __sp.x; let sy = __sp.y;
      if (sx < -DETAIL_R * 2 || sx > w + DETAIL_R * 2 || sy < -DETAIL_R * 2 || sy > h + DETAIL_R * 2) continue;

      const k = tKey(x, y);
      const d = distDet(viewState.player, { x, y });
      const _isCastleLit = isCastleFullyLitView();
      const inVis = _isCastleLit || !viewState.fogEnabled || viewState.visible.has(k);
      const seen = !viewState.fogEnabled || inVis || viewState.explored.has(k);

      // Keep everything out of view completely hidden (no outlines or room silhouettes)
      if (!seen) continue;

      const tType = getTerrain(x, y);
      const __basePal = DETAIL_TERRAIN[tType] || DETAIL_TERRAIN.neutral;
      const pal = (isCombat && combat.arenaContext?.sourceMode === "overworld" && typeof getOverworldCombatTilePalette === "function")
        ? getOverworldCombatTilePalette(combat.arenaContext.biomeKey || viewState.biomeKey, tType, __basePal)
        : __basePal;
      const _forceCastlePaver = !isCombat && (viewState.isCastle || viewState.submapTemplate === "castle" || viewState.settlementTier === "castle" || viewState.settlementTier === "royal_castle" || /\b(castle|keep|citadel|mistwall|redoubt|hold)\b/i.test(String(viewState.submapTitle || "")));
      const _castleView = !isCombat && isCastleSubmapView();
      const _ruinView = isRuinSubmapView(viewState, combat.active ? combat.arenaContext : null);
      const _tileLift = getDetailTileLift(tType, _castleView);
      const __hexR = __isOwBattle ? (DETAIL_R + 0.35) : (DETAIL_R - 1.6);
      if (_tileLift > 0) {
        drawDetailHexSkirt(ctx, sx, sy, __hexR, _tileLift, tType, inVis ? 1 : 0.22, _ruinView ? "ruin" : null);
        sy -= _tileLift;
      }
      traceHex(ctx, sx, sy, __hexR);
      let _castleTileKind = null;
      if (_castleView && tType !== "road") {
        if (isBlocked(x, y) || tType === "border" || tType === "blocking") _castleTileKind = "wall";
        else if (tType === "high" || tType === "plaza" || tType === "road") _castleTileKind = "court";
        else _castleTileKind = "floor";
      }
      const isP = viewState.player.x === x && viewState.player.y === y;
      const isEsc = viewState.escapeHex.x === x && viewState.escapeHex.y === y;
      const isStairs = viewState.stairsHex && viewState.stairsHex.x === x && viewState.stairsHex.y === y;
      const al = (isCombat && inVis) ? allyMap.get(k) : null;
      const en = (isCombat && inVis) ? enMap.get(k) : null;
      const poi = (!isCombat && inVis) ? poiMap.get(k) : null;

      ctx.save();
      ctx.globalAlpha = inVis ? 1 : 0.22;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";

      if (isP) {
        // Keep the underlying floor tile visible beneath the borderless hero
        if (__isOwBattle) {
          fillOwBattleHex(tType, (isCombat && combat.bracing) ? "#60a5fa" : "rgba(74, 52, 28, 0.55)", (isCombat && combat.bracing) ? 2.6 : 1.2, x, y);
        } else if (_ruinView) {
          drawRuinFloorHex(ctx, sx, sy, __hexR, x, y, {
            occupied: true,
            isCombat,
            stroke: (isCombat && combat.bracing) ? "#60a5fa" : undefined,
            lineWidth: (isCombat && combat.bracing) ? 2.6 : 1.0,
          });
        } else {
          ctx.fillStyle = pal.fill;
          ctx.fill();
          ctx.strokeStyle = (isCombat && combat.bracing) ? "#60a5fa" : pal.stroke;
          ctx.lineWidth = (isCombat && combat.bracing) ? 2.6 : 1.1;
          ctx.stroke();
        }

        // Battle Cry warm golden aura + ring beneath hero
        if (isCombat && (combat.battleCryRounds || 0) > 0) {
          ctx.save();
          const cg = ctx.createRadialGradient(sx, sy, 4, sx, sy, DETAIL_R * 0.92);
          cg.addColorStop(0, "rgba(250, 204, 21, 0.36)");
          cg.addColorStop(0.65, "rgba(245, 158, 11, 0.16)");
          cg.addColorStop(1, "rgba(245, 158, 11, 0)");
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.arc(sx, sy, DETAIL_R * 0.92, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(250, 204, 21, 0.85)";
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(sx, sy, DETAIL_R * 0.66, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        if (isCombat && (combat.ironGuardRounds || 0) > 0) {
          ctx.save();
          ctx.strokeStyle = "rgba(96, 165, 250, 0.88)";
          ctx.lineWidth = 2.3;
          ctx.beginPath();
          ctx.arc(sx, sy, DETAIL_R * 0.72, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        if (isCombat && (combat.smokeVeilRounds || 0) > 0) {
          ctx.save();
          ctx.fillStyle = "rgba(51, 65, 85, 0.36)";
          ctx.strokeStyle = "rgba(103, 232, 249, 0.80)";
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.arc(sx, sy, DETAIL_R * 0.78, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        // Unified overworld hero silhouette (class-aware, borderless)
        ctx.save();
        ctx.translate(sx, sy + (isCombat ? -2 : 0));
        ctx.scale(1.18, 1.18);
        drawPlayerToken(ctx, 0, 0, "foot");
        ctx.restore();

        if (isCombat && (combat.battleCryRounds || 0) > 0) {
          ctx.save();
          ctx.font = "800 9px system-ui, sans-serif";
          ctx.fillStyle = "rgba(69, 26, 3, 0.92)";
          ctx.strokeStyle = "#facc15";
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(sx - 16, sy - DETAIL_R * 0.88, 32, 13, 5);
          else ctx.rect(sx - 16, sy - DETAIL_R * 0.88, 32, 13);
          ctx.fill(); ctx.stroke();
          ctx.fillStyle = "#fef08a";
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText("🔥+2", sx, sy - DETAIL_R * 0.88 + 6.5);
          ctx.restore();
        } else if (isCombat && ((combat.ironGuardRounds || 0) > 0 || (combat.smokeVeilRounds || 0) > 0 || (combat.envenomRounds || 0) > 0)) {
          const pillTxt = (combat.smokeVeilRounds || 0) > 0 ? "🌫️+3" : ((combat.ironGuardRounds || 0) > 0 ? "🛡️+2" : "☠️+2");
          const pillBorder = (combat.smokeVeilRounds || 0) > 0 ? "#67e8f9" : ((combat.ironGuardRounds || 0) > 0 ? "#60a5fa" : "#84cc16");
          ctx.save();
          ctx.font = "800 9px system-ui, sans-serif";
          ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
          ctx.strokeStyle = pillBorder;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(sx - 16, sy - DETAIL_R * 0.88, 32, 13, 5);
          else ctx.rect(sx - 16, sy - DETAIL_R * 0.88, 32, 13);
          ctx.fill(); ctx.stroke();
          ctx.fillStyle = "#f8fafc";
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText(pillTxt, sx, sy - DETAIL_R * 0.88 + 6.5);
          ctx.restore();
        }

        // Compact HP badge in combat mode only
        if (isCombat) {
          const hpTxt = String(store.character?.hp ?? 0) + (tType === "high" ? " ▲+2" : "");
          ctx.save();
          ctx.font = "800 10px system-ui, sans-serif";
          const pw = Math.max(22, ctx.measureText(hpTxt).width + 10);
          ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
          ctx.strokeStyle = combat.bracing ? "#60a5fa" : "#22c55e";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(sx - pw / 2, sy + 16, pw, 14, 5);
          else ctx.rect(sx - pw / 2, sy + 16, pw, 14);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "#ffffff";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(hpTxt, sx, sy + 23);
          ctx.restore();
        }
      } else if (al) {
        if (__isOwBattle) fillOwBattleHex(tType, undefined, undefined, x, y);
        else if (_ruinView) drawRuinFloorHex(ctx, sx, sy, __hexR, x, y, { occupied: true, isCombat });
        else { ctx.fillStyle = pal.fill; ctx.fill(); ctx.strokeStyle = isCombat ? "rgba(239, 68, 68, 0.24)" : pal.stroke; ctx.lineWidth = 1.1; ctx.stroke(); }
        if (isCombat && (combat.battleCryRounds || 0) > 0) {
          ctx.save();
          const cg = ctx.createRadialGradient(sx, sy, 4, sx, sy, DETAIL_R * 0.90);
          cg.addColorStop(0, "rgba(250, 204, 21, 0.34)");
          cg.addColorStop(0.65, "rgba(245, 158, 11, 0.14)");
          cg.addColorStop(1, "rgba(245, 158, 11, 0)");
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.arc(sx, sy, DETAIL_R * 0.90, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(250, 204, 21, 0.82)";
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.arc(sx, sy, DETAIL_R * 0.64, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        drawCombatUnitToken(ctx, sx, sy, al, true);
        if (isCombat && (combat.battleCryRounds || 0) > 0) {
          ctx.save();
          ctx.font = "800 9px system-ui, sans-serif";
          ctx.fillStyle = "rgba(69, 26, 3, 0.92)";
          ctx.strokeStyle = "#facc15";
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(sx - 16, sy - DETAIL_R * 0.88, 32, 13, 5);
          else ctx.rect(sx - 16, sy - DETAIL_R * 0.88, 32, 13);
          ctx.fill(); ctx.stroke();
          ctx.fillStyle = "#fef08a";
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText("🔥+2", sx, sy - DETAIL_R * 0.88 + 6.5);
          ctx.restore();
        }
      } else if (en) {
        if (__isOwBattle) fillOwBattleHex(tType, undefined, undefined, x, y);
        else if (_ruinView) drawRuinFloorHex(ctx, sx, sy, __hexR, x, y, { occupied: true, isCombat });
        else { ctx.fillStyle = pal.fill; ctx.fill(); ctx.strokeStyle = isCombat ? "rgba(239, 68, 68, 0.24)" : pal.stroke; ctx.lineWidth = 1.1; ctx.stroke(); }
        drawCombatUnitToken(ctx, sx, sy, en, false);
      } else if (poi) {
        if (poi.kind === "npc") {
          if (typeof _castleTileKind !== "undefined" && _castleTileKind) {
            drawCastleStoneHex(ctx, sx, sy, DETAIL_R - 1.6, _castleTileKind);
          } else if (_ruinView) {
            drawRuinFloorHex(ctx, sx, sy, __hexR, x, y, { occupied: true, isCombat });
          } else {
            ctx.fillStyle = pal.fill; ctx.fill();
            ctx.strokeStyle = pal.stroke; ctx.lineWidth = 1.1; ctx.stroke();
          }
          drawDetailPoiIcon(ctx, sx, sy, "npc", poi);
        } else {
          if (_ruinView) drawRuinFloorHex(ctx, sx, sy, __hexR, x, y, { occupied: true, isCombat });
          else { ctx.fillStyle = pal.fill; ctx.fill(); ctx.strokeStyle = isCombat ? "rgba(239, 68, 68, 0.24)" : pal.stroke; ctx.lineWidth = 1.1; ctx.stroke(); }
        drawDetailPoiIcon(ctx, sx, sy, classifyDetailPoi(poi), poi);
        }
      } else if (isStairs && !isCombat) {
        if (_ruinView) drawRuinFloorHex(ctx, sx, sy, __hexR, x, y, { occupied: true, isCombat });
        else { ctx.fillStyle = pal.fill; ctx.fill(); ctx.strokeStyle = isCombat ? "rgba(239, 68, 68, 0.24)" : pal.stroke; ctx.lineWidth = 1.1; ctx.stroke(); }
        drawDetailPoiIcon(ctx, sx, sy, "stairs");
      } else if (isEsc) {
        const _isCastleL2 = (viewState.isCastle || viewState.submapTemplate === "castle" || /\b(castle|keep|citadel|mistwall|redoubt|hold|watchtower)\b/i.test(String(viewState.submapTitle || ""))) && Number(viewState.submapLevel || 1) >= 2;
        if (__isOwBattle) fillOwBattleHex(tType);
        else if (_ruinView) drawRuinFloorHex(ctx, sx, sy, __hexR, x, y, { occupied: true, isCombat });
        else { ctx.fillStyle = pal.fill; ctx.fill(); ctx.strokeStyle = isCombat ? "rgba(239, 68, 68, 0.24)" : pal.stroke; ctx.lineWidth = 1.1; ctx.stroke(); }
        drawDetailPoiIcon(ctx, sx, sy, _isCastleL2 ? "stairs" : "exit");
      } else {
        const _isUnderworld = viewState.submapTemplate === "dungeon" || viewState.submapTemplate === "ruin" || combat?.arenaContext?.submapTemplate === "dungeon" || /\b(crypt|barrow|tomb|cavern|delve|dungeon|ruin)\b/i.test(String(viewState.submapTitle || ""));
        if (_ruinView && (isBlocked(x, y) || tType === "border" || tType === "blocking")) {
          // Distinctive overgrown weathered sandstone masonry for ruins
          drawRuinWallHex(ctx, sx, sy, DETAIL_R - 1.6, x, y, isCombat);
        } else if (_isUnderworld && (isBlocked(x, y) || tType === "border" || tType === "blocking")) {
          // Impassable crypt/dungeon wall: staggered white brick mortar over slate
          ctx.fillStyle = "#52525b";
          ctx.fill();
          ctx.save();
          ctx.clip();
          const rHex = DETAIL_R - 1.6;
          const brickH = Math.max(6, Math.round(rHex * 0.36));
          const brickW = Math.round(brickH * 1.9);
          ctx.strokeStyle = "rgba(248, 250, 252, 0.68)";
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          let rowIdx = 0;
          for (let by = sy - rHex - brickH; by <= sy + rHex + brickH; by += brickH) {
            ctx.moveTo(sx - rHex - brickW, by);
            ctx.lineTo(sx + rHex + brickW, by);
            const xOff = (rowIdx % 2) * (brickW * 0.5);
            for (let bx = sx - rHex - brickW + xOff; bx <= sx + rHex + brickW; bx += brickW) {
              ctx.moveTo(bx, by);
              ctx.lineTo(bx, by + brickH);
            }
            rowIdx++;
          }
          ctx.stroke();
          ctx.restore();
          traceHex(ctx, sx, sy, DETAIL_R - 1.6);
          ctx.strokeStyle = isCombat ? "rgba(248, 250, 252, 0.45)" : "rgba(226, 232, 240, 0.65)";
          ctx.lineWidth = 1.4;
          ctx.stroke();
        } else if (__isOwBattle && (tType === "border" || tType === "blocking" || isBlocked(x, y))) {
          fillOwBattleHex("blocking", "rgba(74, 52, 28, 0.52)", 1.2);
          ctx.save();
          ctx.translate(sx, sy);
          ctx.strokeStyle = "#3b2c1d";
          ctx.lineWidth = 1.35;
          if (__owBattleBiome === "forest" || __owBattleBiome === "taiga") {
            // Inked thicket / tree cluster cover
            ctx.fillStyle = "#5c6f46";
            ctx.beginPath(); ctx.arc(-5, -2, 6.5, 0, Math.PI * 2); ctx.arc(5, -3, 6, 0, Math.PI * 2); ctx.arc(0, -7, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.fillStyle = "#5a422b";
            ctx.fillRect(-2, 2, 4, 6);
          } else {
            // Inked boulder cover
            ctx.fillStyle = __owBattleSnowA > 0.35 ? "#cbd5e1" : "#8c8272";
            ctx.beginPath();
            ctx.moveTo(-10, 5); ctx.lineTo(-7, -5); ctx.lineTo(1, -8); ctx.lineTo(9, -3); ctx.lineTo(10, 5); ctx.closePath();
            ctx.fill(); ctx.stroke();
            ctx.strokeStyle = "rgba(255,255,255,0.35)";
            ctx.beginPath(); ctx.moveTo(-5, -3); ctx.lineTo(1, -6); ctx.lineTo(6, -2); ctx.stroke();
          }
          ctx.restore();
        } else if (isCombat && !["dungeon", "ruin"].includes(viewState.submapTemplate) && !["dungeon", "ruin"].includes(combat?.arenaContext?.submapTemplate) && (tType === "border" || tType === "blocking" || isBlocked(x, y))) {
          drawBiomeEdgeTexture(ctx, sx, sy, DETAIL_R - 1.6, combat?.arenaContext?.biomeKey || viewState.biomeKey);
        } else if ((viewState.submapTemplate === "dungeon" || viewState.submapTemplate === "ruin" || /\b(crypt|barrow|tomb|cavern|delve|dungeon|ruin)\b/i.test(String(viewState.submapTitle || ""))) && (isBlocked(x, y) || tType === "border" || tType === "blocking")) {
        // Impassable crypt/dungeon wall: raised lighter ashlar masonry
        ctx.fillStyle = "#475569";
        ctx.fill();
        ctx.save();
        ctx.clip();
        const rHex = DETAIL_R - 1.6;
        const brickH = Math.max(6, Math.round(rHex * 0.36));
        const brickW = Math.round(brickH * 1.9);
        ctx.strokeStyle = "rgba(241, 245, 249, 0.5)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        let rowIdx = 0;
        for (let by = sy - rHex - brickH; by <= sy + rHex + brickH; by += brickH) {
          ctx.moveTo(sx - rHex - brickW, by);
          ctx.lineTo(sx + rHex + brickW, by);
          const xOff = (rowIdx % 2) * (brickW * 0.5);
          for (let bx = sx - rHex - brickW + xOff; bx <= sx + rHex + brickW; bx += brickW) {
            ctx.moveTo(bx, by);
            ctx.lineTo(bx, by + brickH);
          }
          rowIdx++;
        }
        ctx.stroke();
        ctx.restore();
        traceHex(ctx, sx, sy, DETAIL_R - 1.6);
        ctx.strokeStyle = isCombat ? "rgba(248, 250, 252, 0.4)" : "#94a3b8";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        } else {
        if (__isOwBattle) {
          fillOwBattleHex(tType, __owBattleStroke, 1.1);
        } else if (_ruinView) {
          drawRuinFloorHex(ctx, sx, sy, DETAIL_R - 1.6, x, y, { occupied: false, isCombat });
        } else {
          const _texBiomeF = (viewState.submapTemplate === "dungeon" || viewState.submapTemplate === "ruin") ? viewState.submapTemplate : (combat?.arenaContext?.biomeKey || viewState.biomeKey);
          const _isCryptFloor = (viewState.submapTemplate === "dungeon" || viewState.submapTemplate === "ruin" || /\b(crypt|barrow|tomb|cavern|delve|dungeon|ruin)\b/i.test(String(viewState.submapTitle || "")));
          ctx.fillStyle = _isCryptFloor ? "#14171f" : ((tType === "road" || tType === "plaza") ? pal.fill : getDetailTilePattern(ctx, _texBiomeF, tType));
          ctx.fill();
          ctx.strokeStyle = isCombat ? "rgba(239, 68, 68, 0.24)" : (_isCryptFloor ? "rgba(100, 116, 139, 0.28)" : pal.stroke);
          ctx.lineWidth = isCombat ? 1.25 : (_isCryptFloor ? 0.9 : 1.1);
          ctx.stroke();
        }
        }
        if (tType === "road") {
          ctx.fillStyle = "rgba(214, 195, 165, 0.18)";
          ctx.fillRect(sx - 7, sy - 4, 5, 3);
          ctx.fillRect(sx + 2, sy + 2, 6, 3);
          ctx.fillRect(sx - 3, sy + 6, 4, 2.5);
        } else if (tType === "plaza") {
          ctx.strokeStyle = "rgba(214, 211, 209, 0.14)";
          ctx.lineWidth = 1;
          ctx.strokeRect(sx - 8, sy - 6, 7, 5);
          ctx.strokeRect(sx + 1, sy + 1, 7, 5);
        } else if (tType === "grass" && ((x * 7 + y * 13) % 3 === 0)) {
          ctx.strokeStyle = "rgba(134, 239, 172, 0.2)";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(sx - 3, sy + 4); ctx.lineTo(sx - 5, sy - 2);
          ctx.moveTo(sx + 2, sy + 4); ctx.lineTo(sx + 4, sy - 1);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  // Town atmospheric overlays: steady subtle warm lantern pools + Smithy chimney smoke wisps
  if (!isCombat && (viewState.submapTemplate === "village" || viewState.submapTemplate === "town" || viewState.submapTemplate === "city")) {
    const tNow = performance.now() * 0.001;
    for (const p of (viewState.pois || [])) {
      if (!p) continue;
      const pos = detHexToPx(p.x, p.y);
      const sx = w / 2 + (pos.x - camX), sy = h / 2 + (pos.y - camY);
      if (sx < -90 || sx > w + 90 || sy < -90 || sy > h + 90) continue;

      // Subtle steady amber lantern pools outside Tavern, Chapel, and Elder's Hall
      if (p.id === "poi_tavern" || p.id === "poi_chapel" || p.id === "poi_keep") {
        ctx.save();
        const rad = DETAIL_R * 1.45;
        const grad = ctx.createRadialGradient(sx, sy, 4, sx, sy, rad);
        grad.addColorStop(0, "rgba(251, 191, 36, 0.13)");
        grad.addColorStop(0.55, "rgba(245, 158, 11, 0.05)");
        grad.addColorStop(1, "rgba(245, 158, 11, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(sx, sy, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Drifting chimney smoke wisps off the Smithy roof
      if (p.id === "poi_smithy") {
        ctx.save();
        for (let i = 0; i < 3; i++) {
          const phase = (tNow * 0.45 + i * 0.33) % 1;
          const ox = sx + Math.sin(tNow * 1.4 + i * 2) * 7 + phase * 14;
          const oy = (sy - DETAIL_R * 1.35) - phase * 28;
          const r = 4 + phase * 8;
          ctx.fillStyle = `rgba(203, 213, 225, ${(1 - phase) * 0.28})`;
          ctx.beginPath();
          ctx.arc(ox, oy, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  // Location-aware combat arena tint & subtle cover props
  if (isCombat) {
    const theme = getCombatArenaTheme();
    const arenaCtx = combat?.arenaContext || {};
    arenaCtx.style = theme;
    arenaCtx.isRoad = arenaCtx.sourceHexTerrain === "road" || arenaCtx.sourceHexTerrain === "bridge";
    arenaCtx.props = arenaCtx.props || (() => {
      const occupied = new Set((combat.units || []).map((u) => `${u.x},${u.y}`));
      const out = [];
      let s = (Number(arenaCtx.seed) || 1337) >>> 0;
      const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      for (let i = 0; i < 4; i++) {
        const px = 1 + Math.floor(rnd() * Math.max(2, (viewState.cols || 8) - 2));
        const py = 1 + Math.floor(rnd() * Math.max(2, (viewState.rows || 6) - 2));
        if (!occupied.has(`${px},${py}`)) {
          occupied.add(`${px},${py}`);
          out.push({ x: px, y: py, icon: theme.prop, alpha: 0.42 + rnd() * 0.22 });
        }
      }
      return out;
    })();
    ctx.save();
    const tint = ctx.createLinearGradient(0, 0, 0, h);
    tint.addColorStop(0, theme.accent);
    tint.addColorStop(1, "rgba(10, 12, 16, 0.22)");
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, w, h);
    for (const pr of (arenaCtx.props || [])) {
      const pos = detHexToPx(pr.x, pr.y);
      const sx = w / 2 + (pos.x - camX), sy = h / 2 + (pos.y - camY);
      ctx.globalAlpha = pr.alpha;
      ctx.font = `${Math.round(DETAIL_R * 0.9)}px serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(pr.icon, sx, sy);
    }
    ctx.restore();
  }

  drawCastleFortressOverlay(ctx, w, h, camX, camY);
  if (viewState.isCampScene) overlays.drawCampgroundOverlay?.(ctx, w, h, camX, camY, isCombat);

  // Combat FX overlays
  const now = performance.now();
  if (isCombat && combat.startedAt) {
    const elapsed = now - combat.startedAt;
    if (elapsed >= 0 && elapsed < 950) {
      const t = elapsed / 950;
      combat.enemies.filter((e) => e.hp > 0 && !e.escaped).forEach((e) => {
        const ep = detHexToPx(e.x, e.y);
        const ex = w / 2 + (ep.x - camX), ey = h / 2 + (ep.y - camY);
        ctx.save();
        ctx.beginPath();
        ctx.arc(ex, ey, DETAIL_R * (0.65 + t * 1.45), 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(248, 113, 113, ${(1 - t).toFixed(2)})`;
        ctx.lineWidth = 3.2 * (1 - t * 0.5);
        ctx.stroke();
        ctx.restore();
      });
    }
    if (elapsed >= 0 && elapsed < 750) {
      const alpha = elapsed < 450 ? 1 : Math.max(0, 1 - (elapsed - 450) / 300);
      ctx.save();
      ctx.globalAlpha = alpha;
      const bw = 220, bh = 38, bx = w / 2 - bw / 2, by = Math.max(88, h * 0.16);
      ctx.fillStyle = "rgba(127, 29, 29, 0.92)";
      ctx.strokeStyle = "#f87171";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 19);
      ctx.fill(); ctx.stroke();
      ctx.font = "900 14px system-ui, sans-serif";
      ctx.fillStyle = "#fef2f2";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("⚔️ BATTLE START", w / 2, by + bh / 2);
      ctx.restore();
    }
  }
  combat.fxList.forEach((fx) => {
    const hasFrom = typeof fx.fromX === "number" && typeof fx.fromY === "number";
    const isRangedPos = hasFrom && (fx.fromX !== fx.x || fx.fromY !== fx.y);
    const hasCustomStyle = isSupportedCombatFxStyle(fx.fxStyle);
    if (hasCustomStyle) {
      const pTo = detHexToPx(fx.x, fx.y);
      const pFrom = hasFrom ? detHexToPx(fx.fromX, fx.fromY) : pTo;
      const fx1 = w / 2 + (pFrom.x - camX), fy1 = h / 2 + (pFrom.y - camY);
      const fx2 = w / 2 + (pTo.x - camX), fy2 = h / 2 + (pTo.y - camY);
      drawCombatFX(ctx, fx, fx1, fy1, fx2, fy2, now, DETAIL_R);
    } else if (isRangedPos) {
      const pFrom = detHexToPx(fx.fromX, fx.fromY);
      const pTo = detHexToPx(fx.x, fx.y);
      const fx1 = w / 2 + (pFrom.x - camX), fy1 = h / 2 + (pFrom.y - camY);
      const fx2 = w / 2 + (pTo.x - camX), fy2 = h / 2 + (pTo.y - camY);
      if (true) {
        const dx = fx2 - fx1, dy = fy2 - fy1;
        const distPx = Math.hypot(dx, dy) || 1;
        const nx = -dy / distPx, ny = dx / distPx;
        const curve = Math.min(34, distPx * 0.24);
        const cx = (fx1 + fx2) / 2 + nx * curve;
        const cy = (fy1 + fy2) / 2 + ny * curve;
        const totalDur = (fx.spinMs || 0) + (fx.holdMs || 0) || fx.dur || 600;
        const prog = Math.max(0, Math.min(1, (performance.now() - fx.start) / totalDur));
        const tCol = fx.tetherColor || "#f59e0b";
        ctx.save();
        ctx.strokeStyle = tCol;
        ctx.globalAlpha = 0.88;
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(fx1, fy1);
        ctx.quadraticCurveTo(cx, cy, fx2, fy2);
        ctx.stroke();
        ctx.setLineDash([]);
        // Animated chevron traveling along the curve
        const t = Math.min(0.92, prog * 1.4);
        const omt = 1 - t;
        const px = omt * omt * fx1 + 2 * omt * t * cx + t * t * fx2;
        const py = omt * omt * fy1 + 2 * omt * t * cy + t * t * fy2;
        const tx = 2 * omt * (cx - fx1) + 2 * t * (fx2 - cx);
        const ty = 2 * omt * (cy - fy1) + 2 * t * (fy2 - cy);
        const ang = Math.atan2(ty, tx);
        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.fillStyle = tCol;
        ctx.beginPath();
        ctx.moveTo(7, 0); ctx.lineTo(-5, -5); ctx.lineTo(-2.5, 0); ctx.lineTo(-5, 5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        // Pulsing target ring
        ctx.save();
        ctx.strokeStyle = tCol;
        ctx.globalAlpha = 0.7;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(fx2, fy2, DETAIL_R * 0.72, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
    const p = detHexToPx(fx.x, fx.y);
    const sx = w / 2 + (p.x - camX), sy = h / 2 + (p.y - camY);
    ctx.save();
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    if (fx.kind === "pop") {
      if (hasCustomStyle && isRangedPos && getCombatFxAnimState(fx, now).phase === "flight") {
        ctx.restore();
        return;
      }
      traceHex(ctx, sx, sy, DETAIL_R - 2);
      ctx.fillStyle = "rgba(9,9,12,0.9)"; ctx.fill(); ctx.strokeStyle = fx.color; ctx.lineWidth = 3; ctx.stroke();
      ctx.font = "900 15px system-ui, sans-serif"; ctx.fillStyle = fx.color; ctx.fillText(fx.text, sx, sy - 4);
      if (fx.subText) { ctx.font = "800 8.5px system-ui, sans-serif"; ctx.fillStyle = "#fff"; ctx.fillText(fx.subText, sx, sy + 11); }
    } else if (fx.kind === "dice") {
      const spinning = (now - fx.start) < fx.spinMs;
      if (spinning && now >= fx.nextTick) {
        fx.displayNum = Math.floor(Math.random() * 20) + 1;
        fx.ticks = (fx.ticks || 0) + 1;
        fx.angle = (fx.angle || 0) + 0.62;
        playDiceSfx("tick");
        fx.nextTick = now + Math.min(180, 42 + fx.ticks * 16);
      } else if (!spinning && !fx.sounded) {
        fx.sounded = true;
        playDiceSfx(fx.isCrit ? "crit" : (fx.isHit ? "hit" : "miss"));
      }
      const dieR = DETAIL_R - 4;
      const rot = spinning ? (fx.angle || 0) : 0;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rot);
      // Outer faceted d20 hexagon
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI / 3) * k - Math.PI / 2;
        const px = Math.cos(a) * dieR, py = Math.sin(a) * dieR;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = spinning
        ? "#291d08"
        : (fx.isCrit
          ? "#422006"
          : (fx.isHit
            ? (fx.mode === "enemy" ? "#450a0a" : (fx.mode === "ally" ? "#0c2e4e" : "#14532d"))
            : "#1e293b"));
      ctx.fill();
      ctx.strokeStyle = spinning ? "#facc15" : fx.color;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      // Inner triangular facet + spokes
      const inR = dieR * 0.56;
      const triPts = [];
      ctx.beginPath();
      for (let k = 0; k < 3; k++) {
        const a = (Math.PI * 2 / 3) * k - Math.PI / 2;
        const px = Math.cos(a) * inR, py = Math.sin(a) * inR;
        triPts.push([px, py]);
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = spinning ? "rgba(250,204,21,0.45)" : "rgba(255,255,255,0.28)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI / 3) * k - Math.PI / 2;
        const ox = Math.cos(a) * dieR, oy = Math.sin(a) * dieR;
        const tp = triPts[Math.floor(k / 2) % 3];
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(tp[0], tp[1]); ctx.stroke();
      }
      ctx.restore();
      const rollColor = spinning
        ? "#fef08a"
        : (fx.isCrit
          ? "#fde047"
          : (fx.isHit
            ? (fx.mode === "enemy" ? "#fca5a5" : (fx.mode === "ally" ? "#7dd3fc" : "#86efac"))
            : "#94a3b8"));
      ctx.font = "900 16px system-ui, sans-serif";
      ctx.fillStyle = rollColor;
      ctx.fillText(String(spinning ? fx.displayNum : fx.finalTotal), sx, sy - 2);
      if (!spinning) {
        ctx.font = "800 8.5px system-ui, sans-serif";
        ctx.fillStyle = fx.color;
        ctx.fillText(`${fx.label} ${fx.dmgText || ""}`.trim(), sx, sy + 13);
      }
    }
    ctx.restore();
  });

  // Prepare Underworld Hover-Over Popup geometry first so Find Exit avoids it,
  // then paint the tooltip on top of Find Exit rings/arrows at the end of the frame.
  let detailHoverBox = null;
  let detailHoverIsExit = false;
  let detailHoverDraw = null;

  if (!isCombat && viewState.hoveredHex && typeof viewState.hoveredHex.x === "number") {
    const hx = viewState.hoveredHex.x, hy = viewState.hoveredHex.y;
    const hk = tKey(hx, hy);
    const hInVis = isCombat || !viewState.fogEnabled || viewState.visible.has(hk);
    const hSeen = isCombat || !viewState.fogEnabled || hInVis || viewState.explored.has(hk);
    if (hSeen) {
      const hPoi = hInVis ? poiMap.get(hk) : null;
      const isEscHov = viewState.escapeHex && hx === viewState.escapeHex.x && hy === viewState.escapeHex.y;
      const isStairHov = viewState.stairsHex && hx === viewState.stairsHex.x && hy === viewState.stairsHex.y;

      let title = "", sub = "", borderCol = "#eab308";
      const dH = distDet(viewState.player, { x: hx, y: hy });

      if (hPoi) {
        const cat = classifyDetailPoi(hPoi);
        const meta = DETAIL_POI_META[cat] || DETAIL_POI_META.altar;
        title = hPoi.name;
        borderCol = meta.ring;
        sub = dH === 1 ? `${meta.label} · Click to ${meta.verb}` : meta.label;
      } else if (isEscHov) {
        detailHoverIsExit = true;
        const meta = DETAIL_POI_META.exit;
        const _isCastleL2 = (viewState.isCastle || viewState.submapTemplate === "castle" || /\b(castle|keep|citadel|mistwall|redoubt|hold|watchtower)\b/i.test(String(viewState.submapTitle || ""))) && Number(viewState.submapLevel || 1) >= 2;
        title = _isCastleL2 ? "Stairs to Level 1" : "Exit to Overworld";
        borderCol = meta.ring;
        sub = _isCastleL2 ? (dH === 1 ? "Click to Descend" : "Level 1") : (dH === 1 ? "Click to Leave" : "Gate");
      } else if (isStairHov) {
        const meta = DETAIL_POI_META.stairs;
        const isAscending = /watchtower|keep|castle|hold|tower/i.test(String(viewState.submapTitle || ""));
        title = `Stairs to Level ${(viewState.submapLevel || 1) + 1}`;
        borderCol = meta.ring;
        sub = dH === 1 ? (isAscending ? "Click to Ascend" : "Click to Descend") : (isAscending ? "Upper Level" : "Deeper Level");
      }

      if (title) {
        const hp = detHexToPx(hx, hy);
        const hsx = w / 2 + (hp.x - camX);
        const hsy = h / 2 + (hp.y - camY) - DETAIL_R - 14;

        ctx.save();
        ctx.font = "700 12px system-ui, sans-serif";
        const w1 = ctx.measureText(title).width;
        ctx.font = "500 10.5px system-ui, sans-serif";
        const w2 = ctx.measureText(sub).width;
        ctx.restore();
        const boxW = Math.max(w1, w2) + 20;
        const boxH = 36;
        const bx = Math.max(10, Math.min(w - boxW - 10, hsx - boxW / 2));
        const by = Math.max(66, Math.min(h - boxH - 12, hsy - boxH / 2));
        detailHoverBox = { x: bx, y: by, w: boxW, h: boxH };
        detailHoverDraw = { bx, by, boxW, boxH, title, sub, borderCol };
      }
    }
  }

  /* TAUNTED_ENEMY_OVERLAY */
  if (isCombat && Array.isArray(combat.enemies)) {
    for (const e of combat.enemies) {
      if (!e || e.hp <= 0 || e.escaped || !(e.tauntedTurns > 0)) continue;
      const ep = detHexToPx(e.x, e.y);
      const ex = w / 2 + (ep.x - camX), ey = h / 2 + (ep.y - camY);
      ctx.save();
      ctx.strokeStyle = "rgba(249, 115, 22, 0.85)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(ex, ey, DETAIL_R * 0.68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = "700 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#fdba74";
      ctx.fillText(`💢${e.tauntedTurns}`, ex, ey - DETAIL_R * 0.72);
      ctx.restore();
    }
  }

  /* ALLY_FORMATION_OVERLAYS */
  if (isCombat && Array.isArray(combat.allies)) {
    for (const a of combat.allies) {
      if (!a || a.escaped) continue;
      if (a.hp <= 0) {
        if (a.pendingRevival) {
          const ap = detHexToPx(a.x, a.y);
          const ax = w / 2 + (ap.x - camX), ay = h / 2 + (ap.y - camY);
          const pulseR = DETAIL_R * (0.68 + 0.08 * Math.sin(now * 0.01));
          ctx.save();
          ctx.strokeStyle = "rgba(248, 113, 113, 0.9)";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(ax, ay, pulseR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = "rgba(45, 10, 14, 0.88)";
          ctx.beginPath();
          ctx.arc(ax, ay, DETAIL_R * 0.46, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#fbbf24";
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.font = "16px system-ui, sans-serif";
          ctx.fillText("💀", ax, ay);
          ctx.font = "800 9.5px system-ui, sans-serif";
          ctx.fillStyle = "#fde047";
          ctx.fillText("DOWN", ax, ay + DETAIL_R * 0.72);
          ctx.restore();
        }
        continue;
      }
      const ap = detHexToPx(a.x, a.y);
      const ax = w / 2 + (ap.x - camX), ay = h / 2 + (ap.y - camY);
      if (combat.allyOrder && combat.allyOrder.allyId === a.id) {
        ctx.save();
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(ax, ay, DETAIL_R * 0.72, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      if (a.order && a.order.type === "move") {
        const dp = detHexToPx(a.order.x, a.order.y);
        const dx = w / 2 + (dp.x - camX), dy = h / 2 + (dp.y - camY);
        ctx.save();
        ctx.strokeStyle = "rgba(56, 189, 248, 0.75)";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(dx, dy);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "rgba(14, 116, 144, 0.28)";
        ctx.beginPath();
        ctx.arc(dx, dy, DETAIL_R * 0.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.font = "14px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("📍", dx, dy);
        ctx.restore();
      } else if (a.order && a.order.type === "hold") {
        ctx.save();
        ctx.font = "700 11px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#7dd3fc";
        ctx.fillText("🛡️HOLD", ax, ay + DETAIL_R * 0.68);
        ctx.restore();
      }
    }
  }

  /* MAGIC_HEX_OVERLAYS */
  if (isCombat) {
    // 1. Draw 5-hex casting range outline when a spell is armed
    if (combat.armedSpell && viewState.player) {
      ctx.save();
      ctx.strokeStyle = "rgba(192, 132, 252, 0.34)";
      ctx.lineWidth = 1.4;
      for (let gx = 0; gx < (viewState.detW || 16); gx++) {
        for (let gy = 0; gy < (viewState.detH || 12); gy++) {
          if (distDet(viewState.player, { x: gx, y: gy }) > 5) continue;
          const p = detHexToPx(gx, gy);
          const sx = w / 2 + (p.x - camX), sy = h / 2 + (p.y - camY);
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const ang = (Math.PI / 180) * (60 * i - 30);
            const hx = sx + (DETAIL_R - 2) * Math.cos(ang);
            const hy = sy + (DETAIL_R - 2) * Math.sin(ang);
            if (i === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy);
          }
          ctx.closePath();
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    // 1b. Draw Rush 3-hex reachable highlights or adjacent enemy target highlights for Sword Techniques
    if (combat.armedSwordTech && viewState.player) {
      const armedTech = SWORD_TECH_BY_ID[combat.armedSwordTech];
      if (armedTech && armedTech.id === "rush") {
        ctx.save();
        ctx.strokeStyle = "rgba(250, 204, 21, 0.48)";
        ctx.fillStyle = "rgba(250, 204, 21, 0.08)";
        ctx.lineWidth = 1.6;
        for (let gx = 0; gx < (viewState.cols || viewState.detW || 16); gx++) {
          for (let gy = 0; gy < (viewState.rows || viewState.detH || 12); gy++) {
            const d = distDet(viewState.player, { x: gx, y: gy });
            if (d < 1 || d > 3 || isBlocked(gx, gy)) continue;
            if (combat.enemies.some((u) => u.hp > 0 && !u.escaped && u.x === gx && u.y === gy)) continue;
            if (combat.allies.some((a) => a.hp > 0 && !a.escaped && a.x === gx && a.y === gy)) continue;
            const p = detHexToPx(gx, gy);
            const sx = w / 2 + (p.x - camX), sy = h / 2 + (p.y - camY);
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
              const ang = (Math.PI / 180) * (60 * i - 30);
              const hx = sx + (DETAIL_R - 2) * Math.cos(ang);
              const hy = sy + (DETAIL_R - 2) * Math.sin(ang);
              if (i === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
        }
        ctx.restore();
      } else if (armedTech && armedTech.target === "enemy") {
        ctx.save();
        ctx.strokeStyle = "rgba(251, 146, 60, 0.78)";
        ctx.lineWidth = 2.4;
        for (const e of combat.enemies) {
          if (!e || e.hp <= 0 || e.escaped || distDet(viewState.player, e) > 1) continue;
          const p = detHexToPx(e.x, e.y);
          const sx = w / 2 + (p.x - camX), sy = h / 2 + (p.y - camY);
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const ang = (Math.PI / 180) * (60 * i - 30);
            const hx = sx + (DETAIL_R - 2) * Math.cos(ang);
            const hy = sy + (DETAIL_R - 2) * Math.sin(ang);
            if (i === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy);
          }
          ctx.closePath();
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    // 1c. Draw Backstep 2-hex highlights, Volley range, or target enemy rings for Bow Techniques
    if (combat.armedBowTech && viewState.player) {
      const armedBow = BOW_TECH_BY_ID[combat.armedBowTech];
      if (armedBow && armedBow.id === "backstep") {
        ctx.save();
        ctx.strokeStyle = "rgba(52, 211, 153, 0.56)";
        ctx.fillStyle = "rgba(52, 211, 153, 0.10)";
        ctx.lineWidth = 1.7;
        for (let gx = 0; gx < (viewState.cols || viewState.detW || 16); gx++) {
          for (let gy = 0; gy < (viewState.rows || viewState.detH || 12); gy++) {
            const d = distDet(viewState.player, { x: gx, y: gy });
            if (d < 1 || d > 2 || isBlocked(gx, gy)) continue;
            if (combat.enemies.some((u) => u.hp > 0 && !u.escaped && u.x === gx && u.y === gy)) continue;
            if (combat.allies.some((a) => a.hp > 0 && !a.escaped && a.x === gx && a.y === gy)) continue;
            const p = detHexToPx(gx, gy);
            const sx = w / 2 + (p.x - camX), sy = h / 2 + (p.y - camY);
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
              const ang = (Math.PI / 180) * (60 * i - 30);
              const hx = sx + (DETAIL_R - 2) * Math.cos(ang);
              const hy = sy + (DETAIL_R - 2) * Math.sin(ang);
              if (i === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
        }
        ctx.restore();
      } else if (armedBow && armedBow.target === "aoe") {
        const bowRng = weaponInfo().range;
        ctx.save();
        ctx.strokeStyle = "rgba(52, 211, 153, 0.36)";
        ctx.lineWidth = 1.5;
        for (let gx = 0; gx < (viewState.cols || viewState.detW || 16); gx++) {
          for (let gy = 0; gy < (viewState.rows || viewState.detH || 12); gy++) {
            const d = distDet(viewState.player, { x: gx, y: gy });
            if (d < 1 || d > bowRng) continue;
            if (d > 1 && !hasLineOfSight(viewState.player, { x: gx, y: gy })) continue;
            const p = detHexToPx(gx, gy);
            const sx = w / 2 + (p.x - camX), sy = h / 2 + (p.y - camY);
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
              const ang = (Math.PI / 180) * (60 * i - 30);
              const hx = sx + (DETAIL_R - 2) * Math.cos(ang);
              const hy = sy + (DETAIL_R - 2) * Math.sin(ang);
              if (i === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy);
            }
            ctx.closePath();
            ctx.stroke();
          }
        }
        ctx.strokeStyle = "rgba(110, 231, 183, 0.88)";
        ctx.lineWidth = 2.4;
        for (const e of combat.enemies) {
          if (!e || e.hp <= 0 || e.escaped) continue;
          const d = distDet(viewState.player, e);
          if (d > bowRng || (d > 1 && !hasLineOfSight(viewState.player, e))) continue;
          const p = detHexToPx(e.x, e.y);
          const sx = w / 2 + (p.x - camX), sy = h / 2 + (p.y - camY);
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const ang = (Math.PI / 180) * (60 * i - 30);
            const hx = sx + (DETAIL_R - 2) * Math.cos(ang);
            const hy = sy + (DETAIL_R - 2) * Math.sin(ang);
            if (i === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy);
          }
          ctx.closePath();
          ctx.stroke();
        }
        ctx.restore();
      } else if (armedBow && armedBow.target === "enemy") {
        const bowRng = weaponInfo().range;
        ctx.save();
        ctx.strokeStyle = "rgba(52, 211, 153, 0.85)";
        ctx.lineWidth = 2.4;
        for (const e of combat.enemies) {
          if (!e || e.hp <= 0 || e.escaped) continue;
          const d = distDet(viewState.player, e);
          if (d > bowRng || (d > 1 && !hasLineOfSight(viewState.player, e))) continue;
          const p = detHexToPx(e.x, e.y);
          const sx = w / 2 + (p.x - camX), sy = h / 2 + (p.y - camY);
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const ang = (Math.PI / 180) * (60 * i - 30);
            const hx = sx + (DETAIL_R - 2) * Math.cos(ang);
            const hy = sy + (DETAIL_R - 2) * Math.sin(ang);
            if (i === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy);
          }
          ctx.closePath();
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    // 1d. Draw Shadowstep 3-hex highlights or target rings for Dagger Techniques
    if (combat.armedDaggerTech && viewState.player) {
      const armedDag = DAGGER_TECH_BY_ID[combat.armedDaggerTech];
      if (armedDag && armedDag.id === "shadowstep") {
        ctx.save();
        ctx.strokeStyle = "rgba(34, 211, 238, 0.56)";
        ctx.fillStyle = "rgba(34, 211, 238, 0.10)";
        ctx.lineWidth = 1.7;
        for (let gx = 0; gx < (viewState.cols || viewState.detW || 16); gx++) {
          for (let gy = 0; gy < (viewState.rows || viewState.detH || 12); gy++) {
            const d = distDet(viewState.player, { x: gx, y: gy });
            if (d < 1 || d > 3 || isBlocked(gx, gy)) continue;
            if (combat.enemies.some((u) => u.hp > 0 && !u.escaped && u.x === gx && u.y === gy)) continue;
            if (combat.allies.some((a) => a.hp > 0 && !a.escaped && a.x === gx && a.y === gy)) continue;
            const p = detHexToPx(gx, gy);
            const sx = w / 2 + (p.x - camX), sy = h / 2 + (p.y - camY);
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
              const ang = (Math.PI / 180) * (60 * i - 30);
              const hx = sx + (DETAIL_R - 2) * Math.cos(ang);
              const hy = sy + (DETAIL_R - 2) * Math.sin(ang);
              if (i === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
        }
        ctx.restore();
      } else if (armedDag && armedDag.target === "enemy") {
        const maxRng = armedDag.id === "throwing_knives" ? (armedDag.range || 3) : 1;
        ctx.save();
        ctx.strokeStyle = "rgba(34, 211, 238, 0.88)";
        ctx.lineWidth = 2.4;
        for (const e of combat.enemies) {
          if (!e || e.hp <= 0 || e.escaped) continue;
          const d = distDet(viewState.player, e);
          if (d > maxRng || (maxRng > 1 && d > 1 && !hasLineOfSight(viewState.player, e))) continue;
          const p = detHexToPx(e.x, e.y);
          const sx = w / 2 + (p.x - camX), sy = h / 2 + (p.y - camY);
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const ang = (Math.PI / 180) * (60 * i - 30);
            const hx = sx + (DETAIL_R - 2) * Math.cos(ang);
            const hy = sy + (DETAIL_R - 2) * Math.sin(ang);
            if (i === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy);
          }
          ctx.closePath();
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    // 2. Draw active 2-round Hex Overlays (Brick Wall, Gas Cloud, Lava, Ice Sheet)
    if (Array.isArray(combat.hexEffects) && combat.hexEffects.length) {
      for (const hz of combat.hexEffects) {
        if (!hz || hz.roundsLeft <= 0) continue;
        const p = detHexToPx(hz.x, hz.y);
        const sx = w / 2 + (p.x - camX), sy = h / 2 + (p.y - camY);
        const style = hz.spellId === "lava"
          ? { fill: "rgba(234, 88, 12, 0.42)", stroke: "#fb923c", icon: "🌋" }
          : hz.spellId === "ice_sheet"
            ? { fill: "rgba(56, 189, 248, 0.36)", stroke: "#7dd3fc", icon: "🧊" }
            : hz.spellId === "gas_cloud"
              ? { fill: "rgba(132, 204, 22, 0.34)", stroke: "#a3e635", icon: "🌫️" }
              : { fill: "rgba(120, 113, 108, 0.72)", stroke: "#e7e5e4", icon: "🧱" };
        ctx.save();
        ctx.fillStyle = style.fill;
        ctx.strokeStyle = style.stroke;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const ang = (Math.PI / 180) * (60 * i - 30);
          const hx = sx + (DETAIL_R - 2) * Math.cos(ang);
          const hy = sy + (DETAIL_R - 2) * Math.sin(ang);
          if (i === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = "18px system-ui, sans-serif";
        ctx.fillText(style.icon, sx, sy - 3);
        ctx.font = "700 10px system-ui, sans-serif";
        ctx.fillStyle = "#ffffff";
        ctx.fillText(`${hz.roundsLeft}r`, sx, sy + 14);
        ctx.restore();
      }
    }
  }

  // Combat Hover-Over Popup removed for low-clutter combat UI
  if (false && isCombat && viewState.hoveredHex && typeof viewState.hoveredHex.x === "number") {
    const hx = viewState.hoveredHex.x, hy = viewState.hoveredHex.y;
    const hk = tKey(hx, hy);
    const hInVis = isCombat || !viewState.fogEnabled || viewState.visible.has(hk);
    if (hInVis) {
      const hEn = enMap.get(hk);
      const hAl = allyMap.get(hk);
      const unit = hEn || hAl;
      if (unit) {
        const isAlly = Boolean(hAl);
        const role = classifyCombatRole(unit);
        const rMeta = COMBAT_ROLE_META[role] || COMBAT_ROLE_META.melee;
        const maxHp = unit.maxHp || unit.hp || 1;
        const rng = unit.range || 1;
        const title = unit.name;
        const sub = `${rMeta.label} · HP ${unit.hp}/${maxHp} · DMG ${unit.dmg || 2} · RNG ${rng}`;

        const hp = detHexToPx(hx, hy);
        const hsx = w / 2 + (hp.x - camX);
        const hsy = h / 2 + (hp.y - camY) - DETAIL_R - 14;

        ctx.save();
        ctx.font = "700 12px system-ui, sans-serif";
        const w1 = ctx.measureText(title).width;
        ctx.font = "500 10.5px system-ui, sans-serif";
        const w2 = ctx.measureText(sub).width;
        const boxW = Math.max(w1, w2) + 20;
        const boxH = 36;
        const bx = Math.max(10, Math.min(w - boxW - 10, hsx - boxW / 2));
        const by = Math.max(66, Math.min(h - boxH - 12, hsy - boxH / 2));

        ctx.fillStyle = isAlly ? "rgba(12, 22, 38, 0.95)" : "rgba(24, 10, 12, 0.95)";
        ctx.strokeStyle = isAlly ? "#60a5fa" : "#ef4444";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(bx, by, boxW, boxH, 7);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = "700 12px system-ui, sans-serif";
        ctx.fillStyle = isAlly ? "#dbeafe" : "#fee2e2";
        ctx.fillText(title, bx + boxW / 2, by + 12);
        ctx.font = "500 10.5px system-ui, sans-serif";
        ctx.fillStyle = "#d4d4d8";
        ctx.fillText(sub, bx + boxW / 2, by + 26);
        ctx.restore();
      }
    }
  }

  // Find Exit directional arrow (points to Exit on Lvl 1, or Stairs Up on deeper levels)
  if (!isCombat && viewState.findExitActive && viewState.player) {
    const lvl = Number(viewState.submapLevel || 1);
    const exitTarget = (lvl > 1 && (viewState.stairsUpHex || viewState.upStairsHex))
      ? (viewState.stairsUpHex || viewState.upStairsHex)
      : (viewState.escapeHex || viewState.stairsUpHex || viewState.upStairsHex);

    if (exitTarget && typeof exitTarget.x === "number") {
      const pp = detHexToPx(viewState.player.x, viewState.player.y);
      const psx = w / 2 + (pp.x - camX);
      const psy = h / 2 + (pp.y - camY);

      const tp = detHexToPx(exitTarget.x, exitTarget.y);
      const tsx = w / 2 + (tp.x - camX);
      const tsy = h / 2 + (tp.y - camY);

      const dx = tsx - psx;
      const dy = tsy - psy;
      const distPx = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const hexDist = typeof distDet === "function"
        ? distDet(viewState.player, exitTarget)
        : Math.max(1, Math.round(distPx / 50));
      const labelTxt = lvl > 1
        ? `Up to Lvl ${lvl - 1} · ${hexDist}h`
        : `Exit · ${hexDist}h`;

      const pulse = 0.72 + 0.28 * Math.sin(performance.now() / 220);

      // 1. Directional chevron orbiting the player toward the exit
      if (distPx > 28) {
        const orbitR = 38;
        const ax = psx + Math.cos(angle) * orbitR;
        const ay = psy + Math.sin(angle) * orbitR;
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(angle);
        ctx.globalAlpha = pulse;
        ctx.fillStyle = "#4ade80";
        ctx.strokeStyle = "#052e16";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(11, 0);
        ctx.lineTo(-7, -7.5);
        ctx.lineTo(-3.5, 0);
        ctx.lineTo(-7, 7.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // 2. If exit is on screen, draw a pulsing halo + tag; otherwise pin an edge arrow
      const margin = 46;
      const onScreen = tsx >= margin && tsx <= w - margin && tsy >= 74 && tsy <= h - margin;
      if (onScreen) {
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.strokeStyle = "#4ade80";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(tsx, tsy, 22 + 3 * pulse, 0, Math.PI * 2);
        ctx.stroke();

        ctx.font = "700 11.5px system-ui, sans-serif";
        const tw = ctx.measureText(labelTxt).width + 18;
        const th = 22;
        const bx = Math.max(10, Math.min(w - tw - 10, tsx - tw / 2));
        let by = Math.max(66, tsy - 44);
        const overlapsHover = (rx, ry, rw, rh) => {
          if (!detailHoverBox) return false;
          const pad = 4;
          return rx < detailHoverBox.x + detailHoverBox.w + pad &&
            rx + rw > detailHoverBox.x - pad &&
            ry < detailHoverBox.y + detailHoverBox.h + pad &&
            ry + rh > detailHoverBox.y - pad;
        };
        if (!detailHoverIsExit) {
          if (overlapsHover(bx, by, tw, th)) {
            const belowY = Math.min(h - th - 12, tsy + 28);
            by = !overlapsHover(bx, belowY, tw, th) ? belowY : Math.max(66, detailHoverBox.y - th - 6);
          }
          ctx.fillStyle = "rgba(5, 46, 22, 0.92)";
          ctx.strokeStyle = "#4ade80";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.roundRect(bx, by, tw, th, 6);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "#dcfce7";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(labelTxt, bx + tw / 2, by + 11);
        }
        ctx.restore();
      } else {
        const cx = w / 2, cy = h / 2;
        const edx = tsx - cx, edy = tsy - cy;
        const eAng = Math.atan2(edy, edx);
        const padX = 76, padY = 82;
        const maxX = w / 2 - padX, maxY = h / 2 - padY;
        const scale = Math.min(
          Math.abs(edx) > 1 ? maxX / Math.abs(edx) : 999,
          Math.abs(edy) > 1 ? maxY / Math.abs(edy) : 999
        );
        const ex = cx + edx * scale;
        const ey = Math.max(76, Math.min(h - 36, cy + edy * scale));

        ctx.save();
        ctx.font = "700 12px system-ui, sans-serif";
        const pillText = `▸ ${labelTxt}`;
        const pw = ctx.measureText(pillText).width + 26;
        const ph = 26;
        const px = Math.max(12, Math.min(w - pw - 12, ex - pw / 2));
        const py = Math.max(70, Math.min(h - ph - 12, ey - ph / 2));

        ctx.fillStyle = "rgba(5, 46, 22, 0.94)";
        ctx.strokeStyle = "#4ade80";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(px, py, pw, ph, 999);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#dcfce7";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(pillText, px + pw / 2, py + ph / 2);

        // Little pointer triangle outside the pill
        const tipX = px + pw / 2 + Math.cos(eAng) * (pw / 2 + 8);
        const tipY = py + ph / 2 + Math.sin(eAng) * (ph / 2 + 8);
        ctx.translate(tipX, tipY);
        ctx.rotate(eAng);
        ctx.fillStyle = "#4ade80";
        ctx.beginPath();
        ctx.moveTo(6, 0);
        ctx.lineTo(-4, -5);
        ctx.lineTo(-4, 5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // Paint Underworld Hover-Over Popup last so it always sits cleanly above Find Exit rings/arrows
  if (detailHoverDraw) {
    const { bx, by, boxW, boxH, title, sub, borderCol } = detailHoverDraw;
    ctx.save();
    ctx.fillStyle = "rgba(10, 11, 16, 0.95)";
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 7);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 12px system-ui, sans-serif";
    ctx.fillStyle = "#fefce8";
    ctx.fillText(title, bx + boxW / 2, by + 12);
    ctx.font = "500 10.5px system-ui, sans-serif";
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(sub, bx + boxW / 2, by + 26);
    ctx.restore();
  }

  if (typeof isSubmapGlobeActive === "function" && isSubmapGlobeActive()) {
    ctx.save();
    const gRad = Math.max(w, h) * 0.66;
    const vg = ctx.createRadialGradient(w * 0.5, h * 0.48, gRad * 0.36, w * 0.5, h * 0.52, gRad);
    vg.addColorStop(0, "rgba(255, 244, 214, 0.02)");
    vg.addColorStop(0.65, "rgba(0, 0, 0, 0)");
    vg.addColorStop(1, "rgba(14, 12, 18, 0.32)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Carry live weather & Day/Night lighting onto open-air submaps and battles (never inside caves/dungeons)
  const _arenaCtx = combat.active ? combat.arenaContext : null;
  if (!isShelteredFromWeather(viewState, _arenaCtx)) {
    const _tod = getTimeOfDayState();
    const _wx = getOverworldWeatherState();
    const _now = performance.now();
    if (_tod.isDawn) {
      ctx.save(); ctx.fillStyle = "rgba(255, 178, 118, 0.08)"; ctx.fillRect(0, 0, w, h); ctx.restore();
    } else if (_tod.isDusk) {
      ctx.save(); ctx.fillStyle = "rgba(96, 46, 84, 0.16)"; ctx.fillRect(0, 0, w, h); ctx.restore();
    } else if (_tod.isNight) {
      const ppDet = detHexToPx(viewState.player.x, viewState.player.y);
      const pSc = __sc(w / 2 + (ppDet.x - camX), h / 2 + (ppDet.y - camY));
      drawNightLightingPass(ctx, w, h, {
        isClearMoon: _wx.kind === "clear",
        hero: { x: pSc.x, y: pSc.y, cutR: 88, warmR: 54 },
        beacons: [],
        lanterns: [],
        moonRadius: Math.round(DETAIL_R * Math.sqrt(3) * 3),
        now: _now,
      });
    }
    if (typeof drawOverworldWeather === "function") drawOverworldWeather(ctx, w, h, _arenaCtx);
  }
}
