// ============================================================================
// Elderwild XP HUD, Find-Exit Declutter, XP Visual/Audio Feedback & Drag-Merge
// ============================================================================
import { store, saveState, awardXP, getXpProgress, spendStatPoint, chooseMilestonePerk, MILESTONE_PERKS, ensureProgressionFields, parseStackItem, formatStackItem, addItemToBackpack, canHandsCoexist, equipHandItemSafely } from "./state.js";
import { viewState, flashNotice } from "./world.js";
import { combat } from "./combat.js";

let _deps = {};
const setTicker = (...args) => _deps.setTicker?.(...args);
const syncUI = (...args) => _deps.syncUI?.(...args);
const inferLootType = (...args) => _deps.inferLootType?.(...args);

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
        if (targetKey === "leftHand" || targetKey === "rightHand") {
          const res = equipHandItemSafely(store.character, targetKey, srcItem, src.idx);
          if (!res.ok) {
            showSlotMsg(res.reason || `Cannot equip "${srcItem}" in ${EQUIP_SLOT_LABELS[targetKey] || targetKey}.`);
            return;
          }
          if (res.unequipped && res.unequipped.length > 1) {
            showSlotMsg(`Equipped ${srcItem} (moved ${res.unequipped.join(" & ")} to bag).`);
          }
        } else {
          const parsed = typeof parseStackItem === "function" ? parseStackItem(srcItem) : { base: srcItem, count: 1 };
          sl[targetKey] = parsed.base || srcItem;
          if (parsed.count > 1 && typeof formatStackItem === "function") {
            sl.backpack[src.idx] = formatStackItem(parsed.base, parsed.count - 1);
            if (prev && typeof addItemToBackpack === "function") addItemToBackpack(prev, 1);
          } else {
            sl.backpack[src.idx] = prev;
          }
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
      if (destItem && (src.key === "leftHand" || src.key === "rightHand")) {
        const otherKey = src.key === "leftHand" ? "rightHand" : "leftHand";
        if (sl[otherKey] && !canHandsCoexist(destItem, sl[otherKey])) {
          showSlotMsg(`Cannot pair "${destItem}" with "${sl[otherKey]}" — unequip one first.`);
          return;
        }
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

export function initXpAndHudSystems(deps = {}) {
  _deps = deps;
  const boot = () => {
    initXpHudAndHandlers();
    initHudDeclutterAndFindExit();
    initXpVisualFeedback();
    initBackpackDragMerge();
  };
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();
  }
}
