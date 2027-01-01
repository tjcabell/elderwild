import { getTheftLine, getCampLine } from "./canned.js";


function clearActiveInterlocutor(reason = "npc_end") {
  const had = Boolean(store.activeInterlocutor);
  store.activeInterlocutor = null;
  if (had && typeof clearStoryAndActionsPanel === "function") {
    clearStoryAndActionsPanel(reason);
  }
}


let _lastAreaToastSig = "";
let _areaToastTimer = null;

function inferLocationMeta(name = "", rawKind = "", mode = "overworld") {
  if (mode === "combat") return { icon: "⚔️", typeLabel: "COMBAT", tone: "danger" };
  const blob = `${rawKind || ""} ${name || ""}`.toLowerCase();
  if (/\b(castle|citadel)\b/.test(blob))      return { icon: "🏰", typeLabel: "CASTLE", tone: "safe" };
  if (/\bkeep\b/.test(blob))                  return { icon: "🏰", typeLabel: "KEEP", tone: "safe" };
  if (/\bcity\b/.test(blob))                  return { icon: "🏛️", typeLabel: "CITY", tone: "safe" };
  if (/\btown\b/.test(blob))                  return { icon: "🏘️", typeLabel: "TOWN", tone: "safe" };
  if (/\b(village|hamlet)\b/.test(blob))      return { icon: "🏡", typeLabel: "VILLAGE", tone: "safe" };
  if (/\bwatchtower|watch\b/.test(blob))      return { icon: "🗼", typeLabel: "WATCHTOWER", tone: "outpost" };
  if (/\b(camp|outpost|fort)\b/.test(blob))   return { icon: "⛺", typeLabel: "OUTPOST", tone: "outpost" };
  if (/\b(shrine|altar|temple)\b/.test(blob)) return { icon: "⛩️", typeLabel: "SHRINE", tone: "outpost" };
  if (/\b(cave|cavern|grotto|mine|sluice)\b/.test(blob)) return { icon: "🕳️", typeLabel: "CAVE", tone: "danger" };
  if (/\b(crypt|tomb|barrow|catacomb)\b/.test(blob))     return { icon: "💀", typeLabel: "CRYPT", tone: "danger" };
  if (/\b(ruin|cairn|delve|lair|den)\b/.test(blob))      return { icon: "🏚️", typeLabel: "RUIN", tone: "danger" };
  if (/\b(tavern|inn|smithy|market|hall)\b/.test(blob))  return { icon: "🍺", typeLabel: "INTERIOR", tone: "safe" };
  // [removed] AMBUSH indicator disabled
  return { icon: "🧭", typeLabel: mode === "explore" ? "INTERIOR" : "WILDERNESS", tone: "wild" };
}

function showAreaEntryToast(name, typeLabel, icon) {
  const sig = `${name}|${typeLabel}`;
  if (!name || sig === _lastAreaToastSig) return;
  _lastAreaToastSig = sig;
  let el = document.getElementById("area-entry-toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "area-entry-toast";
    el.className = "area-entry-toast";
    document.body.appendChild(el);
  }
  el.innerHTML = `<div class="ae-name">${icon} ${esc(name)}</div><div class="ae-sub">${esc(typeLabel)}</div>`;
  el.classList.add("show");
  clearTimeout(_areaToastTimer);
  _areaToastTimer = setTimeout(() => el.classList.remove("show"), 2100);
}


function _owHexDist(a, b) {
  const dq = (a?.q || 0) - (b?.q || 0);
  const dr = (a?.r || 0) - (b?.r || 0);
  return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
}

let _debtBackfillTried = false;
let _debtReturnDrawerShown = false;

function extractDebtItemName(debtQuest = "") {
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

function _removeDebtItem(c, itemName) {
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

function getDebtLead() {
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

function createResurrectionDebtContract(preferredItem = "") {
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

function ensureResurrectionDebtContract() {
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

function ensureResurrectionDebtTarget() {
  // Deprecated: Resurrection Debt now uses store.leads (contract_resurrection_debt) exclusively.
  return null;
}

function drawResurrectionDebtTracker(w, h, camX, camY) {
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

function setHudLocationPlaque(name, rawKind = "", mode = "overworld", subExtra = "") {
  const el = $("hud-loc");
  if (!el) return;
  const meta = inferLocationMeta(name, rawKind, mode);
  const label = subExtra ? `${meta.typeLabel} · ${subExtra}` : meta.typeLabel;
  el.innerHTML = `<span class="loc-icon">${meta.icon}</span><span class="loc-name">${esc(name)}</span><span class="loc-type loc-tone-${meta.tone}">${esc(label)}</span>`;
  if (mode !== "combat" && meta.typeLabel !== "WILDERNESS") {
    showAreaEntryToast(name, label, meta.icon);
  }
}

function clearStoryAndActionsPanel(reason = "") {
  try {
    if (Array.isArray(store.chat)) store.chat.length = 0;
    store.quickActions = [];
    // Preserve active loot offer so victory drops aren't wiped on panel clear
    if (store._lootCapState) store._lootCapState = null;
    const hist = document.getElementById("history-log");
    if (hist) hist.innerHTML = "";
    for (const id of ["quick-actions", "actions-list", "story-log", "dm-story", "loot-offer"]) {
      const el = document.getElementById(id);
      if (el) {
        el.innerHTML = "";
        if (id === "loot-offer") el.className = "hidden";
      }
    }
    if (typeof syncUI === "function") syncUI();
  } catch (err) {
    console.warn("[clearStoryAndActionsPanel]", reason, err);
  }
}

import { store, ABILITIES, MAX_COMPANIONS, getMaxCompanions, esc, getMod, fmtMod, roll4d6, getCopper, setCopper, fmtGP, fmtCoinsShort, formatItemBadge, getEffectiveStat, getDefenseBreakdown, saveState, loadState, createCharacter, wipeSave, getTrackedLead, setTrackedLead, setCompassTarget, getCurrentStoryChapter, advanceStoryChapter, isRecruitFailed, markRecruitFailed, getInterlocutorName, awardXP, getXpProgress, spendStatPoint, chooseMilestonePerk, MILESTONE_PERKS, ensureProgressionFields, parseStackItem, formatStackItem, consumeBackpackOne, ensureSoakPool, restorePlayerSoak, getMaxSoak, ensureAlignment, getAlignmentInfo, adjustAlignment, addItemToBackpack, mergeBackpackSlots, recordWorldDelta, applyPlayerDamageWithSoak, ensureChapterGate, bypassChapterGate, CHAPTER_NOTICEBOARD_POSTS, getNoticeboardPostForChapter, evaluateChapterGateProgress, recordChapterChecklistProgress, isChapterChecklistComplete, ensureCompanionFields, getLoyaltyMeta, getCompanionLeaveChance, getCompanionXpThreshold, adjustCompanionLoyalty, tryCompanionSearchGearUpgrade, getLockpickInfo, grantLockpickPractice, ensureLockpickSkill, WAND_XP_PER_SPELL, SPELL_DEFS, SPELL_BY_ID, hasWandEquipped, getWandSkillInfo, learnWandSpell, setPreparedSpell, STARTER_KITS } from "./state.js";
import { viewState, OVERWORLD_R, DETAIL_R, DETAIL_TERRAIN, axialDist, owHexToPx, pxToOwHex, wrapQ, shortestDeltaQ, clampR, MAX_R, isArcticBorder, detHexToPx, distDet, tKey, getTerrain, isBlocked, biomeAt, classifyWaterKind, isMountainTerrain, nearOrOnWater, getOverworldHexInfo, canEnterHex, revealOverworldAround, triggerStepTrudge, flashNotice, updateCameraTarget, getBiomeFill, openDetailMap, revealDetailAroundPlayer, persistSubmap, exitToOverworld, compassBearing, spawnHiddenLandmarkAt, matchKnownLandmarkInText, extractDirFromText, fmtMiles, ensureOverworldRoamingEnemies, tickOverworldRoamingEnemies, getRoamingEnemyAt, calmOverworldChasers, getOverworldRoadEdges, ensureOverworldMountsAndBoats, makeTownGuardsHostile, stepHostileTownGuards, spawnTownGuardReinforcement, findOverworldPath, stepUnderworldEnemies, openEncounterRoom, stepTownNpcs, isRoadHex, isNearRoadHex, getWayStations, hasWayStationAt, establishWayStation, removeRoadAtHex } from "./world.js";
import {
  combat, weaponInfo, playerDefense, findHealItem, runSurpriseRoll,
  attemptCombatEscape, attackEnemyAt, runNonPlayerTurns, pushPopFX
, startBattle, toggleCombatPace, castPlayerSpell, isHexWallBlocked, applyHexHazardOnEnter, triggerPlayerTaunt } from "./combat.js";
import { shopUI, buyShopItem, sellPackItem, hireMercenary, collectPendingCoins, renderShopHTML, getHealAmount, acceptTavernContract, turnInContract, getCompanionUpkeep, tickCompanionOverworld, setElderHallTab, acceptElderCharter, claimElderCharter, buyCartographerChart, checkElderCharterProgress, turnInMedallions, useTreasureMap, rollVictoryLoot, detectVenue, syncCaravanStock, turnInChapterGate, completeDeliveryQuest, enrichMercCard, renderMercPortraitSVG, sellAllVendorItems, craftCampRecipe, useCampSupplySlot } from "./economy.js";
import { sendTurn } from "./dm.js";
import { traceHex, getOwViewMode, owTiltY, owUncurvePt, submapUncurvePt, traceOwHex25D, tickOverworldWeatherVisual, recordSnowTrackStep, drawOverworld } from "./render-overworld.js";
import { isCastleFullyLitView, drawDetailAndCombat } from "./render-detail.js";
import { LANDMARK_META, classifyLandmarkCategory, drawLandmarkIcon, DETAIL_POI_META, classifyDetailPoi, isBossPoi, drawBossPoiIcon, drawDetailPoiIcon, isRoamingBeast, drawRoamingEnemyIcon, drawPlayerToken, classifyCombatRole, drawCombatUnitToken, classifyNpcFigurine, drawFigurineToken } from "./render-icons.js";
import { animateOverlayD20, playCoinClink, playHealChime, playDiceSfx, speakDM, toggleVoice, repeatDMVoice, isVoiceMuted, playStepSfx, syncLocationMusic, toggleMusic, isMusicMuted, getMusicVolume, setMusicVolume } from "./audio.js";

const $ = (id) => document.getElementById(id);
const canvas = $("game-canvas");
const ctx = canvas.getContext("2d");

let drawerOpen = false;
let noticeTimer = null;
let creatorStats = {};

function setTicker(msg) {
  $("ticker").textContent = msg || "";
}


function inferLootType(name) {
  const s = String(name || "").toLowerCase();
  if (/(?:sword|blade|dagger|dirk|knife|axe|mace|bow|staff|spear|lance|pike|wand|rod|scepter|hammer|club|cudgel|whip|halberd|glaive|rapier|scimitar|saber|sabre|cutlass|falchion|flail|morningstar|hatchet|cleaver|stiletto|sling)\b/.test(s)) return "weapon";
  if (/\b(shield|buckler|aegis|targe|spellbook|quiver|tome|grimoire)\b/.test(s)) return "shield";
  if (/\b(armor|armour|mail|plate|leather|hide|robe|cloak|breastplate|tunic|jerkin|brigandine|gambeson|hauberk|doublet|cuirass|mantle|vest)\b/.test(s)) return "armor";
  if (/\b(ring|band|signet)\b/.test(s)) return "ring";
  return "item";
}

function queueLootOffer(name) {
  const clean = String(name || "").trim();
  if (!clean) return;
  if (!Array.isArray(store.pendingLootQueue)) store.pendingLootQueue = [];
  const offer = { name: clean, type: inferLootType(clean) };
  if (!store.pendingLoot) {
    store.pendingLoot = offer;
  } else {
    store.pendingLootQueue.push(offer);
  }
}

function advanceLootQueue() {
  if (Array.isArray(store.pendingLootQueue) && store.pendingLootQueue.length > 0) {
    store.pendingLoot = store.pendingLootQueue.shift();
  } else {
    store.pendingLoot = null;
  }
}

function showNotice(msg, kind = "dmg") {
  const el = $("combat-notice");
  if (!el) return;
  el.textContent = msg;
  el.className = `notice-bar ${kind}`;
  el.classList.remove("hidden");
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => el.classList.add("hidden"), 6500);
}

function setDrawerOpen(open) {
  drawerOpen = Boolean(open);
  $("story-drawer").classList.toggle("open", drawerOpen);
  if (drawerOpen) $("drawer-badge").classList.add("hidden");
}

function showYouDiedOverlay(onDone) {
  let el = document.getElementById("death-overlay");
  if (!el) {
    el = document.createElement("div");
    el.id = "death-overlay";
    el.className = "death-overlay";
    el.innerHTML = `<div class="death-band"><div class="death-title">YOU DIED</div><div class="death-sub">Carried back to Aldervale...</div></div>`;
    document.body.appendChild(el);
  }
  requestAnimationFrame(() => el.classList.add("show"));
  setTimeout(() => {
    try { onDone?.(); } finally {
      setTimeout(() => {
        el.classList.remove("show");
        setTimeout(() => el.remove(), 460);
      }, 250);
    }
  }, 2400);
}

let _ewReviveInProgress = false;
function triggerRevive() {
  const c = store.character;
  if (!c || _ewReviveInProgress) return;
  _ewReviveInProgress = true;
  showYouDiedOverlay(() => {
    try { _executeRevive(); } finally {
      setTimeout(() => { _ewReviveInProgress = false; }, 800);
    }
  });
}

function _executeRevive() {
  const c = store.character;
  if (!c) return;
  const curCopper = getCopper();
  const lost = Math.floor(curCopper / 2);
  setCopper(curCopper - lost);
  // Purge any leftover debt contracts before assigning a fresh Resurrection Debt
  if (Array.isArray(store.leads)) {
    store.leads = store.leads.filter((l) => !(l && (l.debtContract || /mother verna/i.test(String(l.turnInName || l.debtGiver || "")))));
  }
  const debtLead = createResurrectionDebtContract();
  c.debtQuest = debtLead.text;
  c.debtStepsLeft = 100;
  delete c.debtTarget;
  c.hp = c.maxHp;
  c.ward = null;
  store.atlasState.currentNodeId = "aldervale";
  store.atlasState.playerPos = { q: 0, r: 0 };
  store.encounterLocked = false;
  openDetailMap(1, { q: 0, r: 0 }, { q: 1, r: 0 });
  const midY = Math.floor((viewState.rows || 16) / 2);
  viewState.player = { x: 2, y: midY };
  const vernaPoi = (viewState.pois || []).find((p) => p.id === "poi_verna" || /mother verna/i.test(String(p.name || "")));
  store.activeInterlocutor = vernaPoi ? { name: vernaPoi.name, kind: vernaPoi.kind, location: viewState.submapTitle, poiId: vernaPoi.id, x: vernaPoi.x, y: vernaPoi.y } : null;
  revealDetailAroundPlayer();
  persistSubmap();
  updateCameraTarget(true);
  // Reset Aldervale guard hostility on revival so in-town death never blocks or loops
  if (store.townHostility && typeof store.townHostility === "object") {
    delete store.townHostility["aldervale"];
    delete store.townHostility["0,0"];
  }
  if (store.atlasState?.townHostility && typeof store.atlasState.townHostility === "object") {
    delete store.atlasState.townHostility["aldervale"];
    delete store.atlasState.townHostility["0,0"];
  }
  if (viewState) viewState.mode = "explore";
  if (Array.isArray(store.leads) && debtLead) {
    if (!store.leads.some((l) => l && l.id === debtLead.id)) {
      store.leads.unshift(debtLead);
    }
    store.leads.forEach((l) => { if (l && typeof l === "object") l.tracked = (l.id === debtLead.id); });
  }
  saveState();
  syncUI();
  setDrawerOpen(true);
  if (typeof flashNotice === "function") {
    flashNotice(`🙏 Resurrection Debt: ${debtLead.text} (100 steps)`, 4200);
  }
  const reviveMsg = `You wake on a cot just inside Aldervale's gate with ${fmtGP(lost)} lighter in your purse. Mother Verna steadies your shoulder: "Death leaves a ledger, traveler. Go ${debtLead.dir || "out"} to the ${debtLead.targetName}, gather ${debtLead.debtItem}, and bring it back to me to settle your Resurrection Debt."`;
  if (typeof pushLocalDmLine === "function") pushLocalDmLine(reviveMsg);
  else if (Array.isArray(store.history)) store.history.push(`DM: ${reviveMsg}`);
  if (typeof renderDrawer === "function") renderDrawer("", false);
  if (typeof setTicker === "function") setTicker(`🙏 Resurrection Debt: ${debtLead.text}`);
}

const hooks = {
  isInTown: () => viewState.mode === "explore" && isGuardedSettlementMap(),
  onTownGuardsHostile: (reason, opts) => triggerTownGuardsHostile(reason, opts),
  onTownGuardDefeated: () => handleTownGuardDefeated(),
  setTicker,
  showNotice,
  openDrawer: setDrawerOpen,
  syncUI: () => syncUI(),
  renderDrawer: (pending, isNewScene) => renderDrawer(pending, isNewScene),
  sendTurn: (msg) => sendTurn(msg, hooks),
  triggerRevive
};

// ==============================================================================
// UI SYNC (Event-Driven — Zero Competing setIntervals!)
// ==============================================================================
function syncHUD() {
  const c = store.character;
  if (!c) return;
  const stage = $("game-stage");
  stage.className = `stage mode-${viewState.mode}`;

  const hpEl = $("hud-hp");
  hpEl.textContent = `❤️ HP ${c.hp}/${c.maxHp}`;
  hpEl.className = `pill hp${c.hp <= Math.ceil(c.maxHp * 0.35) ? " low" : ""}`;

  const _sk = ensureSoakPool(c);
  if ($("hud-soak")) {
    $("hud-soak").textContent = `🛡️ Soak ${_sk.current}/${_sk.max}`;
    $("hud-soak").style.display = "none";
  }
  const coinEl = $("hud-coin");
  coinEl.textContent = `🪙 ${fmtGP(c.copper)}`;
  coinEl.title = `${fmtCoinsShort(c.copper)} (${fmtGP(c.copper)})`;

  const partyBtn = $("btn-party") || $("hud-party");
  if (partyBtn) {
    partyBtn.textContent = `🤝 Party ${c.companions.length}/${getMaxCompanions()}`;
    // Remove old Act/Chapter pill if present
    const oldStoryBtn = document.getElementById("story-tracker-bar");
    if (oldStoryBtn) oldStoryBtn.remove();
    const oldStoryPop = document.getElementById("story-popover");
    if (oldStoryPop) oldStoryPop.remove();

    // Compact inline XP progress bar pill (matches Loadout XP bar)
    let xpBarBtn = document.getElementById("hud-xp-bar");
    if (!xpBarBtn && partyBtn.parentElement) {
      xpBarBtn = document.createElement("button");
      xpBarBtn.id = "hud-xp-bar";
      xpBarBtn.type = "button";
      xpBarBtn.style.cssText = [
        "display:inline-flex",
        "flex-direction:column",
        "justify-content:center",
        "gap:3px",
        "min-width:146px",
        "padding:4px 11px 5px",
        "border-radius:999px",
        "background:rgba(15,23,42,0.86)",
        "border:1px solid rgba(234,179,8,0.52)",
        "cursor:pointer",
        "white-space:nowrap",
        "vertical-align:middle"
      ].join(";");
      xpBarBtn.addEventListener("click", () => {
        if ($("slot-feedback")) $("slot-feedback").textContent = "";
        renderLoadoutModal();
        $("loadout-modal")?.classList.remove("hidden");
      });
      partyBtn.insertAdjacentElement("afterend", xpBarBtn);
    }
    if (xpBarBtn) {
      ensureProgressionFields(c);
      const xpInfo = getXpProgress(c);
      const hasPending = (c.unspentStatPoints || 0) > 0 || (c.unspentPerks || 0) > 0;
      xpBarBtn.style.borderColor = hasPending ? "#4ade80" : "rgba(234,179,8,0.52)";
      xpBarBtn.style.boxShadow = hasPending ? "0 0 10px rgba(74,222,128,0.35)" : "none";
      xpBarBtn.title = hasPending
        ? `Level ${xpInfo.level} · Unspent Level-Up point! Click to open Loadout.`
        : `Level ${xpInfo.level} · ${xpInfo.xp.toLocaleString()} / ${xpInfo.nextFloor.toLocaleString()} XP (${xpInfo.pct.toFixed(0)}%)`;
      const rightTxt = hasPending
        ? `<span style="color:#86efac;font-weight:800;">✨ Level Up!</span>`
        : (xpInfo.isMax
            ? `<span style="color:#cbd5e1;">MAX</span>`
            : `<span style="color:#cbd5e1;">${xpInfo.xp.toLocaleString()}/${xpInfo.nextFloor.toLocaleString()}</span>`);
      xpBarBtn.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;width:100%;font-size:10.5px;line-height:1;">
          <strong style="color:#fde68a;">Lv ${xpInfo.level}</strong>
          ${rightTxt}
        </div>
        <div style="width:100%;height:5px;border-radius:999px;background:rgba(39,39,42,0.95);overflow:hidden;">
          <div style="height:100%;width:${xpInfo.pct.toFixed(1)}%;background:linear-gradient(90deg,#ca8a04,#facc15);transition:width 0.3s ease;"></div>
        </div>`;
    }

    // Compact inline Towns Compass pill + floating popover
    let compassBtn = document.getElementById("town-compass-bar");
    if (!compassBtn && partyBtn.parentElement) {
      compassBtn = document.createElement("button");
      compassBtn.id = "town-compass-bar";
      compassBtn.type = "button";
      compassBtn.className = "mini-btn";
      compassBtn.dataset.compassToggle = "1";
      compassBtn.style.cssText = "border-radius:999px;padding:0.25rem 0.65rem;font-size:0.75rem;font-weight:700;white-space:nowrap;";
      partyBtn.parentElement.appendChild(compassBtn);
    }
    if (compassBtn && viewState.mode === "overworld") {
      const cur = store.compassTarget;
      compassBtn.textContent = cur ? cur.text : "🧭 Towns";
      compassBtn.style.display = "inline-flex";
      const pop = document.getElementById("town-compass-popover");
      if (pop && pop.style.display !== "none") {
        const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
        const rawNodes = Object.values(store.atlasState?.nodes || {});
        const nodes = [];
        for (const n of rawNodes) {
          if (!n) continue;
          const q = Number(n.q || 0), r = Number(n.r || 0);
          const kind = String(n.kind || "town").toLowerCase();
          if (!/^(town|city|village|capital|hamlet|port|settlement|keep)$/.test(kind)) continue;
          nodes.push({ q, r, name: n.name || kind, kind, d: axialDist(pos, { q, r }) });
        }
        nodes.sort((a, b) => a.d - b.d);
        const top = nodes.slice(0, 6);
        const pills = top.length
          ? top.map((n) => {
              const active = cur && cur.targetQ === n.q && cur.targetR === n.r;
              return `<button type="button" class="mini-btn" data-compass-town="1" data-q="${n.q}" data-r="${n.r}" data-name="${esc(n.name)}" style="border-radius:999px;font-size:0.75rem;padding:0.28rem 0.6rem;${active ? "background:#0284c7;color:#fff;border-color:#7dd3fc;" : ""}">🧭 ${esc(n.name)} (${n.d})</button>`;
            }).join("")
          : `<span style="font-size:0.78rem;opacity:0.75;">No towns discovered yet.</span>`;
        const clr = (cur || getTrackedLead()) ? `<button type="button" class="mini-btn drop" data-compass-clear="1" style="border-radius:999px;font-size:0.72rem;padding:0.25rem 0.55rem;">Clear</button>` : "";
        pop.innerHTML = `<div style="display:flex;flex-wrap:wrap;gap:0.35rem;align-items:center;">${pills}${clr}</div>`;
      }
    } else if (compassBtn) {
      compassBtn.style.display = "none";
      const pop = document.getElementById("town-compass-popover");
      if (pop) pop.style.display = "none";
    }
    partyBtn.classList.remove("hidden");
  } else {
    partyEl.classList.add("hidden");
  }

  const usedPack = c.slots.backpack.filter(Boolean).length;
  $("btn-loadout").textContent = `🎒 Loadout (${usedPack}/10)`;

  const enterBtn = $("btn-enter");
  const combatBar = $("combat-bar");
  const banner = $("combat-banner");

  let campBtn = $("btn-overworld-camp");
  if (!campBtn && enterBtn && enterBtn.parentElement) {
    campBtn = document.createElement("button");
    campBtn.id = "btn-overworld-camp";
    campBtn.type = "button";
    campBtn.className = "hud-btn";
    campBtn.textContent = "⛺ Camp";
    campBtn.style.borderColor = "#fb923c";
    campBtn.style.color = "#ffedd5";
    campBtn.addEventListener("click", () => triggerOverworldCamp());
    enterBtn.parentElement.insertBefore(campBtn, enterBtn);
  }
  if (campBtn) {
    campBtn.classList.add("hidden");
  // BEGIN_WAYSTATION_BTN
  let wsBtn = $("btn-overworld-waystation");
  if (!wsBtn && enterBtn && enterBtn.parentElement) {
    wsBtn = document.createElement("button");
    wsBtn.id = "btn-overworld-waystation";
    wsBtn.type = "button";
    wsBtn.className = "hud-btn";
    wsBtn.textContent = "🪧 Way Station";
    wsBtn.style.borderColor = "#d6c196";
    wsBtn.style.color = "#fef3c7";
    wsBtn.addEventListener("click", () => {
      if (viewState.mode !== "overworld" || combat.active) return;
      const p = store.atlasState?.playerPos || { q: 0, r: 0 };
      if (establishWayStation(p.q, p.r)) {
        saveState();
        syncUI();
        flashNotice("🪧 Way station established — future roads can connect here.", 2600);
        setTicker("🪧 Established a Way Station on the road.");
      }
    });
    enterBtn.parentElement.insertBefore(wsBtn, enterBtn);
  }
  if (wsBtn) {
    const __p = store.atlasState?.playerPos || { q: 0, r: 0 };
    const __info = (typeof getOverworldHexInfo === "function") ? getOverworldHexInfo(__p.q, __p.r) : null;
    const __canWs = viewState.mode === "overworld" && !combat.active
      && isRoadHex(__p.q, __p.r)
      && !hasWayStationAt(__p.q, __p.r)
      && !(__info && __info.isLandmark);
    wsBtn.classList.add("hidden");
  }
  // END_WAYSTATION_BTN
  }

  let dismountBtn = $("btn-dismount");
  if (!dismountBtn && enterBtn && enterBtn.parentElement) {
    dismountBtn = document.createElement("button");
    dismountBtn.id = "btn-dismount";
    dismountBtn.type = "button";
    dismountBtn.className = "hud-btn hidden";
    dismountBtn.style.borderColor = "#d97706";
    dismountBtn.style.color = "#fef3c7";
    dismountBtn.addEventListener("click", () => handleManualDismount());
    enterBtn.parentElement.insertBefore(dismountBtn, enterBtn);
  }
  let torchBtn = $("btn-light-torch");
  if (!torchBtn && enterBtn && enterBtn.parentElement) {
    torchBtn = document.createElement("button");
    torchBtn.id = "btn-light-torch";
    torchBtn.type = "button";
    torchBtn.className = "hud-btn hidden";
    torchBtn.style.borderColor = "#f59e0b";
    torchBtn.style.color = "#fef3c7";
    torchBtn.addEventListener("click", () => lightDelveTorch());
    enterBtn.parentElement.insertBefore(torchBtn, enterBtn);
  }
  if (torchBtn) {
    const inDarkCave = viewState.mode === "explore" && viewState.submapTemplate === "dungeon" && !viewState.delveLit && !combat.active;
    torchBtn.classList.toggle("hidden", !inDarkCave);
    if (inDarkCave) {
      const hasTorch = (c.slots?.backpack || []).some((it) => /\btorch\b/i.test(String(it || "")));
      torchBtn.textContent = hasTorch ? "🔥 Light Torch" : "🌑 No Torch";
      torchBtn.disabled = !hasTorch;
      torchBtn.title = hasTorch ? "Consume 1 Torch to illuminate this delve until you exit" : "Buy a Torch in town to push back the cave gloom";
    }
  }

  if (dismountBtn) {
    dismountBtn.classList.add("hidden");
  }

  const oldWorldBadge = $("hud-world-badge");
  if (oldWorldBadge) oldWorldBadge.remove();

  let musicBtn = $("btn-music");
  const voiceBtn = $("btn-voice");
  if (!musicBtn && voiceBtn && voiceBtn.parentElement) {
    musicBtn = document.createElement("button");
    musicBtn.id = "btn-music";
    musicBtn.type = "button";
    musicBtn.className = voiceBtn.className || "hud-btn";
    musicBtn.addEventListener("click", () => {
      const on = toggleMusic();
      musicBtn.textContent = `🎵 Music: ${on ? "ON" : "OFF"}`;
    });
    voiceBtn.parentElement.insertBefore(musicBtn, voiceBtn.nextSibling);
  }
  if (musicBtn) {
    musicBtn.textContent = `🎵 Music: ${isMusicMuted() ? "OFF" : "ON"}`;
  }
  let musicVol = $("music-vol");
  if (!musicVol && musicBtn && musicBtn.parentElement) {
    musicVol = document.createElement("input");
    musicVol.id = "music-vol";
    musicVol.type = "range";
    musicVol.min = "0";
    musicVol.max = "100";
    musicVol.step = "1";
    musicVol.title = "Music Volume";
    musicVol.style.width = "68px";
    musicVol.style.accentColor = "#eab308";
    musicVol.style.cursor = "pointer";
    musicVol.style.verticalAlign = "middle";
    musicVol.value = String(Math.round(getMusicVolume() * 100));
    musicVol.addEventListener("input", () => {
      setMusicVolume(Number(musicVol.value) / 100);
    });
    musicBtn.parentElement.insertBefore(musicVol, musicBtn.nextSibling);
  }
  if (musicVol) {
    musicVol.style.opacity = isMusicMuted() ? "0.45" : "1";
  }
  syncLocationMusic(getCurrentMusicZone());

  if (viewState.mode === "overworld") {
    const pos = store.atlasState.playerPos || { q: 0, r: 0 };
    const info = getOverworldHexInfo(pos.q, pos.r);
    setHudLocationPlaque(info.name, info.kind || info.type || "", "overworld");
    enterBtn.classList.add("hidden");
    combatBar.classList.add("hidden");
    banner.innerHTML = "";
  } else if (viewState.mode === "explore") {
    const lvl = viewState.submapTemplate === "dungeon" ? ` · Lvl ${viewState.submapLevel}` : "";
    setHudLocationPlaque(viewState.submapTitle, viewState.biomeKey || viewState.submapTemplate || "", "explore", (lvl || "").replace(/^\s*[·•-]\s*/, "").trim());
    enterBtn.classList.remove("hidden");
    enterBtn.textContent = "Exit to Overworld";
    combatBar.classList.add("hidden");
    banner.innerHTML = "";
  } else {
    const w = weaponInfo();
    setHudLocationPlaque(viewState.submapTitle || "Battle", "combat", "combat", `DEF ${playerDefense()} · Rng ${w.range}`);
    if ($("ticker")) $("ticker").textContent = "";
    enterBtn.classList.add("hidden");
    combatBar.classList.remove("hidden");
    const paceBtn = $("btn-combat-pace");
    if (paceBtn) paceBtn.textContent = combat.slowPace ? "🐢 Pace: 2x" : "🐢 Pace: 1x";
  if (combatBar && viewState.mode === "combat") {
    let spellBar = document.getElementById("combat-spell-hotbar");
    if (!spellBar) {
      spellBar = document.createElement("div");
      spellBar.id = "combat-spell-hotbar";
      combatBar.insertBefore(spellBar, combatBar.firstChild);
    }
    if (hasWandEquipped(store.character)) {
      const ws = getWandSkillInfo(store.character);
      const conc = combat.concentration;
      if (conc && conc.roundsLeft > 0) {
        const csp = SPELL_BY_ID[conc.spellId];
        spellBar.innerHTML = `<span style="font-size:12px;font-weight:700;color:#fde68a;padding:0.2rem 0.45rem;">✨ Concentrating: ${csp ? `${csp.icon} ${esc(csp.name)}` : "Spell"} (${conc.roundsLeft}r left)</span>`;
      } else {
        spellBar.innerHTML = [0, 1, 2, 3].map((idx) => {
          const sid = ws.prepared[idx] || "";
          const sp = sid ? SPELL_BY_ID[sid] : null;
          if (!sp) return `<button type="button" class="spell-slot-btn" disabled><span class="spell-slot-key">${idx + 1}</span><span>Empty</span></button>`;
          const armed = combat.armedSpell === sp.id;
          return `<button type="button" class="spell-slot-btn${armed ? " armed" : ""}" data-combat-spell="${sp.id}" title="${esc(sp.desc)} (Range 5)"><span class="spell-slot-key">${idx + 1}</span><span>${sp.icon} ${esc(sp.name)}</span></button>`;
        }).join("");
      }
      spellBar.style.display = "flex";
    } else {
      spellBar.innerHTML = "";
      spellBar.style.display = "none";
    }
    let pillWrap = document.getElementById("combat-comp-heals");
    if (!pillWrap) {
      pillWrap = document.createElement("div");
      pillWrap.id = "combat-comp-heals";
      pillWrap.style.cssText = "display:flex;flex-wrap:wrap;gap:0.4rem;align-items:center;margin-left:0.35rem;";
      combatBar.appendChild(pillWrap);
    }
    const hi = findHealItem();
    const wounded = (combat.allies || []).filter((a) => a && a.hp > 0 && a.hp < a.maxHp && !a.isPlayer);
    if (wounded.length && hi) {
      pillWrap.innerHTML = wounded.map((a) => {
        const safeName = esc(a.name);
        return `<button type="button" class="mini-btn heal" data-combat-comp-heal="${safeName}" style="border-radius:999px;padding:0.38rem 0.7rem;font-weight:700;white-space:nowrap;">Heal ${safeName} (+${hi.heal})</button>`;
      }).join("");
      pillWrap.style.display = "flex";
    } else {
      pillWrap.innerHTML = "";
      pillWrap.style.display = "none";
    }
  }

    const hi = findHealItem();
    const healBtn = $("btn-stance-heal");
    if (hi) { healBtn.disabled = false; healBtn.textContent = `Heal (+${hi.heal})`; }
    else if (!combat.usedSecondWind) { healBtn.disabled = false; healBtn.textContent = "Bind Wounds (+3)"; }
    else { healBtn.disabled = true; healBtn.textContent = "No Heals"; }

    if (!combat.surpriseChecked) {
      banner.classList.remove("hidden");
      banner.style.pointerEvents = "auto";
      banner.style.zIndex = "50";
      banner.innerHTML = `<div style="display:flex;gap:0.5rem;align-items:center;justify-content:center;flex-wrap:wrap;padding:0.45rem 0.75rem;background:rgba(15,23,42,0.95);border:1.5px solid #facc15;border-radius:10px;box-shadow:0 6px 20px rgba(0,0,0,0.6);pointer-events:auto;"><button type="button" class="btn primary" style="background:#eab308;color:#18181b;font-weight:800;border:1px solid #fef08a;" data-combat-surprise="1">⚡ Roll for Surprise (DC 10)</button><button type="button" class="btn" style="font-size:0.78rem;opacity:0.85;" data-combat-surprise-skip="1">Start Without Surprise</button></div>`;
    } else if (viewState.player.x === viewState.escapeHex.x && viewState.player.y === viewState.escapeHex.y) {
      banner.innerHTML = `<button type="button" class="btn primary" data-combat-escape="1">Attempt Escape (DEX)</button>`;
    } else {
      banner.innerHTML = "";
    }
  }
}

function renderDrawer(pendingText = "", isNewScene = false) {
  if (Array.isArray(store.history)) {
    for (let i = 0; i < store.history.length; i++) {
      const item = store.history[i];
      if (typeof item !== "string") {
        if (item && typeof item === "object") {
          const txt = String(item.text || item.content || "").trim();
          const prefix = /^(user|player)$/i.test(String(item.role || "")) ? "Player: " : "DM: ";
          store.history[i] = txt ? (prefix + txt) : "";
        } else {
          store.history[i] = String(item || "");
        }
      }
    }
    store.history = store.history.filter(Boolean);
  }
  const c = store.character;
  if (!c) return;

  // Debt bar
  const debtEl = $("debt-bar");
  const activeDebtLead = ensureResurrectionDebtContract();
  if (activeDebtLead && c.debtQuest) {
    const stepsLeft = typeof c.debtStepsLeft === "number" ? c.debtStepsLeft : 100;
    const stepCol = stepsLeft <= 10 ? "#f87171" : (stepsLeft <= 25 ? "#fbbf24" : "#cbd5e1");
    const itemName = activeDebtLead.debtItem || extractDebtItemName(c.debtQuest);
    const pPos = store.atlasState?.playerPos;
    const atTarget = Boolean(
      activeDebtLead.status === "active" &&
      viewState.mode === "overworld" &&
      pPos && wrapQ(pPos.q) === wrapQ(activeDebtLead.targetQ) && pPos.r === activeDebtLead.targetR
    );

    let descHtml = "";
    let actionBtn = "";
    let pillText = `⏳ Debt: ${stepsLeft}`;
    let pillClass = "hud-debt-pill" + (stepsLeft <= 10 ? " crit" : (stepsLeft <= 25 ? " warn" : ""));

    if (atTarget) {
      descHtml = `<span>🌿 <strong>Resurrection Debt:</strong> Gather <strong>${esc(itemName)}</strong> here at ${esc(activeDebtLead.targetName)}.</span>`;
      actionBtn = `<button type="button" class="mini-btn" data-debt-gather="1" style="background:#7c3aed;color:#fff;border-color:#c4b5fd;font-weight:800;white-space:nowrap;">🌿 Collect ${esc(itemName)}</button>`;
      pillText = `🌿 Collect · ${stepsLeft}`;
    } else if (activeDebtLead.status === "ready") {
      const nearAldervale = !pPos || axialDist(pPos, { q: activeDebtLead.turnInQ ?? 0, r: activeDebtLead.turnInR ?? 0 }) <= 1;
      descHtml = `<span>🙏 <strong>Resurrection Debt (Ready):</strong> Bring <strong>${esc(itemName)}</strong> to <strong>Mother Verna</strong> just inside Aldervale's entrance.</span>`;
      if (nearAldervale) {
        actionBtn = `<button type="button" class="mini-btn" data-verna-turnin="1" style="background:#166534;color:#dcfce7;border-color:#4ade80;font-weight:800;white-space:nowrap;">✅ Turn In</button>`;
      }
      pillText = `🙏 Return · ${stepsLeft}`;
      pillClass = "hud-debt-pill warn";
    } else {
      descHtml = `<span>⏳ <strong>Resurrection Debt:</strong> ${esc(activeDebtLead.text)}</span>`;
    }

    debtEl.innerHTML = `${descHtml}<div style="display:flex;align-items:center;gap:0.55rem;flex-shrink:0;">${actionBtn}<span style="font-weight:800;color:${stepCol};white-space:nowrap;">${stepsLeft} / 100 steps</span></div>`;
    let hudPill = document.getElementById("hud-debt-pill");
    if (!hudPill) {
      const host = document.querySelector(".hud-left") || document.querySelector(".hud");
      if (host) {
        hudPill = document.createElement("span");
        hudPill.id = "hud-debt-pill";
        host.appendChild(hudPill);
      }
    }
    if (hudPill) {
      hudPill.className = pillClass;
      hudPill.textContent = pillText;
      hudPill.title = `Resurrection Debt: ${activeDebtLead.text} (${stepsLeft} overworld steps remaining) — click to view`;
      hudPill.style.display = "inline-flex";
      hudPill.style.cursor = "pointer";
      hudPill.onclick = () => setDrawerOpen(true);
    }
    debtEl.classList.remove("hidden");
  } else {
    debtEl.classList.add("hidden");
    const hp = document.getElementById("hud-debt-pill");
    if (hp) hp.style.display = "none";
  }

  // Latest exchange (clear immediately when pending so stale DM text never flashes)
  const latestEl = $("latest-exchange");
  if (latestEl) latestEl.style.display = "";
  const hist = store.history;
  const cleanLogEntry = (entry) => {
    if (/^Player:\s*\[CAMP_(?:SAFE|AMBUSH):/i.test(entry)) {
      return "Player: Attempt to make camp for the night.";
    }
    return entry
      .replace(/\s*\[(?:ASK_LEAD|RECRUIT_ATTEMPT):[^\]]+\]/gi, "")
      .replace(/^Player:\s*\[(?:DETAIL_INTERACT|HEX_MOVE):[^\]]+\]\s*/i, "Player: ");
  };
  if (pendingText) {
    latestEl.innerHTML = `<div class="log-card pending">${esc(pendingText)}</div>`;
  } else {
    const lastTwo = hist.slice(-2).filter((e) => !/^Player:\s*\[(?:BATTLE_RESULT|DEATH_REVIVE)/i.test(e));
    latestEl.innerHTML = lastTwo.map((e) => {
      const isDM = e.startsWith("DM:");
      const cleanE = cleanLogEntry(e);
      const bodyTxt = isDM ? cleanE.replace(/^DM:\s*/i, "") : cleanE;
      let html = esc(bodyTxt).replace(/\[Rolled d20:\s*([^\]]+)\]/g, '<span class="roll-chip">🎲 $1</span>');
      let hasQuote = false;
      if (isDM) {
        html = html.replace(/(&quot;|")([^"&][^"]*?)(&quot;|")/g, (_, _q1, inner) => {
          hasQuote = true;
          return `<span class="ew-dm-quote">"${inner}"</span>`;
        });
      }
      return `<div class="log-card${isDM ? " dm" : ""}${hasQuote ? " has-quote" : ""}">${html}</div>`;
    }).join("");
  }

  // Earlier log
  const earlier = hist.slice(0, -2).reverse().filter((e) => !/^Player:\s*\[(?:BATTLE_RESULT|DEATH_REVIVE)/i.test(e));
  $("history-log").innerHTML = earlier.map((e) => `<div class="log-card${e.startsWith("DM:") ? " dm" : ""}">${esc(cleanLogEntry(e))}</div>`).join("");

  /* SUPPRESS_POST_BATTLE_TEXT */
  if (store._suppressPostBattleText && (store.pendingLoot || store.pendingCoinsCopper > 0 || (store.quickActions || []).some((a) => /search the surrounding area/i.test(String(a?.label || ""))))) {
    const _le = $("latest-exchange");
    if (_le) { _le.innerHTML = ""; _le.classList.add("hidden"); }
  } else if (store._suppressPostBattleText) {
    store._suppressPostBattleText = false;
    const _le = $("latest-exchange");
    if (_le) _le.classList.remove("hidden");
  }

  // Coin pickup card
  const coinEl = $("coin-pickup");
  if (store.pendingCoinsCopper > 0) {
    coinEl.className = "";
    coinEl.innerHTML = `<div class="ew-take-row"><span class="ew-take-label">Found ${fmtGP(store.pendingCoinsCopper)}</span><button type="button" class="ew-take-btn" data-collect-coins="1">Take</button> <button type="button" class="ew-take-btn" data-leave-coins="1">Leave</button></div>`;
  } else {
    coinEl.className = "hidden";
    coinEl.innerHTML = "";
  }

  // Loot offer card (shows current occupant of each slot & backpack capacity)
  const lootEl = $("loot-offer");
  if (store.pendingLoot) {
    const { name, type } = store.pendingLoot;
    const eqSlot = type === "armor" ? "armor"
      : (type === "weapon" ? "rightHand"
      : (type === "ring" ? "leftRing"
      : (type === "charm" ? "charm1" : "")));
    const isTMap = /treasure\s*map/i.test(String(name || ""));
    const useMapBtn = isTMap ? `<button type="button" class="ew-take-btn" data-loot-slot="use-map">Use</button> ` : "";
    const eqBtn = eqSlot ? `<button type="button" class="ew-take-btn" data-loot-slot="${eqSlot}">Equip</button> ` : "";
    lootEl.className = "";
    lootEl.style.display = "";
    let swapHtml = "";
    const sw = store.pendingEquipSwap;
    if (sw && sw.newItem === name) {
      const pack = store.character?.slots?.backpack || [];
      const rows = pack.map((it, i) => it ? `<button type="button" class="ew-swap-btn" data-swap-drop-idx="${i}"><span>Drop ${esc(it)}</span><span>Slot ${i + 1}</span></button>` : "").filter(Boolean).join("");
      const discardBtn = sw.mode === "equip" && sw.oldItem ? `<button type="button" class="ew-take-btn" data-swap-discard-old="1">Discard ${esc(sw.oldItem)} &amp; Equip</button> ` : "";
      swapHtml = `<div class="ew-swap-box"><div class="ew-swap-head">${esc(sw.reason)}</div><div class="ew-swap-list">${rows}</div><div class="ew-swap-actions">${discardBtn}<button type="button" class="ew-take-btn" data-swap-cancel="1">Cancel</button></div></div>`;
    }
    lootEl.innerHTML = `<div class="ew-take-row"><span class="ew-take-label">${formatItemBadge(name)}</span><span>${useMapBtn}${eqBtn}<button type="button" class="ew-take-btn" data-loot-slot="pack">Take</button> <button type="button" class="ew-take-btn" data-loot-slot="leave">Leave</button></span></div>${swapHtml}`;
  } else {
    lootEl.className = "hidden";
    lootEl.innerHTML = "";
  }

  // Companion offer / fallen notice
  const compEl = $("companion-offer");
  if (store.pendingCompanion) {
    const o = store.pendingCompanion;
    const fee = o.priceCopper || 0;
    const canPay = getCopper() >= fee;
    const feeLabel = fee > 0 ? `Pay ${fmtCoinsShort(fee)} &amp; ` : "";
    const btns = c.companions.length < getMaxCompanions()
      ? `<button type="button" class="shop-btn" data-comp-accept="-1" ${canPay ? "" : "disabled"}>${canPay ? `${feeLabel}Recruit` : `Need ${fmtCoinsShort(fee)}`}</button>`
      : c.companions.map((x, idx) => `<button type="button" class="shop-btn" data-comp-accept="${idx}" ${canPay ? "" : "disabled"}>${feeLabel}Swap for ${esc(x.name)}</button>`).join("");
    compEl.className = "panel-box blue";
    compEl.innerHTML = `
      <div class="panel-head"><span>🤝 Companion Offer: ${esc(o.name)} (${o.role})</span>${fee > 0 ? `<span style="color:#fde047;">Fee: ${fmtGP(fee)}</span>` : `<span style="color:#86efac;">Joins Free</span>`}</div>
      <div class="panel-sub">HP ${o.hp} · ATK +${o.atk} · DMG ${o.dmg} · Range ${o.range} · Upkeep ${fmtCoinsShort(getCompanionUpkeep(o))}/turn</div>
      <div class="btn-row">${btns}<button type="button" class="mini-btn drop" data-comp-decline="1">Decline</button></div>`;
  } else if (store.pendingLeave) {
    const pl = store.pendingLeave;
    const chaMod = getMod(getEffectiveStat("CHA"));
    compEl.className = "panel-box blue";
    const modTxt = chaMod >= 0 ? `+${chaMod}` : `${chaMod}`;
    compEl.innerHTML = `
      <div class="panel-head" style="color:#fde68a;"><span>👋 Companion Restless</span></div>
      <div class="panel-sub" style="margin-bottom:0.5rem;"><strong>${esc(pl.name)}</strong> ${esc(pl.reason)}</div>
      <div class="btn-row">
        <button type="button" class="shop-btn" data-comp-convince="1">Convince to Stay (d20${modTxt} vs DC 12)</button>
        <button type="button" class="mini-btn drop" data-comp-letgo="1">Let Them Go</button>
      </div>`;
  } else if (store.fallenNotice) {
    compEl.className = "panel-box red";
    compEl.innerHTML = `
      <div class="panel-head"><span>💀 Companion Fallen</span><button type="button" class="icon-btn" data-comp-clear-fallen="1">&times;</button></div>
      <div class="panel-sub">${esc(store.fallenNotice)}</div>`;
  } else {
    compEl.className = "hidden";
    compEl.innerHTML = "";
  }

  // Encounter lock + DEX/CHA escape bar
  const lockEl = $("encounter-lock");
  if (false && store.encounterLocked && viewState.mode !== "combat") {
    const dex = fmtMod(getMod(getEffectiveStat("DEX")));
    const cha = fmtMod(getMod(getEffectiveStat("CHA")));
    lockEl.className = "panel-box amber";
    lockEl.innerHTML = `
      <div class="panel-head"><span>⚠️ Overworld Encounter Locked</span><span>DC 12 to Leave</span></div>
      <div class="panel-sub">Resolve this encounter or roll DEX/CHA to break away (failure triggers battle or a setback).</div>
      <div class="btn-row">
        <button type="button" class="qa-btn" style="flex:1;" data-escape-stat="DEX">🏃 Slip Away (DEX ${dex})</button>
        <button type="button" class="qa-btn" style="flex:1;" data-escape-stat="CHA">🗣️ Talk Past (CHA ${cha})</button>
      </div>`;
  } else {
    lockEl.className = "hidden";
    lockEl.innerHTML = "";
  }

  // Legacy Transport Strip removed (physical horses & boats on overworld + manual Dismount button)
  const trEl = $("transport-strip");
  if (trEl) { trEl.className = "hidden"; trEl.innerHTML = ""; }

  // Standardized Shop Panel
  const shopEl = $("shop-panel");
  const shopHtml = renderShopHTML();
  if (shopHtml) {
    shopEl.className = "";
    shopEl.innerHTML = shopHtml;
  // BEGIN_SHOP_ONLY_VIEW
  {
    const inTownMap = (viewState.mode === "detail" || viewState.mode === "explore") &&
      (viewState.submapTemplate === "village" || viewState.submapTemplate === "town" || viewState.submapTemplate === "city");
    if ((viewState.mode === "overworld" || combat.active) && store.activeVenue) {
      store.activeVenue = null;
    }
    const isCampVenue = Boolean(viewState.isCampScene && !combat.active && store.activeVenue === "camp");
    const isShopOnly = Boolean((inTownMap || isCampVenue) && shopHtml && store.activeVenue);
    const hideIds = [
      "latest-exchange", "history-log", "npc-lead-bar",
      "quick-actions", "actions-list", "roll-choices",
      "coin-pickup", "loot-offer", "companion-offer", "encounter-lock"
    ];
    for (const id of hideIds) {
      const el = document.getElementById(id);
      if (!el) continue;
      if (isShopOnly) {
        el.style.display = "none";
      } else if (el.style.display === "none") {
        el.style.display = "";
      }
    }
    const drawer = document.getElementById("story-drawer");
    if (drawer) {
      const body = drawer.querySelector(".drawer-body");
      const rightCol = drawer.querySelector(".ew-right-col");
      if (rightCol) rightCol.style.display = isShopOnly ? "none" : "";
      if (body) body.style.display = "";
      const inp = document.getElementById("action-input");
      if (inp) {
        const comp = inp.closest("form, .composer, .prompt-box, .input-row");
        if (comp && comp !== drawer && comp !== body && !comp.closest("#shop-panel")) {
          comp.style.display = isShopOnly ? "none" : "";
        }
      }
    }
  }
  // END_SHOP_ONLY_VIEW
  } else {
    shopEl.className = "hidden";
    shopEl.innerHTML = "";
    for (const _id of ["latest-exchange", "history-log", "npc-lead-bar", "quick-actions", "actions-list", "roll-choices", "coin-pickup", "loot-offer", "companion-offer", "encounter-lock"]) {
      const _el = document.getElementById(_id);
      if (_el && _el.style.display === "none") _el.style.display = "";
    }
  }

  // NPC Interaction Bar: Ask about leads + Dice-Rolled Recruit button (settlement NPCs & wild encounters)
  const npcLeadEl = $("npc-lead-bar");
  if (npcLeadEl) {
    const isNpcChat = Boolean(store.activeInterlocutor && store.activeInterlocutor.kind === "npc");
    const isBuildingChat = Boolean(store.activeInterlocutor && store.activeInterlocutor.kind === "building");
    const isWildEncounter = Boolean(viewState.mode === "overworld" && store.encounterHexKey && !store.pendingCompanion);
    const canAskLeads = !isNewScene && (isNpcChat || isBuildingChat) && store.leads.length > 0 && viewState.mode !== "combat";
    const partyFull = (store.character?.companions?.length || 0) >= getMaxCompanions();
    const activePoiRecruitBlocked = Boolean(
      store.activeInterlocutor && (
        store.activeInterlocutor.noRecruit ||
        store.activeInterlocutor.poiId === "poi_verna" ||
        /mother\s+verna/i.test(String(store.activeInterlocutor.name || "")) ||
        (Array.isArray(viewState.pois) && viewState.pois.some((p) => p && p.id === store.activeInterlocutor.poiId && p.noRecruit))
      )
    );
    const canRecruit = !isNewScene && (isNpcChat || isWildEncounter) && viewState.mode !== "combat" && !store.pendingCompanion && !partyFull && !(isNpcChat && activePoiRecruitBlocked);
    const showPartyFullNote = !isNewScene && isNpcChat && viewState.mode !== "combat" && !store.pendingCompanion && partyFull && !activePoiRecruitBlocked;

    if (canAskLeads || canRecruit) {
      const parts = [];
      if (canRecruit) {
        const chaMod = fmtMod(getMod(getEffectiveStat("CHA")));
        const targetLbl = isNpcChat ? store.activeInterlocutor.name : "NPC";
        parts.push(`<button type="button" class="ew-pill-btn ew-pill-recruit" data-recruit-npc="${esc(targetLbl)}"><span>Recruit</span><span class="ew-pill-tag">CHA ${chaMod}</span></button>`);
      }
      if (canAskLeads) {
        const items = (store.leads || []).map((raw, i) => {
          const txt = typeof raw === "string" ? raw : raw.text;
          return `<button type="button" class="ew-lead-item" data-lead-ask="${i}">${esc(txt)}</button>`;
        }).join("");
        parts.push(`<details class="ew-leads-drop"><summary class="ew-pill-btn ew-pill-leads">Leads (${store.leads.length}) ▾</summary><div class="ew-leads-menu">${items}</div></details>`);
      }
      npcLeadEl.className = "ew-npc-pills";
      npcLeadEl.innerHTML = parts.join("");
    } else {
      npcLeadEl.className = "hidden";
      npcLeadEl.innerHTML = "";
    }
  }

  // Contextual Overworld Camp Reminder (no distance or odds exposed)
  let campRemEl = $("camp-reminder-bar");
  const qaHost = $("quick-actions");
  if (!campRemEl && qaHost && qaHost.parentElement) {
    campRemEl = document.createElement("div");
    campRemEl.id = "camp-reminder-bar";
    qaHost.parentElement.insertBefore(campRemEl, qaHost);
  }
  if (campRemEl) {
    const sk = ensureSoakPool(c);
    const lowHp = c.hp < Math.ceil(c.maxHp * 0.65);
    const lowSoak = sk.max > 0 && sk.current === 0;
    const woundedComp = (c.companions || []).some((comp) => comp && comp.hp < Math.ceil(comp.maxHp * 0.7));
    const showRem = viewState.mode === "overworld" && !combat.active && !store.encounterLocked && !isOnCivilizedLandmark() && (lowHp || lowSoak || woundedComp);
    if (showRem) {
      const reason = lowHp ? "Your health is running low" : (woundedComp ? "A companion is wounded" : "Your Soak guard is depleted");
      campRemEl.innerHTML = `<div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;padding:0.45rem 0.65rem;margin-bottom:0.5rem;background:rgba(124,45,18,0.35);border:1px solid rgba(251,146,60,0.45);border-radius:8px;font-size:0.82rem;color:#ffedd5;"><span>⛺ ${reason} — consider making camp.</span><button type="button" class="mini-btn" style="border-color:#fb923c;color:#ffedd5;" data-overworld-camp="1">⛺ Camp</button></div>`;
    } else {
      campRemEl.innerHTML = "";
    }
  }

  // Quick actions (with inline skill-check badges where mechanical) & roll choices
  const _talkName = String(store.activeInterlocutor?.name || "").trim();
  const _gateTitle = String(store.chapterGate?.title || "").trim().toLowerCase();
  $("quick-actions").innerHTML = store.quickActions.map((a, i) => {
    const rawLbl = String(a.label || "");
    let lbl = /loot the fallen enemy/i.test(rawLbl) ? "Search the surrounding area" : rawLbl;
    if (_talkName) {
      const escName = _talkName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      lbl = lbl.replace(new RegExp(`^Ask\\s+${escName}\\s+about\\s+`, "i"), "Ask about ");
    }
    const isPrimary = Boolean(
      (_gateTitle && lbl.toLowerCase().includes(_gateTitle)) ||
      /^search the surrounding area$/i.test(lbl)
    );
    return `<button type="button" class="qa-btn ew-pill-btn${isPrimary ? " ew-pill-primary" : ""}" data-qa="${i}"><span>${esc(lbl)}</span></button>`;
  }).join("");

  $("roll-choices").innerHTML = store.rollChoices.map((ch, i) =>
    `<button type="button" class="qa-btn" data-choice="${i}"><span>${esc(ch.label)}</span></button>`
  ).join("");

  // Leads popover (interactive cards with Auto-Link, Chart & Track, and Ask/Pursue)
  const curPos = store.atlasState?.playerPos || { q: 0, r: 0 };
  let leadsUpdated = false;
  const questLeads = (store.leads || [])
    .map((raw, i) => ({ raw, i }))
    .filter(({ raw }) => raw && typeof raw === "object" && (raw.kind === "contract" || raw.kind === "quest" || Boolean(raw.charterId) || Boolean(raw.debtContract) || /mother verna/i.test(String(raw.turnInName || raw.debtGiver || ""))));
  $("leads-list").innerHTML = questLeads.length
    ? questLeads.map(({ raw, i }) => {
        const l = typeof raw === "string"
          ? { id: `str_${i}`, text: raw, kind: "rumor", status: "active", tracked: false, targetQ: null, targetR: null, targetName: "" }
          : raw;
        if (typeof raw === "string") { store.leads[i] = l; leadsUpdated = true; }

        // Auto-link plain rumors that mention an existing landmark (e.g. "Frost Stead")
        if (typeof l.targetQ !== "number") {
          const matched = matchKnownLandmarkInText(l.text);
          if (matched) {
            l.targetQ = matched.q;
            l.targetR = matched.r;
            l.targetName = matched.name;
            l.dir = compassBearing(curPos, matched);
            l.dist = axialDist(curPos, matched);
            leadsUpdated = true;
          }
        }

        const isContract = l.kind === "contract";
        const isReady = isContract && l.status === "ready";
        const dest = isReady && typeof l.turnInQ === "number"
          ? { q: l.turnInQ, r: l.turnInR, name: l.turnInName }
          : (typeof l.targetQ === "number" ? { q: l.targetQ, r: l.targetR, name: l.targetName } : null);
        const distTxt = dest ? `${compassBearing(curPos, dest)} · ${fmtMiles(axialDist(curPos, dest))}` : "";
        const badge = isReady
          ? `<span class="lead-badge ready">Ready to Turn In</span>`
          : (l.debtContract
            ? `<span class="lead-badge contract" style="background:#312e81;color:#e0e7ff;border-color:#818cf8;">Resurrection Debt</span>`
            : (isContract ? `<span class="lead-badge contract">Quest</span>` : `<span class="lead-badge rumor">Rumor</span>`));
        const metaLines = [];
        if (dest) metaLines.push(isReady ? `Return to <strong>${esc(dest.name)}</strong> (${distTxt})` : `Target: <strong>${esc(dest.name)}</strong> (${distTxt})`);
        if (isContract && (l.objectiveType === "cull" || l.objectiveType === "sabotage")) metaLines.push(`Progress: <strong>${Number(l.progress) || 0} / ${Number(l.targetCount) || 1}</strong>`);
        if (!isReady && l.objectiveType === "chest_loot") {
            metaLines.push(`Objective: Open <strong>${esc(l.chestName || "Hidden Quest Chest")}</strong> inside for <strong>${esc(l.questItem || "Quest Relic")}</strong>`);
          } else if (!isReady && l.objectiveType === "kill_loot" && l.bossName) {
            metaLines.push(`Objective: Slay <strong>${esc(l.bossName)}</strong> inside for <strong>${esc(l.questItem || "Quest Relic")}</strong>`);
          } else if (!isReady && l.objectiveType === "sabotage") {
            const prog = Number(l.progress) || 0;
            const tot = Math.max(1, Number(l.targetCount) || 3);
            metaLines.push(`Objective: Destroy <strong>${esc(l.sabotageObjectName || "targets")}</strong> (${prog}/${tot})`);
          }
          if (isContract && !isReady && l.turnInName) metaLines.push(`Turn in at: ${esc(l.turnInName)} (${l.turnInQ}, ${l.turnInR})`);
        if (l.charterId && !isReady && /\bsurvey\b/i.test(String(l.text || ""))) {
          metaLines.push(`Objective: Succeed on any rolled action at <strong>${esc(l.targetName || "the site")}</strong>`);
        }
        if (l.debtContract) {
          metaLines.push(`Objective: Collect <strong>${esc(l.debtItem)}</strong> · Reward: <strong>${esc(l.debtRewardLabel || "Lift Resurrection Debt")}</strong>`);
        } else if (isContract && (l.rewardCopper || l.rewardItem)) {
          metaLines.push(`Reward: ${fmtCoinsShort(l.rewardCopper)}${l.rewardItem ? ` + ${esc(l.rewardItem)}` : ""}`);
        }

        const trackHtml = dest
          ? `<button type="button" class="track-btn${l.tracked ? " on" : ""}" data-lead-track="${esc(l.id)}">${l.tracked ? "📍 Tracking" : "📍 Track on Map"}</button>`
          : `<button type="button" class="track-btn" data-lead-chart="${i}">🗺️ Chart &amp; Track</button>`;
        const askLabel = store.activeInterlocutor ? `💬 Ask ${esc(store.activeInterlocutor.name)}` : ((viewState.mode === "explore" || store.activeVenue) ? "💬 Ask Here" : "💬 Pursue");

        return `
          <div class="lead-card${l.tracked ? " tracked" : ""}${isReady ? " ready" : ""}">
            <div class="lead-card-top">
              <div class="lead-card-title">${badge}${esc(l.text)}</div>
              ${l.debtContract ? "" : `<button type="button" class="icon-btn" title="${isContract ? "Abandon quest" : "Dismiss rumor"}" data-lead-del="${i}">&times;</button>`}
            </div>
            ${metaLines.map((m) => `<div class="lead-card-meta">${m}</div>`).join("")}
            <div class="lead-actions">
              ${(l.objectiveType === "delivery" && typeof l.turnInQ === "number" && axialDist(curPos, { q: l.turnInQ, r: l.turnInR }) <= 1)
                ? `<button type="button" class="mini-btn" style="background:#166534;border-color:#4ade80;color:#dcfce7;font-weight:700;" data-delivery-claim="${esc(l.id)}">📦 Deliver &amp; Collect</button>`
                : ""}
              ${(isReady && l.charterId && typeof l.turnInQ === "number" && axialDist(curPos, { q: l.turnInQ, r: l.turnInR }) <= 1)
                ? `<button type="button" class="mini-btn" style="background:#166534;border-color:#4ade80;color:#dcfce7;font-weight:700;" data-charter-claim="${esc(l.id)}">✅ Turn In Quest</button>`
                : ""}
              ${(isReady && !l.charterId && !l.debtContract && !/mother verna/i.test(String(l.turnInName || l.debtGiver || "")) && (typeof l.turnInQ !== "number" || axialDist(curPos, { q: l.turnInQ, r: l.turnInR }) <= 1))
                ? `<button type="button" class="mini-btn" style="background:#166534;border-color:#4ade80;color:#dcfce7;font-weight:700;" data-quest-card-turnin="${esc(l.id)}">✅ Turn In</button>`
                : ""}
              ${(isReady && (l.debtContract || /mother verna/i.test(String(l.turnInName || l.debtGiver || ""))) && (typeof l.turnInQ !== "number" || axialDist(curPos, { q: l.turnInQ, r: l.turnInR }) <= 1))
                ? `<button type="button" class="mini-btn" style="background:#166534;border-color:#4ade80;color:#dcfce7;font-weight:700;" data-verna-turnin="1">Turn In</button>`
                : ""}
              ${trackHtml}
              <button type="button" class="mini-btn" data-lead-ask="${i}">${askLabel}</button>
            </div>
          </div>`;
      }).join("")
    : `<span class="shop-desc">No active quests. Visit a Tavern or Elder Hall to pick one up.</span>`;
  const delList = Array.isArray(store.deletedLeads) ? store.deletedLeads : [];
  if (delList.length > 0 && $("leads-list")) {
    const delItems = delList.map((dl, di) => {
      const lbl = typeof dl === "string" ? dl : (dl.text || "Saved lead");
      return `<div style="display:flex;align-items:center;justify-content:space-between;gap:0.4rem;padding:0.35rem 0;border-top:1px solid rgba(255,255,255,0.08);font-size:0.82rem;">
        <span style="opacity:0.85;">${esc(lbl)}</span>
        <span style="display:flex;gap:0.25rem;flex-shrink:0;">
          <button type="button" class="mini-btn" data-lead-restore="${di}">↩️ Restore</button>
          <button type="button" class="icon-btn" title="Delete permanently" data-lead-purge="${di}">&times;</button>
        </span>
      </div>`;
    }).join("");
    $("leads-list").innerHTML += `<details style="margin-top:0.65rem;padding:0.45rem 0.6rem;background:rgba(15,23,42,0.55);border:1px solid rgba(255,255,255,0.1);border-radius:8px;">
      <summary style="cursor:pointer;font-size:0.82rem;color:#94a3b8;font-weight:600;">🗑️ Deleted Leads (${delList.length})</summary>
      <div style="margin-top:0.35rem;">${delItems}</div>
    </details>`;
  }
  if (leadsUpdated) saveState();
}

function renderLoadoutModal() {
  /* normalize duplicate healing names */
  if (store.character?.slots?.backpack && typeof parseStackItem === "function" && typeof formatStackItem === "function") {
    const _pack = store.character.slots.backpack;
    let _merged = false;
    const _map = {
      "Linen Bandage Roll": "Linen Bandage Roll (+4 HP)",
      "Healing Draught": "Healing Draught (+8 HP)",
      "Travel Rations": "Travel Rations (+4 HP)"
    };
    for (let _i = 0; _i < _pack.length; _i++) {
      if (!_pack[_i]) continue;
      const _p = parseStackItem(_pack[_i]);
      if (_map[_p.base]) {
        const _canon = _map[_p.base];
        const _existingIdx = _pack.findIndex((x, j) => j !== _i && x && parseStackItem(x).base === _canon);
        if (_existingIdx !== -1) {
          const _ex = parseStackItem(_pack[_existingIdx]);
          const _total = _ex.count + _p.count;
          _pack[_existingIdx] = formatStackItem(_canon, _total);
          _pack[_i] = "";
        } else {
          _pack[_i] = formatStackItem(_canon, _p.count);
        }
        _merged = true;
      }
    }
    if (_merged && typeof saveState === "function") saveState();
  }
  /* auto-heal equipped stacks */
  if (store.character?.slots && typeof parseStackItem === "function" && typeof addItemToBackpack === "function") {
    const _sl = store.character.slots;
    for (const _k of ["armor", "leftHand", "rightHand", "leftRing", "rightRing", "charm1", "charm2"]) {
      const _v = _sl[_k];
      if (!_v) continue;
      const _p = parseStackItem(_v);
      if (_p.count > 1) {
        _sl[_k] = _p.base;
        addItemToBackpack(_p.base, _p.count - 1);
        saveState();
      }
    }
  }
  const c = store.character;
  if (!c) return;

  ensureProgressionFields(c);
  const xpInfo = getXpProgress(c);

  let progEl = $("modal-xp-box");
  const statsEl = $("modal-stats");
  if (statsEl && !progEl) {
    progEl = document.createElement("div");
    progEl.id = "modal-xp-box";
    statsEl.parentElement.insertBefore(progEl, statsEl);
  }
  if (progEl) {
    const perkPills = (c.perks || []).map((pid) => {
      const pk = MILESTONE_PERKS.find((x) => x.id === pid);
      return pk ? `<span class="xp-perk-pill" title="${esc(pk.desc)}">★ ${esc(pk.name)}</span>` : "";
    }).join("");

    let perkPickerHtml = "";
    if (c.unspentPerks > 0) {
      const choices = MILESTONE_PERKS.filter((p) => !(c.perks || []).includes(p.id));
      perkPickerHtml = `
        <div class="xp-perk-picker">
          <div style="font-size:12px;font-weight:700;color:#fde68a;margin-bottom:5px;">✨ Milestone Perk Available — Choose 1:</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${choices.map((p) => `<button type="button" class="mini-btn" style="border-color:#eab308;color:#fef08a;" data-pick-perk="${p.id}" title="${esc(p.desc)}">★ ${esc(p.name)} — ${esc(p.desc)}</button>`).join("")}
          </div>
        </div>`;
    }

    progEl.innerHTML = `
      <div class="xp-sheet-bar">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;">
          <strong style="color:#fde68a;font-size:13px;">Level ${xpInfo.level}${xpInfo.isMax ? " (MAX)" : ""}</strong>
          <span style="color:#cbd5e1;font-size:12px;">${xpInfo.xp.toLocaleString()} / ${xpInfo.nextFloor.toLocaleString()} XP</span>
        </div>
        <div class="xp-track"><div class="xp-fill" style="width:${xpInfo.pct.toFixed(1)}%"></div></div>
        ${c.unspentStatPoints > 0 ? `<div style="margin-top:6px;font-size:12px;color:#86efac;font-weight:700;">✨ ${c.unspentStatPoints} Attribute Point${c.unspentStatPoints > 1 ? "s" : ""} available — click + on any stat below!</div>` : ""}
        ${perkPills ? `<div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:5px;">${perkPills}</div>` : ""}
        ${perkPickerHtml}
      </div>`;
  }

  if (statsEl) {
    statsEl.innerHTML = ABILITIES.map((ab) => {
      const eff = getEffectiveStat(ab);
      const bonus = eff - (c.stats[ab] ?? 10);
      const bTag = bonus ? ` (${bonus > 0 ? "+" : ""}${bonus})` : "";
      const plusBtn = c.unspentStatPoints > 0
        ? `<button type="button" class="stat-plus-btn" data-spend-stat="${ab}" title="Spend 1 point on ${ab}">+1</button>`
        : "";
      return `<div class="stat-card"><div class="k">${ab}</div><div class="v">${eff}<span style="font-size:0.72rem;color:#86efac;">${bTag}</span></div><div class="m">${fmtMod(getMod(eff))}</div>${plusBtn}</div>`;
    }).join("");

    let alignEl = $("modal-align-box");
    if (!alignEl) {
      alignEl = document.createElement("div");
      alignEl.id = "modal-align-box";
      statsEl.parentElement.insertBefore(alignEl, statsEl.nextSibling);
    }
    if (alignEl) alignEl.remove();
  }

  const sl = c.slots;

  // 1. Live HP & active buff pills
  const hpPct = c.maxHp ? (c.hp / c.maxHp) : 1;
  const statusPills = [
    `<span class="lo-pill hp${hpPct < 0.5 ? " low" : ""}">HP ${c.hp}/${c.maxHp}</span>`
  ];
  if (c.poisoned) statusPills.push(`<span class="lo-pill poison">☠️ Poisoned</span>`);
  if ((c.venomCoating || 0) > 0) statusPills.push(`<span class="lo-pill buff">🗡️ Venom +2 DMG</span>`);
  if (c.ward && c.ward.hits > 0) statusPills.push(`<span class="lo-pill buff">🛡️ Ward ${c.ward.soak} (${c.ward.hits}h)</span>`);
  if ((c.tallowOil || 0) > 0) statusPills.push(`<span class="lo-pill buff">🛢️ Tallow +2 Lock</span>`);

  // 2. Quick-Use Supplies strip (auto-surfaces every usable consumable from backpack)
  const quickBtns = [];
  sl.backpack.forEach((item, idx) => {
    if (!item || !String(item).trim()) return;
    const rawStr = String(item);
    const parsed = typeof parseStackItem === "function" ? parseStackItem(rawStr) : { base: rawStr, count: 1 };
    const base = parsed.base || rawStr;
    const cnt = parsed.count > 1 ? ` ×${parsed.count}` : "";
    const heal = getHealAmount(base);

    if (/herbal\s*poultice/i.test(base)) {
      quickBtns.push(`<button type="button" class="lo-quick-btn" data-lo-use-supply="${idx}"><span>🌿 ${esc(base)}${cnt}</span><span class="lo-q-tag">Cure +4 HP</span></button>`);
    } else if (/antidote/i.test(base)) {
      quickBtns.push(`<button type="button" class="lo-quick-btn" data-lo-use-supply="${idx}"><span>🧪 ${esc(base)}${cnt}</span><span class="lo-q-tag">Cure Poison</span></button>`);
    } else if (/spiced\s*jerky/i.test(base)) {
      quickBtns.push(`<button type="button" class="lo-quick-btn util" data-lo-use-supply="${idx}"><span>🍖 ${esc(base)}${cnt}</span><span class="lo-q-tag">Ally +6 HP</span></button>`);
    } else if (/venom\s*coating/i.test(base)) {
      quickBtns.push(`<button type="button" class="lo-quick-btn util" data-lo-use-supply="${idx}"><span>🗡️ ${esc(base)}${cnt}</span><span class="lo-q-tag">+2 DMG</span></button>`);
    } else if (/bearskin\s*wrap/i.test(base)) {
      quickBtns.push(`<button type="button" class="lo-quick-btn util" data-lo-use-supply="${idx}"><span>🛡️ ${esc(base)}${cnt}</span><span class="lo-q-tag">Ward 2</span></button>`);
    } else if (/tallow\s*oil/i.test(base)) {
      quickBtns.push(`<button type="button" class="lo-quick-btn util" data-lo-use-supply="${idx}"><span>🛢️ ${esc(base)}${cnt}</span><span class="lo-q-tag">+2 Lock</span></button>`);
    } else if (heal > 0) {
      quickBtns.push(`<button type="button" class="lo-quick-btn" data-use-heal="${idx}"><span>💚 ${esc(base)}${cnt}</span><span class="lo-q-tag">+${heal} HP</span></button>`);
    } else if (/treasure\s*map/i.test(base)) {
      quickBtns.push(`<button type="button" class="lo-quick-btn util" data-use-map="${idx}"><span>🗺️ ${esc(base)}${cnt}</span><span class="lo-q-tag">Reveal Hoard</span></button>`);
    } else if (/\btorch\b/i.test(base) && viewState.mode === "explore" && viewState.submapTemplate === "dungeon" && !viewState.delveLit) {
      quickBtns.push(`<button type="button" class="lo-quick-btn util" data-use-torch="${idx}"><span>🔥 ${esc(base)}${cnt}</span><span class="lo-q-tag">Light Delve</span></button>`);
    }
  });

  const quickBarHtml = `
    <div class="lo-quick-wrap">
      <div class="lo-quick-head">
        <span class="lo-sec-title">Quick-Use Supplies</span>
        <div class="lo-status-pills">${statusPills.join("")}</div>
      </div>
      <div class="lo-quick-list">
        ${quickBtns.length ? quickBtns.join("") : `<span style="font-size:12px;color:#94a3b8;">No usable consumables in your backpack.</span>`}
      </div>
    </div>`;

  // 3. Equipped Gear slots (drag to pack or click Unequip — no accidental Drop)
  const box = (lbl, val, key, cls = "") => `
    <div class="slot-box equip-drop-slot ${cls}" data-equip-slot="${key}" draggable="${val ? "true" : "false"}" title="${val ? "Drag to a pack slot to unequip or swap" : "Drop a matching item here"}">
      <div class="slot-label-row">
        <span class="slot-label">${lbl}</span>
        ${val ? `<span class="slot-grip">⋮⋮</span>` : ""}
      </div>
      ${val
        ? `<div class="slot-item">${formatItemBadge(val)}</div>
           <div class="mini-row"><button type="button" class="mini-btn" style="border-color:#94a3b8;color:#cbd5e1;" data-unequip-slot="${key}" title="Move to backpack">↩ Unequip</button></div>`
        : `<div class="slot-empty">Empty</div>`}
    </div>`;

  // 4. Backpack 10-slot grid (2x5 beside Equipped Gear)
  const packUsed = sl.backpack.filter((x) => x && String(x).trim()).length;
  const packHtml = sl.backpack.map((item, idx) => {
    const heal = getHealAmount(item);
    const ltype = item ? inferLootType(item) : "item";
    const isCharm = Boolean(item && /\b(charm|amulet|talisman|pendant|totem|brooch)\b/i.test(String(item)));
    const canEquip = Boolean(item && (ltype === "armor" || ltype === "weapon" || ltype === "shield" || ltype === "ring" || isCharm));
    const isCampSupply = Boolean(item && /(venom\s*coating|bearskin\s*wrap|tallow\s*oil|herbal\s*poultice|antidote|spiced\s*jerky)/i.test(String(item)));
    return `
      <div class="slot-box pack-drop-slot" data-pack-idx="${idx}" draggable="${item ? "true" : "false"}" title="${item ? "Drag onto a matching gear slot to equip, or onto another pack slot to move/stack" : "Drop an item here"}">
        <div class="slot-label-row">
          <span class="slot-label">Pack ${idx + 1}</span>
          ${item ? `<span class="slot-grip">⋮⋮</span>` : ""}
        </div>
        ${item
          ? `<div class="slot-item">${formatItemBadge(item)}</div>
             <div class="mini-row">
               ${isCampSupply ? `<button type="button" class="mini-btn heal" data-lo-use-supply="${idx}">Use</button>` : (heal > 0 ? `<button type="button" class="mini-btn heal" data-use-heal="${idx}">+${heal} HP</button>` : "")}
               ${/treasure\s*map/i.test(String(item)) ? `<button type="button" class="mini-btn" style="border-color:#eab308;color:#fde68a;" data-use-map="${idx}">Map</button>` : ""}
               ${/\btorch\b/i.test(String(item)) && viewState.mode === "explore" && viewState.submapTemplate === "dungeon" && !viewState.delveLit ? `<button type="button" class="mini-btn" style="border-color:#f59e0b;color:#fef3c7;" data-use-torch="${idx}">Light</button>` : ""}
               ${canEquip ? `<button type="button" class="mini-btn" style="border-color:#38bdf8;color:#bae6fd;" data-equip-pack="${idx}">Equip</button>` : ""}
               ${item && typeof parseStackItem === "function" && parseStackItem(item).count > 1 ? `<button type="button" class="mini-btn" style="border-color:#94a3b8;color:#e2e8f0;" data-split-pack="${idx}" title="Split 1 into an empty slot">Split</button>` : ""}
               <button type="button" class="mini-btn drop" data-clear-pack="${idx}">Drop</button>
             </div>`
          : `<div class="slot-empty">Empty</div>`}
      </div>`;
  }).join("");

  const slotsEl = $("modal-slots");
  if (slotsEl) {
    slotsEl.innerHTML = `
      ${quickBarHtml}
      <div class="lo-columns">
        <div class="lo-col">
          <div class="lo-col-head">
            <span class="lo-sec-title">Equipped Gear</span>
            <span class="lo-drag-hint">Drop matching gear here</span>
          </div>
          <div class="lo-equip-grid">
            ${box("Armor", sl.armor, "armor", "equip lo-span-2")}
            ${box("Left Hand", sl.leftHand, "leftHand", "equip")}
            ${box("Right Hand", sl.rightHand, "rightHand", "equip")}
            ${box("💍 Left Ring", sl.leftRing, "leftRing", "equip")}
            ${box("💍 Right Ring", sl.rightRing, "rightRing", "equip")}
            ${box("🧿 Charm 1", sl.charm1, "charm1", "charm")}
            ${box("🧿 Charm 2", sl.charm2, "charm2", "charm")}
          </div>
        </div>
        <div class="lo-col">
          <div class="lo-col-head">
            <span class="lo-sec-title">Backpack (${packUsed}/${sl.backpack.length})</span>
            <span class="lo-drag-hint">Drag to equip or stack</span>
          </div>
          <div class="lo-pack-grid">${packHtml}</div>
        </div>
      </div>
      ${(() => {
        const wandOn = hasWandEquipped(c);
        const ws = getWandSkillInfo(c);
        if (!wandOn && ws.xp === 0) return "";
        const lockedInCombat = Boolean(combat.active);
        const prepHtml = [0, 1, 2, 3].map((slotIdx) => {
          const sid = ws.prepared[slotIdx] || "";
          const sp = sid ? SPELL_BY_ID[sid] : null;
          const opts = [`<option value="">— Empty Slot —</option>`].concat(
            ws.learned.map((id) => {
              const d = SPELL_BY_ID[id];
              return `<option value="${id}" ${id === sid ? "selected" : ""}>${d.icon} ${esc(d.name)}</option>`;
            })
          ).join("");
          return `
            <div class="lo-prep-slot${sp ? "" : " empty"}">
              <div class="lo-prep-key">
                <span>Slot ${slotIdx + 1} (Key ${slotIdx + 1})</span>
                ${sp && sp.concentration ? `<span style="color:#fbbf24;">2r Conc</span>` : ""}
              </div>
              <select class="lo-prep-select" data-spell-prep-slot="${slotIdx}" ${lockedInCombat ? "disabled" : ""}>${opts}</select>
              <div style="font-size:11px;color:#94a3b8;line-height:1.3;">${sp ? esc(sp.desc) : "Choose a learned spell before battle."}</div>
            </div>`;
        }).join("");

        const unlearned = SPELL_DEFS.filter((d) => !ws.learned.includes(d.id));
        const learnHtml = ws.unlocksAvailable > 0 && unlearned.length
          ? `<div style="margin-top:4px;">
              <div class="lo-sec-title" style="color:#fde68a;margin-bottom:5px;">✨ ${ws.unlocksAvailable} New Spell Unlock${ws.unlocksAvailable === 1 ? "" : "s"} Ready — Choose a Spell to Learn</div>
              <div class="lo-learn-grid">
                ${unlearned.map((d) => `
                  <div class="lo-learn-card">
                    <div style="min-width:0;">
                      <div style="font-size:12.5px;font-weight:700;color:#fef08a;">${d.icon} ${esc(d.name)}${d.concentration ? ' <span style="font-size:10px;color:#fbbf24;">(2r Conc)</span>' : ""}</div>
                      <div style="font-size:11px;color:#cbd5e1;line-height:1.3;">${esc(d.desc)}</div>
                    </div>
                    <button type="button" class="mini-btn" style="border-color:#facc15;color:#fef08a;flex-shrink:0;" data-spell-learn="${d.id}">Learn</button>
                  </div>`).join("")}
              </div>
            </div>`
          : "";

        const xpLabel = ws.allLearned
          ? `Wand Skill: ${ws.xp.toLocaleString()} XP (All ${SPELL_DEFS.length} Spells Learned)`
          : `Wand Skill: ${ws.xp.toLocaleString()} / ${ws.nextThreshold.toLocaleString()} XP (${WAND_XP_PER_SPELL - ws.xpIntoLevel} XP to next spell)`;

        return `
          <div class="lo-spellbook">
            <div class="lo-sb-head">
              <span class="lo-sec-title" style="color:#e9d5ff;">🪄 Wand Spellbook ${wandOn ? "(Equipped)" : "(Equip a Wand to Cast)"} ${lockedInCombat ? "· Locked in Combat" : ""}</span>
              <div class="lo-sb-xp-wrap">
                <span>${esc(xpLabel)}</span>
                <span class="lo-sb-bar"><span style="width:${ws.pct.toFixed(0)}%;"></span></span>
              </div>
            </div>
            <div class="lo-prep-grid">${prepHtml}</div>
            ${learnHtml}
          </div>`;
      })()}`;
  }
}

function renderPartyModal() {
  const c = store.character;
  const body = $("party-modal-body");
  if (!c || !body) return;
  const heroLv = Math.max(1, Number(c.level) || 1);
  const compCards = [];
  for (let i = 0; i < getMaxCompanions(); i++) {
    const comp = c.companions[i];
    if (comp) {
      ensureCompanionFields(comp);
      enrichMercCard(comp);
      const hpPct = Math.round((comp.hp / Math.max(1, comp.maxHp)) * 100);
      const xpNeed = getCompanionXpThreshold(comp.level);
      const xpPct = Math.min(100, Math.round((comp.xp / Math.max(1, xpNeed)) * 100));
      const loy = getLoyaltyMeta(comp.loyalty);
      const leavePct = (getCompanionLeaveChance(comp, 0.03) * 100).toFixed(2);
      const upkeepVal = getCompanionUpkeep(comp);
      const hi = comp.hp < comp.maxHp ? findHealItem() : null;
      const a = comp.attrs || { STR: 12, DEX: 12, CON: 12, WIS: 11 };
      const gearHtml = (comp.loadout || []).map((g) => `<span class="rc-gear-pill">${esc(g)}</span>`).join("");
      const capNote = (comp.level >= heroLv && comp.xp >= xpNeed) ? ` · Cap (Lv ${heroLv})` : "";
      const primaryAction = comp.pendingRevival
        ? `<button type="button" class="mini-btn heal" data-comp-revive="${i}" style="background:#b45309;border-color:#fbbf24;color:#fff;font-weight:700;">🎲 Roll Revival (DC 12)</button>`
        : (store.pendingLeave && store.pendingLeave.name === comp.name
            ? `<button type="button" class="mini-btn heal" data-comp-convince="1" style="background:#0369a1;border-color:#7dd3fc;color:#fff;font-weight:700;">🎲 Convince to Stay</button>`
            : (hi ? `<button type="button" class="mini-btn heal" data-comp-heal="${i}">Heal +${hi.heal}</button>` : ""));

      compCards.push(`
        <article class="recruit-card is-joined" style="--rc-accent:${comp.accent || "#d97706"};">
          <div class="rc-head">
            <div class="rc-title-wrap">
              <div class="rc-name">${esc(comp.name)}</div>
              <div class="rc-role-row">
                <span class="rc-role-badge">${esc(comp.roleLabel || comp.role)}</span>
                <span class="rc-lvl-badge">Lv. ${comp.level} · <span style="color:${loy.color};">${loy.icon} ${loy.label} ${comp.loyalty}</span></span>
              </div>
            </div>
          </div>
          <div class="rc-body">
            <div class="rc-portrait">${renderMercPortraitSVG(comp)}</div>
            <div class="rc-vitals">
              <div class="rc-stat"><span>HP</span><strong>${comp.hp}/${comp.maxHp}</strong></div>
              <div class="rc-stat"><span>ATK</span><strong>+${comp.atk}</strong></div>
              <div class="rc-stat"><span>DMG</span><strong>${comp.dmg}</strong></div>
              <div class="rc-stat"><span>RNG</span><strong>${comp.range || 1}</strong></div>
            </div>
          </div>
          <div class="hp-bar" style="margin:0;"><div class="hp-fill" style="width:${hpPct}%"></div></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.45rem;">
            <div>
              <div style="font-size:0.65rem;color:#fde68a;display:flex;justify-content:space-between;"><span>⭐ XP</span><span>${comp.xp}/${xpNeed}${capNote}</span></div>
              <div style="height:5px;border-radius:999px;background:#27272a;overflow:hidden;margin-top:2px;"><div style="height:100%;width:${xpPct}%;background:#eab308;"></div></div>
            </div>
            <div>
              <div style="font-size:0.65rem;color:${loy.color};display:flex;justify-content:space-between;"><span>Loyalty</span><span>Leave ${leavePct}%</span></div>
              <div style="height:5px;border-radius:999px;background:#27272a;overflow:hidden;margin-top:2px;"><div style="height:100%;width:${comp.loyalty}%;background:${loy.color};"></div></div>
            </div>
          </div>
          <div class="rc-attrs">
            <span><b>STR</b> ${a.STR}</span>
            <span><b>DEX</b> ${a.DEX}</span>
            <span><b>CON</b> ${a.CON}</span>
            <span><b>WIS</b> ${a.WIS}</span>
          </div>
          <div class="rc-gear">${gearHtml}</div>
          <div class="rc-fact">“${esc(comp.fact || comp.origin || "Steadfast frontier companion.")}”</div>
          <div class="rc-foot" style="flex-wrap:wrap;">
            <span class="rc-upkeep">Upkeep ${fmtCoinsShort(upkeepVal)}/step</span>
            <div class="mini-row" style="margin-left:auto;">
              ${primaryAction}
              <button type="button" class="mini-btn drop" data-comp-dismiss="${i}">Dismiss</button>
            </div>
          </div>
        </article>`);
    } else {
      compCards.push(`
        <div class="comp-card empty" style="display:flex;align-items:center;justify-content:center;text-align:center;min-height:220px;border-radius:10px;">
          <div>Empty Companion Slot<br/><span style="opacity:0.75;font-size:0.78rem;">Hire mercenaries at a Tavern or recruit an NPC in chat</span></div>
        </div>`);
    }
  }
  body.innerHTML = `
    <div class="panel-head" style="color:#93c5fd;">
      <span>Active Party (${c.companions.length}/${getMaxCompanions()})</span>
      <span class="shop-desc">Earn XP, gear & loyalty together</span>
    </div>
    <div class="recruit-card-grid" style="grid-template-columns:repeat(auto-fit, minmax(255px, 1fr));">${compCards.join("")}</div>`;
}

function syncUI() {
  /* SYNC_TAUNT_BTN */
  if ($("btn-stance-taunt")) {
    const tBtn = $("btn-stance-taunt");
    const holdingWand = Boolean(store.character && weaponInfo().wand);
    const cd = combat.tauntCooldown || 0;
    tBtn.disabled = !combat.active || !combat.surpriseChecked || combat.turnBusy || holdingWand || cd > 0;
    tBtn.textContent = cd > 0 ? `🗣️ Taunt (${cd}r)` : "🗣️ Taunt";
    tBtn.title = holdingWand
      ? "Cannot Taunt while wielding a Wand (forfeits armor soak)"
      : (cd > 0 ? `Taunt on cooldown (${cd} round${cd > 1 ? "s" : ""} left)` : "Free Shout: Pull foes within 4 hexes onto you for 2 rounds (3-round cooldown)");
  }
  queueMicrotask(() => syncRecruitPromptVisibility());
  syncHUD();
  renderDrawer();
  if ($("loadout-modal") && !$("loadout-modal").classList.contains("hidden")) renderLoadoutModal();
  if ($("party-modal") && !$("party-modal").classList.contains("hidden")) renderPartyModal();
}

// ==============================================================================
// CANVAS RENDERING
// ==============================================================================


function renderFrame() {
  if (store.character) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth, h = window.innerHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#08090d"; ctx.fillRect(0, 0, w, h);

    const dx = viewState.cam.tx - viewState.cam.x, dy = viewState.cam.ty - viewState.cam.y;
    if (Math.hypot(dx, dy) < 0.4 || Math.abs(dx) > OVERWORLD_R * 6) { viewState.cam.x = viewState.cam.tx; viewState.cam.y = viewState.cam.ty; }
    else { viewState.cam.x += dx * 0.22; viewState.cam.y += dy * 0.22; }

    if (viewState.mode === "overworld") drawOverworld(ctx, w, h, { drawResurrectionDebtTracker, drawTreasureMapXs });
    else drawDetailAndCombat(ctx, w, h, { drawCampgroundOverlay });
  }
  requestAnimationFrame(renderFrame);
}

// ==============================================================================
// STEP & INTERACTION HANDLERS
// ==============================================================================
function stepOverworldTo(hit) {
  if (!hit || typeof hit.q !== "number" || typeof hit.r !== "number") return;
  if (isArcticBorder(hit.r)) { flashNotice(`Impassable Arctic mountains block the ${hit.r > 0 ? "southern" : "northern"} edge.`, 2600); return; }
  const nq = wrapQ(hit.q);
  hit = { ...hit, q: nq, r: clampR(hit.r) };
  if (Date.now() < viewState.stepMotion.lockUntil) return;
  const pos = store.atlasState.playerPos || { q: 0, r: 0 };
  const d = axialDist(pos, hit);
  if (d !== 1) return;

  store.encounterLocked = false;

  const info = getOverworldHexInfo(hit.q, hit.r);
  if (info?.impassable) { flashNotice(`⛰️ ${info.name || "Impassable Crags"} block the way — find a pass or follow the road.`, 2400); return; }
  if (!info?.isLandmark && typeof tickOverworldWeatherVisual === "function") tickOverworldWeatherVisual(info?.kind);
  if (!info?.isLandmark && typeof recordSnowTrackStep === "function" && classifyWaterKind(info) === "none") {
    recordSnowTrackStep(pos, hit, (store.character?.transport?.mode === "horse") ? "horse" : "foot");
  }

  // Bumping into a landmark immediately enters its Underworld map (mandatory dismount)
  const _awPath = Array.isArray(viewState.autoWalkPath) ? viewState.autoWalkPath : [];
  const _isAutoWalkFinalDest = !viewState.autoWalkActive
    || _awPath.length === 0
    || (_awPath.length === 1 && wrapQ(_awPath[0].q) === wrapQ(hit.q) && _awPath[0].r === hit.r);
  if (info.isLandmark && _isAutoWalkFinalDest) {
    if (viewState.autoWalkActive && typeof cancelOverworldAutoWalk === "function") cancelOverworldAutoWalk();
    const fromHex = { q: pos.q, r: pos.r };
    const tr = store.character?.transport;
    if (tr && tr.mode === "horse") {
      tr.mode = "foot";
      tr.parkedHorse = { q: fromHex.q, r: fromHex.r };
      flashNotice("🐎 Dismounted — your horse waits outside.", 2400);
    } else if (tr && tr.mode === "boat") {
      tr.mode = "foot";
      tr.parkedBoat = { q: fromHex.q, r: fromHex.r };
      flashNotice("⛵ Moored your boat at the shore.", 2400);
    }
    store.atlasState.playerPos = { q: hit.q, r: hit.r };
    store.encounterHexKey = null;
    store.activeVenue = null;
    clearActiveInterlocutor();
    revealOverworldAround(hit.q, hit.r, 2);
    if (info.node) {
      info.node.status = "visited";
      store.atlasState.currentNodeId = info.node.id;
    }
    void runMapFadeTransition(() => {
      clearStoryAndActionsPanel("enter_detail"); openDetailMap(1, hit, fromHex);
      checkTownGuardHostilityOnEntry();
      updateCameraTarget(true);
      syncUI();
    });
    saveState();

    calmOverworldChasers();
    const arrivedContract = (store.leads || []).find(
      (l) => l && l.kind === "contract" && l.status === "active" && l.targetQ === hit.q && l.targetR === hit.r
    );
    if (drawerOpen) setDrawerOpen(false);
    syncUI();
    if (arrivedContract) {
      setTicker(`📜 Entered ${info.name} — explore inside to hunt down your bounty target!`);
    } else {
      setTicker(`Entered ${info.name} — explore inside or use the Exit gate to return to the overworld.`);
    }
    return;
  }

  // Bumping directly into a wandering/chasing enemy engages them immediately
  // Chapter Bosses wait inside their revealed lair building (not on open overworld hexes)

  const bumpedEnemy = getRoamingEnemyAt(hit.q, hit.r);
  if (bumpedEnemy && store.character?.transport?.mode === "horse") {
    const g = store._horseGraze;
    const now = Date.now();
    if (!g || g.id !== bumpedEnemy.id || now > g.until) {
      store._horseGraze = { id: bumpedEnemy.id, until: now + 6000 };
      flashNotice(`🐎 You skirt past ${bumpedEnemy.name}! (Collide again to engage)`, 2600);
      return;
    }
    store._horseGraze = null;
  }
  if (bumpedEnemy) {
    store.atlasState.playerPos = { q: hit.q, r: hit.r };
  /* WALK_PASSIVE_HEAL_5HEX */
  {
    const _wc = store.character;
    if (_wc) {
      _wc.stepsSinceCampRest = (typeof _wc.stepsSinceCampRest === "number" ? _wc.stepsSinceCampRest : 5) + 1;
      if (!_wc.poisoned && _wc.hp < _wc.maxHp) {
        _wc.campWalkSteps = (Number(_wc.campWalkSteps) || 0) + 1;
        if (_wc.campWalkSteps >= 5) {
          _wc.campWalkSteps = 0;
          _wc.hp = Math.min(_wc.maxHp, _wc.hp + 1);
          flashNotice("🥾 Steady march restored +1 HP.", 1800);
        }
      }
    }
  }
    store.activeVenue = null;
    clearActiveInterlocutor();
    store.activeMapEnemy = { scope: "overworld", enemyId: bumpedEnemy.id };
    revealOverworldAround(hit.q, hit.r, 2);
    updateCameraTarget(false);
    saveState();
    setTicker(`⚔️ You engage ${bumpedEnemy.name}!`);
    startBattle(bumpedEnemy.enemies, [], { surprise: !bumpedEnemy.aggro, ambushed: false }, hooks);
    return;
  }

  // Passive healing while traveling in the overworld between engagements
  if (!combat?.active && store.character && typeof store.character.hp === "number" && typeof store.character.maxHp === "number") {
    let healedAny = false;
    if (store.character.hp < store.character.maxHp) {
      store.character.hp = Math.min(store.character.maxHp, store.character.hp + 1);
      healedAny = true;
    }
    if (Array.isArray(store.character.companions)) {
      for (const comp of store.character.companions) {
        if (comp && typeof comp.hp === "number" && typeof comp.maxHp === "number" && comp.hp < comp.maxHp) {
          comp.hp = Math.min(comp.maxHp, comp.hp + 1);
          healedAny = true;
        }
      }
    }
    if (healedAny) {
      if (typeof saveState === "function") saveState();
      if (typeof syncUI === "function") syncUI();
    }
  }

  const tr = store.character?.transport || (store.character.transport = { mode: "foot", hasBoat: false, hasHorse: false, parkedHorse: null, parkedBoat: null });
  const wKind = classifyWaterKind(info);
  const hitKey = `${hit.q},${hit.r}`;

  const worldBoat = store.atlasState?.worldBoats?.[hitKey];
  const isParkedBoat = tr.parkedBoat && tr.parkedBoat.q === hit.q && tr.parkedBoat.r === hit.r;
  if (wKind !== "none" && tr.mode !== "boat" && (worldBoat || isParkedBoat)) {
    if (tr.mode === "horse") tr.parkedHorse = { q: pos.q, r: pos.r };
    tr.mode = "boat";
    tr.hasBoat = true;
    if (worldBoat) delete store.atlasState.worldBoats[hitKey];
    if (isParkedBoat) tr.parkedBoat = null;
    flashNotice("⛵ Boarded the boat!", 2200);
  } else if (wKind !== "none" && tr.mode === "horse") {
    tr.mode = "foot";
    tr.parkedHorse = { q: pos.q, r: pos.r };
    flashNotice("🐎 Auto-dismounted to swim — your horse waits on the shore.", 2800);
  } else if (wKind === "none" && tr.mode === "boat") {
    tr.mode = "foot";
    tr.parkedBoat = { q: pos.q, r: pos.r };
    flashNotice("⛵ Auto-disembarked — your boat is moored at the water's edge.", 2600);
  }

  const isOnFoot = !tr.mode || tr.mode === "foot";
  if (wKind === "none" && isOnFoot && tr.parkedHorse && wrapQ(tr.parkedHorse.q) === wrapQ(hit.q) && tr.parkedHorse.r === hit.r) {
    tr.mode = "horse";
    tr.parkedHorse = null;
    flashNotice("🐎 Remounted your horse!", 2000);
  }

  const wildEntry = Object.entries(store.atlasState?.wildMounts || {}).find(
    ([, wh]) => wh && wrapQ(wh.q) === wrapQ(hit.q) && wh.r === hit.r
  );
  if (wKind === "none" && isOnFoot && wildEntry) {
    handleWildHorseBump(wildEntry[0], hit);
    return;
  }

  const isBoatNow = tr.mode === "boat";
  const isHorseNow = tr.mode === "horse";
  if (wKind !== "none") {
    if (!isBoatNow) {
      const dur = wKind === "ford" ? 350 : 1350;
      const msg = wKind === "ford" ? "Wading across shallow ford..." : "Swimming across deep water...";
      triggerStepTrudge(pos, hit, dur, "#38bdf8", msg);
    }
  } else if (isMountainTerrain(info) && !isHorseNow) {
    triggerStepTrudge(pos, hit, 680, "#fb923c");
  }

  store.atlasState.playerPos = { q: hit.q, r: hit.r };
  playStepSfx(isBoatNow ? "boat" : (isHorseNow ? "horse" : "foot"));
  store.encounterHexKey = null;
  store.activeVenue = null;
  clearActiveInterlocutor();
  revealOverworldAround(hit.q, hit.r, 2);
  saveState();
  updateCameraTarget(false);
  if (drawerOpen) setDrawerOpen(false);
  syncUI();

  // Discovery XP (+5) the first time you uncover a landmark on the overworld
  {
    const c = ensureProgressionFields(store.character);
    const pos = store.atlasState?.playerPos;
    const nodes = Object.values(store.atlasState?.nodes || {});
    if (c && pos) {
      for (const nd of nodes) {
        if (!nd || typeof nd.q !== "number") continue;
        const dKey = `node::${nd.id || `${nd.q},${nd.r}`}`;
        if (!c.discoveredXpKeys.includes(dKey) && axialDist(pos, nd) <= 1) {
          c.discoveredXpKeys.push(dKey);
          awardXP(5, `Discovered ${nd.name || "landmark"}`);
        }
      }
    }
  }

  // Check Elder Hall quest arrival progress
  const readyCharters = checkElderCharterProgress();
  if (readyCharters.length > 0) {
    const c = readyCharters[0];
    flashNotice(`✅ Quest complete! Return to ${c.turnInName} to claim your reward.`, 3800);
    setTicker(`Quest ready to turn in at ${c.turnInName} — follow the gold pointer.`);
    syncUI();
  }

  // Tick companion upkeep & random overworld departures
  const compTick = tickCompanionOverworld();
  if (compTick.departed.length > 0) {
    flashNotice(compTick.departed[0], 3200);
    setTicker(compTick.departed.join(" · "));
    syncUI();
  }

  // Tick wandering & chasing overworld enemies (2-hex detection, 5-hex chase leash)
  const roamTick = tickOverworldRoamingEnemies(hit);
  if (roamTick.caughtBy || (roamTick.alerts || []).some((a) => /spotted you/i.test(a))) {
    cancelOverworldAutoWalk();
  }
  const __onBoat = store.character?.transport?.mode === "boat";
  const engagedRoaming = __onBoat
    ? null
    : (roamTick.caughtBy || (store.character?.transport?.mode !== "horse" ? getRoamingEnemyAt(hit.q, hit.r) : null));
  if (__onBoat && (roamTick.caughtBy || getRoamingEnemyAt(hit.q, hit.r))) {
    const chaser = roamTick.caughtBy || getRoamingEnemyAt(hit.q, hit.r);
    flashNotice(`⛵ Your boat glides past ${chaser?.name || "shore raiders"} — no ambush.`, 2200);
    setTicker(`⛵ Outpaced ${chaser?.name || "shore raiders"} on the water.`);
  } else if (engagedRoaming) {
    const chaser = engagedRoaming;
    store.activeMapEnemy = { scope: "overworld", enemyId: chaser.id };
    saveState();
    setTicker(`⚔️ ${chaser.name} caught up to you!`);
    startOverworldBattleWithFade(chaser.enemies, [], { surprise: false, ambushed: true }, hooks);
    return;
  }
  if (roamTick.alerts.length) {
    flashNotice(roamTick.alerts[0], 2200);
    setTicker(roamTick.alerts[0]);
  }
  saveState();

  // Rare wilderness encounter roll (4-step cooldown)
  viewState.stepsSinceEncounter++;
  if (store.character?.debtQuest) {
    if (typeof store.character.debtStepsLeft !== "number") store.character.debtStepsLeft = 100;
    store.character.debtStepsLeft = Math.max(0, store.character.debtStepsLeft - 1);
    const rem = store.character.debtStepsLeft;
    const debtLead = ensureResurrectionDebtContract();
    const pPos = store.atlasState?.playerPos;
    if (debtLead && pPos && debtLead.status === "active" && wrapQ(pPos.q) === wrapQ(debtLead.targetQ) && pPos.r === debtLead.targetR) {
      cancelOverworldAutoWalk();
      saveState();
      syncUI();
      showNotice(`🌿 You reached the ${debtLead.targetName}! Click "Collect ${debtLead.debtItem}" in the story drawer.`);
      setDrawerOpen(true);
    }
    if (rem === 25) {
      showNotice("⚠️ Resurrection Debt: 25 overworld steps remain before your borrowed life expires.");
    } else if (rem === 10) {
      showNotice("⚠️ Resurrection Debt: Only 10 overworld steps remain! Fulfill your debt or perish!");
    } else if (rem <= 0) {
      cancelOverworldAutoWalk();
      store.character.hp = 0;
      saveState();
      syncUI();
      triggerRevive();
      return;
    }
  }
  const __stepOnRoad = (typeof isRoadHex === "function") && isRoadHex(hit.q, hit.r);
  if (__stepOnRoad) { saveState(); return; }
  const baseChance = (wKind === "deep" && !isBoatNow) ? 0.22 : (info.kind === "mtn" ? 0.16 : 0.11);
  const chance = (store.character?.transport?.mode === "horse") ? baseChance * 0.5 : baseChance;
  const nearHostile = (store.atlasState?.roamingEnemies || []).some((e) => e && axialDist(e, hit) <= 2);
  const autoWalkRisk = (viewState.autoWalkActive && nearHostile) ? 0.25 : 0;
  if (!isBoatNow && viewState.stepsSinceEncounter >= (autoWalkRisk > 0 ? 1 : 4) && Math.random() < (chance + autoWalkRisk)) {
    cancelOverworldAutoWalk();
    viewState.stepsSinceEncounter = 0;
    store.encounterLocked = false;
    store.activeMapEnemy = null;
    const recentDm = (store.chat || []).slice().reverse().find((m) => m && m.role === "dm")?.text || "";
    const bKind = String(info.kind || "meadow").toLowerCase();
    let pack = null;
    if (/war-?hound|hound|wolf/i.test(recentDm)) {
      pack = [
        { name: "War-Hound", hp: 10, ac: 12, atk: 3, dmg: 4, range: 1, role: "beast" },
        { name: "Timber Wolf", hp: 8, ac: 11, atk: 2, dmg: 3, range: 1, role: "beast" }
      ];
    } else if (/skeleton|undead|ghoul/i.test(recentDm)) {
      pack = [
        { name: "Crypt Stalker", hp: 10, ac: 11, atk: 2, dmg: 3, range: 1, role: "stalker" },
        { name: "Bone Archer", hp: 7, ac: 11, atk: 2, dmg: 3, range: 3, role: "archer" }
      ];
    } else if (bKind === "moor" || bKind === "swamp") {
      pack = [
        { name: "Moor Warg", hp: 10, ac: 12, atk: 3, dmg: 4, range: 1, role: "beast" },
        { name: "Fen Slinger", hp: 7, ac: 11, atk: 2, dmg: 3, range: 3, role: "archer" }
      ];
    } else if (bKind === "mtn" || bKind === "crag" || bKind === "taiga" || bKind === "tundra") {
      pack = [
        { name: "Crag Raider", hp: 11, ac: 12, atk: 3, dmg: 4, range: 1, role: "melee" },
        { name: "Ridge Scout", hp: 8, ac: 12, atk: 2, dmg: 3, range: 3, role: "archer" }
      ];
    } else if (bKind === "forest") {
      pack = [
        { name: "Forest Brigand", hp: 10, ac: 12, atk: 3, dmg: 4, range: 1, role: "stalker" },
        { name: "Brush Bowman", hp: 7, ac: 11, atk: 2, dmg: 3, range: 3, role: "archer" }
      ];
    } else {
      pack = [
        { name: "Roadside Bandit", hp: 10, ac: 12, atk: 2, dmg: 4, range: 1, role: "melee" },
        { name: "Wilds Cutthroat", hp: 8, ac: 12, atk: 2, dmg: 3, range: 1, role: "stalker" }
      ];
    }
    viewState.biomeKey = info.kind || "plains";
    viewState.biomeName = info.style?.name || info.name || "Wilds";
    saveState();
    flashNotice(`⚔️ Open-air skirmish in ${info.name} — ${pack[0].name} blocks your path!`, 2600);
    setTicker(`⚔️ Wilderness clash in ${info.name}!`);
    startOverworldBattleWithFade(pack, [], { surprise: false, ambushed: Boolean(autoWalkRisk > 0) }, hooks);
    return;
  } else {
    setTicker(`Traveled into ${info.name} (${hit.q}, ${hit.r}).`);
  }
}

function hitTestDetail(wx, wy) {
  let best = null, bestD = DETAIL_R * 0.96;
  for (let y = 0; y < viewState.rows; y++) {
    for (let x = 0; x < viewState.cols; x++) {
      const p = detHexToPx(x, y);
      const d = Math.hypot(wx - p.x, wy - p.y);
      if (d < bestD) { bestD = d; best = { x, y }; }
    }
  }
  return best;
}

// Drag-to-pan + click-to-move
let dragStart = null, dragged = false;
canvas.addEventListener("mousedown", (e) => { dragStart = { x: e.clientX, y: e.clientY, px: viewState.pan.x, py: viewState.pan.y }; dragged = false; });
window.addEventListener("mousemove", (e) => {
  if (dragStart) {
    const dx = e.clientX - dragStart.x, dy = e.clientY - dragStart.y;
    if (Math.hypot(dx, dy) > 6) dragged = true;
    if (dragged) { viewState.pan.x = dragStart.px + dx; viewState.pan.y = dragStart.py + dy; }
  }
  const rect = canvas.getBoundingClientRect();
  const z = 1;
  const __cw = canvas.clientWidth || rect.width, __ch = canvas.clientHeight || rect.height;
  const __lx = (typeof e.offsetX === "number" && e.target === canvas) ? e.offsetX : (e.clientX - rect.left);
  const __ly = (typeof e.offsetY === "number" && e.target === canvas) ? e.offsetY : (e.clientY - rect.top);
  const __up = (viewState.mode === "overworld") ? owUncurvePt(__lx, __ly, __cw, __ch) : ((viewState.mode === "explore" || viewState.mode === "combat" || Boolean(combat?.active)) ? submapUncurvePt(__lx, __ly, __cw, __ch) : { x: __lx, y: __ly });
  const wx = (__up.x - __cw / 2) / z + (viewState.cam.x - viewState.pan.x);
  const wy = (__up.y - __ch / 2) / z + (viewState.cam.y - viewState.pan.y);
  viewState.hoveredHex = viewState.mode === "overworld" ? pxToOwHex(wx, wy) : hitTestDetail(wx, wy);
});
window.addEventListener("mouseup", () => { dragStart = null; });

// BEGIN_ROAD_RIGHTCLICK
canvas.addEventListener("contextmenu", (e) => {
  if (viewState.mode !== "overworld" || combat.active) return;
  e.preventDefault();
  const rect = canvas.getBoundingClientRect();
  const z = Math.max(0.45, Math.min(2.2, viewState.zoom || 1));
  const __cw = canvas.clientWidth || rect.width, __ch = canvas.clientHeight || rect.height;
  const __lx = (typeof e.offsetX === "number" && e.target === canvas) ? e.offsetX : (e.clientX - rect.left);
  const __ly = (typeof e.offsetY === "number" && e.target === canvas) ? e.offsetY : (e.clientY - rect.top);
  const __up = (viewState.mode === "overworld") ? owUncurvePt(__lx, __ly, __cw, __ch) : ((viewState.mode === "explore" || viewState.mode === "combat" || Boolean(combat?.active)) ? submapUncurvePt(__lx, __ly, __cw, __ch) : { x: __lx, y: __ly });
  const wx = (__up.x - __cw / 2) / z + (viewState.cam.x - viewState.pan.x);
  const wy = (__up.y - __ch / 2) / z + (viewState.cam.y - viewState.pan.y);
  const hit = pxToOwHex(wx, wy);
  if (!hit || typeof hit.q !== "number" || typeof hit.r !== "number") return;
  const wq = wrapQ(hit.q);
  const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
  if (wq === wrapQ(pos.q) && hit.r === pos.r && typeof window.openPlayerOverworldMenu === "function") {
    window.openPlayerOverworldMenu(e.clientX, e.clientY);
    return;
  }
  if (typeof window.hidePlayerOverworldMenu === "function") window.hidePlayerOverworldMenu();
  if (removeRoadAtHex(wq, hit.r)) {
    saveState();
    syncUI();
    flashNotice("Cleared road from hex.", 1800);
  }
});
// END_ROAD_RIGHTCLICK

canvas.addEventListener("click", async (e) => {
  if (dragged || combat.turnBusy) return;
  $("leads-pop").classList.add("hidden");
  $("menu-pop").classList.add("hidden");

  const rect = canvas.getBoundingClientRect();
  const z = 1;
  const __cw = canvas.clientWidth || rect.width, __ch = canvas.clientHeight || rect.height;
  const __lx = (typeof e.offsetX === "number" && e.target === canvas) ? e.offsetX : (e.clientX - rect.left);
  const __ly = (typeof e.offsetY === "number" && e.target === canvas) ? e.offsetY : (e.clientY - rect.top);
  const __up = (viewState.mode === "overworld") ? owUncurvePt(__lx, __ly, __cw, __ch) : ((viewState.mode === "explore" || viewState.mode === "combat" || Boolean(combat?.active)) ? submapUncurvePt(__lx, __ly, __cw, __ch) : { x: __lx, y: __ly });
  const wx = (__up.x - __cw / 2) / z + (viewState.cam.x - viewState.pan.x);
  const wy = (__up.y - __ch / 2) / z + (viewState.cam.y - viewState.pan.y);

  if (viewState.mode === "overworld") {
    const clickedHex = pxToOwHex(wx, wy);
    if (viewState.autoWalkActive) {
      cancelOverworldAutoWalk("Auto-walk cancelled.");
      return;
    }
    const curPos = store.atlasState?.playerPos || { q: 0, r: 0 };
    const distClick = axialDist(curPos, clickedHex);
    if (distClick > 1) {
      startOverworldAutoWalk(clickedHex);
      return;
    }
    stepOverworldTo(clickedHex);
    return;
  }

  const cell = hitTestDetail(wx, wy);
  if (!cell) return;
  const { x, y } = cell;

  if (viewState.mode === "explore") {
    await handleExploreDetailCell(x, y);
    return;
  }

  // Combat clicks
  if (viewState.mode === "combat" && combat.active) {
    if (!combat.surpriseChecked) {
      combat.turnBusy = false;
      await runSurpriseRoll(hooks);
      return;
    }
    /* ALLY_ORDER_CLICK */
    if (combat.allyOrder && combat.allyOrder.kind === "move") {
      const ordAlly = (combat.allies || []).find((a) => a && a.hp > 0 && !a.escaped && a.id === combat.allyOrder.allyId);
      if (!ordAlly) {
        combat.allyOrder = null;
      } else if (isBlocked(x, y) || isHexWallBlocked(x, y)) {
        setTicker("Cannot order companion onto a blocked hex.");
        return;
      } else {
        ordAlly.order = { type: "move", x, y, holdOnArrival: true };
        combat.allyOrder = null;
        setTicker(`📍 Ordered ${ordAlly.name} to move to formation (${x}, ${y}).`);
        pushPopFX(x, y, "📍", "#38bdf8", "FORMATION");
        syncUI();
        return;
      }
    }
    /* MAGIC_COMBAT_CLICK */
    if (combat.concentration && combat.concentration.roundsLeft > 0) {
      setTicker("✨ Concentrating — your turn is locked until the spell finishes.");
      return;
    }
    if (combat.armedSpell) {
      await castPlayerSpell(combat.armedSpell, x, y, hooks);
      syncUI();
      return;
    }
    const en = combat.enemies.find((u) => u.hp > 0 && !u.escaped && u.x === x && u.y === y);
    if (en) { await attackEnemyAt(en, hooks); return; }
    if (distDet(viewState.player, { x, y }) !== 1 || isBlocked(x, y) || isHexWallBlocked(x, y)) return;
    if (combat.allies.some((a) => a.hp > 0 && !a.escaped && a.x === x && a.y === y)) return;

    viewState.player = { x, y };
    if (await applyHexHazardOnEnter(null, x, y, true, null, hooks)) return;
    revealDetailAroundPlayer();
    updateCameraTarget(false);
    if (x === viewState.escapeHex.x && y === viewState.escapeHex.y) { await attemptCombatEscape(hooks); return; }
    if (!combat.movedThisTurn) {
      combat.movedThisTurn = true;
      combat.pendingNote = "Moved";
      setTicker("Moved — Attack, Dash, Brace, Heal, or End Turn.");
      syncUI();
    } else {
      const wasSurp = combat.surprise; combat.surprise = false;
      runNonPlayerTurns("Dashed", wasSurp, hooks);
    }
  }
});

// Shared explore-mode step & bump-to-interact handler (used by both mouse click and QEA/ZDC keys)
let _detailStepBusy = false;
async function handleExploreDetailCell(x, y) {
  if (_detailStepBusy || viewState.mode !== "explore" || !viewState.player) return;
  if (x === viewState.player.x && y === viewState.player.y) { setDrawerOpen(!drawerOpen); return; }
  if (distDet(viewState.player, { x, y }) !== 1) return;
  _detailStepBusy = true;
  try {
    if (viewState.stairsHex && x === viewState.stairsHex.x && y === viewState.stairsHex.y) {
      persistSubmap(); openDetailMap(viewState.submapLevel + 1); checkTownGuardHostilityOnEntry();
      syncUI(); return;
    }
    const poi = viewState.pois.find((p) => p.x === x && p.y === y);
    if (poi) {
      if (poi.kind === "shortcut" || /\bshortcut\s*gate\b/i.test(String(poi.name || ""))) {
        const doExit = () => {
          if (typeof clearStoryAndActionsPanel === "function") clearStoryAndActionsPanel("exit_overworld");
          const title = viewState.submapTitle;
          const outHex = exitToOverworld();
          if (store.character?.transport?.mountOnExit) {
            store.character.transport.mountOnExit = false;
            store.character.transport.mode = "horse";
            flashNotice("🐎 Mounted your new Frontier Saddle Horse!", 2600);
            saveState();
          }
          syncUI();
          setTicker(outHex ? `Exited ${title} to the overworld (${outHex.q}, ${outHex.r}).` : `Descended to Level 1 of ${title}.`);
        };
        if (typeof runMapFadeTransition === "function") {
          void runMapFadeTransition(doExit);
        } else {
          doExit();
        }
        return;
      }
      if (poi.kind === "portal") {
        store.encounterLocked = false;
        const title = viewState.submapTitle;
        let outHex = null;
        await runMapFadeTransition(() => {
          clearStoryAndActionsPanel("exit_overworld"); outHex = exitToOverworld();
          syncUI();
        });
        flashNotice(`🌀 Teleported from ${title} back to the overworld!`, 3200);
        syncUI();
        return;
      }
      if (poi.kind === "quest_sabotage") {
        viewState.pois = (viewState.pois || []).filter((p) => p && p.id !== poi.id);
        persistSubmap();
        if (typeof playCoinClink === "function") playCoinClink();

        const lead = (store.leads || []).find((l) => l && l.id === poi.questLeadId);
        let msg = `You destroy the ${poi.name}!`;
        if (lead) {
          if (!Array.isArray(lead.sabotagedIds)) lead.sabotagedIds = [];
          if (!lead.sabotagedIds.includes(poi.id)) lead.sabotagedIds.push(poi.id);
          const total = Math.max(1, Number(lead.targetCount) || 3);
          lead.progress = Math.min(total, lead.sabotagedIds.length);
          if (lead.progress >= total) {
            lead.status = "ready";
            store.leads.forEach((x) => { if (x && typeof x === "object") x.tracked = false; });
            lead.tracked = true;
            msg = `You destroy the final ${lead.sabotageObjectName || "target"} (${lead.progress}/${total})! Return to ${lead.turnInName} to claim your reward.`;
            flashNotice(`🔥 Sabotage complete (${lead.progress}/${total})! Return to ${lead.turnInName}.`, 4200);
            setTicker(`✅ Quest Ready! Return to ${lead.turnInName}.`);
          } else {
            msg = `You smash and burn the ${poi.name} (${lead.progress}/${total} destroyed).`;
            flashNotice(`🔥 ${lead.sabotageObjectName || "Target"} destroyed (${lead.progress}/${total})!`, 3000);
            setTicker(`🔥 Sabotage progress: ${lead.progress}/${total}`);
          }
        }
        if (Array.isArray(store.history)) {
          store.history.push(`Player: Destroy ${poi.name}`);
          store.history.push(`DM: ${msg}`);
        }
        saveState();
        if (typeof renderDrawer === "function") renderDrawer("", false);
        if (typeof speakDM === "function") speakDM(msg);
        syncUI();
        return;
      }

      if (poi.kind === "quest_chest") {
        const item = poi.questItem || "Quest Relic";
        addItemToBackpack(item, 1);
        viewState.pois = (viewState.pois || []).filter((p) => p && p.id !== poi.id);
        persistSubmap();
        if (typeof playCoinClink === "function") playCoinClink();

        const lead = (store.leads || []).find((l) => l && l.id === poi.questLeadId);
        if (lead) {
          lead.status = "ready";
          store.leads.forEach((x) => { if (x && typeof x === "object") x.tracked = false; });
          lead.tracked = true;
        }
        const turnIn = lead ? `${lead.turnInName} (${lead.turnInQ}, ${lead.turnInR})` : "the quest giver";
        const msg = `You pry open the ${poi.name} and recover the ${item}! Return it to ${turnIn}.`;
        if (Array.isArray(store.history)) {
          store.history.push(`Player: Open ${poi.name}`);
          store.history.push(`DM: ${msg}`);
        }
        saveState();
        flashNotice(`📦 Recovered ${item}! Return to ${turnIn}.`, 4200);
        setTicker(`✅ Quest Ready! Deliver ${item} to ${turnIn}.`);
        if (typeof renderDrawer === "function") renderDrawer("", false);
        if (typeof speakDM === "function") speakDM(msg);
        syncUI();
        return;
      }

      if (poi.kind === "sacred_altar") {
        await resolveSacredRiteRoll(poi);
        return;
      }
      if (poi.kind === "ruin_inspect") {
        await resolveRuinInspectRoll(poi);
        return;
      }
      if (poi.kind === "toll_npc") {
        const fee = 60;
        if (getCopper() >= fee) {
          setCopper(getCopper() - fee);
          recordWorldDelta("alteredLandmarks", viewState.submapKey, "toll_paid");
          flashNotice(`🪙 Paid ${fmtCoinsShort(fee)} unofficial toll — passage granted (watch your back).`, 3000);
        } else {
          flashNotice("Not enough coin for the toll — refuse or fight!", 2600);
        }
        saveState();
        syncUI();
        return;
      }
      if (poi.kind === "abbey_npc" || poi.kind === "abbey_relic") {
        await resolveAbbeyRite(poi);
        return;
      }
      if (poi.isTreasureHoard) {
        await resolveTreasureHoard(poi);
        return;
      }
      if (viewState.submapTemplate === "dungeon" && (poi.kind === "stash" || poi.kind === "chest")) {
        await resolveCaveStashRoll(poi);
        return;
      }
      if (poi.kind === "enemy") {
        clearActiveInterlocutor();
        store.activeVenue = null;
        store.activeMapEnemy = { scope: "underworld", poiId: poi.id, x: poi.x, y: poi.y, isBoss: Boolean(poi.isBoss) };
        setTicker(`⚔️ Engaged ${poi.name}!`);
        startBattle(
          (poi.enemies && poi.enemies.length) ? poi.enemies : [{ name: poi.name, hp: 10, ac: 12, atk: 2, dmg: 3, range: 1 }],
          [],
          { surprise: false, ambushed: false },
          hooks
        );
        return;
      }
      if (poi.id === "poi_verna" || /mother verna/i.test(String(poi.name || ""))) {
        const debtLead = ensureResurrectionDebtContract();
        if (debtLead) {
          store.activeInterlocutor = { name: poi.name, kind: poi.kind, location: viewState.submapTitle, poiId: poi.id, x: poi.x, y: poi.y };
          setDrawerOpen(true);
          if (debtLead.status === "ready") {
            if (typeof window.turnInMotherVernaDebt === "function") {
              window.turnInMotherVernaDebt();
              return;
            }
          }
          (store.leads || []).forEach((l) => { if (l && typeof l === "object") l.tracked = (l.id === debtLead.id); });
          saveState();
          syncUI();
          const rem = typeof store.character?.debtStepsLeft === "number" ? store.character.debtStepsLeft : 100;
          setTicker(`Mother Verna points toward the ${debtLead.targetName} (${debtLead.dir || "outside town"}).`);
          showNotice(`📜 Debt Quest: ${debtLead.text} (${rem} overworld steps left).`);
          const remindMsg = `Mother Verna folds her hands. "Your ledger still stands, traveler. Head ${debtLead.dir || "out"} to the ${debtLead.targetName}, gather ${debtLead.debtItem}, and bring it back to me here."`;
          if (typeof pushLocalDmLine === "function") pushLocalDmLine(remindMsg);
          else if (Array.isArray(store.history)) store.history.push(`DM: ${remindMsg}`);
          if (typeof renderDrawer === "function") renderDrawer("", false);
          return;
        }
      }
      store.activeInterlocutor = (poi.kind === "npc" || poi.kind === "building") ? { name: poi.name, kind: poi.kind, location: viewState.submapTitle, poiId: poi.id, x: poi.x, y: poi.y } : null;
      if (poi.kind === "noticeboard") { openNoticeboardModal(); return; }
      if (poi.visitingCaravan && poi.caravanSeed) syncCaravanStock(poi.caravanSeed);
      const isShopTarget = poi.kind === "building" || (poi.kind === "npc" && poi.role === "merchant");
      if (isShopTarget) {
        const v = poi.venue || detectVenue(poi.name);
        if (v) {
          store.activeVenue = v;
          const pureShops = new Set([
            "stables", "smithy", "fletcher", "herbalist", "arcane", "chapel",
            "jeweler", "market", "scribe", "tavern", "guildhall", "caravan",
            "castle_armory", "castle_quartermaster", "castle_apothecary",
            "castle_vault", "castle_solar", "castle_chancery"
          ]);
          if (pureShops.has(v)) {
            store.activeInterlocutor = null;
            if (typeof clearStoryAndActionsPanel === "function") clearStoryAndActionsPanel("shop_open");
            setTicker(`${poi.name}`);
            setDrawerOpen(true);
            syncUI();
            return;
          }
        }
      }
      setTicker(`Interacting with ${poi.name}...`);
      setDrawerOpen(true);
      syncUI();
      const verb = poi.kind === "building" ? `enter the ${poi.name}` : (poi.kind === "npc" ? `speak to the ${poi.name}` : `inspect the ${poi.name}`);
      if (typeof window.handleChapterGateNpcTalk === "function" && window.handleChapterGateNpcTalk(poi.name)) { return; }
      let castleCtx = "";
      if (viewState.isCastle || viewState.settlementTier === "castle" || viewState.settlementTier === "royal_castle") {
        const floorLbl = Number(viewState.submapLevel || 1) >= 2 ? "Upper Keep (Level 2)" : "Castle Bailey (Level 1)";
        const lordLbl = viewState.castleLord?.name ? ` | lord="${viewState.castleLord.name}"` : "";
        const roleLbl = poi.role ? ` | role="${poi.role}"` : "";
        castleCtx = ` | setting="fortified castle, ${floorLbl}"${lordLbl}${roleLbl}`;
      }
      const _scriptedLine = getScriptedInteractLine(poi);
      if (_scriptedLine) {
        pushLocalDmLine(_scriptedLine);
        return;
      }
      sendTurn(`[DETAIL_INTERACT: location="${viewState.submapTitle}" | target="${poi.name}"${castleCtx}] I ${verb}.`, hooks);
      return;
    }
    if (isBlocked(x, y)) return;
    if (x === viewState.escapeHex.x && y === viewState.escapeHex.y) {
      if (viewState.submapLevel > 1) { persistSubmap(); openDetailMap(viewState.submapLevel - 1); checkTownGuardHostilityOnEntry();
      syncUI(); }
      else {
        store.encounterLocked = false;
        const title = viewState.submapTitle;
        clearStoryAndActionsPanel("exit_overworld"); const outHex = exitToOverworld();
        const trExit = store.character?.transport;
        if (trExit && (trExit.parkOutsideOnExit || trExit.mountOnExit)) {
          trExit.parkOutsideOnExit = false;
          trExit.mountOnExit = false;
          trExit.hasHorse = true;
          trExit.mode = "foot";
          const dirs = [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
          let spot = null;
          for (const [dq, dr] of dirs) {
            const cq = wrapQ(outHex.q + dq);
            const cr = outHex.r + dr;
            const hInfo = getOverworldHexInfo(cq, cr);
            if (!hInfo.isLandmark && classifyWaterKind(hInfo) === "none") {
              spot = { q: cq, r: cr };
              break;
            }
          }
          trExit.parkedHorse = spot || { q: outHex.q, r: outHex.r };
          flashNotice("🐎 Your Frontier Saddle Horse is waiting just outside the town gates!", 3000);
          saveState();
        }
        syncUI();
        setTicker(`Exited ${title} to the overworld (${outHex.q}, ${outHex.r}).`);
      }
      return;
    }
    viewState.player = { x, y }; stepTownNpcs();
    playStepSfx("foot");
    store.activeVenue = null;
    clearActiveInterlocutor();
    revealDetailAroundPlayer();
    persistSubmap();
    updateCameraTarget(false);
    if (drawerOpen) setDrawerOpen(false);
    const caughtGuard = stepHostileTownGuards();
    if (caughtGuard) {
      store.activeMapEnemy = { scope: "underworld", poiId: caughtGuard.id, x: caughtGuard.x, y: caughtGuard.y };
      setTicker(`🚨 ${caughtGuard.name} catches up and attacks!`);
      startBattle(caughtGuard.enemies, [], { surprise: false, ambushed: true }, hooks);
      return;
    }
    const caveTick = stepUnderworldEnemies();
    if (caveTick.alerts && caveTick.alerts.length) {
      flashNotice(caveTick.alerts[0], 2200);
    }
    if (caveTick.caughtBy) {
      const ce = caveTick.caughtBy;
      store.activeMapEnemy = { scope: "underworld", poiId: ce.id, x: ce.x, y: ce.y, isBoss: Boolean(ce.isBoss) };
      setTicker(`⚔️ ${ce.name} lunges out of the gloom!`);
      startBattle(ce.enemies, [], { surprise: false, ambushed: true }, hooks);
    }
  } finally {
    _detailStepBusy = false;
  }
}

function detailHexStepForKey(key, pos) {
  if (!pos) return null;
  const even = (pos.y & 1) === 0;
  const map = even
    ? { q: [-1, -1], e: [0, -1], a: [-1, 0], d: [1, 0], z: [-1, 1], c: [0, 1] }
    : { q: [0, -1],  e: [1, -1], a: [-1, 0], d: [1, 0], z: [0, 1],  c: [1, 1] };
  const d = map[key];
  if (!d) return null;
  const nx = pos.x + d[0], ny = pos.y + d[1];
  if (nx < 0 || ny < 0 || nx >= viewState.cols || ny >= viewState.rows) return null;
  return { x: nx, y: ny };
}

// Unified global Escape & hotkey manager (replaces scattered window/document keydown listeners)
const KEY_AXIAL = { q: [0, -1], e: [1, -1], a: [-1, 0], d: [1, 0], z: [-1, 1], c: [0, 1] };

function handleGlobalEscape() {
  // 1. Context menus (hide any open menu first)
  let closedMenu = false;
  const npcMenu = document.getElementById("npc-ctx-menu");
  if (npcMenu && npcMenu.style.display !== "none") {
    window._hideNpcCtxMenu?.();
    closedMenu = true;
  }
  const owMenu = document.getElementById("player-ow-ctx-menu");
  if (owMenu && owMenu.style.display !== "none") {
    window.hidePlayerOverworldMenu?.();
    closedMenu = true;
  }
  const allyMenu = document.getElementById("ew-ally-ctx-menu");
  if (allyMenu && allyMenu.style.display !== "none") {
    window._hideAllyCtxMenu?.();
    closedMenu = true;
  }
  if (closedMenu) return;

  // 2. Open modals & popovers (close topmost overlay)
  const worldMapModal = document.getElementById("ew-worldmap-modal");
  if (worldMapModal && worldMapModal.classList.contains("open")) {
    window.closeElderwildWorldMap?.();
    return;
  }
  for (const modalId of ["ew-story-log-modal", "ew-rumors-modal", "ew-chapter-modal"]) {
    const m = document.getElementById(modalId);
    if (m && m.classList.contains("open")) {
      m.classList.remove("open");
      return;
    }
  }
  const nbModal = document.getElementById("noticeboard-modal");
  if (nbModal && !nbModal.classList.contains("hidden")) {
    closeNoticeboardModal();
    return;
  }
  let closedSimpleOverlay = false;
  for (const id of ["loadout-modal", "party-modal", "leads-pop", "menu-pop"]) {
    const el = document.getElementById(id);
    if (el && !el.classList.contains("hidden")) {
      el.classList.add("hidden");
      closedSimpleOverlay = true;
    }
  }
  if (closedSimpleOverlay) return;

  // 3. Active combat targeting / formation cancellations
  if (viewState.mode === "combat" && combat.active && !combat.turnBusy) {
    if (combat.armedSpell) {
      combat.armedSpell = null;
      setTicker("Spell targeting canceled.");
      syncUI();
      return;
    }
    if (combat.allyOrder) {
      combat.allyOrder = null;
      setTicker("Formation order canceled.");
      syncUI();
      return;
    }
  }

  // 4. Overworld auto-walk
  if (viewState.autoWalkActive) {
    cancelOverworldAutoWalk("Auto-walk cancelled.");
    return;
  }

  // 5. Open Story & Actions drawer
  if (drawerOpen) setDrawerOpen(false);
}

window.addEventListener("keydown", (ev) => {
  const tag = (ev.target?.tagName || document.activeElement?.tagName || "").toUpperCase();
  if (ev.key === "Escape") {
    handleGlobalEscape();
    return;
  }
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  if (ev.key === "Tab") { ev.preventDefault(); setDrawerOpen(!drawerOpen); return; }

  // Space closes an open Story drawer (unless focused on a button)
  if ((ev.key === " " || ev.code === "Space") && tag !== "BUTTON") {
    const d = document.getElementById("story-drawer");
    if (d && d.classList.contains("open")) {
      ev.preventDefault();
      setDrawerOpen(false);
      return;
    }
  }

  // World Overview Map toggle (M)
  if (ev.key === "m" || ev.key === "M") {
    window.toggleElderwildWorldMap?.();
    return;
  }

  // Combat wand spell hotkeys (1-4)
  if (viewState.mode === "combat" && combat.active && !combat.turnBusy && ["1", "2", "3", "4"].includes(ev.key)) {
    if (hasWandEquipped(store.character)) {
      const ws = getWandSkillInfo(store.character);
      const sid = ws.prepared[Number(ev.key) - 1] || "";
      if (sid && typeof window._armCombatSpellById === "function") {
        ev.preventDefault();
        window._armCombatSpellById(sid);
      }
    }
    return;
  }

  const key = ev.key.toLowerCase();
  const delta = KEY_AXIAL[key];
  if (!delta || !store.character) return;
  if (viewState.autoWalkActive) {
    ev.preventDefault();
    cancelOverworldAutoWalk("Auto-walk cancelled.");
    return;
  }
  const modalOpen = Boolean(
    document.querySelector(".modal-backdrop:not(.hidden), #noticeboard-modal:not(.hidden), #creator-screen:not(.hidden), #ew-chapter-modal.open, #ew-worldmap-modal.open, #ew-story-log-modal.open, #ew-rumors-modal.open, #ew-recruit-modal")
  );
  if (modalOpen) return;
  ev.preventDefault();
  if (viewState.mode === "overworld") {
    const pos = store.atlasState.playerPos || { q: 0, r: 0 };
    stepOverworldTo({ q: pos.q + delta[0], r: pos.r + delta[1] });
  } else if (viewState.mode === "explore" && viewState.player) {
    const nextCell = detailHexStepForKey(key, viewState.player);
    if (nextCell) void handleExploreDetailCell(nextCell.x, nextCell.y);
  }
});

// ==============================================================================
// DOM CLICK DELEGATION
// ==============================================================================
document.addEventListener("click", async (ev) => {
  const t = ev.target;

  // Combat banner buttons
  if (t.closest("[data-combat-surprise]")) { combat.turnBusy = false; await runSurpriseRoll(hooks); return; }
  if (t.closest("[data-combat-surprise-skip]")) { combat.turnBusy = false; combat.surpriseChecked = true; combat.surprise = false; setTicker("Standard combat started."); syncUI(); return; }
  if (t.closest("[data-combat-escape]")) { await attemptCombatEscape(hooks); return; }

  // Coin pickup
  if (t.closest("[data-collect-coins]")) {
    const amt = collectPendingCoins();
    if (amt) showNotice(`Collected ${fmtGP(amt)}`, "heal");
    syncUI();
    if (typeof window.maybeAutoExitEncounterPocket === "function") window.maybeAutoExitEncounterPocket(300);
    return;
  }

  const swapDropBtn = t.closest("[data-swap-drop-idx]");
  if (swapDropBtn && store.pendingEquipSwap) {
    const idx = Number(swapDropBtn.dataset.swapDropIdx);
    const pack = store.character?.slots?.backpack;
    const sw = store.pendingEquipSwap;
    if (Array.isArray(pack) && idx >= 0 && idx < pack.length) {
      const dropped = pack[idx];
      if (sw.mode === "pack") {
        pack[idx] = sw.newItem;
        showNotice(`Dropped ${dropped}, took ${sw.newItem}`, "heal");
      } else {
        pack[idx] = sw.oldItem;
        store.character.slots[sw.slot] = sw.newItem;
        showNotice(`Dropped ${dropped}, stashed ${sw.oldItem} & equipped ${sw.newItem}`, "heal");
      }
      store.pendingEquipSwap = null;
      if (Array.isArray(store.pendingLootQueue) && store.pendingLootQueue.length > 0) {
        store.pendingLoot = store.pendingLootQueue.shift();
      } else {
        store.pendingLoot = null;
      }
      saveState();
      syncUI();
      if (typeof window.maybeAutoExitEncounterPocket === "function") window.maybeAutoExitEncounterPocket(300);
    }
    return;
  }
  if (t.closest("[data-swap-discard-old]") && store.pendingEquipSwap) {
    const sw = store.pendingEquipSwap;
    if (sw.mode === "equip") store.character.slots[sw.slot] = sw.newItem;
    store.pendingEquipSwap = null;
    if (Array.isArray(store.pendingLootQueue) && store.pendingLootQueue.length > 0) {
      store.pendingLoot = store.pendingLootQueue.shift();
    } else {
      store.pendingLoot = null;
    }
    showNotice(`Equipped ${sw.newItem} (discarded ${sw.oldItem})`, "warn");
    saveState();
    syncUI();
    if (typeof window.maybeAutoExitEncounterPocket === "function") window.maybeAutoExitEncounterPocket(300);
    return;
  }
  if (t.closest("[data-swap-cancel]") && store.pendingEquipSwap) {
    store.pendingEquipSwap = null;
    saveState();
    syncUI();
    return;
  }

  if (t.closest("[data-leave-coins]")) {
    store.pendingCoinsCopper = 0;
    saveState();
    syncUI();
    if (typeof window.maybeAutoExitEncounterPocket === "function") window.maybeAutoExitEncounterPocket(300);
    return;
  }

  // Loot buttons
  const lootBtn = t.closest("[data-loot-slot]");
  if (lootBtn && store.pendingLoot) {
    const slot = lootBtn.dataset.lootSlot;
    const item = store.pendingLoot.name;
    if (slot === "use-map") {
      const res = useTreasureMap(-1);
      if (res.ok) {
        if (typeof advanceLootQueue === "function") advanceLootQueue();
        else store.pendingLoot = null;
        saveState();
        syncUI();
        showTreasureMapDiscoveryCard(res);
      } else {
        flashNotice(res.msg, 2400);
      }
      return;
    }
    const advanceOffer = () => {
      store.pendingEquipSwap = null;
      if (Array.isArray(store.pendingLootQueue) && store.pendingLootQueue.length > 0) {
        store.pendingLoot = store.pendingLootQueue.shift();
      } else {
        store.pendingLoot = null;
      }
    };

    if (slot === "pack") {
      const res = addItemToBackpack(item, 1);
      if (res.added === 0 && (res.overflow || 0) > 0) {
        store.pendingEquipSwap = {
          mode: "pack",
          newItem: item,
          oldItem: "",
          slot: "backpack",
          reason: "Your backpack is full. Drop an item below to make room."
        };
        saveState();
        syncUI();
        return;
      }
      advanceOffer();
      showNotice(`Took ${item}`, "heal");
    } else if (slot === "leave") {
      advanceOffer();
    } else {
      const slots = store.character.slots || (store.character.slots = {});
      if (!Array.isArray(slots.backpack)) slots.backpack = Array(10).fill("");
      const prev = String(slots[slot] || "").trim();
      if (!prev) {
        slots[slot] = item;
        advanceOffer();
        showNotice(`Equipped ${item}`, "heal");
      } else {
        const stashed = addItemToBackpack(prev, 1);
        if (stashed.added > 0) {
          slots[slot] = item;
          advanceOffer();
          showNotice(`Equipped ${item} (${prev} moved to bag)`, "heal");
        } else {
          store.pendingEquipSwap = {
            mode: "equip",
            newItem: item,
            oldItem: prev,
            slot,
            reason: `Bag is full — drop an item to stash ${prev} before equipping ${item}.`
          };
          saveState();
          syncUI();
          return;
        }
      }
    }
    saveState();
    syncUI();
    if (typeof window.maybeAutoExitEncounterPocket === "function") window.maybeAutoExitEncounterPocket(300);
    return;
  }

  // Companion accept/decline/dismiss
  // Dice-rolled NPC recruitment (Consequence / Refuse / Demands Gold / Outright Accept)
  const recBtn = t.closest("[data-recruit-npc]");
  if (recBtn) {
    await runLocalRecruitRoll(recBtn.dataset.recruitNpc || store.activeInterlocutor?.name || "the traveler");
    return;
  }

  const accBtn = t.closest("[data-comp-accept]");
  if (accBtn && store.pendingCompanion) {
    const idx = Number(accBtn.dataset.compAccept);
    if (idx < 0 && store.character.companions.length >= getMaxCompanions()) {
      flashNotice(`Party is full (${getMaxCompanions()}/${getMaxCompanions()}).`, 3000);
      store.pendingCompanion = null;
      clearStoryAndActionsPanel("npc_farewell");
      syncUI();
      return;
    }
    const fee = store.pendingCompanion.priceCopper || 0;
    if (fee > 0) {
      if (getCopper() < fee) { showNotice(`Not enough coin (need ${fmtCoinsShort(fee)}).`, "dmg"); return; }
      setCopper(getCopper() - fee);
      playCoinClink();
    }
    const recPoiId = store.pendingCompanion.poiId || store.activeInterlocutor?.poiId;
    const recName = store.activeInterlocutor?.name;
    const { priceCopper, poiId, ...compData } = store.pendingCompanion;
    const hydrated = { ...compData, upkeepCopper: getCompanionUpkeep(compData), stepsWithParty: 0 };
    if (idx >= 0) store.character.companions[idx] = hydrated;
    else store.character.companions.push(hydrated);
    if (Array.isArray(viewState.pois)) {
      const targetNames = [recName, hydrated.name].filter(Boolean).map((n) => n.toLowerCase());
      const beforeLen = viewState.pois.length;
      viewState.pois = viewState.pois.filter((p) => {
        if (!p || p.kind !== "npc") return true;
        if (recPoiId && p.id === recPoiId) return false;
        if (targetNames.includes(String(p.name || "").toLowerCase())) return false;
        return true;
      });
      if (viewState.pois.length !== beforeLen) persistSubmap();
    }
    clearActiveInterlocutor();
    store.pendingCompanion = null;
    saveState(); syncUI(); return;
  }
  if (t.closest("[data-comp-decline]")) { store.pendingCompanion = null; syncUI(); return; }
  if (t.closest("[data-comp-convince]")) {
    const pl = store.pendingLeave;
    if (pl && store.character && Array.isArray(store.character.companions)) {
      store.pendingLeave = null;
      const idx = store.character.companions.findIndex((c) => c && c.name === pl.name);
      const d20 = Math.floor(Math.random() * 20) + 1;
      const chaMod = getMod(getEffectiveStat("CHA"));
      const total = d20 + chaMod;
      const passed = d20 === 20 || (d20 !== 1 && total >= 12);
      if (typeof animateOverlayD20 === "function") {
        await animateOverlayD20(d20, "CHA", chaMod, total, 12);
      }
      const modTxt = chaMod >= 0 ? `+${chaMod}` : `${chaMod}`;
      const rollLine = `Rolled d20 (${d20}) ${modTxt} CHA = ${total} vs DC 12`;
      if (passed) {
        if (idx >= 0) {
          store.character.companions[idx].stepsWithParty = 0;
          adjustCompanionLoyalty(store.character.companions[idx], 12);
        }
        store.fallenNotice = "";
        if (typeof setTicker === "function") setTicker(`🤝 ${pl.name} stays with the party! (${rollLine})`);
        if (typeof flashNotice === "function") flashNotice(`🤝 ${pl.name} stays! (${rollLine})`, 4500);
      } else {
        if (idx >= 0) store.character.companions.splice(idx, 1);
        store.fallenNotice = `👋 ${pl.name} ${pl.reason} (${rollLine})`;
        if (typeof setTicker === "function") setTicker(`👋 ${pl.name} left the party. (${rollLine})`);
        if (typeof flashNotice === "function") flashNotice(`👋 ${pl.name} left the party! (${rollLine})`, 4500);
      }
      saveState();
      syncUI();
      showCompanionSaveOutcomeModal({
        passed,
        title: passed ? `${pl.name} Agrees to Stay!` : `${pl.name} Departs`,
        rollLine,
        d20,
        detail: passed
          ? `Your words steady ${pl.name}'s resolve — they shoulder their pack and stay on the road with you.`
          : `${pl.name} ${pl.reason}`
      });
    }
    return;
  }
  if (t.closest("[data-comp-letgo]")) {
    const pl = store.pendingLeave;
    if (pl && store.character && Array.isArray(store.character.companions)) {
      const idx = store.character.companions.findIndex((c) => c && c.name === pl.name);
      if (idx >= 0) store.character.companions.splice(idx, 1);
      store.fallenNotice = `👋 ${pl.name} ${pl.reason}`;
      store.pendingLeave = null;
      saveState();
      syncUI();
    }
    return;
  }
  if (t.closest("[data-comp-clear-fallen]")) { store.fallenNotice = ""; syncUI(); return; }
  const combatHealCompBtn = t.closest("[data-combat-comp-heal]");
  if (combatHealCompBtn) {
    const targetName = String(combatHealCompBtn.dataset.combatCompHeal || "").toLowerCase();
    const hi = findHealItem();
    const ally = (combat.allies || []).find((a) => a && !a.isPlayer && a.name.toLowerCase() === targetName);
    const comp = (store.character?.companions || []).find((c) => c && c.name.toLowerCase() === targetName);
    if (ally && hi && ally.hp > 0 && ally.hp < ally.maxHp) {
      const before = ally.hp;
      ally.hp = Math.min(ally.maxHp, ally.hp + hi.heal);
      if (comp) comp.hp = Math.min(comp.maxHp, ally.hp);
      consumeBackpackOne(hi.idx);
      if (typeof playHealChime === "function") playHealChime();
      if (typeof flashNotice === "function") flashNotice(`Used ${hi.name} on ${ally.name} (+${ally.hp - before} HP, ${ally.hp}/${ally.maxHp}).`, 2800);
      saveState();
      syncUI();
    }
    return;
  }
  const reviveBtn = t.closest("[data-comp-revive]");
  if (reviveBtn) {
    const i = Number(reviveBtn.dataset.compRevive);
    const comp = store.character?.companions?.[i];
    if (comp && comp.pendingRevival) {
      const d20 = Math.floor(Math.random() * 20) + 1;
      if (d20 === 20) {
        comp.hp = Math.max(1, Math.round(comp.maxHp * 0.5));
        comp.pendingRevival = false;
        if (typeof playHealChime === "function") playHealChime();
        store.fallenNotice = `🎲 ${comp.name} rolled a Nat 20! Revived at ${comp.hp}/${comp.maxHp} HP.`;
      } else if (d20 >= 12) {
        comp.hp = 1;
        comp.pendingRevival = false;
        if (typeof playHealChime === "function") playHealChime();
        store.fallenNotice = `🎲 ${comp.name} rolled ${d20} vs DC 12 — stabilized at 1 HP!`;
      } else {
        const lostName = comp.name;
        store.character.companions.splice(i, 1);
        store.fallenNotice = `💀 ${lostName} rolled ${d20} vs DC 12 and was lost forever.`;
      }
      saveState();
      syncUI();
    }
    return;
  }
  const healCompBtn = t.closest("[data-comp-heal]");
  if (healCompBtn) {
    const i = Number(healCompBtn.dataset.compHeal);
    const comp = store.character?.companions?.[i];
    const hi = findHealItem();
    if (comp && hi && comp.hp < comp.maxHp) {
      const before = comp.hp;
      comp.hp = Math.min(comp.maxHp, comp.hp + hi.heal);
      consumeBackpackOne(hi.idx);
      playHealChime();
      if ($("party-feedback")) $("party-feedback").textContent = `Used ${hi.name} on ${comp.name} (+${comp.hp - before} HP, ${comp.hp}/${comp.maxHp}).`;
      saveState(); syncUI();
    }
    return;
  }
  const disBtn = t.closest("[data-comp-dismiss]");
  if (disBtn) {
    const i = Number(disBtn.dataset.compDismiss);
    if (confirm(`Dismiss ${store.character.companions[i]?.name}?`)) {
      store.character.companions.splice(i, 1);
      saveState(); syncUI();
    }
    return;
  }

  // Overworld Encounter Escape Check (DEX / CHA)
  const escBtn = t.closest("[data-escape-stat]");
  if (escBtn && store.encounterLocked) {
    const stat = escBtn.dataset.escapeStat;
    const mod = getMod(getEffectiveStat(stat));
    const d20 = Math.floor(Math.random() * 20) + 1;
    const total = d20 + mod;
    const passed = d20 === 20 || (d20 !== 1 && total >= 12);
    await animateOverlayD20(d20, stat, mod, total, 12);
    const note = `[Rolled d20: ${d20} ${fmtMod(mod)} ${stat} = ${total}]`;
    if (passed) {
      store.encounterLocked = false;
      store.encounterHexKey = null;
      pushLocalDmLine(`You break away from the encounter ${note} and put distance behind you.`);
    } else {
      pushLocalDmLine(`You try to break away ${note}, but your path is cut off!`);
    }
    syncUI();
    return;
  }

  // Legacy transport mode switch removed

  // Shop actions
  if (t.closest("[data-shop-close]")) { store.activeVenue = null; syncUI(); return; }
  const tabBtn = t.closest("[data-shop-tab]");
  if (tabBtn) { shopUI.tab = tabBtn.dataset.shopTab; shopUI.msg = ""; syncUI(); return; }
  const buyBtn = t.closest("[data-shop-buy]");
  if (buyBtn) { buyShopItem(store.activeVenue, buyBtn.dataset.shopBuy); syncUI(); return; }
  const sellAllBtn = t.closest("[data-shop-sell-all-junk]");
  if (sellAllBtn) {
    sellAllVendorItems();
    syncUI();
    return;
  }
  const sellBtn = t.closest("[data-shop-sell]");
  if (sellBtn) { sellPackItem(Number(sellBtn.dataset.shopSell)); syncUI(); return; }
  const hireBtn = t.closest("[data-hire-merc], [data-merc-hire]");
  if (hireBtn) { hireMercenary(hireBtn.dataset.hireMerc || hireBtn.dataset.mercHire); syncUI(); return; }
  if (t.closest("[data-contract-accept]")) { acceptTavernContract(); syncUI(); return; }
  const turnInBtn = t.closest("[data-contract-turnin]");
  if (turnInBtn) { turnInContract(turnInBtn.dataset.contractTurnin); syncUI(); return; }
  const trackBtn = t.closest("[data-lead-track]");
  if (trackBtn) { setTrackedLead(trackBtn.dataset.leadTrack); syncUI(); return; }
  const townBtn = t.closest("[data-compass-town]");
  if (townBtn) {
    const q = Number(townBtn.dataset.q), r = Number(townBtn.dataset.r);
    const name = townBtn.dataset.name || "Settlement";
    const cur = store.compassTarget;
    if (cur && cur.targetQ === q && cur.targetR === r) {
      setCompassTarget(null);
    } else {
      setCompassTarget({ id: `town_${q}_${r}`, kind: "town", text: `🧭 ${name}`, targetQ: q, targetR: r, tracked: true });
    }
    syncUI();
    return;
  }
  if (t.closest("[data-story-toggle]")) {
    let pop = document.getElementById("story-popover");
    if (!pop) {
      pop = document.createElement("div");
      pop.id = "story-popover";
      pop.style.cssText = "position:fixed;top:56px;left:16px;z-index:950;max-width:420px;padding:0.7rem 0.85rem;border-radius:10px;background:#181410;border:1px solid rgba(251,191,36,0.55);box-shadow:0 10px 28px rgba(0,0,0,0.65);display:none;";
      document.body.appendChild(pop);
    }
    const other = document.getElementById("town-compass-popover");
    if (other) other.style.display = "none";
    pop.style.display = pop.style.display === "none" ? "block" : "none";
    syncUI();
    return;
  }
  if (t.closest("[data-compass-toggle]")) {
    let pop = document.getElementById("town-compass-popover");
    if (!pop) {
      pop = document.createElement("div");
      pop.id = "town-compass-popover";
      pop.style.cssText = "position:fixed;top:56px;left:16px;z-index:950;max-width:440px;padding:0.65rem 0.8rem;border-radius:10px;background:#111827;border:1px solid rgba(125,211,252,0.45);box-shadow:0 10px 28px rgba(0,0,0,0.65);display:none;";
      document.body.appendChild(pop);
    }
    const other = document.getElementById("story-popover");
    if (other) other.style.display = "none";
    pop.style.display = pop.style.display === "none" ? "block" : "none";
    syncUI();
    return;
  }
  if (t.closest("[data-story-advance]")) {
    const next = advanceStoryChapter();
    if (typeof flashNotice === "function") {
      flashNotice(next.finished ? `🔥 Era ${next.era}: ${next.eraTitle} Complete!` : `🔥 Act ${next.act} · Ch ${next.ch}: ${next.title} — ${next.objective}`, 4200);
    }
    syncUI();
    return;
  }
  if (t.closest("[data-compass-clear]")) {
    setCompassTarget(null);
    setTrackedLead(null);
    syncUI();
    return;
  }

  // Quick actions & roll choices
  if (t.closest("[data-overworld-camp]")) { triggerOverworldCamp(); return; }
  const campTabBtn = t.closest("[data-camp-tab]");
  if (campTabBtn) {
    if (!viewState.campState) viewState.campState = {};
    viewState.campState.tab = campTabBtn.dataset.campTab || "rest";
    viewState.campState.msg = "";
    syncUI();
    return;
  }
  if (t.closest("[data-camp-rest]")) { performCampRest(); return; }
  if (t.closest("[data-camp-break]")) { breakOverworldCamp(); return; }
  const campCraftBtn = t.closest("[data-camp-craft]");
  if (campCraftBtn) {
    craftCampRecipe(campCraftBtn.dataset.campCraft);
    syncUI();
    return;
  }
  const campUseBtn = t.closest("[data-camp-use]");
  if (campUseBtn) {
    useCampSupplySlot(Number(campUseBtn.dataset.campUse));
    syncUI();
    return;
  }
  const qaBtn = t.closest("[data-qa]");
  if (qaBtn) {
    const act = store.quickActions[Number(qaBtn.dataset.qa)];
    if (!act) return;
    const roll = inferActionRoll(act);
    if (roll) {
      const mod = getMod(getEffectiveStat(roll.stat));
      const d20 = Math.floor(Math.random() * 20) + 1;
      const total = d20 + mod;
      const passed = d20 === 20 || (d20 !== 1 && total >= roll.dc);
      await animateOverlayD20(d20, roll.stat, mod, total, roll.dc);
      const isTheftAction = /\b(steal|pickpocket|pilfer|filch|snatch|rob|lift\s+(?:the\s+)?(?:purse|coin|gold|key))\b/i.test(act.label || "");
      const inTownNow = Boolean(store.activeVenue) || (viewState.mode === "explore" && /town|village|city|keep|castle|inn|tavern|smithy|market|aldervale|hall/i.test(viewState.submapTitle || ""));
      if (!passed && isTheftAction && inTownNow) {
        const townName = viewState.submapTitle || "Settlement";
        recordWorldDelta("hostileTowns", townName);
        if (!Array.isArray(store.consequenceLedger)) store.consequenceLedger = [];
        store.consequenceLedger = [...store.consequenceLedger, `Caught stealing in ${townName}`].slice(-10);
        triggerTownGuardsHostile("failed_theft");
        return;
      }
      if (passed) {
        const readySurveys = checkElderCharterProgress({ fromSuccessfulRoll: true, submapTitle: viewState.mode === "explore" ? viewState.submapTitle : "" });
        if (readySurveys.length > 0) {
          const sc = readySurveys[0];
          flashNotice(`✅ Survey Quest complete! Return to ${sc.turnInName} to claim your reward.`, 4000);
          setTicker(`Quest ready to turn in at ${sc.turnInName} — follow the gold pointer.`);
        }
      }
      if (/\b(loot|search|scavenge|salvage|plunder|inspect\s+the\s+body|check\s+the\s+corpse|search\s+nearby)\b/i.test(String(act.label || ""))) {
        store._pocketSearched = true;
        resolveLocalSearchLoot(act.label, total, roll.dc || 11);
        if (typeof window.maybeAutoExitEncounterPocket === "function") window.maybeAutoExitEncounterPocket(1350);
      } else {
        sendTurn(`${act.label} [Rolled d20: ${d20} ${fmtMod(mod)} ${roll.stat} = ${total} vs DC ${roll.dc}]`, hooks);
      }
    } else {
      sendTurn(act.label, hooks);
    }
    return;
  }
  const chBtn = t.closest("[data-choice]");
  if (chBtn) {
    const ch = store.rollChoices[Number(chBtn.dataset.choice)];
    if (!ch) return;
    const mod = getMod(getEffectiveStat(ch.stat));
    const d20 = Math.floor(Math.random() * 20) + 1;
    const total = d20 + mod;
    await animateOverlayD20(d20, ch.stat, mod, total);
    const rollSucceeded = d20 === 20 || (d20 !== 1 && total >= 10);
    const isTheftChoice = /\b(steal|pickpocket|pilfer|filch|snatch|rob|lift\s+(?:the\s+)?(?:purse|coin|gold|key))\b/i.test(ch.label || "");
    const inTownChoice = Boolean(store.activeVenue) || (viewState.mode === "explore" && /town|village|city|keep|castle|inn|tavern|smithy|market|aldervale|hall/i.test(viewState.submapTitle || ""));
    if (!rollSucceeded && isTheftChoice && inTownChoice) {
      const townName = viewState.submapTitle || "Settlement";
      recordWorldDelta("hostileTowns", townName);
      if (!Array.isArray(store.consequenceLedger)) store.consequenceLedger = [];
      store.consequenceLedger = [...store.consequenceLedger, `Caught stealing in ${townName}`].slice(-10);
      triggerTownGuardsHostile("failed_theft");
      return;
    }
    if (rollSucceeded) {
      const readySurveys = checkElderCharterProgress({ fromSuccessfulRoll: true, submapTitle: viewState.mode === "explore" ? viewState.submapTitle : "" });
      if (readySurveys.length > 0) {
        const sc = readySurveys[0];
        flashNotice(`✅ Survey Quest complete! Return to ${sc.turnInName} to claim your reward.`, 4000);
        setTicker(`Quest ready to turn in at ${sc.turnInName} — follow the gold pointer.`);
      }
    }
    sendTurn(`${ch.label} [Rolled d20: ${d20} ${fmtMod(mod)} ${ch.stat} = ${total}]`, hooks);
    return;
  }

  // Loadout actions
  const clearSlot = t.closest("[data-clear-slot]");
  if (clearSlot) { store.character.slots[clearSlot.dataset.clearSlot] = ""; saveState(); syncUI(); return; }
  const equipPack = t.closest("[data-equip-pack]");
  if (equipPack && store.character && store.character.slots) {
    const idx = Number(equipPack.dataset.equipPack);
    const sl = store.character.slots;
    const item = sl.backpack[idx];
    if (item) {
      const ltype = inferLootType(item);
      const isCharm = /\b(charm|amulet|talisman|pendant|totem|brooch)\b/i.test(String(item));
      let targetKey = null;
      if (ltype === "armor") targetKey = "armor";
      else if (ltype === "shield") targetKey = "leftHand";
      else if (ltype === "weapon") targetKey = !sl.rightHand ? "rightHand" : (!sl.leftHand ? "leftHand" : "rightHand");
      else if (ltype === "ring") targetKey = !sl.leftRing ? "leftRing" : (!sl.rightRing ? "rightRing" : "leftRing");
      else if (isCharm) targetKey = !sl.charm1 ? "charm1" : (!sl.charm2 ? "charm2" : "charm1");
      if (targetKey) {
        if (/\b(wand|bow|shortbow|longbow|crossbow|greatsword|battleaxe|greataxe|warhammer|halberd|claymore|maul|pike|glaive|two-handed)\b/i.test(String(item)) && (targetKey === "leftHand" || targetKey === "rightHand")) {
          const otherKey = targetKey === "leftHand" ? "rightHand" : "leftHand";
          if (sl[otherKey]) {
            const openIdx = sl.backpack.findIndex((x, bi) => bi !== idx && (!x || !String(x).trim()));
            if (openIdx === -1) {
              if ($("slot-feedback")) $("slot-feedback").textContent = "This item requires an empty off-hand — free a backpack slot first.";
              return;
            }
            sl.backpack[openIdx] = sl[otherKey];
            sl[otherKey] = "";
          }
        }
        const prev = sl[targetKey] || "";
        sl[targetKey] = item;
        sl.backpack[idx] = prev;
        const fb = document.getElementById("slot-feedback");
        if (fb) fb.textContent = `Equipped ${item} in ${targetKey}.`;
        saveState();
        syncUI();
        const lm = document.getElementById("loadout-modal");
        if (lm && !lm.classList.contains("hidden") && typeof renderLoadoutModal === "function") {
          renderLoadoutModal();
        }
      }
    }
    return;
  }
  const clearPack = t.closest("[data-clear-pack]");
  if (clearPack) { store.character.slots.backpack[Number(clearPack.dataset.clearPack)] = ""; saveState(); syncUI(); return; }
  const unequipSlotBtn = t.closest("[data-unequip-slot]");
  if (unequipSlotBtn && store.character?.slots) {
    const key = unequipSlotBtn.dataset.unequipSlot;
    const sl = store.character.slots;
    const val = sl[key];
    if (val) {
      const emptyIdx = sl.backpack.findIndex((x) => !x || !String(x).trim());
      if (emptyIdx === -1) {
        if ($("slot-feedback")) $("slot-feedback").textContent = "Backpack is full — drop or sell an item before unequipping.";
      } else {
        sl.backpack[emptyIdx] = val;
        sl[key] = "";
        if ($("slot-feedback")) $("slot-feedback").textContent = `Unequipped ${val} to Pack ${emptyIdx + 1}.`;
        saveState();
        syncUI();
      }
    }
    return;
  }
  const loSupplyBtn = t.closest("[data-lo-use-supply]");
  if (loSupplyBtn && store.character?.slots?.backpack) {
    const idx = Number(loSupplyBtn.dataset.loUseSupply);
    const c = store.character;
    const raw = c.slots.backpack[idx];
    if (raw) {
      const base = (typeof parseStackItem === "function" ? parseStackItem(raw).base : raw) || raw;
      let msg = "";
      if (typeof useCampSupplySlot === "function") {
        const res = useCampSupplySlot(idx);
        msg = res?.msg || "";
      } else if (/venom\s*coating/i.test(base)) {
        c.venomCoating = Math.max(0, Number(c.venomCoating) || 0) + 1;
        consumeBackpackOne(idx);
        msg = "Applied Venom Coating (+2 DMG in next battle).";
      } else if (/bearskin\s*wrap/i.test(base)) {
        c.ward = { name: "Bearskin Wrap", soak: 2, hits: 3 };
        if (typeof restorePlayerSoak === "function") restorePlayerSoak(2, c);
        consumeBackpackOne(idx);
        msg = "Fitted Bearskin Wrap (2 Soak Ward for next 3 hits).";
      } else if (/tallow\s*oil/i.test(base)) {
        c.tallowOil = Math.max(0, Number(c.tallowOil) || 0) + 1;
        consumeBackpackOne(idx);
        msg = "Prepped Tallow Oil (+2 on next Lockpicking roll or frees a jammed lock).";
      } else if (/herbal\s*poultice|antidote/i.test(base)) {
        c.poisoned = false;
        const hAmt = /poultice/i.test(base) ? 4 : 0;
        if (hAmt) c.hp = Math.min(c.maxHp, c.hp + hAmt);
        consumeBackpackOne(idx);
        msg = hAmt ? `Cured Poison & restored +${hAmt} HP.` : "Cured Poison.";
      } else if (/spiced\s*jerky/i.test(base)) {
        const comps = (c.companions || []).filter(Boolean);
        if (!comps.length) {
          msg = "No companions in your party to share Spiced Jerky with.";
        } else {
          const tgt = [...comps].sort((a, b) => (a.hp / (a.maxHp || 1)) - (b.hp / (b.maxHp || 1)))[0];
          tgt.hp = Math.min(tgt.maxHp || 10, (tgt.hp || 0) + 6);
          tgt.loyalty = Math.min(100, (typeof tgt.loyalty === "number" ? tgt.loyalty : 60) + 3);
          consumeBackpackOne(idx);
          msg = `Shared Spiced Jerky with ${tgt.name} (+6 HP, +3 Loyalty).`;
        }
      }
      if (msg && $("slot-feedback")) $("slot-feedback").textContent = msg;
      if (typeof playHealChime === "function") playHealChime();
      saveState();
      syncUI();
    }
    return;
  }
  const useHeal = t.closest("[data-use-heal]");
  if (useHeal) {
    const i = Number(useHeal.dataset.useHeal);
    const item = store.character.slots.backpack[i];
    const amt = getHealAmount(item);
    const skBefore = ensureSoakPool(store.character);
    if (amt && (store.character.hp < store.character.maxHp || skBefore.current < skBefore.max)) {
      store.character.hp = Math.min(store.character.maxHp, store.character.hp + amt);
      const soakGain = restorePlayerSoak(Math.max(1, Math.ceil(amt / 2)));
      const usedName = consumeBackpackOne(i) || parseStackItem(item).base || item;
      playHealChime();
      $("slot-feedback").textContent = `Used ${usedName} (+${amt} HP${soakGain > 0 ? `, +${soakGain} Soak` : ""}).`;
      saveState(); syncUI();
    } else {
      $("slot-feedback").textContent = "Already at full HP and Soak.";
    }
    return;
  }

  // Leads & Debt
  const askBtn = t.closest("[data-lead-ask]");
  if (askBtn) {
    const idx = Number(askBtn.dataset.leadAsk);
    const l = store.leads[idx];
    if (l) {
      const txt = typeof l === "string" ? l : l.text;
      $("leads-pop").classList.add("hidden");
      setDrawerOpen(true);
      const talk = store.activeInterlocutor;
      let prompt = "";
      if (talk) {
        prompt = talk.kind === "building"
          ? `I ask the folks at the ${talk.name} what they know about this lead: "${txt}". [ASK_LEAD: target="${talk.name}" | lead="${txt}"]`
          : `I ask ${talk.name} what they know about this lead: "${txt}". [ASK_LEAD: target="${talk.name}" | lead="${txt}"]`;
      } else {
        prompt = (viewState.mode === "explore" || store.activeVenue)
          ? `I ask the locals here what they know about this lead: "${txt}". [ASK_LEAD: target="locals" | lead="${txt}"]`
          : `I investigate and follow up on this lead: "${txt}".`;
      }
      sendTurn(prompt, hooks);
    }
    return;
  }
  const leadDel = t.closest("[data-lead-del]");
  if (leadDel) {
    const idx = Number(leadDel.dataset.leadDel);
    const [removed] = store.leads.splice(idx, 1);
    if (removed) {
      if (!Array.isArray(store.deletedLeads)) store.deletedLeads = [];
      const archived = typeof removed === "string" ? { id: `del_${Date.now()}`, text: removed, deletedAt: Date.now() } : { ...removed, tracked: false, deletedAt: Date.now() };
      store.deletedLeads.unshift(archived);
      if (store.deletedLeads.length > 30) store.deletedLeads.length = 30;
    }
    saveState(); syncUI(); return;
  }
  const leadRestore = t.closest("[data-lead-restore]");
  if (leadRestore) {
    const idx = Number(leadRestore.dataset.leadRestore);
    if (Array.isArray(store.deletedLeads) && store.deletedLeads[idx]) {
      const [restored] = store.deletedLeads.splice(idx, 1);
      delete restored.deletedAt;
      store.leads.unshift(restored);
      flashNotice("↩️ Lead restored.", 2200);
      saveState(); syncUI();
    }
    return;
  }
  const leadPurge = t.closest("[data-lead-purge]");
  if (leadPurge) {
    const idx = Number(leadPurge.dataset.leadPurge);
    if (Array.isArray(store.deletedLeads)) {
      store.deletedLeads.splice(idx, 1);
      saveState(); syncUI();
    }
    return;
  }
  if (t.closest("[data-debt-gather]")) {
    const c = store.character;
    const debtLead = getDebtLead();
    if (!c || !debtLead || debtLead.status === "ready" || debtLead.collected) return;
    const itemName = debtLead.debtItem || extractDebtItemName(debtLead.text);
    const res = addItemToBackpack(itemName, 1);
    if (!res || res.added <= 0) {
      showNotice(`Your pack is full — make room to collect ${itemName}.`);
      return;
    }
    debtLead.collected = true;
    debtLead.status = "ready";
    (store.leads || []).forEach((l) => { if (l && typeof l === "object") l.tracked = (l.id === debtLead.id); });
    saveState();
    syncUI();
    setTicker(`Collected ${itemName} — follow the green arrow back to Mother Verna in Aldervale.`);
    showNotice(`✨ Collected ${itemName}! Follow the green arrow back to Aldervale and speak to Mother Verna inside the entrance.`);
    return;
  }
});

// HUD & Controls wiring
$("btn-center").onclick = () => { viewState.pan = { x: 0, y: 0 }; updateCameraTarget(true); };
$("btn-enter").onclick = () => {
  if (viewState.mode === "explore") {
    const title = viewState.submapTitle;
    clearStoryAndActionsPanel("exit_overworld"); const outHex = exitToOverworld();
    syncUI();
    setTicker(outHex ? `Exited ${title} to the overworld (${outHex.q}, ${outHex.r}).` : `Descended to Level 1 of ${title}.`);
  }
};
$("btn-loadout").onclick = () => { renderLoadoutModal(); $("loadout-modal").classList.remove("hidden"); };
$("btn-close-loadout").onclick = () => $("loadout-modal").classList.add("hidden");
$("btn-leads").onclick = () => $("leads-pop").classList.toggle("hidden");
$("btn-leads-close").onclick = () => $("leads-pop").classList.add("hidden");
$("btn-drawer").onclick = () => setDrawerOpen(!drawerOpen);
$("btn-tuck").onclick = () => setDrawerOpen(false);
$("btn-menu").onclick = (e) => { e.stopPropagation(); $("menu-pop").classList.toggle("hidden"); };
$("btn-voice").onclick = () => { $("btn-voice").textContent = `DM Voice: ${toggleVoice() ? "ON" : "OFF"}`; };
$("btn-repeat").onclick = () => { repeatDMVoice(); };
$("btn-revive").onclick = () => { $("menu-pop").classList.add("hidden"); triggerRevive(); };
$("btn-reset").onclick = () => {
  if (!confirm("Reset character and start a fresh Elderwild world?")) return;
  wipeSave();
  showCreator();
};

// Combat stance buttons
$("btn-stance-atk").onclick = () => setTicker("Click a gold hex to move or a red enemy to attack.");
$("btn-stance-brace").onclick = async () => {
  if (!combat.active || !combat.surpriseChecked || combat.turnBusy) return;
  combat.turnBusy = true; combat.bracing = true; syncUI();
  await pushPopFX(viewState.player.x, viewState.player.y, "🛡️", "#60a5fa", "+3 DEF");
  const wasSurp = combat.surprise; combat.surprise = false;
  runNonPlayerTurns("Braced (+3 DEF)", wasSurp, hooks);
};
if ($("btn-stance-taunt")) {
  $("btn-stance-taunt").onclick = () => triggerPlayerTaunt(hooks);
}
$("btn-stance-heal").onclick = async () => {
  if (!combat.active || !combat.surpriseChecked || combat.turnBusy) return;
  const hi = findHealItem();
  if (!hi && combat.usedSecondWind) return;
  combat.turnBusy = true;
  let amt = 3, lbl = "Bound wounds";
  if (hi) { amt = hi.heal; lbl = `Used ${hi.name}`; consumeBackpackOne(hi.idx); }
  else combat.usedSecondWind = true;
  store.character.hp = Math.min(store.character.maxHp, store.character.hp + amt);
  playHealChime(); saveState(); syncUI();
  await pushPopFX(viewState.player.x, viewState.player.y, `+${amt}`, "#4ade80", "HEALED");
  const wasSurp = combat.surprise; combat.surprise = false;
  runNonPlayerTurns(lbl, wasSurp, hooks);
};
if ($("btn-combat-pace")) {
  $("btn-combat-pace").onclick = () => {
    const slow = toggleCombatPace();
    $("btn-combat-pace").textContent = slow ? "🐢 Pace: 2x" : "🐢 Pace: 1x";
    flashNotice(slow ? "🐢 Combat pace set to 2x (slower rolls)" : "⚡ Combat pace set to 1x (standard)", 2000);
  };
}
$("btn-end-turn").onclick = () => {
  if (!combat.active || !combat.surpriseChecked || combat.turnBusy) return;
  const wasSurp = combat.surprise; combat.surprise = false;
  runNonPlayerTurns(combat.pendingNote || "Skipped turn", wasSurp, hooks);
};

// Prompt box
const actionInput = $("action-input");
const sendBtn = $("btn-send");
actionInput.addEventListener("input", () => { sendBtn.disabled = !actionInput.value.trim(); });
actionInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    if (actionInput.value.trim()) {
      const msg = actionInput.value.trim();
      actionInput.value = "";
      sendBtn.disabled = true;
      if (routeCampIntent(msg)) return;
      if (detectUnprovokedTownAttack(msg)) return;
      sendTurn(msg, hooks);
    }
  }
});
sendBtn.onclick = () => {
  const msg = actionInput.value.trim();
  if (!msg) return;
  actionInput.value = "";
  sendBtn.disabled = true;
  if (routeCampIntent(msg)) return;
  if (detectUnprovokedTownAttack(msg)) return;
  sendTurn(msg, hooks);
};

// ==============================================================================
// CHARACTER CREATOR & BOOT
// ==============================================================================
let selectedStarterKit = "Vanguard";

function renderCreatorKitCards() {
  const grid = $("creator-kits-grid");
  if (!grid || !Array.isArray(STARTER_KITS)) return;
  const hiddenCls = $("char-class");
  if (hiddenCls) hiddenCls.value = selectedStarterKit;

  grid.innerHTML = STARTER_KITS.map((kit) => {
    const isSel = kit.id === selectedStarterKit;
    const isWayfarer = kit.id === "Wayfarer";
    const strongFit = !isWayfarer && kit.stats.some((ab) => (creatorStats[ab] || 10) >= 14);
    const gearChips = kit.gear.map((g) => `<span class="kit-gear-chip">${esc(g)}</span>`).join("");
    return `
      <button type="button" class="kit-card${isSel ? " is-selected" : ""}" style="--rc-accent:${kit.accent};" data-select-kit="${esc(kit.id)}">
        <div class="kit-head">
          <div class="kit-emblem">${kit.icon}</div>
          <div class="kit-title-wrap">
            <div class="kit-name">${esc(kit.name)}</div>
            <div class="kit-tag">${esc(kit.tag)}</div>
          </div>
        </div>
        <div class="kit-stat-row">
          <span class="kit-stat-pill">Favors: ${esc(kit.statLabel)}</span>
          ${strongFit ? `<span class="kit-fit-pill">★ Strong Fit</span>` : ""}
        </div>
        <div class="kit-gear-list">${gearChips}</div>
        <div class="kit-rule">${esc(kit.rule)}</div>
        <div class="kit-foot">
          <span>${isSel ? "✓ Selected Loadout" : "Click to Select"}</span>
          <span>${isSel ? "Ready" : "Select →"}</span>
        </div>
      </button>`;
  }).join("");
}

function rollCreatorStats() {
  ABILITIES.forEach((ab) => { creatorStats[ab] = roll4d6(); });
  $("creator-stats-grid").innerHTML = ABILITIES.map((ab) =>
    `<div class="stat-card"><div class="k">${ab}</div><div class="v">${creatorStats[ab]}</div><div class="m">${fmtMod(getMod(creatorStats[ab]))}</div></div>`
  ).join("");
  renderCreatorKitCards();
}

function showCreator() {
  $("game-stage").classList.add("hidden");
  $("creator-screen").classList.remove("hidden");
  rollCreatorStats();
}

function enterGame() {
  $("creator-screen").classList.add("hidden");
  $("game-stage").classList.remove("hidden");
  $("btn-voice").textContent = `DM Voice: ${store.voiceEnabled ? "ON" : "OFF"}`;
  const pos = store.atlasState.playerPos || { q: 0, r: 0 };
  revealOverworldAround(pos.q, pos.r, 2);
  ensureOverworldRoamingEnemies();
  const startInfo = getOverworldHexInfo(pos.q, pos.r);
  if (startInfo.isLandmark) {
    clearStoryAndActionsPanel("enter_detail_pos"); openDetailMap(1, pos, null);
  checkTownGuardHostilityOnEntry();
    } else {
    updateCameraTarget(true);
  }
  syncUI();
}

$("roll-stats-btn").onclick = rollCreatorStats;
document.addEventListener("click", (ev) => {
  const card = ev.target?.closest?.("[data-select-kit]");
  if (!card) return;
  selectedStarterKit = card.getAttribute("data-select-kit") || "Vanguard";
  renderCreatorKitCards();
});

$("start-game-btn").onclick = () => {
  const kitId = selectedStarterKit || $("char-class")?.value || "Vanguard";
  createCharacter($("char-name").value, $("char-race").value, kitId, creatorStats);
  const kitMeta = STARTER_KITS.find((k) => k.id === kitId);
  if (kitMeta && kitMeta.bonusCopper > 0) {
    setCopper(getCopper() + kitMeta.bonusCopper);
    saveState();
  }
  enterGame();
  setDrawerOpen(true);
  sendTurn("Begin the opening scene.", hooks);
};


// BEGIN_MODAL_WIRING
if ($("btn-loadout")) {
  $("btn-loadout").onclick = () => {
    if ($("slot-feedback")) $("slot-feedback").textContent = "";
    renderLoadoutModal();
    $("loadout-modal")?.classList.remove("hidden");
  };
}
if ($("btn-close-loadout")) {
  $("btn-close-loadout").onclick = () => $("loadout-modal")?.classList.add("hidden");
}
if ($("loadout-modal")) {
  $("loadout-modal").onclick = (e) => {
    if (e.target === $("loadout-modal")) $("loadout-modal").classList.add("hidden");
  };
}
if ($("btn-party")) {
  $("btn-party").onclick = () => {
    if ($("party-feedback")) $("party-feedback").textContent = "";
    renderPartyModal();
    $("party-modal")?.classList.remove("hidden");
  };
}
if ($("btn-close-party")) {
  $("btn-close-party").onclick = () => $("party-modal")?.classList.add("hidden");
}
if ($("party-modal")) {
  $("party-modal").onclick = (e) => {
    if (e.target === $("party-modal")) $("party-modal").classList.add("hidden");
  };
}
// END_MODAL_WIRING

// Boot
if (new URLSearchParams(window.location.search).get("fresh") === "1") {
  wipeSave();
  window.history.replaceState({}, "", "/");
}
if (loadState()) enterGame();
else showCreator();

requestAnimationFrame(renderFrame);

// ============================================================================
// Inline DM Voice Controls (Repeat + Mute right along the DM description)
// ============================================================================
function initDMVoiceControls() {
  if (typeof document === "undefined" || document.getElementById("dm-voice-inline-style")) return;

  const style = document.createElement("style");
  style.id = "dm-voice-inline-style";
  style.textContent = `
    .dm-voice-bar {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 6px;
      margin-top: 10px;
      padding-top: 8px;
      border-top: 1px solid rgba(234, 179, 8, 0.25);
    }
    .dm-voice-btn {
      appearance: none;
      background: rgba(15, 23, 42, 0.82);
      color: #fde68a;
      border: 1px solid rgba(234, 179, 8, 0.5);
      border-radius: 6px;
      padding: 4px 10px;
      font-size: 11.5px;
      font-weight: 600;
      letter-spacing: 0.02em;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      line-height: 1.2;
      transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }
    .dm-voice-btn:hover {
      background: rgba(234, 179, 8, 0.22);
      border-color: #eab308;
      color: #fefce8;
    }
    .dm-voice-btn.is-muted {
      color: #fca5a5;
      border-color: rgba(239, 68, 68, 0.6);
      background: rgba(69, 10, 10, 0.65);
    }
    .dm-voice-btn.is-muted:hover {
      background: rgba(127, 29, 29, 0.75);
      border-color: #ef4444;
    }
  `;
  document.head.appendChild(style);

  const hideMenuRepeat = () => {
    document.querySelectorAll("button").forEach((btn) => {
      if (btn.classList.contains("dm-voice-btn")) return;
      const label = (btn.textContent || "").trim().toLowerCase();
      if (label.includes("repeat voice") || label === "repeat") {
        btn.style.display = "none";
      }
    });
  };

  const syncMuteButtons = () => {
    const muted = isVoiceMuted();
    document.querySelectorAll(".dm-voice-mute-btn").forEach((btn) => {
      btn.textContent = muted ? "🔇 Muted" : "🔊 Mute";
      btn.classList.toggle("is-muted", muted);
      btn.title = muted ? "Unmute DM narration" : "Mute DM narration";
    });
  };

  const extractBubbleDMText = (el) => {
    if (!el) return "";
    const clone = el.cloneNode(true);
    clone.querySelectorAll(".dm-voice-bar").forEach((n) => n.remove());
    return (clone.textContent || "").replace(/^\s*DM:\s*/i, "").trim();
  };

  const buildBar = (targetEl) => {
    const bar = document.createElement("div");
    bar.className = "dm-voice-bar";

    const repeatBtn = document.createElement("button");
    repeatBtn.type = "button";
    repeatBtn.className = "dm-voice-btn dm-voice-repeat-btn";
    repeatBtn.textContent = "↻ Repeat";
    repeatBtn.title = "Replay this DM narration";
    repeatBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      repeatDMVoice(extractBubbleDMText(targetEl));
    });

    const muteBtn = document.createElement("button");
    muteBtn.type = "button";
    muteBtn.className = "dm-voice-btn dm-voice-mute-btn";
    muteBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleVoice();
      syncMuteButtons();
        syncRecruitPromptVisibility();
    });

    bar.appendChild(repeatBtn);
    bar.appendChild(muteBtn);
    return bar;
  };

  const findDMBubbles = () => {
    const candidates = Array.from(
      document.querySelectorAll("div, p, section, article, blockquote, pre, li")
    );
    const matches = [];
    for (const el of candidates) {
      if (el.closest(".dm-voice-bar") || el === document.body) continue;
      const clone = el.cloneNode(true);
      clone.querySelectorAll(".dm-voice-bar").forEach((n) => n.remove());
      const txt = (clone.textContent || "").trim();
      if (!/^DM:\s*\S/i.test(txt)) continue;
      // Pick the innermost element that holds the full DM text (ignore outer wrappers)
      const hasMatchingChild = Array.from(el.children).some((ch) => {
        if (ch.classList.contains("dm-voice-bar")) return false;
        const cTxt = (ch.textContent || "").trim();
        return /^DM:\s*\S/i.test(cTxt);
      });
      if (!hasMatchingChild) matches.push(el);
    }
    return matches;
  };

  const attachControls = () => {
    try {
      hideMenuRepeat();
      const dmBubbles = findDMBubbles();

      if (dmBubbles.length > 0) {
        const latest = dmBubbles[dmBubbles.length - 1];
        // Clean up bars on any older bubbles
        document.querySelectorAll(".dm-voice-bar").forEach((bar) => {
          if (bar.parentElement !== latest) bar.remove();
        });
        if (!latest.querySelector(":scope > .dm-voice-bar")) {
          latest.appendChild(buildBar(latest));
        }
        syncMuteButtons();
        syncRecruitPromptVisibility();
      }
    } catch (err) {
      console.warn("DM voice controls attach error:", err);
    }
  };

  let rafPending = false;
  const schedule = () => {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      attachControls();
    });
  };

  window.addEventListener("elderwild-voice-change", syncMuteButtons);
  const obs = new MutationObserver(schedule);
  obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  setInterval(attachControls, 800);
  attachControls();
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initDMVoiceControls);
  } else {
    initDMVoiceControls();
  }
}


// ============================================================================
// Hide "Ask <NPC> to Join Party" button when recruitment already failed
// ============================================================================
function syncRecruitPromptVisibility() {
  if (typeof document === "undefined") return;
  const locked = isRecruitFailed();
  document.querySelectorAll("button").forEach((btn) => {
    const txt = (btn.textContent || "").trim();
    if (/ask\s+.+\s+to\s+join\s+party/i.test(txt)) {
      const card = btn.closest(".recruit-card, .recruit-box, .companion-prompt") || btn.parentElement;
      const target = (card && card.children.length === 1) ? card : btn;
      target.style.display = (locked || /mother\s+verna/i.test(txt)) ? "none" : "";
    }
  });
}


// ============================================================================
// Elder Hall UI Click Delegation
// ============================================================================
if (typeof document !== "undefined" && !window.__elderHallClicksBound) {
  window.__elderHallClicksBound = true;
  document.addEventListener("click", (ev) => {
    const t = ev.target;
    if (!t || !t.closest) return;

    const tabBtn = t.closest("[data-elder-tab]");
    if (tabBtn) {
      setElderHallTab(tabBtn.getAttribute("data-elder-tab"));
      syncUI();
      return;
    }

    if (t.closest("[data-charter-accept]")) {
      const res = acceptElderCharter();
      if (res.ok) {
        flashNotice(`📜 Quest accepted: ${res.targetName}`, 2800);
        setTicker(res.msg);
      }
      syncUI();
      return;
    }

    const claimBtn = t.closest("[data-charter-claim]");
    if (claimBtn) {
      const claimVal = claimBtn.getAttribute("data-charter-claim");
      const res = claimElderCharter(claimVal && claimVal !== "1" ? claimVal : null);
      if (res.ok) {
        flashNotice(res.msg, 3400);
        setTicker(res.msg);
      }
      syncUI();
      return;
    }

    const chartBtn = t.closest("[data-chart-buy]");
    if (chartBtn) {
      const res = buyCartographerChart(chartBtn.getAttribute("data-chart-buy"));
      if (res.ok) {
        flashNotice(`🗺️ Charted ${res.targetName}!`, 2800);
        setTicker(res.msg);
      }
      syncUI();
    }
  });
}


// ============================================================================
// Slow-Burn XP HUD Strip, Main-Bar XP Pill, Combat Kill XP, & Sheet Handlers
// ============================================================================
function _calcFoeXP(en) {
  const mhp = Number(en?.maxHp || en?.hp || 8);
  const role = String(en?.role || "").toLowerCase();
  let xp = mhp <= 6 ? 5 : (mhp <= 12 ? 10 : (mhp <= 18 ? 15 : 20));
  if (role === "caster" || role === "healer" || /boss|chief|lord|captain/i.test(String(en?.name || ""))) {
    xp += 3;
  }
  return xp;
}

function initXpHudAndHandlers() {
  if (typeof document === "undefined" || document.getElementById("ew-xp-style")) return;

  const style = document.createElement("style");
  style.id = "ew-xp-style";
  style.textContent = `
    #ew-hud-xp-strip {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      height: 3px;
      background: rgba(15, 23, 42, 0.75);
      z-index: 9999;
      pointer-events: none;
    }
    #ew-hud-xp-fill {
      height: 100%;
      width: 0%;
      background: linear-gradient(90deg, #ca8a04, #facc15);
      transition: width 0.35s ease;
    }
    .ew-lv-pill, .ew-xp-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 700;
      background: rgba(15, 23, 42, 0.78);
      border: 1px solid rgba(234, 179, 8, 0.45);
      color: #fde68a;
      vertical-align: middle;
      white-space: nowrap;
    }
    .ew-xp-pill.has-points, .ew-lv-pill.has-points {
      background: rgba(22, 101, 52, 0.8);
      border-color: #4ade80;
      color: #dcfce7;
      animation: ewPulseLv 1.6s infinite;
    }
    @keyframes ewPulseLv {
      0%, 100% { box-shadow: 0 0 0 0 rgba(74, 222, 128, 0.45); }
      50% { box-shadow: 0 0 0 5px rgba(74, 222, 128, 0); }
    }
    .xp-sheet-bar {
      background: rgba(15, 23, 42, 0.7);
      border: 1px solid rgba(234, 179, 8, 0.3);
      border-radius: 8px;
      padding: 8px 10px;
      margin-bottom: 10px;
    }
    .xp-track {
      height: 6px;
      border-radius: 999px;
      background: rgba(39, 39, 42, 0.95);
      overflow: hidden;
    }
    .xp-fill {
      height: 100%;
      background: linear-gradient(90deg, #ca8a04, #facc15);
      transition: width 0.3s ease;
    }
    .stat-plus-btn {
      margin-top: 4px;
      padding: 1px 7px;
      font-size: 11px;
      font-weight: 800;
      border-radius: 5px;
      border: 1px solid #4ade80;
      background: rgba(22, 101, 52, 0.75);
      color: #dcfce7;
      cursor: pointer;
    }
    .stat-plus-btn:hover { background: #16a34a; color: #ffffff; }
    .xp-perk-pill {
      font-size: 11px;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 999px;
      background: rgba(234, 179, 8, 0.16);
      border: 1px solid rgba(234, 179, 8, 0.45);
      color: #fde68a;
    }
    .xp-perk-picker {
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px solid rgba(234, 179, 8, 0.25);
    }
  `;
  document.head.appendChild(style);

  const strip = document.createElement("div");
  strip.id = "ew-hud-xp-strip";
  strip.innerHTML = `<div id="ew-hud-xp-fill"></div>`;
  document.body.appendChild(strip);

  // Track combat enemies so every defeated foe awards XP reliably
  let _trackedCombatFoes = [];
  const pollCombatKillXP = () => {
    const liveList = Array.isArray(viewState?.enemies) ? viewState.enemies : [];
    if (viewState?.mode === "combat" && liveList.length > 0) {
      liveList.forEach((f) => {
        if (f && !_trackedCombatFoes.includes(f)) _trackedCombatFoes.push(f);
      });
    }

    if (_trackedCombatFoes.length > 0) {
      let gained = 0;
      const slainNames = [];
      _trackedCombatFoes.forEach((f) => {
        if (f && Number(f.hp) <= 0 && !f._xpAwarded) {
          f._xpAwarded = true;
          gained += _calcFoeXP(f);
          slainNames.push(f.name || "foe");
        }
      });
      if (gained > 0) {
        const label = slainNames.length === 1 ? `Defeated ${slainNames[0]}` : `Defeated ${slainNames.length} foes`;
        awardXP(gained, label);
      }
      if (viewState?.mode !== "combat") {
        _trackedCombatFoes = [];
      }
    }
  };

  const findCoinAnchor = () => {
    const direct =
      document.getElementById("hud-coin") ||
      document.getElementById("hud-gold") ||
      document.getElementById("hud-purse") ||
      document.getElementById("hud-hp");
    if (direct) return direct;

    // Fallback: locate the coin/HP pill in the top HUD bar by text
    const candidates = Array.from(document.querySelectorAll("header span, .hud span, .top-bar span, [id^='hud-']"));
    const coinEl = candidates.find((el) => /🪙|\b\d+[gsc]\b|\$\d+\.\d{2}/i.test(el.textContent || ""));
    if (coinEl) return coinEl;
    const hpEl = candidates.find((el) => /❤️|HP\s*\d+/i.test(el.textContent || ""));
    return hpEl || document.getElementById("hud-name") || document.getElementById("char-banner");
  };

  const syncXpHud = () => {
    pollCombatKillXP();

    const c = ensureProgressionFields(store.character);
    if (!c) return;
    const info = getXpProgress(c);
    const fill = document.getElementById("ew-hud-xp-fill");
    if (fill) fill.style.width = `${info.pct.toFixed(1)}%`;

    const hasPending = (c.unspentStatPoints || 0) > 0 || (c.unspentPerks || 0) > 0;
    const anchor = findCoinAnchor();
    if (!anchor) return;

    let xpPill = document.getElementById("ew-xp-pill");
    let lvPill = document.getElementById("ew-lv-pill");

    if (xpPill) xpPill.remove();
    if (lvPill) lvPill.remove();
    return;
    // (XP pill intentionally hidden from top HUD for low-clutter UI)
    xpPill.className = `ew-xp-pill${hasPending ? " has-points" : ""}`;
    xpPill.textContent = hasPending
      ? `✨ Lv ${info.level} · Level Up!`
      : (info.isMax
          ? `⭐ ${info.xp.toLocaleString()} XP (MAX)`
          : `⭐ ${info.xp.toLocaleString()}/${info.nextFloor.toLocaleString()} XP`);
    xpPill.title = hasPending
      ? `Level ${info.level} · Unspent Level-Up point! Open Loadout.`
      : `Level ${info.level} · ${info.xp.toLocaleString()} / ${info.nextFloor.toLocaleString()} XP (${info.pct.toFixed(0)}%)`;
  };

  window.addEventListener("elderwild-xp-gained", (ev) => {
    const d = ev.detail || {};
    syncXpHud();
    if (d.leveledUp) {
      const perkTxt = d.gainedPerks ? " & +1 Milestone Perk!" : "";
      flashNotice(`✨ LEVEL UP! Level ${d.newLevel} (+3 Max HP, +1 Stat Point${perkTxt})`, 4600);
      setTicker(`Level ${d.newLevel} reached! Open Loadout/Sheet to spend your point.`);
    } else if (d.gained > 0) {
      flashNotice(`⭐ +${d.gained} XP (${d.reason || "Progress"})`, 2200);
      setTicker(`+${d.gained} XP (${d.reason || "Progress"})`);
    }
    syncUI();
  });

  document.addEventListener("click", (ev) => {
    const t = ev.target;
    if (!t || !t.closest) return;

    const statBtn = t.closest("[data-spend-stat]");
    if (statBtn) {
      const ab = statBtn.getAttribute("data-spend-stat");
      if (spendStatPoint(ab)) {
        flashNotice(`+1 ${ab} applied!`, 2000);
        syncXpHud();
        syncUI();
      }
      return;
    }

    const perkBtn = t.closest("[data-pick-perk]");
    if (perkBtn) {
      const pid = perkBtn.getAttribute("data-pick-perk");
      if (chooseMilestonePerk(pid)) {
        const pk = MILESTONE_PERKS.find((x) => x.id === pid);
        flashNotice(`★ Unlocked Perk: ${pk ? pk.name : pid}!`, 2800);
        syncXpHud();
        syncUI();
      }
    }
  });

  setInterval(syncXpHud, 250);
  syncXpHud();
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initXpHudAndHandlers);
  } else {
    initXpHudAndHandlers();
  }
}


// ============================================================================
// Top HUD Declutter (Hide Soak & QEA/ZDC) + "Find Exit" Button Toggle
// ============================================================================
function initHudDeclutterAndFindExit() {
  if (typeof document === "undefined" || document.getElementById("ew-hud-clean-style")) return;

  const style = document.createElement("style");
  style.id = "ew-hud-clean-style";
  style.textContent = `
    #u-keys-hint, #hud-keys, #hud-soak, #ew-xp-pill, #hud-world-badge, .stage.mode-combat #ticker { display: none !important; }
    .ew-find-exit-on {
      background: rgba(22, 101, 52, 0.85) !important;
      border-color: #4ade80 !important;
      color: #dcfce7 !important;
      box-shadow: 0 0 10px rgba(74, 222, 128, 0.35);
    }
  `;
  document.head.appendChild(style);

  let lastMode = null;
  let lastSubLevel = null;

  const syncCleanHud = () => {
    // Reset Find Exit arrow if leaving explore mode or switching dungeon floors
    const curMode = viewState?.mode || "";
    const curLvl = viewState?.submapLevel || 1;
    if (curMode !== lastMode || curLvl !== lastSubLevel) {
      if (curMode !== "explore") viewState.findExitActive = false;
      lastMode = curMode;
      lastSubLevel = curLvl;
    }

    // Hide Soak and QEA/ZDC pills even if rendered without fixed IDs
    document.querySelectorAll("header span, header button, .hud span, .hud button, .top-bar span, .top-bar button, .u-stat-pill, [id^='hud-']").forEach((el) => {
      const txt = (el.textContent || "").trim();
      if (/^QEA\s*\/\s*ZDC$/i.test(txt)) {
        el.style.display = "none";
      }
    });

    // Convert "Exit to Overworld" button into "Find Exit"
    document.querySelectorAll("button").forEach((btn) => {
      const txt = (btn.textContent || "").trim();
      const isExitBtn =
        btn.dataset.ewFindExit === "1" ||
        /^Exit\s+to\s+Overworld$/i.test(txt) ||
        btn.id === "btn-exit" ||
        btn.id === "btn-exit-detail";
      if (!isExitBtn) return;

      btn.dataset.ewFindExit = "1";
      const active = Boolean(viewState?.findExitActive);
      const wantLabel = active ? "🧭 Finding Exit" : "🧭 Find Exit";
      if (btn.textContent !== wantLabel) btn.textContent = wantLabel;
      btn.title = active
        ? "Click to hide the exit direction arrow"
        : "Show an arrow pointing toward the exit or stairs up";
      btn.classList.toggle("ew-find-exit-on", active);
    });
  };

  // Capture-phase click listener prevents the old immediate-teleport exit handler from firing
  document.addEventListener("click", (ev) => {
    const btn = ev.target && ev.target.closest && ev.target.closest("button");
    if (!btn) return;
    const txt = (btn.textContent || "").trim();
    const isExitBtn =
      btn.dataset.ewFindExit === "1" ||
      /^Exit\s+to\s+Overworld$/i.test(txt) ||
      btn.id === "btn-exit" ||
      btn.id === "btn-exit-detail";
    if (!isExitBtn) return;

    ev.preventDefault();
    ev.stopImmediatePropagation();

    viewState.findExitActive = !viewState.findExitActive;
    if (viewState.findExitActive) {
      const lvl = Number(viewState.submapLevel || 1);
      const msg = lvl > 1
        ? `Follow the green arrow to the stairs up to Level ${lvl - 1}.`
        : "Follow the green arrow to reach the exit.";
      flashNotice(`🧭 ${msg}`, 2600);
      setTicker(msg);
    }
    syncCleanHud();
  }, true);

  setInterval(syncCleanHud, 250);
  syncCleanHud();
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initHudDeclutterAndFindExit);
  } else {
    initHudDeclutterAndFindExit();
  }
}


// ============================================================================
// XP Visual & Audio Feedback (Floating +XP, Pill Pulse, Level-Up Crest, Chime)
// ============================================================================
function initXpVisualFeedback() {
  if (typeof document === "undefined" || document.getElementById("ew-xp-vfx-style")) return;

  const style = document.createElement("style");
  style.id = "ew-xp-vfx-style";
  style.textContent = `
    #ew-xp-float-layer {
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 10050;
      overflow: hidden;
    }
    .ew-xp-floater {
      position: fixed;
      left: 50%;
      top: 38%;
      transform: translate(-50%, 0) scale(0.8);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      padding: 6px 14px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.9);
      border: 1.5px solid #facc15;
      box-shadow: 0 0 18px rgba(250, 204, 21, 0.45), 0 6px 18px rgba(0, 0, 0, 0.55);
      opacity: 0;
      animation: ewXpFloatUp 1.55s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
    .ew-xp-floater-amt {
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 16px;
      font-weight: 900;
      letter-spacing: 0.03em;
      color: #fef08a;
      text-shadow: 0 1px 6px rgba(250, 204, 21, 0.65);
      white-space: nowrap;
    }
    .ew-xp-floater-sub {
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 11px;
      font-weight: 600;
      color: #e2e8f0;
      white-space: nowrap;
    }
    @keyframes ewXpFloatUp {
      0%   { opacity: 0; transform: translate(-50%, 10px) scale(0.75); }
      14%  { opacity: 1; transform: translate(-50%, -6px) scale(1.06); }
      28%  { opacity: 1; transform: translate(-50%, -14px) scale(1); }
      75%  { opacity: 1; transform: translate(-50%, -44px) scale(1); }
      100% { opacity: 0; transform: translate(-50%, -66px) scale(0.95); }
    }
    .ew-xp-pill-pop {
      animation: ewXpPillPop 0.65s ease-out;
    }
    @keyframes ewXpPillPop {
      0%   { transform: scale(1); box-shadow: 0 0 0 rgba(250, 204, 21, 0); }
      35%  { transform: scale(1.16); background: rgba(161, 98, 7, 0.92); border-color: #fef08a; color: #ffffff; box-shadow: 0 0 16px rgba(250, 204, 21, 0.85); }
      100% { transform: scale(1); box-shadow: 0 0 0 rgba(250, 204, 21, 0); }
    }
    .ew-xp-strip-flash {
      box-shadow: 0 0 12px 2px rgba(250, 204, 21, 0.9) !important;
      filter: brightness(1.35);
    }
    .ew-levelup-crest {
      position: fixed;
      left: 50%;
      top: 16%;
      transform: translate(-50%, 0);
      padding: 12px 24px;
      border-radius: 12px;
      background: linear-gradient(135deg, rgba(20, 30, 18, 0.96), rgba(38, 28, 8, 0.96));
      border: 2px solid #facc15;
      box-shadow: 0 0 32px rgba(250, 204, 21, 0.55), 0 12px 28px rgba(0, 0, 0, 0.65);
      text-align: center;
      font-family: system-ui, -apple-system, sans-serif;
      animation: ewLevelCrest 3.4s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
    .ew-levelup-title {
      font-size: 20px;
      font-weight: 900;
      letter-spacing: 0.06em;
      color: #fef08a;
      text-shadow: 0 0 12px rgba(250, 204, 21, 0.7);
    }
    .ew-levelup-sub {
      margin-top: 3px;
      font-size: 12.5px;
      font-weight: 600;
      color: #bbf7d0;
    }
    @keyframes ewLevelCrest {
      0%   { opacity: 0; transform: translate(-50%, 14px) scale(0.85); }
      12%  { opacity: 1; transform: translate(-50%, 0) scale(1.04); }
      20%  { opacity: 1; transform: translate(-50%, 0) scale(1); }
      82%  { opacity: 1; transform: translate(-50%, -6px) scale(1); }
      100% { opacity: 0; transform: translate(-50%, -22px) scale(0.97); }
    }
  `;
  document.head.appendChild(style);

  const layer = document.createElement("div");
  layer.id = "ew-xp-float-layer";
  document.body.appendChild(layer);

  let _xpAudioCtx = null;
  function playXpChime(isLevelUp = false) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!_xpAudioCtx) _xpAudioCtx = new AC();
      if (_xpAudioCtx.state === "suspended") _xpAudioCtx.resume();
      const now = _xpAudioCtx.currentTime;
      const notes = isLevelUp ? [523.25, 659.25, 783.99, 1046.5] : [659.25, 880.0];
      notes.forEach((freq, i) => {
        const osc = _xpAudioCtx.createOscillator();
        const gain = _xpAudioCtx.createGain();
        osc.type = isLevelUp ? "triangle" : "sine";
        osc.frequency.setValueAtTime(freq, now + i * 0.085);
        gain.gain.setValueAtTime(0.0001, now + i * 0.085);
        gain.gain.exponentialRampToValueAtTime(isLevelUp ? 0.11 : 0.07, now + i * 0.085 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.085 + (isLevelUp ? 0.42 : 0.24));
        osc.connect(gain);
        gain.connect(_xpAudioCtx.destination);
        osc.start(now + i * 0.085);
        osc.stop(now + i * 0.085 + (isLevelUp ? 0.45 : 0.28));
      });
    } catch (_) {}
  }

  let _activeFloaters = 0;

  window.addEventListener("elderwild-xp-gained", (ev) => {
    const d = ev.detail || {};
    const gained = Number(d.gained) || 0;
    if (gained <= 0) return;

    // 1. Floating +XP badge over the map
    const floater = document.createElement("div");
    floater.className = "ew-xp-floater";
    const offsetY = (_activeFloaters % 4) * 46;
    floater.style.top = `calc(36% + ${offsetY}px)`;
    const reasonHtml = d.reason ? `<span class="ew-xp-floater-sub">${String(d.reason).replace(/</g, "&lt;")}</span>` : "";
    floater.innerHTML = `<span class="ew-xp-floater-amt">⭐ +${gained} XP</span>${reasonHtml}`;
    layer.appendChild(floater);
    _activeFloaters += 1;
    setTimeout(() => {
      floater.remove();
      _activeFloaters = Math.max(0, _activeFloaters - 1);
    }, 1600);

    // 2. Pulse the main-bar XP pill & top XP strip
    const pill = document.getElementById("hud-xp-bar") || document.getElementById("ew-xp-pill");
    if (pill) {
      pill.classList.remove("ew-xp-pill-pop");
      void pill.offsetWidth;
      pill.classList.add("ew-xp-pill-pop");
    }
    const stripFill = document.getElementById("ew-hud-xp-fill");
    if (stripFill) {
      stripFill.classList.add("ew-xp-strip-flash");
      setTimeout(() => stripFill.classList.remove("ew-xp-strip-flash"), 700);
    }

    // 3. Level-Up Crest Banner
    if (d.leveledUp) {
      const crest = document.createElement("div");
      crest.className = "ew-levelup-crest";
      const perkNote = d.gainedPerks ? " · +1 Milestone Perk" : "";
      crest.innerHTML = `
        <div class="ew-levelup-title">✨ LEVEL ${d.newLevel} REACHED ✨</div>
        <div class="ew-levelup-sub">+3 Max HP · Full Heal · +1 Attribute Point${perkNote}</div>
      `;
      layer.appendChild(crest);
      setTimeout(() => crest.remove(), 3500);
    }

    playXpChime(Boolean(d.leveledUp));
  });
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initXpVisualFeedback);
  } else {
    initXpVisualFeedback();
  }
}


// ============================================================================
// Loot Overhaul Handlers (Treasure Map, Iron Key, Medallion Turn-In, Notices)
// ============================================================================
if (typeof window !== "undefined" && !window.__ewLootHandlersBound) {
  window.__ewLootHandlersBound = true;

  window.addEventListener("elderwild-combat-loot", (ev) => {
    const d = ev.detail || {};
    const items = [...(d.added || []), ...(d.fullSkipped || [])];
    for (const it of items) {
      queueLootOffer(it);
    }
    syncUI();
  });

  document.addEventListener("click", (ev) => {
    const t = ev.target;
    if (!t || !t.closest) return;

    const medBtn = t.closest("[data-medallion-turnin]");
    if (medBtn) {
      const mode = medBtn.getAttribute("data-medallion-turnin") || "1";
      const res = turnInMedallions(mode);
      if (res.ok) {
        flashNotice(`🏅 ${res.msg}`, 3200);
        setTicker(res.msg);
      }
      syncUI();
      return;
    }

    const jerkyBtn = t.closest("[data-use-jerky]");
    if (jerkyBtn) {
      const idx = Number(jerkyBtn.getAttribute("data-use-jerky"));
      const comps = (store.character?.companions || []).filter((x) => x && x.hp > 0);
      if (!comps.length) {
        flashNotice("You have no active companions to share Spiced Jerky with.", 2400);
        return;
      }
      comps.sort((a, b) => (a.hp / Math.max(1, a.maxHp)) - (b.hp / Math.max(1, b.maxHp)) || (a.loyalty ?? 50) - (b.loyalty ?? 50));
      const target = comps[0];
      if (consumeBackpackOne(idx)) {
        const beforeHp = target.hp;
        target.hp = Math.min(target.maxHp || target.hp, target.hp + 6);
        target.loyalty = Math.min(100, Math.max(0, (typeof target.loyalty === "number" ? target.loyalty : 50) + 3));
        const healed = target.hp - beforeHp;
        if (typeof playHealChime === "function") playHealChime();
        const msg = `🍖 Shared Spiced Jerky with ${target.name}${healed > 0 ? ` (+${healed} HP)` : ""} · +3 Loyalty!`;
        flashNotice(msg, 3000);
        setTicker(msg);
        saveState();
        syncUI();
      }
      return;
    }

    const mapBtn = t.closest("[data-use-map]");
    if (mapBtn) {
      const idx = Number(mapBtn.getAttribute("data-use-map"));
      const res = useTreasureMap(idx);
      if (res.ok) {
        const modal = document.getElementById("loadout-modal") || document.getElementById("loadout-modal-backdrop");
        if (modal) modal.classList.add("hidden");
        showTreasureMapDiscoveryCard(res);
      } else {
        flashNotice(res.msg, 2400);
      }
      syncUI();
      return;
    }
  });
}


// ============================================================================
// Batch 2 Helpers: Inline Action-List Skill Checks & Overworld Camping System
// ============================================================================
function inferActionRoll(act) {
  if (!act || !act.label) return null;
  if (act.stat && ["STR", "DEX", "CON", "INT", "WIS", "CHA"].includes(act.stat)) {
    return { stat: act.stat, dc: act.dc || 12 };
  }
  const s = String(act.label).trim();
  if (/\b(pry|force|smash|break|kick|heave|lift|climb|haul|shove|bash|wrestle|swim|pull\s+open|slab|door|bar)\b/i.test(s)) return { stat: "STR", dc: 12 };
  if (/\b(sneak|creep|hide|slip|pick(?:\s+the)?(?:\s+\w+)?\s+lock|lockpick|disarm|dodge|leap|jump|balance|steal|pickpocket|pilfer|filch|snatch|evade|quietly|crawl|crawlway|squeeze)\b/i.test(s)) return { stat: "DEX", dc: 12 };
  if (/\b(endure|resist|brace|push\s+through|withstand|hold\s+your\s+breath|stomach|drink|taste)\b/i.test(s)) return { stat: "CON", dc: 12 };
  if (/\b(decipher|translate|copy|rune|glyph|inscript|study|analyze|recall|arcane|ward|mechanism|trapcraft|book|tome|ledger|scroll|altar)\b/i.test(s)) return { stat: "INT", dc: 11 };
  if (/\b(persuade|convince|intimidate|threaten|bluff|deceive|lie|barter|haggle|calm|soothe|rally|command|negotiate|ask|talk|speak|greet|chat|reply|tell|plead|bribe)\b/i.test(s)) return { stat: "CHA", dc: 11 };
  if (/\b(scan|search|survey|track|scout|spot|watch|forage|sense|check|look|investigate|examine|inspect|listen|wait|follow)\b/i.test(s)) return { stat: "WIS", dc: 11 };
  // Every action option carries an explicit engine-authoritative roll check
  return { stat: "WIS", dc: 11 };
}

function isCivilizedNode(node) {
  if (!node) return false;
  const k = String(node.kind || "").toLowerCase();
  const n = String(node.name || "").toLowerCase();
  return ["town", "settlement", "village", "city", "keep", "castle", "fort", "elder_hall"].includes(k)
    || /\b(aldervale|town|village|stead|keep|castle|fort|citadel|elder\s+hall|hamlet|hold)\b/i.test(n);
}

function getNearestCivilizedHexDist(pos) {
  const nodes = Object.values(store.atlasState?.nodes || {});
  let best = axialDist(pos, { q: 0, r: 0 });
  for (const n of nodes) {
    if (isCivilizedNode(n) && typeof n.q === "number" && typeof n.r === "number") {
      const d = axialDist(pos, { q: n.q, r: n.r });
      if (d < best) best = d;
    }
  }
  return best;
}

function isOnCivilizedLandmark() {
  const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
  const key = `${pos.q},${pos.r}`;
  const node = store.atlasState?.nodes?.[key];
  return Boolean(node && isCivilizedNode(node));
}

function computeCampRisk(pos) {
  // 4 hexes = 1 mile: 1-4 hexes -> 0%, 5-8 -> 10%, 9-12 -> 20%, +10% per band thereafter
  const d = getNearestCivilizedHexDist(pos);
  if (d <= 4) return 0;
  const bands = Math.floor((d - 1) / 4);
  return Math.min(0.8, bands * 0.10);
}

function routeCampIntent(msg) {
  const s = String(msg || "").trim();
  const isCampPhrase = /\b(make\s+camp|set\s+up\s+camp|pitch\s+(?:a\s+)?tent|bed\s+down|build\s+(?:a\s+)?campfire|camp\s+(?:here|for\s+the\s+night)|sleep\s+in\s+the\s+wild)\b/i.test(s);
  const isInnPhrase = /\b(inn|tavern|room|lodging|rent\s+a\s+bed|bed\s+at\s+the)\b/i.test(s);
  if (!isCampPhrase || isInnPhrase) return false;
  triggerOverworldCamp();
  return true;
}

async function triggerOverworldCamp() {
  if (combat.active || viewState.campResting) return;
  if (viewState.isCampScene) {
    store.activeVenue = "camp";
    setDrawerOpen(true);
    syncUI();
    return;
  }
  if (viewState.mode !== "overworld") return;
  if (typeof isOnCivilizedLandmark === "function" && isOnCivilizedLandmark()) {
    flashNotice("You are already in a settlement — rest at an inn instead.", 2600);
    return;
  }
  const c = store.character;
  if (!c) return;
  const pos = store.atlasState?.playerPos || { q: 0, r: 0 };

  if (typeof cancelOverworldAutoWalk === "function") cancelOverworldAutoWalk();

  const wasMounted = Boolean(c.transport && c.transport.mode === "horse");
  if (wasMounted) {
    c.transport.mode = "foot";
    c.transport.parkedHorse = { q: pos.q, r: pos.r };
    flashNotice("🐎 Dismounted — your horse is tethered at camp.", 2400);
  }

  const risk = typeof computeCampRisk === "function" ? computeCampRisk(pos) : 0;

  await campFadeTransition(() => {
    buildCampgroundScene(pos);
    if (wasMounted && viewState.campData) {
      viewState.campData.hasHorse = true;
      viewState.campData.horseHex = { x: viewState.campData.tentHex.x - 1, y: viewState.campData.tentHex.y + 1 };
    }
    viewState.campResting = false;
    viewState.campState = {
      pos: { q: pos.q, r: pos.r },
      riskPct: risk,
      restedThisCamp: false,
      ambushCleared: false,
      watchfireLit: false,
      tab: "rest",
      msg: "Camp pitched. Rest by the fire, craft supplies from trade goods, or Break Camp when ready.",
      err: false,
    };
    store.activeVenue = "camp";
    setTicker("⛺ Camp pitched — Rest, Craft, or Break Camp when ready.");
    setDrawerOpen(true);
    syncUI();
  });
}

function performCampRest() {
  const c = store.character;
  if (!c || !viewState.isCampScene || combat.active) return;
  const st = viewState.campState || (viewState.campState = {
    pos: store.atlasState?.playerPos || { q: 0, r: 0 },
    riskPct: 0, restedThisCamp: false, ambushCleared: false, watchfireLit: false, tab: "rest", msg: "", err: false
  });
  const steps = typeof c.stepsSinceCampRest === "number" ? c.stepsSinceCampRest : 5;
  if (st.restedThisCamp) {
    st.msg = "You have already rested at this camp.";
    st.err = false;
    syncUI();
    return;
  }
  if (steps < 5) {
    st.msg = `Travel ${5 - steps} more hex${5 - steps === 1 ? "" : "es"} (or win a battle) before resting again.`;
    st.err = true;
    syncUI();
    return;
  }

  const pos = st.pos || store.atlasState?.playerPos || { q: 0, r: 0 };
  const risk = (st.watchfireLit || st.ambushCleared)
    ? 0
    : (typeof computeCampRisk === "function" ? computeCampRisk(pos) : 0);
  const ambushed = Math.random() < risk;

  if (ambushed) {
    store.activeVenue = null;
    const foes = pickCampAmbushEnemies(viewState.biomeKey);
    const reply = getCampLine("ambush", {});
    if (Array.isArray(store.history)) {
      store.history.push("Player: Rest at camp for the night.");
      store.history.push(`DM: ${reply}`);
    }
    saveState();
    flashNotice("⚠️ Camp ambushed in the night! Defeat the raiders to secure camp.", 3600);
    setTicker("⚠️ Nighttime ambush at camp!");
    if (typeof speakDM === "function") speakDM(reply);
    startBattle(foes, [], { surprise: false, ambushed: true }, hooks);
    return;
  }

  const baseHeal = st.watchfireLit ? 6 : 3;
  const poisonTick = c.poisoned ? 1 : 0;
  const netPlayerHeal = Math.max(0, baseHeal - poisonTick);

  c.hp = Math.min(c.maxHp, (c.hp || 0) + netPlayerHeal);
  if (typeof restorePlayerSoak === "function") restorePlayerSoak(Math.ceil(baseHeal / 2), c);
  (c.companions || []).forEach((comp) => {
    if (comp) comp.hp = Math.min(comp.maxHp || 10, (comp.hp || 0) + baseHeal);
  });
  c.stepsSinceCampRest = 0;
  st.restedThisCamp = true;
  if (typeof recordChapterChecklistProgress === "function") recordChapterChecklistProgress("camp_wilds", 1);
  if (viewState.campData) {
    viewState.campData.healed = true;
    (viewState.campData.companions || []).forEach((a) => { a.hp = Math.min(a.maxHp || 10, (a.hp || 0) + baseHeal); });
  }
  if (typeof playHealChime === "function") playHealChime();

  st.msg = c.poisoned
    ? `⛺ Rested (+${netPlayerHeal} HP net after -1 poison tick; companions +${baseHeal} HP). Cure Poison in Tend Party!`
    : `⛺ Rested by the fire (+${baseHeal} HP to you and companions).`;
  st.err = false;
  flashNotice(st.msg, 3400);
  setTicker("⛺ Rested at camp — Craft supplies or Break Camp to travel.");
  saveState();
  syncUI();
}

async function breakOverworldCamp() {
  if (!viewState.isCampScene) return;
  const leave = () => {
    viewState.isCampScene = false;
    viewState.campResting = false;
    viewState.campData = null;
    viewState.campState = null;
    store.activeVenue = null;
    viewState.mode = "overworld";
    viewState.inDetailMap = false;
    if (typeof updateCameraTarget === "function") updateCameraTarget(true);
    setDrawerOpen(false);
    setTicker("⛺ Broke camp and returned to the trail.");
    saveState();
    syncUI();
  };
  if (typeof campFadeTransition === "function") {
    await campFadeTransition(leave);
  } else {
    leave();
  }
}


// ============================================================================
// Batch 3 Helpers: Manual Dismount/Disembark & Wild Horse Taming Roll
// ============================================================================
function handleManualDismount() {
  const c = store.character;
  if (!c || !c.transport || viewState.mode !== "overworld") return;
  const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
  if (c.transport.mode === "horse") {
    c.transport.mode = "foot";
    c.transport.parkedHorse = { q: pos.q, r: pos.r };
    flashNotice("🐎 Dismounted — your horse is tethered here.", 2400);
    setTicker("Dismounted on foot.");
    saveState(); syncUI();
  } else if (c.transport.mode === "boat") {
    c.transport.mode = "foot";
    c.transport.parkedBoat = { q: pos.q, r: pos.r };
    flashNotice("⛵ Disembarked — your boat is moored here.", 2400);
    setTicker("Disembarked from boat.");
    saveState(); syncUI();
  }
}

async function handleWildHorseBump(hitKey, hit) {
  const dex = getMod(getEffectiveStat("DEX"));
  const wis = getMod(getEffectiveStat("WIS"));
  const stat = wis >= dex ? "WIS" : "DEX";
  const mod = Math.max(dex, wis);
  const d20 = Math.floor(Math.random() * 20) + 1;
  const total = d20 + mod;
  const passed = d20 === 20 || (d20 !== 1 && total >= 12);

  await animateOverlayD20(d20, stat, mod, total, 12);
  if (store.atlasState?.wildMounts) delete store.atlasState.wildMounts[hitKey];
  store.atlasState.playerPos = { q: hit.q, r: hit.r };
  revealOverworldAround(hit.q, hit.r, 2);

  if (passed) {
    store.character.transport.hasHorse = true;
    store.character.transport.mode = "horse";
    store.character.transport.parkedHorse = null;
    flashNotice(`🐎 Tamed & mounted the Wild Horse! (${d20}${fmtMod(mod)} ${stat} = ${total} vs DC 12)`, 3600);
    setTicker("🐎 Mounted a Wild Horse — terrain penalties & companion road fees suspended!");
  } else {
    flashNotice(`🐎 The Wild Horse bolted away! (${d20}${fmtMod(mod)} ${stat} = ${total} vs DC 12)`, 3200);
    setTicker("The wild horse spooked and galloped into the wilds.");
  }
  saveState();
  updateCameraTarget(false);
  syncUI();
}


// ============================================================================
// Batch 4 Helper: Location-Based BGM Zone Resolver
// ============================================================================
function getCurrentMusicZone() {
  if (combat.active || viewState.mode === "combat") return "combat";
  if (store.activeVenue === "tavern") return "tavern";
  if (viewState.mode === "explore") {
    if (viewState.submapTemplate === "village") return "town";
    return "dungeon";
  }
  return "overworld";
}


// ============================================================================
// Reactive Town Watch: Evil Alignment OR Unprovoked Attack OR Failed Theft
// ============================================================================
function isPlayerInTown() {
  return Boolean(viewState?.inDetailMap && isGuardedSettlementMap());
}

function isGuardedSettlementMap() {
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

function triggerTownGuardsHostile(reason = "unprovoked_attack", opts = {}) {
  if (!isPlayerInTown()) return false;
  const turned = makeTownGuardsHostile();
  if (!turned.length) return false;

  const reasonText = {
    evil_alignment: "⚖️ The Town Watch recognizes your wicked reputation and draws steel!",
    unprovoked_attack: "🚨 Alarm bells ring! The Town Watch rushes in to stop your unprovoked attack!",
    failed_theft: "🚨 Caught red-handed! The Town Watch charges in!"
  }[reason] || "🚨 The Town Watch turns hostile!";

  flashNotice(reasonText, 4000);
  setTicker(reasonText);

  if (reason === "unprovoked_attack") {
    adjustAlignment({ dLawChaos: 4, dGoodEvil: -6 });
  } else if (reason === "failed_theft") {
    adjustAlignment({ dLawChaos: 4, dGoodEvil: -3 });
  }

  saveState();
  syncUI();

  if (!opts.alreadyInCombat && !combat.active) {
    const watchEnemies = turned.slice(0, 2).map((g) => ({
      name: g.name || "Town Guard",
      hp: 13,
      ac: 14,
      atk: 3,
      dmg: 4,
      range: 1
    }));
    startBattle(watchEnemies, [], { surprise: false, ambushed: true }, hooks);
  }
  return true;
}

function checkTownGuardHostilityOnEntry() {
  if (!isPlayerInTown()) return;
  const al = getAlignmentInfo();
  if (al && al.goodEvil <= 33) {
    setTimeout(() => triggerTownGuardsHostile("evil_alignment"), 350);
  }
}

function detectUnprovokedTownAttack(msg) {
  if (!isPlayerInTown() || combat.active) return false;
  const txt = String(msg || "").trim();
  if (!txt || /^\[/.test(txt)) return false;
  const violent = /\b(attack|strike|stab|slash|shoot|kill|murder|punch|hit|assault|ambush)\b/i.test(txt);
  const targetNpc = Boolean(store.activeInterlocutor) || /\b(guard|villager|merchant|shopkeep|innkeep|barkeep|smith|herbalist|elder|scout|townsfolk|npc)\b/i.test(txt);
  if (violent && targetNpc) {
    triggerTownGuardsHostile("unprovoked_attack");
    return true;
  }
  return false;
}

// Exposed for future failed-theft integration (e.g. window.triggerTownGuardsHostile("failed_theft"))
if (typeof window !== "undefined") {
  window.triggerTownGuardsHostile = triggerTownGuardsHostile;
}


function handleTownGuardDefeated() {
  if (!isPlayerInTown() || !viewState.townWatchAlert) return;
  const fresh = spawnTownGuardReinforcement();
  if (fresh) {
    const msg = "🚨 Another Town Guard rushes into the square to drive you out! Flee to the green exit gate!";
    flashNotice(msg, 4200);
    setTicker(msg);
    syncUI();
  }
}


// ============================================================================
// Large 2D Alignment Modal with 10-Step History Trail (Minimal)
// ============================================================================
function renderAlignmentModalContent() {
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

function openAlignmentModal() {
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
// Overworld Zoom (Buttons + Scroll Wheel)
// ============================================================================
function setOverworldZoom(nextZoom, anchorClientX = null, anchorClientY = null) { viewState.zoom = 1; return;
  const prev = Math.max(0.45, Math.min(2.2, viewState.zoom || 1));
  const next = Math.max(0.45, Math.min(2.2, Number(nextZoom) || 1));
  if (Math.abs(next - prev) < 0.001) return;

  if (typeof canvas !== "undefined" && canvas && anchorClientX !== null && anchorClientY !== null) {
    const rect = canvas.getBoundingClientRect();
    const sx = anchorClientX - rect.left - rect.width / 2;
    const sy = anchorClientY - rect.top - rect.height / 2;
    const worldX = sx / prev + (viewState.cam.x - viewState.pan.x);
    const worldY = sy / prev + (viewState.cam.y - viewState.pan.y);
    viewState.pan.x = viewState.cam.x - (worldX - sx / next);
    viewState.pan.y = viewState.cam.y - (worldY - sy / next);
  }

  viewState.zoom = next;
  const label = document.getElementById("ow-zoom-label");
  if (label) label.textContent = `${Math.round(next * 100)}%`;
}

if (typeof document !== "undefined" && typeof canvas !== "undefined" && canvas) {
  const wrap = document.createElement("div");
  wrap.id = "ow-zoom-controls"; wrap.style.display = "none";
  wrap.style.cssText = [
    "position:fixed",
    "right:16px",
    "bottom:16px",
    "z-index:900",
    "display:flex",
    "align-items:center",
    "gap:6px",
    "background:rgba(15,23,42,0.88)",
    "border:1px solid rgba(148,163,184,0.35)",
    "border-radius:10px",
    "padding:5px 8px",
    "box-shadow:0 10px 24px rgba(0,0,0,0.4)",
    "backdrop-filter:blur(4px)"
  ].join(";");

  const mkBtn = (id, text, title, onClick) => {
    const b = document.createElement("button");
    b.id = id;
    b.type = "button";
    b.textContent = text;
    b.title = title;
    b.style.cssText = "min-width:28px;height:28px;border-radius:7px;border:1px solid rgba(148,163,184,0.3);background:rgba(30,41,59,0.95);color:#f8fafc;font-weight:700;cursor:pointer;";
    b.onclick = onClick;
    return b;
  };

  const lbl = document.createElement("span");
  lbl.id = "ow-zoom-label";
  lbl.textContent = "100%";
  lbl.style.cssText = "font-size:12px;color:#cbd5e1;min-width:42px;text-align:center;font-variant-numeric:tabular-nums;";

  wrap.appendChild(mkBtn("btn-zoom-out", "−", "Zoom Out", () => setOverworldZoom((viewState.zoom || 1) - 0.15)));
  wrap.appendChild(lbl);
  wrap.appendChild(mkBtn("btn-zoom-in", "+", "Zoom In", () => setOverworldZoom((viewState.zoom || 1) + 0.15)));
  wrap.appendChild(mkBtn("btn-zoom-reset", "Reset", "Reset Zoom (100%)", () => setOverworldZoom(1)));
  document.body.appendChild(wrap);

  const syncZoomVisibility = () => { const _z = document.getElementById("ow-zoom-controls"); if (_z) _z.style.display = "none"; return;
    wrap.style.display = viewState.mode === "overworld" ? "flex" : "none";
  };
  syncZoomVisibility();
  setInterval(syncZoomVisibility, 300);

  canvas.addEventListener("wheel", (e) => { return;
    if (viewState.mode !== "overworld") return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setOverworldZoom((viewState.zoom || 1) * factor, e.clientX, e.clientY);
  }, { passive: false });
}


// ============================================================================
// Batch 2: Backpack Drag-and-Drop Stacking (Cap 5)
// ============================================================================
function initBackpackDragMerge() {
  let dragSource = null; // { kind: "pack", idx } | { kind: "equip", key }

  const EQUIP_SLOT_LABELS = {
    armor: "Armor",
    leftHand: "Left Hand",
    rightHand: "Right Hand",
    leftRing: "Left Ring",
    rightRing: "Right Ring",
    charm1: "Charm 1",
    charm2: "Charm 2"
  };

  function canFitEquipSlot(item, slotKey) {
  /* WAND_OFFHAND_GUARD */
  if (slotKey === "leftHand" || slotKey === "rightHand") {
    const otherKey = slotKey === "leftHand" ? "rightHand" : "leftHand";
    const otherVal = store.character?.slots?.[otherKey] || "";
    const _isTwoHandLock = (s) => /\b(wand|bow|shortbow|longbow|crossbow|greatsword|battleaxe|greataxe|warhammer|halberd|claymore|maul|pike|glaive|two-handed)\b/i.test(String(s || "")); if (_isTwoHandLock(otherVal) || (otherVal && _isTwoHandLock(item))) return false;
  }
    if (!item || !slotKey) return false;
    const raw = String(item);
    const ltype = typeof inferLootType === "function" ? inferLootType(raw) : "item";
    const isCharm = /\b(charm|amulet|talisman|pendant|totem|brooch|loupe)\b/i.test(raw) || ltype === "charm";
    if (slotKey === "armor") return ltype === "armor";
    if (slotKey === "leftHand" || slotKey === "rightHand") return ltype === "weapon" || ltype === "shield";
    if (slotKey === "leftRing" || slotKey === "rightRing") return ltype === "ring";
    if (slotKey === "charm1" || slotKey === "charm2") return isCharm;
    return false;
  }

  function getDragItem(src) {
    const sl = store.character?.slots;
    if (!sl || !src) return "";
    return src.kind === "pack" ? (sl.backpack?.[src.idx] || "") : (sl[src.key] || "");
  }

  function showSlotMsg(msg) {
    const fb = document.getElementById("slot-feedback");
    if (fb) fb.textContent = msg;
    if (typeof flashNotice === "function") flashNotice(msg, 2200);
  }

  function clearDropHighlights() {
    document.querySelectorAll(".pack-drop-slot, .equip-drop-slot").forEach((el) => {
      el.style.outline = "";
      el.style.opacity = "";
    });
  }

  document.addEventListener("dragstart", (ev) => {
    const packEl = ev.target?.closest?.(".pack-drop-slot[data-pack-idx]");
    const equipEl = ev.target?.closest?.(".equip-drop-slot[data-equip-slot]");
    const slot = packEl || equipEl;
    if (!slot || slot.getAttribute("draggable") !== "true") return;
    if (packEl) {
      dragSource = { kind: "pack", idx: Number(packEl.getAttribute("data-pack-idx")) };
    } else {
      dragSource = { kind: "equip", key: equipEl.getAttribute("data-equip-slot") };
    }
    slot.style.opacity = "0.55";
    const _dragItem = getDragItem(dragSource);
    document.querySelectorAll("#loadout-modal .equip-drop-slot[data-equip-slot]").forEach((el) => {
      const k = el.getAttribute("data-equip-slot");
      if (dragSource.kind === "equip" && dragSource.key === k) return;
      let ok = canFitEquipSlot(_dragItem, k);
      if (ok && dragSource.kind === "equip") {
        const dest = store.character?.slots?.[k] || "";
        if (dest && !canFitEquipSlot(dest, dragSource.key)) ok = false;
      }
      el.classList.toggle("lo-drop-valid", ok);
      el.classList.toggle("lo-drop-invalid", !ok);
    });
    if (dragSource.kind === "equip") {
      document.querySelectorAll("#loadout-modal .pack-drop-slot[data-pack-idx]").forEach((el) => {
        const idx = Number(el.getAttribute("data-pack-idx"));
        const dest = store.character?.slots?.backpack?.[idx] || "";
        const ok = !dest || canFitEquipSlot(dest, dragSource.key);
        el.classList.toggle("lo-drop-valid", ok);
        el.classList.toggle("lo-drop-invalid", !ok);
      });
    }
    try { ev.dataTransfer.setData("text/plain", JSON.stringify(dragSource)); } catch {}
    if (ev.dataTransfer) ev.dataTransfer.effectAllowed = "move";
  });

  document.addEventListener("dragend", () => {
    dragSource = null;
    clearDropHighlights();
    document.querySelectorAll("#loadout-modal .lo-drop-valid, #loadout-modal .lo-drop-invalid").forEach((el) => {
      el.classList.remove("lo-drop-valid", "lo-drop-invalid");
    });
  });

  document.addEventListener("dragover", (ev) => {
    if (!dragSource) return;
    const packEl = ev.target?.closest?.(".pack-drop-slot[data-pack-idx]");
    const equipEl = ev.target?.closest?.(".equip-drop-slot[data-equip-slot]");
    const slot = packEl || equipEl;
    if (!slot) return;

    const item = getDragItem(dragSource);
    let valid = true;
    if (equipEl) {
      const targetKey = equipEl.getAttribute("data-equip-slot");
      valid = canFitEquipSlot(item, targetKey);
      if (valid && dragSource.kind === "equip") {
        const destItem = store.character?.slots?.[targetKey] || "";
        if (destItem && !canFitEquipSlot(destItem, dragSource.key)) valid = false;
      }
    } else if (packEl && dragSource.kind === "equip") {
      const targetIdx = Number(packEl.getAttribute("data-pack-idx"));
      const destItem = store.character?.slots?.backpack?.[targetIdx] || "";
      if (destItem && !canFitEquipSlot(destItem, dragSource.key)) valid = false;
    }

    ev.preventDefault();
    if (ev.dataTransfer) ev.dataTransfer.dropEffect = valid ? "move" : "none";
    slot.style.outline = valid ? "2px solid #eab308" : "2px solid #ef4444";
  });

  document.addEventListener("dragleave", (ev) => {
    const slot = ev.target?.closest?.(".pack-drop-slot, .equip-drop-slot");
    if (slot) slot.style.outline = "";
  });

  document.addEventListener("drop", (ev) => {
    if (!dragSource) return;
    const packEl = ev.target?.closest?.(".pack-drop-slot[data-pack-idx]");
    const equipEl = ev.target?.closest?.(".equip-drop-slot[data-equip-slot]");
    if (!packEl && !equipEl) return;
    ev.preventDefault();

    const sl = store.character?.slots;
    if (!sl || !Array.isArray(sl.backpack)) {
      dragSource = null;
      clearDropHighlights();
    document.querySelectorAll("#loadout-modal .lo-drop-valid, #loadout-modal .lo-drop-invalid").forEach((el) => {
      el.classList.remove("lo-drop-valid", "lo-drop-invalid");
    });
      return;
    }

    const src = dragSource;
    const srcItem = getDragItem(src);
    dragSource = null;
    clearDropHighlights();
    document.querySelectorAll("#loadout-modal .lo-drop-valid, #loadout-modal .lo-drop-invalid").forEach((el) => {
      el.classList.remove("lo-drop-valid", "lo-drop-invalid");
    });
    if (!srcItem) return;

    // Case 1: Drop onto an Equipment slot
    if (equipEl) {
      const targetKey = equipEl.getAttribute("data-equip-slot");
      if (src.kind === "equip" && src.key === targetKey) return;
      if (!canFitEquipSlot(srcItem, targetKey)) {
        showSlotMsg(`Cannot equip "${srcItem}" in ${EQUIP_SLOT_LABELS[targetKey] || targetKey}.`);
        return;
      }
      const prev = sl[targetKey] || "";
      if (src.kind === "pack") {
        const parsed = typeof parseStackItem === "function" ? parseStackItem(srcItem) : { base: srcItem, count: 1 };
        sl[targetKey] = parsed.base || srcItem;
        if (parsed.count > 1 && typeof formatStackItem === "function") {
          sl.backpack[src.idx] = formatStackItem(parsed.base, parsed.count - 1);
          if (prev && typeof addItemToBackpack === "function") addItemToBackpack(prev, 1);
        } else {
          sl.backpack[src.idx] = prev;
        }
      } else {
        if (prev && !canFitEquipSlot(prev, src.key)) {
          showSlotMsg(`Cannot swap "${prev}" into ${EQUIP_SLOT_LABELS[src.key] || src.key}.`);
          return;
        }
        sl[targetKey] = srcItem;
        sl[src.key] = prev;
      }
      saveState();
      syncUI();
      return;
    }

    // Case 2: Drop onto a Pack slot
    const toIdx = Number(packEl.getAttribute("data-pack-idx"));
    if (src.kind === "equip") {
      const destItem = sl.backpack[toIdx] || "";
      if (destItem && !canFitEquipSlot(destItem, src.key)) {
        showSlotMsg(`Pack slot ${toIdx + 1} holds "${destItem}", which cannot go in ${EQUIP_SLOT_LABELS[src.key] || src.key}.`);
        return;
      }
      sl.backpack[toIdx] = srcItem;
      sl[src.key] = destItem;
      saveState();
      syncUI();
      return;
    }

    // Case 3: Pack -> Pack (smart merge up to 5: e.g. 4 + 3 -> 5 & 2, with overflow spill)
    const fromIdx = src.idx;
    if (fromIdx === toIdx) return;
    const a = sl.backpack[fromIdx] || "";
    const b = sl.backpack[toIdx] || "";
    if (!a) return;

    const fallbackParse = (s) => {
      const m = String(s || "").trim().match(/^(.*?)\s+x(\d+)$/i);
      return m ? { base: m[1].trim(), count: Math.max(1, parseInt(m[2], 10) || 1) } : { base: String(s || "").trim(), count: 1 };
    };
    const fallbackFmt = (base, n) => (!base || n <= 0 ? "" : (n > 1 ? `${base} x${n}` : base));
    const parseFn = typeof parseStackItem === "function" ? parseStackItem : fallbackParse;
    const fmtFn = typeof formatStackItem === "function" ? formatStackItem : fallbackFmt;
    const canStackBase = (base) => {
      if (!base) return false;
      if (typeof isStackableItem === "function" && isStackableItem(base)) return true;
      return /\b(draught|potion|tonic|elixir|salve|bandage|rations|pelt|hide|fang|antler|venom\s*sac|prime\s*haunch|meat|medallion|iron\s*key|treasure\s*map)\b/i.test(base);
    };

    if (b) {
      const pa = parseFn(a);
      const pb = parseFn(b);
      if (pa.base && pb.base && pa.base.toLowerCase() === pb.base.toLowerCase() && canStackBase(pa.base)) {
        const CAP = typeof MAX_ITEM_STACK === "number" ? MAX_ITEM_STACK : 5;
        let remaining = pa.count;
        let destCount = pb.count;

        if (destCount < CAP) {
          const move = Math.min(CAP - destCount, remaining);
          destCount += move;
          remaining -= move;
          sl.backpack[toIdx] = fmtFn(pb.base, destCount);
        }

        // Spill any leftover into other matching non-full stacks first
        for (let i = 0; i < sl.backpack.length && remaining > 0; i++) {
          if (i === fromIdx || i === toIdx) continue;
          const cur = sl.backpack[i];
          if (!cur) continue;
          const pCur = parseFn(cur);
          if (pCur.base.toLowerCase() === pa.base.toLowerCase() && pCur.count < CAP) {
            const put = Math.min(CAP - pCur.count, remaining);
            sl.backpack[i] = fmtFn(pCur.base, pCur.count + put);
            remaining -= put;
          }
        }

        sl.backpack[fromIdx] = remaining > 0 ? fmtFn(pa.base, remaining) : "";
        if (typeof showSlotMsg === "function") {
          showSlotMsg(`Stacked ${pa.base} (${destCount}/${CAP} in Pack ${toIdx + 1}).`);
        }
        saveState();
        syncUI();
        return;
      }
    }

    sl.backpack[toIdx] = a;
    sl.backpack[fromIdx] = b;
    saveState();
    syncUI();
  });
}
initBackpackDragMerge();


// ============================================================================
// Batch 4: Overworld Auto-Walk Wayfinding Controller
// ============================================================================
let _autoWalkTimer = null;

function cancelOverworldAutoWalk(msg = "") {
  if (_autoWalkTimer) {
    clearTimeout(_autoWalkTimer);
    _autoWalkTimer = null;
  }
  viewState.autoWalkActive = false;
  viewState.autoWalkPath = [];
  if (msg) setTicker(msg);
}


// ============================================================================
// Overworld / Underworld Fade Transition
// ============================================================================
let _mapFadeBusy = false;
let _mapFadeTimer = null;


function startOverworldBattleWithFade(enemies, allies, opts, hooks) {
  void runMapFadeTransition(() => {
    startBattle(enemies, allies, opts, hooks);
    viewState.pan = { x: 0, y: 0 };
    updateCameraTarget(true);
    syncUI();
  });
}

function ensureMapFadeOverlay() {
  let el = document.getElementById("map-fade-overlay");
  if (!el) {
    el = document.createElement("div");
    el.id = "map-fade-overlay";
    el.style.cssText = [
      "position:fixed",
      "inset:0",
      "background:#05070a",
      "opacity:0",
      "pointer-events:none",
      "transition:opacity 180ms ease-in",
      "z-index:9990"
    ].join(";");
    document.body.appendChild(el);
  }
  return el;
}

async function runMapFadeTransition(swapFn) {
  if (_mapFadeBusy) {
    swapFn?.();
    return;
  }
  _mapFadeBusy = true;
  if (_mapFadeTimer) {
    clearTimeout(_mapFadeTimer);
    _mapFadeTimer = null;
  }
  const el = ensureMapFadeOverlay();
  try {
    el.style.transition = "opacity 340ms ease-in";
    el.style.opacity = "1";
    await new Promise((r) => { _mapFadeTimer = setTimeout(r, 350); });
    swapFn?.();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  } finally {
    el.style.transition = "opacity 520ms ease-out";
    el.style.opacity = "0";
    _mapFadeTimer = setTimeout(() => {
      _mapFadeBusy = false;
      _mapFadeTimer = null;
    }, 540);
  }
}

function startOverworldAutoWalk(targetHex) {
  if (viewState.mode !== "overworld" || combat.active || store.encounterLocked) return;
  const start = store.atlasState?.playerPos || { q: 0, r: 0 };
  const path = findOverworldPath(start, targetHex, 26);
  if (!path.length) {
    flashNotice("No clear path to that hex (too far or blocked).", 2200);
    return;
  }
  cancelOverworldAutoWalk();
  viewState.autoWalkActive = true;
  viewState.autoWalkPath = path;
  viewState.pan = { x: 0, y: 0 };
  updateCameraTarget(true);
  setTicker(`🚶 Auto-walking (${path.length} hexes) — click map to stop.`);

  const walkStep = () => {
    if (!viewState.autoWalkActive || viewState.mode !== "overworld" || combat.active || store.encounterLocked) {
      cancelOverworldAutoWalk();
      return;
    }
    const lockLeft = (viewState.stepMotion?.lockUntil || 0) - Date.now();
    if (lockLeft > 0) {
      _autoWalkTimer = setTimeout(walkStep, lockLeft + 40);
      return;
    }
    const next = viewState.autoWalkPath[0];
    if (!next) {
      cancelOverworldAutoWalk("Arrived at destination.");
      return;
    }
    const before = store.atlasState?.playerPos || { q: 0, r: 0 };
    stepOverworldTo(next);
    if (!viewState.autoWalkActive || viewState.mode !== "overworld" || combat.active || store.encounterLocked) {
      cancelOverworldAutoWalk();
      return;
    }
    const after = store.atlasState?.playerPos || { q: 0, r: 0 };
    if (after.q === next.q && after.r === next.r) {
      viewState.autoWalkPath.shift();
    } else if (after.q === before.q && after.r === before.r) {
      // Blocked or interrupted (e.g. wild horse prompt) — stop cleanly
      cancelOverworldAutoWalk();
      return;
    }
    if (viewState.autoWalkPath.length === 0) {
      cancelOverworldAutoWalk();
      return;
    }
    const nextWait = Math.max(230, ((viewState.stepMotion?.lockUntil || 0) - Date.now()) + 40);
    _autoWalkTimer = setTimeout(walkStep, nextWait);
  };
  _autoWalkTimer = setTimeout(walkStep, 80);
}


// ============================================================================
// Batch 5A: Consumable Cave Illumination & Lightweight Bump-to-Roll Stashes
// ============================================================================
function lightDelveTorch(preferredIdx = null) {
  const pack = store.character?.slots?.backpack;
  if (!Array.isArray(pack)) return;
  const idx = typeof preferredIdx === "number" && preferredIdx >= 0
    ? preferredIdx
    : pack.findIndex((it) => /\btorch\b/i.test(String(it || "")));
  if (idx === -1) {
    flashNotice("You don't have a Torch in your pack.", 2200);
    return;
  }
  pack[idx] = "";
  saveState();
  viewState.delveLit = true;
  revealDetailAroundPlayer();
  persistSubmap();
  const modal = document.getElementById("loadout-modal") || document.getElementById("loadout-modal-backdrop");
  if (modal) modal.classList.add("hidden");
  flashNotice("🔥 Torch lit and consumed — your torch slot is now open.", 2800);
  syncUI();
}

async function resolveCaveStashRoll(poi) {
  if (!poi || poi.looted) return;
  const c = store.character;
  if (!c) return;

  // Assign a persistent lock tier & DC scaled by depth / character level
  if (typeof poi.lockDc !== "number") {
    const depth = Math.max(1, Number(viewState.submapLevel) || 1);
    const lv = Math.max(1, Number(c.level) || 1);
    const roll = Math.random() + (depth - 1) * 0.22 + (lv >= 5 ? 0.15 : 0);
    if (roll < 0.45)      { poi.lockTier = "Simple";     poi.lockDc = 10; }
    else if (roll < 0.80) { poi.lockTier = "Sturdy";     poi.lockDc = 13; }
    else if (roll < 1.08) { poi.lockTier = "Reinforced"; poi.lockDc = 16; }
    else                  { poi.lockTier = "Masterwork"; poi.lockDc = 19; }
    if (typeof persistSubmap === "function") persistSubmap();
  }

  // If already jammed on a Nat 1, lock is permanently ruined
  if (poi.lockJammed) {
    if ((c.tallowOil || 0) > 0) {
      c.tallowOil -= 1;
      poi.lockJammed = false;
      if (typeof persistSubmap === "function") persistSubmap();
      saveState();
      syncUI();
      flashNotice(`🛢️ Tallow Oil freed ${poi.name}'s jammed lock! Bump again to pick it.`, 3000);
      return;
    }
    flashNotice(`🔒 ${poi.name}'s ${poi.lockTier} lock is jammed shut (craft Tallow Oil in Camp to free it).`, 2800);
    return;
  }

  // If a prior pick failed, bumping again attempts a noisy Force Open (STR)
  if (poi.lockFailed) {
    const strMod = getMod(getEffectiveStat("STR"));
    const d20 = Math.floor(Math.random() * 20) + 1;
    const total = d20 + strMod;
    const forceDc = poi.lockDc + 1;
    if (typeof animateOverlayD20 === "function") {
      await animateOverlayD20(d20, "STR", strMod, total, forceDc);
    }
    poi.looted = true;
    if (Array.isArray(viewState.pois)) viewState.pois = viewState.pois.filter((p) => p && p.id !== poi.id);
    if (typeof persistSubmap === "function") persistSubmap();

    if (total >= forceDc || d20 === 20) {
      const coin = 25 + Math.floor(Math.random() * 65);
      setCopper(getCopper() + coin);
      flashNotice(`💥 Forced ${poi.name} open! Recovered ${fmtCoinsShort(coin)} (no lockpick practice).`, 3200);
      setTicker(`Forced ${poi.name}: +${fmtCoinsShort(coin)}.`);
    } else {
      (viewState.pois || []).forEach((p) => { if (p && p.kind === "enemy") p.aggro = true; });
      flashNotice(`💥 The lock splintered and echoed through the chamber — nearby foes heard you!`, 3400);
      setTicker(`Failed to force ${poi.name} (${total} vs DC ${forceDc}) — foes alerted!`);
    }
    saveState();
    syncUI();
    return;
  }

  // Lockpicking Check: d20 + DEX mod + (Lockpicking Rank * 2) vs Lock DC
  const lp = getLockpickInfo(c);
  const dexMod = getMod(getEffectiveStat("DEX"));
  const tallowBonus = (c.tallowOil || 0) > 0 ? 2 : 0;
  if (tallowBonus > 0) c.tallowOil -= 1;
  const totalMod = dexMod + lp.bonus + tallowBonus;
  const d20 = Math.floor(Math.random() * 20) + 1;
  const total = d20 + totalMod;
  const dc = poi.lockDc;

  if (typeof animateOverlayD20 === "function") {
    await animateOverlayD20(d20, `LOCK (${lp.title})`, totalMod, total, dc);
  }

  const offerItem = (itemName, itemType = "general") => {
    if (!itemName) return;
    if (typeof queueLootOffer === "function") queueLootOffer(itemName, itemType);
    else if (!store.pendingLoot) store.pendingLoot = { name: itemName, type: itemType };
    else {
      if (!Array.isArray(store.pendingLootQueue)) store.pendingLootQueue = [];
      store.pendingLootQueue.push({ name: itemName, type: itemType });
    }
  };

  if (d20 === 20) {
    poi.looted = true;
    if (Array.isArray(viewState.pois)) viewState.pois = viewState.pois.filter((p) => p && p.id !== poi.id);
    if (typeof persistSubmap === "function") persistSubmap();

    const bonusCoin = 200 + dc * 12 + Math.floor(Math.random() * 180);
    setCopper(getCopper() + bonusCoin);
    const specials = [
      { name: "Treasure Map", type: "general" },
      { name: "Healing Draught", type: "general" },
      { name: "Silvered Dagger [+1 DEX]", type: "weapon" },
      { name: "Warded Ring [+1 CON]", type: "ring" }
    ];
    const pick = specials[Math.floor(Math.random() * specials.length)];
    offerItem(pick.name, pick.type);

    const prac = grantLockpickPractice(2, c);
    if (typeof playHealChime === "function") playHealChime();
    const rankMsg = prac.rankedUp ? ` · Lockpicking Rank ${prac.info.rank} (${prac.info.title})!` : "";
    const msg = `✨ NAT 20! Picked ${poi.lockTier} lock on ${poi.name}: +${fmtCoinsShort(bonusCoin)} + ${pick.name}${rankMsg}`;
    recordLocalDrawerEvent(
      `Pick the ${poi.lockTier} lock on ${poi.name}.`,
      `Natural 20! You pop the ${poi.lockTier} lock on ${poi.name} cleanly, finding ${fmtCoinsShort(bonusCoin)} and ${pick.name}.${rankMsg}`
    );
    flashNotice(msg, 4200);
    setTicker(msg);
    if (typeof setDrawerOpen === "function") setDrawerOpen(true);
  } else if (d20 === 1) {
    poi.lockJammed = true;
    if (typeof persistSubmap === "function") persistSubmap();
    const dmgRes = applyPlayerDamageWithSoak(3);
    (viewState.pois || []).forEach((p) => { if (p && p.kind === "enemy") p.aggro = true; });
    const msg = `💀 NAT 1! Snare trap sprung on ${poi.name} (-${dmgRes.overflow} HP), lock jammed & foes alerted!`;
    flashNotice(msg, 3800);
    setTicker(msg);
  } else if (total >= dc) {
    poi.looted = true;
    if (Array.isArray(viewState.pois)) viewState.pois = viewState.pois.filter((p) => p && p.id !== poi.id);
    if (typeof persistSubmap === "function") persistSubmap();

    const coin = 40 + dc * 5 + Math.floor(Math.random() * 80);
    setCopper(getCopper() + coin);
    const hasTorchNow = (c.slots?.backpack || []).some((it) => /\btorch(es)?\b/i.test(String(it || "")));
    const std = hasTorchNow
      ? ["Healing Salve", "Healing Draught", "Medallion"]
      : ["Torch", "Torch", "Torch", "Healing Salve", "Healing Draught", "Medallion"];
    const pick = Math.random() < 0.65 ? std[Math.floor(Math.random() * std.length)] : "";
    if (pick) offerItem(pick, "general");

    const prac = grantLockpickPractice(1, c);
    const rankMsg = prac.rankedUp ? ` · Lockpicking Rank ${prac.info.rank} (${prac.info.title})!` : "";
    const msg = `🔓 Picked ${poi.lockTier} lock (DC ${dc}) on ${poi.name}: +${fmtCoinsShort(coin)}${pick ? ` + ${pick}` : ""}${rankMsg}`;
    recordLocalDrawerEvent(
      `Pick the ${poi.lockTier} lock on ${poi.name}.`,
      `You pick the ${poi.lockTier} lock on ${poi.name} (rolled ${total} vs DC ${dc}) and recover ${fmtCoinsShort(coin)}${pick ? ` plus ${pick}` : ""}.${rankMsg}`
    );
    flashNotice(msg, 3400);
    setTicker(msg);
    if (pick && typeof setDrawerOpen === "function") setDrawerOpen(true);
  } else {
    poi.lockFailed = true;
    if (typeof persistSubmap === "function") persistSubmap();
    const msg = `🔒 ${poi.lockTier} lock held (${total} vs DC ${dc}). Bump again to Force Open (STR).`;
    flashNotice(msg, 3200);
    setTicker(msg);
  }
  saveState();
  syncUI();
}

document.addEventListener("click", (ev) => {
  const btn = ev.target?.closest?.("[data-use-torch]");
  if (!btn) return;
  lightDelveTorch(Number(btn.getAttribute("data-use-torch")));
});


// ============================================================================
// Batch 5B: Sacred Site Enchant/Degrade, Ruin Mundane Inspect, Abbey Rites
// ============================================================================
function _temperEquippedGear(delta) {
  const sl = store.character?.slots;
  if (!sl) return null;
  const candidates = ["rightHand", "leftHand", "armor"].filter((k) => sl[k] && String(sl[k]).trim());
  if (!candidates.length) return null;
  const key = candidates[Math.floor(Math.random() * candidates.length)];
  const raw = String(sl[key]);
  const m = raw.match(/^(.*?)\s*([+-]\d+)\s*$/);
  const baseName = m ? m[1].trim() : raw.trim();
  const curBonus = m ? parseInt(m[2], 10) : 0;
  const nextBonus = Math.max(-2, Math.min(3, curBonus + delta));
  if (nextBonus === 0) sl[key] = baseName;
  else sl[key] = `${baseName} ${nextBonus >= 0 ? "+" : ""}${nextBonus}`;
  return { key, name: sl[key], delta };
}

async function resolveSacredRiteRoll(poi) {
  const d20 = Math.floor(Math.random() * 20) + 1;
  await animateOverlayD20(d20, "WIS", 0, d20, 12);
  recordWorldDelta("sacredStates", viewState.submapKey, d20 === 20 ? "blessed" : (d20 === 1 ? "cursed" : "visited"));
  if (d20 === 20) {
    const res = _temperEquippedGear(1);
    playHealChime();
    flashNotice(res ? `✨ Sacred Boon! ${res.name} tempered (+1).` : "✨ Sacred Boon! Your spirit feels warded.", 3800);
  } else if (d20 === 1) {
    const res = _temperEquippedGear(-1);
    recordWorldDelta("hostileTowns", viewState.submapTitle || "Sacred Site");
    flashNotice(res ? `💀 Rite Backfired! ${res.name} degraded (-1).` : "💀 Rite Backfired! A cold curse lingers.", 3800);
  } else {
    flashNotice(`🕯️ The sanctum remains quiet (rolled ${d20}). No physical relics here.`, 2600);
  }
  saveState();
  syncUI();
}

async function resolveRuinInspectRoll(poi) {
  const d20 = Math.floor(Math.random() * 20) + 1;
  await animateOverlayD20(d20, "WIS", 0, d20, 11);
  viewState.pois = (viewState.pois || []).filter((p) => p && p.id !== poi.id);
  recordWorldDelta("openedChests", `${viewState.submapKey}:${poi.id}`);
  persistSubmap();
  if (d20 >= 11) {
    const coin = 30 + Math.floor(Math.random() * 80);
    setCopper(getCopper() + coin);
    const mundane = ["Treasure Map", "Steel Dagger", "Rusted Buckler", "Faded Parchment"];
    const pick = mundane[Math.floor(Math.random() * mundane.length)];
    queueLootOffer(pick);
    setTicker(`⚰️ ${poi.name}: +${fmtCoinsShort(coin)} collected. Choose what to do with ${pick}.`);
  } else {
    flashNotice(`⚰️ ${poi.name} yields only dust and splintered bone.`, 2400);
  }
  saveState();
  syncUI();
}

async function resolveAbbeyRite(poi) {
  const d20 = Math.floor(Math.random() * 20) + 1;
  await animateOverlayD20(d20, "CHA", 0, d20, 12);
  if (d20 >= 12) {
    store.character.hp = store.character.maxHp;
    if (Math.random() < 0.35) queueLootOffer("Medallion");
    playHealChime();
    flashNotice("🕯️ The cloister grants a severe blessing — HP restored.", 3000);
  } else if (d20 === 1) {
    applyPlayerDamageWithSoak(2);
    flashNotice("🕯️ The cultists turn cold — a lingering curse stings (-2 HP).", 3000);
  } else {
    flashNotice("🕯️ The cloister watches you in silence.", 2200);
  }
  saveState();
  syncUI();
}


// ============================================================================
// Full-World Reference Map (Biome Colors + Revealed Hexes Only, No Landmarks)
// ============================================================================
function initWorldOverviewMap() {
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

// ============================================================================
// Integrated Post-Battle "Loot the Dead" Panel (inside #loot-offer)
// ============================================================================
function renderPendingVictoryLoot() {
  store.pendingVictoryLoot = null;
  const _oldBtn = document.getElementById("ew-loot-dead-btn");
  if (_oldBtn) _oldBtn.remove();
  return false;

  const lootEl = $("loot-offer");
  if (!lootEl) return false;
  const pending = store.pendingVictoryLoot;
  if (!pending || !Array.isArray(pending.slain)) return false;

  const count = pending.slain.length;
  const label = count <= 1 ? "💰 Loot the Fallen" : `💰 Loot the Dead (${count})`;
  lootEl.className = "panel-box";
  lootEl.style.display = "";
  lootEl.innerHTML = `
    <div class="panel-head"><span>Battle Won</span></div>
    <div class="loot-btn-list">
      <button type="button" id="ew-loot-dead-btn" class="loot-opt-btn"><span>${label}</span><span class="loot-slot-note">Instant</span></button>
    </div>
  `;
  const btn = document.getElementById("ew-loot-dead-btn");
  if (btn && !btn.dataset.bound) {
    btn.dataset.bound = "1";
    btn.addEventListener("click", () => {
      const slain = Array.isArray(store.pendingVictoryLoot?.slain) ? store.pendingVictoryLoot.slain : [];
      store.pendingVictoryLoot = null;
      lootEl.className = "hidden";
      lootEl.innerHTML = "";
      try {
        const res = typeof rollVictoryLoot === "function"
          ? rollVictoryLoot(slain)
          : { added: [], totalCoins: 0, fullSkipped: [] };
        window.dispatchEvent(new CustomEvent("elderwild-combat-loot", { detail: { unitName: "fallen foes", ...res } }));
        if (typeof syncUI === "function") syncUI();
        if (typeof saveState === "function") saveState();
      } catch (err) {
        console.warn("Instant loot error:", err);
      }
    });
  }
  return true;
}

if (typeof document !== "undefined" && !window.__ewQaLootObserver) {
  window.__ewQaLootObserver = true;
  const obs = new MutationObserver(() => {
    if (store.pendingVictoryLoot && !document.getElementById("ew-loot-dead-btn")) {
      renderPendingVictoryLoot();
    }
    if (typeof stripDuplicateLootActions === "function") {
      stripDuplicateLootActions();
    }
  });
  const target = document.getElementById("quick-actions");
  if (target) obs.observe(target, { childList: true });
}

if (typeof window !== "undefined" && !window.__ewInstantLootBound) {
  window.__ewInstantLootBound = true;
  window.addEventListener("elderwild-ready-to-loot", (ev) => {
  store._areaSearchedThisFight = false;
  store._pocketSearched = false;
  store._lastVictoryLootedAt = Date.now();
  const slain = Array.isArray(ev.detail?.slain) ? ev.detail.slain : [];
  const allyNote = String(ev.detail?.allyNote || "").trim();
  store.pendingVictoryLoot = null;
  try {
    const res = typeof rollVictoryLoot === "function"
      ? rollVictoryLoot(slain)
      : { added: [], totalCoins: 0, fullSkipped: [] };
    // Exactly one clean Search action (no duplicate "Loot the fallen" buttons)
    store.quickActions = [
      { label: "Search the surrounding area", stat: "WIS", dc: 11, gear: "NONE" }
    ];
    store._suppressPostBattleText = true;
    window.dispatchEvent(new CustomEvent("elderwild-combat-loot", { detail: { unitName: "fallen foes", ...res } }));
    if (typeof setDrawerOpen === "function") setDrawerOpen(true);
    saveState();
    syncUI();
    const latestEl = document.getElementById("latest-exchange");
    if (latestEl) {
      latestEl.innerHTML = "";
      latestEl.classList.add("hidden");
    }
  } catch (err) {
    console.warn("Victory loot error:", err);
  }
});
}

function stripDuplicateLootActions() {
  if (!store._lastVictoryLootedAt) return;
  // Active for 5 minutes after instant loot (cleared on next battle/hex move)
  if (Date.now() - store._lastVictoryLootedAt > 5 * 60 * 1000) return;
  const qaEl = $("quick-actions");
  if (!qaEl) return;
  qaEl.querySelectorAll("button.qa-btn").forEach((b) => {
    if (b.id === "ew-loot-dead-btn") return;
    const txt = (b.textContent || "").toLowerCase();
    if (/\b(search|loot|rifle|rummage|salvage)\b.*\b(fallen|dead|bod(y|ies)|corpse|beast|foe|enemy|pack|hound)\b/.test(txt)
        || /\bloot the\b/.test(txt)) {
      b.remove();
    }
  });
}

// Hide unused AMBUSH indicator pill in the top bar
if (typeof document !== "undefined" && !document.getElementById("ew-hide-ambush-style")) {
  const st = document.createElement("style");
  st.id = "ew-hide-ambush-style";
  st.textContent = `.ambush-badge, .ambush-pill, [data-badge="ambush"], .hud-ambush { display: none !important; }`;
  document.head.appendChild(st);
}


function buildStoryRecapParagraphs() {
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

function openNoticeboardModal() {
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

function closeNoticeboardModal() {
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


// ============================================================================
// Chapter Gate Checklist HUD, Contact NPC Reveal & Building Lair Pointer
// ============================================================================
if (typeof window !== "undefined" && !window.__ewChapterGateBound) {
  window.__ewChapterGateBound = true;

  window.getChapterGatePointer = function () {
    const g = store.chapterGate;
    if (!g || g.stage === "cleared" || g.stage === "checklist") return null;
    if (g.stage === "report_to_npc" || g.stage === "ready_to_turn_in") {
      return { q: g.turnInQ ?? 0, r: g.turnInR ?? 0, name: g.contactNpc || g.turnInNpc, mode: "turn_in" };
    }
    if (g.stage === "boss_active" && typeof g.targetQ === "number" && typeof g.targetR === "number") {
      return { q: g.targetQ, r: g.targetR, name: g.lairName || g.bossName, mode: "target" };
    }
    return null;
  };

  window.unlockChapterBossLair = function (silent = false) {
    const g = ensureChapterGate();
    const origin = { q: 0, r: 0 };
    const spawned = spawnHiddenLandmarkAt(
      origin,
      g.lairDir || "SE",
      g.lairDist || 12,
      g.lairName || `Chapter ${g.chapter} Hold`,
      g.lairKind || "ruin"
    );
    if (spawned) {
      g.lairId = spawned.id;
      g.targetQ = spawned.q;
      g.targetR = spawned.r;
    } else {
      g.targetQ = 10;
      g.targetR = -5;
    }
    g.stage = "boss_active";
    g.status = "boss_active";

    // Auto-pin the boss lair on the overworld compass via store.leads
    if (!Array.isArray(store.leads)) store.leads = [];
    store.leads.forEach((l) => { if (l && typeof l === "object") l.tracked = false; });
    const leadId = `ch_gate_lair_${g.chapter}`;
    const pos = store.atlasState?.playerPos || origin;
    const bearing = typeof compassBearing === "function" ? compassBearing(pos, { q: g.targetQ, r: g.targetR }) : (g.lairDir || "SE");
    const dist = typeof axialDist === "function" ? axialDist(pos, { q: g.targetQ, r: g.targetR }) : (g.lairDist || 12);
    store.leads = store.leads.filter((l) => l && l.id !== leadId);
    store.leads.unshift({
      id: leadId,
      kind: "contract",
      isMainQuest: true,
      chapterGate: g.chapter,
      status: "active",
      tracked: true,
      text: `Ch. ${g.chapter}: ${g.title} — Slay ${g.bossName} at ${g.lairName}`,
      targetQ: g.targetQ,
      targetR: g.targetR,
      targetName: g.lairName,
      turnInName: g.turnInNpc || g.contactNpc || "Aldervale",
      turnInQ: typeof g.turnInQ === "number" ? g.turnInQ : 0,
      turnInR: typeof g.turnInR === "number" ? g.turnInR : 0,
      rewardCopper: Number(g.rewardCopper || 600),
      rewardXP: Number(g.rewardXP || 50),
      dir: bearing,
      dist
    });
    saveState();

    if (!silent) {
      const msg = String(g.briefing || "")
        .replace(/\{bearing\}/g, bearing)
        .replace(/\{dist\}/g, String(dist));
      if (Array.isArray(store.history)) {
        store.history.push(`Player: Speak to ${g.contactNpc} about Chapter ${g.chapter}.`);
        store.history.push(`DM: ${g.contactNpc}: "${msg}"`);
      }
      setDrawerOpen(true);
      if (typeof renderDrawer === "function") renderDrawer("", false);
      if (typeof speakDM === "function" && msg) speakDM(msg);
      flashNotice(`🗺️ ${g.lairName} revealed (${bearing} · ${dist}h)! Enter it to defeat ${g.bossName}.`, 4500);
      setTicker(`🗺️ Boss lair revealed: ${g.lairName} (${bearing} · ${dist}h)`);
    }
    if (typeof syncUI === "function") syncUI();
    return g;
  };

  window.handleChapterGateNpcTalk = function (poiName) {
    const g = ensureChapterGate();
    const target = String(g.contactNpc || "").toLowerCase();
    const spoke = String(poiName || "").toLowerCase();
    if (!target || !spoke) return false;
    const matches = spoke.includes(target) || target.includes(spoke);
    if (!matches) return false;

    if (g.stage === "report_to_npc") {
      window.unlockChapterBossLair(false);
      return true;
    }
    if (g.stage === "boss_active") {
      if (typeof g.targetQ !== "number" || typeof g.targetR !== "number") {
        window.unlockChapterBossLair(false);
        return true;
      }
      const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
      const dest = { q: g.targetQ, r: g.targetR };
      const bearing = typeof compassBearing === "function" ? compassBearing(pos, dest) : (g.lairDir || "SE");
      const dist = typeof axialDist === "function" ? axialDist(pos, dest) : (g.lairDist || 11);
      const msg = `${g.contactNpc}: "Head ${bearing}, roughly ${dist} hexes out, to ${g.lairName}. Put down ${g.bossName} inside and bring back the ${g.targetItem}."`;
      if (typeof pushLocalDmLine === "function") pushLocalDmLine(msg);
      else if (Array.isArray(store.history)) store.history.push(`DM: ${msg}`);
      setDrawerOpen(true);
      if (typeof renderDrawer === "function") renderDrawer("", false);
      setTicker(`🗺️ ${g.lairName} (${bearing} · ${dist}h)`);
      return true;
    }
    if (g.stage === "ready_to_turn_in") {
      const res = turnInChapterGate();
      if (res.ok) {
        if (Array.isArray(store.history)) {
          store.history.push(`Player: Deliver ${g.targetItem} to ${g.contactNpc}.`);
          store.history.push(`DM: ${g.contactNpc}: "Well done! ${res.msg}"`);
        }
        setDrawerOpen(true);
        if (typeof renderDrawer === "function") renderDrawer("", false);
        if (typeof speakDM === "function") speakDM(`Well done! ${res.msg}`);
        flashNotice(`🏆 ${res.msg}`, 4200);
        setTicker(res.msg);
        if (typeof syncUI === "function") syncUI();
        return true;
      }
    }
    return false;
  };

  window.__bypassChapterGate = function () {
    const g = bypassChapterGate("Playtest / DM step bypass");
    flashNotice(`⚠️ Gate advanced → Stage: ${g.stage}`, 2800);
    renderChapterGateBanner();
    if (typeof syncUI === "function") syncUI();
  };

  function renderChapterGateBanner() {
    const g = evaluateChapterGateProgress();
    let bar = document.getElementById("chapter-gate-bar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "chapter-gate-bar";
      document.body.appendChild(bar);
    }

    const prevDet = bar.querySelector("details");
    const wasOpen = prevDet ? prevDet.open : false;
    const pos = store.atlasState?.playerPos || { q: 0, r: 0 };

    let pillText = "";
    let pillCls = "cg-pill";
    let bodyHtml = "";
    let footerHtml = `<div style="margin-top:6px;display:flex;justify-content:flex-end;"><button type="button" class="mini-btn" data-gate-bypass="1" style="opacity:0.65;font-size:11px;" title="Advance one stage (playtest)">Skip Stage</button></div>`;

    if (g.stage === "checklist") {
      const list = g.checklist || [];
      const doneN = list.filter((c) => c.done).length;
      pillText = `${doneN}/${list.length}`;
      bodyHtml = list.map((c) => {
        const mark = c.done ? "✅" : "○";
        const prog = c.target > 1 ? ` (${c.progress}/${c.target})` : "";
        const sty = c.done ? "text-decoration:line-through;opacity:0.55;" : "";
        return `<div style="margin-top:4px;${sty}">${mark} ${esc(c.label)}${prog}</div>`;
      }).join("");
    } else if (g.stage === "report_to_npc") {
      pillText = "Speak to Contact";
      pillCls = "cg-pill ready";
      bodyHtml = `<div style="margin-top:5px;color:#fde047;">Speak to <strong>${esc(g.contactNpc)}</strong> in Aldervale to reveal the boss's lair.</div>`;
    } else if (g.stage === "boss_active") {
      const dest = { q: g.targetQ ?? 0, r: g.targetR ?? 0 };
      const dist = typeof axialDist === "function" ? axialDist(pos, dest) : 0;
      const bearing = typeof compassBearing === "function" ? compassBearing(pos, dest) : "";
      pillText = `${bearing} · ${typeof fmtMiles === "function" ? fmtMiles(dist) : `${dist}h`}`;
      bodyHtml = `<div style="margin-top:5px;">Enter <strong>${esc(g.lairName)}</strong> &amp; defeat <strong>${esc(g.bossName)}</strong> for <em>${esc(g.targetItem)}</em>.</div>`;
    } else if (g.stage === "ready_to_turn_in") {
      pillText = "Ready";
      pillCls = "cg-pill ready";
      bodyHtml = `<div style="margin-top:5px;color:#86efac;">Return <strong>${esc(g.targetItem)}</strong> to <strong>${esc(g.contactNpc)}</strong> in Aldervale.</div>`;
      footerHtml = `<div style="margin-top:6px;"><button type="button" class="mini-btn" data-gate-turnin="1" style="background:#eab308;color:#111;font-weight:800;width:100%;">Turn In Chapter ${g.chapter}</button></div>`;
    } else {
      pillText = "Cleared";
      pillCls = "cg-pill ready";
      bodyHtml = `<div style="margin-top:5px;color:#86efac;">All main story chapters cleared.</div>`;
      footerHtml = "";
    }

    const sig = `${g.chapter}|${g.stage}|${pillText}|${bodyHtml}`;
    if (bar.dataset.cgSig === sig) return;
    bar.dataset.cgSig = sig;

    const autoOpen = wasOpen || g.stage === "report_to_npc" || g.stage === "ready_to_turn_in";
    bar.innerHTML = `
      <details${autoOpen ? " open" : ""}>
        <summary>
          <span style="font-weight:700;color:#fef3c7;">Ch. ${g.chapter} · ${esc(g.title)}</span>
          <span style="display:flex;align-items:center;gap:6px;">
            <span class="${pillCls}">${esc(pillText)}</span>
            <span style="opacity:0.55;font-size:10px;">▾</span>
          </span>
        </summary>
        <div class="cg-body">
          ${bodyHtml}
          ${footerHtml}
        </div>
      </details>
    `;
  }

  window.addEventListener("elderwild-checklist-complete", (ev) => {
    const g = ev.detail?.gate || store.chapterGate;
    if (g) {
      flashNotice(`📜 Ch. ${g.chapter} checklist complete! Speak to ${g.contactNpc} in Aldervale.`, 4200);
      setTicker(`Checklist done! Speak to ${g.contactNpc} in Aldervale.`);
    }
    renderChapterGateBanner();
  });

  window.addEventListener("elderwild-gate-ready", (ev) => {
    const g = ev.detail?.gate || store.chapterGate;
    if (g) {
      flashNotice(`☠️ ${g.bossName} defeated! Recovered ${g.targetItem} — return to ${g.contactNpc}.`, 4400);
      setTicker(`Return ${g.targetItem} to ${g.contactNpc} in Aldervale.`);
    }
    if (typeof window.syncChapterGateFormalQuest === "function") window.syncChapterGateFormalQuest();
    renderChapterGateBanner();
    if (typeof syncUI === "function") syncUI();
  });

  document.addEventListener("click", (ev) => {
    const t = ev.target?.closest ? ev.target : null;
    if (!t) return;
    if (t.closest("[data-gate-turnin]")) {
      const res = turnInChapterGate();
      flashNotice(res.msg, 3800);
      renderChapterGateBanner();
      if (typeof syncUI === "function") syncUI();
    } else if (t.closest("[data-gate-bypass]")) {
      window.__bypassChapterGate();
    }
  });

  setInterval(() => {
    if (document.getElementById("story-drawer")) renderChapterGateBanner();
  }, 1100);
}


// ============================================================================
// ============================================================================
if (typeof window !== "undefined" && !window.__ewElaborateBound) {
  window.__ewElaborateBound = true;

  function renderElaborateButton() {
    const latestEl = document.getElementById("latest-exchange");
    if (!latestEl) return;
    let btn = document.getElementById("btn-dm-elaborate");
    if (store.lastReplyWasCanned && store.lastCannedPrompt) {
      if (!btn) {
        btn = document.createElement("button");
        btn.id = "btn-dm-elaborate";
        btn.type = "button";
        btn.className = "mini-btn";
        btn.dataset.dmElaborate = "1";
        btn.style.cssText = "margin-top:6px;background:#1e293b;border:1px solid #475569;color:#e2e8f0;font-size:11px;cursor:pointer;";
        latestEl.appendChild(btn);
      }
    } else if (btn) {
      btn.remove();
    }
  }

  document.addEventListener("click", (ev) => {
    const el = ev.target?.closest ? ev.target.closest("[data-dm-elaborate]") : null;
    if (!el || !store.lastCannedPrompt) return;
    const prompt = store.lastCannedPrompt;
    store.lastReplyWasCanned = false;
    el.remove();
    window.__ewForceLLMNext = true;
    sendTurn(prompt, hooks);
  });

  setInterval(() => {
    if (document.getElementById("latest-exchange")) renderElaborateButton();
  }, 500);
}


// ============================================================================
// Adjacent NPC Right-Click Context Menu & Pickpocket System
// ============================================================================
if (typeof window !== "undefined" && !window.__ewNpcContextMenuBound) {
  window.__ewNpcContextMenuBound = true;

  function nudgeCharacterAlignment(dGoodEvil, dLawChaos, reason) {
    try {
      const c = store.character;
      if (!c) return;
      if (!c.alignment || typeof c.alignment !== "object") {
        c.alignment = { lawChaos: 50, goodEvil: 50, history: [{ lawChaos: 50, goodEvil: 50 }] };
      }
      const clamp = (v) => Math.max(1, Math.min(100, Math.round(v)));
      c.alignment.goodEvil = clamp((Number(c.alignment.goodEvil) || 50) + dGoodEvil);
      c.alignment.lawChaos = clamp((Number(c.alignment.lawChaos) || 50) + dLawChaos);
      if (!Array.isArray(c.alignment.history)) c.alignment.history = [];
      c.alignment.history.push({ lawChaos: c.alignment.lawChaos, goodEvil: c.alignment.goodEvil, reason });
      if (c.alignment.history.length > 25) c.alignment.history = c.alignment.history.slice(-25);
    } catch (err) {
      console.warn("[Pickpocket] alignment nudge error:", err);
    }
  }

  function classifyPickpocketTarget(poi) {
    const n = String(poi?.name || "").toLowerCase();
    if (/\b(guard|watch|knight|sentry|captain|warden|paladin)\b/.test(n)) {
      return {
        tier: "guard",
        dc: 16,
        strictFail: true,
        coinMin: 25,
        coinMax: 80,
        items: ["Medallion", "Healing Salve"],
        rareItems: ["Medallion", "Steel Buckler [+1 CON]"]
      };
    }
    if (/\b(lord|lady|magistrate|steward|king|wizard|mage|advisor|noble|elder)\b/.test(n)) {
      return {
        tier: "noble",
        dc: 15,
        strictFail: false,
        coinMin: 120,
        coinMax: 320,
        items: ["Treasure Map", "Healing Draught", "Silver Signet [+1 CHA]"],
        rareItems: ["Warded Ring [+1 CON]", "Silver Signet [+1 CHA]", "Treasure Map"]
      };
    }
    if (/\b(scout|merchant|trader|vendor|fence|appraiser|hunter|merc|bounty|driver|bard|hustler)\b/.test(n)) {
      return {
        tier: "skilled",
        dc: 13,
        strictFail: false,
        coinMin: 45,
        coinMax: 150,
        items: ["Healing Draught", "Treasure Map", "Torch"],
        rareItems: ["Treasure Map", "Balanced Dirk [+1 DEX]"]
      };
    }
    return {
      tier: "townsfolk",
      dc: 11,
      strictFail: false,
      coinMin: 8,
      coinMax: 55,
      items: ["Torch", "Healing Salve", "Rations"],
      rareItems: ["Healing Draught", "Lucky Charm [+1 DEX]"]
    };
  }

  function ensureTownSearchGuards(reason) {
    if (typeof triggerTownGuardsHostile === "function") {
      triggerTownGuardsHostile(reason || "failed_theft", "Caught pickpocketing!");
    }
    // Ensure at least 2-3 hostile guards are actively hunting in town
    const hostileCount = (viewState.pois || []).filter((p) => p && p.kind === "enemy" && /guard|watch/i.test(p.name || "")).length;
    if (hostileCount < 2 && typeof spawnTownGuardReinforcement === "function") {
      for (let i = hostileCount; i < 2; i++) spawnTownGuardReinforcement();
    }
  }

  function getOrCreateNpcMenu() {
    let el = document.getElementById("npc-ctx-menu");
    if (!el) {
      el = document.createElement("div");
      el.id = "npc-ctx-menu";
      el.style.cssText = [
        "position:fixed", "z-index:2500", "min-width:195px", "padding:6px",
        "border-radius:10px", "background:#171512", "border:1px solid #d4af37",
        "box-shadow:0 10px 28px rgba(0,0,0,0.65)", "color:#f5ebd6",
        "font-family:system-ui,-apple-system,sans-serif", "font-size:13px",
        "display:none", "flex-direction:column", "gap:4px"
      ].join(";");
      document.body.appendChild(el);
    }
    return el;
  }

  function hideNpcMenu() {
    const el = document.getElementById("npc-ctx-menu");
    if (el) el.style.display = "none";
  }

  function findAdjacentNpcAtScreen(clientX, clientY, canvas) {
    if ((viewState.mode !== "explore" && viewState.mode !== "detail") || combat.active || !viewState.player) return null;
    const rect = canvas.getBoundingClientRect();
    const camX = (viewState.cam?.x || 0) - (viewState.pan?.x || 0);
    const camY = (viewState.cam?.y || 0) - (viewState.pan?.y || 0);
    const wx = (clientX - rect.left - rect.width / 2) + camX;
    const wy = (clientY - rect.top - rect.height / 2) + camY;

    const hit = typeof hitTestDetail === "function" ? hitTestDetail(wx, wy) : viewState.hoveredHex;
    if (hit && typeof hit.x === "number" && typeof hit.y === "number") {
      const exact = (viewState.pois || []).find(
        (p) => p && p.kind === "npc" && p.x === hit.x && p.y === hit.y && distDet(viewState.player, p) === 1
      );
      if (exact) return exact;
    }

    // Fallback: closest adjacent NPC within hex radius using real cam/pan
    const mx = clientX - rect.left;
    const my = clientY - rect.top;
    const hitRadius = (typeof DETAIL_R === "number" ? DETAIL_R : 28) * 1.15;
    let best = null, bestDist = Infinity;
    for (const poi of (viewState.pois || [])) {
      if (!poi || poi.kind !== "npc") continue;
      if (distDet(viewState.player, poi) !== 1) continue;
      const p = detHexToPx(poi.x, poi.y);
      const sx = rect.width / 2 + (p.x - camX);
      const sy = rect.height / 2 + (p.y - camY);
      const d = Math.hypot(mx - sx, my - sy);
      if (d <= hitRadius && d < bestDist) {
        bestDist = d;
        best = poi;
      }
    }
    return best;
  }

  async function runPickpocketAttempt(poi) {
    try {
      if (!poi || poi.pickpocketed) {
        flashNotice(`${poi?.name || "Target"} is already watching their pockets.`, 2400);
        return;
      }

      const spec = classifyPickpocketTarget(poi);
      const heatKey = viewState.submapKey || viewState.submapTitle || "town";
      if (!viewState._pickpocketHeatMap) viewState._pickpocketHeatMap = {};
      const heat = Number(viewState._pickpocketHeatMap[heatKey]) || 0;
      const dc = spec.dc + heat;

      const isKnave = String(store.character?.class || "").toLowerCase().includes("knave");
      const dexMod = getMod(getEffectiveStat("DEX")) + (isKnave ? 2 : 0);
      const d20 = Math.floor(Math.random() * 20) + 1;
      const total = d20 + dexMod;

      // Every pickpocket attempt nudges alignment slightly toward Evil & Chaos
      nudgeCharacterAlignment(-1, 1, `Pickpocket attempt on ${poi.name}`);

      await animateOverlayD20(d20, isKnave ? "DEX+2" : "DEX", dexMod, total, dc);

      let outcome = "undetected";
      if (d20 === 20) outcome = "crit_success";
      else if (d20 === 1) outcome = "detected";
      else if (total >= dc) outcome = "success";
      else if (spec.strictFail || (dc - total) >= 5) outcome = "detected";
      else outcome = "undetected";

      poi.pickpocketed = true;
      if (typeof persistSubmap === "function") persistSubmap();

      let lootDesc = "a few coins";
      if (outcome === "crit_success" || outcome === "success") {
        viewState._pickpocketHeatMap[heatKey] = heat + 1;
        recordChapterChecklistProgress("pickpocket_success", 1);
        const coin = spec.coinMin + Math.floor(Math.random() * (spec.coinMax - spec.coinMin + 1));
        const finalCoin = outcome === "crit_success" ? Math.round(coin * 1.5) : coin;
        setCopper(getCopper() + finalCoin);
        if (typeof playCoinClink === "function") playCoinClink();

        const itemPool = outcome === "crit_success" ? spec.rareItems : spec.items;
        const rollItem = outcome === "crit_success" || Math.random() < 0.48;
        const pickedItem = rollItem && itemPool.length ? itemPool[Math.floor(Math.random() * itemPool.length)] : "";
        lootDesc = pickedItem ? `${fmtCoinsShort(finalCoin)} and ${pickedItem}` : fmtCoinsShort(finalCoin);

        if (pickedItem) {
          if (typeof queueLootOffer === "function") {
            queueLootOffer(pickedItem);
          } else {
            store.pendingLoot = { name: pickedItem, type: "general" };
          }
        }
        setTicker(`🤏 Pickpocketed ${poi.name}: +${fmtCoinsShort(finalCoin)}${pickedItem ? ` + ${pickedItem}` : ""}`);
      } else if (outcome === "detected") {
        nudgeCharacterAlignment(-2, 3, `Caught pickpocketing ${poi.name}`);
        ensureTownSearchGuards("failed_theft");
        setTicker(`🚨 Caught pickpocketing ${poi.name}! Town Watch alerted (3-hex aggro)!`);
      } else {
        setTicker(`🤏 Pickpocket failed undetected (${total} vs DC ${dc}).`);
      }

      const reply = getTheftLine(outcome, { npc: poi.name, lootDesc });
      const playerLine = `[Pickpocket ${poi.name} · Rolled ${d20}${fmtMod(dexMod)} = ${total} vs DC ${dc}]`;
      if (Array.isArray(store.history)) {
        store.history.push(`Player: ${playerLine}`);
        store.history.push(`DM: ${reply}`);
      }
      if (Array.isArray(store.chat)) {
        store.chat.push({ role: "player", text: playerLine });
        store.chat.push({ role: "dm", text: reply });
      }
      store.quickActions = [];
      store.rollChoices = [];
      if (typeof saveState === "function") saveState();
      if (typeof setDrawerOpen === "function") setDrawerOpen(true);
      if (typeof renderDrawer === "function") renderDrawer("", false);
      if (typeof syncUI === "function") syncUI();
      if (typeof speakDM === "function") speakDM(reply);
    } catch (err) {
      console.error("[Pickpocket] error:", err);
      flashNotice(`Pickpocket error: ${err?.message || err}`, 4000);
    }
  }

  async function runContextRecruit(poi) {
    const cap = getMaxCompanions();
    if ((store.character?.companions?.length || 0) >= cap) {
      flashNotice(`Party is full (${cap}/${cap}).`, 2600);
      return;
    }
    // Routed to client-side pre-scripted recruitment (no LLM /api/dm call)
    if (typeof poi !== "undefined" && poi) {
      store.activeInterlocutor = { name: poi.name, kind: poi.kind || "npc", location: viewState.submapTitle, poiId: poi.id, x: poi.x, y: poi.y };
    }
    runLocalRecruitRoll((typeof poi !== "undefined" && poi?.name) ? poi.name : (store.activeInterlocutor?.name || "the traveler"));
  }

  function runContextAttack(poi) {
    nudgeCharacterAlignment(-4, 4, `Unprovoked attack on ${poi.name}`);
    clearActiveInterlocutor();
    store.activeVenue = null;
    store.activeMapEnemy = { scope: "underworld", poiId: poi.id, x: poi.x, y: poi.y };
    if (typeof triggerTownGuardsHostile === "function") {
      triggerTownGuardsHostile("unprovoked_attack", `Attacked ${poi.name} in town!`);
    }
    const isGuard = /\b(guard|watch|knight|captain)\b/i.test(poi.name || "");
    const foe = {
      name: poi.name,
      hp: isGuard ? 14 : 9,
      atk: isGuard ? 3 : 1,
      dmg: isGuard ? 4 : 2,
      range: 1,
      role: isGuard ? "melee" : "stalker"
    };
    saveState();
    setTicker(`⚔️ You attack ${poi.name}!`);
    startBattle([foe], [], { surprise: true, ambushed: false }, hooks);
  }

  function openNpcContextMenu(poi, clientX, clientY) {
    const menu = getOrCreateNpcMenu();
    const spec = classifyPickpocketTarget(poi);
    const heatKey = viewState.submapKey || viewState.submapTitle || "town";
    const heat = Number(viewState._pickpocketHeatMap?.[heatKey]) || 0;
    const dc = spec.dc + heat;
    const isKnave = String(store.character?.class || "").toLowerCase().includes("knave");

    const partyFull = (store.character?.companions?.length || 0) >= MAX_COMPANIONS;
    const blockedRecruit = Boolean(
      poi.noRecruit ||
      /mother\s+verna|lord|lady|king|magistrate|guard|watch|wizard/i.test(poi.name || "") ||
      (typeof isRecruitFailed === "function" && isRecruitFailed(poi.name))
    );

    const btnStyle = "width:100%;text-align:left;padding:6px 8px;border-radius:6px;border:1px solid #3f382e;background:#24201b;color:#f5ebd6;cursor:pointer;font-size:12.5px;font-weight:600;";
    const pickDisabled = poi.pickpocketed ? "disabled style=\"opacity:0.45;cursor:not-allowed;" + btnStyle + "\"" : `style="${btnStyle}"`;

    menu.innerHTML = `
      <div style="padding:3px 6px 5px;border-bottom:1px solid rgba(212,175,55,0.3);font-weight:800;color:#fde047;font-size:12px;">
        ${esc(poi.name)}
      </div>
      <button type="button" data-npc-act="talk" style="${btnStyle}">💬 Talk</button>
      <button type="button" data-npc-act="pickpocket" ${pickDisabled}>
        🤏 Pickpocket (DEX${isKnave ? " +2" : ""} · DC ${dc})${poi.pickpocketed ? " · Tried" : ""}
      </button>
      ${(!partyFull && !blockedRecruit) ? `<button type="button" data-npc-act="recruit" style="${btnStyle}">🤝 Ask to Join (CHA)</button>` : ""}
      <button type="button" data-npc-act="attack" style="${btnStyle}border-color:#7f1d1d;color:#fca5a5;">⚔️ Attack</button>
    `;

    menu.style.display = "flex";
    const mw = 215, mh = 185;
    menu.style.left = `${Math.min(window.innerWidth - mw - 10, Math.max(8, clientX))}px`;
    menu.style.top = `${Math.min(window.innerHeight - mh - 10, Math.max(8, clientY))}px`;

    menu.onclick = async (ev) => {
      const btn = ev.target?.closest ? ev.target.closest("[data-npc-act]") : null;
      if (!btn || btn.disabled) return;
      const act = btn.dataset.npcAct;
      hideNpcMenu();
      if (act === "talk") {
        store.activeInterlocutor = { name: poi.name, kind: "npc", location: viewState.submapTitle, poiId: poi.id, x: poi.x, y: poi.y };
        setTicker(`Speaking with ${poi.name}...`);
        setDrawerOpen(true);
        if ((poi.id === "poi_verna" || /mother verna/i.test(String(poi.name || ""))) && typeof window.turnInMotherVernaDebt === "function" && window.turnInMotherVernaDebt()) { return; }
        if (typeof window.handleChapterGateNpcTalk === "function" && window.handleChapterGateNpcTalk(poi.name)) { return; }
        const _scriptedLine2 = getScriptedInteractLine(poi);
      if (_scriptedLine2) {
        pushLocalDmLine(_scriptedLine2);
      } else {
        sendTurn(`[DETAIL_INTERACT: location="${viewState.submapTitle}" | target="${poi.name}"] I speak to the ${poi.name}.`, hooks);
      }
      } else if (act === "pickpocket") {
        await runPickpocketAttempt(poi);
      } else if (act === "recruit") {
        await runContextRecruit(poi);
      } else if (act === "attack") {
        runContextAttack(poi);
      }
    };
  }

  document.addEventListener("contextmenu", (ev) => {
    const canvas = ev.target?.tagName === "CANVAS" ? ev.target : null;
    if (!canvas) return;
    const poi = findAdjacentNpcAtScreen(ev.clientX, ev.clientY, canvas);
    if (!poi) {
      hideNpcMenu();
      return; // Allow normal browser context menu when not right-clicking an adjacent NPC
    }
    ev.preventDefault();
    openNpcContextMenu(poi, ev.clientX, ev.clientY);
  });

  window._hideNpcCtxMenu = hideNpcMenu;
  document.addEventListener("mousedown", (ev) => {
    const menu = document.getElementById("npc-ctx-menu");
    if (menu && menu.style.display !== "none" && !menu.contains(ev.target)) {
      hideNpcMenu();
    }
  });
}


// ============================================================================
// Overworld Campground Clearing Scene (Special Case of Battle Map)
// ============================================================================
function campFadeTransition(onMidpoint) {
  if (typeof runMapFadeTransition === "function") {
    return new Promise((resolve) => {
      runMapFadeTransition(() => {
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

function buildCampgroundScene(pos) {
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

function pickCampAmbushEnemies(biomeKey) {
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

function drawCampgroundOverlay(ctx, w, h, camX, camY, isCombat) {
  const cd = viewState.campData;
  if (!cd) return;
  const now = performance.now();
  const flicker = 0.88 + 0.12 * Math.sin(now * 0.011) + 0.06 * Math.cos(now * 0.023);

  const fp = detHexToPx(cd.fireHex.x, cd.fireHex.y);
  const fsx = w / 2 + (fp.x - camX);
  const fsy = h / 2 + (fp.y - camY);

  // 1. Nighttime clearing mood + warm flickering firelight radial glow
  ctx.save();
  const nightGrad = ctx.createRadialGradient(fsx, fsy, DETAIL_R * 1.4, fsx, fsy, Math.max(w, h) * 0.58);
  nightGrad.addColorStop(0, `rgba(251, 146, 60, ${(0.20 * flicker).toFixed(3)})`);
  nightGrad.addColorStop(0.32, `rgba(234, 88, 12, ${(0.08 * flicker).toFixed(3)})`);
  nightGrad.addColorStop(0.68, "rgba(10, 15, 32, 0.36)");
  nightGrad.addColorStop(1, "rgba(4, 7, 18, 0.68)");
  ctx.fillStyle = nightGrad;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // 2. Pitched Canvas Tent on tentHex
  const tp = detHexToPx(cd.tentHex.x, cd.tentHex.y);
  const tsx = w / 2 + (tp.x - camX);
  const tsy = h / 2 + (tp.y - camY);
  ctx.save();
  ctx.translate(tsx, tsy);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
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
  ctx.restore();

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


// ============================================================================
// Chapter Gate Lair Highlight Ring (Only drawn after Contact NPC reveals lair)
// ============================================================================
if (typeof window !== "undefined" && !window.__ewGateSpawnBound) {
  window.__ewGateSpawnBound = true;

  window.drawChapterGateMarker = function (ctx, w, h, camX, camY) {
    const g = store.chapterGate;
    if (!g || g.stage !== "boss_active") return;
    if (typeof g.targetQ !== "number" || typeof g.targetR !== "number") return;

    const pt = owHexToPx(g.targetQ, g.targetR);
    const sx = w / 2 + (pt.x - camX);
    const sy = h / 2 + (pt.y - camY);
    if (sx < -60 || sx > w + 60 || sy < -60 || sy > h + 60) return;

    const pulse = 0.72 + 0.28 * Math.sin(performance.now() * 0.006);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.beginPath();
    ctx.arc(0, 0, 24 + pulse * 3, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(250, 204, 21, ${(0.55 + 0.4 * pulse).toFixed(2)})`;
    ctx.lineWidth = 2.6;
    ctx.setLineDash([6, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  };
}

// Delivery Quest Turn-In Click Handler
if (typeof document !== "undefined" && !window.__ewDeliveryClicksBound) {
  window.__ewDeliveryClicksBound = true;
  document.addEventListener("click", (ev) => {
    const btn = ev.target?.closest ? ev.target.closest("[data-delivery-claim]") : null;
    if (!btn) return;
    const res = completeDeliveryQuest(btn.getAttribute("data-delivery-claim"));
    if (typeof flashNotice === "function") flashNotice(res.msg, 3800);
    if (res.ok && typeof playCoinClink === "function") playCoinClink();
    if (typeof syncUI === "function") syncUI();
  });
}


// ============================================================================
// Story & Actions Drawer Tidy -> Cinematic Bottom Strip Controller
// ============================================================================
if (typeof window !== "undefined" && !window.__ewDrawerTidyBound) {
  window.__ewDrawerTidyBound = true;

  const EMOJI_STRIP_RE = /^[\s\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]+/u;

  function openStoryLogModal() {
    let modal = document.getElementById("ew-story-log-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "ew-story-log-modal";
      modal.innerHTML = `
        <div class="ew-log-dialog" role="dialog" aria-label="Story Log">
          <div class="ew-log-head">
            <strong>Story Log</strong>
            <button type="button" class="ew-log-close" aria-label="Close">×</button>
          </div>
          <div class="ew-log-body" id="ew-story-log-body"></div>
        </div>
      `;
      document.body.appendChild(modal);
      modal.addEventListener("click", (ev) => {
        if (ev.target === modal || ev.target.closest(".ew-log-close")) {
          modal.classList.remove("open");
        }
      });
    }

    const body = document.getElementById("ew-story-log-body");
    if (body) {
      const entries = Array.isArray(store.history) ? [...store.history].reverse() : [];
      if (!entries.length) {
        body.innerHTML = `<div class="ew-log-entry player">No story entries yet.</div>`;
      } else {
        body.innerHTML = entries.map((raw) => {
          const s = String(raw || "").trim();
          const isPlayer = /^Player:/i.test(s);
          const clean = s.replace(/^(?:DM|Player):\s*/i, "");
          return `<div class="ew-log-entry${isPlayer ? " player" : ""}">${isPlayer ? "You: " : ""}${esc(clean)}</div>`;
        }).join("");
      }
    }
    modal.classList.add("open");
  }

  function mountStoryLogInMenu() {
    const menuPop = document.getElementById("menu-pop");
    if (!menuPop || document.getElementById("btn-story-log-menu")) return;
    const btn = document.createElement("button");
    btn.id = "btn-story-log-menu";
    btn.type = "button";
    btn.textContent = "Story Log";
    btn.addEventListener("click", () => {
      menuPop.classList.add("hidden");
      openStoryLogModal();
    });
    const firstItem = menuPop.firstElementChild;
    if (firstItem) menuPop.insertBefore(btn, firstItem);
    else menuPop.appendChild(btn);
  }

  const ensureStripChrome = (drawer) => {
    if (!document.getElementById("ew-strip-close")) {
      const btn = document.createElement("button");
      btn.id = "ew-strip-close";
      btn.type = "button";
      btn.title = "Dismiss (Esc)";
      btn.textContent = "×";
      btn.onclick = () => { if (typeof setDrawerOpen === "function") setDrawerOpen(false); };
      drawer.appendChild(btn);
    }

    const body = drawer.querySelector(".drawer-body");
    if (!body) return;

    const isVenue = Boolean(store.activeVenue);
    drawer.classList.toggle("ew-has-venue", isVenue);

    let rightCol = body.querySelector(".ew-right-col");
    if (!rightCol) {
      rightCol = document.createElement("div");
      rightCol.className = "ew-right-col";
      body.appendChild(rightCol);
    }

    const rightIds = ["coin-pickup", "loot-offer", "companion-offer", "npc-lead-bar", "quick-actions", "roll-choices"];
    rightIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el && el.parentElement !== rightCol && !isVenue) {
        rightCol.appendChild(el);
      }
    });

    const input = document.getElementById("action-input");
    const send = document.getElementById("btn-send");
    const oldTog = document.getElementById("ew-type-toggle");
    if (oldTog) oldTog.remove();

    if (input && send) {
      let wrap = drawer.querySelector(".ew-composer-wrap");
      if (!wrap) {
        wrap = document.createElement("div");
        wrap.className = "ew-composer-wrap";
      }
      wrap.classList.remove("collapsed");
      if (wrap.parentElement !== body) body.appendChild(wrap);
      if (input.parentElement !== wrap) wrap.appendChild(input);
      if (send.parentElement !== wrap) wrap.appendChild(send);
      if (input.placeholder !== "Say or do something else...") input.placeholder = "Say or do something else...";
    }
  };

  const tidyDrawer = () => {
    mountStoryLogInMenu();

    const drawer = document.getElementById("story-drawer");
    if (!drawer) return;
    document.body.classList.toggle("ew-strip-open", drawer.classList.contains("open"));

    ensureStripChrome(drawer);

    const latest = document.getElementById("latest-exchange");
    if (latest) {
      Array.from(latest.children).forEach((child) => {
        if (/^\s*Player:/i.test(child.textContent || "")) {
          child.classList.add("ew-player-hidden");
        }
      });
      latest.querySelectorAll(".dm, .dm-msg, .story-card, p, div").forEach((el) => {
        if (el.children.length === 0 && /^\s*DM:\s*/.test(el.textContent || "")) {
          el.textContent = el.textContent.replace(/^\s*DM:\s*/, "");
        }
      });
    }

    drawer.querySelectorAll("button").forEach((btn) => {
      if (btn.id === "ew-strip-close" || btn.id === "btn-send") return;
      if (btn.closest(".shop-panel, .shop-row")) return;
      if (btn.children.length === 0 && EMOJI_STRIP_RE.test(btn.textContent || "")) {
        btn.textContent = btn.textContent.replace(EMOJI_STRIP_RE, "").trim();
      }
    });

    drawer.querySelectorAll("div, span, p, label, h4").forEach((el) => {
      if (el.children.length > 0) return;
      const txt = (el.textContent || "").trim().toUpperCase();
      if (txt === "ACTIONS" || txt === "OR TYPE YOUR OWN MOVE" || txt === "BATTLE WON" || (txt === "INSTANT" && el.closest("button"))) {
        el.classList.add("ew-empty-hidden");
      }
    });
    drawer.querySelectorAll("div").forEach((el) => {
      const txt = (el.textContent || "").trim();
      if (/soak guard is depleted|consider making camp/i.test(txt) && el.querySelector("button") && el.children.length <= 3) {
        el.classList.add("ew-empty-hidden");
      }
    });
  };

  document.addEventListener("mousedown", (ev) => {
    if (ev.target && ev.target.tagName === "CANVAS") {
      const d = document.getElementById("story-drawer");
      if (d && d.classList.contains("open") && !store.activeVenue && typeof setDrawerOpen === "function") {
        setDrawerOpen(false);
      }
    }
  });

  setInterval(tidyDrawer, 300);
}

// ============================================================================
// Chronological Rumors Journal (Reference Only — No Map Tracking)
// ============================================================================
if (typeof window !== "undefined" && !window.__ewRumorsJournalBound) {
  window.__ewRumorsJournalBound = true;

  function ensureRumorJournal() {
    if (!Array.isArray(store.rumorJournal)) store.rumorJournal = [];
    // Seed any pre-existing non-contract rumor strings once without coordinates
    if (!store._rumorJournalMigrated && Array.isArray(store.leads)) {
      store._rumorJournalMigrated = true;
      for (const l of store.leads) {
        if (!l) continue;
        const isContract = typeof l === "object" && (l.kind === "contract" || l.charterId);
        if (isContract) continue;
        const txt = typeof l === "string" ? l : String(l.text || "").trim();
        if (txt && !store.rumorJournal.some((e) => e && e.text === txt)) {
          store.rumorJournal.push({ text: txt, at: Date.now() });
        }
      }
    }
    return store.rumorJournal;
  }

  window.recordRumorNote = function (text, speaker = "") {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) return;
    const list = ensureRumorJournal();
    const entry = speaker ? `${speaker}: ${clean}` : clean;
    const prev = list[list.length - 1];
    if (prev && prev.text === entry) return;
    list.push({ text: entry, at: Date.now() });
    if (typeof saveState === "function") saveState();
  };

  function openRumorsModal() {
    let modal = document.getElementById("ew-rumors-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "ew-rumors-modal";
      modal.innerHTML = `
        <div class="ew-rumor-dialog" role="dialog" aria-label="Rumors Journal">
          <div class="ew-rumor-head">
            <strong>Rumors</strong>
            <button type="button" class="ew-rumor-close" aria-label="Close">&times;</button>
          </div>
          <div class="ew-rumor-scroll" id="ew-rumor-scroll"></div>
        </div>
      `;
      document.body.appendChild(modal);
      modal.addEventListener("click", (ev) => {
        if (ev.target === modal || ev.target.closest(".ew-rumor-close")) {
          modal.classList.remove("open");
        }
      });
    }

    const list = ensureRumorJournal();
    const scroll = document.getElementById("ew-rumor-scroll");
    if (scroll) {
      scroll.innerHTML = list.length
        ? list.map((e, i) => `<div class="ew-rumor-item">${i + 1}. ${esc(e.text)}</div>`).join("")
        : `<div class="ew-rumor-empty">No rumors recorded yet.</div>`;
    }
    modal.classList.add("open");
  }

  document.addEventListener("click", (ev) => {
    // #btn-rumors removed from top bar
  });
}

if (typeof window !== "undefined" && !window.__ewQuestsLabelBound) {
  window.__ewQuestsLabelBound = true;
  setInterval(() => {
    const btn = document.getElementById("btn-leads") || document.getElementById("btn-quests");
    if (btn && /leads/i.test(btn.textContent || "")) {
      btn.textContent = btn.textContent.replace(/leads/gi, "Quests");
    }
    const pop = document.getElementById("leads-pop");
    if (pop) {
      pop.querySelectorAll("h2, h3, .pop-title, strong").forEach((el) => {
        if (el.children.length === 0 && /current leads/i.test(el.textContent || "")) {
          el.textContent = "Quests";
        }
      });
    }
  }, 500);
}

// ============================================================================
// Consolidated Top-Bar Chapter Button (replaces Act/Ch pills & floating bar)
// ============================================================================
if (typeof window !== "undefined" && !window.__ewChapterBtnBound) {
  window.__ewChapterBtnBound = true;

  function openChapterModal() {
    const g = typeof evaluateChapterGateProgress === "function" ? evaluateChapterGateProgress() : null;
    let modal = document.getElementById("ew-chapter-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "ew-chapter-modal";
      modal.innerHTML = `
        <div class="ew-ch-dialog" role="dialog" aria-label="Chapter Progress">
          <div class="ew-ch-head">
            <strong id="ew-ch-title">Chapter</strong>
            <button type="button" class="ew-ch-close" aria-label="Close">&times;</button>
          </div>
          <div id="ew-ch-body" style="font-size:13.5px;line-height:1.55;color:#e4e4e7;"></div>
        </div>
      `;
      document.body.appendChild(modal);
      modal.addEventListener("click", (ev) => {
        if (ev.target === modal || ev.target.closest(".ew-ch-close")) modal.classList.remove("open");
      });
    }

    const titleEl = document.getElementById("ew-ch-title");
    const bodyEl = document.getElementById("ew-ch-body");
    if (!g) {
      if (titleEl) titleEl.textContent = "Chapter";
      if (bodyEl) bodyEl.textContent = "No chapter state available.";
      modal.classList.add("open");
      return;
    }

    if (titleEl) titleEl.textContent = `Ch. ${g.chapter} · ${g.title || ""}`;

    let html = "";
    if (g.stage === "checklist") {
      const list = g.checklist || [];
      html = list.map((c) => {
        const mark = c.done ? "✓" : "○";
        const prog = c.target > 1 ? ` (${c.progress}/${c.target})` : "";
        const sty = c.done ? "text-decoration:line-through;opacity:0.6;" : "";
        return `<div style="margin:6px 0;${sty}">${mark} ${esc(c.label)}${prog}</div>`;
      }).join("");
    } else if (g.stage === "report_to_npc") {
      html = `<div>Speak to <strong>${esc(g.contactNpc)}</strong> in Aldervale to reveal the boss's lair.</div>`;
    } else if (g.stage === "boss_active") {
      html = `<div>Enter <strong>${esc(g.lairName)}</strong> and defeat <strong>${esc(g.bossName)}</strong> for <em>${esc(g.targetItem)}</em>.</div>`;
    } else if (g.stage === "ready_to_turn_in") {
      html = `<div style="color:#86efac;">Return <strong>${esc(g.targetItem)}</strong> to <strong>${esc(g.contactNpc)}</strong> in Aldervale.</div>
        <div style="margin-top:12px;"><button type="button" class="mini-btn" data-gate-turnin="1" style="background:#eab308;color:#111;font-weight:700;padding:8px 12px;border-radius:6px;">Turn In Chapter ${g.chapter}</button></div>`;
    } else {
      html = `<div style="color:#86efac;">All main story chapters cleared.</div>`;
    }

    html += `<div style="margin-top:14px;display:flex;justify-content:flex-end;">
      <button type="button" class="mini-btn" data-gate-bypass="1" style="opacity:0.75;font-size:12px;">Skip Stage</button>
    </div>`;

    if (bodyEl) bodyEl.innerHTML = html;
    modal.classList.add("open");
  }

  function syncTopChapterBtn() {
    const btn = document.getElementById("btn-chapter");
    if (!btn || typeof evaluateChapterGateProgress !== "function") return;
    const g = evaluateChapterGateProgress();
    if (!g) return;
    let suffix = "";
    if (g.stage === "checklist") {
      const list = g.checklist || [];
      suffix = ` ${list.filter((c) => c.done).length}/${list.length}`;
    } else if (g.stage === "ready_to_turn_in") {
      suffix = " Ready";
    }
    const label = `Ch. ${g.chapter}${suffix}`;
    if (btn.textContent !== label) btn.textContent = label;
  }

  document.addEventListener("click", (ev) => {
    if (ev.target?.closest && ev.target.closest("#btn-chapter")) {
      openChapterModal();
    }
  });

  // Hide any floating Act/Ch pill that lacks an explicit ID
  setInterval(() => {
    syncTopChapterBtn();
    document.querySelectorAll("body > div, body > span, body > button").forEach((el) => {
      if (el.id === "chapter-gate-bar" || el.id === "btn-chapter" || el.id === "ew-chapter-modal") return;
      if (el.closest && el.closest("header, .hud, .top-bar")) return;
      const t = (el.textContent || "").trim();
      if (/^act\s*\d+\s*[·•·-]\s*ch\.?\s*\d+$/i.test(t) && el.offsetHeight < 60) {
        el.style.display = "none";
      }
    });
  }, 400);
}

if (typeof window !== "undefined" && !window.__ewCastleLightBound) {
  window.__ewCastleLightBound = true;
  setInterval(() => {
    if (typeof viewState !== "undefined" && viewState.inDetailMap && typeof isCastleFullyLitView === "function" && isCastleFullyLitView()) {
      viewState.fogEnabled = false;
    }
  }, 400);
}

// ============================================================================
// Client-Side Pre-Scripted NPC Recruitment (Zero LLM / Zero API Calls)
// ============================================================================
// ============================================================================
// Client-Side Scripted Responses (Zero /api/dm calls for routine actions)
// ============================================================================
// ============================================================================
// Client-Side Post-Battle / Nearby Search Loot Table (Zero /api/dm calls)
// ============================================================================
function finishPostBattleCleanup() {
  store._suppressPostBattleText = false;
  if (typeof setDrawerOpen === "function") setDrawerOpen(false);
  else document.getElementById("story-drawer")?.classList.remove("open");

  const tpl = String(viewState.submapTemplate || "").toLowerCase();
  const isPersistentSite = /^(village|town|city|castle|dungeon|ruin|cave|delve|crypt|sanctum|sacred|shrine|camp|inn)$/i.test(tpl);
  if (viewState.mode === "explore" && !combat.active && !store.activeVenue && !isPersistentSite && typeof exitToOverworld === "function") {
    clearStoryAndActionsPanel("post_battle_auto_exit");
    const outHex = exitToOverworld();
    if (outHex && typeof revealOverworldAround === "function") revealOverworldAround(outHex.q, outHex.r, 2);
    if (typeof updateCameraTarget === "function") updateCameraTarget(true);
    saveState();
    syncUI();
  }
}

function resolveLocalSearchLoot(label, total, dc = 11) {
  if (store._areaSearchedThisFight) {
    store.quickActions = (store.quickActions || []).filter((a) => !/\b(loot|search|scavenge|salvage|plunder|inspect\s+the\s+body|check\s+the\s+corpse|search\s+nearby)\b/i.test(String(a?.label || "")));
    saveState();
    syncUI();
    const hasPending = Boolean(store.pendingLoot || (store.pendingLootQueue && store.pendingLootQueue.length) || (store.pendingCoinsCopper > 0));
    if (!hasPending && !store.activeVenue) finishPostBattleCleanup();
    return;
  }
  store._areaSearchedThisFight = true;
  store.quickActions = (store.quickActions || []).filter((a) => !/\b(loot|search|scavenge|salvage|plunder|inspect\s+the\s+body|check\s+the\s+corpse|search\s+nearby)\b/i.test(String(a?.label || "")));

  const won = total >= dc;
  if (!won) {
    saveState();
    syncUI();
    const failMsg = `Searched the area (${total} vs DC ${dc}) — nothing else turns up.`;
    if (typeof flashNotice === "function") flashNotice(failMsg, 2600);
    if (typeof setTicker === "function") setTicker(failMsg);
    const hasPending = Boolean(store.pendingLoot || (store.pendingLootQueue && store.pendingLootQueue.length) || (store.pendingCoinsCopper > 0));
    if (!hasPending && !store.activeVenue) {
      finishPostBattleCleanup();
    }
    return;
  }

  // Rare bonus: living companion may find a role-matched +1 gear upgrade (capped at Hero Level)
  let compUpgradeNote = "";
  if ((store.character?.companions || []).length > 0 && Math.random() < 0.20) {
    const upg = tryCompanionSearchGearUpgrade();
    if (upg) {
      if (typeof playHealChime === "function") playHealChime();
      flashNotice(`🛡️ ${upg.compName} found ${upg.item} (${upg.statMsg}, Loyalty +8)!`, 4600);
      compUpgradeNote = ` ✨ ${upg.compName} also spotted and equipped ${upg.item} (${upg.statMsg} · Loyalty ${upg.loyalty}/100)!`;
    }
  }

  // Weighted random loot table matching the game's core items & economy
  const r = Math.random();
  let msg = "";

  if (r < 0.28) {
    // Coins auto-collect immediately with coin clink
    const silver = 1 + Math.floor(Math.random() * 4);
    const copper = Math.floor(Math.random() * 10);
    const amtCopper = silver * 10 + copper;
    setCopper(getCopper() + amtCopper);
    if (typeof playCoinClink === "function") playCoinClink();
    msg = `You found ${fmtCoinsShort(amtCopper)} tucked away among the debris!`;
  } else {
    let pick = "";
    let type = "general";

    if (r < 0.56) {
      const heals = ["Travel Rations (+4 HP)", "Linen Bandage Roll (+4 HP)", "Healing Draught (+8 HP)"];
      pick = heals[Math.floor(Math.random() * heals.length)];
      type = "general";
      msg = `Found ${pick}.`;
    } else if (r < 0.72) {
      const utils = ["Medallion", "Treasure Map"];
      pick = utils[Math.floor(Math.random() * utils.length)];
      type = "general";
      msg = `Found ${pick}.`;
    } else if (r < 0.88) {
      const goods = ["Wolf Pelt", "Boar Hide", "Prime Haunch", "Venom Sac"];
      pick = goods[Math.floor(Math.random() * goods.length)];
      type = "general";
      msg = `Found ${pick}.`;
    } else if (r < 0.96) {
      const gear = [
        { name: "Iron Shortsword", type: "weapon" },
        { name: "Ash Shortbow", type: "weapon" },
        { name: "Steel Dirk", type: "weapon" },
        { name: "Oak Heater Shield", type: "weapon" },
        { name: "Studded Leather", type: "armor" },
        { name: "Frontier Handaxe", type: "weapon" },
      ];
      const chosen = gear[Math.floor(Math.random() * gear.length)];
      pick = chosen.name;
      type = chosen.type;
      msg = `Found ${pick}.`;
    } else {
      const rated = [
        { name: "Tempered Blade (+1 STR)", type: "weapon" },
        { name: "Hunter's Bow (+1 DEX)", type: "weapon" },
        { name: "Reinforced Buckler (+1 CON)", type: "weapon" },
        { name: "Wanderer's Ring (+1 WIS)", type: "ring" },
        { name: "Silver Signet (+1 CHA)", type: "ring" },
      ];
      const chosen = rated[Math.floor(Math.random() * rated.length)];
      pick = chosen.name;
      type = chosen.type;
      msg = `Lucky find: ${pick}!`;
    }

    // Route directly into the right-side #loot-offer panel (Put in Backpack / Equip / Leave It)
    store.pendingLoot = { name: pick, type };
  }

  const hasOfferRow = Boolean(store.pendingLoot || (store.pendingLootQueue && store.pendingLootQueue.length) || store.pendingCoinsCopper > 0);
  if (hasOfferRow) {
    store._suppressPostBattleText = true;
    if (typeof setDrawerOpen === "function") setDrawerOpen(true);
    saveState();
    syncUI();
    const latestEl = document.getElementById("latest-exchange");
    if (latestEl) {
      latestEl.innerHTML = "";
      latestEl.classList.add("hidden");
    }
    if (msg && /GP|CP|SP/i.test(msg) && typeof flashNotice === "function") {
      flashNotice(`💰 ${msg}`, 2600);
    } else if (compUpgradeNote && typeof flashNotice === "function") {
      flashNotice(compUpgradeNote.trim(), 2800);
    }
  } else {
    saveState();
    syncUI();
    const note = (msg || "Area searched.").trim();
    if (typeof flashNotice === "function") flashNotice(note, 2600);
    if (typeof setTicker === "function") setTicker(note);
    if (!store.activeVenue) {
      finishPostBattleCleanup();
    }
  }
}


function pushLocalDmLine(msg) {
  if (!msg) return;
  store._suppressPostBattleText = false;
  try {
    store.busy = false;
    store.thinking = false;
    store.loading = false;
  if (Array.isArray(store.chat)) {
    for (let i = store.chat.length - 1; i >= 0; i--) {
      const s = typeof store.chat[i] === "string" ? store.chat[i] : String(store.chat[i]?.text || "");
      if (/DM is thinking/i.test(s)) store.chat.splice(i, 1);
    }
    store.chat.push({ role: "dm", text: msg });
  }
  if (Array.isArray(store.history)) {
    for (let i = store.history.length - 1; i >= 0; i--) {
      const s = typeof store.history[i] === "string" ? store.history[i] : String(store.history[i]?.text || "");
      if (/DM is thinking/i.test(s)) store.history.splice(i, 1);
    }
    store.history.push(`DM: ${msg}`);
  }
  if (typeof setTicker === "function") setTicker(msg);
  if (typeof setDrawerOpen === "function") setDrawerOpen(true);
  saveState();
  syncUI();
  const latestEl = document.getElementById("latest-exchange");
  if (latestEl) {
    latestEl.style.display = "";
    latestEl.classList.remove("hidden");
    latestEl.innerHTML = `<div class="log-card dm">${esc(msg)}</div>`;
    }
  } catch (err) {
    console.error("[pushLocalDmLine]", err);
    if (typeof setDrawerOpen === "function") setDrawerOpen(true);
    const latestEl = document.getElementById("latest-exchange");
    if (latestEl) {
      latestEl.style.display = "";
      latestEl.classList.remove("hidden");
      latestEl.innerHTML = `<div class="log-card dm">${esc(msg)}</div>`;
    }
  }
}

function getScriptedInteractLine(poi) {
  if (!poi) return null;
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const name = String(poi.name || "the figure");
  const role = String(poi.role || "").toLowerCase();
  const low = name.toLowerCase();
  const isCastle = Boolean(
    viewState?.isCastle ||
    viewState?.settlementTier === "castle" ||
    viewState?.settlementTier === "royal_castle"
  );
  const floorLbl = Number(viewState?.submapLevel || 1) >= 2 ? "Upper Keep" : "bailey";
  const lordName = viewState?.castleLord?.name || "the castellan";

  // Castle halls / buildings
  if (poi.kind === "building") {
    if (/\bgatehouse|muster\b/.test(low)) {
      return pick([
        `You step into the Gatehouse & Muster. Spears stand racked beside the portcullis winch, and guards log every traveler entering the ${floorLbl}.`,
        `The gatehouse smells of wet iron and lamp oil. A muster roll lies open on the desk under the watchful eye of ${lordName}'s banner.`
      ]);
    }
    if (/\bgreat\s*hall|throne\s*hall\b/.test(low)) {
      return pick([
        `Stone pillars and faded tapestries rise above the ${name}. Servants move briskly along the hearthside while petitioners wait for ${lordName}'s ear.`,
        `You enter the ${name}. Torchlight flickers across the high table—this is the heart of ${viewState?.submapTitle || "the keep"}'s rule.`
      ]);
    }
    return null;
  }

  // NPCs
  if (poi.kind === "npc") {
    if (role === "guard" || /\b(guard|sentinel|knight|warden|captain|watch)\b/.test(low)) {
      return pick([
        `${name} shifts their grip on their weapon and nods curtly. "Keep your steel sheathed inside the ${isCastle ? floorLbl : "walls"}, traveler."`,
        `"State your business if you're heading past," ${name} says, eyes flicking briefly over your gear. "No trouble on my watch."`,
        `${name} glances down the lane. "All's quiet for now. Don't give me a reason to raise the alarm."`
      ]);
    }
    if (role === "lord" || role === "king" || /\b(lord|king|queen|castellan|baron)\b/.test(low)) {
      return pick([
        `${name} inclines their head from the dais. "You stand in ${viewState?.submapTitle || "my keep"}. Speak plainly—what brings you before me?"`,
        `"The realm has plenty of swords and too few reliable hands," ${name} observes coolly. "Make your case."`
      ]);
    }
    if (role === "wizard" || /\b(wizard|magister|mage|enchanter)\b/.test(low)) {
      return pick([
        `${name} looks up from a charcoal-smudged folio. "Careful where you step—those wards are fresh. Need ink, counsel, or something quieter?"`,
        `"The lord keeps the gates shut; I keep the dark things out," ${name} murmurs with a thin smile. "What do you seek in the solar?"`
      ]);
    }
    if (role === "official" || /\b(chamberlain|steward|herald)\b/.test(low)) {
      return pick([
        `${name} adjusts a neat stack of wax-sealed writs. "Dispatches, charters, and petitions go through the desk. Keep it brief."`,
        `"Mind the mud on the flagstones," ${name} sighs, tapping a ledger. "The Upper Keep runs on order and coin."`
      ]);
    }
    if (role === "envoy" || role === "retainer" || /\b(envoy|acolyte|page|towns|villager|citizen|traveler)\b/.test(low)) {
      return pick([
        `${name} offers a polite nod. "Long road today? The halls are busy, though folks still whisper about trouble beyond the walls."`,
        `"Just passing the watch," ${name} says quietly. "You can ask me about the road if you need a companion."`
      ]);
    }
  }
  return null;
}


async function runLocalRecruitRoll(rawTarget) {
  const now = Date.now();
  if (window.__ewRecruitRolling || (now - (window.__ewRecruitLastAt || 0)) < 1200) return;
  window.__ewRecruitRolling = true;
  window.__ewRecruitLastAt = now;
  try {
  const target = (rawTarget && rawTarget !== "NPC")
    ? rawTarget
    : (store.activeInterlocutor?.name || "the traveler");
  const cap = typeof getMaxCompanions === "function" ? getMaxCompanions() : MAX_COMPANIONS;
  const comps = store.character?.companions || [];

  const notify = (msg, kind = "info") => {
    if (typeof flashNotice === "function") flashNotice(msg, 2800);
    else if (typeof showNotice === "function") showNotice(msg, kind);
  };

  if (comps.length >= cap) {
    notify(`Party is full (${comps.length}/${cap}). Dismiss a companion first.`, "dmg");
    return;
  }
  if (typeof isRecruitFailed === "function" && isRecruitFailed(target)) {
    notify(`${target} has already declined to join you.`, "dmg");
    return;
  }

  // Close any open shop and clear every possible thinking/busy flag before rolling
  store.activeVenue = null;
  store.busy = false;
  store.thinking = false;
  store.loading = false;
  store.inFlight = false;
  store.rollChoices = [];
  store.quickActions = [];

  const mod = getMod(getEffectiveStat("CHA"));
  const d20 = Math.floor(Math.random() * 20) + 1;
  const total = d20 + mod;

  await animateOverlayD20(d20, "CHA", mod, total, 12);

  // Derive companion stats locally from NPC name/role
  const low = String(target).toLowerCase();
  let role = "melee", hp = 11, atk = 2, dmg = 3, range = 1;
  if (/\b(archer|scout|bow|ranger|hunter|outrider)\b/.test(low)) {
    role = "archer"; hp = 9; atk = 2; dmg = 3; range = 3;
  } else if (/\b(healer|priest|cleric|apothecary|sister|brother|acolyte)\b/.test(low)) {
    role = "healer"; hp = 9; atk = 1; dmg = 2; range = 2;
  } else if (/\b(stalker|rogue|knave|envoy|thief|fence|cutpurse|spy)\b/.test(low)) {
    role = "stalker"; hp = 10; atk = 3; dmg = 3; range = 1;
  } else if (/\b(wizard|mage|magister|enchanter|sorcerer)\b/.test(low)) {
    role = "caster"; hp = 9; atk = 3; dmg = 4; range = 3;
  } else if (/\b(knight|captain|warden|guard|sentinel|armorer)\b/.test(low)) {
    role = "melee"; hp = 12; atk = 3; dmg = 4; range = 1;
  }

  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const pushScripted = (msg) => {
    if (Array.isArray(store.chat)) {
      for (let i = store.chat.length - 1; i >= 0; i--) {
        const cur = store.chat[i];
        const s = typeof cur === "string" ? cur : String(cur?.text || cur?.content || "");
        if (/DM is thinking/i.test(s)) store.chat.splice(i, 1);
      }
      store.chat.push({ role: "dm", text: msg });
    }
    if (Array.isArray(store.history)) {
      for (let i = store.history.length - 1; i >= 0; i--) {
        const cur = store.history[i];
        const s = typeof cur === "string" ? cur : String(cur?.text || cur?.content || "");
        if (/DM is thinking/i.test(s)) store.history.splice(i, 1);
      }
      store.history.push(`DM: ${msg}`);
    }
    if (typeof setTicker === "function") setTicker(msg);
  };

  let scriptedMsg = "";
  if (d20 === 1 || total <= 6) {
    if (typeof markRecruitFailed === "function") markRecruitFailed(target);
    store.pendingCompanion = null;
    scriptedMsg = pick([
      `"Save your breath," ${target} snaps (rolled ${total} vs DC 12). "I've no interest in risking my neck for you."`,
      `${target} eyes you coldly and steps back (rolled ${total} vs DC 12). "Find someone else to follow you into the wilds."`
    ]);
    pushScripted(scriptedMsg);
    notify(`${target} flatly refused (${total} vs DC 12).`, "dmg");
  } else if (total <= 11) {
    if (typeof markRecruitFailed === "function") markRecruitFailed(target);
    store.pendingCompanion = null;
    scriptedMsg = pick([
      `${target} shakes their head (rolled ${total} vs DC 12). "Tempting, traveler, but I have duties here I can't abandon."`,
      `"Not this time," ${target} says with a polite nod (rolled ${total} vs DC 12). "My road lies elsewhere."`
    ]);
    pushScripted(scriptedMsg);
    notify(`${target} declined (${total} vs DC 12).`, "dmg");
  } else if (total <= 15) {
    const feeGp = 4 + Math.floor(Math.random() * 7); // 4.00 - 10.00 GP
    const priceCopper = feeGp * 100;
    store.pendingCompanion = {
      name: target, role, hp, maxHp: hp, atk, dmg, range, priceCopper,
      poiId: store.activeInterlocutor?.poiId || null,
      origin: "Recruited NPC"
    };
    scriptedMsg = pick([
      `${target} weighs your offer (rolled ${total} vs DC 12). "I'll march with you—for ${fmtGP(priceCopper)} up front."`,
      `"Fair enough," ${target} says (rolled ${total} vs DC 12). "Put ${fmtGP(priceCopper)} in my hand and I'm yours for the road."`
    ]);
    pushScripted(scriptedMsg);
    notify(`${target} will join for ${fmtGP(priceCopper)} — click Recruit below.`, "heal");
  } else {
    store.pendingCompanion = {
      name: target, role, hp, maxHp: hp, atk, dmg, range, priceCopper: 0,
      poiId: store.activeInterlocutor?.poiId || null,
      origin: "Recruited NPC"
    };
    scriptedMsg = pick([
      `${target} clasps your forearm with a grin (rolled ${total} vs DC 12). "Count me in—no coin needed. Lead the way!"`,
      `"You've got my blade," ${target} agrees readily (rolled ${total} vs DC 12). "Ready whenever you give the word."`
    ]);
    pushScripted(scriptedMsg);
    if (typeof playHealChime === "function") playHealChime();
    notify(`${target} agreed to join for free — click Recruit below!`, "heal");
  }

  // Re-assert clean state and render immediately
  store.activeVenue = null;
  store.busy = false;
  store.thinking = false;
  store.loading = false;
  if (typeof setDrawerOpen === "function") setDrawerOpen(true);
  saveState();
  syncUI();

  // Guarantee the scripted reply replaces any stale "DM is thinking..." node and #companion-offer is visible
  const latestEl = document.getElementById("latest-exchange");
  if (latestEl) {
    latestEl.style.display = "";
    latestEl.classList.remove("hidden");
    if (/DM is thinking/i.test(latestEl.textContent || "") || !latestEl.textContent.trim()) {
      latestEl.innerHTML = `<div class="log-card dm">${esc(scriptedMsg)}</div>`;
    }
  }
  ensureCompanionOfferVisible();
  const compEl = document.getElementById("companion-offer");
  if (compEl && store.pendingCompanion) {
    compEl.style.display = "";
    compEl.classList.remove("hidden");
  }

  } finally {
    window.__ewRecruitRolling = false;
  }
}

if (typeof window !== "undefined" && !window.__ewRecruitInterceptBound) {
  window.__ewRecruitInterceptBound = true;
  document.addEventListener("click", (ev) => {
    const directRec = ev.target?.closest?.("[data-recruit-npc]");
    if (directRec) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      runLocalRecruitRoll(directRec.dataset.recruitNpc || store.activeInterlocutor?.name || "the traveler");
      return;
    }
    const btn = ev.target?.closest?.("#roll-choices button, #quick-actions button, [data-roll-choice], [data-choice]");
    if (!btn || btn.closest("[data-comp-accept], [data-comp-decline]")) return;
    const label = String(btn.textContent || "").trim();
    const isRecruitPrompt = /\b(join\s+(?:my\s+|the\s+|our\s+)?party|recruit\b|persuade\b.*\bjoin|convince\b.*\bjoin|ask\b.*\bjoin)\b/i.test(label);
    if (!isRecruitPrompt) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    const target = store.activeInterlocutor?.name || "the traveler";
    runLocalRecruitRoll(target);
  }, true);
}

function ensureCompanionOfferVisible() {
  const compEl = document.getElementById("companion-offer");
  if (!compEl) return;
  const o = store.pendingCompanion;
  if (!o) return;
  const fee = Number(o.priceCopper || 0);
  const canPay = getCopper() >= fee;
  const comps = store.character?.companions || [];
  const cap = typeof getMaxCompanions === "function" ? getMaxCompanions() : MAX_COMPANIONS;
  const feeLabel = fee > 0 ? `Pay ${fmtGP(fee)} &amp; ` : "";
  const btns = comps.length < cap
    ? `<button type="button" class="shop-btn" data-comp-accept="-1" ${canPay ? "" : "disabled"}>${canPay ? `${feeLabel}Recruit` : `Need ${fmtGP(fee)}`}</button>`
    : comps.map((x, idx) => `<button type="button" class="shop-btn" data-comp-accept="${idx}" ${canPay ? "" : "disabled"}>${feeLabel}Swap for ${esc(x.name)}</button>`).join("");
  compEl.className = "panel-box blue";
  compEl.style.display = "block";
  compEl.innerHTML = `
    <div class="panel-head">
      <span>🤝 Companion Offer: ${esc(o.name)} (${esc(o.role || "melee")})</span>
      ${fee > 0 ? `<span style="color:#fde047;">Fee: ${fmtGP(fee)}</span>` : `<span style="color:#86efac;">Joins Free</span>`}
    </div>
    <div class="panel-sub">HP ${o.hp} · ATK +${o.atk} · DMG ${o.dmg} · Range ${o.range}</div>
    <div class="btn-row">${btns}<button type="button" class="mini-btn drop" data-comp-decline="1">Decline</button></div>`;
}

if (typeof window !== "undefined" && !window.__ewPayCompanionChatBound) {
  window.__ewPayCompanionChatBound = true;
  document.addEventListener("click", (ev) => {
    const sendBtn = ev.target?.closest?.("#btn-send, #send-btn, button[type='submit']");
    if (!sendBtn || !store.pendingCompanion) return;
    const inp = document.getElementById("action-input") || document.getElementById("chat-input") || document.querySelector("textarea, input[type='text']");
    const txt = String(inp?.value || "").trim();
    if (!/\b(pay|give|hire|recruit|accept|deal)\b/i.test(txt)) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    if (inp) inp.value = "";
    ensureCompanionOfferVisible();
    const accBtn = document.querySelector("[data-comp-accept]");
    if (accBtn && !accBtn.disabled) {
      accBtn.click();
    } else {
      const need = fmtGP(store.pendingCompanion.priceCopper || 0);
      if (typeof showNotice === "function") showNotice(`Not enough coin (need ${need}).`, "dmg");
    }
  }, true);
}

if (typeof document !== "undefined" && !window.__ewLootLeaveBound) {
  window.__ewLootLeaveBound = true;
  document.addEventListener("click", (ev) => {
    const leaveBtn = ev.target?.closest?.('[data-loot-slot="leave"]');
    if (!leaveBtn) return;
    if (store.pendingLoot) {
      if (typeof advanceLootQueue === "function") advanceLootQueue();
      else store.pendingLoot = null;
      saveState();
      syncUI();
    }
    const row = leaveBtn.closest(".loot-row, .loot-opt-row, .inline-loot-row, .notice-row");
    if (row) row.remove();
  }, true);
}

// window.__ewShortcutGateBound = true;

if (typeof document !== "undefined" && !window.__ewQuestCardTurnInBound) {
  window.__ewQuestCardTurnInBound = true;
  document.addEventListener("click", (ev) => {
    const btn = ev.target?.closest?.("[data-quest-card-turnin]");
    if (!btn) return;
    const leadId = btn.dataset.questCardTurnin;
    if (String(leadId || "").startsWith("ch_gate_lair_")) return;
    ev.preventDefault();
    const findLead = () => (store.leads || []).find((l) => l && typeof l === "object" && l.id === leadId);
    const lead = findLead();
    if (!lead) return;

    if (typeof turnInContract === "function") {
      try { turnInContract(leadId); } catch (_) {}
    }

    if (findLead()) {
      const idx = (store.leads || []).findIndex((l) => l && typeof l === "object" && l.id === leadId);
      if (idx !== -1) store.leads.splice(idx, 1);

      const rewards = [];
      const copper = Number(lead.rewardCopper || 0);
      if (copper > 0 && typeof getCopper === "function" && typeof setCopper === "function") {
        setCopper(getCopper() + copper);
        rewards.push(typeof fmtCoinsShort === "function" ? fmtCoinsShort(copper) : `${(copper / 100).toFixed(2)} GP`);
      }
      if (lead.rewardItem && typeof addItemToBackpack === "function") {
        addItemToBackpack(lead.rewardItem, 1);
        rewards.push(lead.rewardItem);
      }
      if (lead.venueNodeId) {
        if (!Array.isArray(store.completedContracts)) store.completedContracts = [];
        const prefix = `${lead.venueNodeId}#`;
        const seqDone = store.completedContracts.filter((x) => x === lead.venueNodeId || String(x).startsWith(prefix)).length;
        store.completedContracts.push(`${lead.venueNodeId}#${seqDone}`);
      }
      const msg = rewards.length
        ? `✅ Turned in "${lead.text}"! Received ${rewards.join(" + ")}.`
        : `✅ Turned in "${lead.text}"!`;
      if (typeof flashNotice === "function") flashNotice(msg, 3400);
      else if (typeof showNotice === "function") showNotice(msg);
      if (typeof setTicker === "function") setTicker(msg);
    }

    if (typeof saveState === "function") saveState();
    if (typeof syncUI === "function") syncUI();
  }, true);
}

if (typeof window !== "undefined" && !window.__ewFormalChapterQuestSync) {
  window.__ewFormalChapterQuestSync = true;

  function syncChapterGateFormalQuest() {
    const g = store.chapterGate;
    if (!Array.isArray(store.leads)) store.leads = [];

    // Purge any stale chapter-gate quests from already-cleared chapters
    const curCh = Number(g?.chapter) || 1;
    store.leads = store.leads.filter((l) => {
      if (!l || typeof l !== "object") return false;
      const m = String(l.id || "").match(/^ch_gate_lair_(\d+)$/);
      const lCh = Number(l.chapterGate || (m ? m[1] : 0));
      if (!lCh) return true;
      if (lCh < curCh) return false;
      if (lCh === curCh && g?.stage === "cleared") return false;
      return true;
    });

    if (!g || (g.stage !== "boss_active" && g.stage !== "ready_to_turn_in")) return;
    if (g.stage === "boss_active" && !g.questAccepted) return;

    const leadId = `ch_gate_lair_${g.chapter}`;
    let lead = store.leads.find((l) => l && typeof l === "object" && l.id === leadId);
    const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
    const dest = { q: g.targetQ ?? 0, r: g.targetR ?? 0 };
    const bearing = typeof compassBearing === "function" ? compassBearing(pos, dest) : (g.lairDir || "SE");
    const dist = typeof axialDist === "function" ? axialDist(pos, dest) : (g.lairDist || 11);

    if (!lead) {
      lead = { id: leadId, tracked: true };
      store.leads.unshift(lead);
    }
    lead.kind = "contract";
    lead.isMainQuest = true;
    lead.chapterGate = g.chapter;
    lead.status = g.stage === "ready_to_turn_in" ? "ready" : "active";
    lead.text = g.stage === "ready_to_turn_in"
      ? `Ch. ${g.chapter}: Return ${g.targetItem} to ${g.turnInNpc || g.contactNpc}`
      : `Ch. ${g.chapter}: ${g.title} — Slay ${g.bossName} at ${g.lairName}`;
    lead.targetQ = g.targetQ;
    lead.targetR = g.targetR;
    lead.targetName = g.lairName;
    lead.turnInName = g.turnInNpc || g.contactNpc || "Aldervale";
    lead.turnInQ = typeof g.turnInQ === "number" ? g.turnInQ : 0;
    lead.turnInR = typeof g.turnInR === "number" ? g.turnInR : 0;
    lead.rewardCopper = Number(g.rewardCopper || 600);
    lead.rewardXP = Number(g.rewardXP || 50);
    lead.dir = bearing;
    lead.dist = dist;
  }

  window.syncChapterGateFormalQuest = syncChapterGateFormalQuest;

  setTimeout(() => {
    try { syncChapterGateFormalQuest(); if (typeof syncUI === "function") syncUI(); } catch (_) {}
  }, 600);

  document.addEventListener("click", (ev) => {
    if (ev.target?.closest?.("#btn-leads, #leads-btn, [data-open-leads]")) {
      try { syncChapterGateFormalQuest(); } catch (_) {}
    }
    const turnInBtn = ev.target?.closest?.("[data-quest-card-turnin]");
    if (turnInBtn && String(turnInBtn.dataset.questCardTurnin || "").startsWith("ch_gate_lair_")) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      const res = typeof turnInChapterGate === "function" ? turnInChapterGate() : { ok: false, msg: "Turn-in unavailable." };
      if (typeof flashNotice === "function") flashNotice(res.ok ? `🏆 ${res.msg}` : res.msg, 4200);
      if (typeof setTicker === "function" && res.msg) setTicker(res.msg);
      try { syncChapterGateFormalQuest(); } catch (_) {}
      if (typeof renderChapterGateBanner === "function") renderChapterGateBanner();
      if (typeof syncUI === "function") syncUI();
    }
  }, true);
}

if (typeof window !== "undefined" && !window.__ewChapterQuestOfferInstalled) {
  window.__ewChapterQuestOfferInstalled = true;

  const _qEsc = (s) => String(s ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

  window.openChapterQuestOfferModal = function (g) {
    if (!g) return;
    const old = document.getElementById("ew-chapter-quest-offer");
    if (old) old.remove();

    const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
    const hasCoords = typeof g.targetQ === "number" && typeof g.targetR === "number";
    const dest = hasCoords ? { q: g.targetQ, r: g.targetR } : null;
    const bearing = dest && typeof compassBearing === "function" ? compassBearing(pos, dest) : (g.lairDir || "SE");
    const dist = dest && typeof axialDist === "function" ? axialDist(pos, dest) : (g.lairDist || 11);
    const briefing = String(g.briefing || "")
      .replace(/\{bearing\}/g, bearing)
      .replace(/\{dist\}/g, String(dist));
    const gp = (Number(g.rewardCopper || 600) / 100).toFixed(2);
    const xp = Number(g.rewardXP || 50);

    const wrap = document.createElement("div");
    wrap.id = "ew-chapter-quest-offer";
    wrap.style.cssText = "position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,0.72);display:flex;align-items:center;justify-content:center;padding:16px;";
    wrap.innerHTML = `
      <div style="width:100%;max-width:460px;background:#111827;border:2px solid #eab308;border-radius:12px;padding:18px 20px;color:#f3f4f6;box-shadow:0 20px 50px rgba(0,0,0,0.7);font-family:inherit;">
        <div style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#fde047;font-weight:700;">
          Chapter ${g.chapter} Main Quest · ${_qEsc(g.contactNpc || "Local Scout")}
        </div>
        <h3 style="margin:6px 0 10px;font-size:1.2rem;color:#fff;">📜 ${_qEsc(g.title || "Main Quest")}</h3>
        <p style="margin:0 0 12px;font-size:0.92rem;line-height:1.45;color:#d1d5db;font-style:italic;">"${_qEsc(briefing)}"</p>
        <div style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);border-radius:8px;padding:10px 12px;font-size:0.86rem;line-height:1.5;margin-bottom:14px;">
          <div><strong style="color:#fde047;">Objective:</strong> Slay <strong>${_qEsc(g.bossName)}</strong> inside <strong>${_qEsc(g.lairName)}</strong> (${_qEsc(bearing)}, ~${dist} hexes)</div>
          <div><strong style="color:#fde047;">Turn In:</strong> ${_qEsc(g.turnInNpc || g.contactNpc || "Local Scout")} (Aldervale)</div>
          <div><strong style="color:#86efac;">Reward:</strong> ${gp} GP + ${xp} XP</div>
        </div>
        <div style="display:flex;gap:10px;justify-content:flex-end;">
          <button type="button" id="ew-qoffer-decline" style="background:#1f2937;color:#d1d5db;border:1px solid #4b5563;border-radius:8px;padding:8px 14px;cursor:pointer;font-weight:600;">Not Now</button>
          <button type="button" id="ew-qoffer-accept" style="background:#166534;color:#dcfce7;border:1px solid #4ade80;border-radius:8px;padding:8px 16px;cursor:pointer;font-weight:700;">📜 Accept Quest</button>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);

    const close = () => wrap.remove();
    wrap.addEventListener("click", (e) => { if (e.target === wrap) close(); });
    wrap.querySelector("#ew-qoffer-decline").addEventListener("click", close);
    wrap.querySelector("#ew-qoffer-accept").addEventListener("click", () => {
      g.questAccepted = true;
      if (g.stage !== "boss_active" || typeof g.targetQ !== "number" || typeof g.targetR !== "number") {
        if (typeof window.unlockChapterBossLair === "function") {
          window.unlockChapterBossLair(true);
        }
      }
      const pNow = store.atlasState?.playerPos || { q: 0, r: 0 };
      const dNow = { q: g.targetQ ?? 0, r: g.targetR ?? 0 };
      const bNow = typeof compassBearing === "function" ? compassBearing(pNow, dNow) : (g.lairDir || "SE");
      const distNow = typeof axialDist === "function" ? axialDist(pNow, dNow) : (g.lairDist || 11);

      if (!Array.isArray(store.leads)) store.leads = [];
      store.leads.forEach((l) => { if (l && typeof l === "object") l.tracked = false; });
      const leadId = `ch_gate_lair_${g.chapter}`;
      store.leads = store.leads.filter((l) => l && l.id !== leadId);
      store.leads.unshift({
        id: leadId,
        kind: "contract",
        isMainQuest: true,
        chapterGate: g.chapter,
        status: "active",
        tracked: true,
        text: `Ch. ${g.chapter}: ${g.title} — Slay ${g.bossName} at ${g.lairName}`,
        targetQ: g.targetQ,
        targetR: g.targetR,
        targetName: g.lairName,
        turnInName: g.turnInNpc || g.contactNpc || "Local Scout",
        turnInQ: typeof g.turnInQ === "number" ? g.turnInQ : 0,
        turnInR: typeof g.turnInR === "number" ? g.turnInR : 0,
        rewardCopper: Number(g.rewardCopper || 600),
        rewardXP: Number(g.rewardXP || 50),
        dir: bNow,
        dist: distNow
      });

      if (typeof saveState === "function") saveState();
      if (typeof syncUI === "function") syncUI();
      if (typeof flashNotice === "function") {
        flashNotice(`📜 Quest Accepted: ${g.title} (${g.lairName}, ${bNow} · ~${distNow}h)`, 4200);
      }
      if (typeof setTicker === "function") {
        setTicker(`📜 Active Quest: ${g.lairName} (${bNow} · ${distNow}h)`);
      }
      close();
    });
  };

  // Wrap handleChapterGateNpcTalk so talking to Local Scout opens the Quest Offer prompt
  const _origGateTalk = window.handleChapterGateNpcTalk;
  if (typeof _origGateTalk === "function") {
    window.handleChapterGateNpcTalk = function (poiName) {
      const g = typeof ensureChapterGate === "function" ? ensureChapterGate() : store.chapterGate;
      const target = String(g?.contactNpc || "").toLowerCase();
      const spoke = String(poiName || "").toLowerCase();
      const matches = Boolean(target && spoke && (spoke.includes(target) || target.includes(spoke)));
      if (matches && (g.stage === "report_to_npc" || (g.stage === "boss_active" && !g.questAccepted))) {
        window.openChapterQuestOfferModal(g);
        return true;
      }
      return _origGateTalk.call(this, poiName);
    };
  }
}

if (typeof window !== "undefined" && !window.__ewPurgeSunkenCaptainDone) {
  window.__ewPurgeSunkenCaptainDone = true;
  setTimeout(() => {
    try {
      const isDup = (p) => Boolean(p && (
        String(p.name || "").toLowerCase() === "sunken captain" ||
        /^(quest_boss|enemy_boss)_ch_gate_lair_/i.test(String(p.id || "")) ||
        String(p.contractId || "").startsWith("ch_gate_lair_") ||
        String(p.questLeadId || "").startsWith("ch_gate_lair_")
      ));
      let dirty = false;
      if (Array.isArray(viewState?.pois)) {
        const before = viewState.pois.length;
        viewState.pois = viewState.pois.filter((p) => !isDup(p));
        if (viewState.pois.length !== before) dirty = true;
      }
      const maps = store?.atlasState?.submaps || store?.submaps;
      if (maps && typeof maps === "object") {
        for (const m of Object.values(maps)) {
          if (Array.isArray(m?.pois)) {
            const before = m.pois.length;
            m.pois = m.pois.filter((p) => !isDup(p));
            if (m.pois.length !== before) dirty = true;
          }
        }
      }
      if (dirty) {
        if (typeof saveState === "function") saveState();
        if (typeof syncUI === "function") syncUI();
      }
    } catch (_) {}
  }, 400);
}

if (typeof window !== "undefined" && !window.__ewVernaTurnInUnified) {
  window.__ewVernaTurnInUnified = true;

  window.turnInMotherVernaDebt = function () {
    const debtLead = (typeof ensureResurrectionDebtContract === "function" ? ensureResurrectionDebtContract() : null)
      || (store.leads || []).find((l) => l && (l.debtContract || /mother verna/i.test(String(l.turnInName || l.debtGiver || ""))));
    if (!debtLead) return false;
    if (debtLead.status !== "ready" && !debtLead.collected) return false;

    const itemName = debtLead.debtItem || "Ironwort Root";
    if (typeof _removeDebtItem === "function") {
      _removeDebtItem(store.character, itemName);
    } else if (typeof consumeNamedBackpackItem === "function") {
      consumeNamedBackpackItem(itemName, 1);
    }

    if (Array.isArray(store.leads)) {
      store.leads = store.leads.filter((l) => !(l && (
        l.id === debtLead.id ||
        l.debtContract ||
        /mother verna/i.test(String(l.turnInName || l.debtGiver || ""))
      )));
    }
    if (store.character) {
      store.character.debtQuest = "";
      delete store.character.debtStepsLeft;
      delete store.character.debtTarget;
      if (Array.isArray(store.character.slots?.backpack)) {
        while (store.character.slots.backpack.length < 10) store.character.slots.backpack.push("");
      }
    }

    const hp = document.getElementById("hud-debt-pill");
    if (hp) hp.style.display = "none";
    const db = document.getElementById("debt-bar");
    if (db) db.classList.add("hidden");

    const msg = `Mother Verna takes the ${itemName} and traces a brief ward over your brow. "Your debt to the hearth is settled. Walk lighter, traveler."`;
    if (typeof pushLocalDmLine === "function") {
      pushLocalDmLine(msg);
    } else if (Array.isArray(store.history)) {
      store.history.push(`DM: ${msg}`);
    }
    if (typeof setDrawerOpen === "function") setDrawerOpen(true);
    if (typeof renderDrawer === "function") renderDrawer("", false);
    if (typeof setTicker === "function") setTicker(`Turned in ${itemName} to Mother Verna — Resurrection Debt lifted!`);
    if (typeof flashNotice === "function") flashNotice(`✨ Resurrection Debt lifted! Handed ${itemName} to Mother Verna.`, 4200);
    else if (typeof showNotice === "function") showNotice(`✨ Resurrection Debt lifted! Handed ${itemName} to Mother Verna.`);
    if (typeof saveState === "function") saveState();
    if (typeof syncUI === "function") syncUI();
    return true;
  };

  document.addEventListener("click", (ev) => {
    const btn = ev.target?.closest?.("[data-verna-turnin]");
    if (!btn) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    window.turnInMotherVernaDebt();
  }, true);
}

if (typeof window !== "undefined" && !window.__ewPurgeBogusChestBossDone) {
  window.__ewPurgeBogusChestBossDone = true;
  setTimeout(() => {
    try {
      const isBogus = (p) => {
        if (!p || !String(p.id || "").startsWith("enemy_boss_")) return false;
        const matchedLead = (store.leads || []).find((l) => l && l.id === p.contractId);
        if (matchedLead && (matchedLead.objectiveType || matchedLead.chapterGate || matchedLead.isMainQuest)) return true;
        return /^(recover|clear|slay|hunt|purge|quest:)\b/i.test(String(p.name || ""));
      };
      let dirty = false;
      if (Array.isArray(viewState?.pois)) {
        const before = viewState.pois.length;
        viewState.pois = viewState.pois.filter((p) => !isBogus(p));
        if (viewState.pois.length !== before) dirty = true;
      }
      const maps = store?.atlasState?.submaps || store?.submaps;
      if (maps && typeof maps === "object") {
        for (const m of Object.values(maps)) {
          if (Array.isArray(m?.pois)) {
            const before = m.pois.length;
            m.pois = m.pois.filter((p) => !isBogus(p));
            if (m.pois.length !== before) dirty = true;
          }
        }
      }
      if (dirty) {
        if (typeof saveState === "function") saveState();
        if (typeof syncUI === "function") syncUI();
      }
    } catch (_) {}
  }, 450);
}

// ============================================================================
// 3-Tier RPG Dialogue Strip UX Overhaul (Non-Shop Drawer Only)
// ============================================================================
if (typeof window !== "undefined" && !window.__ewRpgDialogueV2) {
  window.__ewRpgDialogueV2 = true;

  if (!document.getElementById("ew-rpg-dialogue-v2-style")) {
    const st = document.createElement("style");
    st.id = "ew-rpg-dialogue-v2-style";
    st.textContent = `
      /* 3-Tier Single-Column RPG Dialogue Strip (preserves shop/venue drawers) */
      #story-drawer:not(.ew-has-venue) {
        padding: 12px 18px 12px !important;
        background: linear-gradient(180deg, rgba(16, 15, 13, 0.96) 0%, rgba(10, 10, 9, 0.98) 100%) !important;
        border-top: 1px solid rgba(212, 175, 55, 0.38) !important;
        box-shadow: 0 -14px 40px rgba(0, 0, 0, 0.72) !important;
      }
      #story-drawer:not(.ew-has-venue) .drawer-body {
        display: flex !important;
        flex-direction: column !important;
        gap: 9px !important;
        max-width: 960px !important;
        margin: 0 auto !important;
        padding: 0 !important;
        overflow: visible !important;
      }

      /* Tier 1: Speaker Header */
      #ew-speaker-header {
        display: flex;
        align-items: baseline;
        gap: 8px;
        padding-right: 32px;
        min-height: 20px;
      }
      #story-drawer.ew-has-venue #ew-speaker-header,
      #ew-speaker-header.empty {
        display: none !important;
      }
      .ew-speaker-name {
        font-size: 0.78rem;
        font-weight: 800;
        letter-spacing: 0.09em;
        text-transform: uppercase;
        color: #facc15;
      }
      .ew-speaker-role {
        font-size: 0.76rem;
        font-weight: 500;
        color: #94a3b8;
      }
      .ew-speaker-dot {
        color: rgba(148, 163, 184, 0.45);
        font-size: 0.75rem;
      }

      /* Tier 2A: Dialogue & Narration Typography */
      #story-drawer:not(.ew-has-venue) #latest-exchange {
        margin: 0 !important;
        padding: 0 !important;
        background: transparent !important;
        border: none !important;
        min-height: 0 !important;
      }
      #story-drawer:not(.ew-has-venue) #latest-exchange .log-card.dm {
        margin: 0 !important;
        padding: 0 !important;
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
        font-size: 0.98rem !important;
        line-height: 1.52 !important;
        color: #a8a29e !important;
        font-style: italic;
      }
      #story-drawer:not(.ew-has-venue) #latest-exchange .ew-dm-quote {
        color: #faf5e8 !important;
        font-style: normal !important;
        font-weight: 500;
      }
      #story-drawer:not(.ew-has-venue) .dm-voice-bar {
        display: inline-flex !important;
        margin-top: 6px !important;
        padding-top: 0 !important;
        border-top: none !important;
        opacity: 0.72;
      }
      #story-drawer:not(.ew-has-venue) .dm-voice-bar:hover {
        opacity: 1;
      }
      #story-drawer:not(.ew-has-venue) .dm-voice-btn {
        padding: 2px 8px !important;
        font-size: 10.5px !important;
        border-radius: 999px !important;
      }

      /* Tier 2B: Unified Horizontal Action Pill Row */
      #story-drawer:not(.ew-has-venue) .ew-right-col {
        display: flex !important;
        flex-direction: row !important;
        flex-wrap: wrap !important;
        align-items: center !important;
        gap: 7px !important;
        width: 100% !important;
        max-width: none !important;
        margin: 2px 0 0 !important;
        padding: 0 !important;
        border: none !important;
        background: transparent !important;
      }
      #story-drawer:not(.ew-has-venue) #quick-actions,
      #story-drawer:not(.ew-has-venue) #roll-choices,
      #story-drawer:not(.ew-has-venue) .ew-npc-pills {
        display: contents !important;
      }
      #story-drawer:not(.ew-has-venue) .ew-pill-btn,
      #story-drawer:not(.ew-has-venue) #quick-actions .qa-btn,
      #story-drawer:not(.ew-has-venue) #roll-choices .qa-btn {
        display: inline-flex !important;
        align-items: center !important;
        gap: 6px !important;
        width: auto !important;
        margin: 0 !important;
        padding: 6px 12px !important;
        border-radius: 999px !important;
        background: rgba(30, 32, 38, 0.92) !important;
        border: 1px solid rgba(148, 163, 184, 0.28) !important;
        color: #f1f5f9 !important;
        font-size: 0.82rem !important;
        font-weight: 600 !important;
        line-height: 1.2 !important;
        cursor: pointer !important;
        transition: border-color 0.14s ease, background 0.14s ease, transform 0.1s ease !important;
      }
      #story-drawer:not(.ew-has-venue) .ew-pill-btn:hover,
      #story-drawer:not(.ew-has-venue) #quick-actions .qa-btn:hover,
      #story-drawer:not(.ew-has-venue) #roll-choices .qa-btn:hover {
        background: rgba(51, 55, 66, 0.98) !important;
        border-color: rgba(250, 204, 21, 0.65) !important;
        color: #fefce8 !important;
      }
      #story-drawer:not(.ew-has-venue) .ew-pill-primary {
        background: rgba(120, 82, 16, 0.34) !important;
        border-color: rgba(250, 204, 21, 0.65) !important;
        color: #fef08a !important;
      }
      #story-drawer:not(.ew-has-venue) .ew-pill-recruit {
        border-color: rgba(56, 189, 248, 0.45) !important;
        color: #bae6fd !important;
      }
      .ew-pill-tag {
        font-size: 0.72rem;
        opacity: 0.82;
        padding-left: 4px;
        border-left: 1px solid rgba(148, 163, 184, 0.3);
      }

      /* Leads Dropdown Pop-Up Pill */
      .ew-leads-drop {
        position: relative;
        display: inline-block;
      }
      .ew-leads-drop > summary {
        list-style: none;
      }
      .ew-leads-drop > summary::-webkit-details-marker {
        display: none;
      }
      .ew-leads-menu {
        position: absolute;
        bottom: calc(100% + 6px);
        left: 0;
        z-index: 1200;
        min-width: 240px;
        max-width: 340px;
        padding: 6px;
        border-radius: 10px;
        background: #141519;
        border: 1px solid rgba(250, 204, 21, 0.4);
        box-shadow: 0 12px 30px rgba(0, 0, 0, 0.72);
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .ew-lead-item {
        width: 100%;
        text-align: left;
        padding: 6px 9px;
        border-radius: 6px;
        border: 1px solid transparent;
        background: rgba(30, 32, 40, 0.75);
        color: #e2e8f0;
        font-size: 0.8rem;
        font-weight: 500;
        cursor: pointer;
      }
      .ew-lead-item:hover {
        background: rgba(51, 55, 68, 0.95);
        border-color: rgba(250, 204, 21, 0.45);
        color: #fef08a;
      }

      /* Tier 3: Slim Full-Width Single-Line Action Input */
      #story-drawer:not(.ew-has-venue) .ew-composer-wrap {
        display: flex !important;
        align-items: center !important;
        width: 100% !important;
        gap: 8px !important;
        margin-top: 2px !important;
        padding-top: 8px !important;
        border-top: 1px solid rgba(255, 255, 255, 0.08) !important;
        box-sizing: border-box !important;
      }
      #story-drawer:not(.ew-has-venue) #action-input {
        flex: 1 1 auto !important;
        width: 100% !important;
        min-width: 0 !important;
        height: 38px !important;
        min-height: 38px !important;
        max-height: 38px !important;
        padding: 8px 12px !important;
        border-radius: 8px !important;
        font-size: 0.88rem !important;
        line-height: 1.35 !important;
        background: rgba(20, 21, 26, 0.9) !important;
        border: 1px solid rgba(148, 163, 184, 0.22) !important;
        resize: none !important;
        overflow: hidden !important;
        white-space: nowrap !important;
        box-sizing: border-box !important;
      }
      #story-drawer:not(.ew-has-venue) #action-input:focus {
        border-color: rgba(250, 204, 21, 0.55) !important;
        outline: none !important;
      }
      #story-drawer:not(.ew-has-venue) #btn-send {
        flex: 0 0 auto !important;
        height: 38px !important;
        min-height: 38px !important;
        padding: 0 18px !important;
        border-radius: 8px !important;
        font-size: 0.86rem !important;
        font-weight: 700 !important;
      }
    `;
    document.head.appendChild(st);
  }

  function syncSpeakerHeader() {
    const drawer = document.getElementById("story-drawer");
    if (!drawer) return;
    const body = drawer.querySelector(".drawer-body");
    if (!body) return;

    let hdr = document.getElementById("ew-speaker-header");
    if (!hdr) {
      hdr = document.createElement("div");
      hdr.id = "ew-speaker-header";
      body.insertBefore(hdr, body.firstChild);
    }


    if (store.activeVenue) {
      hdr.className = "empty";
      return;
    }

    const talk = store.activeInterlocutor;
    let name = "";
    let role = "";
    if (talk && talk.name) {
      const raw = String(talk.name).trim();
      const commaIdx = raw.indexOf(",");
      if (commaIdx > 0) {
        name = raw.slice(0, commaIdx).trim();
        role = raw.slice(commaIdx + 1).trim();
      } else {
        name = raw;
        role = talk.location && talk.location !== raw ? talk.location : "";
      }
    } else if (viewState?.submapTitle && viewState.mode !== "overworld") {
      name = viewState.submapTitle;
      role = "";
    }

    if (!name) {
      hdr.className = "empty";
      hdr.innerHTML = "";
      return;
    }

    const sig = `${name}|${role}`;
    if (hdr.dataset.sig === sig) return;
    hdr.dataset.sig = sig;
    hdr.className = "";
    hdr.innerHTML = role
      ? `<span class="ew-speaker-name">${esc(name)}</span><span class="ew-speaker-dot">·</span><span class="ew-speaker-role">${esc(role)}</span>`
      : `<span class="ew-speaker-name">${esc(name)}</span>`;
  }

  setInterval(syncSpeakerHeader, 250);
  syncSpeakerHeader();
}

// ============================================================================
// Easy-Click Close Controls (Composer Close Button + Larger Top-Right Pill + Space)
// ============================================================================
if (typeof window !== "undefined" && !window.__ewEasyCloseBound) {
  window.__ewEasyCloseBound = true;

  if (!document.getElementById("ew-easy-close-style")) {
    const st = document.createElement("style");
    st.id = "ew-easy-close-style";
    st.textContent = `
      #ew-strip-close {
        position: absolute !important;
        top: 10px !important;
        right: 12px !important;
        width: auto !important;
        height: 30px !important;
        min-width: 72px !important;
        padding: 0 12px !important;
        border-radius: 999px !important;
        background: rgba(30, 32, 40, 0.92) !important;
        border: 1px solid rgba(148, 163, 184, 0.35) !important;
        color: #e2e8f0 !important;
        font-size: 0.78rem !important;
        font-weight: 700 !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        gap: 5px !important;
        cursor: pointer !important;
        z-index: 20 !important;
        transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease !important;
      }
      #ew-strip-close:hover {
        background: rgba(127, 29, 29, 0.85) !important;
        border-color: #f87171 !important;
        color: #fff !important;
      }
      #ew-composer-close {
        flex: 0 0 auto !important;
        height: 38px !important;
        min-height: 38px !important;
        padding: 0 16px !important;
        border-radius: 8px !important;
        background: rgba(30, 32, 40, 0.92) !important;
        border: 1px solid rgba(148, 163, 184, 0.32) !important;
        color: #cbd5e1 !important;
        font-size: 0.86rem !important;
        font-weight: 700 !important;
        cursor: pointer !important;
        transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease !important;
      }
      #ew-composer-close:hover {
        background: rgba(51, 55, 68, 0.98) !important;
        border-color: rgba(250, 204, 21, 0.55) !important;
        color: #fefce8 !important;
      }
    `;
    document.head.appendChild(st);
  }

  function syncEasyCloseControls() {
    const closeTop = document.getElementById("ew-strip-close");
    if (closeTop && closeTop.textContent !== "Close ✕") {
      closeTop.textContent = "Close ✕";
      closeTop.title = "Close (Esc or Space)";
    }

    const drawer = document.getElementById("story-drawer");
    const wrap = drawer?.querySelector(".ew-composer-wrap");
    if (wrap && !document.getElementById("ew-composer-close")) {
      const btn = document.createElement("button");
      btn.id = "ew-composer-close";
      btn.type = "button";
      btn.textContent = "Close";
      btn.title = "Close (Esc or Space)";
      btn.onclick = () => { if (typeof setDrawerOpen === "function") setDrawerOpen(false); };
      wrap.appendChild(btn);
    }
  }

  setInterval(syncEasyCloseControls, 250);
  syncEasyCloseControls();
}

// ============================================================================
// Auto-Exit Cleared Tight Pocket Ambush Rooms After Search/Loot Completes
// ============================================================================
if (typeof window !== "undefined" && !window.__ewPocketAutoExitV2) {
  window.__ewPocketAutoExitV2 = true;
  let _pocketAutoExitTimer = null;

  function _isClearedTightPocket() {
    if (combat.active || viewState.mode !== "explore") return false;
    const isPocket = viewState.submapTemplate === "encounter_room"
      || String(viewState.submapKey || "").startsWith("enc:")
      || /tight pocket/i.test(String(viewState.submapTitle || ""));
    if (!isPocket) return false;
    return !(viewState.pois || []).some((p) => p && p.kind === "enemy");
  }

  function _hasAnythingLeftToDoInPocket() {
    if ((Number(store.pendingCoinsCopper) || 0) > 0) return true;
    if (store.pendingLoot) return true;
    if (Array.isArray(store.pendingLootQueue) && store.pendingLootQueue.length > 0) return true;
    const hasSearchBtn = (store.quickActions || []).some((a) =>
      /\b(search|loot)\b/i.test(String(a?.label || ""))
    );
    if (hasSearchBtn) return true;
    return false;
  }

  window.maybeAutoExitEncounterPocket = function (delayMs = 250) {
    if (!_isClearedTightPocket()) return false;
    if (_hasAnythingLeftToDoInPocket()) return false;

    const lastDm = (store.history || []).slice(-2).join(" ");
    const searched = Boolean(
      store._pocketSearched ||
      store._areaSearchedThisFight ||
      /you search the area|you uncovered/i.test(lastDm)
    );
    if (!searched) return false;

    if (_pocketAutoExitTimer) clearTimeout(_pocketAutoExitTimer);
    _pocketAutoExitTimer = setTimeout(() => {
      _pocketAutoExitTimer = null;
      if (!_isClearedTightPocket() || _hasAnythingLeftToDoInPocket()) return;
      store._pocketSearched = false;
      const doReturn = () => {
        if (typeof setDrawerOpen === "function") setDrawerOpen(false);
        if (typeof clearStoryAndActionsPanel === "function") clearStoryAndActionsPanel("exit_overworld");
        const outHex = exitToOverworld();
        if (typeof syncUI === "function") syncUI();
        if (outHex && typeof setTicker === "function") {
          setTicker(`Returned to the overworld (${outHex.q}, ${outHex.r}).`);
        }
      };
      if (typeof runMapFadeTransition === "function") {
        void runMapFadeTransition(doReturn);
      } else {
        doReturn();
      }
    }, Math.max(0, Number(delayMs) || 0));
    return true;
  };

  // Belt-and-suspenders: check after any Take/Leave click in case another handler ran
  document.addEventListener("click", (ev) => {
    if (ev.target?.closest?.("[data-loot-slot], [data-collect-coins], [data-leave-coins]")) {
      setTimeout(() => window.maybeAutoExitEncounterPocket(200), 60);
    }
  });
}

// ============================================================================
// Dialogue Strip Visual Polish v3 (Unified 8px Buttons, Crisp Hierarchy)
// ============================================================================
if (typeof window !== "undefined" && !window.__ewDialoguePolishV3) {
  window.__ewDialoguePolishV3 = true;

  if (!document.getElementById("ew-dialogue-polish-v3-style")) {
    const st = document.createElement("style");
    st.id = "ew-dialogue-polish-v3-style";
    st.textContent = `
      /* Hide redundant top-right Close when bottom composer Close is visible */
      #story-drawer:not(.ew-has-venue) #ew-strip-close {
        display: none !important;
      }

      /* Tighter, grounded card layout */
      #story-drawer:not(.ew-has-venue) {
        padding: 14px 20px 14px !important;
      }
      #story-drawer:not(.ew-has-venue) .drawer-body {
        gap: 10px !important;
      }

      /* Upright warm ivory for plain narration; italic muted only for stage directions beside quotes */
      #story-drawer:not(.ew-has-venue) #latest-exchange .log-card.dm {
        color: #ede8dc !important;
        font-style: normal !important;
        font-size: 0.98rem !important;
        line-height: 1.5 !important;
      }
      #story-drawer:not(.ew-has-venue) #latest-exchange .log-card.dm.has-quote {
        color: #a8a29e !important;
        font-style: italic !important;
      }

      /* Collapse empty gap above action row */
      #story-drawer:not(.ew-has-venue) .ew-right-col {
        margin-top: 0 !important;
        gap: 8px !important;
      }
      #story-drawer:not(.ew-has-venue) .ew-right-col:empty {
        display: none !important;
      }

      /* Match all action buttons to Send / Close (8px radius, 36px height) */
      #story-drawer:not(.ew-has-venue) .ew-pill-btn,
      #story-drawer:not(.ew-has-venue) #quick-actions .qa-btn,
      #story-drawer:not(.ew-has-venue) #roll-choices .qa-btn,
      #story-drawer:not(.ew-has-venue) .ew-take-btn {
        height: 36px !important;
        min-height: 36px !important;
        padding: 0 14px !important;
        border-radius: 8px !important;
        font-size: 0.85rem !important;
        font-weight: 700 !important;
        background: rgba(30, 32, 40, 0.94) !important;
        border: 1px solid rgba(148, 163, 184, 0.32) !important;
        color: #e2e8f0 !important;
      }
      #story-drawer:not(.ew-has-venue) .ew-pill-btn:hover,
      #story-drawer:not(.ew-has-venue) #quick-actions .qa-btn:hover,
      #story-drawer:not(.ew-has-venue) #roll-choices .qa-btn:hover,
      #story-drawer:not(.ew-has-venue) .ew-take-btn:hover {
        background: rgba(51, 55, 68, 0.98) !important;
        border-color: rgba(250, 204, 21, 0.65) !important;
        color: #fefce8 !important;
      }
      #story-drawer:not(.ew-has-venue) .ew-pill-primary {
        background: rgba(120, 82, 16, 0.38) !important;
        border-color: rgba(250, 204, 21, 0.62) !important;
        color: #fde68a !important;
      }
      #story-drawer:not(.ew-has-venue) .ew-pill-primary:hover {
        background: rgba(161, 98, 7, 0.55) !important;
        border-color: #facc15 !important;
        color: #fefce8 !important;
      }

      /* Keep Send button crisp gold-accented when enabled */
      #story-drawer:not(.ew-has-venue) #btn-send:not(:disabled) {
        background: rgba(120, 82, 16, 0.45) !important;
        border-color: rgba(250, 204, 21, 0.65) !important;
        color: #fef08a !important;
      }
    `;
    document.head.appendChild(st);
  }
}

// ============================================================================
// Overworld Player Right-Click Context Menu (Field Actions)
// ============================================================================
if (typeof window !== "undefined" && !window.__ewPlayerOwMenuBound) {
  window.__ewPlayerOwMenuBound = true;

  function getOrCreatePlayerOwMenu() {
    let el = document.getElementById("player-ow-ctx-menu");
    if (!el) {
      el = document.createElement("div");
      el.id = "player-ow-ctx-menu";
      el.style.cssText = [
        "position:fixed", "z-index:2500", "min-width:210px", "padding:6px",
        "border-radius:10px", "background:#171512", "border:1px solid #d4af37",
        "box-shadow:0 10px 28px rgba(0,0,0,0.68)", "color:#f5ebd6",
        "font-family:system-ui,-apple-system,sans-serif", "font-size:13px",
        "display:none", "flex-direction:column", "gap:4px"
      ].join(";");
      document.body.appendChild(el);
    }
    return el;
  }

  window.hidePlayerOverworldMenu = function () {
    const el = document.getElementById("player-ow-ctx-menu");
    if (el) el.style.display = "none";
  };

  window.openPlayerOverworldMenu = function (clientX, clientY) {
    if (viewState.mode !== "overworld" || combat.active || !store.character) return;
    const c = store.character;
    const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
    const wq = wrapQ(pos.q);
    const info = typeof getOverworldHexInfo === "function" ? getOverworldHexInfo(wq, pos.r) : null;
    const trMode = c.transport?.mode || "foot";

    const canCamp = !store.encounterLocked && !isOnCivilizedLandmark();
    const canDismount = trMode === "horse";
    const canDisembark = trMode === "boat";
    const hi = c.hp < c.maxHp ? findHealItem() : null;
    const onRoad = typeof isRoadHex === "function" && isRoadHex(wq, pos.r);
    const hasWs = typeof hasWayStationAt === "function" && hasWayStationAt(wq, pos.r);
    const canWayStation = onRoad && !hasWs && !(info && info.isLandmark);
    const canRemoveRoad = onRoad || hasWs;

    const btnStyle = "width:100%;text-align:left;padding:6px 9px;border-radius:6px;border:1px solid #3f382e;background:#24201b;color:#f5ebd6;cursor:pointer;font-size:12.5px;font-weight:600;";
    const items = [];

    if (canCamp) {
      items.push(`<button type="button" data-ow-act="camp" style="${btnStyle}">⛺ Make Camp</button>`);
    }
    if (canDismount) {
      items.push(`<button type="button" data-ow-act="dismount" style="${btnStyle}">🐎 Dismount</button>`);
    }
    if (canDisembark) {
      items.push(`<button type="button" data-ow-act="disembark" style="${btnStyle}">⛵ Disembark</button>`);
    }
    if (hi) {
      const cleanName = typeof parseStackItem === "function" ? (parseStackItem(hi.name).base || hi.name) : hi.name;
      items.push(`<button type="button" data-ow-act="heal" style="${btnStyle}border-color:#166534;color:#bbf7d0;">🩹 Quick Heal (+${hi.heal} HP · ${esc(cleanName)})</button>`);
    }
    if (canWayStation) {
      items.push(`<button type="button" data-ow-act="waystation" style="${btnStyle}">🪧 Establish Way Station</button>`);
    }
    if (canRemoveRoad) {
      items.push(`<button type="button" data-ow-act="remove_road" style="${btnStyle}border-color:#57534e;color:#d6d3d1;">🧹 Remove Road</button>`);
    }

    const menu = getOrCreatePlayerOwMenu();
    const bodyHtml = items.length
      ? items.join("")
      : `<div style="padding:5px 7px;font-size:12px;color:#94a3b8;">No field actions available here.</div>`;

    menu.innerHTML = `
      <div style="padding:3px 6px 5px;border-bottom:1px solid rgba(212,175,55,0.3);font-weight:800;color:#fde047;font-size:12px;">
        ${esc(c.name || "Field Actions")}
      </div>
      ${bodyHtml}
    `;

    menu.style.display = "flex";
    const mw = 230, mh = 42 + Math.max(1, items.length) * 34;
    menu.style.left = `${Math.min(window.innerWidth - mw - 10, Math.max(8, clientX))}px`;
    menu.style.top = `${Math.min(window.innerHeight - mh - 10, Math.max(8, clientY))}px`;

    menu.onclick = (ev) => {
      const btn = ev.target?.closest ? ev.target.closest("[data-ow-act]") : null;
      if (!btn) return;
      const act = btn.dataset.owAct;
      window.hidePlayerOverworldMenu();

      if (act === "camp") {
        triggerOverworldCamp();
      } else if (act === "dismount" || act === "disembark") {
        handleManualDismount();
      } else if (act === "heal") {
        const healItem = findHealItem();
        if (healItem && store.character && store.character.hp < store.character.maxHp) {
          const before = store.character.hp;
          store.character.hp = Math.min(store.character.maxHp, store.character.hp + healItem.heal);
          restorePlayerSoak(Math.max(1, Math.ceil(healItem.heal / 2)));
          const usedName = consumeBackpackOne(healItem.idx) || healItem.name;
          playHealChime();
          flashNotice(`🩹 Used ${usedName} (+${store.character.hp - before} HP, ${store.character.hp}/${store.character.maxHp}).`, 2600);
          saveState();
          syncUI();
        }
      } else if (act === "waystation") {
        if (establishWayStation(wq, pos.r)) {
          saveState();
          syncUI();
          flashNotice("🪧 Way station established — future roads can connect here.", 2600);
          setTicker("🪧 Established a Way Station on the road.");
        }
      } else if (act === "remove_road") {
        if (removeRoadAtHex(wq, pos.r)) {
          saveState();
          syncUI();
          flashNotice("Cleared road from hex.", 1800);
        }
      }
    };
  };

  document.addEventListener("mousedown", (ev) => {
    const menu = document.getElementById("player-ow-ctx-menu");
    if (menu && menu.style.display !== "none" && !menu.contains(ev.target)) {
      window.hidePlayerOverworldMenu();
    }
  });
}


function syncOwIsoPerspective() {
  if (typeof document === "undefined") return;
  const cv = document.getElementById("game-canvas");
  if (!cv) return;
  const active = (typeof viewState !== "undefined" && viewState.mode === "overworld" && getOwViewMode() === "iso");
  if (cv.parentElement && cv.parentElement.style.overflow !== "hidden") {
    cv.parentElement.style.overflow = "hidden";
  }
  const want = active ? "perspective(1150px) rotateX(14deg) scale(1.16)" : "";
  if (cv.style.transform !== want) {
    cv.style.transformOrigin = "50% 56%";
    cv.style.transition = "transform 180ms ease-out";
    cv.style.transform = want;
  }
}

// Live 3-Way Overworld Projection Toggle (2.5D Hybrid / Fixed Isometric / 2D Flat)
(function mountOw25DToggle() {
  if (typeof document === "undefined" || document.getElementById("ew-ow25d-btn")) return;
  const btn = document.createElement("button");
  btn.id = "ew-ow25d-btn";
  btn.type = "button";
  btn.title = "Cycle Overworld View: 2.5D Hybrid → Fixed Isometric → 2D Flat";
  Object.assign(btn.style, {
    position: "fixed",
    right: "14px",
    bottom: "14px",
    zIndex: "940",
    padding: "6px 11px",
    borderRadius: "8px",
    border: "1px solid rgba(217, 179, 108, 0.55)",
    background: "rgba(22, 18, 14, 0.86)",
    color: "#f5e6c8",
    font: "700 12px system-ui, sans-serif",
    cursor: "pointer",
    boxShadow: "0 2px 10px rgba(0,0,0,0.4)",
    backdropFilter: "blur(4px)"
  });
  const ORDER = ["hybrid", "iso", "flat"];
  const LABELS = { hybrid: "⛰️ 2.5D", iso: "📐 Iso", flat: "🗺️ 2D" };
  const refreshLabel = () => {
    const m = getOwViewMode();
    btn.textContent = LABELS[m] || "⛰️ 2.5D";
    const stage = document.getElementById("game-stage");
    const inGame = Boolean(stage && !stage.classList.contains("hidden"));
    btn.style.display = (inGame && typeof viewState !== "undefined" && viewState.mode === "overworld") ? "block" : "none";
    syncOwIsoPerspective();
  };
  const syncHudOffsets = () => {
    const hudEl = document.getElementById("hud");
    if (!hudEl) return;
    const rect = hudEl.getBoundingClientRect();
    if (!rect || rect.height <= 0) return;
    const bottom = Math.ceil(rect.bottom);
    const root = document.documentElement.style;
    root.setProperty("--hud-drawer-top", `${bottom + 6}px`);
    root.setProperty("--hud-plaque-top", `${bottom + 8}px`);
    root.setProperty("--hud-ticker-top", `${bottom + 50}px`);
  };
  if (typeof ResizeObserver !== "undefined") {
    const hudEl = document.getElementById("hud");
    if (hudEl) new ResizeObserver(syncHudOffsets).observe(hudEl);
  }
  window.addEventListener("resize", syncHudOffsets);
  setTimeout(syncHudOffsets, 0);
  btn.addEventListener("click", () => {
    const cur = getOwViewMode();
    const next = ORDER[(ORDER.indexOf(cur) + 1) % ORDER.length];
    window.__ewOwViewMode = next;
    window.__ewOw25D = next !== "flat";
    try {
      localStorage.setItem("ew_ow_view_mode", next);
      localStorage.setItem("ew_ow_25d", next === "flat" ? "0" : "1");
    } catch (_) {}
    if (typeof updateCameraTarget === "function") updateCameraTarget(true);
    refreshLabel();
  });
  document.body.appendChild(btn);
  setInterval(refreshLabel, 400);
  refreshLabel();
})();


// FIX_RECRUIT_MODAL_HIRE: #ew-recruit-modal lives on document.body outside the drawer
document.addEventListener("click", (ev) => {
  const modal = document.getElementById("ew-recruit-modal");
  if (!modal) return;
  const hireBtn = ev.target?.closest?.("#ew-recruit-modal [data-hire-merc], #ew-recruit-modal [data-merc-hire]");
  if (!hireBtn || hireBtn.disabled) return;
  ev.preventDefault();
  ev.stopPropagation();
  hireMercenary(hireBtn.dataset.hireMerc || hireBtn.dataset.mercHire);
  syncUI();
}, true);


function showCompanionSaveOutcomeModal({ passed, title, rollLine, d20, detail }) {
  const existing = document.getElementById("ew-comp-save-modal");
  if (existing) existing.remove();
  const accent = passed ? "#22c55e" : "#ef4444";
  const badgeBg = passed ? "rgba(20, 83, 45, 0.9)" : "rgba(127, 29, 29, 0.9)";
  const badgeTxt = passed ? (d20 === 20 ? "NATURAL 20 · SUCCESS" : "SAVE PASSED") : (d20 === 1 ? "NATURAL 1 · FAILED" : "SAVE FAILED");
  const icon = passed ? "🤝" : "👋";

  const overlay = document.createElement("div");
  overlay.id = "ew-comp-save-modal";
  overlay.style.cssText = "position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(9,9,11,0.72);backdrop-filter:blur(3px);padding:1rem;";
  overlay.innerHTML = `
    <div style="width:min(420px,92vw);background:#18181b;border:2px solid ${accent};border-radius:14px;padding:1.25rem 1.35rem;box-shadow:0 20px 50px rgba(0,0,0,0.75);text-align:center;color:#f4f4f5;font-family:system-ui,sans-serif;">
      <div style="font-size:2.1rem;line-height:1;margin-bottom:0.45rem;">${icon}</div>
      <div style="display:inline-block;padding:0.2rem 0.65rem;border-radius:999px;background:${badgeBg};border:1px solid ${accent};color:#fff;font-size:0.74rem;font-weight:800;letter-spacing:0.06em;margin-bottom:0.65rem;">${badgeTxt}</div>
      <h3 style="margin:0 0 0.5rem;font-size:1.2rem;font-weight:800;color:#fff;">${esc(title)}</h3>
      <div style="display:inline-block;padding:0.35rem 0.75rem;border-radius:8px;background:#27272a;border:1px solid #3f3f46;color:#fde68a;font-size:0.86rem;font-weight:700;margin-bottom:0.75rem;">🎲 ${esc(rollLine)}</div>
      <p style="margin:0 0 1.1rem;font-size:0.92rem;line-height:1.45;color:#d4d4d8;">${esc(detail)}</p>
      <button type="button" id="ew-comp-save-ok" style="padding:0.55rem 1.4rem;border-radius:8px;border:1px solid ${accent};background:${accent};color:#09090b;font-weight:800;font-size:0.92rem;cursor:pointer;">Continue</button>
    </div>
  `;
  const close = () => {
    overlay.remove();
    document.removeEventListener("keydown", onKey);
  };
  const onKey = (ev) => { if (ev.key === "Escape" || ev.key === "Enter") close(); };
  overlay.addEventListener("click", (ev) => {
    if (ev.target === overlay || ev.target?.closest?.("#ew-comp-save-ok")) close();
  });
  document.addEventListener("keydown", onKey);
  document.body.appendChild(overlay);
}

window.addEventListener("elderwild-comp-levelup", (ev) => {
  const list = ev?.detail?.leveled || [];
  if (!list.length) return;
  const txt = list.map((x) => `${x.name} reached Lv ${x.level}! (+2 HP, +1 combat stat, +10 Loyalty)`).join(" · ");
  if (typeof flashNotice === "function") flashNotice(`✨ ${txt}`, 4800);
  if (typeof setTicker === "function") setTicker(`✨ ${txt}`);
  if (typeof syncUI === "function") syncUI();
});

// Auto-close #story-drawer once post-battle spoils are claimed and search is done
(function bindPostBattleAutoClose() {
  if (typeof document === "undefined") return;
  document.addEventListener("click", (ev) => {
    const t = ev.target;
    if (!t || !t.closest) return;
    const inDrawer = t.closest("#story-drawer");
    if (!inDrawer) return;
    const isLootAction = t.closest(".ew-take-btn, [data-loot-take], [data-loot-pack], [data-loot-equip], [data-loot-leave], [data-loot-use], [data-coin-take], #loot-offer button, #coin-pickup button");
    if (!isLootAction) return;
    setTimeout(() => {
      if (store.activeVenue) return;
      const hasLoot = Boolean(store.pendingLoot || (store.pendingLootQueue && store.pendingLootQueue.length) || (store.pendingCoinsCopper > 0));
      const hasSearch = (store.quickActions || []).some((a) => /search/i.test(String(a?.label || "")));
      if (!hasLoot && !hasSearch && store._areaSearchedThisFight) {
        finishPostBattleCleanup();
      }
    }, 120);
  });
})();

// === TREASURE_MAP_OVERHAUL_HELPERS ===
const _TMAP_DIR_NAMES = {
  N: "North", NE: "Northeast", E: "East", SE: "Southeast",
  S: "South", SW: "Southwest", W: "West", NW: "Northwest"
};

function showTreasureMapDiscoveryCard(res) {
  if (!res || !res.targetName) return;
  const dirWord = _TMAP_DIR_NAMES[res.bearing] || res.bearing || "the frontier";
  const distTxt = res.dist ? `${res.dist} hexes` : "";
  const subTxt = distTxt ? `${dirWord} · ${distTxt}` : dirWord;
  const headline = `You have discovered the location of ${res.targetName}!`;

  setTicker(`🗺️ ${headline} (${subTxt})`);
  if (typeof playHealChime === "function") playHealChime();

  let el = document.getElementById("ew-tmap-card");
  if (el) el.remove();
  el = document.createElement("div");
  el.id = "ew-tmap-card";
  el.className = "ew-tmap-overlay";
  el.innerHTML = `
    <div class="ew-tmap-parchment" role="dialog" aria-label="Treasure Map Discovery">
      <div class="ew-tmap-seal">✕</div>
      <div class="ew-tmap-eyebrow">TREASURE MAP DECIPHERED</div>
      <h3 class="ew-tmap-title">${esc(headline)}</h3>
      <div class="ew-tmap-meta">${esc(subTxt)}</div>
      ${res.clue ? `<p class="ew-tmap-clue">${esc(res.clue)}</p>` : ""}
      <button type="button" class="ew-tmap-close">Mark on Map</button>
    </div>
  `;
  const dismiss = () => { if (el && el.parentNode) el.remove(); };
  el.addEventListener("click", (ev) => {
    if (ev.target === el || ev.target.closest(".ew-tmap-close")) dismiss();
  });
  document.body.appendChild(el);

  if (typeof speakDM === "function") {
    speakDM(`Ah, a frontier chart. It marks ${res.targetName}, ${distTxt || "some leagues"} to the ${dirWord}.`);
  }
}

function drawTreasureMapXs(w, h, camX, camY, wrappedOwPx) {
  const rawLeads = (store.leads || []).filter(
    (l) => l && l.source === "treasure_map" && l.status !== "done" && typeof l.targetQ === "number" && typeof l.targetR === "number"
  );
  if (!rawLeads.length) return;

  // Deduplicate by target hex (keep tracked lead if multiple share a spot)
  const byCoord = new Map();
  for (const l of rawLeads) {
    const key = `${wrapQ(l.targetQ)},${clampR(l.targetR)}`;
    const prev = byCoord.get(key);
    if (!prev || (!prev.tracked && l.tracked)) byCoord.set(key, l);
  }
  const leads = Array.from(byCoord.values());

  const tiltY = typeof owTiltY === "function" ? owTiltY() : 0.72;
  const pulse = 0.65 + 0.35 * Math.sin(performance.now() * 0.005);
  const nodes = Object.values(store.atlasState?.nodes || {});

  for (const l of leads) {
    const p = typeof wrappedOwPx === "function" ? wrappedOwPx(l.targetQ, l.targetR) : owHexToPx(l.targetQ, l.targetR);
    const sx = w / 2 + (p.x - camX);
    const sy = h / 2 + (p.y - camY);
    if (sx < -OVERWORLD_R * 2.5 || sx > w + OVERWORLD_R * 2.5 || sy < -OVERWORLD_R * 4.5 || sy > h + OVERWORLD_R * 2.5) continue;

    // Match per-tile 2.5D elevation offset if available
    let elev = 0;
    const node = nodes.find((n) => n && n.q === l.targetQ && n.r === l.targetR);
    if (node && typeof owHexElevation === "function") {
      elev = Number(owHexElevation(l.targetQ, l.targetR, node.kind)) || 0;
    }

    ctx.save();
    if (typeof traceOwHex25D === "function") {
      traceOwHex25D(ctx, sx, sy - elev, OVERWORLD_R - 1.2, tiltY);
    } else {
      ctx.translate(sx, sy - elev);
      ctx.scale(1, tiltY);
      traceHex(ctx, 0, 0, OVERWORLD_R - 1.2);
    }
    ctx.shadowColor = `rgba(250, 204, 21, ${(0.45 + pulse * 0.35).toFixed(2)})`;
    ctx.shadowBlur = 10;
    ctx.lineWidth = l.tracked ? 3.4 : 2.2;
    ctx.strokeStyle = l.tracked ? "#facc15" : "rgba(250, 204, 21, 0.72)";
    ctx.stroke();
    ctx.restore();
  }
}

function recordLocalDrawerEvent(actionText, resultText) {
  if (!Array.isArray(store.history)) store.history = [];
  store.history.push(`Player: ${actionText}`);
  store.history.push(`DM: ${resultText}`);
  if (store.history.length > 60) store.history = store.history.slice(-60);
}

async function resolveTreasureHoard(poi) {
  if (!poi || poi.looted) return;
  poi.looted = true;
  if (Array.isArray(viewState.pois)) {
    viewState.pois = viewState.pois.filter((p) => p && p.id !== poi.id);
  }
  if (typeof persistSubmap === "function") persistSubmap();

  const heroLv = Math.max(1, Number(store.character?.level) || 1);
  const coinReward = 350 + heroLv * 120 + Math.floor(Math.random() * 200);
  setCopper(getCopper() + coinReward);

  // Level-scaled gear roll (strong chance at +1/+2 gear without guaranteeing max-tier every time)
  const tier = (heroLv >= 4 && Math.random() < 0.45) ? 2 : 1;
  const gearPool = [
    { name: `Tempered Longsword [+${tier} STR]`, type: "weapon" },
    { name: `Gilded Dirk [+${tier} DEX]`, type: "weapon" },
    { name: `Runed Brigandine [+${tier} CON]`, type: "armor" },
    { name: `Signet of the Vault [+${tier} CHA]`, type: "ring" },
    { name: `Wayfarer's Band [+${tier} WIS]`, type: "ring" },
    { name: `Oakheart Charm [+${tier} CON]`, type: "charm" }
  ];
  const bonusPool = ["Healing Draught", "Healing Salve"];
  const offers = [];
  if (Math.random() < 0.75) {
    offers.push(gearPool[Math.floor(Math.random() * gearPool.length)]);
  }
  offers.push({ name: bonusPool[Math.floor(Math.random() * bonusPool.length)], type: "general" });

  for (const off of offers) {
    if (typeof queueLootOffer === "function") {
      queueLootOffer(off.name, off.type);
    } else if (!store.pendingLoot) {
      store.pendingLoot = off;
    } else {
      if (!Array.isArray(store.pendingLootQueue)) store.pendingLootQueue = [];
      store.pendingLootQueue.push(off);
    }
  }

  if (typeof awardXP === "function") awardXP(35 + heroLv * 10);

  // Full cleanup: complete lead, record claimed name, and delete treasure node so map stays clean
  const lm = viewState.landmarkHex || store.atlasState?.playerPos || { q: 0, r: 0 };
  if (!Array.isArray(store.atlasState.claimedTreasureNames)) {
    store.atlasState.claimedTreasureNames = [];
  }
  const siteName = String(poi.siteName || viewState.submapTitle || "").trim();
  if (siteName && !store.atlasState.claimedTreasureNames.includes(siteName.toLowerCase())) {
    store.atlasState.claimedTreasureNames.push(siteName.toLowerCase());
  }

  (store.leads || []).forEach((l) => {
    if (!l || l.source !== "treasure_map") return;
    if ((l.targetQ === lm.q && l.targetR === lm.r) || (poi.treasureSiteId && l.nodeId === poi.treasureSiteId)) {
      l.status = "done";
      l.tracked = false;
    }
  });

  const nodes = store.atlasState?.nodes || {};
  for (const [nid, n] of Object.entries(nodes)) {
    if (!n) continue;
    const matchId = poi.treasureSiteId && nid === poi.treasureSiteId;
    const matchPos = n.isTreasureSite && n.q === lm.q && n.r === lm.r;
    if (matchId || matchPos) {
      delete nodes[nid];
    }
  }

  if (typeof playHealChime === "function") playHealChime();
  const msg = `💰 Claimed the Gilded Hoard! +${fmtCoinsShort(coinReward)} — ${siteName || "vault"} cleared from your map.`;
  recordLocalDrawerEvent(
    `Open the Gilded Hoard at ${siteName || "the vault"}.`,
    `You open the Gilded Hoard and recover ${fmtCoinsShort(coinReward)}${offers.length ? ` along with ${offers.map((o) => o.name).join(" and ")}` : ""}. ${siteName || "The vault"} has been cleared from your map.`
  );
  flashNotice(msg, 4500);
  setTicker(msg);
  if (typeof setDrawerOpen === "function") setDrawerOpen(true);
  saveState();
  syncUI();
}

// === BEGIN WAND SPELLBOOK HANDLERS ===
if (typeof document !== "undefined" && !window.__ewWandSpellbookWired) {
  window.__ewWandSpellbookWired = true;
  document.addEventListener("click", (ev) => {
    const learnBtn = ev.target?.closest?.("[data-spell-learn]");
    if (!learnBtn) return;
    const sid = learnBtn.getAttribute("data-spell-learn");
    if (learnWandSpell(sid)) {
      const d = SPELL_BY_ID[sid];
      if ($("slot-feedback")) $("slot-feedback").textContent = `Learned ${d ? d.name : sid}!`;
      if (typeof playHealChime === "function") playHealChime();
      syncUI();
    }
  });
  document.addEventListener("change", (ev) => {
    const sel = ev.target?.closest?.("[data-spell-prep-slot]");
    if (!sel || combat.active) return;
    const slotIdx = Number(sel.getAttribute("data-spell-prep-slot"));
    setPreparedSpell(slotIdx, sel.value || "");
    if ($("slot-feedback")) {
      const d = SPELL_BY_ID[sel.value];
      $("slot-feedback").textContent = d ? `Prepared ${d.name} in Slot ${slotIdx + 1}.` : `Cleared Spell Slot ${slotIdx + 1}.`;
    }
    syncUI();
  });
  window.addEventListener("elderwild-wand-spell-ready", () => {
    flashNotice("🪄 Wand Skill milestone reached! Open Loadout to learn a new spell.", 4200);
    setTicker("🪄 New Wand spell ready to learn in Loadout!");
  });
}
// === END WAND SPELLBOOK HANDLERS ===

// === BEGIN COMBAT SPELL HOTBAR HANDLERS ===
if (typeof document !== "undefined" && !window.__ewCombatHotbarWired) {
  window.__ewCombatHotbarWired = true;

  const armSpellById = (sid) => {
    if (!combat.active || combat.turnBusy) return;
    if (combat.concentration && combat.concentration.roundsLeft > 0) {
      setTicker("✨ Concentrating — turn locked until spell finishes.");
      return;
    }
    if (!sid || !SPELL_BY_ID[sid]) return;
    if (combat.armedSpell === sid) {
      combat.armedSpell = null;
      setTicker("Spell targeting canceled.");
    } else {
      combat.armedSpell = sid;
      const sp = SPELL_BY_ID[sid];
      const tgtHint = sp.target === "ally" ? "yourself or an ally" : (sp.target === "hex" ? "a hex" : "an enemy");
      setTicker(`${sp.icon} ${sp.name} armed — click ${tgtHint} within 5 hexes (Esc to cancel).`);
    }
    syncUI();
  };

  window._armCombatSpellById = armSpellById;
  document.addEventListener("click", (ev) => {
    const btn = ev.target?.closest?.("[data-combat-spell]");
    if (!btn) return;
    armSpellById(btn.getAttribute("data-combat-spell"));
  });
}
// === END COMBAT SPELL HOTBAR HANDLERS ===

// === BEGIN COMPANION CONTEXT MENU ===
if (typeof document !== "undefined" && !window.__ewAllyCtxMenuWired) {
  window.__ewAllyCtxMenuWired = true;

  const getAllyMenuEl = () => {
    let el = document.getElementById("ew-ally-ctx-menu");
    if (!el) {
      el = document.createElement("div");
      el.id = "ew-ally-ctx-menu";
      document.body.appendChild(el);
    }
    return el;
  };

  const hideAllyMenu = () => {
    const el = document.getElementById("ew-ally-ctx-menu");
    if (el) el.style.display = "none";
  };

  const listPackHealConsumables = () => {
    const pack = store.character?.slots?.backpack || [];
    const seen = new Map();
    pack.forEach((raw, idx) => {
      if (!raw || !String(raw).trim()) return;
      const heal = getHealAmount(raw);
      if (!heal || heal <= 0) return;
      const base = String(raw).replace(/\s*x\d+$/i, "").trim();
      if (!seen.has(base)) {
        seen.set(base, { idx, name: base, heal, count: 1 });
      } else {
        seen.get(base).count += 1;
      }
    });
    return Array.from(seen.values());
  };

  const findCombatAllyAtClient = (clientX, clientY) => {
    if (viewState.mode !== "combat" || !combat.active || !Array.isArray(combat.allies)) return null;
    const rect = canvas.getBoundingClientRect();
    const cw = canvas.clientWidth || rect.width;
    const ch = canvas.clientHeight || rect.height;
    const lx = clientX - rect.left;
    const ly = clientY - rect.top;
    const up = typeof submapUncurvePt === "function" ? submapUncurvePt(lx, ly, cw, ch) : { x: lx, y: ly };
    const camX = (viewState.cam?.x || 0) - (viewState.pan?.x || 0);
    const camY = (viewState.cam?.y || 0) - (viewState.pan?.y || 0);

    let best = null;
    let bestD = DETAIL_R * 1.15;
    for (const a of combat.allies) {
      if (!a || a.hp <= 0 || a.escaped || a.isPlayer) continue;
      const p = detHexToPx(a.x, a.y);
      const sx = cw / 2 + (p.x - camX);
      const sy = ch / 2 + (p.y - camY);
      const d = Math.hypot(up.x - sx, up.y - sy);
      if (d <= bestD) { bestD = d; best = a; }
    }
    return best;
  };

  const openAllyContextMenu = (ally, clientX, clientY) => {
    const el = getAllyMenuEl();
    const heals = listPackHealConsumables();
    const fullHp = ally.hp >= ally.maxHp;
    const orderLbl = ally.order?.type === "move"
      ? `Moving → (${ally.order.x}, ${ally.order.y})`
      : (ally.order?.type === "hold" ? "Holding Position" : "Auto-AI");

    const healBtns = heals.length
      ? heals.map((h) => `
          <button type="button" class="ally-ctx-btn heal" data-ally-heal-idx="${h.idx}" data-ally-id="${esc(ally.id)}" ${fullHp ? "disabled" : ""}>
            <span>🧪 ${esc(h.name)}${h.count > 1 ? ` ×${h.count}` : ""}</span>
            <span style="color:#86efac;">+${h.heal} HP</span>
          </button>`).join("")
      : `<div class="ally-ctx-empty">No healing consumables in pack.</div>`;

    // Extensible party order buttons
    const orderActions = [
      { id: "move", icon: "📍", label: "Move to Hex (Formation)", sub: "Pick hex" },
      { id: "hold", icon: "🛡️", label: ally.order?.type === "hold" ? "Holding Position ✓" : "Hold Position", sub: "Anchor" },
      ...(ally.order ? [{ id: "auto", icon: "⚔️", label: "Resume Auto-AI", sub: "Clear" }] : [])
    ];

    const orderBtns = orderActions.map((act) => `
      <button type="button" class="ally-ctx-btn" data-ally-order="${act.id}" data-ally-id="${esc(ally.id)}">
        <span>${act.icon} ${esc(act.label)}</span>
        <span style="color:#7dd3fc;font-size:0.7rem;">${esc(act.sub)}</span>
      </button>`).join("");

    el.innerHTML = `
      <div class="ally-ctx-head">
        <div class="ally-ctx-title">
          <span>${esc(ally.name)}</span>
          <span style="color:#4ade80;font-size:0.76rem;">${ally.hp}/${ally.maxHp} HP</span>
        </div>
        <div class="ally-ctx-sub">${esc((ally.role || "ally").toUpperCase())} · ${esc(orderLbl)}</div>
      </div>
      <div class="ally-ctx-sec">Heal With Consumable</div>
      ${healBtns}
      <div class="ally-ctx-sec">Formation Orders</div>
      ${orderBtns}
    `;

    el.style.display = "block";
    const mw = el.offsetWidth || 240;
    const mh = el.offsetHeight || 220;
    const left = Math.max(8, Math.min(window.innerWidth - mw - 8, clientX));
    const top = Math.max(8, Math.min(window.innerHeight - mh - 8, clientY));
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  };

  canvas.addEventListener("contextmenu", (ev) => {
    if (viewState.mode !== "combat" || !combat.active) return;
    const ally = findCombatAllyAtClient(ev.clientX, ev.clientY);
    if (!ally) {
      hideAllyMenu();
      return;
    }
    ev.preventDefault();
    ev.stopPropagation();
    openAllyContextMenu(ally, ev.clientX, ev.clientY);
  }, true);

  document.addEventListener("click", (ev) => {
    const healBtn = ev.target?.closest?.("[data-ally-heal-idx]");
    if (healBtn) {
      const packIdx = Number(healBtn.getAttribute("data-ally-heal-idx"));
      const allyId = healBtn.getAttribute("data-ally-id");
      const ally = (combat.allies || []).find((a) => a && a.id === allyId);
      const raw = store.character?.slots?.backpack?.[packIdx];
      const amt = raw ? getHealAmount(raw) : 0;
      if (ally && raw && amt > 0 && ally.hp > 0 && ally.hp < ally.maxHp) {
        const before = ally.hp;
        ally.hp = Math.min(ally.maxHp, ally.hp + amt);
        const comp = (store.character?.companions || []).find((c) => c && c.name.toLowerCase() === ally.name.toLowerCase());
        if (comp) comp.hp = Math.min(comp.maxHp, ally.hp);
        consumeBackpackOne(packIdx);
        if (typeof playHealChime === "function") playHealChime();
        pushPopFX(ally.x, ally.y, `+${ally.hp - before}`, "#4ade80", "HEALED");
        setTicker(`🧪 Used ${String(raw).replace(/\s*x\d+$/i, "")} on ${ally.name} (+${ally.hp - before} HP).`);
        saveState();
        syncUI();
      }
      hideAllyMenu();
      return;
    }

    const ordBtn = ev.target?.closest?.("[data-ally-order]");
    if (ordBtn) {
      const mode = ordBtn.getAttribute("data-ally-order");
      const allyId = ordBtn.getAttribute("data-ally-id");
      const ally = (combat.allies || []).find((a) => a && a.id === allyId);
      if (ally) {
        if (mode === "move") {
          combat.armedSpell = null;
          combat.allyOrder = { kind: "move", allyId: ally.id };
          setTicker(`📍 Click an open hex to move ${ally.name} into formation (Esc to cancel).`);
        } else if (mode === "hold") {
          combat.allyOrder = null;
          ally.order = { type: "hold", x: ally.x, y: ally.y };
          setTicker(`🛡️ ${ally.name} will hold position at (${ally.x}, ${ally.y}).`);
        } else if (mode === "auto") {
          combat.allyOrder = null;
          ally.order = null;
          setTicker(`⚔️ ${ally.name} resumed automatic combat AI.`);
        }
        syncUI();
      }
      hideAllyMenu();
      return;
    }

    const menu = document.getElementById("ew-ally-ctx-menu");
    if (menu && menu.style.display !== "none" && !menu.contains(ev.target)) {
      hideAllyMenu();
    }
  });

  window._hideAllyCtxMenu = hideAllyMenu;
}
// === END COMPANION CONTEXT MENU ===

