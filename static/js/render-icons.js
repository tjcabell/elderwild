// ============================================================================
// Elderwild Canvas 2D Icon, Token, and Figurine Renderers
// Extracted from app.js to keep UI/gameplay orchestration modular.
// ============================================================================
import { store } from "./state.js";
import { DETAIL_R } from "./world.js";

export const LANDMARK_META = {
  town:   { label: "Town",        ring: "#f59e0b", bg: "#291d0e", fg: "#fef3c7" },
  castle: { label: "Castle",      ring: "#94a3b8", bg: "#1e293b", fg: "#f1f5f9" },
  cave:   { label: "Cave",        ring: "#a1a1aa", bg: "#18181b", fg: "#e4e4e7" },
  altar:  { label: "Altar",       ring: "#c084fc", bg: "#24113a", fg: "#f3e8ff" },
  ruin:   { label: "Ruins",       ring: "#d6d3d1", bg: "#262320", fg: "#e7e5e4" },
  tower:  { label: "Watchtower",  ring: "#fbbf24", bg: "#1f2430", fg: "#fef08a" },
  camp:   { label: "Camp",        ring: "#fb923c", bg: "#2a1a10", fg: "#ffedd5" },
  dock:   { label: "Crossing",    ring: "#38bdf8", bg: "#0f2438", fg: "#e0f2fe" },
  grove:     { label: "Sacred Site", ring: "#34d399", bg: "#0d261e", fg: "#d1fae5" },
  home_base: { label: "Home Base",   ring: "#10b981", bg: "#062c22", fg: "#d1fae5" }
};

export function classifyLandmarkCategory(info) {
  const k = String(info?.kind || info?.node?.kind || "").toLowerCase();
  const n = String(info?.name || info?.node?.name || "").toLowerCase();
  if (k === "home_base") return "home_base";
  if (k === "altar" || k === "shrine" || /\b(altar|shrine|temple|chapel|sanctuary)\b/.test(n)) return "altar";
  if (k === "tower" || /\b(watchtower|watch|tower|spire|beacon)\b/.test(n)) return "tower";
  if (k === "cave" || k === "delve" || /\b(cave|cavern|grotto|mine|barrow|crypt|vault|hollow|delve)\b/.test(n)) return "cave";
  if (k === "camp" || /\b(camp|outpost|encampment)\b/.test(n)) return "camp";
  if (k === "dock" || /\b(dock|port|harbor|ferry|crossing|bridge)\b/.test(n)) return "dock";
  if (k === "grove" || /\b(cairn|waystone|grove|circle|monolith|standing\s+stone)\b/.test(n)) return "grove";
  if (k === "castle" || /\b(castle|keep|fort|citadel|hold|crag)\b/.test(n)) return "castle";
  if (k === "town" || /\b(vale|stead|village|hamlet|town|haven|burg)\b/.test(n)) return "town";
  return "ruin";
}

export function drawLandmarkIcon(ctx, x, y, category, tier = 1) {
  const cat = String(category || "ruin").toLowerCase();
  const t = Math.max(1, Math.min(3, Number(tier) || 1));
  const ink = "#1c1917";

  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Soft parchment halo so borderless landmarks pop cleanly on sepia terrain
  ctx.shadowColor = cat === "home_base" ? "rgba(52, 211, 153, 0.85)" : "rgba(254, 249, 195, 0.9)";
  ctx.shadowBlur = cat === "home_base" ? 7 : 4.5;

  if (cat === "home_base") {
    // --- HOME BASE / SETTLEMENT: Tiered Emerald-Gold Flagged Base ---
    if (t >= 3) {
      // Tier 3: Warden's Stronghold — twin crenellated turrets, golden crest, glowing hearth arch
      ctx.fillStyle = "#cbd5e1";
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.8;
      ctx.fillRect(-15, -6, 30, 22);
      ctx.strokeRect(-15, -6, 30, 22);

      // Left & right turrets
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(-21, -14, 9, 30);
      ctx.strokeRect(-21, -14, 9, 30);
      ctx.fillRect(12, -14, 9, 30);
      ctx.strokeRect(12, -14, 9, 30);

      // Center keep & peaked golden-emerald roof
      ctx.fillStyle = "#f1f5f9";
      ctx.fillRect(-8, -16, 16, 12);
      ctx.strokeRect(-8, -16, 16, 12);
      ctx.fillStyle = "#065f46";
      ctx.beginPath();
      ctx.moveTo(-11, -16); ctx.lineTo(0, -25); ctx.lineTo(11, -16);
      ctx.closePath(); ctx.fill(); ctx.stroke();

      // Golden crest trim & glowing hearth gate
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#facc15";
      ctx.fillRect(-2, -23, 4, 4);
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.moveTo(-6, 16); ctx.lineTo(-6, 5); ctx.quadraticCurveTo(0, -1, 6, 5); ctx.lineTo(6, 16);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#fbbf24";
      ctx.beginPath();
      ctx.arc(0, 11, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Fluttering emerald-gold banner
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-16.5, -14); ctx.lineTo(-16.5, -26); ctx.stroke();
      ctx.fillStyle = "#10b981";
      ctx.beginPath();
      ctx.moveTo(-16.5, -26); ctx.lineTo(-6, -22.5); ctx.lineTo(-16.5, -19);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (t === 2) {
      // Tier 2: Timber Homestead — larger hall, stone chimney, porch, golden windows
      ctx.fillStyle = "#f5ebd6";
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.8;
      ctx.fillRect(-15, -3, 30, 19);
      ctx.strokeRect(-15, -3, 30, 19);

      // Stone chimney
      ctx.fillStyle = "#94a3b8";
      ctx.fillRect(6, -18, 5, 11);
      ctx.strokeRect(6, -18, 5, 11);

      // Steep emerald-trimmed timber roof
      ctx.fillStyle = "#047857";
      ctx.beginPath();
      ctx.moveTo(-18, -3); ctx.lineTo(0, -19); ctx.lineTo(18, -3);
      ctx.closePath(); ctx.fill(); ctx.stroke();

      // Porch overhang
      ctx.fillStyle = "#92400e";
      ctx.fillRect(-9, 6, 18, 3);
      ctx.strokeRect(-9, 6, 18, 3);

      ctx.shadowBlur = 0;
      ctx.fillStyle = "#451a03";
      ctx.fillRect(-3.5, 9, 7, 7);
      ctx.fillStyle = "#fde047";
      ctx.fillRect(-11.5, 0.5, 4.5, 4.5);
      ctx.fillRect(7, 0.5, 4.5, 4.5);

      // Emerald-gold pennant
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-12, -11); ctx.lineTo(-12, -23); ctx.stroke();
      ctx.fillStyle = "#10b981";
      ctx.beginPath();
      ctx.moveTo(-12, -23); ctx.lineTo(-2, -19.5); ctx.lineTo(-12, -16);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else {
      // Tier 1: Frontier Outpost — timber palisade cabin + hearth glow + emerald flag
      ctx.fillStyle = "#78350f";
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.6;
      for (const px of [-17, -13, 13, 17]) {
        ctx.fillRect(px - 2, 3, 4, 13);
        ctx.strokeRect(px - 2, 3, 4, 13);
      }

      // Log cabin body
      ctx.fillStyle = "#b45309";
      ctx.lineWidth = 1.8;
      ctx.fillRect(-11, -2, 22, 18);
      ctx.strokeRect(-11, -2, 22, 18);

      // Emerald-tinted roof
      ctx.fillStyle = "#065f46";
      ctx.beginPath();
      ctx.moveTo(-14, -2); ctx.lineTo(0, -14); ctx.lineTo(14, -2);
      ctx.closePath(); ctx.fill(); ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.fillStyle = "#451a03";
      ctx.fillRect(-3.5, 7, 7, 9);
      ctx.fillStyle = "#fde047";
      ctx.fillRect(-8.5, 1, 4, 4);
      ctx.fillRect(4.5, 1, 4, 4);

      // Emerald-gold banner
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(0, -24); ctx.stroke();
      ctx.fillStyle = "#34d399";
      ctx.beginPath();
      ctx.moveTo(0, -24); ctx.lineTo(9, -21); ctx.lineTo(0, -18);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  } else if (cat === "town" || cat === "village" || cat === "city") {
    // --- TOWN / SETTLEMENT: Clustered pitched-roof cottages with warm windows ---
    // Back left cottage
    ctx.fillStyle = "#e7dcc8";
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;
    ctx.fillRect(-20, -2, 13, 14);
    ctx.strokeRect(-20, -2, 13, 14);
    ctx.fillStyle = "#9a3412";
    ctx.beginPath();
    ctx.moveTo(-22, -2); ctx.lineTo(-13.5, -12); ctx.lineTo(-5, -2);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Back right cottage
    ctx.fillStyle = "#dfd3bd";
    ctx.fillRect(6, -1, 14, 13);
    ctx.strokeRect(6, -1, 14, 13);
    ctx.fillStyle = "#7c2d12";
    ctx.beginPath();
    ctx.moveTo(4, -1); ctx.lineTo(13, -11); ctx.lineTo(22, -1);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Center guildhall / main cottage (foreground)
    ctx.fillStyle = "#f5ebd6";
    ctx.fillRect(-10, -4, 20, 19);
    ctx.strokeRect(-10, -4, 20, 19);
    // Chimney
    ctx.fillStyle = "#78716c";
    ctx.fillRect(4, -17, 4.5, 9);
    ctx.strokeRect(4, -17, 4.5, 9);
    // Main pitched roof
    ctx.fillStyle = "#b45309";
    ctx.beginPath();
    ctx.moveTo(-13, -4); ctx.lineTo(0, -18); ctx.lineTo(13, -4);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Warm lit windows & door
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#451a03";
    ctx.fillRect(-3, 7, 6, 8);
    ctx.fillStyle = "#fde047";
    ctx.fillRect(-7.5, 0, 4, 4);
    ctx.fillRect(3.5, 0, 4, 4);
    ctx.fillRect(-16.5, 2, 3.5, 3.5);
    ctx.fillRect(11.5, 3, 3.5, 3.5);
  } else if (cat === "castle" || cat === "royal_castle") {
    // --- CASTLE / KEEP: Twin crenellated turrets, arched portcullis & banners ---
    ctx.fillStyle = "#a8a29e";
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;

    // Main curtain wall
    ctx.fillRect(-14, -6, 28, 22);
    ctx.strokeRect(-14, -6, 28, 22);

    // Left & right flanking towers
    ctx.fillStyle = "#d6d3d1";
    ctx.fillRect(-21, -13, 10, 29);
    ctx.strokeRect(-21, -13, 10, 29);
    ctx.fillRect(11, -13, 10, 29);
    ctx.strokeRect(11, -13, 10, 29);

    // Center tall keep
    ctx.fillRect(-7, -18, 14, 14);
    ctx.strokeRect(-7, -18, 14, 14);

    // Battlements / merlons
    ctx.fillStyle = "#e7e5e4";
    const merlons = [[-21, -17, 3.5], [-14.5, -17, 3.5], [11, -17, 3.5], [17.5, -17, 3.5], [-7, -22, 4], [-1.5, -22, 3], [3, -22, 4]];
    for (const [mx, my, mw] of merlons) {
      ctx.fillRect(mx, my, mw, 4);
      ctx.strokeRect(mx, my, mw, 4);
    }

    // Fluttering crimson banners
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#dc2626";
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -22); ctx.lineTo(0, -27); ctx.lineTo(8, -25); ctx.lineTo(0, -23);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Arched portcullis gate
    ctx.fillStyle = "#292524";
    ctx.beginPath();
    ctx.moveTo(-5.5, 16);
    ctx.lineTo(-5.5, 5);
    ctx.arc(0, 5, 5.5, Math.PI, 0);
    ctx.lineTo(5.5, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tower arrow slits
    ctx.fillStyle = "#1c1917";
    ctx.fillRect(-17, -6, 2, 6);
    ctx.fillRect(15, -6, 2, 6);
  } else if (cat === "tower" || cat === "watchtower") {
    // --- WATCHTOWER: Tapered stone spire with battlements & beacon flame ---
    ctx.fillStyle = "#cbd5e1";
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-11, 18);
    ctx.lineTo(-7, -11);
    ctx.lineTo(7, -11);
    ctx.lineTo(11, 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Parapet crown
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(-10, -16, 20, 6);
    ctx.strokeRect(-10, -16, 20, 6);
    ctx.fillRect(-10, -20, 5, 4); ctx.strokeRect(-10, -20, 5, 4);
    ctx.fillRect(-2.5, -20, 5, 4); ctx.strokeRect(-2.5, -20, 5, 4);
    ctx.fillRect(5, -20, 5, 4); ctx.strokeRect(5, -20, 5, 4);

    // Beacon flame on top
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.moveTo(-4, -20);
    ctx.quadraticCurveTo(-5, -26, 0, -29);
    ctx.quadraticCurveTo(5, -26, 4, -20);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#fef08a";
    ctx.beginPath();
    ctx.arc(0, -23, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Slit window & door
    ctx.fillStyle = "#1c1917";
    ctx.fillRect(-1.5, -5, 3, 6);
    ctx.beginPath();
    ctx.arc(0, 11, 3.5, Math.PI, 0);
    ctx.lineTo(3.5, 18); ctx.lineTo(-3.5, 18); ctx.closePath();
    ctx.fill();
  } else if (cat === "cave" || cat === "delve") {
    // --- CAVE / DELVE: Craggy stone arch with dark cavern mouth ---
    ctx.fillStyle = "#78716c";
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-22, 15);
    ctx.lineTo(-19, -2);
    ctx.lineTo(-10, -14);
    ctx.lineTo(1, -18);
    ctx.lineTo(12, -13);
    ctx.lineTo(20, -1);
    ctx.lineTo(22, 15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Ridge shading lines
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#44403c";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-10, -14); ctx.lineTo(-7, -4);
    ctx.moveTo(1, -18); ctx.lineTo(4, -7);
    ctx.moveTo(12, -13); ctx.lineTo(11, -3);
    ctx.stroke();

    // Dark cavern opening
    ctx.fillStyle = "#0c0a09";
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-11, 15);
    ctx.lineTo(-10, 2);
    ctx.quadraticCurveTo(0, -10, 10, 2);
    ctx.lineTo(11, 15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hanging stalactite teeth
    ctx.fillStyle = "#a8a29e";
    ctx.beginPath();
    ctx.moveTo(-6, -1); ctx.lineTo(-4, 5); ctx.lineTo(-2, -2);
    ctx.moveTo(1, -3);  ctx.lineTo(3, 4);  ctx.lineTo(5, -1);
    ctx.fill();
  } else if (cat === "altar" || cat === "shrine" || cat === "sacred") {
    // --- ALTAR / SHRINE: Stepped stone pedestal with glowing arcane flame ---
    ctx.fillStyle = "#d6d3d1";
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.9;
    // Lower & upper plinth steps
    ctx.fillRect(-18, 9, 36, 7); ctx.strokeRect(-18, 9, 36, 7);
    ctx.fillRect(-12, -2, 24, 11); ctx.strokeRect(-12, -2, 24, 11);
    // Tabletop slab
    ctx.fillStyle = "#e7e5e4";
    ctx.fillRect(-15, -6, 30, 5); ctx.strokeRect(-15, -6, 30, 5);

    // Glowing arcane flame above altar
    ctx.shadowColor = "rgba(168, 85, 247, 0.75)";
    ctx.shadowBlur = 7;
    ctx.fillStyle = "#9333ea";
    ctx.beginPath();
    ctx.moveTo(-7, -7);
    ctx.quadraticCurveTo(-9, -18, 0, -25);
    ctx.quadraticCurveTo(9, -18, 7, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.fillStyle = "#fef08a";
    ctx.beginPath();
    ctx.moveTo(-3.2, -8);
    ctx.quadraticCurveTo(-4, -15, 0, -19);
    ctx.quadraticCurveTo(4, -15, 3.2, -8);
    ctx.closePath();
    ctx.fill();

    // Carved glyph on front face
    ctx.strokeStyle = "#7c3aed";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0, 7);
    ctx.moveTo(-3.5, 3.5); ctx.lineTo(3.5, 3.5);
    ctx.stroke();
  } else if (cat === "abbey") {
    // --- ABBEY: Cloistered stone hall with pointed spire ---
    ctx.fillStyle = "#e7e5e4";
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;
    ctx.fillRect(-16, -2, 32, 17);
    ctx.strokeRect(-16, -2, 32, 17);
    // Central chapel gable & spire
    ctx.beginPath();
    ctx.moveTo(-9, -2); ctx.lineTo(0, -22); ctx.lineTo(9, -2);
    ctx.closePath();
    ctx.fillStyle = "#64748b";
    ctx.fill(); ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.arc(0, 5, 4, Math.PI, 0);
    ctx.lineTo(4, 15); ctx.lineTo(-4, 15); ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else if (cat === "camp") {
    // --- CAMP: Peaked canvas tent + crackling campfire ---
    // Tent
    ctx.fillStyle = "#fef3c7";
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-21, 14);
    ctx.lineTo(-7, -15);
    ctx.lineTo(8, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tent doorway flap
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#451a03";
    ctx.beginPath();
    ctx.moveTo(-11, 14);
    ctx.lineTo(-7, 1);
    ctx.lineTo(-2, 14);
    ctx.closePath();
    ctx.fill();

    // Small pennant atop tent pole
    ctx.fillStyle = "#dc2626";
    ctx.beginPath();
    ctx.moveTo(-7, -15); ctx.lineTo(-7, -21); ctx.lineTo(0, -18.5); ctx.lineTo(-7, -16);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Campfire logs & flame on right
    ctx.strokeStyle = "#78350f";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(9, 15); ctx.lineTo(20, 11);
    ctx.moveTo(9, 11); ctx.lineTo(20, 15);
    ctx.stroke();

    ctx.fillStyle = "#ea580c";
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(10.5, 12);
    ctx.quadraticCurveTo(9.5, 3, 14.5, -1);
    ctx.quadraticCurveTo(19.5, 3, 18.5, 12);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    ctx.fillStyle = "#fde047";
    ctx.beginPath();
    ctx.arc(14.5, 8, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (cat === "dock" || cat === "toll") {
    // --- DOCK / CROSSING: Timber pier & mooring posts over water ripples ---
    // Water ripples
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#0284c7";
    ctx.lineWidth = 2.4;
    for (const wy of [8, 14]) {
      ctx.beginPath();
      ctx.moveTo(-21, wy);
      ctx.quadraticCurveTo(-10, wy - 3, 0, wy);
      ctx.quadraticCurveTo(10, wy + 3, 21, wy);
      ctx.stroke();
    }

    // Timber pilings
    ctx.fillStyle = "#78350f";
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.7;
    for (const px of [-15, -2, 11]) {
      ctx.fillRect(px, -8, 4.5, 22);
      ctx.strokeRect(px, -8, 4.5, 22);
    }

    // Horizontal timber deck planks
    ctx.fillStyle = "#b45309";
    ctx.fillRect(-20, -3, 40, 7);
    ctx.strokeRect(-20, -3, 40, 7);

    // Rope rail
    ctx.strokeStyle = "#fde68a";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-13, -7); ctx.quadraticCurveTo(-6, -3, 0, -7);
    ctx.quadraticCurveTo(6, -3, 13, -7);
    ctx.stroke();
  } else if (cat === "grove") {
    // --- SACRED GROVE / CAIRN: Three standing monoliths / waystones ---
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.9;
    // Left monolith
    ctx.fillStyle = "#94a3b8";
    ctx.beginPath();
    ctx.moveTo(-18, 15); ctx.lineTo(-16, -6); ctx.lineTo(-10, -10); ctx.lineTo(-8, 15);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Right monolith
    ctx.beginPath();
    ctx.moveTo(8, 15); ctx.lineTo(10, -8); ctx.lineTo(16, -5); ctx.lineTo(18, 15);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Tall center waystone
    ctx.fillStyle = "#cbd5e1";
    ctx.beginPath();
    ctx.moveTo(-7, 16); ctx.lineTo(-5, -18); ctx.lineTo(0, -23); ctx.lineTo(5, -17); ctx.lineTo(7, 16);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Glowing green rune spiral on center stone
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#16a34a";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -12); ctx.lineTo(0, 6);
    ctx.moveTo(-3.5, -5); ctx.lineTo(3.5, -5);
    ctx.moveTo(-2.5, 1); ctx.lineTo(2.5, 1);
    ctx.stroke();
  } else if (cat === "inn") {
    // --- ROADSIDE INN: Warm timber lodge with hanging signboard ---
    ctx.fillStyle = "#f5ebd6";
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;
    ctx.fillRect(-15, -3, 24, 18);
    ctx.strokeRect(-15, -3, 24, 18);
    ctx.fillStyle = "#92400e";
    ctx.beginPath();
    ctx.moveTo(-18, -3); ctx.lineTo(-3, -17); ctx.lineTo(12, -3);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Hanging signboard on right
    ctx.shadowBlur = 0;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(9, -1); ctx.lineTo(18, -1);
    ctx.stroke();
    ctx.fillStyle = "#eab308";
    ctx.fillRect(12, 1, 7, 7);
    ctx.strokeRect(12, 1, 7, 7);

    // Warm window
    ctx.fillStyle = "#fde047";
    ctx.fillRect(-10, 3, 5, 5);
    ctx.fillStyle = "#451a03";
    ctx.fillRect(-1, 6, 6, 9);
  } else {
    // --- RUINS (default): Fractured stone columns, broken lintel & rubble ---
    ctx.fillStyle = "#a8a29e";
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.9;

    // Base plinth
    ctx.fillRect(-20, 12, 40, 5);
    ctx.strokeRect(-20, 12, 40, 5);

    // Left tall broken pillar
    ctx.fillStyle = "#d6d3d1";
    ctx.beginPath();
    ctx.moveTo(-16, 12); ctx.lineTo(-16, -13); ctx.lineTo(-12, -16); ctx.lineTo(-8, -12); ctx.lineTo(-8, 12);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Middle snapped stump
    ctx.beginPath();
    ctx.moveTo(-3, 12); ctx.lineTo(-3, -1); ctx.lineTo(1, -4); ctx.lineTo(5, 0); ctx.lineTo(5, 12);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Right tall pillar
    ctx.beginPath();
    ctx.moveTo(9, 12); ctx.lineTo(9, -11); ctx.lineTo(17, -11); ctx.lineTo(17, 12);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Tilted broken lintel resting across right & gap
    ctx.fillStyle = "#bdb5a8";
    ctx.beginPath();
    ctx.moveTo(-17, -12);
    ctx.lineTo(0, -16);
    ctx.lineTo(1, -11);
    ctx.lineTo(-16, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Scattered rubble stones
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#78716c";
    ctx.fillRect(-1, 8, 5, 4); ctx.strokeRect(-1, 8, 5, 4);
    ctx.fillRect(18, 13, 4, 4); ctx.strokeRect(18, 13, 4, 4);
  }

  ctx.restore();
}

export const DETAIL_POI_META = {
  altar:     { label: "Altar",       verb: "Inspect", ring: "#c084fc", bg: "#24113a", fg: "#f3e8ff" },
  chest:     { label: "Chest",       verb: "Open",    ring: "#f59e0b", bg: "#2b1c0a", fg: "#fef3c7" },
  npc:       { label: "NPC",         verb: "Talk",    ring: "#38bdf8", bg: "#0f2238", fg: "#e0f2fe" },
  tavern:    { label: "Tavern",      verb: "Enter",   ring: "#f59e0b", bg: "#2d1d0c", fg: "#fef3c7" },
  smithy:    { label: "Smithy",      verb: "Enter",   ring: "#fb923c", bg: "#2a160c", fg: "#ffedd5" },
  herbalist: { label: "Herbalist",   verb: "Enter",   ring: "#4ade80", bg: "#0f291a", fg: "#dcfce7" },
    arcane:    { label: "Wand Shop",   verb: "Enter",   ring: "#c084fc", bg: "#1e1033", fg: "#f3e8ff" },
  market:    { label: "Market",      verb: "Browse",  ring: "#fde047", bg: "#2b250b", fg: "#fef9c3" },
  elder_hall:{ label: "Elder Hall",  verb: "Enter",   ring: "#eab308", bg: "#29200b", fg: "#fef08a" },
  stables:   { label: "Stables",     verb: "Enter",   ring: "#d97706", bg: "#2b1c0e", fg: "#fde68a" },
  building:  { label: "Building",    verb: "Enter",   ring: "#94a3b8", bg: "#1e293b", fg: "#f1f5f9" },
  exit:      { label: "Exit",        verb: "Leave",   ring: "#4ade80", bg: "#0f291a", fg: "#dcfce7" },
  stairs:    { label: "Stairs Down", verb: "Descend", ring: "#a78bfa", bg: "#1f1638", fg: "#ede9fe" },
  enemy:     { label: "Hostile",     verb: "Engage",  ring: "#ef4444", bg: "#2b0d11", fg: "#fecaca" }
};

export function classifyDetailPoi(poi) {
  const k = String(poi?.kind || "").toLowerCase();
  const n = String(poi?.name || "").toLowerCase();
  if (k === "enemy") return "enemy";
  if (k === "npc") return "npc";
  if (k === "shrine" || k === "altar" || /\b(altar|shrine|idol|statue|obelisk|wardstone|runestone|pedestal)\b/.test(n)) return "altar";
  if (k === "quest_sabotage" || k === "quest_chest" || k === "chest" || /\b(chest|crate|coffer|cache|strongbox|loot|stash|urn)\b/.test(n)) return "chest";
  if (/\b(elder\s*hall|elder's\s*hall|town\s*hall|council\s*hall|guildhall)\b/.test(n)) return "elder_hall";
  if (/\b(tavern|inn|pub|alehouse|hearth)\b/.test(n)) return "tavern";
  if (/\b(smithy?|forge|blacksmith|armory|anvil)\b/.test(n)) return "smithy";
  if (/\b(stables?|ostler|livery)\b/.test(n)) return "stables";
  if (/\b(wandwright|wand\s*shop|arcane|emporium|mage|solar)\b/.test(n)) return "arcane";
  if (/\b(herb|apothecar|alchem|healer|potion)\b/.test(n)) return "herbalist";
  if (/\b(market|shop|stall|merchant|trader|general|stable)\b/.test(n)) return "market";
  if (k === "building") return "building";
  return "altar";
}

export function isBossPoi(poi) {
  if (!poi) return false;
  const pName = String(poi.name || "").toLowerCase();
  if (pName === "sunken captain") return false;
  if (poi.isChapterBoss || poi.id === "poi_chapter_boss") return true;
  const gateBoss = String(store.chapterGate?.bossName || "").toLowerCase();
  if (gateBoss && pName.includes(gateBoss)) return true;
  if (poi.isBoss || /^delve_boss_|^quest_boss_|^enemy_boss_/i.test(String(poi.id || ""))) return true;
  return false;
}

export function drawBossPoiIcon(ctx, sx, sy) {
  const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.006);
  ctx.save();
  ctx.translate(sx, sy - 1);

  // Pulsing crimson-and-gold boss aura ring
  ctx.fillStyle = `rgba(185, 28, 28, ${(0.28 + pulse * 0.2).toFixed(2)})`;
  ctx.strokeStyle = `rgba(250, 204, 21, ${(0.72 + pulse * 0.28).toFixed(2)})`;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(0, 11.5, 16 + pulse * 1.8, 6.4 + pulse * 0.7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Larger, menacing armored boss silhouette
  ctx.scale(1.28, 1.28);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Heavy obsidian-crimson cape/cloak behind shoulders
  ctx.fillStyle = "#450a0a";
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-7.5, -2);
  ctx.lineTo(-9.5, 8.5);
  ctx.lineTo(9.5, 8.5);
  ctx.lineTo(7.5, -2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Legs
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-3.2, 6.5); ctx.lineTo(-4.2, 11);
  ctx.moveTo(3.2, 6.5);  ctx.lineTo(4.2, 11);
  ctx.stroke();

  // Broad armored torso with gold belt & pauldrons
  ctx.fillStyle = "#7f1d1d";
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-6.5, -2.5, 13, 9.5, 2.2);
  ctx.fill();
  ctx.stroke();

  // Gold shoulder pauldrons & belt trim
  ctx.fillStyle = "#eab308";
  ctx.fillRect(-7.4, -2.6, 3.4, 3.2);
  ctx.fillRect(4.0, -2.6, 3.4, 3.2);
  ctx.fillRect(-6.2, 3.6, 12.4, 1.6);

  // Dark iron war-helm with glowing red eyes
  ctx.fillStyle = "#1f2937";
  ctx.strokeStyle = "#09090b";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, -7.2, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#ef4444";
  ctx.fillRect(-2.4, -7.8, 1.6, 1.4);
  ctx.fillRect(0.8, -7.8, 1.6, 1.4);

  // Spiked gold war-crown atop the helm
  ctx.fillStyle = "#facc15";
  ctx.strokeStyle = "#450a0a";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-4.5, -10.8);
  ctx.lineTo(-5.8, -15.4);
  ctx.lineTo(-1.9, -12.8);
  ctx.lineTo(0, -16.8);
  ctx.lineTo(1.9, -12.8);
  ctx.lineTo(5.8, -15.4);
  ctx.lineTo(4.5, -10.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Left-hand iron shield with gold rim
  ctx.fillStyle = "#18181b";
  ctx.strokeStyle = "#facc15";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-9.5, -1.5);
  ctx.lineTo(-4.5, -1.5);
  ctx.lineTo(-4.5, 4.5);
  ctx.lineTo(-7.0, 7.2);
  ctx.lineTo(-9.5, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Right-hand heavy raised greatsword
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(6.8, 3.2);
  ctx.lineTo(11.8, -10.5);
  ctx.stroke();

  ctx.strokeStyle = "#f8fafc";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(7.2, 2.2);
  ctx.lineTo(11.8, -10.5);
  ctx.stroke();

  // Gold crossguard
  ctx.strokeStyle = "#facc15";
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(4.8, 1.5);
  ctx.lineTo(9.8, 3.2);
  ctx.stroke();

  ctx.restore();
}


export function drawDetailPoiIcon(ctx, x, y, category = "altar", poi = null) {
  if (category === "enemy" && typeof isBossPoi === "function" && isBossPoi(poi)) {
    drawBossPoiIcon(ctx, x, y);
    return;
  }
  const INK = "#1e1b18";
  const name = String(poi?.name || "").toLowerCase();
  const role = String(poi?.role || "").toLowerCase();

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.55, 1.55);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Soft ground shadow so borderless miniatures sit naturally on the floor tile
  ctx.fillStyle = "rgba(0, 0, 0, 0.36)";
  ctx.beginPath();
  ctx.ellipse(0, 10.5, 11.5, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();

  const drawHouseBase = (roofCol, wallCol, winCol = "#facc15") => {
    // Wall body
    ctx.fillStyle = wallCol;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.fillRect(-10, -2, 20, 12);
    ctx.strokeRect(-10, -2, 20, 12);
    // Pitched roof
    ctx.fillStyle = roofCol;
    ctx.beginPath();
    ctx.moveTo(-13, -1);
    ctx.lineTo(0, -13);
    ctx.lineTo(13, -1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Door
    ctx.fillStyle = "#452715";
    ctx.fillRect(-2.6, 3.5, 5.2, 6.5);
    ctx.strokeRect(-2.6, 3.5, 5.2, 6.5);
    // Glowing windows
    ctx.fillStyle = winCol;
    ctx.fillRect(-7.5, 1.5, 3.4, 3.4);
    ctx.fillRect(4.1, 1.5, 3.4, 3.4);
  };

  if (category === "tavern") {
    // Chimney
    ctx.fillStyle = "#6b7280";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.fillRect(5, -13, 4, 8);
    ctx.strokeRect(5, -13, 4, 8);
    drawHouseBase("#b45309", "#f5ebd6", "#fde047");
    // Hanging amber sign
    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(-13.5, 1, 4, 4.5);
    ctx.strokeRect(-13.5, 1, 4, 4.5);
  } else if (category === "smithy") {
    // Forge chimney + ember glow
    ctx.fillStyle = "#475569";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.fillRect(-9, -14, 5, 10);
    ctx.strokeRect(-9, -14, 5, 10);
    drawHouseBase("#334155", "#cbd5e1", "#fb923c");
    // Little anvil out front
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(5, 6.5, 7, 3.2);
    ctx.strokeRect(5, 6.5, 7, 3.2);
  } else if (category === "herbalist") {
    drawHouseBase("#2f6f44", "#ecfdf5", "#86efac");
    // Herb box
    ctx.fillStyle = "#16a34a";
    ctx.fillRect(-8, 6.8, 4.5, 2.5);
  } else if (category === "market") {
    // Wooden stall posts & counter
    ctx.fillStyle = "#78350f";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.fillRect(-10, 2, 20, 8);
    ctx.strokeRect(-10, 2, 20, 8);
    ctx.fillRect(-9.5, -5, 2.4, 7);
    ctx.fillRect(7.1, -5, 2.4, 7);
    // Striped canvas awning
    ctx.fillStyle = "#dc2626";
    ctx.beginPath();
    ctx.moveTo(-12.5, -3);
    ctx.lineTo(-9.5, -11);
    ctx.lineTo(9.5, -11);
    ctx.lineTo(12.5, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fef3c7";
    ctx.fillRect(-5.5, -10.2, 3.8, 6.5);
    ctx.fillRect(1.7, -10.2, 3.8, 6.5);
  } else if (category === "stables") {
    drawHouseBase("#854d0e", "#d6b88d", "#fef08a");
    // Wide barn arch
    ctx.fillStyle = "#291d12";
    ctx.beginPath();
    ctx.arc(0, 10, 5.2, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
  } else if (category === "elder_hall") {
    // Crenellated stone hall + banner
    ctx.fillStyle = "#d6d3d1";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.fillRect(-11, -5, 22, 15);
    ctx.strokeRect(-11, -5, 22, 15);
    for (let bx = -11; bx <= 7; bx += 6) {
      ctx.fillRect(bx, -9, 4.5, 4);
      ctx.strokeRect(bx, -9, 4.5, 4);
    }
    ctx.fillStyle = "#452715";
    ctx.beginPath();
    ctx.arc(0, 10, 4.2, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
    // Gold pennant
    ctx.fillStyle = "#eab308";
    ctx.beginPath();
    ctx.moveTo(0, -14); ctx.lineTo(7, -11.5); ctx.lineTo(0, -9); ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (category === "building" && /\b(chapel|temple|shrine|sanctuary)\b/.test(name)) {
    // Tall chapel with steeple
    ctx.fillStyle = "#e7e5e4";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.fillRect(-8, -2, 16, 12);
    ctx.strokeRect(-8, -2, 16, 12);
    ctx.fillStyle = "#475569";
    ctx.beginPath();
    ctx.moveTo(-10, -2); ctx.lineTo(0, -15); ctx.lineTo(10, -2); ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Stained glass rose window
    ctx.fillStyle = "#c084fc";
    ctx.beginPath();
    ctx.arc(0, 2.5, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (category === "building" && /\b(arcane|emporium|mage|wizard|spire|wandwright|wand\s*shop)\b/.test(name)) {
    // Arcane spire
    ctx.fillStyle = "#cbd5e1";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.fillRect(-7, -3, 14, 13);
    ctx.strokeRect(-7, -3, 14, 13);
    ctx.fillStyle = "#4338ca";
    ctx.beginPath();
    ctx.moveTo(-9.5, -3); ctx.lineTo(0, -16); ctx.lineTo(9.5, -3); ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#e879f9";
    ctx.beginPath();
    ctx.arc(0, 3, 2.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (category === "building") {
    const roof = /\b(fletcher|leather|bow)\b/.test(name) ? "#5c4033"
      : /\b(jewel|curio)\b/.test(name) ? "#0f766e"
      : /\b(scribe|cartograph)\b/.test(name) ? "#1d4ed8"
      : "#9a3412";
    drawHouseBase(roof, "#f3ead8", "#fde68a");
  } else if (category === "npc") {
    const isGuard = role === "guard" || /\b(guard|watch|captain|knight|sentry)\b/.test(name);
    const isLord = /\b(lord|king|queen|baron|duke|castellan|lady|mayor|elder)\b/.test(name);
    const isWizard = /\b(wizard|mage|archivist|priest|cleric|sage|acolyte|oracle)\b/.test(name);
    const tunic = isGuard ? "#3b82f6" : isLord ? "#b91c1c" : isWizard ? "#6d28d9" : "#0ea5e9";

    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    // Legs
    ctx.beginPath();
    ctx.moveTo(-3.2, 4); ctx.lineTo(-4.2, 10.5);
    ctx.moveTo(3.2, 4);  ctx.lineTo(4.2, 10.5);
    ctx.stroke();
    // Tunic / Robe
    ctx.fillStyle = tunic;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-5.5, -3.5, 11, 9, 2.5) : ctx.rect(-5.5, -3.5, 11, 9);
    ctx.fill();
    ctx.stroke();
    // Belt
    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(-5, 1.5, 10, 1.8);
    // Head
    ctx.fillStyle = "#fcd34d";
    ctx.beginPath();
    ctx.arc(0, -7.8, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (isGuard) {
      // Steel helm + spear + shield
      ctx.fillStyle = "#cbd5e1";
      ctx.beginPath();
      ctx.arc(0, -8.5, 4.1, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(8, 9); ctx.lineTo(8, -13);
      ctx.stroke();
      ctx.fillStyle = "#e2e8f0";
      ctx.beginPath();
      ctx.moveTo(8, -16); ctx.lineTo(10.5, -11.5); ctx.lineTo(5.5, -11.5); ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#1d4ed8";
      ctx.fillRect(-9.5, -2.5, 4.2, 7.5);
      ctx.strokeRect(-9.5, -2.5, 4.2, 7.5);
    } else if (isLord) {
      // Gold crown
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.moveTo(-4, -10.5); ctx.lineTo(-3, -14); ctx.lineTo(0, -11.5); ctx.lineTo(3, -14); ctx.lineTo(4, -10.5); ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (isWizard) {
      // Pointed hat + staff
      ctx.fillStyle = "#4c1d95";
      ctx.beginPath();
      ctx.moveTo(-6, -10); ctx.lineTo(0, -17); ctx.lineTo(6, -10); ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(8, 10); ctx.lineTo(8, -10);
      ctx.stroke();
      ctx.fillStyle = "#e879f9";
      ctx.beginPath();
      ctx.arc(8, -11, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (category === "enemy") {
    // Borderless dark-inked marauder silhouette
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-3.2, 4); ctx.lineTo(-4.5, 10.5);
    ctx.moveTo(3.2, 4);  ctx.lineTo(4.5, 10.5);
    ctx.stroke();
    ctx.fillStyle = "#991b1b";
    ctx.fillRect(-5.5, -3.5, 11, 8.8);
    ctx.strokeRect(-5.5, -3.5, 11, 8.8);
    ctx.fillStyle = "#fca5a5";
    ctx.beginPath();
    ctx.arc(0, -7.8, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Raised blade
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(6.5, 1); ctx.lineTo(11.5, -10);
    ctx.stroke();
  } else if (category === "chest") {
    ctx.fillStyle = "#92400e";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.fillRect(-9.5, -2.5, 19, 11);
    ctx.strokeRect(-9.5, -2.5, 19, 11);
    ctx.fillStyle = "#b45309";
    ctx.beginPath();
    ctx.moveTo(-9.5, -2.5); ctx.quadraticCurveTo(0, -9.5, 9.5, -2.5); ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#facc15";
    ctx.fillRect(-2.2, -3.2, 4.4, 4.6);
    ctx.strokeRect(-2.2, -3.2, 4.4, 4.6);
  } else if (category === "altar") {
    ctx.fillStyle = "#cbd5e1";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.fillRect(-9, 5, 18, 4);
    ctx.strokeRect(-9, 5, 18, 4);
    ctx.fillRect(-6, -1, 12, 6);
    ctx.strokeRect(-6, -1, 12, 6);
    ctx.fillRect(-8, -3.5, 16, 2.8);
    ctx.strokeRect(-8, -3.5, 16, 2.8);
    ctx.fillStyle = "#c084fc";
    ctx.beginPath();
    ctx.moveTo(0, -13); ctx.quadraticCurveTo(4.8, -7, 0, -4); ctx.quadraticCurveTo(-4.8, -7, 0, -13);
    ctx.fill();
    ctx.stroke();
  } else if (category === "exit") {
    // Stone archway gate with emerald exit glow
    ctx.fillStyle = "#94a3b8";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -1, 9.5, Math.PI, 0);
    ctx.lineTo(9.5, 9.5); ctx.lineTo(-9.5, 9.5); ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#16a34a";
    ctx.beginPath();
    ctx.arc(0, 0, 5.8, Math.PI, 0);
    ctx.lineTo(5.8, 9.5); ctx.lineTo(-5.8, 9.5); ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (category === "stairs") {
    ctx.fillStyle = "#a8a29e";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.fillRect(-9, -8, 6, 17); ctx.strokeRect(-9, -8, 6, 17);
    ctx.fillRect(-3, -3, 6, 12); ctx.strokeRect(-3, -3, 6, 12);
    ctx.fillRect(3, 2, 6, 7);    ctx.strokeRect(3, 2, 6, 7);
  }

  ctx.restore();
}

export function isRoamingAquatic(enemy) {
  if (!enemy) return false;
  if (enemy.aquatic) return true;
  const units = Array.isArray(enemy.enemies) ? enemy.enemies : [];
  const text = [enemy.name || "", ...units.map((u) => u?.name || "")].join(" ");
  return /\b(sea\s+serpent|kraken|leviathan|loch\s+serpent|kelpie|reef\s+viper|river\s+drake|snapper\s+eel|siren|water\s+sprite|kelp\s+lurker)\b/i.test(text);
}

export function isRoamingBeast(enemy) {
  if (!enemy) return false;
  const units = Array.isArray(enemy.enemies) ? enemy.enemies : [];
  if (units.some((u) => String(u?.role || "").toLowerCase() === "beast")) return true;
  const text = [enemy.name || "", ...units.map((u) => u?.name || "")].join(" ");
  return /\b(wolf|wolves|warg|hound|bear|boar|spider|crawler|beast|viper|serpent|bat|rat|wyvern|drake|kraken|leviathan|kelpie|eel|lurker|feral|dire)\b/i.test(text);
}

export function drawRoamingEnemyIcon(ctx, x, y, aggro = false, enemy = null) {
  const isAquatic = isRoamingAquatic(enemy);
  const isBeast = isRoamingBeast(enemy);
  const bodyFill = aggro ? "#991b1b" : "#3f1d1d";
  const inkStroke = "#160c0c";

  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Subtle parchment halo so the borderless silhouette pops cleanly on sepia terrain
  ctx.shadowColor = "rgba(248, 240, 218, 0.88)";
  ctx.shadowBlur = 4;

  if (isAquatic) {
    // --- SEA MONSTER ICON: Coiled serpent/leviathan rising from foaming waves ---
    const scaleFill = aggro ? "#991b1b" : "#0f766e";
    const finFill = aggro ? "#f97316" : "#2dd4bf";
    const seaInk = "#082f49";

    // Dorsal fin spines behind neck
    ctx.fillStyle = finFill;
    ctx.strokeStyle = seaInk;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-2, -13);
    ctx.lineTo(-9, -18);
    ctx.lineTo(-6, -9);
    ctx.lineTo(-13, -10);
    ctx.lineTo(-8, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Rear submerged coil rising above waterline
    ctx.fillStyle = scaleFill;
    ctx.strokeStyle = seaInk;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-11, 8, 6.2, Math.PI * 0.9, Math.PI * 2.15);
    ctx.lineTo(-16, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // S-curved serpent neck and horned head
    ctx.beginPath();
    ctx.moveTo(-4, 13);
    ctx.bezierCurveTo(-11, 2, -9, -11, 2, -13);
    ctx.lineTo(13, -9);   // upper snout
    ctx.lineTo(15, -4);   // fang tip
    ctx.lineTo(7, -3);    // inner jaw
    ctx.lineTo(12, 1);    // lower jaw
    ctx.lineTo(3, 1);
    ctx.bezierCurveTo(-1, 1, -1, 7, 5, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Head glow & fierce eye
    ctx.shadowBlur = 0;
    ctx.fillStyle = aggro ? "#fef08a" : "#67e8f9";
    ctx.beginPath();
    ctx.arc(6.2, -8.5, 2.0, 0, Math.PI * 2);
    ctx.fill();

    // White fang inside open jaws
    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.moveTo(11.5, -5.2);
    ctx.lineTo(13.2, -1.6);
    ctx.lineTo(9.8, -4.4);
    ctx.closePath();
    ctx.fill();

    // Foaming cyan/white wave crests across base
    ctx.strokeStyle = "#e0f2fe";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-17, 13);
    ctx.quadraticCurveTo(-12, 8.5, -6, 13);
    ctx.quadraticCurveTo(0, 8.5, 6, 13);
    ctx.quadraticCurveTo(12, 8.5, 17, 13);
    ctx.stroke();
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-14, 16);
    ctx.quadraticCurveTo(-5, 12.5, 3, 16);
    ctx.quadraticCurveTo(10, 12.5, 16, 16);
    ctx.stroke();
  } else if (isBeast) {
    // --- BEAST ICON: Snarling beast head with white fangs + 3 curved claws ---
    // Ears & crouched head silhouette
    ctx.fillStyle = bodyFill;
    ctx.strokeStyle = inkStroke;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-14, -4);
    ctx.lineTo(-16, -15);  // left ear
    ctx.lineTo(-7, -10);
    ctx.lineTo(1, -12);
    ctx.lineTo(9, -16);    // right ear
    ctx.lineTo(11, -5);
    ctx.lineTo(17, 0);     // upper snout
    ctx.lineTo(11, 3);     // upper jaw
    ctx.lineTo(3, 2);      // inner mouth
    ctx.lineTo(13, 8);     // lower jaw
    ctx.lineTo(4, 11);
    ctx.lineTo(-8, 10);
    ctx.lineTo(-15, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Fierce eye
    ctx.shadowBlur = 0;
    ctx.fillStyle = aggro ? "#fef08a" : "#fca5a5";
    ctx.beginPath();
    ctx.moveTo(-3, -6);
    ctx.lineTo(4, -5);
    ctx.lineTo(1, -2.2);
    ctx.closePath();
    ctx.fill();

    // Sharp white teeth / fangs inside open jaws
    ctx.fillStyle = "#f8fafc";
    ctx.strokeStyle = inkStroke;
    ctx.lineWidth = 0.9;
    const fangs = [
      [[12.5, 2.2], [14.6, 5.2], [10.4, 3.0]],
      [[8.2, 2.4],  [9.6, 5.3],  [6.4, 2.6]],
      [[10.8, 7.6], [12.0, 4.7], [8.6, 7.0]]
    ];
    for (const tri of fangs) {
      ctx.beginPath();
      ctx.moveTo(tri[0][0], tri[0][1]);
      ctx.lineTo(tri[1][0], tri[1][1]);
      ctx.lineTo(tri[2][0], tri[2][1]);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Three curved claws extending below
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-12, 11); ctx.quadraticCurveTo(-15, 16, -11, 20);
    ctx.moveTo(-4, 12);  ctx.quadraticCurveTo(-6, 17, -2, 21);
    ctx.moveTo(4, 12);   ctx.quadraticCurveTo(3, 17, 7, 20);
    ctx.stroke();
    ctx.strokeStyle = inkStroke;
    ctx.lineWidth = 0.9;
    ctx.stroke();
  } else {
    // --- HUMANOID SOLDIER ICON: Helmed warrior holding a raised sword ---
    ctx.fillStyle = bodyFill;
    ctx.strokeStyle = inkStroke;
    ctx.lineWidth = 2;

    // Legs in wide stance
    ctx.beginPath();
    ctx.moveTo(-3.5, 6); ctx.lineTo(-8, 18);
    ctx.moveTo(2.5, 6);  ctx.lineTo(7, 18);
    ctx.lineWidth = 4.2;
    ctx.strokeStyle = inkStroke;
    ctx.stroke();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = bodyFill;
    ctx.stroke();

    // Armored torso / tunic
    ctx.fillStyle = bodyFill;
    ctx.strokeStyle = inkStroke;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-7.5, -6);
    ctx.lineTo(6.5, -6);
    ctx.lineTo(5.5, 8);
    ctx.lineTo(-6.5, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Helmed head
    ctx.beginPath();
    ctx.arc(-0.5, -12, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Helmet visor slit
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#fde68a";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-3.5, -12);
    ctx.lineTo(2.5, -12);
    ctx.stroke();

    // Off-hand shield (left side)
    ctx.fillStyle = aggro ? "#7f1d1d" : "#57534e";
    ctx.strokeStyle = inkStroke;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-14, -5);
    ctx.lineTo(-7, -5);
    ctx.lineTo(-7, 3);
    ctx.lineTo(-10.5, 7.5);
    ctx.lineTo(-14, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sword arm (right side)
    ctx.strokeStyle = inkStroke;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(6, -3);
    ctx.lineTo(11.5, 1);
    ctx.stroke();
    ctx.strokeStyle = bodyFill;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Raised steel broadsword (pommel, crossguard, bright blade)
    ctx.strokeStyle = inkStroke;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(11.5, 1);
    ctx.lineTo(17.5, -16);
    ctx.stroke();

    ctx.strokeStyle = "#f1f5f9";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(12, -0.5);
    ctx.lineTo(17.5, -16);
    ctx.stroke();

    // Crossguard & pommel
    ctx.strokeStyle = "#eab308";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(8, -0.5);
    ctx.lineTo(15.5, 2.2);
    ctx.stroke();
  }

  // Compact aggro "!" badge in upper-right when actively chasing
  if (aggro) {
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#dc2626";
    ctx.strokeStyle = "#fef2f2";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(14, -14, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 10px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("!", 14, -13.6);
  }

  ctx.restore();
}

export function drawPlayerToken(ctx, x, y, mode = "foot") {
  const cls = String(store.character?.class || "warrior").toLowerCase();
  const ink = "#0f172a";
  const heroFill = "#047857";   // rich emerald
  const heroAccent = "#34d399"; // bright emerald highlight
  const gold = "#eab308";

  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Soft parchment halo so the borderless hero silhouette pops on sepia terrain
  ctx.shadowColor = "rgba(254, 249, 195, 0.92)";
  ctx.shadowBlur = 5;

  if (mode === "horse") {
    // --- MOUNTED HERO: Chestnut steed + emerald-cloaked rider ---
    const coat = "#7c3f18";
    const mane = "#3b1c0a";

    // Flowing tail
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.quadraticCurveTo(-19, 3, -17, 11);
    ctx.stroke();
    ctx.strokeStyle = mane;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Four legs in stride
    const legs = [
      [[-9, 5], [-13, 16]],
      [[-4, 6], [-3, 16]],
      [[5, 6],  [4, 16]],
      [[9, 5],  [14, 15]]
    ];
    for (const [a, b] of legs) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 4.2;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      ctx.strokeStyle = coat;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // Horse body
    ctx.fillStyle = coat;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(-1, 2.5, 11.5, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Horse neck & head
    ctx.beginPath();
    ctx.moveTo(5, 1);
    ctx.lineTo(10, -10);
    ctx.lineTo(12.5, -13.5); // ear
    ctx.lineTo(14, -9.5);
    ctx.lineTo(19, -5.5);    // muzzle
    ctx.lineTo(16.5, -2.5);
    ctx.lineTo(11.5, -3.5);
    ctx.lineTo(9.5, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Emerald-cloaked rider in saddle
    ctx.shadowBlur = 0;
    ctx.fillStyle = heroFill;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-6, -1);
    ctx.lineTo(-2, -11);
    ctx.lineTo(4, -10);
    ctx.lineTo(3, 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Rider head / helm
    ctx.fillStyle = heroAccent;
    ctx.beginPath();
    ctx.arc(1, -14.5, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Gold reins
    ctx.strokeStyle = gold;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(3.5, -7);
    ctx.lineTo(15, -4.5);
    ctx.stroke();
  } else if (mode === "boat") {
    // --- SAILING HERO: Timber skiff with billowing sail & gold pennant ---
    // Mast
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-1, 6); ctx.lineTo(-1, -17); ctx.stroke();
    ctx.strokeStyle = "#92400e";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Fluttering gold pennant at masthead
    ctx.fillStyle = gold;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-1, -17);
    ctx.lineTo(-10, -14.5);
    ctx.lineTo(-1, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Billowing sail (cream with emerald stripe)
    ctx.fillStyle = "#fefce8";
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(0, -15.5);
    ctx.quadraticCurveTo(15, -6, 13, 3.5);
    ctx.lineTo(0, 3.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = heroFill;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(1.5, -6);
    ctx.lineTo(11.8, -6);
    ctx.stroke();

    // Timber hull
    ctx.fillStyle = "#78350f";
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-17, 5);
    ctx.lineTo(17, 5);
    ctx.lineTo(12, 13);
    ctx.lineTo(-12, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle water ripple beneath keel
    ctx.strokeStyle = "#e0f2fe";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-13, 16); ctx.quadraticCurveTo(0, 18.5, 13, 16);
    ctx.stroke();
  } else {
    // --- ON-FOOT HERO: Class headgear + dynamically rendered equipped gear ---
    const sl = store.character?.slots || {};
    const rh = String(sl.rightHand || "").toLowerCase();
    const lh = String(sl.leftHand || "").toLowerCase();

    const classifyHand = (item) => {
      if (!item) return "none";
      if (/\b(shield|buckler|aegis|targe)\b/.test(item)) return "shield";
      if (/\b(spellbook|tome|grimoire)\b/.test(item)) return "book";
      if (/\bquiver\b/.test(item)) return "quiver";
      if (/\b(lantern|torch)\b/.test(item)) return "torch";
      if (/(?:bow|crossbow|sling)\b/.test(item)) return "bow";
      if (/(?:staff|wand|rod|scepter)\b/.test(item)) return "staff";
      if (/(?:axe|hatchet|cleaver|halberd)\b/.test(item)) return "axe";
      if (/(?:mace|hammer|flail|club|cudgel|morningstar)\b/.test(item)) return "mace";
      if (/(?:spear|lance|pike|glaive|javelin)\b/.test(item)) return "spear";
      if (/(?:dagger|dirk|knife|stiletto)\b/.test(item)) return "dagger";
      if (/(?:sword|blade|rapier|scimitar|saber|sabre|cutlass|falchion)\b/.test(item)) return "sword";
      return "none";
    };

    const drawHeldItem = (kind, side) => {
      // side: 1 = right hand, -1 = left hand
      if (kind === "none") return;
      ctx.save();
      ctx.shadowBlur = 0;
      if (kind === "shield") {
        const sx = side < 0 ? -11.5 : 5.5;
        ctx.fillStyle = heroAccent;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx, -4.5);
        ctx.lineTo(sx + 6.5, -4.5);
        ctx.lineTo(sx + 6.5, 2.5);
        ctx.lineTo(sx + 3.25, 7);
        ctx.lineTo(sx, 2.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = gold;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(sx + 3.25, -3.5); ctx.lineTo(sx + 3.25, 5.2);
        ctx.moveTo(sx + 1, 0.2); ctx.lineTo(sx + 5.5, 0.2);
        ctx.stroke();
      } else if (kind === "book") {
        const bx = side < 0 ? -11.5 : 5.5;
        ctx.fillStyle = "#7c2d12";
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.8;
        ctx.fillRect(bx, -3, 6.2, 8.2);
        ctx.strokeRect(bx, -3, 6.2, 8.2);
        ctx.fillStyle = gold;
        ctx.fillRect(bx + 1.5, -0.5, 3.2, 1.8);
      } else if (kind === "quiver") {
        const qx = side < 0 ? -10 : 6;
        ctx.fillStyle = "#92400e";
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.8;
        ctx.fillRect(qx, -4, 4.2, 9);
        ctx.strokeRect(qx, -4, 4.2, 9);
        ctx.strokeStyle = "#fef3c7";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(qx + 1, -4.5); ctx.lineTo(qx, -8);
        ctx.moveTo(qx + 3.2, -4.5); ctx.lineTo(qx + 4.2, -8);
        ctx.stroke();
      } else if (kind === "torch") {
        const tx = side * 9.5;
        ctx.strokeStyle = "#78350f";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(tx, 5); ctx.lineTo(tx, -5);
        ctx.stroke();
        ctx.fillStyle = "#f97316";
        ctx.beginPath();
        ctx.arc(tx, -7.5, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fef08a";
        ctx.beginPath();
        ctx.arc(tx, -7.8, 1.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === "bow") {
        const bx = side * 8.5;
        ctx.strokeStyle = "#92400e";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        if (side > 0) ctx.arc(bx - 2, -1.5, 8.5, -Math.PI * 0.45, Math.PI * 0.45);
        else ctx.arc(bx + 2, -1.5, 8.5, Math.PI * 0.55, Math.PI * 1.45);
        ctx.stroke();
        ctx.strokeStyle = "#e2e8f0";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(bx - side * 1, -9.8); ctx.lineTo(bx - side * 1, 6.8);
        ctx.stroke();
        ctx.strokeStyle = "#fef3c7";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(bx - side * 3, -1.5); ctx.lineTo(bx + side * 7.5, -1.5);
        ctx.stroke();
      } else if (kind === "staff") {
        const sx = side * 9.5;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(sx, 11); ctx.lineTo(sx, -11); ctx.stroke();
        ctx.strokeStyle = "#92400e";
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.fillStyle = "#c084fc";
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(sx, -12.5, 3.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (kind === "spear") {
        const sx = side * 9.5;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 3.8;
        ctx.beginPath(); ctx.moveTo(sx, 11); ctx.lineTo(sx, -11); ctx.stroke();
        ctx.strokeStyle = "#92400e";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#f1f5f9";
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(sx, -17); ctx.lineTo(sx + 3, -10.5); ctx.lineTo(sx - 3, -10.5); ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (kind === "axe") {
        const ax = side * 7.5;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 3.8;
        ctx.beginPath(); ctx.moveTo(ax, 5); ctx.lineTo(ax + side * 4, -10); ctx.stroke();
        ctx.strokeStyle = "#92400e";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#e2e8f0";
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(ax + side * 3.5, -10);
        ctx.quadraticCurveTo(ax + side * 10, -8, ax + side * 8, -2);
        ctx.lineTo(ax + side * 2, -4.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (kind === "mace") {
        const mx = side * 7.5;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 3.6;
        ctx.beginPath(); ctx.moveTo(mx, 5); ctx.lineTo(mx + side * 3.5, -7); ctx.stroke();
        ctx.strokeStyle = "#92400e";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#94a3b8";
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(mx + side * 4, -9, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (kind === "dagger") {
        const dx = side * 7;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 4.2;
        ctx.beginPath(); ctx.moveTo(dx, 2); ctx.lineTo(dx + side * 5, -5.5); ctx.stroke();
        ctx.strokeStyle = "#f1f5f9";
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.strokeStyle = gold;
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(dx - side * 1.5, 0.5); ctx.lineTo(dx + side * 2.5, 3); ctx.stroke();
      } else {
        // Sword / blade
        const sx = side * 7;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(sx, 2); ctx.lineTo(sx + side * 6.5, -13); ctx.stroke();
        ctx.strokeStyle = "#f8fafc";
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.strokeStyle = gold;
        ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.moveTo(sx - side * 2, 0.5); ctx.lineTo(sx + side * 3.5, 3.2); ctx.stroke();
      }
      ctx.restore();
    };

    // Legs
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(-3.5, 6); ctx.lineTo(-5.5, 14.5);
    ctx.moveTo(3.5, 6);  ctx.lineTo(5.5, 14.5);
    ctx.stroke();
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Emerald tunic torso
    ctx.fillStyle = heroFill;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-6.5, -5.5, 13, 12, 2.5) : ctx.rect(-6.5, -5.5, 13, 12);
    ctx.fill();
    ctx.stroke();

    // Gold belt
    ctx.shadowBlur = 0;
    ctx.fillStyle = gold;
    ctx.fillRect(-5.8, 1.5, 11.6, 2.2);

    // Head
    ctx.fillStyle = "#fde68a";
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -10.5, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Class headgear
    if (cls.includes("wizard") || cls.includes("mage")) {
      ctx.fillStyle = "#4c1d95";
      ctx.beginPath();
      ctx.moveTo(-7, -12.5); ctx.lineTo(0, -21); ctx.lineTo(7, -12.5); ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (cls.includes("scout") || cls.includes("knave") || cls.includes("rogue")) {
      ctx.fillStyle = "#065f46";
      ctx.beginPath();
      ctx.arc(0, -11.2, 4.8, Math.PI * 0.95, Math.PI * 2.05);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Warrior steel helm + gold crest
      ctx.fillStyle = "#cbd5e1";
      ctx.beginPath();
      ctx.arc(0, -11.2, 4.7, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = gold;
      ctx.beginPath();
      ctx.moveTo(-1.8, -15.5); ctx.lineTo(0, -19.2); ctx.lineTo(1.8, -15.5); ctx.closePath();
      ctx.fill();
    }

    // Dynamically render Left Hand & Right Hand equipped gear
    drawHeldItem(classifyHand(lh), -1);
    drawHeldItem(classifyHand(rh), 1);
  }

  ctx.restore();
}

export function classifyCombatRole(unit) {
  const r = String(unit?.role || "").toLowerCase();
  const n = String(unit?.name || "").toLowerCase();
  const rng = Number(unit?.range) || 1;
  if (r === "beast" || /\b(wolf|warg|hound|bear|boar|spider|bat|rat|crawler|beast|fiend|dire|serpent|wyvern|kraken|leviathan|kelpie|eel|lurker|drake)\b/.test(n)) return "beast";
  if (r === "healer" || /\b(healer|mender|priest|cleric|shaman|druid|acolyte|herbalist)\b/.test(n)) return "healer";
  if (r === "caster" || /\b(cultist|mage|wizard|warlock|sorcerer|witch|shade|necromancer|acolyte|siren|sprite)\b/.test(n)) return "caster";
  if (r === "archer" || r === "ranged" || rng >= 3 || /\b(archer|slinger|bow|crossbow|ranger|marksman|hunter)\b/.test(n)) return "ranged";
  if (r === "stalker" || /\b(stalker|flanker|knife|assassin|rogue|prowler|wolf|warg|hound)\b/.test(n)) return "stalker";
  if (rng === 2) return "caster";
  return "melee";
}

export function drawCombatUnitToken(ctx, x, y, unit, isAlly = false) {
  const INK = "#1e1b18";
  const role = classifyCombatRole(unit);
  const uName = String(unit?.name || "");
  const gateBoss = String(store.chapterGate?.bossName || "").toLowerCase();
  const isBossUnit = !isAlly && Boolean(
    unit?.isBoss || unit?.isChapterBoss ||
    (gateBoss && uName.toLowerCase().includes(gateBoss))
  );
  const ringCol = isAlly ? "#38bdf8" : (isBossUnit ? "#facc15" : "#ef4444");
  const bodyCol = isAlly ? "#1d4ed8" : (isBossUnit ? "#450a0a" : "#991b1b");

  ctx.save();
  ctx.translate(x, isBossUnit ? y - 4 : y - 2);
  ctx.scale(isBossUnit ? 1.62 : 1.42, isBossUnit ? 1.62 : 1.42);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Menacing pulsing crimson-and-gold aura for bosses
  if (isBossUnit) {
    const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.006);
    ctx.save();
    ctx.fillStyle = `rgba(220, 38, 38, ${(0.28 + pulse * 0.18).toFixed(2)})`;
    ctx.strokeStyle = `rgba(250, 204, 21, ${(0.65 + pulse * 0.35).toFixed(2)})`;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(0, 8.5, 13.5 + pulse * 1.6, 5.4 + pulse * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Spiked gold war-crown above the boss's head
    ctx.fillStyle = "#facc15";
    ctx.strokeStyle = "#450a0a";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-4.8, -10.5);
    ctx.lineTo(-5.8, -15.2);
    ctx.lineTo(-2.0, -12.6);
    ctx.lineTo(0, -16.8);
    ctx.lineTo(2.0, -12.6);
    ctx.lineTo(5.8, -15.2);
    ctx.lineTo(4.8, -10.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Subtle faction ground ring (no solid hex fill)
  ctx.fillStyle = isAlly ? "rgba(56, 189, 248, 0.2)" : (isBossUnit ? "rgba(220, 38, 38, 0.38)" : "rgba(239, 68, 68, 0.22)");
  ctx.strokeStyle = ringCol;
  ctx.lineWidth = isBossUnit ? 2.1 : 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 8.5, isBossUnit ? 12 : 11, isBossUnit ? 4.8 : 4.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;

  if (role === "beast") {
    // Prowling beast silhouette
    ctx.fillStyle = isAlly ? "#64748b" : "#78350f";
    ctx.beginPath();
    ctx.ellipse(-1, 1.5, 8.5, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(6.5, -2.5, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Ears
    ctx.beginPath();
    ctx.moveTo(4.5, -5.5); ctx.lineTo(5.5, -9.5); ctx.lineTo(7.5, -6);
    ctx.fill();
    ctx.stroke();
    // Legs
    ctx.beginPath();
    ctx.moveTo(-6, 5); ctx.lineTo(-7, 9);
    ctx.moveTo(4, 5);  ctx.lineTo(5, 9);
    ctx.stroke();
  } else {
    // Humanoid figure matching overworld hero proportions
    ctx.beginPath();
    ctx.moveTo(-3, 3.5); ctx.lineTo(-4, 9);
    ctx.moveTo(3, 3.5);  ctx.lineTo(4, 9);
    ctx.stroke();

    ctx.fillStyle = bodyCol;
    ctx.fillRect(-5, -3.5, 10, 8);
    ctx.strokeRect(-5, -3.5, 10, 8);

    ctx.fillStyle = "#fcd34d";
    ctx.beginPath();
    ctx.arc(0, -7.5, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (role === "ranged") {
      // Bow
      ctx.strokeStyle = "#d97706";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(6, -1, 6.5, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
    } else if (role === "caster") {
      // Pointed hat + glowing staff
      ctx.fillStyle = "#4c1d95";
      ctx.beginPath();
      ctx.moveTo(-5.5, -9.5); ctx.lineTo(0, -16); ctx.lineTo(5.5, -9.5); ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(7.5, 8); ctx.lineTo(7.5, -9);
      ctx.stroke();
      ctx.fillStyle = "#e879f9";
      ctx.beginPath();
      ctx.arc(7.5, -10, 2.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (role === "healer") {
      ctx.fillStyle = "#4ade80";
      ctx.fillRect(-1.3, -2, 2.6, 5.2);
      ctx.fillRect(-2.6, -0.7, 5.2, 2.6);
    } else if (role === "stalker") {
      // Twin daggers
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-6, 1); ctx.lineTo(-10, -5);
      ctx.moveTo(6, 1);  ctx.lineTo(10, -5);
      ctx.stroke();
    } else {
      // Melee sword + shield
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(6.5, 1); ctx.lineTo(10.5, -9);
      ctx.stroke();
      ctx.fillStyle = isAlly ? "#60a5fa" : "#475569";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.fillRect(-9, -2, 4, 6.8);
      ctx.strokeRect(-9, -2, 4, 6.8);
    }
  }
  ctx.restore();

  // Compact HP pill at bottom of hex (matches player token)
  const hpTxt = String(unit.hp ?? 0);
  ctx.save();
  ctx.font = "800 10px system-ui, sans-serif";
  const pw = Math.max(20, ctx.measureText(hpTxt).width + 9);
  ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
  ctx.strokeStyle = ringCol;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x - pw / 2, y + 16, pw, 13.5, 5);
  else ctx.rect(x - pw / 2, y + 16, pw, 13.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(hpTxt, x, y + 22.8);
  ctx.restore();
}

export function classifyNpcFigurine(poi) {
  if (!poi) return "civilian";
  const role = String(poi.role || "").toLowerCase();
  const name = String(poi.name || "").toLowerCase();
  if (role === "king" || role === "lord" || /\b(king|queen|sovereign|lord|lady|baron|castellan)\b/.test(name)) return "lord";
  if (role === "wizard" || role === "mage" || /\b(wizard|mage|magister|archivist|acolyte|enchanter)\b/.test(name)) return "wizard";
  if (role === "merchant" || /\b(armorer|quartermaster|apothecary|merchant|steward|trader|smith)\b/.test(name)) return "merchant";
  if (role === "guard" || /\b(guard|knight|captain|sentinel|warden|sentry|watchman)\b/.test(name)) return "guard";
  if (role === "healer" || /\b(verna|healer|priest|cleric|sister|brother)\b/.test(name)) return "healer";
  return "civilian";
}

export function drawFigurineToken(ctx, sx, sy, style = "player") {
  const palettes = {
    player:   { ring: "#22c55e", bg: "rgba(20, 83, 45, 0.78)",  body: "#dcfce7", accent: "#facc15", stroke: "#052e16" },
    lord:     { ring: "#facc15", bg: "rgba(88, 28, 135, 0.78)", body: "#fef3c7", accent: "#f59e0b", stroke: "#3b0764" },
    wizard:   { ring: "#38bdf8", bg: "rgba(30, 58, 138, 0.78)", body: "#e0f2fe", accent: "#38bdf8", stroke: "#0c4a6e" },
    guard:    { ring: "#93c5fd", bg: "rgba(30, 41, 59, 0.80)",  body: "#e2e8f0", accent: "#60a5fa", stroke: "#0f172a" },
    merchant: { ring: "#fbbf24", bg: "rgba(120, 53, 15, 0.78)", body: "#fef3c7", accent: "#fbbf24", stroke: "#451a03" },
    healer:   { ring: "#a7f3d0", bg: "rgba(6, 78, 59, 0.78)",   body: "#ecfdf5", accent: "#34d399", stroke: "#022c22" },
    civilian: { ring: "#7dd3fc", bg: "rgba(15, 23, 42, 0.78)",  body: "#e0f2fe", accent: "#7dd3fc", stroke: "#0f172a" },
  };
  const pal = palettes[style] || palettes.civilian;

  ctx.save();
  // Subtle circular tabletop base inside the hex
  ctx.beginPath();
  ctx.arc(sx, sy + 1, DETAIL_R * 0.56, 0, Math.PI * 2);
  ctx.fillStyle = pal.bg;
  ctx.fill();
  ctx.lineWidth = style === "player" ? 2.4 : 1.7;
  ctx.strokeStyle = pal.ring;
  ctx.stroke();

  ctx.translate(sx, sy + 1);
  ctx.fillStyle = pal.body;
  ctx.strokeStyle = pal.stroke;
  ctx.lineWidth = 1.25;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // Pedestal shadow
  ctx.beginPath();
  ctx.ellipse(0, 10, 7.5, 2.4, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,0.42)";
  ctx.fill();

  // Body / tunic silhouette
  ctx.fillStyle = pal.body;
  ctx.beginPath();
  ctx.moveTo(-5.5, 9.5);
  ctx.lineTo(-4.2, -1);
  ctx.quadraticCurveTo(0, -3.2, 4.2, -1);
  ctx.lineTo(5.5, 9.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Head
  ctx.beginPath();
  ctx.arc(0, -6.2, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Role-specific figurine silhouette props
  if (style === "player") {
    // Crested helm
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -6.6, 4.1, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    // Heater shield (left)
    ctx.fillStyle = pal.accent;
    ctx.strokeStyle = pal.stroke;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-8.2, -1.5);
    ctx.lineTo(-3.4, -1.5);
    ctx.lineTo(-3.4, 3.5);
    ctx.lineTo(-5.8, 6.4);
    ctx.lineTo(-8.2, 3.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Upright sword (right)
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(7.4, 5.5);
    ctx.lineTo(7.4, -8.5);
    ctx.stroke();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(5.2, 2.2);
    ctx.lineTo(9.6, 2.2);
    ctx.stroke();
  } else if (style === "guard") {
    // Shield + spear
    ctx.fillStyle = pal.accent;
    ctx.strokeStyle = pal.stroke;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.roundRect(-7.8, -1.2, 4.2, 6.6, 1.5);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(7.2, 9.5);
    ctx.lineTo(7.2, -10.2);
    ctx.stroke();
  } else if (style === "lord") {
    // Crown
    ctx.fillStyle = pal.accent;
    ctx.strokeStyle = pal.stroke;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-4, -9.5);
    ctx.lineTo(-4.5, -13);
    ctx.lineTo(-1.8, -10.8);
    ctx.lineTo(0, -13.6);
    ctx.lineTo(1.8, -10.8);
    ctx.lineTo(4.5, -13);
    ctx.lineTo(4, -9.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (style === "wizard") {
    // Pointed wizard hat + glowing staff
    ctx.fillStyle = pal.accent;
    ctx.strokeStyle = pal.stroke;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(-6, -8.6);
    ctx.lineTo(6, -8.6);
    ctx.lineTo(0, -15.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(7.2, 9.5);
    ctx.lineTo(7.2, -7.5);
    ctx.stroke();
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.arc(7.2, -9.2, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === "merchant") {
    // Satchel / coin pouch at hip
    ctx.fillStyle = pal.accent;
    ctx.strokeStyle = pal.stroke;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(6.2, 3.2, 3.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (style === "healer") {
    // Small cross emblem on tunic
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, 0.5); ctx.lineTo(0, 6.2);
    ctx.moveTo(-2.8, 3.3); ctx.lineTo(2.8, 3.3);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawOverworldActorIcon(ctx, x, y, actor, isNight = false) {
  const type = String(actor?.type || "caravan").toLowerCase();
  const ink = "#1c1917";

  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (type === "caravan") {
    // Covered merchant wagon with wooden wheels + amber lantern at night
    ctx.fillStyle = "#5c3416";
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.fillRect(-13, 1, 26, 7);
    ctx.strokeRect(-13, 1, 26, 7);

    // Arched canvas canopy
    ctx.fillStyle = "#f5ebd6";
    ctx.beginPath();
    ctx.moveTo(-12, 1);
    ctx.lineTo(-11, -10);
    ctx.quadraticCurveTo(0, -17, 11, -10);
    ctx.lineTo(12, 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Rib seams across canopy
    ctx.strokeStyle = "rgba(120, 82, 42, 0.45)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-4, -13); ctx.lineTo(-4, 1);
    ctx.moveTo(4, -13); ctx.lineTo(4, 1);
    ctx.stroke();

    // Wooden wheels
    ctx.fillStyle = "#3f2612";
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.5;
    for (const wx of [-8, 8]) {
      ctx.beginPath(); ctx.arc(wx, 9.5, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#d4a752";
      ctx.beginPath(); ctx.arc(wx, 9.5, 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#3f2612";
    }

    // Hanging front lantern
    ctx.fillStyle = isNight ? "#fef08a" : "#f59e0b";
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.arc(13, -1, 2.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (type === "patrol") {
    // Warden road patrol: blue-gold shield & pennant lance
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(8, 12); ctx.lineTo(8, -16); ctx.stroke();
    ctx.fillStyle = "#0284c7";
    ctx.beginPath(); ctx.moveTo(8, -16); ctx.lineTo(18, -12); ctx.lineTo(8, -8); ctx.closePath(); ctx.fill(); ctx.stroke();

    ctx.fillStyle = "#1e3a8a";
    ctx.beginPath();
    ctx.moveTo(-10, -4); ctx.lineTo(4, -4); ctx.lineTo(4, 5); ctx.lineTo(-3, 12); ctx.lineTo(-10, 5);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "#facc15"; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-3, -2); ctx.lineTo(-3, 9); ctx.moveTo(-7, 3); ctx.lineTo(1, 3); ctx.stroke();
    if (isNight) {
      ctx.fillStyle = "#fde047";
      ctx.beginPath(); ctx.arc(10, -4, 2.2, 0, Math.PI * 2); ctx.fill();
    }
  } else if (type === "healer") {
    // Hooded emerald pilgrim healer with golden sun-staff
    ctx.strokeStyle = "#78350f"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(8, 12); ctx.lineTo(8, -11); ctx.stroke();
    ctx.fillStyle = "#fde047"; ctx.strokeStyle = ink; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(8, -12, 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#047857";
    ctx.beginPath(); ctx.moveTo(-9, 12); ctx.lineTo(-6, -4); ctx.lineTo(2, -4); ctx.lineTo(5, 12); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#d1fae5";
    ctx.beginPath(); ctx.arc(-2, -8, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (type === "bard") {
    // Feathered cap & wooden lute
    ctx.fillStyle = "#7c2d12"; ctx.strokeStyle = ink; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(-1, 5, 7, 5.5, -0.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#fde68a";
    ctx.beginPath(); ctx.arc(-1, 5, 2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(3, 1); ctx.lineTo(10, -11); ctx.stroke();
    ctx.fillStyle = "#b91c1c";
    ctx.beginPath(); ctx.moveTo(-10, -9); ctx.quadraticCurveTo(-4, -15, 2, -9); ctx.lineTo(-10, -9); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "#fde047"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-6, -12); ctx.lineTo(-12, -17); ctx.stroke();
  } else if (type === "trapper") {
    // Fur-trimmed ranger cloak & rolled map pack
    ctx.fillStyle = "#78350f"; ctx.strokeStyle = ink; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-10, 12); ctx.lineTo(-7, -5); ctx.lineTo(7, -5); ctx.lineTo(10, 12); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#d6c5a3";
    ctx.fillRect(-8, -5, 16, 4); ctx.strokeRect(-8, -5, 16, 4);
    ctx.fillStyle = "#5c4033";
    ctx.beginPath(); ctx.arc(0, -10, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (type === "sellsword") {
    // Mercenary with slung greatsword & gold clasp
    ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(-10, -13); ctx.lineTo(10, 11); ctx.stroke();
    ctx.fillStyle = "#475569"; ctx.strokeStyle = ink; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-8, 12); ctx.lineTo(-6, -4); ctx.lineTo(6, -4); ctx.lineTo(8, 12); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#94a3b8";
    ctx.beginPath(); ctx.arc(0, -9, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#facc15";
    ctx.beginPath(); ctx.arc(0, -2, 2.2, 0, Math.PI * 2); ctx.fill();
  } else {
    // Overturned supply wagon
    ctx.strokeStyle = ink; ctx.lineWidth = 1.6;
    ctx.fillStyle = "#92400e";
    ctx.fillRect(-12, -3, 16, 11); ctx.strokeRect(-12, -3, 16, 11);
    ctx.fillStyle = "#5c3416";
    ctx.beginPath(); ctx.arc(7, 4, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "#d4a752"; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(2, 4); ctx.lineTo(12, 4); ctx.moveTo(7, -1); ctx.lineTo(7, 9); ctx.stroke();
  }

  ctx.restore();
}
