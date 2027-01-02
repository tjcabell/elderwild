// ============================================================================
// Elderwild Overworld Campground Clearing Scene & Renderer
// ============================================================================
import { store } from "./state.js";
import { viewState, DETAIL_R, detHexToPx, distDet, tKey, getOverworldHexInfo, updateCameraTarget } from "./world.js";
import { drawCombatUnitToken } from "./render-icons.js";

// ============================================================================
// Overworld Campground Clearing Scene (Special Case of Battle Map)
// ============================================================================
export function campFadeTransition(onMidpoint, runFade = null) {
  const fadeFn = typeof runFade === "function" ? runFade : (typeof window !== "undefined" ? window._runMapFadeTransition : null);
  if (typeof fadeFn === "function") {
    return new Promise((resolve) => {
      fadeFn(() => {
        try { onMidpoint?.(); } finally { resolve(); }
      });
    });
  }
  return new Promise((resolve) => {
    let ov = document.getElementById("map-fade-overlay");
    if (!ov) {
      ov = document.createElement("div");
      ov.id = "map-fade-overlay";
      ov.style.cssText = "position:fixed;inset:0;z-index:2200;background:#09090b;opacity:0;pointer-events:none;transition:opacity 320ms ease;";
      document.body.appendChild(ov);
    }
    ov.style.opacity = "1";
    setTimeout(() => {
      try { onMidpoint?.(); } finally {
        requestAnimationFrame(() => {
          ov.style.opacity = "0";
          setTimeout(resolve, 340);
        });
      }
    }, 340);
  });
}

export function buildCampgroundScene(pos) {
  const info = getOverworldHexInfo(pos.q, pos.r);
  const cols = 13, rows = 9;
  const cx = 6, cy = 4;
  const terrain = {};

  const fireHex = { x: cx, y: cy };
  const tentHex = { x: cx - 1, y: cy };
  const playerHex = { x: cx, y: cy + 1 };
  const escapeHex = { x: 0, y: cy };

  const compSlots = [
    { x: cx + 1, y: cy },
    { x: cx + 1, y: cy + 1 },
    { x: cx - 1, y: cy + 1 },
    { x: cx, y: cy - 1 }
  ];
  const livingComps = (store.character?.companions || []).filter((cm) => cm && cm.hp > 0);
  const campCompanions = livingComps.map((cm, idx) => {
    const slot = compSlots[idx % compSlots.length];
    return {
      id: `camp_ally_${idx}`,
      name: cm.name,
      role: cm.role || "melee",
      hp: cm.hp,
      maxHp: cm.maxHp || cm.hp,
      x: slot.x,
      y: slot.y
    };
  });

  const reserved = new Set([
    tKey(fireHex.x, fireHex.y),
    tKey(tentHex.x, tentHex.y),
    tKey(playerHex.x, playerHex.y),
    tKey(escapeHex.x, escapeHex.y),
    ...campCompanions.map((a) => tKey(a.x, a.y))
  ]);

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const k = tKey(x, y);
      const d = distDet(fireHex, { x, y });
      if (reserved.has(k) || d <= 2) {
        terrain[k] = "neutral";
        continue;
      }
      const isEdge = x === 0 || x === cols - 1 || y === 0 || y === rows - 1;
      const r = Math.random();
      if (isEdge && distDet(escapeHex, { x, y }) > 1 && r < 0.28) {
        terrain[k] = "blocking";
      } else if (d >= 3 && r < 0.22) {
        terrain[k] = "cover";
      } else if (d >= 3 && r < 0.30) {
        terrain[k] = "high";
      } else {
        terrain[k] = "neutral";
      }
    }
  }

  viewState.mode = "explore";
  viewState.inDetailMap = false;
  viewState.isCampScene = true;
  viewState.campResting = true;
  viewState.cols = cols;
  viewState.rows = rows;
  viewState.biomeKey = info.kind || "forest";
  viewState.biomeName = info.style?.name || "Wilds";
  viewState.submapKey = `camp:${pos.q},${pos.r}`;
  viewState.submapTitle = `${info.name || "Wilderness"} Camp`;
  viewState.submapTemplate = "camp";
  viewState.submapLevel = 1;
  viewState.terrain = terrain;
  viewState.player = playerHex;
  viewState.escapeHex = escapeHex;
  viewState.stairsHex = null;
  viewState.pois = [];
  viewState.fogEnabled = false;
  viewState.explored = new Set();
  viewState.visible = new Set();
  viewState.pan = { x: 0, y: 0 };
  viewState.campData = {
    fireHex,
    tentHex,
    companions: campCompanions,
    startedAt: performance.now(),
    healed: false
  };
  updateCameraTarget(true);
}

export function buildHomeBaseScene(pos, hb) {
  const info = getOverworldHexInfo(pos.q, pos.r);
  const cols = 13, rows = 9;
  const cx = 6, cy = 4;
  const terrain = {};

  const fireHex = { x: cx, y: cy };
  const tentHex = { x: cx - 1, y: cy };
  const chestHex = { x: cx - 1, y: cy - 1 };
  const playerHex = { x: cx, y: cy + 1 };
  const escapeHex = { x: 0, y: cy };

  const compSlots = [
    { x: cx + 1, y: cy },
    { x: cx + 1, y: cy + 1 },
    { x: cx - 1, y: cy + 1 },
    { x: cx, y: cy - 1 },
    { x: cx + 2, y: cy },
    { x: cx + 1, y: cy - 1 },
  ];
  const activeComps = (store.character?.companions || []).filter((cm) => cm && cm.hp > 0);
  const garrisonComps = (hb?.garrison || []).filter((cm) => cm);
  const allComps = [...activeComps, ...garrisonComps];
  const campCompanions = allComps.map((cm, idx) => {
    const slot = compSlots[idx % compSlots.length];
    return {
      id: `hb_ally_${idx}`,
      name: cm.name,
      role: cm.role || "melee",
      hp: cm.hp > 0 ? cm.hp : (cm.maxHp || 10),
      maxHp: cm.maxHp || cm.hp || 10,
      x: slot.x,
      y: slot.y
    };
  });

  const reserved = new Set([
    tKey(fireHex.x, fireHex.y),
    tKey(tentHex.x, tentHex.y),
    tKey(chestHex.x, chestHex.y),
    tKey(playerHex.x, playerHex.y),
    tKey(escapeHex.x, escapeHex.y),
    ...campCompanions.map((a) => tKey(a.x, a.y))
  ]);

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const k = tKey(x, y);
      const d = distDet(fireHex, { x, y });
      if (reserved.has(k) || d <= 2) {
        terrain[k] = "neutral";
        continue;
      }
      const isEdge = x === 0 || x === cols - 1 || y === 0 || y === rows - 1;
      const r = Math.random();
      if (isEdge && distDet(escapeHex, { x, y }) > 1 && r < 0.25) {
        terrain[k] = "blocking";
      } else if (d >= 3 && r < 0.18) {
        terrain[k] = "cover";
      } else {
        terrain[k] = "neutral";
      }
    }
  }

  viewState.mode = "explore";
  viewState.inDetailMap = false;
  viewState.isCampScene = true;
  viewState.campResting = false;
  viewState.cols = cols;
  viewState.rows = rows;
  viewState.biomeKey = info.kind || "forest";
  viewState.biomeName = info.style?.name || "Wilds";
  viewState.submapKey = `homebase:${pos.q},${pos.r}`;
  viewState.submapTitle = hb?.name || "Home Settlement";
  viewState.submapTemplate = "homebase";
  viewState.submapLevel = 1;
  viewState.terrain = terrain;
  viewState.player = playerHex;
  viewState.escapeHex = escapeHex;
  viewState.stairsHex = null;
  viewState.pois = [];
  viewState.fogEnabled = false;
  viewState.explored = new Set();
  viewState.visible = new Set();
  viewState.pan = { x: 0, y: 0 };
  viewState.campData = {
    isHomeBase: true,
    tier: Math.max(1, Math.min(3, Number(hb?.tier) || 1)),
    name: hb?.name || "Home Settlement",
    fireHex,
    tentHex,
    chestHex,
    companions: campCompanions,
    startedAt: performance.now(),
    healed: false
  };
  updateCameraTarget(true);
}

export function pickCampAmbushEnemies(biomeKey) {
  const b = String(biomeKey || "").toLowerCase();
  if (/bog|mire|marsh|swamp/.test(b)) {
    return [
      { name: "Mire Stalker", hp: 9, atk: 2, dmg: 3, range: 1, role: "stalker" },
      { name: "Bog Hound", hp: 7, atk: 2, dmg: 3, range: 1, role: "beast" }
    ];
  }
  if (/mtn|mountain|high|ridge|crag/.test(b)) {
    return [
      { name: "Ridge Raider", hp: 10, atk: 2, dmg: 4, range: 1, role: "melee" },
      { name: "Crag Scout", hp: 7, atk: 2, dmg: 3, range: 3, role: "archer" }
    ];
  }
  return [
    { name: "Timber Wolf", hp: 8, atk: 2, dmg: 3, range: 1, role: "beast" },
    { name: "Night Bandit", hp: 9, atk: 2, dmg: 3, range: 1, role: "melee" }
  ];
}

export function drawCampgroundOverlay(ctx, w, h, camX, camY, isCombat) {
  const cd = viewState.campData;
  if (!cd) return;
  const now = performance.now();
  const flicker = 0.88 + 0.12 * Math.sin(now * 0.011) + 0.06 * Math.cos(now * 0.023);

  const fp = detHexToPx(cd.fireHex.x, cd.fireHex.y);
  const fsx = w / 2 + (fp.x - camX);
  const fsy = h / 2 + (fp.y - camY);

  // 1. Clearing mood + warm flickering firelight radial glow
  ctx.save();
  const glowColor = cd.isHomeBase ? `rgba(251, 191, 36, ${(0.24 * flicker).toFixed(3)})` : `rgba(251, 146, 60, ${(0.20 * flicker).toFixed(3)})`;
  const midColor = cd.isHomeBase ? `rgba(16, 185, 129, ${(0.06 * flicker).toFixed(3)})` : `rgba(234, 88, 12, ${(0.08 * flicker).toFixed(3)})`;
  const nightGrad = ctx.createRadialGradient(fsx, fsy, DETAIL_R * 1.4, fsx, fsy, Math.max(w, h) * 0.6);
  nightGrad.addColorStop(0, glowColor);
  nightGrad.addColorStop(0.32, midColor);
  nightGrad.addColorStop(0.68, cd.isHomeBase ? "rgba(12, 22, 30, 0.24)" : "rgba(10, 15, 32, 0.36)");
  nightGrad.addColorStop(1, cd.isHomeBase ? "rgba(6, 12, 18, 0.52)" : "rgba(4, 7, 18, 0.68)");
  ctx.fillStyle = nightGrad;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // 2. Pitched Canvas Tent (camp) OR Tiered Home Settlement Cabin/Homestead/Keep
  const tp = detHexToPx(cd.tentHex.x, cd.tentHex.y);
  const tsx = w / 2 + (tp.x - camX);
  const tsy = h / 2 + (tp.y - camY);
  ctx.save();
  ctx.translate(tsx, tsy);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (cd.isHomeBase) {
    const hbTier = Math.max(1, Math.min(3, Number(cd.tier) || 1));
    ctx.strokeStyle = "#1c1917";
    ctx.lineWidth = 2;
    if (hbTier >= 3) {
      // Tier 3 Stronghold Keep
      ctx.fillStyle = "#cbd5e1";
      ctx.fillRect(-20, -8, 40, 26);
      ctx.strokeRect(-20, -8, 40, 26);
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(-26, -18, 10, 36);
      ctx.strokeRect(-26, -18, 10, 36);
      ctx.fillRect(16, -18, 10, 36);
      ctx.strokeRect(16, -18, 10, 36);
      ctx.fillStyle = "#065f46";
      ctx.beginPath();
      ctx.moveTo(-16, -8); ctx.lineTo(0, -28); ctx.lineTo(16, -8);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#facc15";
      ctx.fillRect(-3, -24, 6, 5);
      ctx.fillStyle = "#fbbf24";
      ctx.fillRect(-6, 5, 12, 13);
      ctx.strokeRect(-6, 5, 12, 13);
    } else if (hbTier === 2) {
      // Tier 2 Timber Homestead
      ctx.fillStyle = "#f5ebd6";
      ctx.fillRect(-20, -5, 40, 23);
      ctx.strokeRect(-20, -5, 40, 23);
      ctx.fillStyle = "#94a3b8";
      ctx.fillRect(9, -22, 6, 12);
      ctx.strokeRect(9, -22, 6, 12);
      ctx.fillStyle = "#047857";
      ctx.beginPath();
      ctx.moveTo(-24, -5); ctx.lineTo(0, -24); ctx.lineTo(24, -5);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#451a03";
      ctx.fillRect(-5, 6, 10, 12);
      ctx.fillStyle = "#fde047";
      ctx.fillRect(-15, 0, 6, 6);
      ctx.fillRect(9, 0, 6, 6);
    } else {
      // Tier 1 Frontier Cabin
      ctx.fillStyle = "#b45309";
      ctx.fillRect(-16, -3, 32, 20);
      ctx.strokeRect(-16, -3, 32, 20);
      ctx.fillStyle = "#065f46";
      ctx.beginPath();
      ctx.moveTo(-20, -3); ctx.lineTo(0, -19); ctx.lineTo(20, -3);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#451a03";
      ctx.fillRect(-4, 6, 8, 11);
      ctx.fillStyle = "#fde047";
      ctx.fillRect(-12, 1, 5, 5);
      ctx.fillRect(7, 1, 5, 5);
    }
  } else {
    ctx.fillStyle = "#fef3c7";
    ctx.strokeStyle = "#1c1917";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-18, 12);
    ctx.lineTo(0, -15);
    ctx.lineTo(18, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#451a03";
    ctx.beginPath();
    ctx.moveTo(-6, 12);
    ctx.lineTo(0, -1);
    ctx.lineTo(6, 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#d6d3d1";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-18, 12); ctx.lineTo(-22, 15);
    ctx.moveTo(18, 12); ctx.lineTo(22, 15);
    ctx.stroke();
  }
  ctx.restore();

  // 2b. Wooden Storage Chest (+ Iron Strongbox at Tier 2+) for Home Base
  if (cd.isHomeBase && cd.chestHex) {
    const chp = detHexToPx(cd.chestHex.x, cd.chestHex.y);
    const chx = w / 2 + (chp.x - camX);
    const chy = h / 2 + (chp.y - camY);
    ctx.save();
    ctx.translate(chx, chy);
    ctx.fillStyle = "#78350f";
    ctx.strokeStyle = "#1c1917";
    ctx.lineWidth = 1.8;
    ctx.fillRect(-12, -5, 24, 15);
    ctx.strokeRect(-12, -5, 24, 15);
    ctx.fillStyle = "#92400e";
    ctx.fillRect(-13, -10, 26, 6);
    ctx.strokeRect(-13, -10, 26, 6);
    ctx.fillStyle = "#facc15";
    ctx.fillRect(-2.5, -5, 5, 6);
    if ((Number(cd.tier) || 1) >= 2) {
      // Iron strongbox beside wooden chest
      ctx.fillStyle = "#475569";
      ctx.fillRect(10, 0, 11, 10);
      ctx.strokeRect(10, 0, 11, 10);
      ctx.fillStyle = "#34d399";
      ctx.fillRect(14.5, 3.5, 2.5, 3);
    }
    ctx.restore();
  }

  // 3. Animated Flickering Campfire on fireHex
  ctx.save();
  ctx.translate(fsx, fsy);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.fillStyle = "#57534e";
  ctx.strokeStyle = "#1c1917";
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 13, Math.sin(a) * 9 + 4, 3.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.strokeStyle = "#78350f";
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(-10, 8); ctx.lineTo(10, 1);
  ctx.moveTo(-10, 1); ctx.lineTo(10, 8);
  ctx.stroke();
  const sway = Math.sin(now * 0.014) * 2.2;
  const fH = 16 * flicker;
  ctx.fillStyle = "#ea580c";
  ctx.beginPath();
  ctx.moveTo(-9, 5);
  ctx.quadraticCurveTo(-10, -5, sway, -fH);
  ctx.quadraticCurveTo(10, -5, 9, 5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#fde047";
  ctx.beginPath();
  ctx.moveTo(-4.5, 4);
  ctx.quadraticCurveTo(-5, -3, sway * 0.6, -fH * 0.62);
  ctx.quadraticCurveTo(5, -3, 4.5, 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#fef08a";
  for (let i = 0; i < 3; i++) {
    const phase = ((now * 0.0012 + i * 0.37) % 1);
    const ex = Math.sin(now * 0.005 + i * 2.1) * 7;
    const ey = -4 - phase * 22;
    ctx.globalAlpha = 1 - phase;
    ctx.beginPath();
    ctx.arc(ex, ey, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 3b. Tethered horse beside camp when pitched while mounted
  if (!isCombat && cd.hasHorse && cd.horseHex) {
    const hp = detHexToPx(cd.horseHex.x, cd.horseHex.y);
    const hsx = w / 2 + (hp.x - camX);
    const hsy = h / 2 + (hp.y - camY);
    const INK = "#1c1917";
    ctx.save();
    ctx.translate(hsx, hsy);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.fillStyle = "rgba(0, 0, 0, 0.34)";
    ctx.beginPath();
    ctx.ellipse(0, 12.5, 13, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#291a10";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.quadraticCurveTo(-16, 3, -14.5, 9.5);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-7.5, 4); ctx.lineTo(-9.5, 12.5);
    ctx.moveTo(-3.5, 4.5); ctx.lineTo(-3, 12.5);
    ctx.moveTo(3.5, 4.5); ctx.lineTo(2.5, 12.5);
    ctx.moveTo(7.5, 4); ctx.lineTo(10, 12);
    ctx.stroke();
    ctx.fillStyle = "#7c3f16";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(-0.5, 1.5, 10, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(4.5, -0.5);
    ctx.lineTo(8.5, -10);
    ctx.lineTo(10.5, -13);
    ctx.lineTo(11.5, -9.5);
    ctx.lineTo(16, -6.5);
    ctx.lineTo(13.8, -3.8);
    ctx.lineTo(9.5, -5);
    ctx.lineTo(8, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#eab308";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.fillRect(-5, -4, 7.5, 6);
    ctx.strokeRect(-5, -4, 7.5, 6);
    ctx.restore();
  }

  // 4. Companions seated around the fire during the peaceful rest cutscene
  if (!isCombat && Array.isArray(cd.companions)) {
    for (const comp of cd.companions) {
      const cp = detHexToPx(comp.x, comp.y);
      const csx = w / 2 + (cp.x - camX);
      const csy = h / 2 + (cp.y - camY);
      if (typeof drawCombatUnitToken === "function") {
        drawCombatUnitToken(ctx, csx, csy, comp, true);
      } else {
        ctx.save();
        ctx.beginPath();
        ctx.arc(csx, csy, 15, 0, Math.PI * 2);
        ctx.fillStyle = "#172554";
        ctx.fill();
        ctx.fillStyle = "#e0f2fe";
        ctx.font = "700 9px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(comp.name.slice(0, 7), csx, csy);
        ctx.restore();
      }
    }
  }

  // 5. Rest status pill during the 3-second camp cutscene
  if (!isCombat && viewState.campResting) {
    const label = cd.healed ? "⛺ Rested & Restored — Returning to Overworld..." : "⛺ Resting by the campfire...";
    ctx.save();
    ctx.font = "700 13px system-ui, sans-serif";
    const tw = ctx.measureText(label).width;
    const bw = tw + 28, bh = 32;
    const bx = (w - bw) / 2, by = 72;
    ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 16);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fef3c7";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, w / 2, by + bh / 2);
    ctx.restore();
  }
}
