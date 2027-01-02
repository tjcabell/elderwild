// ============================================================================
// Elderwild Secondary Modals: 2D Alignment, World Overview Map & Noticeboard
// ============================================================================
import { store, esc, getCurrentStoryChapter, getAlignmentInfo, ensureChapterGate, CHAPTER_NOTICEBOARD_POSTS, getNoticeboardPostForChapter, getTrackedLead, setCompassTarget } from "./state.js";
import { viewState, wrapQ, clampR, MAX_R, WORLD_WIDTH, shortestDeltaQ, axialDist, compassBearing, fmtMiles, biomeAt, getOverworldRoadEdges } from "./world.js";
import { classifyLandmarkCategory } from "./render-icons.js";

// ============================================================================
// Large 2D Alignment Modal with 10-Step History Trail (Minimal)
// ============================================================================
export function renderAlignmentModalContent() {
  const host = document.getElementById("alignment-modal-body");
  if (!host || !store.character) return;
  const al = getAlignmentInfo(store.character);
  const hist = (Array.isArray(al.history) && al.history.length)
    ? al.history.slice(-10)
    : [{ lawChaos: al.lawChaos, goodEvil: al.goodEvil }];

  const toXY = (pt) => ({
    x: Math.max(3, Math.min(97, Number(pt.lawChaos) || 50)),
    y: Math.max(3, Math.min(97, 100 - (Number(pt.goodEvil) || 50)))
  });
  const pts = hist.map(toXY);
  const cur = pts[pts.length - 1];

  let segsSvg = "";
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const t = i / Math.max(1, pts.length - 1);
    const opacity = (0.18 + t * 0.72).toFixed(2);
    const width = (0.9 + t * 1.1).toFixed(2);
    segsSvg += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#facc15" stroke-opacity="${opacity}" stroke-width="${width}" stroke-linecap="round" />`;
  }

  let dotsSvg = "";
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i];
    const t = (i + 1) / Math.max(1, pts.length);
    const opacity = (0.2 + t * 0.55).toFixed(2);
    dotsSvg += `<circle cx="${p.x}" cy="${p.y}" r="1.45" fill="#fde047" fill-opacity="${opacity}" />`;
  }

  const cells = [
    ["LG", "Lawful Good"],    ["NG", "Neutral Good"],  ["CG", "Chaotic Good"],
    ["LN", "Lawful Neutral"], ["TN", "True Neutral"],  ["CN", "Chaotic Neutral"],
    ["LE", "Lawful Evil"],    ["NE", "Neutral Evil"],  ["CE", "Chaotic Evil"]
  ].map(([code, full]) => {
    const active = full === al.label;
    return `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;border:1px solid rgba(148,163,184,0.16);background:${active ? "rgba(250,204,21,0.10)" : "transparent"};padding:4px;text-align:center;">
      <div style="font-size:17px;font-weight:800;color:${active ? "#fef08a" : "rgba(203,213,225,0.48)"};">${code}</div>
      <div style="font-size:10px;color:${active ? "#fde68a" : "rgba(148,163,184,0.42)"};margin-top:2px;">${full}</div>
    </div>`;
  }).join("");

  const modTxt = al.pricePct === 0
    ? ""
    : `<span style="font-size:12px;color:${al.pricePct < 0 ? "#86efac" : "#fca5a5"};margin-left:8px;">${al.pricePct < 0 ? `${al.pricePct}%` : `+${al.pricePct}%`} shop</span>`;
  const watchWarn = al.goodEvil <= 33
    ? `<div style="margin-top:6px;padding:5px 10px;border-radius:8px;background:rgba(220,38,38,0.18);border:1px solid rgba(248,113,113,0.45);color:#fecaca;font-size:11.5px;">🚨 Guards attack on sight</div>`
    : "";

  host.innerHTML = `
    <div style="display:flex;flex-direction:column;align-items:center;gap:14px;">
      <div style="text-align:center;">
        <span style="font-size:20px;font-weight:800;color:#fef08a;">${esc(al.label)}</span>${modTxt}
        ${watchWarn}
      </div>

      <div style="position:relative;width:min(78vw, 390px);height:min(78vw, 390px);display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(3,1fr);background:rgba(15,23,42,0.88);border:1.5px solid rgba(250,204,21,0.5);border-radius:10px;overflow:hidden;box-shadow:0 12px 32px rgba(0,0,0,0.45);">
        ${cells}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;">
          ${segsSvg}
          ${dotsSvg}
          <circle cx="${cur.x}" cy="${cur.y}" r="3.4" fill="#facc15" stroke="#1e1b4b" stroke-width="1.2" />
          <circle cx="${cur.x}" cy="${cur.y}" r="6.2" fill="none" stroke="#facc15" stroke-opacity="0.45" stroke-width="0.9" />
        </svg>
      </div>
    </div>
  `;
}

export function openAlignmentModal() {
  let modal = document.getElementById("alignment-modal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "alignment-modal";
    modal.className = "modal-backdrop";
    modal.style.cssText = "position:fixed;inset:0;z-index:1200;display:flex;align-items:center;justify-content:center;background:rgba(2,6,23,0.78);backdrop-filter:blur(4px);padding:16px;";
    modal.innerHTML = `
      <div style="position:relative;width:min(92vw, 450px);max-height:92vh;overflow:auto;background:#0f172a;border:1.5px solid rgba(250,204,21,0.35);border-radius:14px;padding:18px 20px 22px;box-shadow:0 24px 60px rgba(0,0,0,0.65);color:#e2e8f0;">
        <button id="btn-close-alignment" type="button" title="Close" style="position:absolute;top:12px;right:12px;background:transparent;color:#94a3b8;border:none;font-size:18px;line-height:1;padding:4px 8px;cursor:pointer;">✕</button>
        <div id="alignment-modal-body"></div>
      </div>
    `;
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.style.display = "none";
    });
    document.body.appendChild(modal);
    document.getElementById("btn-close-alignment").onclick = () => { modal.style.display = "none"; };
  }
  renderAlignmentModalContent();
  modal.style.display = "flex";
}

if (typeof document !== "undefined") {
  const alignBtn = document.getElementById("btn-alignment");
  if (alignBtn) {
    alignBtn.onclick = () => {
      const pop = document.getElementById("menu-pop");
      if (pop) pop.classList.add("hidden");
      openAlignmentModal();
    };
  }
}

// ============================================================================
// Full-World Kingdom Atlas (Parchment Cartography, Pan/Zoom, Roads & Pins)
// ============================================================================
const WM_BASE_W = 960;
const WM_BASE_H = 565;
const WM_DEFAULT_ZOOM = 2.2;
const WM_MIN_ZOOM = 1;
const WM_MAX_ZOOM = 5;

export function getOpeningTownHex(nodesObj = store.atlasState?.nodes) {
  const list = Array.isArray(nodesObj) ? nodesObj : Object.values(nodesObj || {});
  const found = list.find((n) => n && typeof n.q === "number" && typeof n.r === "number" && (
    n.id === "aldervale" || /aldervale/i.test(String(n.name || ""))
  )) || list.find((n) => n && typeof n.q === "number" && typeof n.r === "number" && wrapQ(n.q) === 0 && n.r === 0);
  if (found) {
    return { q: wrapQ(found.q), r: clampR(found.r), name: found.name || "Aldervale" };
  }
  return { q: 0, r: 0, name: "Aldervale" };
}

export function clampWorldMapView(view = {}, canvasW = WM_BASE_W, canvasH = WM_BASE_H) {
  const W = typeof WORLD_WIDTH === "number" ? WORLD_WIDTH : 192;
  const MR = typeof MAX_R === "number" ? MAX_R : 56;
  const H = MR * 2 + 1;
  const rawZ = Number(view.zoom);
  const zoom = Math.max(WM_MIN_ZOOM, Math.min(WM_MAX_ZOOM, Number.isFinite(rawZ) && rawZ > 0 ? rawZ : WM_DEFAULT_ZOOM));
  const rawQ = Number.isFinite(Number(view.centerQ)) ? Number(view.centerQ) : 0;
  const centerQ = ((rawQ % W) + W) % W;
  const rawR = Number.isFinite(Number(view.centerR)) ? Number(view.centerR) : 0;
  const maxCenterR = Math.max(0, MR - (H / (2 * zoom)) + 3);
  const centerR = Math.max(-maxCenterR, Math.min(maxCenterR, rawR));
  return { zoom, centerQ, centerR, canvasW, canvasH };
}

export function projectWorldMapHex(q, r, view = {}, canvasW = WM_BASE_W, canvasH = WM_BASE_H) {
  const W = typeof WORLD_WIDTH === "number" ? WORLD_WIDTH : 192;
  const MR = typeof MAX_R === "number" ? MAX_R : 56;
  const H = MR * 2 + 1;
  const zoom = Math.max(WM_MIN_ZOOM, Math.min(WM_MAX_ZOOM, Number(view.zoom) || 1));
  const cellW = (canvasW / W) * zoom;
  const cellH = (canvasH / H) * zoom;
  const cq = Number.isFinite(Number(view.centerQ)) ? Number(view.centerQ) : 0;
  const cr = Number.isFinite(Number(view.centerR)) ? Number(view.centerR) : 0;
  const wq = wrapQ(q);
  const dq = shortestDeltaQ(cq, wq);
  const dr = r - cr;
  return {
    x: canvasW / 2 + dq * cellW,
    y: canvasH / 2 + dr * cellH,
    cellW,
    cellH,
    dq,
    dr,
  };
}

export function unprojectWorldMapPx(sx, sy, view = {}, canvasW = WM_BASE_W, canvasH = WM_BASE_H) {
  const W = typeof WORLD_WIDTH === "number" ? WORLD_WIDTH : 192;
  const MR = typeof MAX_R === "number" ? MAX_R : 56;
  const H = MR * 2 + 1;
  const zoom = Math.max(WM_MIN_ZOOM, Math.min(WM_MAX_ZOOM, Number(view.zoom) || 1));
  const cellW = (canvasW / W) * zoom;
  const cellH = (canvasH / H) * zoom;
  const cq = Number.isFinite(Number(view.centerQ)) ? Number(view.centerQ) : 0;
  const cr = Number.isFinite(Number(view.centerR)) ? Number(view.centerR) : 0;
  const dq = (sx - canvasW / 2) / cellW;
  const dr = (sy - canvasH / 2) / cellH;
  return {
    q: wrapQ(Math.round(cq + dq)),
    r: clampR(Math.round(cr + dr)),
  };
}

function _isHexRevealed(revSet, q, r, W) {
  const wq = wrapQ(q);
  const signedQ = wq > W / 2 ? wq - W : wq;
  return revSet.has(`${wq},${r}`) || revSet.has(`${signedQ},${r}`);
}

export function collectWorldMapPins(opts = {}) {
  const W = typeof WORLD_WIDTH === "number" ? WORLD_WIDTH : 192;
  const playerPos = opts.playerPos || store.atlasState?.playerPos || { q: 0, r: 0 };
  const pq = wrapQ(playerPos.q);
  const pr = clampR(playerPos.r);
  const nodesObj = opts.nodes !== undefined ? opts.nodes : (store.atlasState?.nodes || {});
  const revRaw = opts.revealed !== undefined ? opts.revealed : (store.atlasState?.revealed || []);
  const revSet = revRaw instanceof Set ? revRaw : new Set(Array.isArray(revRaw) ? revRaw : []);
  const homeBase = opts.homeBase !== undefined ? opts.homeBase : store.homeBase;
  const leads = opts.leads !== undefined ? opts.leads : (store.leads || []);
  const tracked = opts.tracked !== undefined ? opts.tracked : getTrackedLead();
  const layers = {
    roads: true,
    sites: true,
    labels: true,
    ...(opts.layers && typeof opts.layers === "object" ? opts.layers : {}),
  };

  const hasHome = Boolean(homeBase && !homeBase.packed && typeof homeBase.q === "number" && typeof homeBase.r === "number");
  const homeWq = hasHome ? wrapQ(homeBase.q) : null;
  const homeR = hasHome ? clampR(homeBase.r) : null;

  const isTurnIn = Boolean(tracked && tracked.kind === "contract" && tracked.status === "ready");
  const trackedQ = tracked ? (isTurnIn ? tracked.turnInQ : tracked.targetQ) : null;
  const trackedR = tracked ? (isTurnIn ? tracked.turnInR : tracked.targetR) : null;
  const hasTracked = Boolean(tracked && typeof trackedQ === "number" && typeof trackedR === "number");

  const pins = [];

  // 1. Revealed Landmarks & Settlements
  const nodeList = Array.isArray(nodesObj) ? nodesObj : Object.values(nodesObj || {});
  for (const n of nodeList) {
    if (!n || typeof n.q !== "number" || typeof n.r !== "number") continue;
    const wq = wrapQ(n.q);
    const rr = clampR(n.r);
    if (hasHome && wq === homeWq && rr === homeR) continue;
    if (!_isHexRevealed(revSet, wq, rr, W)) continue;
    const cat = classifyLandmarkCategory(n);
    const isSettlement = cat === "town" || cat === "castle";
    if (!isSettlement && !layers.sites) continue;
    const color = isSettlement ? "#fbbf24" : ((cat === "camp" || cat === "tower") ? "#94a3b8" : "#c084fc");
    pins.push({
      key: `lm:${wq},${rr}`,
      id: n.id || `town_${wq}_${rr}`,
      kind: isSettlement ? "settlement" : "landmark",
      cat,
      name: n.name || (isSettlement ? "Settlement" : "Landmark"),
      q: wq,
      r: rr,
      color,
      trackable: true,
      distHexes: axialDist({ q: pq, r: pr }, { q: wq, r: rr }),
      bearing: compassBearing({ q: pq, r: pr }, { q: wq, r: rr }),
    });
  }

  // 2. Home Settlement (always visible once founded)
  if (hasHome) {
    pins.push({
      key: "home_base",
      id: "home_base",
      kind: "home",
      name: homeBase.name || "Home Settlement",
      q: homeWq,
      r: homeR,
      color: "#34d399",
      trackable: true,
      distHexes: axialDist({ q: pq, r: pr }, { q: homeWq, r: homeR }),
      bearing: compassBearing({ q: pq, r: pr }, { q: homeWq, r: homeR }),
    });
  }

  // 3. Active Treasure Map gold X markers (visible over fog of war)
  for (const l of (leads || [])) {
    if (!l || l.source !== "treasure_map" || l.status === "done") continue;
    if (typeof l.targetQ !== "number" || typeof l.targetR !== "number") continue;
    const tq = wrapQ(l.targetQ);
    const tr = clampR(l.targetR);
    pins.push({
      key: `tmap:${l.id || `${tq},${tr}`}`,
      id: l.id || `tmap_${tq}_${tr}`,
      kind: "treasure",
      name: l.targetName || l.text || "Buried Treasure",
      q: tq,
      r: tr,
      color: "#facc15",
      trackable: true,
      distHexes: axialDist({ q: pq, r: pr }, { q: tq, r: tr }),
      bearing: compassBearing({ q: pq, r: pr }, { q: tq, r: tr }),
    });
  }

  // 4. Tracked Quest / Compass Target (always pinned & prominent)
  if (hasTracked) {
    const tq = wrapQ(trackedQ);
    const tr = clampR(trackedR);
    const labelBase = isTurnIn
      ? `Turn In: ${tracked.turnInName || "Quest"}`
      : (tracked.targetName || tracked.text || "Tracked Target");
    pins.push({
      key: `tracked:${tq},${tr}`,
      id: tracked.id || `tracked_${tq}_${tr}`,
      kind: "tracked",
      name: String(labelBase),
      q: tq,
      r: tr,
      color: isTurnIn ? "#4ade80" : "#fde047",
      trackable: false,
      distHexes: axialDist({ q: pq, r: pr }, { q: tq, r: tr }),
      bearing: compassBearing({ q: pq, r: pr }, { q: tq, r: tr }),
    });
  }

  // 5. Player position (topmost)
  pins.push({
    key: "player",
    id: "player",
    kind: "player",
    name: "You",
    q: pq,
    r: pr,
    color: "#ef4444",
    trackable: false,
    distHexes: 0,
    bearing: "",
  });

  return pins;
}

export function initWorldOverviewMap() {
  if (typeof document === "undefined" || document.getElementById("ew-worldmap-modal")) return;

  const style = document.createElement("style");
  style.id = "ew-worldmap-style";
  style.textContent = `
    #ew-worldmap-menu-btn {
      display: block;
      width: 100%;
      text-align: left;
      padding: 7px 11px;
      border-radius: 8px;
      border: 1px solid #c99738;
      background: linear-gradient(180deg, #43311c 0%, #2d2012 100%);
      color: #fef3c7;
      font: 700 12px system-ui, sans-serif;
      cursor: pointer;
      margin-top: 6px;
    }
    #ew-worldmap-menu-btn:hover {
      background: linear-gradient(180deg, #5a4122 0%, #3d2c17 100%);
      border-color: #facc15;
    }
    #ew-worldmap-modal {
      position: fixed;
      inset: 0;
      z-index: 9900;
      display: none;
      align-items: center;
      justify-content: center;
      background: rgba(8, 6, 4, 0.84);
      backdrop-filter: blur(4px);
      padding: 12px;
    }
    #ew-worldmap-modal.open { display: flex; }
    #ew-worldmap-card {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 9px;
      padding: 14px 16px 12px;
      border-radius: 12px;
      background: linear-gradient(168deg, #2b2116 0%, #1d150e 100%);
      border: 1.5px solid #c99738;
      box-shadow: 0 22px 54px rgba(0, 0, 0, 0.78), inset 0 0 34px rgba(201, 151, 56, 0.14), inset 0 1px 0 rgba(254, 243, 199, 0.16);
      max-width: 96vw;
      max-height: 94vh;
      color: #f4e6c8;
      font-family: system-ui, -apple-system, sans-serif;
    }
    #ew-worldmap-header {
      width: 100%;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding-bottom: 8px;
      border-bottom: 1px solid rgba(201, 151, 56, 0.28);
    }
    .ew-wm-title-wrap {
      display: inline-flex;
      align-items: center;
      gap: 10px;
    }
    .ew-wm-title {
      font-family: "Cinzel", Georgia, serif;
      font-size: 16px;
      font-weight: 700;
      letter-spacing: 0.06em;
      color: #fef3c7;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.55);
    }
    #ew-worldmap-charted {
      padding: 2px 9px;
      border-radius: 999px;
      border: 1px solid rgba(201, 151, 56, 0.42);
      background: rgba(12, 9, 6, 0.52);
      color: #fde68a;
      font-size: 11px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .ew-wm-toolbar {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 5px;
    }
    .ew-wm-btn {
      padding: 4px 10px;
      border-radius: 6px;
      border: 1px solid #b98b34;
      background: linear-gradient(180deg, #43311c 0%, #2b1f11 100%);
      color: #fef3c7;
      font: 700 11.5px system-ui, sans-serif;
      cursor: pointer;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(254, 243, 199, 0.12);
    }
    .ew-wm-btn:hover {
      background: linear-gradient(180deg, #5a4122 0%, #3d2c17 100%);
      border-color: #facc15;
      color: #fffbeb;
    }
    .ew-wm-btn.icon {
      min-width: 26px;
      padding: 4px 7px;
      text-align: center;
    }
    #ew-worldmap-zoom-val {
      min-width: 36px;
      text-align: center;
      font-size: 11.5px;
      font-weight: 700;
      color: #d6c5a3;
      font-variant-numeric: tabular-nums;
    }
    .ew-wm-sep {
      width: 1px;
      height: 18px;
      background: rgba(201, 151, 56, 0.28);
      margin: 0 2px;
    }
    #ew-worldmap-canvas {
      display: block;
      width: min(90vw, 1080px);
      height: auto;
      aspect-ratio: 192 / 113;
      border-radius: 7px;
      border: 1.5px solid rgba(201, 151, 56, 0.48);
      background: #14100b;
      cursor: grab;
      touch-action: none;
    }
    #ew-worldmap-canvas.dragging { cursor: grabbing; }
    #ew-worldmap-footer {
      width: 100%;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding-top: 2px;
    }
    .ew-wm-legend {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 9px;
      font-size: 11px;
      font-weight: 600;
      color: #d6c5a3;
    }
    .ew-wm-legend span {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .ew-wm-legend i {
      display: inline-block;
      width: 8px;
      height: 8px;
      border-radius: 999px;
      border: 1px solid #14100b;
    }
    .ew-wm-legend i.sq { border-radius: 1.5px; }
    #ew-worldmap-status {
      font-size: 11.5px;
      font-weight: 700;
      color: #fde68a;
      min-height: 16px;
      text-align: center;
      flex: 1 1 180px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .ew-wm-layers {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .ew-wm-layer-btn {
      padding: 3px 8px;
      border-radius: 999px;
      border: 1px solid rgba(201, 151, 56, 0.45);
      background: rgba(67, 49, 28, 0.8);
      color: #fef3c7;
      font: 700 10.5px system-ui, sans-serif;
      cursor: pointer;
    }
    .ew-wm-layer-btn:hover { border-color: #facc15; }
    .ew-wm-layer-btn.off {
      opacity: 0.4;
      background: rgba(12, 9, 6, 0.5);
      text-decoration: line-through;
    }
  `;
  document.head.appendChild(style);

  const btn = document.createElement("button");
  btn.id = "ew-worldmap-menu-btn";
  btn.type = "button";
  btn.textContent = "🗺 World Map (M)";

  function mountWorldMapInMenu() {
    if (document.getElementById("ew-worldmap-menu-btn")) return;
    const menuEl = document.getElementById("menu-pop");
    if (!menuEl) return;
    const resetBtn = document.getElementById("btn-reset");
    if (resetBtn && resetBtn.parentElement === menuEl) {
      menuEl.insertBefore(btn, resetBtn);
    } else {
      menuEl.appendChild(btn);
    }
  }
  mountWorldMapInMenu();
  const menuObserver = new MutationObserver(() => mountWorldMapInMenu());
  menuObserver.observe(document.body, { childList: true, subtree: true });

  const modal = document.createElement("div");
  modal.id = "ew-worldmap-modal";
  modal.innerHTML = `
    <div id="ew-worldmap-card" role="dialog" aria-modal="true" aria-label="Kingdom Map">
      <div id="ew-worldmap-header">
        <div class="ew-wm-title-wrap">
          <span class="ew-wm-title">Kingdom Map</span>
          <span id="ew-worldmap-charted">0.0% Charted</span>
        </div>
        <div class="ew-wm-toolbar">
          <button id="ew-wm-origin" type="button" class="ew-wm-btn" title="Center on opening town">Aldervale</button>
          <button id="ew-wm-you" type="button" class="ew-wm-btn" title="Center on your position">You</button>
          <button id="ew-wm-fit" type="button" class="ew-wm-btn" title="Show entire kingdom">Fit</button>
          <span class="ew-wm-sep"></span>
          <button id="ew-wm-zoom-out" type="button" class="ew-wm-btn icon" title="Zoom out">−</button>
          <span id="ew-worldmap-zoom-val">2.2×</span>
          <button id="ew-wm-zoom-in" type="button" class="ew-wm-btn icon" title="Zoom in">+</button>
          <span class="ew-wm-sep"></span>
          <button id="ew-worldmap-close" type="button" class="ew-wm-btn">Close (Esc)</button>
        </div>
      </div>
      <canvas id="ew-worldmap-canvas" width="${WM_BASE_W}" height="${WM_BASE_H}"></canvas>
      <div id="ew-worldmap-footer">
        <div class="ew-wm-legend">
          <span><i style="background:#ef4444;border-color:#fff"></i>You</span>
          <span><i style="background:#fde047"></i>Quest</span>
          <span><i style="background:#34d399"></i>Home</span>
          <span><i class="sq" style="background:#fbbf24"></i>Town</span>
          <span><i style="background:#c084fc"></i>Site</span>
          <span><b style="color:#facc15;font-size:10px">✕</b>Map</span>
        </div>
        <div id="ew-worldmap-status">Drag to pan · Scroll to zoom · Click a pin to track</div>
        <div class="ew-wm-layers">
          <button type="button" class="ew-wm-layer-btn" data-wm-layer="roads" aria-pressed="true">Roads</button>
          <button type="button" class="ew-wm-layer-btn" data-wm-layer="sites" aria-pressed="true">Sites</button>
          <button type="button" class="ew-wm-layer-btn" data-wm-layer="labels" aria-pressed="true">Labels</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const canvas = document.getElementById("ew-worldmap-canvas");
  const ctx = canvas.getContext("2d");
  const chartedEl = document.getElementById("ew-worldmap-charted");
  const zoomValEl = document.getElementById("ew-worldmap-zoom-val");
  const statusEl = document.getElementById("ew-worldmap-status");
  const originBtn = document.getElementById("ew-wm-origin");

  const dpr = Math.min(typeof window !== "undefined" ? (window.devicePixelRatio || 1) : 1, 2);
  canvas.width = Math.round(WM_BASE_W * dpr);
  canvas.height = Math.round(WM_BASE_H * dpr);

  const BIOME_COLORS = {
    forest: "#4f7a4e",
    mtn: "#7a7368",
    crag: "#524a44",
    arctic_mtn: "#d8e6f2",
    moor: "#8c8256",
    meadow: "#8db05d",
    swamp: "#546b47",
    taiga: "#537564",
    tundra: "#b5c7cc",
    badlands: "#a86c4d",
    river: "#3b82a6",
    ford: "#6ea8bd",
    lake: "#2d6f96",
    sea: "#1f4e73",
  };

  let wmView = { zoom: WM_DEFAULT_ZOOM, centerQ: 0, centerR: 0 };
  const wmLayers = { roads: true, sites: true, labels: true };
  let cachedTiles = [];
  let cachedTileMap = new Map();
  let cachedRoads = [];
  let cachedPins = [];
  let hoveredPin = null;
  let statusOverride = "";
  let dragging = false;
  let dragMoved = false;
  let lastPtrX = 0;
  let lastPtrY = 0;

  function rebuildCache() {
    const W = typeof WORLD_WIDTH === "number" ? WORLD_WIDTH : 192;
    const MR = typeof MAX_R === "number" ? MAX_R : 56;
    const H = MR * 2 + 1;
    const revList = Array.isArray(store.atlasState?.revealed) ? store.atlasState.revealed : [];
    const revSet = new Set(revList);

    cachedTiles = [];
    cachedTileMap = new Map();
    for (let ry = 0; ry < H; ry++) {
      const r = ry - MR;
      for (let q = 0; q < W; q++) {
        if (!_isHexRevealed(revSet, q, r, W)) continue;
        const b = typeof biomeAt === "function" ? biomeAt(q, r) : "forest";
        const color = BIOME_COLORS[b] || "#4f7a4e";
        cachedTiles.push({ q, r, color });
        cachedTileMap.set(`${q},${r}`, { biome: b, color });
      }
    }

    cachedRoads = [];
    const edges = typeof getOverworldRoadEdges === "function" ? getOverworldRoadEdges() : [];
    for (const e of (edges || [])) {
      if (!e || !e.a || !e.b) continue;
      const aq = wrapQ(e.a.q), ar = clampR(e.a.r);
      const bq = wrapQ(e.b.q), br = clampR(e.b.r);
      if (!_isHexRevealed(revSet, aq, ar, W) && !_isHexRevealed(revSet, bq, br, W)) continue;
      cachedRoads.push({ aq, ar, bq, br });
    }

    const pct = Math.min(100, (cachedTiles.length / (W * H)) * 100).toFixed(1);
    if (chartedEl) chartedEl.textContent = `${pct}% Charted`;

    const origin = getOpeningTownHex();
    if (originBtn) originBtn.textContent = origin.name.slice(0, 14);
  }

  function _drawStar(x, y, outerR, innerR) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const ang = -Math.PI / 2 + i * (Math.PI / 4);
      const rad = i % 2 === 0 ? outerR : innerR;
      const px = x + Math.cos(ang) * rad;
      const py = y + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function _drawCompassRose(x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = "rgba(18, 13, 9, 0.72)";
    ctx.strokeStyle = "rgba(201, 151, 56, 0.55)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, r + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 4-point rose star
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2);
      ctx.fillStyle = i === 0 ? "#fde047" : "#c99738";
      ctx.beginPath();
      ctx.moveTo(0, -r + 2);
      ctx.lineTo(3.5, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = i === 0 ? "#b98b34" : "#6e5021";
      ctx.beginPath();
      ctx.moveTo(0, -r + 2);
      ctx.lineTo(-3.5, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.font = "700 9px Cinzel, Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fef3c7";
    ctx.fillText("N", 0, -r - 10);
    ctx.restore();
  }

  function renderWorldMap() {
    const W = typeof WORLD_WIDTH === "number" ? WORLD_WIDTH : 192;
    const MR = typeof MAX_R === "number" ? MAX_R : 56;
    const H = MR * 2 + 1;
    const cw = WM_BASE_W;
    const ch = WM_BASE_H;
    const cellW = (cw / W) * wmView.zoom;
    const cellH = (ch / H) * wmView.zoom;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Aged dark-vellum uncharted backdrop
    const bg = ctx.createRadialGradient(cw / 2, ch / 2, 60, cw / 2, ch / 2, Math.max(cw, ch) * 0.65);
    bg.addColorStop(0, "#1e1710");
    bg.addColorStop(1, "#120e0a");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cw, ch);

    // Subtle sepia cartography grid every 12 hexes
    ctx.save();
    ctx.strokeStyle = "rgba(201, 151, 56, 0.08)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let q = 0; q < W; q += 12) {
      const p = projectWorldMapHex(q, 0, wmView, cw, ch);
      if (p.x >= -2 && p.x <= cw + 2) {
        const gx = Math.round(p.x) + 0.5;
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, ch);
      }
    }
    for (let r = -48; r <= 48; r += 12) {
      const p = projectWorldMapHex(wmView.centerQ, r, wmView, cw, ch);
      if (p.y >= -2 && p.y <= ch + 2) {
        const gy = Math.round(p.y) + 0.5;
        ctx.moveTo(0, gy);
        ctx.lineTo(cw, gy);
      }
    }
    ctx.stroke();

    // Subtle equator latitude rule
    const eq = projectWorldMapHex(wmView.centerQ, 0, wmView, cw, ch);
    if (eq.y >= 0 && eq.y <= ch) {
      ctx.strokeStyle = "rgba(201, 151, 56, 0.16)";
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(0, Math.round(eq.y) + 0.5);
      ctx.lineTo(cw, Math.round(eq.y) + 0.5);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    // Revealed biome tiles
    const drawW = Math.ceil(cellW + 0.8);
    const drawH = Math.ceil(cellH + 0.8);
    for (const t of cachedTiles) {
      const p = projectWorldMapHex(t.q, t.r, wmView, cw, ch);
      if (p.x + cellW < -4 || p.x - cellW > cw + 4 || p.y + cellH < -4 || p.y - cellH > ch + 4) continue;
      ctx.fillStyle = t.color;
      ctx.fillRect(p.x - cellW / 2, p.y - cellH / 2, drawW, drawH);
    }

    // Revealed roads
    if (wmLayers.roads && cachedRoads.length) {
      ctx.save();
      ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(62, 42, 22, 0.85)";
      ctx.lineWidth = Math.max(2.2, Math.min(4.2, wmView.zoom * 1.4));
      ctx.beginPath();
      for (const e of cachedRoads) {
        const a = projectWorldMapHex(e.aq, e.ar, wmView, cw, ch);
        const b = projectWorldMapHex(e.bq, e.br, wmView, cw, ch);
        if (Math.abs(b.x - a.x) > cw * 0.5) continue;
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();

      ctx.strokeStyle = "#dfd0a8";
      ctx.lineWidth = Math.max(1.1, Math.min(2.2, wmView.zoom * 0.72));
      ctx.stroke();
      ctx.restore();
    }

    // Pins (landmarks, Home Base, Treasure Maps, Tracked Quest, Player)
    cachedPins = collectWorldMapPins({ layers: wmLayers });
    const showLabels = wmLayers.labels && wmView.zoom >= 1.55;

    for (const pin of cachedPins) {
      const p = projectWorldMapHex(pin.q, pin.r, wmView, cw, ch);
      pin._sx = p.x;
      pin._sy = p.y;
      if (p.x < -30 || p.x > cw + 30 || p.y < -30 || p.y > ch + 30) continue;

      const isHov = hoveredPin && hoveredPin.key === pin.key;
      ctx.save();
      if (pin.kind === "settlement") {
        const s = Math.max(6, Math.min(9.5, 4.8 + wmView.zoom * 1.2));
        ctx.fillStyle = pin.color;
        ctx.strokeStyle = "#181008";
        ctx.lineWidth = 1.6;
        ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
        ctx.strokeRect(p.x - s / 2, p.y - s / 2, s, s);
      } else if (pin.kind === "landmark") {
        const rad = Math.max(3.4, Math.min(5.2, 2.8 + wmView.zoom * 0.55));
        ctx.fillStyle = pin.color;
        ctx.strokeStyle = "#181008";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (pin.kind === "home") {
        const sz = Math.max(6, Math.min(9, 4.8 + wmView.zoom * 0.9));
        ctx.fillStyle = pin.color;
        ctx.strokeStyle = "#08291f";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - sz);
        ctx.lineTo(p.x + sz * 0.85, p.y - sz * 0.15);
        ctx.lineTo(p.x + sz * 0.65, p.y + sz * 0.72);
        ctx.lineTo(p.x - sz * 0.65, p.y + sz * 0.72);
        ctx.lineTo(p.x - sz * 0.85, p.y - sz * 0.15);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (pin.kind === "treasure") {
        const r = Math.max(5.5, Math.min(8, 4.8 + wmView.zoom * 0.7));
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(28, 18, 8, 0.82)";
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = "#facc15";
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(p.x - r * 0.48, p.y - r * 0.48);
        ctx.lineTo(p.x + r * 0.48, p.y + r * 0.48);
        ctx.moveTo(p.x + r * 0.48, p.y - r * 0.48);
        ctx.lineTo(p.x - r * 0.48, p.y + r * 0.48);
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else if (pin.kind === "tracked") {
        ctx.fillStyle = pin.color;
        ctx.globalAlpha = 0.22;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = pin.color;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = pin.color;
        ctx.strokeStyle = "#181008";
        ctx.lineWidth = 1.7;
        _drawStar(p.x, p.y, 9.5, 4.4);
        ctx.fill();
        ctx.stroke();
      } else if (pin.kind === "player") {
        const rad = Math.max(5.2, Math.min(7.5, 4.5 + wmView.zoom * 0.6));
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
        ctx.fillStyle = "#ef4444";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#fefce8";
        ctx.stroke();
      }

      if (isHov) {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, pin.kind === "tracked" ? 16 : 11, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      if (showLabels && !isHov && (pin.kind === "settlement" || pin.kind === "home" || pin.kind === "tracked")) {
        const label = pin.name.slice(0, 18);
        ctx.save();
        ctx.font = "700 10.5px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        const tw = ctx.measureText(label).width + 8;
        const lx = Math.max(tw / 2 + 4, Math.min(cw - tw / 2 - 4, p.x));
        const ly = p.y - (pin.kind === "tracked" ? 14 : 9);
        ctx.fillStyle = "rgba(18, 13, 9, 0.84)";
        ctx.fillRect(lx - tw / 2, ly - 13, tw, 14);
        ctx.fillStyle = pin.kind === "tracked" ? "#fef08a" : (pin.kind === "home" ? "#d1fae5" : "#fef3c7");
        ctx.fillText(label, lx, ly - 1);
        ctx.restore();
      }
    }

    // Hovered pin callout tooltip (always on top)
    if (hoveredPin && typeof hoveredPin._sx === "number") {
      const sub = hoveredPin.kind === "player"
        ? `Current Position (${hoveredPin.q}, ${hoveredPin.r})`
        : `${fmtMiles(hoveredPin.distHexes)} ${hoveredPin.bearing}${hoveredPin.trackable ? " · Click to track" : ""}`;
      ctx.save();
      ctx.font = "700 12px system-ui, sans-serif";
      const w1 = ctx.measureText(hoveredPin.name).width;
      ctx.font = "600 10.5px system-ui, sans-serif";
      const w2 = ctx.measureText(sub).width;
      const bw = Math.max(w1, w2) + 18;
      const bh = 36;
      const bx = Math.max(8, Math.min(cw - bw - 8, hoveredPin._sx - bw / 2));
      const by = Math.max(8, hoveredPin._sy - bh - 16);
      ctx.fillStyle = "rgba(26, 19, 13, 0.96)";
      ctx.strokeStyle = hoveredPin.color || "#c99738";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 6);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "700 12px system-ui, sans-serif";
      ctx.fillStyle = "#fef3c7";
      ctx.fillText(hoveredPin.name, bx + bw / 2, by + 12);
      ctx.font = "600 10.5px system-ui, sans-serif";
      ctx.fillStyle = "#d6c5a3";
      ctx.fillText(sub, bx + bw / 2, by + 26);
      ctx.restore();
    }

    // Corner compass rose
    _drawCompassRose(cw - 38, ch - 38, 19);

    if (zoomValEl) zoomValEl.textContent = `${wmView.zoom.toFixed(1)}×`;
  }

  function _toCanvasPos(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((ev.clientX - rect.left) / Math.max(1, rect.width)) * WM_BASE_W,
      y: ((ev.clientY - rect.top) / Math.max(1, rect.height)) * WM_BASE_H,
    };
  }

  function _hitPin(sx, sy) {
    let best = null;
    let bestD = 12;
    for (let i = cachedPins.length - 1; i >= 0; i--) {
      const p = cachedPins[i];
      if (!p || typeof p._sx !== "number") continue;
      const d = Math.hypot(sx - p._sx, sy - p._sy);
      if (d <= bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  function setStatus(txt) {
    if (statusEl) statusEl.textContent = txt;
  }

  function applyView(next) {
    wmView = clampWorldMapView(next, WM_BASE_W, WM_BASE_H);
    renderWorldMap();
  }

  function zoomAt(factor, anchorX = WM_BASE_W / 2, anchorY = WM_BASE_H / 2) {
    const W = typeof WORLD_WIDTH === "number" ? WORLD_WIDTH : 192;
    const MR = typeof MAX_R === "number" ? MAX_R : 56;
    const H = MR * 2 + 1;
    const oldCellW = (WM_BASE_W / W) * wmView.zoom;
    const oldCellH = (WM_BASE_H / H) * wmView.zoom;
    const dqBefore = (anchorX - WM_BASE_W / 2) / oldCellW;
    const drBefore = (anchorY - WM_BASE_H / 2) / oldCellH;
    const nextZoom = Math.max(WM_MIN_ZOOM, Math.min(WM_MAX_ZOOM, wmView.zoom * factor));
    const newCellW = (WM_BASE_W / W) * nextZoom;
    const newCellH = (WM_BASE_H / H) * nextZoom;
    applyView({
      zoom: nextZoom,
      centerQ: wmView.centerQ + dqBefore - (anchorX - WM_BASE_W / 2) / newCellW,
      centerR: wmView.centerR + drBefore - (anchorY - WM_BASE_H / 2) / newCellH,
    });
  }

  canvas.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0) return;
    dragging = true;
    dragMoved = false;
    lastPtrX = ev.clientX;
    lastPtrY = ev.clientY;
    canvas.classList.add("dragging");
    canvas.setPointerCapture?.(ev.pointerId);
  });

  canvas.addEventListener("pointermove", (ev) => {
    if (dragging) {
      const dx = ev.clientX - lastPtrX;
      const dy = ev.clientY - lastPtrY;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) dragMoved = true;
      lastPtrX = ev.clientX;
      lastPtrY = ev.clientY;
      const rect = canvas.getBoundingClientRect();
      const sx = (dx / Math.max(1, rect.width)) * WM_BASE_W;
      const sy = (dy / Math.max(1, rect.height)) * WM_BASE_H;
      const W = typeof WORLD_WIDTH === "number" ? WORLD_WIDTH : 192;
      const MR = typeof MAX_R === "number" ? MAX_R : 56;
      const H = MR * 2 + 1;
      const cellW = (WM_BASE_W / W) * wmView.zoom;
      const cellH = (WM_BASE_H / H) * wmView.zoom;
      applyView({
        zoom: wmView.zoom,
        centerQ: wmView.centerQ - sx / cellW,
        centerR: wmView.centerR - sy / cellH,
      });
      return;
    }

    const pt = _toCanvasPos(ev);
    const hit = _hitPin(pt.x, pt.y);
    const changed = (hit?.key || null) !== (hoveredPin?.key || null);
    hoveredPin = hit;
    canvas.style.cursor = hit && hit.trackable ? "pointer" : "grab";
    if (hit) {
      const txt = hit.kind === "player"
        ? `You · (${hit.q}, ${hit.r})`
        : `${hit.name} · ${fmtMiles(hit.distHexes)} ${hit.bearing}${hit.trackable ? " · Click to track" : ""}`;
      setStatus(txt);
    } else if (statusOverride) {
      setStatus(statusOverride);
    } else {
      const hx = unprojectWorldMapPx(pt.x, pt.y, wmView, WM_BASE_W, WM_BASE_H);
      const tile = cachedTileMap.get(`${hx.q},${hx.r}`);
      if (tile) {
        const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
        const d = axialDist(pos, hx);
        const brg = d > 0 ? ` ${compassBearing(pos, hx)}` : "";
        setStatus(`${tile.biome.replace(/_/g, " ")} · ${fmtMiles(d)}${brg}`);
      } else {
        setStatus("Uncharted territory · Drag to pan · Scroll to zoom");
      }
    }
    if (changed) renderWorldMap();
  });

  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    canvas.classList.remove("dragging");
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("pointerleave", () => {
    endDrag();
    if (hoveredPin) {
      hoveredPin = null;
      renderWorldMap();
    }
  });

  canvas.addEventListener("click", (ev) => {
    if (dragMoved) {
      dragMoved = false;
      return;
    }
    const pt = _toCanvasPos(ev);
    const hit = _hitPin(pt.x, pt.y);
    if (!hit || !hit.trackable) return;
    const cur = store.compassTarget;
    if (cur && wrapQ(cur.targetQ) === hit.q && cur.targetR === hit.r) {
      setCompassTarget(null);
      statusOverride = `Cleared tracking for ${hit.name}.`;
    } else {
      setCompassTarget({
        id: hit.id || (hit.kind === "home" ? "home_base" : `town_${hit.q}_${hit.r}`),
        kind: hit.kind === "home" ? "home_base" : (hit.kind === "treasure" ? "treasure_map" : "town"),
        text: hit.kind === "home" ? `🏠 ${hit.name}` : (hit.kind === "treasure" ? `✕ ${hit.name}` : `🧭 ${hit.name}`),
        targetQ: hit.q,
        targetR: hit.r,
        tracked: true,
      });
      statusOverride = `Tracking ${hit.name} on your Radar Compass.`;
    }
    setStatus(statusOverride);
    renderWorldMap();
  });

  canvas.addEventListener("dblclick", (ev) => {
    const pt = _toCanvasPos(ev);
    const hx = unprojectWorldMapPx(pt.x, pt.y, wmView, WM_BASE_W, WM_BASE_H);
    const targetZ = wmView.zoom >= WM_MAX_ZOOM - 0.3 ? WM_DEFAULT_ZOOM : Math.min(WM_MAX_ZOOM, wmView.zoom + 1);
    applyView({ zoom: targetZ, centerQ: hx.q, centerR: hx.r });
  });

  canvas.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    const pt = _toCanvasPos(ev);
    const factor = ev.deltaY < 0 ? 1.18 : 1 / 1.18;
    zoomAt(factor, pt.x, pt.y);
  }, { passive: false });

  originBtn.addEventListener("click", () => {
    const origin = getOpeningTownHex();
    statusOverride = "";
    applyView({ zoom: WM_DEFAULT_ZOOM, centerQ: origin.q, centerR: origin.r });
    setStatus(`Centered on ${origin.name}.`);
  });

  document.getElementById("ew-wm-you").addEventListener("click", () => {
    const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
    statusOverride = "";
    applyView({ zoom: Math.max(wmView.zoom, WM_DEFAULT_ZOOM), centerQ: wrapQ(pos.q), centerR: clampR(pos.r) });
    setStatus("Centered on your position.");
  });

  document.getElementById("ew-wm-fit").addEventListener("click", () => {
    const origin = getOpeningTownHex();
    statusOverride = "";
    applyView({ zoom: 1, centerQ: origin.q, centerR: 0 });
    setStatus("Showing full kingdom.");
  });

  document.getElementById("ew-wm-zoom-in").addEventListener("click", () => zoomAt(1.25));
  document.getElementById("ew-wm-zoom-out").addEventListener("click", () => zoomAt(1 / 1.25));

  modal.querySelectorAll("[data-wm-layer]").forEach((lb) => {
    lb.addEventListener("click", () => {
      const k = lb.dataset.wmLayer;
      if (!k || !(k in wmLayers)) return;
      wmLayers[k] = !wmLayers[k];
      lb.classList.toggle("off", !wmLayers[k]);
      lb.setAttribute("aria-pressed", wmLayers[k] ? "true" : "false");
      renderWorldMap();
    });
  });

  function openMap() {
    rebuildCache();
    const origin = getOpeningTownHex();
    hoveredPin = null;
    statusOverride = "";
    wmView = clampWorldMapView({ zoom: WM_DEFAULT_ZOOM, centerQ: origin.q, centerR: origin.r }, WM_BASE_W, WM_BASE_H);
    setStatus(`Centered on ${origin.name} · Drag to pan · Scroll to zoom`);
    renderWorldMap();
    modal.classList.add("open");
  }
  window.openElderwildWorldMap = openMap;
  function closeMap() {
    dragging = false;
    canvas.classList.remove("dragging");
    modal.classList.remove("open");
  }

  btn.addEventListener("click", () => {
    const pop = document.getElementById("menu-pop");
    if (pop) pop.classList.add("hidden");
    if (modal.classList.contains("open")) closeMap();
    else openMap();
  });
  document.getElementById("ew-worldmap-close").addEventListener("click", closeMap);
  modal.addEventListener("click", (ev) => {
    if (ev.target === modal) closeMap();
  });
  window.closeElderwildWorldMap = closeMap;
  window.toggleElderwildWorldMap = () => {
    if (modal.classList.contains("open")) closeMap();
    else openMap();
  };
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initWorldOverviewMap);
  } else {
    initWorldOverviewMap();
  }
}

export function buildStoryRecapParagraphs() {
  const story = typeof getCurrentStoryChapter === "function" ? getCurrentStoryChapter() : null;
  const chLabel = story ? `Act ${story.act || 1}, Chapter ${story.chapter || 1} — ${story.title || "The Road Ahead"}` : "Frontier Chronicle";
  const summary = (store.storySummary || "").trim();
  const hist = Array.isArray(store.history) ? store.history : [];
  const recentDm = hist
    .filter((line) => typeof line === "string" && line.startsWith("DM:") && !/Error reaching server/i.test(line))
    .slice(-4)
    .map((line) => line.replace(/^DM:\s*/, "").replace(/\[[A-Z_]+:[^\]]*\]/g, "").trim())
    .filter(Boolean);

  const p1 = summary
    ? `${chLabel}. ${summary}`
    : `${chLabel}. Your journey began along the frontier roads around Aldervale, where local rumors, shifting allegiances, and unsettled threats have turned routine travel into a larger test.`;

  const ledger = Array.isArray(store.consequenceLedger) ? store.consequenceLedger.slice(-2) : [];
  const ledgerNote = ledger.length ? ` Lasting marks on the record include ${ledger.join("; ")}.` : "";
  const p2 = recentDm.length
    ? `Most recently, events unfolded around ${recentDm.slice(-2).join(" ")}`.trim() + ledgerNote
    : `No major chronicles have been recorded beyond your opening steps yet.${ledgerNote}`;

  return [p1, p2];
}

export function openNoticeboardModal() {
  const modal = document.getElementById("noticeboard-modal");
  if (!modal) return;

  store.activeVenue = null;
  store.activeInterlocutor = null;

  const gate = typeof ensureChapterGate === "function" ? ensureChapterGate() : (store.chapterGate || { chapter: 1, status: "active" });
  const chNum = Math.max(1, Number(gate.chapter) || 1);
  const allCleared = chNum >= CHAPTER_NOTICEBOARD_POSTS.length && gate.status === "cleared";
  const post = getNoticeboardPostForChapter(chNum, allCleared);
  const loc = viewState.submapTitle || "Town Square";

  const kickerEl = document.getElementById("nb-kicker");
  const titleEl = document.getElementById("nb-title");
  const metaEl = document.getElementById("nb-meta");
  const bodyEl = document.getElementById("nb-body");
  const leadsEl = document.getElementById("nb-leads");
  const refreshBtn = document.getElementById("nb-refresh-recap");

  if (refreshBtn) refreshBtn.style.display = "none";
  if (kickerEl) kickerEl.textContent = post.kicker;
  if (titleEl) titleEl.textContent = `${loc} Noticeboard — ${post.heading}`;
  if (metaEl) {
    metaEl.innerHTML = [
      `<span><strong>Posted In:</strong> ${esc(loc)}</span>`,
      `<span><strong>Main Story:</strong> ${allCleared ? "Complete" : `Chapter ${chNum} of ${CHAPTER_NOTICEBOARD_POSTS.length}`}</span>`
    ].join("");
  }

  if (bodyEl) {
    bodyEl.innerHTML = (post.paragraphs || []).map((p) => `<p>${esc(p)}</p>`).join("");
  }

  if (leadsEl) {
    const reqHtml = `
      <div style="padding:0.75rem 0.9rem;border-radius:8px;background:rgba(234,179,8,0.1);border:1px solid rgba(234,179,8,0.4);color:#fef3c7;">
        <strong style="color:#fde047;">Required to Proceed:</strong> ${esc(post.requirement)}
      </div>
    `;

    const pastCount = allCleared ? CHAPTER_NOTICEBOARD_POSTS.length : Math.max(0, chNum - 1);
    const pastPosts = CHAPTER_NOTICEBOARD_POSTS.slice(0, pastCount).reverse();
    const archiveHtml = pastPosts.length
      ? `
        <details style="margin-top:0.9rem;">
          <summary style="cursor:pointer;color:#cbd5e1;font-weight:700;">📜 Earlier Posted Notices (${pastPosts.length})</summary>
          <div style="margin-top:0.6rem;display:flex;flex-direction:column;gap:0.75rem;">
            ${pastPosts.map((old) => `
              <div style="padding:0.65rem 0.8rem;border-radius:6px;background:rgba(255,255,255,0.03);border:1px solid rgba(212,175,55,0.2);">
                <div style="font-size:0.78rem;color:#eab308;font-weight:700;">Chapter ${old.chapter} — ${esc(old.heading)}</div>
                ${old.paragraphs.map((p) => `<p style="margin:0.4rem 0 0;font-size:0.88rem;line-height:1.5;color:#d6cbb8;">${esc(p)}</p>`).join("")}
              </div>
            `).join("")}
          </div>
        </details>
      `
      : "";

    leadsEl.innerHTML = reqHtml + archiveHtml;
  }

  modal.classList.remove("hidden");
}

export function closeNoticeboardModal() {
  document.getElementById("noticeboard-modal")?.classList.add("hidden");
}

if (typeof document !== "undefined") {
  document.addEventListener("click", (ev) => {
    if (ev.target?.closest?.("#nb-close")) closeNoticeboardModal();
    if (ev.target?.id === "noticeboard-modal") closeNoticeboardModal();
    if (ev.target?.closest?.("#nb-refresh-recap")) {
      import("./dm.js").then(async (m) => {
        if (typeof m.maybeRecap === "function") {
          await m.maybeRecap();
          openNoticeboardModal();
        }
      }).catch(() => {});
    }
  });
}
