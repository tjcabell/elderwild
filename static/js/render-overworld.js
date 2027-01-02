// ============================================================================
// Elderwild Overworld 2.5D Projection, Weather, Snow Tracks & Map Renderer
// ============================================================================
import { store, saveState, getTrackedLead } from "./state.js";
import { WEATHER_META, TIME_META, getOverworldWeatherState, getTimeOfDayState, getWeatherEffects, isShelteredFromWeather } from "./weather.js";
export { getOverworldWeatherState, getTimeOfDayState };
import { viewState, OVERWORLD_R, axialDist, owHexToPx, pxToOwHex, wrapQ, shortestDeltaQ, classifyWaterKind, getOverworldHexInfo, getBiomeFill, compassBearing, fmtMiles, getRoamingEnemyAt, getOverworldRoadEdges, ensureOverworldMountsAndBoats, isRoadHex, getWayStations } from "./world.js";
import { combat } from "./combat.js";
import { LANDMARK_META, classifyLandmarkCategory, drawLandmarkIcon, drawRoamingEnemyIcon, drawOverworldActorIcon, drawPlayerToken } from "./render-icons.js";
import { syncRadarCompass } from "./radar-compass.js";

export function traceHex(ctx, cx, cy, rad) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const ang = (Math.PI / 180) * (60 * i - 30);
    const px = cx + rad * Math.cos(ang), py = cy + rad * Math.sin(ang);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}


// ============================================================================
// Overworld 2.5D Mild Hybrid Helpers (0.82 Tilt + Extruded Skirts + Hillshade)
// ============================================================================
if (typeof window !== "undefined" && typeof window.__ewOwViewMode === "undefined") {
  try {
    const savedMode = localStorage.getItem("ew_ow_view_mode");
    if (savedMode === "flat" || savedMode === "hybrid" || savedMode === "iso") {
      window.__ewOwViewMode = savedMode;
    } else {
      window.__ewOwViewMode = localStorage.getItem("ew_ow_25d") === "0" ? "flat" : "hybrid";
    }
  } catch (_) {
    window.__ewOwViewMode = "hybrid";
  }
  window.__ewOw25D = window.__ewOwViewMode !== "flat";
}
export function getOwViewMode() {
  if (typeof window === "undefined") return "hybrid";
  const m = window.__ewOwViewMode;
  return (m === "flat" || m === "iso" || m === "hybrid") ? m : (window.__ewOw25D === false ? "flat" : "hybrid");
}
export function isOw25D() {
  return getOwViewMode() !== "flat";
}
export function owTiltY() {
  const m = getOwViewMode();
  return m === "flat" ? 1 : (m === "iso" ? 0.62 : 0.82);
}
export function owHexElev(kind) {
  const m = getOwViewMode();
  if (m === "flat") return 0;
  let base = 1;
  switch (kind) {
    case "crag":       base = 17; break;
    case "mtn":
    case "arctic_mtn": base = 11; break;
    case "castle":
    case "tower":      base = 6;  break;
    case "badlands":   base = 5;  break;
    case "forest":
    case "taiga":
    case "grove":      base = 4;  break;
    case "town":
    case "home_base":
    case "ruin":
    case "delve":
    case "cave":
    case "altar":
    case "shrine":
    case "camp":       base = 3;  break;
    case "tundra":     base = 2;  break;
    case "meadow":
    case "moor":       base = 1;  break;
    case "ford":
    case "dock":       base = -2; break;
    case "lake":       base = -4; break;
    case "river":      base = -5; break;
    case "sea":        base = -6; break;
    default:           base = 1;  break;
  }
  return m === "iso" ? Math.round(base * 1.45) : base;
}
export function owSkirtPalette(kind, revealed) {
  if (!revealed) return { left: "#1e160f", right: "#140e09" };
  switch (kind) {
    case "crag":       return { left: "#423d39", right: "#292522" };
    case "arctic_mtn": return { left: "#7b9bb4", right: "#526f86" };
    case "mtn":        return { left: "#696054", right: "#484138" };
    case "badlands":   return { left: "#824d34", right: "#583220" };
    case "tundra":     return { left: "#758888", right: "#516062" };
    case "forest":
    case "grove":      return { left: "#405d33", right: "#2a4021" };
    case "taiga":      return { left: "#2d4c40", right: "#1b322a" };
    case "meadow":     return { left: "#6c8442", right: "#4c602c" };
    case "moor":       return { left: "#4b573b", right: "#333c27" };
    case "home_base":  return { left: "#497344", right: "#2f502d" };
    case "sea":        return { left: "#163854", right: "#0d2336" };
    case "lake":       return { left: "#204e68", right: "#143548" };
    case "river":      return { left: "#275870", right: "#183a4c" };
    case "ford":
    case "dock":       return { left: "#427380", right: "#2c505b" };
    case "castle":
    case "tower":      return { left: "#7b7467", right: "#544f46" };
    case "town":       return { left: "#988459", right: "#6c5c3b" };
    default:           return { left: "#6d6252", right: "#4d4438" };
  }
}

let __owViewW = 0, __owViewH = 0;
export function isOwGlobeActive() {
  return getOwViewMode() === "hybrid";
}
export function owCurvePt(sx, sy, cw = __owViewW, ch = __owViewH) {
  if (!isOwGlobeActive() || !cw || !ch) return { x: sx, y: sy };
  const cx = cw * 0.5, cy = ch * 0.5;
  const dx = sx - cx, dy = sy - cy;
  const normR = Math.max(cw, ch) * 0.56;
  const r2 = (dx * dx + dy * dy) / (normR * normR);
  // Subtle planetary curvature: slopes downward & tucks gently inward near edges
  const tuck = 1 - Math.min(0.14, r2 * 0.085);
  const drop = Math.min(190, r2 * 96);
  return { x: cx + dx * tuck, y: cy + dy * tuck + drop };
}
export function owUncurvePt(sx, sy, cw, ch) {
  if (!isOwGlobeActive() || !cw || !ch) return { x: sx, y: sy };
  let x = sx, y = sy;
  for (let i = 0; i < 4; i++) {
    const p = owCurvePt(x, y, cw, ch);
    x += sx - p.x;
    y += sy - p.y;
  }
  return { x, y };
}

export function isSubmapGlobeActive() {
  return typeof viewState !== "undefined"
    && (viewState.mode === "explore" || viewState.mode === "combat" || Boolean(combat?.active))
    && typeof getOwViewMode === "function"
    && getOwViewMode() === "hybrid";
}
export function submapCurvePt(sx, sy, cw = __owViewW, ch = __owViewH) {
  if (!isSubmapGlobeActive() || !cw || !ch) return { x: sx, y: sy };
  const cx = cw * 0.5, cy = ch * 0.5;
  const dx = sx - cx, dy = sy - cy;
  const normR = Math.max(cw, ch) * 0.58;
  const r2 = (dx * dx + dy * dy) / (normR * normR);
  // Slightly gentler than overworld so tight corridors & rooms stay readable
  const tuck = 1 - Math.min(0.11, r2 * 0.065);
  const drop = Math.min(130, r2 * 64);
  return { x: cx + dx * tuck, y: cy + dy * tuck + drop };
}
export function submapUncurvePt(sx, sy, cw, ch) {
  if (!isSubmapGlobeActive() || !cw || !ch) return { x: sx, y: sy };
  let x = sx, y = sy;
  for (let i = 0; i < 6; i++) {
    const p = submapCurvePt(x, y, cw, ch);
    x += sx - p.x;
    y += sy - p.y;
  }
  return { x, y };
}

export function getDetailTileLift(tType, isCastleView = false) {
  if (!(typeof isSubmapGlobeActive === "function" && isSubmapGlobeActive())) return 0;
  if (tType === "blocking") return 14;
  if (tType === "border") return 12;
  if (tType === "high") return isCastleView ? 3 : 8;
  return 0;
}

export function drawDetailHexSkirt(ctx, sx, baseY, r, lift, tType, alpha = 1, theme = null) {
  if (!lift || lift <= 0) return;
  const topY = baseY - lift;
  const dx = r * 0.8660254;
  const dy = r * 0.5;
  const isWall = tType === "blocking" || tType === "border";
  const isRuin = theme === "ruin" && isWall;

  ctx.save();
  ctx.globalAlpha = alpha;

  // Soft SE ground contact shadow
  ctx.beginPath();
  const shX = sx + lift * 0.28;
  const shY = baseY + lift * 0.16;
  for (let i = 0; i < 6; i++) {
    const ang = (Math.PI / 180) * (60 * i - 30);
    const vx = shX + r * 0.98 * Math.cos(ang);
    const vy = shY + r * 0.98 * Math.sin(ang);
    if (i === 0) ctx.moveTo(vx, vy);
    else ctx.lineTo(vx, vy);
  }
  ctx.closePath();
  ctx.fillStyle = isWall ? "rgba(5, 8, 14, 0.46)" : "rgba(8, 12, 18, 0.30)";
  ctx.fill();

  // SW front-left skirt face (mid-lit)
  ctx.beginPath();
  ctx.moveTo(sx - dx, topY + dy);
  ctx.lineTo(sx, topY + r);
  ctx.lineTo(sx, baseY + r);
  ctx.lineTo(sx - dx, baseY + dy);
  ctx.closePath();
  ctx.fillStyle = isRuin ? "#53493a" : (isWall ? "#334155" : "#5c6b47");
  ctx.fill();

  // Subtle creeping moss patch on ruin wall skirt
  if (isRuin) {
    ctx.fillStyle = "rgba(74, 108, 56, 0.42)";
    ctx.beginPath();
    ctx.moveTo(sx - dx * 0.82, topY + dy + (r - dy) * 0.18);
    ctx.lineTo(sx - dx * 0.42, topY + dy + (r - dy) * 0.58);
    ctx.lineTo(sx - dx * 0.48, topY + dy + (r - dy) * 0.58 + lift * 0.52);
    ctx.lineTo(sx - dx * 0.84, topY + dy + (r - dy) * 0.18 + lift * 0.4);
    ctx.closePath();
    ctx.fill();
  }

  // SE front-right skirt face (shaded)
  ctx.beginPath();
  ctx.moveTo(sx, topY + r);
  ctx.lineTo(sx + dx, topY + dy);
  ctx.lineTo(sx + dx, baseY + dy);
  ctx.lineTo(sx, baseY + r);
  ctx.closePath();
  ctx.fillStyle = isRuin ? "#362f25" : (isWall ? "#1e293b" : "#3a462c");
  ctx.fill();

  // Crisp center corner crease + front rim catchlight
  ctx.beginPath();
  ctx.moveTo(sx, topY + r);
  ctx.lineTo(sx, baseY + r);
  ctx.strokeStyle = isRuin ? "rgba(22, 17, 12, 0.62)" : "rgba(15, 23, 42, 0.55)";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(sx - dx, topY + dy);
  ctx.lineTo(sx, topY + r);
  ctx.lineTo(sx + dx, topY + dy);
  ctx.strokeStyle = isRuin
    ? "rgba(218, 200, 162, 0.32)"
    : (isWall ? "rgba(148, 163, 184, 0.28)" : "rgba(217, 249, 157, 0.48)");
  ctx.lineWidth = 1.3;
  ctx.stroke();

  ctx.restore();
}



export function traceOwHex25D(ctx, cx, cy, r, tiltY) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const ang = (Math.PI / 180) * (60 * i - 30);
    const pt = owCurvePt(cx + r * Math.cos(ang), cy + r * Math.sin(ang) * tiltY);
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  }
  ctx.closePath();
}
export function drawOwHexSkirtAndBevel(ctx, cx, cy, r, tiltY, elev, kind, revealed) {
  if (tiltY >= 0.999) return null;
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const ang = (Math.PI / 180) * (60 * i - 30);
    pts.push(owCurvePt(cx + r * Math.cos(ang), (cy - elev) + r * Math.sin(ang) * tiltY));
  }
  const skirtH = Math.max(4, elev + (getOwViewMode() === "iso" ? 10 : 6));
  const pal = owSkirtPalette(kind, revealed);

  // Left-front skirt face (v2 -> v1) — catches side light
  ctx.beginPath();
  ctx.moveTo(pts[2].x, pts[2].y);
  ctx.lineTo(pts[1].x, pts[1].y);
  ctx.lineTo(pts[1].x, pts[1].y + skirtH);
  ctx.lineTo(pts[2].x, pts[2].y + skirtH);
  ctx.closePath();
  ctx.fillStyle = pal.left;
  ctx.fill();

  // Right-front skirt face (v1 -> v0) — deeper SE shadow
  ctx.beginPath();
  ctx.moveTo(pts[1].x, pts[1].y);
  ctx.lineTo(pts[0].x, pts[0].y);
  ctx.lineTo(pts[0].x, pts[0].y + skirtH);
  ctx.lineTo(pts[1].x, pts[1].y + skirtH);
  ctx.closePath();
  ctx.fillStyle = pal.right;
  ctx.fill();

  return pts;
}
export function drawOwHexHillshade(ctx, pts, kind, revealed) {
  if (!pts || !revealed) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // NW sunlit bevel (v2 -> v3 -> v4 -> v5)
  ctx.beginPath();
  ctx.moveTo(pts[2].x, pts[2].y);
  ctx.lineTo(pts[3].x, pts[3].y);
  ctx.lineTo(pts[4].x, pts[4].y);
  ctx.lineTo(pts[5].x, pts[5].y);
  if (kind === "river" || kind === "ford") {
    // Recessed shoreline shadow along north rim
    ctx.strokeStyle = "rgba(22, 34, 40, 0.45)";
    ctx.lineWidth = 2.4;
  } else {
    ctx.strokeStyle = kind === "mtn" ? "rgba(255, 250, 232, 0.46)" : "rgba(255, 248, 224, 0.28)";
    ctx.lineWidth = kind === "mtn" ? 1.8 : 1.25;
  }
  ctx.stroke();

  // SE shaded rim (v5 -> v0 -> v1 -> v2)
  ctx.beginPath();
  ctx.moveTo(pts[5].x, pts[5].y);
  ctx.lineTo(pts[0].x, pts[0].y);
  ctx.lineTo(pts[1].x, pts[1].y);
  ctx.lineTo(pts[2].x, pts[2].y);
  ctx.strokeStyle = "rgba(38, 26, 14, 0.30)";
  ctx.lineWidth = 1.25;
  ctx.stroke();

  // Subtle mountain ridge highlight chevron
  if (kind === "mtn" || kind === "arctic_mtn" || kind === "crag") {
    const mx = (pts[0].x + pts[3].x) * 0.5;
    const my = (pts[1].y + pts[4].y) * 0.5;
    ctx.beginPath();
    ctx.moveTo(mx - 12, my + 5);
    ctx.lineTo(mx - 2, my - 9);
    ctx.lineTo(mx + 11, my + 6);
    ctx.fillStyle = "rgba(76, 62, 44, 0.16)";
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(mx - 12, my + 5);
    ctx.lineTo(mx - 2, my - 9);
    ctx.strokeStyle = "rgba(255, 248, 230, 0.35)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  ctx.restore();
}


export function drawOwGroundShadow(ctx, x, y, rx = 14, ry = 5.5, alpha = 0.36) {
  if (!isOw25D()) return;
  ctx.save();
  ctx.translate(x + 2, y + 1);
  ctx.scale(1, ry / Math.max(1, rx));
  const g = ctx.createRadialGradient(0, 0, rx * 0.15, 0, 0, rx);
  g.addColorStop(0, `rgba(24, 15, 8, ${alpha})`);
  g.addColorStop(0.65, `rgba(24, 15, 8, ${(alpha * 0.55).toFixed(3)})`);
  g.addColorStop(1, "rgba(24, 15, 8, 0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}


// ==============================================================================
// OVERWORLD WEATHER (CONSEQUENTIAL ATMOSPHERIC PASS — CLEAR / FOG / RAIN / SNOW)
// ==============================================================================
const __wxVis = {
  activeKind: "clear",
  alpha: 0,
  lastTs: 0,
  rain: [],
  splashes: [],
  snow: [],
  snowTracks: [],
  fogPuffs: [],
  initW: 0,
  initH: 0,
};

export function tickOverworldWeatherVisual(biomeKind = "meadow") {
  const wx = getOverworldWeatherState();
  wx.stepsLeft = (Number(wx.stepsLeft) || 1) - 1;
  if (wx.stepsLeft > 0) return;

  const b = String(biomeKind || "meadow").toLowerCase();
  const coldBiome = b === "taiga" || b === "tundra" || b === "mtn" || b === "crag" || b === "arctic_mtn";
  const dampBiome = b === "moor" || b === "forest" || b === "river" || b === "ford" || b === "lake" || b === "sea";
  const roll = Math.random();

  if (wx.kind !== "clear") {
    if (roll < 0.72) {
      wx.kind = "clear";
      wx.stepsLeft = 12 + Math.floor(Math.random() * 8);
    } else {
      wx.kind = coldBiome ? (Math.random() < 0.7 ? "snow" : "fog") : (Math.random() < 0.5 ? "fog" : "rain");
      wx.stepsLeft = 7 + Math.floor(Math.random() * 6);
    }
  } else if (roll < 0.48) {
    if (coldBiome) wx.kind = Math.random() < 0.72 ? "snow" : "fog";
    else if (dampBiome) wx.kind = Math.random() < 0.55 ? "fog" : "rain";
    else wx.kind = Math.random() < 0.65 ? "rain" : "fog";
    wx.stepsLeft = 7 + Math.floor(Math.random() * 6);
  } else {
    wx.stepsLeft = 10 + Math.floor(Math.random() * 8);
  }
  syncWeatherPill();
}


export function getSnowCoverAlpha() {
  return (__wxVis.activeKind === "snow") ? __wxVis.alpha : 0;
}

export function recordSnowTrackStep(fromHex, toHex, mode = "foot") {
  const wx = getOverworldWeatherState();
  if (wx.kind !== "snow" && getSnowCoverAlpha() < 0.25) return;
  if (!fromHex || !toHex) return;
  const fq = wrapQ(fromHex.q), fr = fromHex.r;
  const tq = wrapQ(toHex.q), tr = toHex.r;
  const dq = shortestDeltaQ(fq, tq);
  const p0 = owHexToPx(fq, fr);
  const p1 = owHexToPx(fq + dq, tr);
  const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
  const now = performance.now();
  const isHorse = mode === "horse";
  const count = isHorse ? 4 : 5;

  for (let i = 0; i < count; i++) {
    const t = 0.14 + (i / Math.max(1, count - 1)) * 0.74;
    __wxVis.snowTracks.push({
      fq, fr, tq, tr, t,
      side: (i % 2 === 0) ? -1 : 1,
      mode: isHorse ? "horse" : "foot",
      ang,
      born: now + i * 55,
      ttl: 26000 + Math.random() * 6000,
    });
  }
  if (__wxVis.snowTracks.length > 130) {
    __wxVis.snowTracks.splice(0, __wxVis.snowTracks.length - 130);
  }
}

export function drawSnowTracks(ctx, w, h, camX, camY, wrappedOwPx) {
  const snowA = getSnowCoverAlpha();
  if (snowA <= 0.04 || !__wxVis.snowTracks || __wxVis.snowTracks.length === 0) return;
  const now = performance.now();
  const alive = [];

  ctx.save();
  for (const trk of __wxVis.snowTracks) {
    const age = now - trk.born;
    if (age > trk.ttl) continue;
    alive.push(trk);
    if (age < 0) continue;

    // Fade gently as fresh snow fills the tracks back in
    const life = 1 - Math.max(0, (age - trk.ttl * 0.35) / (trk.ttl * 0.65));
    const alpha = Math.max(0, Math.min(1, life)) * snowA;
    if (alpha <= 0.03) continue;

    const p0 = wrappedOwPx(trk.fq, trk.fr);
    const p1 = wrappedOwPx(trk.tq, trk.tr);
    if (Math.hypot(p1.x - p0.x, p1.y - p0.y) > OVERWORLD_R * 4) continue;

    const e0 = owHexElev(getOverworldHexInfo(trk.fq, trk.fr).kind);
    const e1 = owHexElev(getOverworldHexInfo(trk.tq, trk.tr).kind);
    const wx = p0.x + (p1.x - p0.x) * trk.t;
    const wy = p0.y + (p1.y - p0.y) * trk.t;
    const elev = e0 + (e1 - e0) * trk.t;

    const perp = trk.ang + Math.PI * 0.5;
    const spread = trk.mode === "horse" ? 4.8 : 3.2;
    const ox = Math.cos(perp) * trk.side * spread;
    const oy = Math.sin(perp) * trk.side * spread * 0.72;

    const sp = owCurvePt(w / 2 + (wx + ox - camX), h / 2 + (wy + oy - camY) - elev, w, h);
    if (sp.x < -30 || sp.x > w + 30 || sp.y < -30 || sp.y > h + 30) continue;

    ctx.save();
    ctx.translate(sp.x, sp.y + 6);
    ctx.rotate(trk.ang);

    if (trk.mode === "horse") {
      // Crisp U-shaped horseshoe indent with pale snow rim
      ctx.strokeStyle = `rgba(92, 120, 152, ${(0.76 * alpha).toFixed(3)})`;
      ctx.lineWidth = 1.75;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(0, 0, 2.7, -Math.PI * 0.72, Math.PI * 0.72);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.55 * alpha).toFixed(3)})`;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(0.7, 0.7, 2.9, -Math.PI * 0.55, Math.PI * 0.55);
      ctx.stroke();
    } else {
      // Alternating snow boot print (heel + toe oval indent)
      ctx.fillStyle = `rgba(104, 132, 164, ${(0.68 * alpha).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, 3.0, 1.55, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.52 * alpha).toFixed(3)})`;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.ellipse(0.5, 0.5, 3.1, 1.6, 0, 0, Math.PI);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
  __wxVis.snowTracks = alive;
}

function ensureWeatherPools(w, h) {
  if (__wxVis.rain.length > 0 && Math.abs(__wxVis.initW - w) < 160 && Math.abs(__wxVis.initH - h) < 160) return;
  __wxVis.initW = w;
  __wxVis.initH = h;
  __wxVis.rain = Array.from({ length: 340 }, (_, idx) => {
    const heavy = idx < 140;
    const landY = h * (0.14 + Math.random() * 0.84);
    return {
      x: Math.random() * (w + 260) - 80,
      y: Math.random() * landY,
      landY,
      heavy,
      len: heavy ? (14 + Math.random() * 14) : (8 + Math.random() * 9),
      spd: heavy ? (620 + Math.random() * 260) : (460 + Math.random() * 200),
      a: heavy ? (0.34 + Math.random() * 0.24) : (0.16 + Math.random() * 0.16),
    };
  });
  __wxVis.splashes = [];
  __wxVis.snow = Array.from({ length: 220 }, (_, idx) => {
    const big = idx < 65;
    return {
      x: Math.random() * w,
      y: Math.random() * h,
      r: big ? (2.1 + Math.random() * 2.1) : (0.9 + Math.random() * 1.4),
      spd: big ? (42 + Math.random() * 44) : (22 + Math.random() * 30),
      drift: (Math.random() - 0.5) * (big ? 36 : 22),
      phase: Math.random() * Math.PI * 2,
      a: big ? (0.58 + Math.random() * 0.36) : (0.34 + Math.random() * 0.36),
    };
  });
  __wxVis.fogPuffs = Array.from({ length: 9 }, (_, i) => ({
    x: (i / 9) * w + Math.random() * 140,
    y: h * (0.14 + Math.random() * 0.74),
    r: Math.max(w, h) * (0.20 + Math.random() * 0.16),
    spd: 8 + Math.random() * 14,
    a: 0.12 + Math.random() * 0.11,
  }));
}

export function syncWeatherPill(arenaContext = null) {
  if (typeof document === "undefined") return;
  let btn = document.getElementById("ew-weather-pill");
  let pop = document.getElementById("ew-weather-popover");
  if (!btn) {
    btn = document.createElement("button");
    btn.id = "ew-weather-pill";
    btn.type = "button";
    btn.title = "Active weather effects (read-only) — click for details";
    Object.assign(btn.style, {
      position: "fixed",
      right: "14px",
      bottom: "56px",
      zIndex: "880",
      padding: "6px 11px",
      borderRadius: "999px",
      border: "1px solid rgba(250, 204, 21, 0.35)",
      background: "rgba(15, 23, 42, 0.86)",
      color: "#f8fafc",
      font: "700 12px system-ui, -apple-system, sans-serif",
      letterSpacing: "0.02em",
      cursor: "pointer",
      backdropFilter: "blur(4px)",
      boxShadow: "0 4px 14px rgba(0,0,0,0.35)",
      transition: "opacity 160ms ease, border-color 160ms ease",
      alignItems: "center",
      gap: "4px",
    });
    pop = document.createElement("div");
    pop.id = "ew-weather-popover";
    Object.assign(pop.style, {
      position: "fixed",
      right: "14px",
      bottom: "94px",
      zIndex: "885",
      width: "min(310px, 88vw)",
      padding: "10px 12px",
      borderRadius: "10px",
      border: "1px solid rgba(250, 204, 21, 0.38)",
      background: "rgba(12, 16, 26, 0.96)",
      color: "#f1f5f9",
      font: "500 12.5px/1.42 system-ui, -apple-system, sans-serif",
      boxShadow: "0 12px 28px rgba(0,0,0,0.6)",
      display: "none",
      pointerEvents: "auto",
    });
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const curPop = document.getElementById("ew-weather-popover");
      if (!curPop) return;
      curPop.style.display = curPop.style.display === "none" ? "block" : "none";
    });
    document.addEventListener("mousedown", (ev) => {
      const curPop = document.getElementById("ew-weather-popover");
      const curBtn = document.getElementById("ew-weather-pill");
      if (curPop && curPop.style.display !== "none" && !curPop.contains(ev.target) && !curBtn?.contains(ev.target)) {
        curPop.style.display = "none";
      }
    });
    document.body.appendChild(pop);
    document.body.appendChild(btn);
  }

  const stage = document.getElementById("game-stage");
  const show = Boolean(store.character && stage && !stage.classList.contains("hidden"));
  btn.style.display = show ? "inline-flex" : "none";
  if (!show) {
    if (pop) pop.style.display = "none";
    return;
  }

  const fx = getWeatherEffects(viewState, arenaContext);
  const meta = WEATHER_META[fx.kind] || WEATHER_META.clear;
  const tod = getTimeOfDayState();
  const todMeta = TIME_META[tod.phase] || TIME_META.day;
  btn.textContent = fx.sheltered
    ? `${meta.icon} ${meta.label}`
    : `${todMeta.icon} ${todMeta.label} · ${meta.icon} ${meta.label}${fx.badgeSuffix ? ` · ${fx.badgeSuffix}` : ""}`;
  btn.style.borderColor = fx.clearFullMoon ? "#bae6fd" : (fx.isNight ? "#60a5fa" : meta.accent);
  btn.title = fx.summaryLines.join(" ");

  if (pop) {
    pop.style.borderColor = fx.clearFullMoon ? "#bae6fd" : meta.accent;
    const header = fx.sheltered
      ? `${meta.icon} ${meta.label}`
      : `${todMeta.icon} ${todMeta.label}${fx.clearFullMoon ? " (Full Moon)" : ""} · ${meta.icon} ${meta.label}`;
    const sub = fx.sheltered
      ? "Underground — sheltered from weather & night"
      : (fx.weatherproof && (fx.kind === "rain" || fx.kind === "snow")
          ? "Weatherproof protection active"
          : "Read-only live conditions");
    pop.innerHTML = "";
    const top = document.createElement("div");
    top.style.cssText = "display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:6px;";
    const titleEl = document.createElement("strong");
    titleEl.textContent = header;
    titleEl.style.color = meta.accent;
    const subEl = document.createElement("span");
    subEl.textContent = sub;
    subEl.style.cssText = "font-size:11px;color:#94a3b8;";
    top.appendChild(titleEl);
    top.appendChild(subEl);
    pop.appendChild(top);
    const list = document.createElement("ul");
    list.style.cssText = "margin:0;padding-left:16px;display:flex;flex-direction:column;gap:4px;color:#e2e8f0;";
    for (const line of fx.summaryLines) {
      const li = document.createElement("li");
      li.textContent = line;
      list.appendChild(li);
    }
    pop.appendChild(list);
  }
}

let __nightMaskCanvas = null;

export function drawFullMoonShimmer(ctx, cx, cy, now = performance.now(), radius = 240) {
  ctx.save();
  // Steady, whisper-soft silver-blue moonlight wash over a 3-hex radius (no pulsing)
  ctx.globalCompositeOperation = "source-over";
  const mg = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius);
  mg.addColorStop(0, "rgba(196, 224, 255, 0.065)");
  mg.addColorStop(0.42, "rgba(166, 206, 248, 0.038)");
  mg.addColorStop(0.76, "rgba(134, 180, 238, 0.015)");
  mg.addColorStop(1, "rgba(120, 170, 235, 0)");
  ctx.fillStyle = mg;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  // Subtle slow-drifting silver moonbeam flecks (steady brightness, no twinkling)
  for (let i = 0; i < 5; i++) {
    const ang = now * 0.00018 + i * (Math.PI * 2 / 5);
    const rr = radius * (0.28 + (i / 4) * 0.56);
    const mx = cx + Math.cos(ang) * rr;
    const my = cy + Math.sin(ang) * rr * 0.78;
    const alpha = (0.10 + (i % 3) * 0.035).toFixed(3);
    const mr = 0.85 + (i % 3) * 0.22;
    ctx.fillStyle = `rgba(220, 238, 255, ${alpha})`;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawNightLightingPass(ctx, w, h, opts = {}) {
  const {
    isClearMoon = false,
    hero = null,
    beacons = [],
    lanterns = [],
    moonRadius = 0,
    now = performance.now(),
  } = opts;
  const shadowFill = isClearMoon ? "rgba(10, 18, 42, 0.34)" : "rgba(8, 13, 30, 0.44)";

  // 1. Night shadow mask with steady destination-out cutouts (zero pulsing)
  if (typeof document !== "undefined" && typeof document.createElement === "function") {
    const mw = Math.max(1, Math.ceil(w));
    const mh = Math.max(1, Math.ceil(h));
    if (!__nightMaskCanvas) __nightMaskCanvas = document.createElement("canvas");
    if (__nightMaskCanvas.width !== mw || __nightMaskCanvas.height !== mh) {
      __nightMaskCanvas.width = mw;
      __nightMaskCanvas.height = mh;
    }
    const mctx = __nightMaskCanvas.getContext("2d");
    mctx.save();
    mctx.setTransform(1, 0, 0, 1, 0, 0);
    mctx.clearRect(0, 0, mw, mh);
    mctx.fillStyle = shadowFill;
    mctx.fillRect(0, 0, mw, mh);
    mctx.globalCompositeOperation = "destination-out";

    const carve = (x, y, r, peakAlpha, midStop, midAlpha) => {
      if (!(r > 0)) return;
      const g = mctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, `rgba(0, 0, 0, ${peakAlpha})`);
      g.addColorStop(midStop, `rgba(0, 0, 0, ${midAlpha})`);
      g.addColorStop(1, "rgba(0, 0, 0, 0)");
      mctx.fillStyle = g;
      mctx.beginPath();
      mctx.arc(x, y, r, 0, Math.PI * 2);
      mctx.fill();
    };

    if (hero) {
      carve(hero.x, hero.y, hero.cutR, 0.62, 0.55, 0.24);
      if (isClearMoon && moonRadius > 0) {
        carve(hero.x, hero.y, moonRadius, 0.26, 0.55, 0.12);
      }
    }
    for (const bn of beacons) {
      carve(bn.x, bn.y, bn.cutR, 0.50, 0.52, 0.18);
    }
    for (const ln of lanterns) {
      carve(ln.x, ln.y, ln.cutR, 0.40, 0.55, 0.12);
    }
    mctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.drawImage(__nightMaskCanvas, 0, 0, w, h);
    ctx.restore();
  } else {
    ctx.save();
    ctx.fillStyle = shadowFill;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // 2. Restrained, steady warm accents using source-over (no additive overlap or pulsing)
  const drawTint = (x, y, r, c0, c1, c2) => {
    if (!(r > 0)) return;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, c0);
    g.addColorStop(0.5, c1);
    g.addColorStop(1, c2);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };

  ctx.save();
  ctx.globalCompositeOperation = "source-over";
  if (hero) {
    drawTint(
      hero.x,
      hero.y,
      hero.warmR,
      isClearMoon ? "rgba(255, 204, 128, 0.05)" : "rgba(255, 204, 128, 0.09)",
      isClearMoon ? "rgba(251, 168, 82, 0.018)" : "rgba(251, 168, 82, 0.032)",
      "rgba(251, 168, 82, 0)"
    );
  }
  for (const bn of beacons) {
    drawTint(
      bn.x,
      bn.y,
      bn.warmR,
      "rgba(255, 198, 112, 0.095)",
      "rgba(245, 158, 60, 0.032)",
      "rgba(245, 158, 60, 0)"
    );
  }
  for (const ln of lanterns) {
    drawTint(
      ln.x,
      ln.y,
      ln.warmR,
      "rgba(255, 214, 134, 0.11)",
      "rgba(251, 168, 82, 0.03)",
      "rgba(251, 168, 82, 0)"
    );
  }
  ctx.restore();

  if (isClearMoon && hero && moonRadius > 0) {
    drawFullMoonShimmer(ctx, hero.x, hero.y, now, moonRadius);
  }
}

export function drawOverworldWeather(ctx, w, h, arenaContext = null) {
  syncWeatherPill(arenaContext);
  if (isShelteredFromWeather(viewState, arenaContext)) return;
  const wx = getOverworldWeatherState();
  const now = performance.now();
  const dt = __wxVis.lastTs ? Math.min(0.05, Math.max(0.001, (now - __wxVis.lastTs) / 1000)) : 0.016;
  __wxVis.lastTs = now;

  // Smooth crossfade between weather states
  const fadeRate = 0.85;
  if (__wxVis.activeKind !== wx.kind) {
    if (__wxVis.alpha > 0.02) {
      __wxVis.alpha = Math.max(0, __wxVis.alpha - dt * fadeRate * 1.35);
    } else {
      __wxVis.activeKind = wx.kind;
      __wxVis.alpha = 0;
    }
  } else {
    const target = wx.kind === "clear" ? 0 : 1;
    if (__wxVis.alpha < target) __wxVis.alpha = Math.min(target, __wxVis.alpha + dt * fadeRate);
    else if (__wxVis.alpha > target) __wxVis.alpha = Math.max(target, __wxVis.alpha - dt * fadeRate);
  }

  if (__wxVis.alpha <= 0.01 || __wxVis.activeKind === "clear") return;
  ensureWeatherPools(w, h);

  const kind = __wxVis.activeKind;
  const a = __wxVis.alpha;
  const cx = w * 0.5, cy = h * 0.5;
  const maxR = Math.hypot(w, h) * 0.56;

  ctx.save();

  if (kind === "fog") {
    // Dense mist — immediate hexes stay crystal clear, distance completely obscured
    const fogInner = Math.min(w, h) * 0.15;
    const fogOuter = Math.min(w, h) * 0.56;
    const vg = ctx.createRadialGradient(cx, cy, fogInner, cx, cy, fogOuter);
    vg.addColorStop(0,    "rgba(214, 222, 228, 0)");
    vg.addColorStop(0.22, `rgba(212, 220, 226, ${(0.18 * a).toFixed(3)})`);
    vg.addColorStop(0.50, `rgba(200, 210, 218, ${(0.72 * a).toFixed(3)})`);
    vg.addColorStop(0.76, `rgba(186, 198, 208, ${(0.96 * a).toFixed(3)})`);
    vg.addColorStop(1,    `rgba(178, 192, 204, ${(0.995 * a).toFixed(3)})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);

    // Slow drifting fog banks (muted near center so close hexes stay crisp)
    const clearR = Math.min(w, h) * 0.22;
    for (const p of __wxVis.fogPuffs) {
      p.x += p.spd * dt;
      if (p.x - p.r > w + 40) p.x = -p.r - 40;
      const distC = Math.hypot(p.x - cx, p.y - cy);
      const puffFade = Math.min(1, Math.max(0.18, (distC - clearR * 0.4) / clearR));
      const g = ctx.createRadialGradient(p.x, p.y, p.r * 0.08, p.x, p.y, p.r);
      g.addColorStop(0, `rgba(226, 234, 240, ${(p.a * puffFade * a).toFixed(3)})`);
      g.addColorStop(1, "rgba(226, 234, 240, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === "rain") {
    // Subtle overcast storm-slate tint
    const vg = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.18, cx, cy, maxR);
    vg.addColorStop(0, `rgba(22, 36, 56, ${(0.08 * a).toFixed(3)})`);
    vg.addColorStop(0.65, `rgba(20, 34, 52, ${(0.18 * a).toFixed(3)})`);
    vg.addColorStop(1, `rgba(14, 24, 40, ${(0.34 * a).toFixed(3)})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);

    // Light misty rain-haze gradient (clear center, gentle atmospheric mist toward edges)
    const haze = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.18, cx, cy, maxR * 1.04);
    haze.addColorStop(0,    "rgba(176, 194, 210, 0)");
    haze.addColorStop(0.45, `rgba(168, 188, 204, ${(0.12 * a).toFixed(3)})`);
    haze.addColorStop(0.78, `rgba(154, 174, 192, ${(0.29 * a).toFixed(3)})`);
    haze.addColorStop(1,    `rgba(140, 162, 182, ${(0.46 * a).toFixed(3)})`);
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, w, h);

    // Update ground splashes first (drawn beneath falling streaks)
    const nextSplashes = [];
    for (const sp of __wxVis.splashes) {
      sp.age += dt;
      if (sp.age >= sp.dur) continue;
      nextSplashes.push(sp);
      const t = sp.age / sp.dur;
      const fade = (1 - t) * a;
      const rx = 1.4 + t * sp.maxR;
      const ry = rx * 0.44; // Flattened ellipse to match 2.5D ground tilt

      ctx.strokeStyle = `rgba(210, 234, 255, ${(0.52 * fade).toFixed(3)})`;
      ctx.lineWidth = sp.heavy ? 1.15 : 0.85;
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Tiny upward bounce ticks right on impact
      if (t < 0.42) {
        const bt = t / 0.42;
        const kick = (1 - bt) * (sp.heavy ? 4.8 : 3.2);
        const spread = 1.5 + bt * (sp.heavy ? 4.5 : 3.0);
        ctx.strokeStyle = `rgba(224, 242, 255, ${(0.62 * (1 - bt) * a).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(sp.x - spread * 0.4, sp.y - 0.5);
        ctx.lineTo(sp.x - spread, sp.y - kick);
        ctx.moveTo(sp.x + spread * 0.4, sp.y - 0.5);
        ctx.lineTo(sp.x + spread, sp.y - kick);
        ctx.stroke();
      }
    }
    __wxVis.splashes = nextSplashes;

    // Step drops & batch into two depth layers
    ctx.lineCap = "round";
    for (let pass = 0; pass < 2; pass++) {
      const isHeavyPass = pass === 1;
      ctx.strokeStyle = isHeavyPass
        ? `rgba(202, 230, 255, ${(0.48 * a).toFixed(3)})`
        : `rgba(170, 204, 236, ${(0.26 * a).toFixed(3)})`;
      ctx.lineWidth = isHeavyPass ? 1.35 : 0.9;
      ctx.beginPath();
      for (const d of __wxVis.rain) {
        if (d.heavy !== isHeavyPass) continue;
        d.x -= d.spd * 0.25 * dt;
        d.y += d.spd * dt;

        if (d.y >= d.landY || d.x < -60) {
          if (d.y >= d.landY && d.x >= 0 && d.x <= w && __wxVis.splashes.length < 75 && Math.random() < (d.heavy ? 0.34 : 0.14)) {
            __wxVis.splashes.push({
              x: d.x,
              y: d.landY,
              age: 0,
              dur: 0.22 + Math.random() * 0.14,
              maxR: d.heavy ? (6.5 + Math.random() * 4.5) : (4.0 + Math.random() * 3.0),
              heavy: d.heavy,
            });
          }
          d.landY = h * (0.14 + Math.random() * 0.84);
          d.x = Math.random() * (w + 260) - 40;
          d.y = -20 - Math.random() * 90;
        }
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - d.len * 0.26, d.y + d.len);
      }
      ctx.stroke();
    }
  } else if (kind === "snow") {
    // Cold frost-white veil around the dome edges
    const vg = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.16, cx, cy, maxR);
    vg.addColorStop(0, `rgba(226, 238, 250, ${(0.04 * a).toFixed(3)})`);
    vg.addColorStop(0.58, `rgba(212, 228, 242, ${(0.24 * a).toFixed(3)})`);
    vg.addColorStop(1, `rgba(196, 216, 236, ${(0.54 * a).toFixed(3)})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);

    // Drifting snow particles with soft wind sway
    const tSec = now * 0.0014;
    for (const f of __wxVis.snow) {
      f.y += f.spd * dt;
      f.x += (f.drift + Math.sin(tSec + f.phase) * 18) * dt;
      if (f.y > h + 10) {
        f.y = -8;
        f.x = Math.random() * w;
      }
      if (f.x < -10) f.x = w + 10;
      else if (f.x > w + 10) f.x = -10;
      ctx.fillStyle = `rgba(244, 250, 255, ${(f.a * a).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

export function drawOverworld(ctx, w, h, overlays = {}) {
  __owViewW = w; __owViewH = h;
  ensureOverworldMountsAndBoats();
  ctx.fillStyle = "#d9cca9";
  ctx.fillRect(0, 0, w, h);
  const pos = store.atlasState.playerPos || { q: 0, r: 0 };
  const sm = viewState.stepMotion;
  let trudgePt = null, trudgeProg = 0;
  if (sm.active) {
    const maxStepPx = OVERWORLD_R * 6;
    if (Math.abs(sm.toX - sm.fromX) > maxStepPx) {
      sm.active = false;
      viewState.cam.x = sm.toX;
      viewState.cam.y = sm.toY;
    } else {
      const t = Math.min(1, (performance.now() - sm.startMs) / Math.max(1, sm.durMs));
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      trudgeProg = t;
      trudgePt = { x: sm.fromX + (sm.toX - sm.fromX) * ease, y: sm.fromY + (sm.toY - sm.fromY) * ease };
      viewState.cam.x = trudgePt.x;
      viewState.cam.y = trudgePt.y;
      if (t >= 1) sm.active = false;
    }
  }

  const camX = viewState.cam.x - viewState.pan.x;
  const camY = viewState.cam.y - viewState.pan.y;
  const revSet = new Set(store.atlasState.revealed || []);
  const visSet = new Set(store.atlasState.visited || []);
  const centerHex = pxToOwHex(camX, camY);
  const wrappedOwPx = (q, r) => owHexToPx(centerHex.q + shortestDeltaQ(centerHex.q, q), r);
  const spanQ = Math.ceil((w / 2) / (OVERWORLD_R * 1.5)) + 3;
  const spanR = Math.ceil((h / 2) / (OVERWORLD_R * 1.5 * owTiltY())) + 5;

  const __tiltY = owTiltY();
  for (let dr = -spanR; dr <= spanR; dr++) {
    for (let dq = -spanQ; dq <= spanQ; dq++) {
      const q = centerHex.q + dq, r = centerHex.r + dr;
      const wq = wrapQ(q);
      const p = owHexToPx(q, r);
      const sx = w / 2 + (p.x - camX), sy = h / 2 + (p.y - camY);
      if (sx < -OVERWORLD_R * 2.5 || sx > w + OVERWORLD_R * 2.5 || sy < -OVERWORLD_R * 4.5 || sy > h + OVERWORLD_R * 2.0) continue;

      const d = axialDist(pos, { q: wq, r });
      const revealed = revSet.has(`${wq},${r}`) || visSet.has(`${wq},${r}`) || d <= 2;
      if (!revealed) {
        drawOwHexSkirtAndBevel(ctx, sx, sy, OVERWORLD_R - 1.2, __tiltY, 0, "fog", false);
        traceOwHex25D(ctx, sx, sy, OVERWORLD_R - 1.2, __tiltY);
        ctx.fillStyle = "#2b2117"; ctx.fill();
        ctx.strokeStyle = "#3f3122"; ctx.lineWidth = 1; ctx.stroke();
        continue;
      }

      const info = getOverworldHexInfo(wq, r);
      const __elev = owHexElev(info.kind);
      const __pts25 = drawOwHexSkirtAndBevel(ctx, sx, sy, OVERWORLD_R - 1.2, __tiltY, __elev, info.kind, true);
      traceOwHex25D(ctx, sx, sy - __elev, OVERWORLD_R - 1.2, __tiltY);
      const isAdj = d === 1;
      const isHov = viewState.hoveredHex && wrapQ(viewState.hoveredHex.q) === wq && viewState.hoveredHex.r === r;

      ctx.save();
      const zoom = 1;
  ctx.translate(w / 2, h / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);
      ctx.fillStyle = getBiomeFill(ctx, info.kind);
      ctx.fill();
      ctx.restore();

      // Subtle deterministic per-hex tonal variation breaks up repeated patches naturally
      const hVar = (((wq * 73856093) ^ (r * 19349663)) >>> 0) % 100;
      if (hVar < 26) {
        ctx.fillStyle = "rgba(255, 248, 214, 0.065)";
        ctx.fill();
      } else if (hVar > 74) {
        ctx.fillStyle = "rgba(14, 24, 32, 0.075)";
        ctx.fill();
      }

      const wKind = classifyWaterKind(info);
      const __snowA = (typeof getSnowCoverAlpha === "function") ? getSnowCoverAlpha() : 0;
      // Gentle water shimmer on unfrozen lakes, rivers, and oceans
      if (wKind !== "none" && __snowA < 0.6) {
        const glint = Math.sin(performance.now() * 0.0018 + wq * 0.9 + r * 1.3);
        if (glint > 0.55) {
          const ga = ((glint - 0.55) * 0.24).toFixed(3);
          ctx.fillStyle = `rgba(210, 242, 255, ${ga})`;
          ctx.fill();
        }
      }
      if (__snowA > 0.01) {
        if (wKind === "none") {
          const isHighRock = info.kind === "crag" || info.kind === "mtn";
          ctx.fillStyle = isHighRock
            ? `rgba(222, 234, 246, ${(0.76 * __snowA).toFixed(3)})`
            : `rgba(241, 247, 254, ${(0.86 * __snowA).toFixed(3)})`;
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(26, 50, 74, ${(0.34 * __snowA).toFixed(3)})`;
          ctx.fill();
        }
      }
      if (d === 0) { ctx.strokeStyle = __snowA > 0.35 ? `rgba(148, 178, 206, ${(0.65 * __snowA).toFixed(3)})` : "rgba(74, 52, 28, 0.45)"; ctx.lineWidth = 1.2; }
      else { ctx.strokeStyle = __snowA > 0.35 && wKind === "none" ? `rgba(176, 200, 222, ${(0.72 * __snowA).toFixed(3)})` : info.style.stroke; ctx.lineWidth = 1.05; }
      ctx.stroke();

      if (!isOw25D() && d > 2) { ctx.fillStyle = "rgba(48, 34, 20, 0.22)"; ctx.fill(); }
      drawOwHexHillshade(ctx, __pts25, info.kind, true);

      
    }
  }

  // BEGIN_ROAD_DRAW_V1
  {
    const __edges = (typeof getOverworldRoadEdges === "function") ? getOverworldRoadEdges() : [];
    if (__edges.length > 0) {
      const __tilt = (typeof owTiltY === "function") ? owTiltY() : 1;
      const __curve = (x, y) => (typeof owCurvePt === "function") ? owCurvePt(x, y, w, h) : { x, y };
      const __elevOf = (q, r) => (typeof owHexElev === "function") ? owHexElev(getOverworldHexInfo(wrapQ(q), r).kind) : 0;
      const __polylines = [];

      for (const edge of __edges) {
        if (!edge || !edge.a || !edge.b) continue;
        const aq = wrapQ(edge.a.q), ar = edge.a.r;
        const bq = wrapQ(edge.b.q), br = edge.b.r;
        const ka = `${aq},${ar}`, kb = `${bq},${br}`;
        const revA = revSet.has(ka) || visSet.has(ka) || axialDist(pos, { q: aq, r: ar }) <= 2;
        const revB = revSet.has(kb) || visSet.has(kb) || axialDist(pos, { q: bq, r: br }) <= 2;
        if (!revA && !revB) continue;

        // Keep both endpoints adjacent across the horizontal wrap seam
        const waq = centerHex.q + shortestDeltaQ(centerHex.q, aq);
        const wbq = waq + shortestDeltaQ(aq, bq);
        const pa = owHexToPx(waq, ar);
        const pb = owHexToPx(wbq, br);
        const aElev = __elevOf(aq, ar);
        const bElev = __elevOf(bq, br);

        const rawAx = w / 2 + (pa.x - camX), rawAy = h / 2 + (pa.y - camY) - aElev;
        const rawBx = w / 2 + (pb.x - camX), rawBy = h / 2 + (pb.y - camY) - bElev;
        if (Math.max(rawAx, rawBx) < -220 || Math.min(rawAx, rawBx) > w + 220 ||
            Math.max(rawAy, rawBy) < -280 || Math.min(rawAy, rawBy) > h + 220) continue;

        // Subdivide in flat world space, then project every sample onto the 2.5D dome
        const steps = 5;
        const pts = [];
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          pts.push(__curve(rawAx + (rawBx - rawAx) * t, rawAy + (rawBy - rawAy) * t));
        }
        __polylines.push(pts);
      }

      if (__polylines.length > 0) {
        const __trace = () => {
          ctx.beginPath();
          for (const pts of __polylines) {
            ctx.moveTo(pts[0].x, pts[0].y);
            for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
          }
        };
        ctx.save();
        ctx.setLineDash([]);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = "#3f2d1c";
        ctx.lineWidth = __tilt < 0.9 ? 6.2 : 6.5;
        __trace();
        ctx.stroke();
        ctx.strokeStyle = "#d6c196";
        ctx.lineWidth = __tilt < 0.9 ? 3.4 : 3.6;
        __trace();
        ctx.stroke();
        ctx.restore();
      }
    }
  }
  // END_ROAD_DRAW_V1
  // BEGIN_WAYSTATION_DRAW
  {
    const __wss = (typeof getWayStations === "function") ? getWayStations() : [];
    for (const ws of __wss) {
      const wq = wrapQ(ws.q), wr = ws.r;
      const wk = `${wq},${wr}`;
      if (!revSet.has(wk) && !visSet.has(wk) && axialDist(pos, ws) > 2) continue;
      const wp = wrappedOwPx(ws.q, ws.r);
      const __wsElev = (typeof owHexElev === "function") ? owHexElev(getOverworldHexInfo(wq, wr).kind) : 0;
      const __wsPt = (typeof owCurvePt === "function")
        ? owCurvePt(w / 2 + (wp.x - camX), h / 2 + (wp.y - camY) - __wsElev, w, h)
        : { x: w / 2 + (wp.x - camX), y: h / 2 + (wp.y - camY) - __wsElev };
      const sx = __wsPt.x, sy = __wsPt.y;
      if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) continue;

      if (typeof drawOwGroundShadow === "function") {
        drawOwGroundShadow(ctx, sx, sy + 7, 11.5, 4.2, 0.34);
      }

      ctx.save();
      ctx.translate(sx, sy);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";

      // Cabin walls (warm stone/plaster)
      ctx.fillStyle = "#e8dcc4";
      ctx.strokeStyle = "#3b2a1a";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-7.5, -2.5, 15, 9.5, 1.5);
      ctx.fill();
      ctx.stroke();

      // Subtle shaded side wall for 2.5D depth
      ctx.fillStyle = "rgba(74, 52, 32, 0.18)";
      ctx.fillRect(1.5, -2, 5.5, 8.5);

      // Doorway
      ctx.fillStyle = "#4b3522";
      ctx.beginPath();
      ctx.roundRect(-2.2, 1.5, 4.4, 5.5, [2, 2, 0, 0]);
      ctx.fill();

      // Warm lantern window
      ctx.fillStyle = "#fde68a";
      ctx.strokeStyle = "#5c4028";
      ctx.lineWidth = 0.8;
      ctx.fillRect(3.2, 0.8, 2.8, 2.6);
      ctx.strokeRect(3.2, 0.8, 2.8, 2.6);

      // Pitched timber/thatch roof
      ctx.fillStyle = "#8c5230";
      ctx.strokeStyle = "#2f1f12";
      ctx.lineWidth = 1.45;
      ctx.beginPath();
      ctx.moveTo(-10, -1.8);
      ctx.lineTo(0, -10.5);
      ctx.lineTo(10, -1.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Tiny chimney
      ctx.fillStyle = "#7b6c5a";
      ctx.fillRect(3.8, -8.8, 2.8, 4.4);
      ctx.strokeRect(3.8, -8.8, 2.8, 4.4);

      ctx.restore();
    }
  }
  // END_WAYSTATION_DRAW

  // Auto-walk wayfinding dotted path preview
  if (false && Array.isArray(viewState.autoWalkPath) && viewState.autoWalkPath.length > 0) {
    ctx.save();
    ctx.strokeStyle = "rgba(52, 211, 153, 0.85)";
    ctx.lineWidth = 3;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    const p0 = owHexToPx(pos.q, pos.r);
    ctx.moveTo(w / 2 + (p0.x - camX), h / 2 + (p0.y - camY));
    for (const st of viewState.autoWalkPath) {
      const sp = owHexToPx(st.q, st.r);
      ctx.lineTo(w / 2 + (sp.x - camX), h / 2 + (sp.y - camY));
    }
    ctx.stroke();
    ctx.setLineDash([]);
    const dest = viewState.autoWalkPath[viewState.autoWalkPath.length - 1];
    const dp = owHexToPx(dest.q, dest.r);
    ctx.fillStyle = "#34d399";
    ctx.beginPath();
    ctx.arc(w / 2 + (dp.x - camX), h / 2 + (dp.y - camY), 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Wild Horses, Tethered Horse, & Moored Boats
  const drawMapMount = (q, r, icon, ringColor) => {
    const k = `${wrapQ(q)},${r}`;
    if (!revSet.has(k) && !visSet.has(k) && axialDist(pos, { q, r }) > 2) return;
    const mp = wrappedOwPx(q, r);
    const __mElev = owHexElev(getOverworldHexInfo(wrapQ(q), r).kind);
    const __mp25 = owCurvePt(w / 2 + (mp.x - camX), h / 2 + (mp.y - camY) - __mElev, w, h);
    const msx = __mp25.x, msy = __mp25.y;
    if (msx < -50 || msx > w + 50 || msy < -50 || msy > h + 50) return;
    drawOwGroundShadow(ctx, msx, msy + 11, 13, 5, 0.34);

    const INK = "#1e1b18";
    const isParked = ringColor === "#facc15" || ringColor === "#38bdf8";

    ctx.save();
    ctx.translate(msx, msy);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Soft ground shadow (no circular medallion)
    ctx.fillStyle = "rgba(30, 27, 24, 0.24)";
    ctx.beginPath();
    ctx.ellipse(0, 12, 12, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    if (icon === "🐎") {
      // Borderless hand-inked horse miniature
      const coat = isParked ? "#7c3f16" : "#8b4513";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.1;

      // Tail
      ctx.strokeStyle = "#291a10";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.quadraticCurveTo(-14.5, 2.5, -13.5, 8.5);
      ctx.stroke();

      // Legs
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(-7, 4); ctx.lineTo(-9, 12);
      ctx.moveTo(-3.5, 4.5); ctx.lineTo(-3, 12);
      ctx.moveTo(3.5, 4.5); ctx.lineTo(2.5, 12);
      ctx.moveTo(7, 4); ctx.lineTo(9.5, 11.5);
      ctx.stroke();

      // Body
      ctx.fillStyle = coat;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(-0.5, 1.5, 9.5, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Neck & head
      ctx.beginPath();
      ctx.moveTo(4.5, -0.5);
      ctx.lineTo(8, -9.5);
      ctx.lineTo(10, -12.5); // ear
      ctx.lineTo(11, -9);
      ctx.lineTo(15, -6.5);  // muzzle
      ctx.lineTo(13.2, -3.8);
      ctx.lineTo(9.2, -4.8);
      ctx.lineTo(7.5, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Dark mane
      ctx.strokeStyle = "#291a10";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(7.5, -9.5);
      ctx.lineTo(4.2, -2);
      ctx.stroke();

      // Saddle blanket on your own parked horse
      if (isParked) {
        ctx.fillStyle = "#eab308";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(-4.5, -3.8, 7.5, 6.2, 1.5) : ctx.rect(-4.5, -3.8, 7.5, 6.2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (icon === "⛵") {
      // Borderless hand-inked wooden skiff
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      // Mast
      ctx.beginPath();
      ctx.moveTo(-1, 3); ctx.lineTo(-1, -12.5);
      ctx.stroke();
      // Canvas sail
      ctx.fillStyle = isParked ? "#e0f2fe" : "#fef3c7";
      ctx.beginPath();
      ctx.moveTo(-0.5, -11.5);
      ctx.quadraticCurveTo(9, -6, 10, 2);
      ctx.lineTo(-0.5, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Timber hull
      ctx.fillStyle = "#92400e";
      ctx.beginPath();
      ctx.moveTo(-12, 3);
      ctx.lineTo(12, 3);
      ctx.lineTo(8.5, 9.5);
      ctx.lineTo(-8.5, 9.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  };
  for (const wh of Object.values(store.atlasState?.wildMounts || {})) {
    if (wh && typeof wh.q === "number") drawMapMount(wh.q, wh.r, "🐎", "#d97706");
  }
  for (const wb of Object.values(store.atlasState?.worldBoats || {})) {
    if (wb && typeof wb.q === "number") drawMapMount(wb.q, wb.r, "⛵", "#0284c7");
  }
  const ph = store.character?.transport?.parkedHorse;
  if (ph && typeof ph.q === "number" && store.character?.transport?.mode !== "horse") {
    drawMapMount(ph.q, ph.r, "🐎", "#facc15");
  }
  const pb = store.character?.transport?.parkedBoat;
  if (pb && typeof pb.q === "number" && store.character?.transport?.mode !== "boat") {
    drawMapMount(pb.q, pb.r, "⛵", "#38bdf8");
  }

  overlays.drawResurrectionDebtTracker?.(ctx, w, h, camX, camY);

  // Subtle planetary curvature atmospheric falloff in 2.5D mode
  if (isOwGlobeActive()) {
    ctx.save();
    const gRad = Math.max(w, h) * 0.68;
    const dg = ctx.createRadialGradient(w * 0.5, h * 0.48, gRad * 0.34, w * 0.5, h * 0.52, gRad);
    dg.addColorStop(0, "rgba(255, 248, 226, 0.03)");
    dg.addColorStop(0.62, "rgba(0, 0, 0, 0)");
    dg.addColorStop(1, "rgba(22, 14, 9, 0.36)");
    ctx.fillStyle = dg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Subtle atmospheric edge vignette (keeps greens and ocean blues crisp)
  const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.36, w / 2, h / 2, Math.max(w, h) * 0.72);
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(16, 18, 24, 0.34)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // Landmark category icons (names appear on hover only) + curling chimney smoke
  const _owNow = performance.now();
  const _smokeNodes = [];
  const _beaconNodes = [];
  for (const n of Object.values(store.atlasState?.nodes || {})) {
    if (!n || typeof n.q !== "number" || typeof n.r !== "number") continue;
    const nk = `${wrapQ(n.q)},${n.r}`;
    if (!revSet.has(nk) && !visSet.has(nk)) continue;
    const np = wrappedOwPx(n.q, n.r);
    const __nElev = owHexElev(getOverworldHexInfo(wrapQ(n.q), n.r).kind);
    const __np25 = owCurvePt(w / 2 + (np.x - camX), h / 2 + (np.y - camY) - __nElev, w, h);
    const nsx = __np25.x, nsy = __np25.y;
    if (nsx < -60 || nsx > w + 60 || nsy < -60 || nsy > h + 60) continue;
    drawOwGroundShadow(ctx, nsx, nsy + 14, 21, 7.5, 0.36);
    const cat = classifyLandmarkCategory(n);
    const nTier = n.tier || (n.kind === "home_base" ? (store.homeBase?.tier || 1) : 1);
    drawLandmarkIcon(ctx, nsx, nsy, cat, nTier);
    if (cat === "town" || cat === "castle" || cat === "camp" || cat === "home_base" || cat === "tower") {
      const isMajor = cat === "castle" || cat === "town";
      _beaconNodes.push({ x: nsx, y: nsy, cutR: isMajor ? 46 : 38, warmR: isMajor ? 32 : 26 });
      if (cat !== "tower") _smokeNodes.push({ x: nsx + 5, y: nsy - 16, seed: (wrapQ(n.q) * 31 + n.r * 17) & 255 });
    }
  }

  // Gentle curling chimney smoke above settlements, keeps, camps & Home Base
  if (_smokeNodes.length > 0) {
    ctx.save();
    for (const sm of _smokeNodes) {
      for (let i = 0; i < 4; i++) {
        const phase = ((_owNow * 0.00028 + i * 0.25 + sm.seed * 0.01) % 1);
        const sxP = sm.x + Math.sin(phase * 4 + sm.seed) * 4 + phase * 12;
        const syP = sm.y - phase * 26;
        const rad = 2.6 + phase * 5.2;
        const alpha = (1 - phase) * 0.30;
        ctx.fillStyle = `rgba(226, 224, 218, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sxP, syP, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Living Overworld Actors: Caravans, Warden Patrols & Friendly Roadside Characters
  const _todNow = getTimeOfDayState();
  const _actorLanterns = [];
  for (const act of (store.atlasState?.livingActors || [])) {
    if (!act || typeof act.q !== "number" || typeof act.r !== "number") continue;
    const ak = `${wrapQ(act.q)},${act.r}`;
    if (!revSet.has(ak) && !visSet.has(ak)) continue;
    const ap = wrappedOwPx(act.q, act.r);
    const __aElev = owHexElev(getOverworldHexInfo(wrapQ(act.q), act.r).kind);
    const __ap25 = owCurvePt(w / 2 + (ap.x - camX), h / 2 + (ap.y - camY) - __aElev, w, h);
    const asx = __ap25.x, asy = __ap25.y;
    if (asx < -50 || asx > w + 50 || asy < -50 || asy > h + 50) continue;
    drawOwGroundShadow(ctx, asx, asy + 13, 14, 5, 0.36);
    drawOverworldActorIcon(ctx, asx, asy, act, _todNow.isNight || _todNow.isDusk);
    if (act.type === "caravan" || act.type === "patrol") {
      const isCaravan = act.type === "caravan";
      _actorLanterns.push({
        x: asx + (isCaravan ? 12 : 8),
        y: asy - 2,
        cutR: isCaravan ? 28 : 22,
        warmR: isCaravan ? 16 : 12,
      });
    }
  }

  // Overworld wandering/chasing enemy tokens (hover-only labels)
  for (const re of (store.atlasState?.roamingEnemies || [])) {
    if (!re || typeof re.q !== "number") continue;
    const rk = `${wrapQ(re.q)},${re.r}`;
    if (!revSet.has(rk) && !visSet.has(rk)) continue;
    const rp = wrappedOwPx(re.q, re.r);
    const __rElev = owHexElev(getOverworldHexInfo(wrapQ(re.q), re.r).kind);
    const __rp25 = owCurvePt(w / 2 + (rp.x - camX), h / 2 + (rp.y - camY) - __rElev, w, h);
    const rsx = __rp25.x, rsy = __rp25.y;
    if (rsx < -60 || rsx > w + 60 || rsy < -60 || rsy > h + 60) continue;
    if (re.aquatic) {
      ctx.save();
      ctx.fillStyle = "rgba(8, 47, 73, 0.42)";
      ctx.beginPath();
      ctx.ellipse(rsx, rsy + 14, 17, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      drawOwGroundShadow(ctx, rsx, rsy + 17, 14, 5, 0.38);
    }
    drawRoamingEnemyIcon(ctx, rsx, rsy, Boolean(re.aggro), re);
  }

  // Player token (person on foot, horse when riding, skiff when sailing)
  const pp = trudgePt || wrappedOwPx(pos.q, pos.r);
  const __pElev = owHexElev(getOverworldHexInfo(wrapQ(pos.q), pos.r).kind);
  const __pp25 = owCurvePt(w / 2 + (pp.x - camX), h / 2 + (pp.y - camY) - __pElev, w, h);
  const psx = __pp25.x, psy = __pp25.y;
  if (trudgePt) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(psx, psy, 17.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * trudgeProg);
    ctx.strokeStyle = sm.ringColor; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.restore();
  }
  const trMode = store.character?.transport?.mode || "foot";
  const __curPos = store?.atlasState?.playerPos || { q: 0, r: 0 };
  const __effectiveTrMode = ((typeof isRoadHex === "function") && isRoadHex(__curPos.q, __curPos.r)) ? "horse" : trMode;
  if (typeof window.drawChapterGateMarker === "function") window.drawChapterGateMarker(ctx, w, h, camX, camY);
  if (typeof drawSnowTracks === "function") drawSnowTracks(ctx, w, h, camX, camY, wrappedOwPx);
  drawOwGroundShadow(ctx, psx, psy + 13, 15, 5.5, 0.40);
  drawPlayerToken(ctx, psx, psy, trMode);

  // Flash banner
  if (sm.flashUntil > Date.now() && sm.flashText) {
    ctx.save();
    ctx.font = "700 12px system-ui, sans-serif";
    const fw = ctx.measureText(sm.flashText).width + 20;
    ctx.fillStyle = "rgba(15, 23, 42, 0.94)"; ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.roundRect(w / 2 - fw / 2, 62, fw, 26, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#bae6fd"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(sm.flashText, w / 2, 75);
    ctx.restore();
  }

  // Subtle steady hex highlight for Tracked Lead when on screen & revealed
  // (Off-screen bearings and Home Settlement pin live in the collapsible Radar Compass.)
  const tracked = getTrackedLead();
  if (tracked) {
    const isTurnIn = tracked.kind === "contract" && tracked.status === "ready";
    const tq = isTurnIn ? tracked.turnInQ : tracked.targetQ;
    const tr = isTurnIn ? tracked.turnInR : tracked.targetR;
    if (typeof tq === "number" && typeof tr === "number") {
      const distH = axialDist(pos, { q: tq, r: tr });
      const tp = wrappedOwPx(tq, tr);
      const __tRawX = w / 2 + (tp.x - camX);
      const __tRawY = h / 2 + (tp.y - camY);
      const __tElev = owHexElev(getOverworldHexInfo(wrapQ(tq), tr).kind);
      const __tCurved = owCurvePt(__tRawX, __tRawY - __tElev, w, h);
      const tsx = __tCurved.x;
      const tsy = __tCurved.y;
      const color = isTurnIn ? "#4ade80" : "#facc15";

      if (distH > 0) {
        const padX = 88, padTop = 94, padBot = 46;
        const onScreen = tsx >= padX && tsx <= w - padX && tsy >= padTop && tsy <= h - padBot;
        const targetRevealed = revSet.has(`${tq},${tr}`) || visSet.has(`${tq},${tr}`) || distH <= 2;

        if (onScreen && targetRevealed) {
          ctx.save();
          ctx.lineJoin = "round";
          traceOwHex25D(ctx, __tRawX, __tRawY - __tElev, OVERWORLD_R - 1.4, __tiltY);

          ctx.globalAlpha = 0.08;
          ctx.fillStyle = color;
          ctx.fill();

          ctx.globalAlpha = 0.9;
          ctx.strokeStyle = color;
          ctx.lineWidth = 2.4;
          ctx.stroke();

          traceOwHex25D(ctx, __tRawX, __tRawY - __tElev, OVERWORLD_R - 4.2, __tiltY);
          ctx.globalAlpha = 0.45;
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 1.0;
          ctx.stroke();
          ctx.restore();
        }
      }
    }
  }

  // Hover tooltip
  if (viewState.hoveredHex && typeof viewState.hoveredHex.q === "number") {
    const hHex = viewState.hoveredHex;
    const hKey = `${hHex.q},${hHex.r}`;
    const hRevealed = revSet.has(hKey) || visSet.has(hKey);
    if (hRevealed) {
      const hInfo = getOverworldHexInfo(hHex.q, hHex.r);
      const hRoam = getRoamingEnemyAt(hHex.q, hHex.r);
      const hActor = (store.atlasState?.livingActors || []).find(
        (a) => a && typeof a.q === "number" && wrapQ(a.q) === wrapQ(hHex.q) && a.r === hHex.r
      );
      if (hRoam) {
        const title = hRoam.name;
        const hp = owHexToPx(hHex.q, hHex.r);
        const __hp25 = owCurvePt(w / 2 + (hp.x - camX), h / 2 + (hp.y - camY) - owHexElev(hInfo.kind), w, h);
        const hsx = __hp25.x;
        const hsy = __hp25.y - OVERWORLD_R - 14;
        ctx.save();
        ctx.font = "700 12px system-ui, sans-serif";
        const boxW = ctx.measureText(title).width + 20;
        const boxH = 24;
        const bx = Math.max(10, Math.min(w - boxW - 10, hsx - boxW / 2));
        const by = Math.max(66, Math.min(h - boxH - 12, hsy - boxH / 2));
        ctx.fillStyle = "rgba(18, 8, 10, 0.95)";
        ctx.strokeStyle = hRoam.aggro ? "#f87171" : "#dc2626";
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.roundRect(bx, by, boxW, boxH, 7); ctx.fill(); ctx.stroke();
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = "#fee2e2";
        ctx.fillText(title, bx + boxW / 2, by + boxH / 2);
        ctx.restore();
      } else if (hActor) {
        const title = `${hActor.icon || "🚐"} ${hActor.name}`;
        const hp = owHexToPx(hHex.q, hHex.r);
        const __hp25 = owCurvePt(w / 2 + (hp.x - camX), h / 2 + (hp.y - camY) - owHexElev(hInfo.kind), w, h);
        const hsx = __hp25.x;
        const hsy = __hp25.y - OVERWORLD_R - 14;
        ctx.save();
        ctx.font = "700 12px system-ui, sans-serif";
        const boxW = ctx.measureText(title).width + 20;
        const boxH = 24;
        const bx = Math.max(10, Math.min(w - boxW - 10, hsx - boxW / 2));
        const by = Math.max(66, Math.min(h - boxH - 12, hsy - boxH / 2));
        ctx.fillStyle = "rgba(26, 20, 14, 0.95)";
        ctx.strokeStyle = "#d4a752";
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.roundRect(bx, by, boxW, boxH, 7); ctx.fill(); ctx.stroke();
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = "#fef3c7";
        ctx.fillText(title, bx + boxW / 2, by + boxH / 2);
        ctx.restore();
      } else if (hInfo.isLandmark) {
        const dH = axialDist(pos, hHex);
        const cat = classifyLandmarkCategory(hInfo);
        const meta = LANDMARK_META[cat] || LANDMARK_META.ruin;
        const title = hInfo.name;
        const sub = dH === 1
          ? (store.encounterLocked ? "🔒 Locked in Encounter" : meta.label)
          : `${meta.label} · ${fmtMiles(dH)} away`;

        const hp = owHexToPx(hHex.q, hHex.r);
        const hsx = w / 2 + (hp.x - camX);
        const hsy = h / 2 + (hp.y - camY) - OVERWORLD_R - 14;

        ctx.save();
        ctx.font = "700 12px system-ui, sans-serif";
        const w1 = ctx.measureText(title).width;
        ctx.font = "500 10.5px system-ui, sans-serif";
        const w2 = ctx.measureText(sub).width;
        const boxW = Math.max(w1, w2) + 20;
        const boxH = 36;
        const bx = Math.max(10, Math.min(w - boxW - 10, hsx - boxW / 2));
        const by = Math.max(66, Math.min(h - boxH - 12, hsy - boxH / 2));

        ctx.fillStyle = "rgba(10, 11, 16, 0.94)";
        ctx.strokeStyle = meta.ring;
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
    }
  }
  // Subtle daytime bird flocks (clear/fog dawn & day only — no wildlife tokens)
  const _wxState = getOverworldWeatherState();
  if ((_todNow.isDawn || _todNow.isDay) && _wxState.kind !== "rain" && _wxState.kind !== "snow") {
    ctx.save();
    ctx.strokeStyle = "rgba(38, 34, 28, 0.36)";
    ctx.lineWidth = 1.4;
    ctx.lineCap = "round";
    for (let fl = 0; fl < 2; fl++) {
      const baseX = ((_owNow * (0.016 + fl * 0.005) + fl * w * 0.55) % (w + 180)) - 90;
      const baseY = h * (0.24 + fl * 0.34) + Math.sin(_owNow * 0.0007 + fl * 2.1) * 18;
      for (let b = 0; b < 3; b++) {
        const bx = baseX - b * 14 + (b % 2) * 4;
        const by = baseY + (b === 1 ? -7 : (b === 2 ? 6 : 0));
        const flap = Math.sin(_owNow * 0.0075 + b * 1.3 + fl) * 2.8;
        ctx.beginPath();
        ctx.moveTo(bx - 5, by - flap);
        ctx.quadraticCurveTo(bx - 2, by - 2.5 - flap * 0.5, bx, by);
        ctx.quadraticCurveTo(bx + 2, by - 2.5 - flap * 0.5, bx + 5, by - flap);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Dynamic Day / Night Lighting Pass + Clear Night Full Moon Shimmer centered on character
  if (_todNow.isDawn) {
    ctx.save();
    ctx.fillStyle = "rgba(255, 178, 118, 0.10)";
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  } else if (_todNow.isDusk) {
    ctx.save();
    ctx.fillStyle = "rgba(96, 46, 84, 0.18)";
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  } else if (_todNow.isNight) {
    drawNightLightingPass(ctx, w, h, {
      isClearMoon: _wxState.kind === "clear",
      hero: { x: psx, y: psy, cutR: 76, warmR: 46 },
      beacons: _beaconNodes,
      lanterns: _actorLanterns,
      moonRadius: Math.round(OVERWORLD_R * Math.sqrt(3) * 3),
      now: _owNow,
    });
  }

  if (typeof drawOverworldWeather === "function") drawOverworldWeather(ctx, w, h);

  overlays.drawTreasureMapXs?.(w, h, camX, camY, wrappedOwPx);
  syncRadarCompass(_owNow);
}
