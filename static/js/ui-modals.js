// ============================================================================
// Elderwild Secondary Modals: 2D Alignment, World Overview Map & Noticeboard
// ============================================================================
import { store, esc, getCurrentStoryChapter, getAlignmentInfo, ensureChapterGate, CHAPTER_NOTICEBOARD_POSTS, getNoticeboardPostForChapter } from "./state.js";
import { viewState, wrapQ, clampR, MAX_R, biomeAt } from "./world.js";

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
// Full-World Reference Map (Biome Colors + Revealed Hexes Only, No Landmarks)
// ============================================================================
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
      border: 1px solid rgba(250, 204, 21, 0.45);
      background: rgba(15, 23, 42, 0.9);
      color: #fef3c7;
      font: 700 12px system-ui, sans-serif;
      cursor: pointer;
      margin-top: 6px;
    }
    #ew-worldmap-menu-btn:hover { background: rgba(30, 41, 59, 0.95); }
    #ew-worldmap-modal {
      position: fixed;
      inset: 0;
      z-index: 9900;
      display: none;
      align-items: center;
      justify-content: center;
      background: rgba(5, 7, 12, 0.88);
      backdrop-filter: blur(4px);
    }
    #ew-worldmap-modal.open { display: flex; }
    #ew-worldmap-card {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
      padding: 14px 16px;
      border-radius: 12px;
      background: #0f172a;
      border: 1.5px solid rgba(250, 204, 21, 0.5);
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.7);
      max-width: 96vw;
      max-height: 94vh;
    }
    #ew-worldmap-header {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      color: #fef3c7;
      font: 700 13px system-ui, sans-serif;
    }
    #ew-worldmap-close {
      padding: 4px 10px;
      border-radius: 6px;
      border: 1px solid rgba(148, 163, 184, 0.45);
      background: rgba(30, 41, 59, 0.9);
      color: #e2e8f0;
      font: 600 12px system-ui, sans-serif;
      cursor: pointer;
    }
    #ew-worldmap-canvas {
      display: block;
      width: min(90vw, 1152px);
      height: auto;
      aspect-ratio: 192 / 113;
      border-radius: 6px;
      border: 1px solid rgba(148, 163, 184, 0.35);
      background: #090d16;
      image-rendering: pixelated;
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
    <div id="ew-worldmap-card">
      <div id="ew-worldmap-header">
        <span>Kingdom Map — Revealed Biomes</span>
        <button id="ew-worldmap-close" type="button">Close (Esc)</button>
      </div>
      <canvas id="ew-worldmap-canvas" width="960" height="565"></canvas>
    </div>
  `;
  document.body.appendChild(modal);

  const canvas = document.getElementById("ew-worldmap-canvas");
  const ctx = canvas.getContext("2d");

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

  function renderWorldMap() {
    const W = typeof WORLD_WIDTH === "number" ? WORLD_WIDTH : 192;
    const MR = typeof MAX_R === "number" ? MAX_R : 56;
    const H = MR * 2 + 1;
    const cw = canvas.width;
    const ch = canvas.height;
    const cellW = cw / W;
    const cellH = ch / H;

    // Hidden unrevealed backdrop
    ctx.fillStyle = "#090d16";
    ctx.fillRect(0, 0, cw, ch);

    const revList = Array.isArray(store.atlasState?.revealed) ? store.atlasState.revealed : [];
    const revSet = new Set(revList);
    const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
    const pq = typeof wrapQ === "function" ? wrapQ(pos.q) : pos.q;
    const pr = typeof clampR === "function" ? clampR(pos.r) : pos.r;

    // Always draw polar Arctic borders lightly? Leave hidden unless revealed per user rule.
    for (let ry = 0; ry < H; ry++) {
      const r = ry - MR;
      for (let q = 0; q < W; q++) {
        // Check both canonical wrapped q and signed q keys
        const signedQ = q > W / 2 ? q - W : q;
        const isRev = revSet.has(`${q},${r}`) || revSet.has(`${signedQ},${r}`);
        if (!isRev) continue;

        const b = typeof biomeAt === "function" ? biomeAt(q, r) : "forest";
        ctx.fillStyle = BIOME_COLORS[b] || "#4f7a4e";
        ctx.fillRect(q * cellW, ry * cellH, Math.ceil(cellW + 0.5), Math.ceil(cellH + 0.5));
      }
    }

    // Active Treasure Map gold X markers (drawn directly over fog of war)
    (store.leads || []).forEach((l) => {
      if (!l || l.source !== "treasure_map" || l.status === "done") return;
      if (typeof l.targetQ !== "number" || typeof l.targetR !== "number") return;
      const tq = typeof wrapQ === "function" ? wrapQ(l.targetQ) : l.targetQ;
      const tr = typeof clampR === "function" ? clampR(l.targetR) : l.targetR;
      const tx = (tq + 0.5) * cellW;
      const ty = (tr + MR + 0.5) * cellH;
      const sz = Math.max(4.5, cellW * 1.15);
      ctx.save();
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(tx, ty, Math.max(4, cellW * 0.95), 0, Math.PI * 2);
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = "#1c1208";
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#facc15";
      ctx.stroke();
      ctx.restore();
    });

    // Player marker (crisp red dot with white ring)
    const px = (pq + 0.5) * cellW;
    const py = (pr + MR + 0.5) * cellH;
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, Math.max(4, cellW * 0.9), 0, Math.PI * 2);
    ctx.fillStyle = "#ef4444";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
    ctx.restore();
  }

  function openMap() {
    renderWorldMap();
    modal.classList.add("open");
  }
  window.openElderwildWorldMap = openMap;
  function closeMap() {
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
