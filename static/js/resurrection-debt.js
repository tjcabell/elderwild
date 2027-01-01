// ============================================================================
// Elderwild Resurrection Debt Contract & Tracker System
// ============================================================================
import { store, saveState, parseStackItem, formatStackItem } from "./state.js";
import { viewState, axialDist, owHexToPx, biomeAt, compassBearing } from "./world.js";

function _owHexDist(a, b) {
  const dq = (a?.q || 0) - (b?.q || 0);
  const dr = (a?.r || 0) - (b?.r || 0);
  return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
}

let _debtBackfillTried = false;
let _debtReturnDrawerShown = false;

export function extractDebtItemName(debtQuest = "") {
  const s = String(debtQuest || "").trim();
  const m = s.match(/^(?:gather|collect|fetch|find|recover|retrieve|bring|harvest|pluck|claim|acquire|obtain)\s+(?:(?:some|a|an|the|fresh)\s+)*(.+?)(?:\s+(?:from|in|at|near|to|for|by|inside|out of)\b|$)/i);
  let raw = (m ? m[1] : "").replace(/[.,!?;:]+$/, "").trim();
  if (!raw || raw.length > 42) raw = "Silverbloom";
  return raw.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

function _isAtAldervale() {
  const pPos = store.atlasState?.playerPos;
  const onAldervaleHex = Boolean(pPos && pPos.q === 0 && pPos.r === 0);
  if (viewState.mode === "overworld") return onAldervaleHex;
  if (viewState.mode === "explore") {
    const title = String(viewState.submapTitle || "");
    return /aldervale/i.test(title) || onAldervaleHex;
  }
  return false;
}

function _debtItemContainers(c) {
  if (!c) return [];
  return [
    c.backpack,
    c.pack,
    c.inventory,
    c.items,
    c.slots?.backpack,
    c.slots?.pack,
  ].filter(Array.isArray);
}

function _entryMatchesItem(entry, targetLower) {
  if (typeof entry === "string") return entry.trim().toLowerCase() === targetLower;
  if (entry && typeof entry === "object") {
    const nm = String(entry.name || entry.label || entry.item || "").trim().toLowerCase();
    return nm === targetLower;
  }
  return false;
}

function _hasDebtItem(c, itemName) {
  const tgt = String(itemName || "").trim().toLowerCase();
  if (!tgt) return false;
  return _debtItemContainers(c).some((arr) => arr.some((e) => _entryMatchesItem(e, tgt)));
}

export function _removeDebtItem(c, itemName) {
  const tgt = String(itemName || "").trim().toLowerCase();
  if (!tgt || !c) return false;
  // Prefer fixed-slot backpack removal without shrinking array length
  const pack = c?.slots?.backpack;
  if (Array.isArray(pack)) {
    for (let i = 0; i < pack.length; i++) {
      const raw = pack[i];
      if (!raw || !String(raw).trim()) continue;
      if (_entryMatchesItem(raw, tgt)) {
        if (typeof parseStackItem === "function" && typeof formatStackItem === "function") {
          const { base, count } = parseStackItem(raw);
          pack[i] = count > 1 ? formatStackItem(base, count - 1) : "";
        } else {
          pack[i] = "";
        }
        return true;
      }
    }
  }
  // Fallback for any other item containers
  for (const arr of _debtItemContainers(c)) {
    if (arr === pack) continue;
    for (let i = 0; i < arr.length; i++) {
      const e = arr[i];
      if (_entryMatchesItem(e, tgt)) {
        if (e && typeof e === "object") {
          const qKey = typeof e.qty === "number" ? "qty" : (typeof e.count === "number" ? "count" : null);
          if (qKey && e[qKey] > 1) {
            e[qKey] -= 1;
            return true;
          }
        }
        arr.splice(i, 1);
        return true;
      }
    }
  }
  return false;
}

const DEBT_COLLECTION_POOL = [
  { item: "Silverbloom",    verb: "Gather",  biomeRe: /marsh|bog|swamp|fen|mire|wet|river/i,     placeLabel: "River Marsh" },
  { item: "Moonmoss",       verb: "Harvest", biomeRe: /forest|wood|grove|taiga|glade/i,          placeLabel: "Deep Woods" },
  { item: "Grave-Lily",     verb: "Gather",  biomeRe: /marsh|bog|plain|moor|heath|meadow/i,      placeLabel: "Pale Moor" },
  { item: "Embercap",       verb: "Collect", biomeRe: /hill|mount|crag|highland|ridge|rock/i,    placeLabel: "Ash Hills" },
  { item: "Sanctified Dew", verb: "Collect", biomeRe: /forest|meadow|plain|glade|grass/i,        placeLabel: "Quiet Glade" },
  { item: "Ironwort Root",  verb: "Gather",  biomeRe: /hill|crag|highland|ridge|forest|plain/i,  placeLabel: "Stony Ridge" }
];

export function getDebtLead() {
  return (store.leads || []).find((l) => l && typeof l === "object" && l.debtContract && l.status !== "done") || null;
}

function pickDebtHexForTemplate(tpl) {
  const nodes = Object.values(store.atlasState?.nodes || {});
  const isNode = (q, r) => nodes.some((n) => n && n.q === q && n.r === r);
  const preferred = [];
  const fallback = [];
  for (let q = -8; q <= 8; q++) {
    for (let r = -8; r <= 8; r++) {
      const d = _owHexDist({ q: 0, r: 0 }, { q, r });
      if (d < 4 || d > 8 || isNode(q, r)) continue;
      let bName = "";
      try {
        const b = typeof biomeAt === "function" ? biomeAt(q, r) : null;
        bName = typeof b === "string" ? b : `${b?.key || ""} ${b?.name || ""} ${b?.id || ""}`;
      } catch {}
      if (/ocean|deep_water|sea|water/i.test(bName) && !/marsh|swamp|bog|river/i.test(bName)) continue;
      if (tpl.biomeRe && tpl.biomeRe.test(bName)) preferred.push({ q, r, d });
      else fallback.push({ q, r, d });
    }
  }
  const pool = preferred.length ? preferred : fallback;
  const pick = pool.length ? pool[Math.floor(Math.random() * pool.length)] : { q: 5, r: -2 };
  return { q: pick.q, r: pick.r, name: tpl.placeLabel };
}

export function createResurrectionDebtContract(preferredItem = "") {
  if (!Array.isArray(store.leads)) store.leads = [];
  store.leads = store.leads.filter((l) => !(l && l.debtContract));
  const pLow = String(preferredItem || "").trim().toLowerCase();
  const tpl = DEBT_COLLECTION_POOL.find((t) => pLow && pLow.includes(t.item.toLowerCase()))
    || DEBT_COLLECTION_POOL[Math.floor(Math.random() * DEBT_COLLECTION_POOL.length)];
  const itemName = (preferredItem && preferredItem.trim()) ? preferredItem.trim() : tpl.item;
  const target = pickDebtHexForTemplate(tpl);
  const dir = (typeof compassBearing === "function") ? compassBearing({ q: 0, r: 0 }, target) : "";
  const dist = axialDist({ q: 0, r: 0 }, target);
  const lead = {
    id: "contract_resurrection_debt",
    text: `${tpl.verb} ${itemName} at the ${target.name}`,
    kind: "contract",
    status: "active",
    tracked: true,
    targetQ: target.q,
    targetR: target.r,
    targetName: target.name,
    dir,
    dist,
    venueNodeId: "aldervale",
    turnInName: "Mother Verna (Aldervale)",
    turnInQ: 0,
    turnInR: 0,
    rewardCopper: 0,
    rewardItem: "",
    debtContract: true,
    debtItem: itemName,
    debtGiver: "Mother Verna",
    debtRewardLabel: "Lift Resurrection Debt",
    collected: false
  };
  store.leads.forEach((l) => { if (l && typeof l === "object") l.tracked = false; });
  store.leads.unshift(lead);
  return lead;
}

export function ensureResurrectionDebtContract() {
  const c = store.character;
  if (!c) return null;
  let lead = getDebtLead();
  if (lead) {
    if (c.debtQuest !== lead.text) {
      c.debtQuest = lead.text;
    }
    return lead;
  }
  if (!c.debtQuest) return null;
  // Migrate any legacy free-text debtQuest into a bulletin-board-style collection contract
  const legacyTarget = c.debtTarget;
  const rawItem = legacyTarget?.itemName || extractDebtItemName(c.debtQuest);
  lead = createResurrectionDebtContract(rawItem);
  if (legacyTarget && legacyTarget.stage === "return" && (legacyTarget.collected || _hasDebtItem(c, lead.debtItem))) {
    lead.collected = true;
    lead.status = "ready";
  }
  c.debtQuest = lead.text;
  if (typeof c.debtStepsLeft !== "number") c.debtStepsLeft = 100;
  delete c.debtTarget;
  saveState();
  return lead;
}

export function ensureResurrectionDebtTarget() {
  // Deprecated: Resurrection Debt now uses store.leads (contract_resurrection_debt) exclusively.
  return null;
}

export function drawResurrectionDebtTracker(ctx, w, h, camX, camY) {
  return; // Unified into store.leads compass tracker
  const t = ensureResurrectionDebtTarget();
  if (!t) return;
  const tp = owHexToPx(t.q, t.r);
  const tsx = w / 2 + (tp.x - camX);
  const tsy = h / 2 + (tp.y - camY);
  const pulse = 0.55 + 0.45 * Math.sin(performance.now() * 0.006);
  const isReturn = t.stage === "return";
  const ringCol = isReturn ? "#facc15" : "#a78bfa";
  const glowCol = isReturn ? `rgba(250, 204, 21, ${(0.35 + pulse * 0.45).toFixed(2)})` : `rgba(167, 139, 250, ${(0.35 + pulse * 0.45).toFixed(2)})`;

  // 1) Pulsing beacon directly on the target hex (visible through fog)
  if (tsx >= -60 && tsx <= w + 60 && tsy >= -60 && tsy <= h + 60) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(tsx, tsy, 18 + pulse * 6, 0, Math.PI * 2);
    ctx.strokeStyle = glowCol;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(tsx, tsy, 13, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(15, 17, 26, 0.92)";
    ctx.fill();
    ctx.strokeStyle = ringCol;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.font = "13px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fff";
    ctx.fillText("⏳", tsx, tsy + 0.5);
    ctx.restore();
  }

  // 2) Directional edge arrow when target is off-screen or far from center
  const dx = tsx - w / 2;
  const dy = tsy - h / 2;
  const distPx = Math.hypot(dx, dy);
  const onScreen = tsx > 70 && tsx < w - 70 && tsy > 90 && tsy < h - 70;
  if (!onScreen || distPx > Math.min(w, h) * 0.42) {
    const ang = Math.atan2(dy, dx);
    const padX = Math.max(85, w / 2 - 78);
    const padY = Math.max(85, h / 2 - 92);
    const cos = Math.cos(ang), sin = Math.sin(ang);
    const scale = Math.min(
      Math.abs(cos) > 1e-4 ? padX / Math.abs(cos) : 1e9,
      Math.abs(sin) > 1e-4 ? padY / Math.abs(sin) : 1e9
    );
    const ax = w / 2 + cos * scale;
    const ay = h / 2 + sin * scale;
    const hexDist = _owHexDist(store.atlasState?.playerPos || { q: 0, r: 0 }, t);
    const tag = isReturn ? `Return to Aldervale · ${hexDist}` : `Debt · ${hexDist}`;

    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.lineTo(-9, -9);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-9, 9);
    ctx.closePath();
    ctx.fillStyle = ringCol;
    ctx.fill();
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.font = "800 11px system-ui, sans-serif";
    const tw = ctx.measureText(tag).width + 16;
    const lx = Math.max(tw / 2 + 12, Math.min(w - tw / 2 - 12, ax - cos * 30));
    const ly = Math.max(66, Math.min(h - 24, ay - sin * 26));
    ctx.fillStyle = "rgba(15, 17, 26, 0.9)";
    ctx.strokeStyle = ringCol;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(lx - tw / 2, ly - 11, tw, 22, 11);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isReturn ? "#fef08a" : "#e0e7ff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tag, lx, ly + 0.5);
    ctx.restore();
  }
}
