// ============================================================================
// Elderwild Tactical Combat VFX Renderer (Zero Dotted Lines)
// ============================================================================

export const SUPPORTED_COMBAT_FX_STYLES = [
  "fireball",
  "snowball",
  "lightning",
  "poison",
  "fear",
  "heal",
  "ward",
  "cleanse",
  "hex_lava",
  "hex_ice",
  "hex_gas",
  "hex_wall",
  "arrow",
  "melee",
  "beast_claw",
  "sword_rush",
  "sword_whirlwind",
  "sword_rend",
  "sword_execute",
  "sword_crush",
  "sword_stun",
  "sword_hamstring",
  "sword_battle_cry",
  "sword_iron_guard",
  "sword_sunder",
  "sword_flurry",
  "bow_aimed",
  "bow_backstep",
  "bow_pin",
  "bow_volley",
  "bow_pierce",
  "bow_poison",
  "dagger_shadowstep",
  "dagger_backstab",
  "dagger_throw",
  "dagger_smoke",
  "dagger_envenom",
  "dagger_eviscerate"
];

const SUPPORTED_FX_SET = new Set(SUPPORTED_COMBAT_FX_STYLES);

export function isSupportedCombatFxStyle(style) {
  return Boolean(style && SUPPORTED_FX_SET.has(style));
}

export function getFireballAnimState(fx, now) {
  const spinMs = Math.max(120, Number(fx?.spinMs) || 600);
  const holdMs = Math.max(120, Number(fx?.holdMs) || 400);
  const elapsed = Math.max(0, (Number(now) || 0) - (Number(fx?.start) || 0));
  const flightT = Math.max(0, Math.min(1, elapsed / spinMs));
  const inImpact = elapsed >= spinMs;
  const impactT = inImpact ? Math.max(0, Math.min(1, (elapsed - spinMs) / holdMs)) : 0;
  const headT = inImpact ? 1 : Math.min(1, Math.pow(flightT, 0.85));
  return { phase: inImpact ? "impact" : "flight", flightT, impactT, headT };
}

export function getSnowballAnimState(fx, now) {
  const totalDur = Math.max(240, Number(fx?.dur) || 960);
  const flightMs = Math.max(120, Math.min(totalDur - 120, Number(fx?.flightMs) || Math.round(totalDur * 0.52)));
  const impactMs = Math.max(120, totalDur - flightMs);
  const elapsed = Math.max(0, (Number(now) || 0) - (Number(fx?.start) || 0));
  const flightT = Math.max(0, Math.min(1, elapsed / flightMs));
  const inImpact = elapsed >= flightMs;
  const impactT = inImpact ? Math.max(0, Math.min(1, (elapsed - flightMs) / impactMs)) : 0;
  const headT = inImpact ? 1 : Math.min(1, Math.pow(flightT, 0.88));
  return { phase: inImpact ? "impact" : "flight", flightT, impactT, headT };
}

export function getCombatFxAnimState(fx, now) {
  if (fx?.fxStyle === "fireball") return getFireballAnimState(fx, now);
  if (fx?.fxStyle === "snowball") return getSnowballAnimState(fx, now);
  if (fx?.kind === "dice" || typeof fx?.spinMs === "number") {
    const spinMs = Math.max(120, Number(fx?.spinMs) || 560);
    const holdMs = Math.max(120, Number(fx?.holdMs) || 400);
    const elapsed = Math.max(0, (Number(now) || 0) - (Number(fx?.start) || 0));
    const flightT = Math.max(0, Math.min(1, elapsed / spinMs));
    const inImpact = elapsed >= spinMs;
    const impactT = inImpact ? Math.max(0, Math.min(1, (elapsed - spinMs) / holdMs)) : 0;
    const headT = inImpact ? 1 : Math.min(1, Math.pow(flightT, 0.86));
    return { phase: inImpact ? "impact" : "flight", flightT, impactT, headT };
  }
  const totalDur = Math.max(240, Number(fx?.dur) || 780);
  const flightMs = Math.max(100, Math.min(totalDur - 100, Number(fx?.flightMs) || Math.round(totalDur * 0.48)));
  const impactMs = Math.max(100, totalDur - flightMs);
  const elapsed = Math.max(0, (Number(now) || 0) - (Number(fx?.start) || 0));
  const flightT = Math.max(0, Math.min(1, elapsed / flightMs));
  const inImpact = elapsed >= flightMs;
  const impactT = inImpact ? Math.max(0, Math.min(1, (elapsed - flightMs) / impactMs)) : 0;
  const headT = inImpact ? 1 : Math.min(1, Math.pow(flightT, 0.88));
  return { phase: inImpact ? "impact" : "flight", flightT, impactT, headT };
}

function makeRng(seed) {
  let s = (Number(seed) || 1337) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCurve(fx1, fy1, fx2, fy2, curveRatio = 0.16, maxCurve = 28) {
  const dx = fx2 - fx1, dy = fy2 - fy1;
  const distPx = Math.hypot(dx, dy) || 1;
  const isSelf = Math.hypot(dx, dy) < 2;
  const nx = -dy / distPx, ny = dx / distPx;
  const curve = isSelf ? 0 : Math.min(maxCurve, distPx * curveRatio);
  const cx = (fx1 + fx2) / 2 + nx * curve;
  const cy = (fy1 + fy2) / 2 + ny * curve;
  const bezPt = (t) => {
    const omt = 1 - t;
    return {
      x: omt * omt * fx1 + 2 * omt * t * cx + t * t * fx2,
      y: omt * omt * fy1 + 2 * omt * t * cy + t * t * fy2
    };
  };
  const bezTan = (t) => {
    const omt = 1 - t;
    const tx = 2 * omt * (cx - fx1) + 2 * t * (fx2 - cx);
    const ty = 2 * omt * (cy - fy1) + 2 * t * (fy2 - cy);
    const len = Math.hypot(tx, ty) || 1;
    return { x: tx / len, y: ty / len, ang: Math.atan2(ty, tx) };
  };
  return { dx, dy, distPx, isSelf, nx, ny, cx, cy, bezPt, bezTan };
}

function drawTaperedRibbon(ctx, curve, tStart, tEnd, maxHalfW, color, waveAmp, waveTime, seedOffset = 0) {
  const steps = 16;
  const left = [];
  const right = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const t = tStart + (tEnd - tStart) * u;
    const p = curve.bezPt(t);
    const tan = curve.bezTan(t);
    const perpX = -tan.y, perpY = tan.x;
    const taper = Math.pow(u, 0.74);
    const wave = Math.sin(waveTime + u * 9.0 + seedOffset) * waveAmp * (1 - u * 0.45);
    const hw = maxHalfW * taper * (0.86 + 0.14 * Math.sin(waveTime * 1.5 + u * 12));
    left.push({ x: p.x + perpX * (wave + hw), y: p.y + perpY * (wave + hw) });
    right.push({ x: p.x + perpX * (wave - hw), y: p.y + perpY * (wave - hw) });
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(left[0].x, left[0].y);
  for (let i = 1; i < left.length; i++) ctx.lineTo(left[i].x, left[i].y);
  for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
  ctx.closePath();
  ctx.fill();
}

function drawSparkle(ctx, px, py, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(px, py - r);
  ctx.lineTo(px + r * 0.3, py - r * 0.3);
  ctx.lineTo(px + r, py);
  ctx.lineTo(px + r * 0.3, py + r * 0.3);
  ctx.lineTo(px, py + r);
  ctx.lineTo(px - r * 0.3, py + r * 0.3);
  ctx.lineTo(px - r, py);
  ctx.lineTo(px - r * 0.3, py - r * 0.3);
  ctx.closePath();
  ctx.fill();
}

function drawPlusMote(ctx, px, py, r, color) {
  const t = Math.max(1, r * 0.36);
  ctx.fillStyle = color;
  ctx.fillRect(px - t / 2, py - r, t, r * 2);
  ctx.fillRect(px - r, py - t / 2, r * 2, t);
}

function drawHexPath(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = (Math.PI / 3) * k - Math.PI / 6;
    const hx = cx + Math.cos(a) * r;
    const hy = cy + Math.sin(a) * r;
    if (k === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy);
  }
  ctx.closePath();
}

// ============================================================================
// 1. Fire Ball
// ============================================================================
function drawFireballFX(ctx, fx, fx1, fy1, fx2, fy2, now, detailR) {
  const { phase, flightT, impactT, headT } = getFireballAnimState(fx, now);
  const c = makeCurve(fx1, fy1, fx2, fy2, 0.16, 28);
  const rnd = makeRng(fx?.fxSeed || 1337);
  const flickerT = (Number(now) || 0) * 0.022;
  const scaleCrit = fx.isCrit ? 1.2 : 1;

  if (phase === "flight" && !c.isSelf) {
    if (flightT < 0.35) {
      const mf = 1 - flightT / 0.35;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = mf * 0.9;
      const rM = (10 + (1 - mf) * 20) * scaleCrit;
      const gm = ctx.createRadialGradient(fx1, fy1, 0, fx1, fy1, rM);
      gm.addColorStop(0, "rgba(255, 251, 235, 0.95)");
      gm.addColorStop(0.45, "rgba(251, 146, 60, 0.75)");
      gm.addColorStop(1, "rgba(220, 38, 38, 0)");
      ctx.fillStyle = gm;
      ctx.beginPath();
      ctx.arc(fx1, fy1, rM, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const tailStart = Math.max(0, headT - 0.48);
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const lag = 0.08 + rnd() * 0.42;
      const st = Math.max(0, headT - lag);
      if (st <= 0.005) continue;
      const p = c.bezPt(st);
      const drift = (lag / 0.5) * 10;
      const sr = (5 + rnd() * 6 + lag * 8) * scaleCrit;
      ctx.globalAlpha = Math.max(0, (1 - lag / 0.5) * 0.32);
      ctx.fillStyle = "#292524";
      ctx.beginPath();
      ctx.arc(p.x + (rnd() - 0.5) * drift, p.y - lag * 14 + (rnd() - 0.5) * 6, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.85;
    drawTaperedRibbon(ctx, c, tailStart, headT, 12.5 * scaleCrit, "rgba(220, 38, 38, 0.58)", 4.8, flickerT, (fx.fxSeed || 0) * 0.001);
    drawTaperedRibbon(ctx, c, Math.max(tailStart, headT - 0.36), headT, 8.2 * scaleCrit, "rgba(249, 115, 22, 0.82)", 3.2, flickerT, (fx.fxSeed || 0) * 0.001);
    drawTaperedRibbon(ctx, c, Math.max(tailStart, headT - 0.22), headT, 4.4 * scaleCrit, "rgba(254, 240, 138, 0.94)", 1.6, flickerT, (fx.fxSeed || 0) * 0.001);
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 18; i++) {
      const age = rnd();
      const et = headT - age * 0.46;
      const spread = (rnd() - 0.5) * (6 + age * 20);
      const lift = -age * (8 + rnd() * 14);
      const sz = (1.3 + rnd() * 2.2) * (1 - age * 0.55) * scaleCrit;
      const col = age < 0.32 ? "#fef08a" : (age < 0.68 ? "#fb923c" : "#dc2626");
      if (et < 0) continue;
      const ep = c.bezPt(et);
      const tan = c.bezTan(et);
      ctx.globalAlpha = Math.max(0.08, (1 - age) * 0.95);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(ep.x - tan.y * spread, ep.y + tan.x * spread + lift, sz, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    const head = c.bezPt(headT);
    const hTan = c.bezTan(headT);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.translate(head.x, head.y);
    ctx.rotate(hTan.ang);
    const haloR = fx.isCrit ? 30 : 25;
    const gHalo = ctx.createRadialGradient(0, 0, 0, 0, 0, haloR);
    gHalo.addColorStop(0, "rgba(254, 240, 138, 0.85)");
    gHalo.addColorStop(0.38, "rgba(249, 115, 22, 0.58)");
    gHalo.addColorStop(1, "rgba(220, 38, 38, 0)");
    ctx.fillStyle = gHalo;
    ctx.beginPath();
    ctx.arc(0, 0, haloR, 0, Math.PI * 2);
    ctx.fill();

    for (let k = 0; k < 4; k++) {
      const side = (k - 1.5) * 4.2 * scaleCrit;
      const len = (14 + 5 * Math.sin(flickerT * 1.9 + k * 1.7)) * scaleCrit;
      const wTongue = (4.5 - Math.abs(k - 1.5) * 0.6) * scaleCrit;
      ctx.fillStyle = k % 2 === 0 ? "rgba(249, 115, 22, 0.88)" : "rgba(251, 191, 36, 0.92)";
      ctx.beginPath();
      ctx.moveTo(4 * scaleCrit, side * 0.45);
      ctx.quadraticCurveTo(-len * 0.45, side - wTongue, -len, side * 1.15);
      ctx.quadraticCurveTo(-len * 0.45, side + wTongue, 4 * scaleCrit, side * 0.45);
      ctx.closePath();
      ctx.fill();
    }

    const coreR = 9.5 * scaleCrit;
    const gCore = ctx.createRadialGradient(1.5, 0, 0, 0, 0, coreR);
    gCore.addColorStop(0, "#fffbeb");
    gCore.addColorStop(0.45, "#fde047");
    gCore.addColorStop(0.85, "#f97316");
    gCore.addColorStop(1, "rgba(220, 38, 38, 0)");
    ctx.fillStyle = gCore;
    ctx.beginPath();
    ctx.arc(0, 0, coreR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  const trailFade = Math.max(0, 1 - impactT * 1.8) * 0.55;
  if (!c.isSelf && trailFade > 0.01) {
    ctx.save();
    ctx.globalAlpha = trailFade;
    ctx.strokeStyle = "#f97316";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(fx1, fy1);
    ctx.quadraticCurveTo(c.cx, c.cy, fx2, fy2);
    ctx.stroke();
    ctx.globalAlpha = trailFade * 0.6;
    for (let i = 0; i < 6; i++) {
      const p = c.bezPt(0.15 + rnd() * 0.8);
      ctx.fillStyle = "#292524";
      ctx.beginPath();
      ctx.arc(p.x + (rnd() - 0.5) * 10, p.y - impactT * 14, 5 + rnd() * 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  if (fx.isHit !== false) {
    const easeOut = 1 - Math.pow(1 - impactT, 2.2);
    const fade = Math.max(0, 1 - impactT);
    ctx.save();
    ctx.strokeStyle = fx.isCrit ? "#fef08a" : "#fb923c";
    ctx.globalAlpha = fade * 0.88;
    ctx.lineWidth = Math.max(1, (fx.isCrit ? 4.4 : 3.2) * (1 - impactT * 0.65));
    ctx.beginPath();
    ctx.arc(fx2, fy2, detailR * (0.35 + impactT * (fx.isCrit ? 1.35 : 1.05)), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const bloomR = detailR * (0.48 + easeOut * (fx.isCrit ? 1.25 : 0.96));
    const gBoom = ctx.createRadialGradient(fx2, fy2, 0, fx2, fy2, bloomR);
    gBoom.addColorStop(0, `rgba(255, 251, 235, ${(fade * 0.95).toFixed(3)})`);
    gBoom.addColorStop(0.28, `rgba(251, 191, 36, ${(fade * 0.85).toFixed(3)})`);
    gBoom.addColorStop(0.62, `rgba(249, 115, 22, ${(fade * 0.62).toFixed(3)})`);
    gBoom.addColorStop(0.88, `rgba(220, 38, 38, ${(fade * 0.3).toFixed(3)})`);
    gBoom.addColorStop(1, "rgba(220, 38, 38, 0)");
    ctx.fillStyle = gBoom;
    ctx.beginPath();
    ctx.arc(fx2, fy2, bloomR, 0, Math.PI * 2);
    ctx.fill();

    for (let k = 0; k < 8; k++) {
      const ang = (Math.PI * 2 / 8) * k + Math.sin(flickerT * 0.6 + k) * 0.14;
      const len = detailR * (0.42 + easeOut * (0.68 + (k % 2) * 0.22)) * scaleCrit;
      const wT = (6.5 + (k % 2) * 2) * fade * scaleCrit;
      ctx.save();
      ctx.translate(fx2, fy2);
      ctx.rotate(ang);
      ctx.globalAlpha = fade * 0.85;
      ctx.fillStyle = k % 2 === 0 ? "#fb923c" : "#fde047";
      ctx.beginPath();
      ctx.moveTo(0, -wT);
      ctx.quadraticCurveTo(len * 0.55, -wT * 0.5, len, 0);
      ctx.quadraticCurveTo(len * 0.55, wT * 0.5, 0, wT);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    for (let i = 0; i < 22; i++) {
      const ang = rnd() * Math.PI * 2;
      const speed = (18 + rnd() * 34) * scaleCrit;
      const dist = easeOut * speed;
      const sz = Math.max(0.8, (2.2 + rnd() * 2.4) * (1 - impactT * 0.72) * scaleCrit);
      const col = impactT < 0.28 ? "#fef08a" : (impactT < 0.62 ? "#fb923c" : "#dc2626");
      ctx.globalAlpha = fade * 0.95;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(fx2 + Math.cos(ang) * dist, fy2 + Math.sin(ang) * dist - easeOut * 6, sz, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else {
    const endTan = c.bezTan(1);
    const overDist = 12 + impactT * 26;
    const ox = fx2 + endTan.x * overDist;
    const oy = fy2 + endTan.y * overDist;
    const fade = Math.max(0, 1 - impactT);

    ctx.save();
    for (let i = 0; i < 5; i++) {
      const a = rnd() * Math.PI * 2;
      const d = (4 + rnd() * 14) * impactT;
      ctx.globalAlpha = fade * 0.34;
      ctx.fillStyle = "#292524";
      ctx.beginPath();
      ctx.arc(ox + Math.cos(a) * d, oy + Math.sin(a) * d - impactT * 10, 4 + rnd() * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const sr = Math.max(1.5, 8.5 * fade);
    const gMiss = ctx.createRadialGradient(ox, oy, 0, ox, oy, sr * 1.8);
    gMiss.addColorStop(0, `rgba(251, 191, 36, ${(fade * 0.8).toFixed(3)})`);
    gMiss.addColorStop(1, "rgba(220, 38, 38, 0)");
    ctx.fillStyle = gMiss;
    ctx.beginPath();
    ctx.arc(ox, oy, sr * 1.8, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 8; i++) {
      const a = endTan.ang + (rnd() - 0.5) * 1.5;
      const d = impactT * (10 + rnd() * 20);
      ctx.globalAlpha = fade * 0.9;
      ctx.fillStyle = i % 2 === 0 ? "#fb923c" : "#dc2626";
      ctx.beginPath();
      ctx.arc(ox + Math.cos(a) * d, oy + Math.sin(a) * d, Math.max(0.8, 2.2 * fade), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// ============================================================================
// 2. Snow Ball
// ============================================================================
function drawSnowballFX(ctx, fx, fx1, fy1, fx2, fy2, now, detailR) {
  const { phase, flightT, impactT, headT } = getSnowballAnimState(fx, now);
  const c = makeCurve(fx1, fy1, fx2, fy2, 0.18, 30);
  const rnd = makeRng(fx?.fxSeed || 2027);
  const swirlT = (Number(now) || 0) * 0.018;

  if (phase === "flight" && !c.isSelf) {
    if (flightT < 0.35) {
      const lf = 1 - flightT / 0.35;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = lf * 0.9;
      const rL = 12 + (1 - lf) * 20;
      const gL = ctx.createRadialGradient(fx1, fy1, 0, fx1, fy1, rL);
      gL.addColorStop(0, "rgba(224, 242, 254, 0.9)");
      gL.addColorStop(0.5, "rgba(56, 189, 248, 0.5)");
      gL.addColorStop(1, "rgba(14, 165, 233, 0)");
      ctx.fillStyle = gL;
      ctx.beginPath();
      ctx.arc(fx1, fy1, rL, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const tailStart = Math.max(0, headT - 0.5);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    drawTaperedRibbon(ctx, c, tailStart, headT, 12.5, "rgba(14, 165, 233, 0.36)", 5.2, swirlT, (fx.fxSeed || 0) * 0.001);
    drawTaperedRibbon(ctx, c, Math.max(tailStart, headT - 0.38), headT, 8.2, "rgba(125, 211, 252, 0.72)", 3.5, swirlT, (fx.fxSeed || 0) * 0.001);
    drawTaperedRibbon(ctx, c, Math.max(tailStart, headT - 0.24), headT, 4.4, "rgba(240, 249, 255, 0.94)", 1.9, swirlT, (fx.fxSeed || 0) * 0.001);
    ctx.restore();

    ctx.save();
    for (let i = 0; i < 20; i++) {
      const age = rnd();
      const et = headT - age * 0.5;
      const spread = (rnd() - 0.5) * (8 + age * 22);
      const driftY = age * (4 + rnd() * 8) - 2;
      const sz = (1.6 + rnd() * 2.8) * (1 - age * 0.45);
      const kind = i % 3;
      const col = kind === 0 ? "#ffffff" : (kind === 1 ? "#e0f2fe" : "#7dd3fc");
      if (et < 0) continue;
      const ep = c.bezPt(et);
      const tan = c.bezTan(et);
      const px = ep.x - tan.y * spread;
      const py = ep.y + tan.x * spread + driftY;
      ctx.globalAlpha = Math.max(0.1, (1 - age) * 0.9);
      if (kind === 2) {
        drawSparkle(ctx, px, py, sz * 1.65, col);
      } else {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(px, py, sz * (kind === 1 ? 1.55 : 0.9), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    const head = c.bezPt(headT);
    const hTan = c.bezTan(headT);
    ctx.save();
    ctx.translate(head.x, head.y);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const gAura = ctx.createRadialGradient(0, 0, 0, 0, 0, 26);
    gAura.addColorStop(0, "rgba(224, 242, 254, 0.72)");
    gAura.addColorStop(0.45, "rgba(56, 189, 248, 0.42)");
    gAura.addColorStop(1, "rgba(14, 165, 233, 0)");
    ctx.fillStyle = gAura;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.rotate(hTan.ang);
    ctx.strokeStyle = "rgba(224, 242, 254, 0.78)";
    ctx.lineWidth = 1.8;
    for (let k = -1; k <= 1; k += 2) {
      const yOff = k * 7.5;
      ctx.beginPath();
      ctx.moveTo(4, yOff * 0.7);
      ctx.quadraticCurveTo(-7, yOff + k * 3 * Math.sin(swirlT + k), -17, yOff * 1.15);
      ctx.stroke();
    }
    ctx.restore();

    const orbR = 10.5;
    const gOrb = ctx.createRadialGradient(-3.2, -3.4, 1.2, 0, 0, orbR);
    gOrb.addColorStop(0, "#ffffff");
    gOrb.addColorStop(0.58, "#bae6fd");
    gOrb.addColorStop(1, "#38bdf8");
    ctx.fillStyle = gOrb;
    ctx.beginPath();
    ctx.arc(0, 0, orbR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(240, 249, 255, 0.9)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    for (let g = 0; g < 3; g++) {
      const ang = swirlT * 0.55 + (Math.PI * 2 / 3) * g;
      drawSparkle(ctx, Math.cos(ang) * 14.5, Math.sin(ang) * 11.5, 3.8, g === 0 ? "#ffffff" : "#bae6fd");
    }
    ctx.restore();
    return;
  }

  const mistFade = Math.max(0, 1 - impactT * 1.7) * 0.45;
  if (!c.isSelf && mistFade > 0.01) {
    ctx.save();
    for (let i = 0; i < 7; i++) {
      const p = c.bezPt(0.12 + rnd() * 0.85);
      ctx.globalAlpha = mistFade * (0.6 + rnd() * 0.4);
      ctx.fillStyle = i % 2 === 0 ? "#e0f2fe" : "#7dd3fc";
      ctx.beginPath();
      ctx.arc(p.x + (rnd() - 0.5) * 10, p.y - impactT * 8 + (rnd() - 0.5) * 8, 6 + rnd() * 7 + impactT * 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  const easeOut = 1 - Math.pow(1 - impactT, 2.2);
  const fade = Math.max(0, 1 - impactT);

  if (fx.isHit !== false) {
    ctx.save();
    ctx.strokeStyle = "#bae6fd";
    ctx.globalAlpha = fade * 0.92;
    ctx.lineWidth = Math.max(1.2, 3.2 * (1 - impactT * 0.6));
    drawHexPath(ctx, fx2, fy2, detailR * (0.34 + easeOut * 1.15));
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const bloomR = detailR * (0.45 + easeOut * 0.95);
    const gIce = ctx.createRadialGradient(fx2, fy2, 0, fx2, fy2, bloomR);
    gIce.addColorStop(0, `rgba(255, 255, 255, ${(fade * 0.92).toFixed(3)})`);
    gIce.addColorStop(0.35, `rgba(186, 230, 253, ${(fade * 0.78).toFixed(3)})`);
    gIce.addColorStop(0.72, `rgba(56, 189, 248, ${(fade * 0.48).toFixed(3)})`);
    gIce.addColorStop(1, "rgba(56, 189, 248, 0)");
    ctx.fillStyle = gIce;
    ctx.beginPath();
    ctx.arc(fx2, fy2, bloomR, 0, Math.PI * 2);
    ctx.fill();

    for (let k = 0; k < 6; k++) {
      const ang = (Math.PI * 2 / 6) * k;
      const len = detailR * (0.44 + easeOut * 0.72);
      const halfW = 5.4 * fade;
      ctx.save();
      ctx.translate(fx2, fy2);
      ctx.rotate(ang);
      ctx.globalAlpha = fade * 0.92;
      ctx.fillStyle = k % 2 === 0 ? "#e0f2fe" : "#7dd3fc";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(len * 0.42, -halfW);
      ctx.lineTo(len, 0);
      ctx.lineTo(len * 0.42, halfW);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    for (let i = 0; i < 22; i++) {
      const ang = rnd() * Math.PI * 2;
      const dist = easeOut * (16 + rnd() * 34);
      const sx = fx2 + Math.cos(ang) * dist;
      const sy = fy2 + Math.sin(ang) * dist;
      const sz = Math.max(1, (2.2 + rnd() * 2.8) * (1 - impactT * 0.65));
      ctx.globalAlpha = fade * 0.94;
      if (i % 2 === 0) {
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(ang + impactT * 2.1);
        ctx.fillStyle = i % 4 === 0 ? "#ffffff" : "#bae6fd";
        ctx.beginPath();
        ctx.moveTo(sz * 1.4, 0);
        ctx.lineTo(0, -sz * 0.55);
        ctx.lineTo(-sz * 1.1, 0);
        ctx.lineTo(0, sz * 0.55);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        drawSparkle(ctx, sx, sy, sz * 1.15, "#e0f2fe");
      }
    }
    ctx.restore();
  } else {
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const a = rnd() * Math.PI * 2;
      const d = (4 + rnd() * 12) * impactT;
      ctx.globalAlpha = fade * 0.36;
      ctx.fillStyle = "#cbd5e1";
      ctx.beginPath();
      ctx.arc(fx2 + Math.cos(a) * d, fy2 + Math.sin(a) * d - impactT * 8, 5 + rnd() * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 10; i++) {
      const a = rnd() * Math.PI * 2;
      const d = easeOut * (8 + rnd() * 18);
      ctx.globalAlpha = fade * 0.85;
      ctx.fillStyle = i % 2 === 0 ? "#e0f2fe" : "#94a3b8";
      ctx.beginPath();
      ctx.arc(fx2 + Math.cos(a) * d, fy2 + Math.sin(a) * d, Math.max(0.8, 2.2 * fade), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// ============================================================================
// 3. Lightning Ball & Chain Arc
// ============================================================================
function buildBoltPoints(x1, y1, x2, y2, segs, jitter, seed) {
  const rng = makeRng(seed);
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const pts = [{ x: x1, y: y1 }];
  for (let i = 1; i < segs; i++) {
    const u = i / segs;
    const env = Math.sin(u * Math.PI);
    const off = (rng() - 0.5) * 2 * jitter * env;
    pts.push({ x: x1 + dx * u + nx * off, y: y1 + dy * u + ny * off });
  }
  pts.push({ x: x2, y: y2 });
  return pts;
}

function strokeBolt(ctx, pts, width, color, alpha = 1) {
  if (pts.length < 2) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
  ctx.restore();
}

function drawLightningFX(ctx, fx, fx1, fy1, fx2, fy2, now, detailR) {
  const { phase, impactT, headT } = getCombatFxAnimState(fx, now);
  const bucket = Math.floor((Number(now) || 0) / 45);
  const boltSeed = ((Number(fx?.fxSeed) || 404) ^ (bucket * 2654435761)) >>> 0;
  const rnd = makeRng(boltSeed);
  const dist = Math.hypot(fx2 - fx1, fy2 - fy1);
  const isSelf = dist < 2;
  const critScale = fx.isCrit ? 1.25 : 1;

  if (phase === "flight" && !isSelf) {
    const hx = fx1 + (fx2 - fx1) * headT;
    const hy = fy1 + (fy2 - fy1) * headT;
    const pts = buildBoltPoints(fx1, fy1, hx, hy, Math.max(5, Math.round(dist / 22)), 16 * critScale, boltSeed);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    strokeBolt(ctx, pts, 9 * critScale, "rgba(56, 189, 248, 0.45)", 0.9);
    strokeBolt(ctx, pts, 4.8 * critScale, "#facc15", 0.95);
    strokeBolt(ctx, pts, 2.0 * critScale, "#ffffff", 1);

    // Side fork
    if (pts.length > 3) {
      const idx = Math.floor(pts.length * 0.55);
      const base = pts[idx];
      const ang = Math.atan2(fy2 - fy1, fx2 - fx1) + (rnd() < 0.5 ? 0.8 : -0.8);
      const forkEndX = base.x + Math.cos(ang) * (18 + rnd() * 14);
      const forkEndY = base.y + Math.sin(ang) * (18 + rnd() * 14);
      const forkPts = buildBoltPoints(base.x, base.y, forkEndX, forkEndY, 4, 7, boltSeed + 77);
      strokeBolt(ctx, forkPts, 2.6, "#38bdf8", 0.8);
      strokeBolt(ctx, forkPts, 1.1, "#fef08a", 0.95);
    }

    // Crackling plasma orb at head
    const orbR = 16 * critScale;
    const gOrb = ctx.createRadialGradient(hx, hy, 0, hx, hy, orbR);
    gOrb.addColorStop(0, "#ffffff");
    gOrb.addColorStop(0.4, "rgba(250, 204, 21, 0.9)");
    gOrb.addColorStop(0.75, "rgba(56, 189, 248, 0.45)");
    gOrb.addColorStop(1, "rgba(56, 189, 248, 0)");
    ctx.fillStyle = gOrb;
    ctx.beginPath();
    ctx.arc(hx, hy, orbR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  const fade = Math.max(0, 1 - impactT);
  const easeOut = 1 - Math.pow(1 - impactT, 2.2);

  if (!isSelf && fade > 0.1) {
    const pts = buildBoltPoints(fx1, fy1, fx2, fy2, Math.max(6, Math.round(dist / 24)), 14 * critScale, boltSeed + 19);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    strokeBolt(ctx, pts, 7 * fade * critScale, "rgba(56, 189, 248, 0.55)", fade * 0.8);
    strokeBolt(ctx, pts, 3.2 * fade * critScale, "#fde047", fade * 0.95);
    strokeBolt(ctx, pts, 1.4 * fade * critScale, "#ffffff", fade);
    ctx.restore();
  }

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  if (fx.isHit !== false) {
    const flashR = detailR * (0.42 + easeOut * (fx.isCrit ? 1.15 : 0.9));
    const gFlash = ctx.createRadialGradient(fx2, fy2, 0, fx2, fy2, flashR);
    gFlash.addColorStop(0, `rgba(255, 255, 255, ${(fade * 0.95).toFixed(3)})`);
    gFlash.addColorStop(0.35, `rgba(254, 240, 138, ${(fade * 0.78).toFixed(3)})`);
    gFlash.addColorStop(0.7, `rgba(56, 189, 248, ${(fade * 0.48).toFixed(3)})`);
    gFlash.addColorStop(1, "rgba(56, 189, 248, 0)");
    ctx.fillStyle = gFlash;
    ctx.beginPath();
    ctx.arc(fx2, fy2, flashR, 0, Math.PI * 2);
    ctx.fill();

    // 6 branching spider-web lightning arcs
    for (let k = 0; k < 6; k++) {
      const ang = (Math.PI * 2 / 6) * k + (rnd() - 0.5) * 0.45;
      const rArc = detailR * (0.55 + easeOut * 0.72) * critScale;
      const arcPts = buildBoltPoints(fx2, fy2, fx2 + Math.cos(ang) * rArc, fy2 + Math.sin(ang) * rArc, 4, 8, boltSeed + k * 31);
      strokeBolt(ctx, arcPts, 3.0 * fade, "#38bdf8", fade * 0.85);
      strokeBolt(ctx, arcPts, 1.4 * fade, "#fef9c3", fade);
    }

    for (let i = 0; i < 14; i++) {
      const a = rnd() * Math.PI * 2;
      const d = easeOut * (14 + rnd() * 28);
      drawSparkle(ctx, fx2 + Math.cos(a) * d, fy2 + Math.sin(a) * d, Math.max(1.5, 4.2 * fade), i % 2 === 0 ? "#ffffff" : "#facc15");
    }
  } else {
    // Grounded static miss puff
    for (let i = 0; i < 6; i++) {
      const a = rnd() * Math.PI * 2;
      const d = easeOut * (10 + rnd() * 16);
      const pts = buildBoltPoints(fx2, fy2, fx2 + Math.cos(a) * d, fy2 + Math.sin(a) * d, 3, 5, boltSeed + i * 17);
      strokeBolt(ctx, pts, 1.6 * fade, "#94a3b8", fade * 0.8);
    }
  }
  ctx.restore();
}

// ============================================================================
// 4. Poison Gas / Venom Miasma
// ============================================================================
function drawPoisonFX(ctx, fx, fx1, fy1, fx2, fy2, now, detailR) {
  const { phase, impactT, headT } = getCombatFxAnimState(fx, now);
  const c = makeCurve(fx1, fy1, fx2, fy2, 0.2, 32);
  const rnd = makeRng(fx?.fxSeed || 707);
  const tWave = (Number(now) || 0) * 0.014;

  if (phase === "flight" && !c.isSelf) {
    const tailStart = Math.max(0, headT - 0.54);
    ctx.save();
    drawTaperedRibbon(ctx, c, tailStart, headT, 13, "rgba(63, 98, 18, 0.45)", 6, tWave, 0.5);
    drawTaperedRibbon(ctx, c, Math.max(tailStart, headT - 0.36), headT, 8.5, "rgba(132, 204, 22, 0.72)", 4.2, tWave, 1.4);
    ctx.restore();

    ctx.save();
    for (let i = 0; i < 16; i++) {
      const age = rnd();
      const et = headT - age * 0.5;
      if (et < 0) continue;
      const ep = c.bezPt(et);
      const px = ep.x + (rnd() - 0.5) * (8 + age * 18);
      const py = ep.y - age * (10 + rnd() * 14);
      const sz = (2.2 + rnd() * 3.8) * (0.7 + age * 0.5);
      ctx.globalAlpha = Math.max(0.12, (1 - age) * 0.78);
      ctx.fillStyle = i % 3 === 0 ? "#d9f99d" : (i % 2 === 0 ? "#84cc16" : "#365314");
      ctx.beginPath();
      ctx.arc(px, py, sz, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    const head = c.bezPt(headT);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const gOrb = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, 18);
    gOrb.addColorStop(0, "#ecfccb");
    gOrb.addColorStop(0.48, "rgba(163, 230, 53, 0.85)");
    gOrb.addColorStop(1, "rgba(54, 83, 20, 0)");
    ctx.fillStyle = gOrb;
    ctx.beginPath();
    ctx.arc(head.x, head.y, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  const fade = Math.max(0, 1 - impactT);
  const easeOut = 1 - Math.pow(1 - impactT, 2);

  ctx.save();
  for (let i = 0; i < 12; i++) {
    const ang = (Math.PI * 2 / 12) * i + rnd() * 0.3;
    const dist = easeOut * detailR * (0.25 + rnd() * 0.65);
    const pr = detailR * (0.22 + rnd() * 0.24) * (0.75 + easeOut * 0.45);
    ctx.globalAlpha = fade * (0.34 + rnd() * 0.24);
    ctx.fillStyle = i % 3 === 0 ? "#84cc16" : (i % 2 === 0 ? "#4d7c0f" : "#365314");
    ctx.beginPath();
    ctx.arc(fx2 + Math.cos(ang) * dist, fy2 + Math.sin(ang) * dist - easeOut * 8, pr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 12; i++) {
    const ang = rnd() * Math.PI * 2;
    const dist = easeOut * (10 + rnd() * 26);
    const br = Math.max(1.2, (2 + rnd() * 2.8) * fade);
    ctx.globalAlpha = fade * 0.9;
    ctx.fillStyle = i % 2 === 0 ? "#bef264" : "#4ade80";
    ctx.beginPath();
    ctx.arc(fx2 + Math.cos(ang) * dist, fy2 + Math.sin(ang) * dist - impactT * 18, br, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ============================================================================
// 5. Fear (Psychic Shadow Tendrils & Shockwave)
// ============================================================================
function drawFearFX(ctx, fx, fx1, fy1, fx2, fy2, now, detailR) {
  const { phase, impactT, headT } = getCombatFxAnimState(fx, now);
  const c = makeCurve(fx1, fy1, fx2, fy2, 0.22, 34);
  const rnd = makeRng(fx?.fxSeed || 909);
  const tWave = (Number(now) || 0) * 0.02;

  if (phase === "flight" && !c.isSelf) {
    const tailStart = Math.max(0, headT - 0.56);
    ctx.save();
    drawTaperedRibbon(ctx, c, tailStart, headT, 12, "rgba(88, 28, 135, 0.55)", 7.5, tWave, 0.2);
    ctx.globalCompositeOperation = "lighter";
    drawTaperedRibbon(ctx, c, Math.max(tailStart, headT - 0.42), headT, 7, "rgba(192, 132, 252, 0.78)", 6.5, -tWave * 1.1, 2.2);
    drawTaperedRibbon(ctx, c, Math.max(tailStart, headT - 0.24), headT, 3.5, "rgba(245, 208, 254, 0.9)", 3.5, tWave * 1.3, 4.1);
    ctx.restore();

    const head = c.bezPt(headT);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const gHead = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, 20);
    gHead.addColorStop(0, "#fae8ff");
    gHead.addColorStop(0.42, "rgba(192, 132, 252, 0.85)");
    gHead.addColorStop(1, "rgba(88, 28, 135, 0)");
    ctx.fillStyle = gHead;
    ctx.beginPath();
    ctx.arc(head.x, head.y, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  const fade = Math.max(0, 1 - impactT);
  const easeOut = 1 - Math.pow(1 - impactT, 2.1);

  if (fx.isHit !== false) {
    // 3 staggered expanding psychic shockwave rings
    ctx.save();
    for (let rIdx = 0; rIdx < 3; rIdx++) {
      const localT = Math.max(0, Math.min(1, impactT * 1.35 - rIdx * 0.2));
      if (localT <= 0) continue;
      ctx.globalAlpha = (1 - localT) * 0.85;
      ctx.strokeStyle = rIdx === 0 ? "#f5d0fe" : (rIdx === 1 ? "#c084fc" : "#7e22ce");
      ctx.lineWidth = Math.max(1.2, (3.6 - rIdx * 0.8) * (1 - localT * 0.5));
      ctx.beginPath();
      ctx.arc(fx2, fy2, detailR * (0.28 + localT * 1.25), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 10; i++) {
      const ang = (Math.PI * 2 / 10) * i + impactT * 1.6;
      const dist = easeOut * detailR * (0.55 + rnd() * 0.55);
      ctx.globalAlpha = fade * 0.82;
      ctx.fillStyle = i % 2 === 0 ? "#d8b4fe" : "#e879f9";
      ctx.beginPath();
      ctx.arc(fx2 + Math.cos(ang) * dist, fy2 + Math.sin(ang) * dist, Math.max(1.2, 4.5 * fade), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else {
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const a = rnd() * Math.PI * 2;
      const d = easeOut * 16;
      ctx.globalAlpha = fade * 0.4;
      ctx.fillStyle = "#94a3b8";
      ctx.beginPath();
      ctx.arc(fx2 + Math.cos(a) * d, fy2 + Math.sin(a) * d - impactT * 10, 5 + rnd() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// ============================================================================
// 6. Heal / Ward / Cleanse (Support Auras & Streams)
// ============================================================================
function drawSupportFX(ctx, style, fx, fx1, fy1, fx2, fy2, now, detailR) {
  const { phase, impactT, headT } = getCombatFxAnimState(fx, now);
  const c = makeCurve(fx1, fy1, fx2, fy2, 0.16, 26);
  const rnd = makeRng(fx?.fxSeed || 314);
  const tWave = (Number(now) || 0) * 0.016;

  const pal = style === "heal"
    ? { outer: "rgba(34, 197, 94, 0.45)", mid: "rgba(74, 222, 128, 0.82)", core: "#fef9c3", ring: "#4ade80", spark: "#bbf7d0" }
    : style === "ward"
      ? { outer: "rgba(2, 132, 199, 0.45)", mid: "rgba(56, 189, 248, 0.84)", core: "#e0f2fe", ring: "#7dd3fc", spark: "#bae6fd" }
      : { outer: "rgba(13, 148, 136, 0.45)", mid: "rgba(45, 212, 191, 0.84)", core: "#f0fdfa", ring: "#5eead4", spark: "#ffffff" };

  if (phase === "flight" && !c.isSelf) {
    const tailStart = Math.max(0, headT - 0.52);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    drawTaperedRibbon(ctx, c, tailStart, headT, 10, pal.outer, 4.5, tWave, 0);
    drawTaperedRibbon(ctx, c, Math.max(tailStart, headT - 0.34), headT, 5.8, pal.mid, 2.8, tWave, 1.3);
    drawTaperedRibbon(ctx, c, Math.max(tailStart, headT - 0.2), headT, 2.6, pal.core, 1.4, tWave, 2.1);

    const head = c.bezPt(headT);
    const gOrb = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, 17);
    gOrb.addColorStop(0, pal.core);
    gOrb.addColorStop(0.5, pal.mid);
    gOrb.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gOrb;
    ctx.beginPath();
    ctx.arc(head.x, head.y, 17, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 10; i++) {
      const age = rnd();
      const et = headT - age * 0.45;
      if (et < 0) continue;
      const p = c.bezPt(et);
      ctx.globalAlpha = (1 - age) * 0.9;
      if (style === "heal" && i % 2 === 0) drawPlusMote(ctx, p.x + (rnd() - 0.5) * 14, p.y - age * 10, 3.6, pal.core);
      else drawSparkle(ctx, p.x + (rnd() - 0.5) * 14, p.y - age * 10, 3.8, pal.spark);
    }
    ctx.restore();
    return;
  }

  const fade = Math.max(0, 1 - impactT);
  const easeOut = 1 - Math.pow(1 - impactT, 2);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const auraR = detailR * (0.55 + easeOut * 0.72);
  const gAura = ctx.createRadialGradient(fx2, fy2, 0, fx2, fy2, auraR);
  gAura.addColorStop(0, `rgba(255,255,255,${(fade * 0.52).toFixed(3)})`);
  gAura.addColorStop(0.55, pal.mid);
  gAura.addColorStop(1, "rgba(0,0,0,0)");
  ctx.globalAlpha = fade * 0.78;
  ctx.fillStyle = gAura;
  ctx.beginPath();
  ctx.arc(fx2, fy2, auraR, 0, Math.PI * 2);
  ctx.fill();

  if (style === "ward") {
    // Locking hexagonal arcane shield + 6 orbiting rune sparks
    ctx.globalAlpha = fade * 0.95;
    ctx.strokeStyle = pal.ring;
    ctx.lineWidth = Math.max(1.8, 3.4 * fade);
    const shieldR = detailR * (0.98 - easeOut * 0.16);
    drawHexPath(ctx, fx2, fy2, shieldR);
    ctx.stroke();
    for (let k = 0; k < 6; k++) {
      const a = tWave * 0.45 + (Math.PI * 2 / 6) * k;
      drawSparkle(ctx, fx2 + Math.cos(a) * shieldR, fy2 + Math.sin(a) * shieldR, 4.4 * fade, pal.core);
    }
  } else if (style === "heal") {
    ctx.globalAlpha = fade * 0.9;
    ctx.strokeStyle = pal.ring;
    ctx.lineWidth = 2.6 * fade;
    ctx.beginPath();
    ctx.arc(fx2, fy2, detailR * (0.45 + easeOut * 0.72), 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 14; i++) {
      const px = fx2 + (rnd() - 0.5) * detailR * 1.4;
      const py = fy2 + (rnd() - 0.3) * detailR * 0.9 - easeOut * (18 + rnd() * 18);
      ctx.globalAlpha = fade * 0.95;
      if (i % 2 === 0) drawPlusMote(ctx, px, py, Math.max(2, 4.5 * (0.6 + fade * 0.4)), i % 4 === 0 ? pal.core : pal.ring);
      else drawSparkle(ctx, px, py, Math.max(1.8, 4.2 * fade), pal.spark);
    }
  } else {
    // Cleanse: sweeping aqua purifying ring + 16 starlight sparkles
    ctx.globalAlpha = fade * 0.95;
    ctx.strokeStyle = pal.ring;
    ctx.lineWidth = Math.max(1.5, 3.2 * fade);
    ctx.beginPath();
    ctx.arc(fx2, fy2, detailR * (0.3 + easeOut * 1.05), 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 16; i++) {
      const a = (Math.PI * 2 / 16) * i + impactT * 0.8;
      const d = detailR * (0.28 + easeOut * 0.85);
      ctx.globalAlpha = fade * 0.95;
      drawSparkle(ctx, fx2 + Math.cos(a) * d, fy2 + Math.sin(a) * d - easeOut * 12, Math.max(1.8, 4.6 * fade), i % 2 === 0 ? "#ffffff" : pal.ring);
    }
  }
  ctx.restore();
}

// ============================================================================
// 7. Hex Hazards (Lava / Ice Sheet / Gas Cloud / Brick Wall)
// ============================================================================
function drawHexSpellFX(ctx, style, fx, fx1, fy1, fx2, fy2, now, detailR) {
  const { phase, impactT, headT } = getCombatFxAnimState(fx, now);
  const c = makeCurve(fx1, fy1, fx2, fy2, 0.22, 34);
  const rnd = makeRng(fx?.fxSeed || 515);
  const tWave = (Number(now) || 0) * 0.018;

  const cfg = style === "hex_lava"
    ? { outer: "rgba(185, 28, 28, 0.55)", mid: "rgba(249, 115, 22, 0.86)", core: "#fef08a", stroke: "#fb923c", chip: "#f97316" }
    : style === "hex_ice"
      ? { outer: "rgba(14, 165, 233, 0.45)", mid: "rgba(125, 211, 252, 0.86)", core: "#ffffff", stroke: "#bae6fd", chip: "#38bdf8" }
      : style === "hex_gas"
        ? { outer: "rgba(54, 83, 20, 0.52)", mid: "rgba(163, 230, 53, 0.78)", core: "#ecfccb", stroke: "#a3e635", chip: "#84cc16" }
        : { outer: "rgba(120, 113, 108, 0.55)", mid: "rgba(214, 211, 209, 0.85)", core: "#fef3c7", stroke: "#e7e5e4", chip: "#a8a29e" };

  if (phase === "flight" && !c.isSelf) {
    const tailStart = Math.max(0, headT - 0.5);
    ctx.save();
    if (style !== "hex_gas" && style !== "hex_wall") ctx.globalCompositeOperation = "lighter";
    drawTaperedRibbon(ctx, c, tailStart, headT, 10.5, cfg.outer, 4.5, tWave, 0.7);
    drawTaperedRibbon(ctx, c, Math.max(tailStart, headT - 0.34), headT, 6.2, cfg.mid, 3.0, tWave, 1.5);
    drawTaperedRibbon(ctx, c, Math.max(tailStart, headT - 0.18), headT, 3.0, cfg.core, 1.4, tWave, 2.3);
    const head = c.bezPt(headT);
    ctx.fillStyle = cfg.core;
    ctx.beginPath();
    ctx.arc(head.x, head.y, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  const fade = Math.max(0, 1 - impactT);
  const easeOut = 1 - Math.pow(1 - impactT, 2.2);

  ctx.save();
  ctx.fillStyle = cfg.outer;
  ctx.globalAlpha = fade * 0.65;
  drawHexPath(ctx, fx2, fy2, detailR * (0.45 + easeOut * 0.58));
  ctx.fill();

  ctx.strokeStyle = cfg.stroke;
  ctx.globalAlpha = fade * 0.95;
  ctx.lineWidth = Math.max(1.5, 3.6 * fade);
  drawHexPath(ctx, fx2, fy2, detailR * (0.5 + easeOut * 0.68));
  ctx.stroke();

  if (style === "hex_wall") {
    // Rising granite dust chunks
    for (let i = 0; i < 12; i++) {
      const px = fx2 + (rnd() - 0.5) * detailR * 1.4;
      const py = fy2 + detailR * 0.3 - easeOut * (12 + rnd() * 24);
      const sz = (3 + rnd() * 4) * fade;
      ctx.globalAlpha = fade * 0.85;
      ctx.fillStyle = i % 2 === 0 ? "#d6d3d1" : "#78716c";
      ctx.fillRect(px - sz / 2, py - sz / 2, sz, sz);
    }
  } else {
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 14; i++) {
      const a = rnd() * Math.PI * 2;
      const d = easeOut * (10 + rnd() * detailR * 0.85);
      ctx.globalAlpha = fade * 0.9;
      ctx.fillStyle = i % 2 === 0 ? cfg.core : cfg.chip;
      ctx.beginPath();
      ctx.arc(fx2 + Math.cos(a) * d, fy2 + Math.sin(a) * d - easeOut * 6, Math.max(1.2, 3.8 * fade), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// ============================================================================
// 8. Ranged Arrow
// ============================================================================
function drawArrowFX(ctx, fx, fx1, fy1, fx2, fy2, now, detailR) {
  const { phase, impactT, headT } = getCombatFxAnimState(fx, now);
  const c = makeCurve(fx1, fy1, fx2, fy2, 0.14, 24);
  const rnd = makeRng(fx?.fxSeed || 1212);
  const scaleCrit = fx.isCrit ? 1.2 : 1;

  if (phase === "flight" && !c.isSelf) {
    const tailStart = Math.max(0, headT - 0.44);
    ctx.save();
    drawTaperedRibbon(ctx, c, tailStart, headT, 3.4 * scaleCrit, "rgba(226, 232, 240, 0.65)", 0.4, 0, 0);
    ctx.restore();

    const head = c.bezPt(headT);
    const tan = c.bezTan(headT);
    ctx.save();
    ctx.translate(head.x, head.y);
    ctx.rotate(tan.ang);

    // Wooden shaft
    ctx.strokeStyle = "#b45309";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-18, 0);
    ctx.lineTo(6, 0);
    ctx.stroke();

    // Steel broadhead
    ctx.fillStyle = fx.isCrit ? "#fde047" : "#f1f5f9";
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(3, -4.2);
    ctx.lineTo(5, 0);
    ctx.lineTo(3, 4.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Fletching feathers
    ctx.fillStyle = fx.mode === "enemy" ? "#ef4444" : "#fef3c7";
    ctx.beginPath();
    ctx.moveTo(-13, 0); ctx.lineTo(-19, -4.2); ctx.lineTo(-16, 0); ctx.lineTo(-19, 4.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }

  const fade = Math.max(0, 1 - impactT);
  const easeOut = 1 - Math.pow(1 - impactT, 2.2);
  const endTan = c.bezTan(1);

  ctx.save();
  if (fx.isHit !== false) {
    // Embedded arrow impact glow + directional sparks
    ctx.globalCompositeOperation = "lighter";
    if (fx.isCrit) {
      const gCrit = ctx.createRadialGradient(fx2, fy2, 0, fx2, fy2, detailR * (0.4 + easeOut * 0.7));
      gCrit.addColorStop(0, `rgba(255, 251, 235, ${(fade * 0.9).toFixed(3)})`);
      gCrit.addColorStop(0.5, `rgba(250, 204, 21, ${(fade * 0.65).toFixed(3)})`);
      gCrit.addColorStop(1, "rgba(249, 115, 22, 0)");
      ctx.fillStyle = gCrit;
      ctx.beginPath();
      ctx.arc(fx2, fy2, detailR * (0.4 + easeOut * 0.7), 0, Math.PI * 2);
      ctx.fill();
    }
    const sparkCount = fx.isCrit ? 14 : 9;
    for (let i = 0; i < sparkCount; i++) {
      const a = endTan.ang + (rnd() - 0.5) * 1.9;
      const d = easeOut * (12 + rnd() * 22) * scaleCrit;
      ctx.strokeStyle = i % 2 === 0 ? "#fef08a" : (fx.mode === "enemy" ? "#fca5a5" : "#e2e8f0");
      ctx.globalAlpha = fade * 0.95;
      ctx.lineWidth = Math.max(1, 2.2 * fade);
      ctx.beginPath();
      ctx.moveTo(fx2 + Math.cos(a) * (d * 0.55), fy2 + Math.sin(a) * (d * 0.55));
      ctx.lineTo(fx2 + Math.cos(a) * d, fy2 + Math.sin(a) * d);
      ctx.stroke();
    }
  } else {
    // Glancing deflected arrow streak
    const ox = fx2 + endTan.x * (10 + impactT * 24);
    const oy = fy2 + endTan.y * (10 + impactT * 24) - impactT * 8;
    ctx.strokeStyle = "#cbd5e1";
    ctx.globalAlpha = fade * 0.8;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(fx2, fy2);
    ctx.lineTo(ox, oy);
    ctx.stroke();
    drawSparkle(ctx, fx2, fy2, 5.5 * fade, "#f8fafc");
  }
  ctx.restore();
}

// ============================================================================
// 9. Melee Weapon Slash
// ============================================================================
function drawMeleeSlashFX(ctx, fx, fx1, fy1, fx2, fy2, now, detailR) {
  const { phase, flightT, impactT } = getCombatFxAnimState(fx, now);
  const dx = fx2 - fx1, dy = fy2 - fy1;
  const dist = Math.hypot(dx, dy) || 1;
  const ang = dist < 2 ? -Math.PI / 4 : Math.atan2(dy, dx);
  const isEnemy = fx.mode === "enemy";
  const accent = fx.isCrit ? "#facc15" : (isEnemy ? "#f87171" : "#fbbf24");
  const edge = fx.isCrit ? "#fffbeb" : "#f8fafc";
  const rnd = makeRng(fx?.fxSeed || 808);

  if (phase === "flight") {
    const p = Math.min(1, flightT * 1.15);
    const sx = fx1 + dx * p;
    const sy = fy1 + dy * p;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.72 * (1 - p * 0.25);
    ctx.lineWidth = fx.isCrit ? 6 : 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(fx1 + dx * Math.max(0, p - 0.55), fy1 + dy * Math.max(0, p - 0.55));
    ctx.lineTo(sx, sy);
    ctx.stroke();

    // Sweeping crescent slash leading edge near target
    if (p > 0.35) {
      const arcProg = (p - 0.35) / 0.65;
      const startA = ang - 1.15;
      const endA = startA + arcProg * 2.3;
      ctx.translate(fx2, fy2);
      ctx.strokeStyle = edge;
      ctx.lineWidth = fx.isCrit ? 7.5 : 5.5;
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.arc(0, 0, detailR * 0.76, startA, endA);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  const fade = Math.max(0, 1 - impactT);
  const easeOut = 1 - Math.pow(1 - impactT, 2.2);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.translate(fx2, fy2);

  if (fx.isHit !== false) {
    // Bold crescent weapon slash arc
    ctx.strokeStyle = accent;
    ctx.globalAlpha = fade * 0.92;
    ctx.lineWidth = Math.max(1.5, (fx.isCrit ? 9 : 6.5) * fade);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, detailR * (0.72 + easeOut * 0.14), ang - 1.1, ang + 1.1);
    ctx.stroke();

    ctx.strokeStyle = edge;
    ctx.lineWidth = Math.max(1, 3.2 * fade);
    ctx.beginPath();
    ctx.arc(0, 0, detailR * (0.72 + easeOut * 0.14), ang - 0.9, ang + 0.9);
    ctx.stroke();

    // Crit twin X-slash!
    if (fx.isCrit) {
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = Math.max(1.4, 5.5 * fade);
      ctx.beginPath();
      ctx.moveTo(-detailR * 0.68, -detailR * 0.68);
      ctx.lineTo(detailR * 0.68, detailR * 0.68);
      ctx.moveTo(detailR * 0.68, -detailR * 0.68);
      ctx.lineTo(-detailR * 0.68, detailR * 0.68);
      ctx.stroke();
    }

    // Directional steel/gold spark burst
    const count = fx.isCrit ? 14 : 9;
    for (let i = 0; i < count; i++) {
      const a = ang + (rnd() - 0.5) * 2.1;
      const d = easeOut * (12 + rnd() * 24);
      ctx.strokeStyle = i % 2 === 0 ? edge : accent;
      ctx.globalAlpha = fade * 0.95;
      ctx.lineWidth = Math.max(1, 2.2 * fade);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * d * 0.5, Math.sin(a) * d * 0.5);
      ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
      ctx.stroke();
    }
  } else {
    // Glancing steel parry spark on miss
    drawSparkle(ctx, 0, 0, 9 * fade, "#e2e8f0");
    ctx.strokeStyle = "#94a3b8";
    ctx.globalAlpha = fade * 0.85;
    ctx.lineWidth = 2.4 * fade;
    ctx.beginPath();
    ctx.arc(0, 0, detailR * 0.65, ang - 0.55, ang + 0.55);
    ctx.stroke();
  }
  ctx.restore();
}

// ============================================================================
// 10. Beast Claw Rake (Land & Aquatic Sea Monsters)
// ============================================================================
function drawBeastClawFX(ctx, fx, fx1, fy1, fx2, fy2, now, detailR) {
  const { phase, flightT, impactT } = getCombatFxAnimState(fx, now);
  const dx = fx2 - fx1, dy = fy2 - fy1;
  const ang = Math.hypot(dx, dy) < 2 ? -Math.PI / 4 : Math.atan2(dy, dx);
  const isAquatic = String(fx.tetherColor || "").toLowerCase() === "#2dd4bf" || String(fx.tetherColor || "").toLowerCase() === "#06b6d4";
  const clawMain = isAquatic ? "#2dd4bf" : (fx.isCrit ? "#fde047" : "#ef4444");
  const clawCore = isAquatic ? "#ecfeff" : "#fef2f2";
  const rnd = makeRng(fx?.fxSeed || 666);

  const rakeProg = phase === "flight" ? Math.min(1, flightT * 1.25) : 1;
  const fade = phase === "flight" ? 0.95 : Math.max(0, 1 - impactT);
  const span = detailR * 0.78 * (fx.isCrit ? 1.18 : 1);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.translate(fx2, fy2);
  ctx.rotate(ang + 0.55);

  // 3 dramatic parallel curved claw-rake gouges
  for (let k = -1; k <= 1; k++) {
    const yOff = k * 8.5;
    const xStart = -span;
    const xEnd = xStart + (span * 2) * rakeProg;
    const bow = k * 2.2;

    ctx.strokeStyle = clawMain;
    ctx.globalAlpha = fade * (fx.isHit === false ? 0.55 : 0.92);
    ctx.lineWidth = Math.max(1.4, (fx.isHit === false ? 2.5 : (fx.isCrit ? 6.2 : 4.8)) * fade);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(xStart, yOff);
    ctx.quadraticCurveTo((xStart + xEnd) / 2, yOff + bow - 3, xEnd, yOff + bow);
    ctx.stroke();

    ctx.strokeStyle = clawCore;
    ctx.lineWidth = Math.max(0.8, 2.0 * fade);
    ctx.beginPath();
    ctx.moveTo(xStart, yOff);
    ctx.quadraticCurveTo((xStart + xEnd) / 2, yOff + bow - 3, xEnd, yOff + bow);
    ctx.stroke();
  }

  if (phase === "impact" && fx.isHit !== false) {
    const easeOut = 1 - Math.pow(1 - impactT, 2);
    for (let i = 0; i < 10; i++) {
      const a = rnd() * Math.PI * 2;
      const d = easeOut * (10 + rnd() * 20);
      ctx.globalAlpha = fade * 0.9;
      ctx.fillStyle = i % 2 === 0 ? clawMain : clawCore;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * d, Math.sin(a) * d, Math.max(1, 2.8 * fade), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// ============================================================================
// Sword Mastery Technique VFX (Rush, Whirlwind, Rend, Execute, Crush, Stun, Hamstring, Battle Cry)
// ============================================================================
function drawSwordTechFX(ctx, style, fx, fx1, fy1, fx2, fy2, now, detailR = 26) {
  const { phase, flightT, impactT } = getCombatFxAnimState(fx, now);
  const fade = phase === "flight" ? 1 : Math.max(0, 1 - Math.pow(impactT, 1.35));
  const rnd = makeRng(fx.fxSeed || 77);
  const dx = fx2 - fx1, dy = fy2 - fy1;
  const ang = Math.hypot(dx, dy) > 1 ? Math.atan2(dy, dx) : -0.35;

  ctx.save();
  if (style === "sword_rush") {
    const t = phase === "flight" ? flightT : 1;
    const ex = fx1 + dx * t;
    const ey = fy1 + dy * t;
    for (let i = -1; i <= 1; i++) {
      const off = i * 7;
      const nx = -Math.sin(ang) * off, ny = Math.cos(ang) * off;
      ctx.globalAlpha = fade * (i === 0 ? 0.92 : 0.56);
      ctx.strokeStyle = i === 0 ? "#fef08a" : "#fde68a";
      ctx.lineWidth = i === 0 ? 3.8 : 2.1;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(fx1 + nx, fy1 + ny);
      ctx.lineTo(ex + nx, ey + ny);
      ctx.stroke();
    }
    if (phase === "impact") {
      ctx.globalAlpha = fade * 0.65;
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 2.2 * fade;
      ctx.beginPath();
      ctx.arc(fx2, fy2, detailR * (0.45 + impactT * 0.72), 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (style === "sword_whirlwind") {
    const prog = phase === "flight" ? flightT : 1;
    const r = detailR * (1.28 + 0.18 * impactT);
    const spin = prog * Math.PI * 2.2;
    ctx.translate(fx1, fy1);
    for (let k = 0; k < 2; k++) {
      const a0 = spin + k * Math.PI;
      ctx.globalAlpha = fade * (k === 0 ? 0.92 : 0.72);
      ctx.strokeStyle = k === 0 ? "#f8fafc" : "#cbd5e1";
      ctx.lineWidth = (k === 0 ? 6.5 : 4.2) * Math.max(0.25, fade);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(0, 0, r, a0 - 1.35, a0);
      ctx.stroke();
    }
    for (let s = 0; s < 8; s++) {
      const sa = rnd() * Math.PI * 2;
      const sd = r * (0.75 + impactT * 0.4);
      ctx.globalAlpha = fade * 0.85;
      ctx.fillStyle = s % 2 === 0 ? "#fef08a" : "#ffffff";
      ctx.beginPath();
      ctx.arc(Math.cos(sa) * sd, Math.sin(sa) * sd, Math.max(1, 2.4 * fade), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === "sword_rend") {
    ctx.translate(fx2, fy2);
    ctx.rotate(ang);
    for (const off of [-6, 6]) {
      ctx.globalAlpha = fade * 0.95;
      ctx.strokeStyle = "#dc2626";
      ctx.lineWidth = 4.6 * Math.max(0.25, fade);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-detailR * 0.72, off - 8);
      ctx.lineTo(detailR * 0.72, off + 8);
      ctx.stroke();
      ctx.strokeStyle = "#fecaca";
      ctx.lineWidth = 1.8 * Math.max(0.25, fade);
      ctx.stroke();
    }
    if (phase === "impact" && fx.isHit !== false) {
      for (let i = 0; i < 6; i++) {
        const a = rnd() * Math.PI * 2;
        const d = impactT * (8 + rnd() * 18);
        ctx.globalAlpha = fade * 0.9;
        ctx.fillStyle = "#ef4444";
        ctx.beginPath();
        ctx.arc(Math.cos(a) * d, Math.sin(a) * d, Math.max(1, 2.8 * fade), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (style === "sword_execute") {
    ctx.translate(fx2, fy2);
    const len = detailR * (0.78 + impactT * 0.25);
    ctx.lineCap = "round";
    for (const sgn of [-1, 1]) {
      ctx.globalAlpha = fade * 0.95;
      ctx.strokeStyle = "#dc2626";
      ctx.lineWidth = 5.5 * Math.max(0.25, fade);
      ctx.beginPath();
      ctx.moveTo(-len, -len * sgn * 0.72);
      ctx.lineTo(len, len * sgn * 0.72);
      ctx.stroke();
      ctx.strokeStyle = "#fef08a";
      ctx.lineWidth = 2.1 * Math.max(0.25, fade);
      ctx.stroke();
    }
    if (phase === "impact") {
      ctx.globalAlpha = fade * 0.55;
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 2.4 * fade;
      ctx.beginPath();
      ctx.arc(0, 0, detailR * (0.35 + impactT * 0.95), 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (style === "sword_crush") {
    ctx.translate(fx2, fy2);
    const dropT = phase === "flight" ? flightT : 1;
    ctx.globalAlpha = fade * 0.92;
    ctx.strokeStyle = "#fb923c";
    ctx.lineWidth = 6 * Math.max(0.25, fade);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, -detailR * 1.15 * (1 - dropT * 0.12));
    ctx.lineTo(0, detailR * 0.45 * dropT);
    ctx.stroke();
    ctx.strokeStyle = "#fef3c7";
    ctx.lineWidth = 2.4 * Math.max(0.25, fade);
    ctx.stroke();
    if (phase === "impact") {
      ctx.globalAlpha = fade * 0.8;
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 3.2 * fade;
      ctx.beginPath();
      ctx.arc(0, 2, detailR * (0.3 + impactT * 0.95), 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (style === "sword_stun") {
    ctx.translate(fx2, fy2);
    const flashR = detailR * (phase === "flight" ? 0.5 : 0.4 + impactT * 0.55);
    ctx.globalAlpha = fade * 0.42;
    ctx.fillStyle = "#fef08a";
    ctx.beginPath();
    ctx.arc(0, 0, flashR, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 3; i++) {
      const a = (now * 0.008) + i * ((Math.PI * 2) / 3);
      const sx = Math.cos(a) * (detailR * 0.62);
      const sy = Math.sin(a) * (detailR * 0.34) - detailR * 0.38;
      ctx.globalAlpha = fade * 0.95;
      ctx.fillStyle = "#facc15";
      ctx.strokeStyle = "#1c1917";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(1.8, 4.2 * fade), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (style === "sword_hamstring") {
    ctx.translate(fx2, fy2 + detailR * 0.28);
    ctx.globalAlpha = fade * 0.92;
    ctx.strokeStyle = "#fb923c";
    ctx.lineWidth = 4.2 * Math.max(0.25, fade);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, detailR * 0.62, Math.PI * 0.12, Math.PI * 0.88);
    ctx.stroke();
    ctx.strokeStyle = "#fef3c7";
    ctx.lineWidth = 1.6 * Math.max(0.25, fade);
    ctx.stroke();
  } else if (style === "sword_battle_cry") {
    ctx.translate(fx1, fy1);
    const t = phase === "flight" ? flightT * 0.5 : 0.5 + impactT * 0.5;
    for (let ring = 0; ring < 2; ring++) {
      const rt = Math.min(1, Math.max(0, t - ring * 0.22));
      if (rt <= 0) continue;
      ctx.globalAlpha = fade * (1 - ring * 0.32) * 0.85;
      ctx.strokeStyle = ring === 0 ? "#facc15" : "#fb923c";
      ctx.lineWidth = Math.max(1.2, (4.2 - ring) * (1 - rt * 0.4));
      ctx.beginPath();
      ctx.arc(0, 0, detailR * (0.45 + rt * 1.9), 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const d = detailR * (0.4 + t * 1.55);
      ctx.globalAlpha = fade * 0.9;
      ctx.fillStyle = i % 2 === 0 ? "#fef08a" : "#fb923c";
      ctx.beginPath();
      ctx.arc(Math.cos(a) * d, Math.sin(a) * d - t * 10, Math.max(1, 2.8 * fade), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === "sword_iron_guard") {
    ctx.translate(fx1, fy1);
    const t = phase === "flight" ? flightT * 0.5 : 0.5 + impactT * 0.5;
    for (let ring = 0; ring < 2; ring++) {
      const rr = detailR * (0.55 + t * (0.55 + ring * 0.35));
      ctx.globalAlpha = fade * (ring === 0 ? 0.92 : 0.55);
      ctx.strokeStyle = ring === 0 ? "#93c5fd" : "#3b82f6";
      ctx.lineWidth = ring === 0 ? 3.2 : 2.0;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 180) * (60 * i - 30);
        const hx = Math.cos(a) * rr, hy = Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.stroke();
    }
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, detailR * 0.95);
    g.addColorStop(0, "rgba(191, 219, 254, 0.45)");
    g.addColorStop(1, "rgba(59, 130, 246, 0)");
    ctx.globalAlpha = fade;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, detailR * 0.95, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === "sword_sunder") {
    ctx.translate(fx2, fy2);
    const spread = (phase === "flight" ? flightT * 0.3 : 0.3 + impactT * 0.7) * detailR * 0.5;
    ctx.globalAlpha = fade * 0.92;
    ctx.strokeStyle = "#f87171";
    ctx.lineWidth = Math.max(1.5, 4.8 * fade);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, -detailR * 0.95);
    ctx.lineTo(0, detailR * 0.95);
    ctx.stroke();
    // Split bronze shield halves
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(-spread * 0.7, 0, detailR * 0.52, Math.PI * 0.55, Math.PI * 1.45);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(spread * 0.7, 0, detailR * 0.52, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();
  } else if (style === "sword_flurry") {
    ctx.translate(fx2, fy2);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 3; i++) {
      const a = -0.75 + i * 0.72;
      ctx.save();
      ctx.rotate(a);
      ctx.globalAlpha = fade * (0.95 - i * 0.15);
      ctx.strokeStyle = i % 2 === 0 ? "#e0f2fe" : "#38bdf8";
      ctx.lineWidth = Math.max(1.2, 3.6 * fade);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(0, 0, detailR * (0.48 + i * 0.14), -0.9, 0.9);
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}

// ============================================================================
// 11. Bow & Crossbow Technique VFX (Zero Dotted Lines)
// ============================================================================
function drawBowTechFX(ctx, style, fx, fx1, fy1, fx2, fy2, now, detailR = 26) {
  const st = getCombatFxAnimState(fx, now);
  const { phase, flightT, impactT } = st;
  const rnd = makeRng(fx?.fxSeed || 9001);
  const dx = fx2 - fx1;
  const dy = fy2 - fy1;
  const len = Math.hypot(dx, dy) || 1;
  const ang = Math.atan2(dy, dx);
  const nx = -dy / len;
  const ny = dx / len;
  const isHit = fx?.isHit !== false;

  const drawShaft = (cx, cy, a, shaftLen, color, tipColor, alpha = 1) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-shaftLen, 0);
    ctx.lineTo(0, 0);
    ctx.stroke();
    // Fletching
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-shaftLen, 0);
    ctx.lineTo(-shaftLen - 5, -3.5);
    ctx.moveTo(-shaftLen, 0);
    ctx.lineTo(-shaftLen - 5, 3.5);
    ctx.stroke();
    // Broadhead tip
    ctx.fillStyle = tipColor;
    ctx.beginPath();
    ctx.moveTo(5, 0);
    ctx.lineTo(-4, -3.5);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-4, 3.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  ctx.save();
  if (style === "bow_backstep") {
    const t = phase === "flight" ? flightT : 1;
    const fade = phase === "flight" ? 0.92 : Math.max(0, 1 - impactT);
    const ex = fx1 + dx * t;
    const ey = fy1 + dy * t;
    // Emerald wind-dash ribbon
    for (let r = -1; r <= 1; r++) {
      ctx.globalAlpha = fade * (r === 0 ? 0.85 : 0.45);
      ctx.strokeStyle = r === 0 ? "#6ee7b7" : "#10b981";
      ctx.lineWidth = r === 0 ? 4.2 : 2.1;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(fx1 + nx * r * 6, fy1 + ny * r * 6);
      ctx.quadraticCurveTo(
        fx1 + dx * t * 0.5 + nx * (r * 10 - 12),
        fy1 + dy * t * 0.5 + ny * (r * 10 - 12),
        ex + nx * r * 4,
        ey + ny * r * 4
      );
      ctx.stroke();
    }
    // Breeze ring & leaf puffs at landing
    const ringR = detailR * (0.28 + (phase === "flight" ? flightT * 0.4 : 0.4 + impactT * 0.85));
    ctx.globalAlpha = fade * 0.72;
    ctx.strokeStyle = "#a7f3d0";
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(ex, ey, ringR, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + now * 0.002;
      const d = ringR * (0.55 + rnd() * 0.45);
      ctx.fillStyle = i % 2 === 0 ? "#34d399" : "#d1fae5";
      ctx.globalAlpha = fade * 0.8;
      ctx.beginPath();
      ctx.arc(ex + Math.cos(a) * d, ey + Math.sin(a) * d, Math.max(1.2, 2.8 * fade), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (style === "bow_volley") {
    const count = 6;
    if (phase === "flight") {
      for (let i = 0; i < count; i++) {
        const stagger = i * 0.08;
        const lt = Math.max(0, Math.min(1, (flightT - stagger) / Math.max(0.2, 1 - stagger * 0.6)));
        if (lt <= 0) continue;
        const ox = (rnd() - 0.5) * detailR * 1.3;
        const oy = (rnd() - 0.5) * detailR * 1.0;
        const tx = fx2 + ox;
        const ty = fy2 + oy;
        const arcH = Math.max(46, Math.hypot(tx - fx1, ty - fy1) * 0.42);
        const px = fx1 + (tx - fx1) * lt;
        const py = fy1 + (ty - fy1) * lt - Math.sin(lt * Math.PI) * arcH;
        const slopeY = (ty - fy1) - Math.cos(lt * Math.PI) * Math.PI * arcH;
        const a = Math.atan2(slopeY, tx - fx1);
        drawShaft(px, py, a, 16, "#fde68a", "#34d399", 0.92);
      }
    } else {
      const fade = Math.max(0, 1 - impactT);
      // Expanding emerald shock ring & rain-burst dust
      ctx.globalAlpha = fade * 0.78;
      ctx.strokeStyle = "#34d399";
      ctx.lineWidth = Math.max(1.2, 3.2 * fade);
      ctx.beginPath();
      ctx.arc(fx2, fy2, detailR * (0.45 + impactT * 1.2), 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + 0.3;
        const ox = Math.cos(a) * detailR * (0.25 + rnd() * 0.55);
        const oy = Math.sin(a) * detailR * (0.2 + rnd() * 0.45);
        drawShaft(fx2 + ox, fy2 + oy, Math.PI * 0.44 + (rnd() - 0.5) * 0.3, 14, "#d97706", "#a7f3d0", fade * 0.9);
      }
    }
    ctx.restore();
    return;
  }

  if (style === "bow_aimed") {
    if (phase === "flight") {
      // Golden sighting crosshair closing onto target
      const lockR = detailR * (1.2 - flightT * 0.7);
      ctx.globalAlpha = 0.72 * Math.min(1, flightT * 1.6);
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.arc(fx2, fy2, lockR, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = i * (Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(fx2 + Math.cos(a) * (lockR - 5), fy2 + Math.sin(a) * (lockR - 5));
        ctx.lineTo(fx2 + Math.cos(a) * (lockR + 5), fy2 + Math.sin(a) * (lockR + 5));
        ctx.stroke();
      }
      // Blazing gold-white precision bolt streak
      const px = fx1 + dx * flightT;
      const py = fy1 + dy * flightT;
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = "rgba(250, 204, 21, 0.75)";
      ctx.lineWidth = 4.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(fx1 + dx * Math.max(0, flightT - 0.28), fy1 + dy * Math.max(0, flightT - 0.28));
      ctx.lineTo(px, py);
      ctx.stroke();
      drawShaft(px, py, ang, 20, "#fef08a", "#ffffff", 1);
    } else {
      const fade = Math.max(0, 1 - impactT);
      if (isHit) {
        ctx.globalCompositeOperation = "lighter";
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const r1 = detailR * (0.12 + impactT * 0.25);
          const r2 = detailR * (0.55 + impactT * 0.85);
          ctx.globalAlpha = fade * 0.92;
          ctx.strokeStyle = i % 2 === 0 ? "#fef08a" : "#facc15";
          ctx.lineWidth = Math.max(1.2, 3.0 * fade);
          ctx.beginPath();
          ctx.moveTo(fx2 + Math.cos(a) * r1, fy2 + Math.sin(a) * r1);
          ctx.lineTo(fx2 + Math.cos(a) * r2, fy2 + Math.sin(a) * r2);
          ctx.stroke();
        }
        const g = ctx.createRadialGradient(fx2, fy2, 0, fx2, fy2, detailR * 0.85);
        g.addColorStop(0, "rgba(254, 249, 195, 0.95)");
        g.addColorStop(0.5, "rgba(250, 204, 21, 0.5)");
        g.addColorStop(1, "rgba(250, 204, 21, 0)");
        ctx.globalAlpha = fade;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(fx2, fy2, detailR * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  if (style === "bow_pin") {
    if (phase === "flight") {
      const px = fx1 + dx * flightT;
      const py = fy1 + dy * flightT;
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = "#fb923c";
      ctx.lineWidth = 3.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(fx1 + dx * Math.max(0, flightT - 0.22), fy1 + dy * Math.max(0, flightT - 0.22));
      ctx.lineTo(px, py);
      ctx.stroke();
      drawShaft(px, py, ang, 19, "#fdba74", "#ea580c", 1);
    } else {
      const fade = Math.max(0, 1 - impactT);
      if (isHit) {
        // Heavy iron pinning ring & angled barbed shaft driven into the ground
        ctx.globalAlpha = fade * 0.9;
        ctx.strokeStyle = "#f97316";
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.arc(fx2, fy2 + 3, detailR * (0.35 + impactT * 0.5), 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 2.0;
        for (let i = 0; i < 4; i++) {
          const a = i * (Math.PI / 2) + 0.4;
          ctx.beginPath();
          ctx.moveTo(fx2 + Math.cos(a) * 6, fy2 + Math.sin(a) * 6);
          ctx.lineTo(fx2 + Math.cos(a) * detailR * 0.65, fy2 + Math.sin(a) * detailR * 0.65);
          ctx.stroke();
        }
        drawShaft(fx2, fy2, Math.PI * 0.38, 18, "#fb923c", "#f8fafc", fade);
      }
    }
    ctx.restore();
    return;
  }

  if (style === "bow_pierce") {
    if (phase === "flight") {
      const px = fx1 + dx * flightT;
      const py = fy1 + dy * flightT;
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 5.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(fx1 + dx * Math.max(0, flightT - 0.45), fy1 + dy * Math.max(0, flightT - 0.45));
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.strokeStyle = "#e0f2fe";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(fx1 + dx * Math.max(0, flightT - 0.35), fy1 + dy * Math.max(0, flightT - 0.35));
      ctx.lineTo(px, py);
      ctx.stroke();
      // Sonic chevron ring trailing behind tip
      for (let c = 0; c < 2; c++) {
        const back = 10 + c * 14;
        const cx = px - Math.cos(ang) * back;
        const cy = py - Math.sin(ang) * back;
        ctx.strokeStyle = c === 0 ? "#e0f2fe" : "#38bdf8";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(cx - Math.cos(ang) * 7 + nx * 10, cy - Math.sin(ang) * 7 + ny * 10);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx - Math.cos(ang) * 7 - nx * 10, cy - Math.sin(ang) * 7 - ny * 10);
        ctx.stroke();
      }
    } else {
      const fade = Math.max(0, 1 - impactT);
      if (isHit) {
        ctx.globalCompositeOperation = "lighter";
        // Over-penetration cyan rail streak through target
        const ext = detailR * (0.8 + impactT * 1.1);
        ctx.globalAlpha = fade * 0.9;
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = Math.max(1.5, 4.5 * fade);
        ctx.beginPath();
        ctx.moveTo(fx2 - Math.cos(ang) * ext * 0.5, fy2 - Math.sin(ang) * ext * 0.5);
        ctx.lineTo(fx2 + Math.cos(ang) * ext, fy2 + Math.sin(ang) * ext);
        ctx.stroke();
        ctx.strokeStyle = "#f0f9ff";
        ctx.lineWidth = Math.max(1, 2.2 * fade);
        ctx.beginPath();
        ctx.arc(fx2, fy2, detailR * (0.28 + impactT * 0.95), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  if (style === "bow_poison") {
    if (phase === "flight") {
      const px = fx1 + dx * flightT;
      const py = fy1 + dy * flightT;
      // Venom trail droplets
      for (let i = 0; i < 6; i++) {
        const dt = Math.max(0, flightT - i * 0.055);
        const dxp = fx1 + dx * dt + (rnd() - 0.5) * 6;
        const dyp = fy1 + dy * dt + i * 2.1;
        ctx.globalAlpha = (1 - i / 7) * 0.78;
        ctx.fillStyle = i % 2 === 0 ? "#84cc16" : "#bef264";
        ctx.beginPath();
        ctx.arc(dxp, dyp, Math.max(1.2, 3.6 - i * 0.35), 0, Math.PI * 2);
        ctx.fill();
      }
      drawShaft(px, py, ang, 19, "#65a30d", "#bef264", 1);
    } else {
      const fade = Math.max(0, 1 - impactT);
      if (isHit) {
        const g = ctx.createRadialGradient(fx2, fy2, 0, fx2, fy2, detailR * 0.95);
        g.addColorStop(0, "rgba(190, 242, 100, 0.85)");
        g.addColorStop(0.5, "rgba(101, 163, 13, 0.5)");
        g.addColorStop(1, "rgba(54, 83, 20, 0)");
        ctx.globalAlpha = fade;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(fx2, fy2, detailR * (0.45 + impactT * 0.65), 0, Math.PI * 2);
        ctx.fill();
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2 + rnd() * 0.4;
          const d = detailR * (0.28 + impactT * (0.65 + rnd() * 0.45));
          ctx.globalAlpha = fade * 0.88;
          ctx.fillStyle = i % 2 === 0 ? "#a3e635" : "#4d7c0f";
          ctx.beginPath();
          ctx.arc(fx2 + Math.cos(a) * d, fy2 + Math.sin(a) * d, Math.max(1.2, 3.8 * fade), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
    return;
  }

  ctx.restore();
}

// ============================================================================
// 12. Dagger & Skirmisher Technique VFX (Zero Dotted Lines)
// ============================================================================
function drawDaggerTechFX(ctx, style, fx, fx1, fy1, fx2, fy2, now, detailR = 26) {
  const st = getCombatFxAnimState(fx, now);
  const { phase, flightT, impactT } = st;
  const rnd = makeRng(fx?.fxSeed || 7077);
  const dx = fx2 - fx1;
  const dy = fy2 - fy1;
  const len = Math.hypot(dx, dy) || 1;
  const ang = Math.atan2(dy, dx);
  const nx = -dy / len;
  const ny = dx / len;
  const isHit = fx?.isHit !== false;

  ctx.save();
  if (style === "dagger_shadowstep") {
    const t = phase === "flight" ? flightT : 1;
    const fade = phase === "flight" ? 0.95 : Math.max(0, 1 - impactT);
    const ex = fx1 + dx * t;
    const ey = fy1 + dy * t;
    for (let r = -1; r <= 1; r++) {
      ctx.globalAlpha = fade * (r === 0 ? 0.9 : 0.45);
      ctx.strokeStyle = r === 0 ? "#22d3ee" : "#4c1d95";
      ctx.lineWidth = r === 0 ? 4.4 : 6.0;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(fx1 + nx * r * 7, fy1 + ny * r * 7);
      ctx.quadraticCurveTo(fx1 + dx * t * 0.5 + nx * r * 14, fy1 + dy * t * 0.5 + ny * r * 14, ex, ey);
      ctx.stroke();
    }
    const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, detailR * 0.95);
    g.addColorStop(0, "rgba(34, 211, 238, 0.7)");
    g.addColorStop(0.55, "rgba(30, 27, 75, 0.5)");
    g.addColorStop(1, "rgba(15, 23, 42, 0)");
    ctx.globalAlpha = fade;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ex, ey, detailR * (0.45 + impactT * 0.6), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (style === "dagger_smoke") {
    const t = phase === "flight" ? flightT * 0.45 : 0.45 + impactT * 0.55;
    const fade = phase === "flight" ? 0.9 : Math.max(0, 1 - impactT);
    ctx.translate(fx1, fy1);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + now * 0.001;
      const d = detailR * (0.28 + t * (0.85 + rnd() * 0.35));
      ctx.globalAlpha = fade * 0.58;
      ctx.fillStyle = i % 2 === 0 ? "#475569" : "#334155";
      ctx.beginPath();
      ctx.arc(Math.cos(a) * d, Math.sin(a) * d, detailR * (0.36 + t * 0.25), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = fade * 0.8;
    ctx.strokeStyle = "#67e8f9";
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, detailR * (0.5 + t * 0.95), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (style === "dagger_envenom") {
    const t = phase === "flight" ? flightT * 0.5 : 0.5 + impactT * 0.5;
    const fade = phase === "flight" ? 0.92 : Math.max(0, 1 - impactT);
    ctx.translate(fx1, fy1);
    ctx.globalAlpha = fade * 0.88;
    ctx.strokeStyle = "#84cc16";
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, detailR * (0.42 + t * 0.7), t * 2, t * 2 + Math.PI * 1.45);
    ctx.stroke();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + t * 2.5;
      const d = detailR * (0.35 + t * 0.8);
      ctx.fillStyle = i % 2 === 0 ? "#bef264" : "#65a30d";
      ctx.beginPath();
      ctx.arc(Math.cos(a) * d, Math.sin(a) * d - t * 8, Math.max(1.2, 3.6 * fade), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (style === "dagger_throw") {
    if (phase === "flight") {
      const px = fx1 + dx * flightT;
      const py = fy1 + dy * flightT;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang + flightT * Math.PI * 5);
      ctx.fillStyle = "#e2e8f0";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(11, 0); ctx.lineTo(-2, -3.5); ctx.lineTo(-9, 0); ctx.lineTo(-2, 3.5); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
    } else if (isHit) {
      const fade = Math.max(0, 1 - impactT);
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.globalAlpha = fade * 0.9;
        ctx.strokeStyle = "#e2e8f0";
        ctx.lineWidth = Math.max(1, 2.2 * fade);
        ctx.beginPath();
        ctx.moveTo(fx2 + Math.cos(a) * 4, fy2 + Math.sin(a) * 4);
        ctx.lineTo(fx2 + Math.cos(a) * detailR * (0.4 + impactT * 0.55), fy2 + Math.sin(a) * detailR * (0.4 + impactT * 0.55));
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  if (style === "dagger_backstab" || style === "dagger_eviscerate") {
    const fade = phase === "flight" ? 0.95 : Math.max(0, 1 - impactT);
    const isEvis = style === "dagger_eviscerate";
    ctx.translate(fx2, fy2);
    if (isHit) {
      ctx.globalCompositeOperation = "lighter";
      const rSpan = detailR * (isEvis ? 0.95 : 0.72) * (0.65 + (phase === "impact" ? impactT * 0.5 : 0));
      ctx.globalAlpha = fade * 0.95;
      ctx.strokeStyle = isEvis ? "#ef4444" : "#f87171";
      ctx.lineWidth = Math.max(1.5, (isEvis ? 5.2 : 3.8) * fade);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-rSpan, -rSpan * 0.8); ctx.lineTo(rSpan, rSpan * 0.8);
      ctx.moveTo(rSpan, -rSpan * 0.8); ctx.lineTo(-rSpan, rSpan * 0.8);
      ctx.stroke();
      ctx.strokeStyle = isEvis ? "#bef264" : "#fef08a";
      ctx.lineWidth = Math.max(1, 2.0 * fade);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  ctx.restore();
}

// ============================================================================
// Public Dispatcher
// ============================================================================
export function drawCombatFX(ctx, fx, fx1, fy1, fx2, fy2, now, detailR = 26) {
  const style = fx?.fxStyle;
  if (!style) return false;
  switch (style) {
    case "fireball":
      drawFireballFX(ctx, fx, fx1, fy1, fx2, fy2, now, detailR);
      return true;
    case "snowball":
      drawSnowballFX(ctx, fx, fx1, fy1, fx2, fy2, now, detailR);
      return true;
    case "lightning":
      drawLightningFX(ctx, fx, fx1, fy1, fx2, fy2, now, detailR);
      return true;
    case "poison":
      drawPoisonFX(ctx, fx, fx1, fy1, fx2, fy2, now, detailR);
      return true;
    case "fear":
      drawFearFX(ctx, fx, fx1, fy1, fx2, fy2, now, detailR);
      return true;
    case "heal":
    case "ward":
    case "cleanse":
      drawSupportFX(ctx, style, fx, fx1, fy1, fx2, fy2, now, detailR);
      return true;
    case "hex_lava":
    case "hex_ice":
    case "hex_gas":
    case "hex_wall":
      drawHexSpellFX(ctx, style, fx, fx1, fy1, fx2, fy2, now, detailR);
      return true;
    case "arrow":
      drawArrowFX(ctx, fx, fx1, fy1, fx2, fy2, now, detailR);
      return true;
    case "melee":
      drawMeleeSlashFX(ctx, fx, fx1, fy1, fx2, fy2, now, detailR);
      return true;
    case "beast_claw":
      drawBeastClawFX(ctx, fx, fx1, fy1, fx2, fy2, now, detailR);
      return true;
    case "sword_rush":
    case "sword_whirlwind":
    case "sword_rend":
    case "sword_execute":
    case "sword_crush":
    case "sword_stun":
    case "sword_hamstring":
    case "sword_battle_cry":
    case "sword_iron_guard":
    case "sword_sunder":
    case "sword_flurry":
      drawSwordTechFX(ctx, style, fx, fx1, fy1, fx2, fy2, now, detailR);
      return true;
    case "bow_aimed":
    case "bow_backstep":
    case "bow_pin":
    case "bow_volley":
    case "bow_pierce":
    case "bow_poison":
      drawBowTechFX(ctx, style, fx, fx1, fy1, fx2, fy2, now, detailR);
      return true;
    case "dagger_shadowstep":
    case "dagger_backstab":
    case "dagger_throw":
    case "dagger_smoke":
    case "dagger_envenom":
    case "dagger_eviscerate":
      drawDaggerTechFX(ctx, style, fx, fx1, fy1, fx2, fy2, now, detailR);
      return true;
    default:
      return false;
  }
}
