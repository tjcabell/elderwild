import { store, getEffectiveStat, getMod, getDefenseBreakdown, parseItemBonus, saveState, awardXP, hasPerk, applyPlayerDamageWithSoak, addItemToBackpack, recordChapterChecklistProgress, resetChapterStall, SPELL_BY_ID, hasWandEquipped, ensureSpellbook, restorePlayerSoak } from "./state.js";
import {
  viewState, distDet, getDetNeighbors, tKey, getTerrain, isBlocked, isEdgeDet,
  buildSubmap, getOverworldHexInfo, persistSubmap, updateCameraTarget, axialDist, exitToOverworld, hasLineOfSight, revealDetailAroundPlayer, flashNotice
} from "./world.js";
import { getHealAmount, rollVictoryLoot } from "./economy.js";
import { playDiceSfx, playHealChime, animateOverlayD20 } from "./audio.js";
import { getWeatherEffects } from "./weather.js";

function _combatWx() {
  return getWeatherEffects(viewState, combat.arenaContext);
}

export const combat = {
  active: false,
  allies: [],
  enemies: [],
  surpriseChecked: true,
  surprise: false,
  bracing: false,
  tauntCooldown: 0,
  usedSecondWind: false,
  movedThisTurn: false,
  pendingNote: "",
  turnBusy: false,
  slowPace: (typeof localStorage !== "undefined" && localStorage.getItem("ew_combat_pace_2x") === "1"),
  fxList: [],
  armedSpell: null,
  allyOrder: null,
  concentration: null,
  hexEffects: [],
  lastControlCast: { spellId: null, targetId: null },
  playerStatus: { frozen: 0, feared: 0, poisonTurns: 0, poisonDmg: 0 },
  pendingRevival: null,
  fallenLog: []
};

export function toggleCombatPace() {
  combat.slowPace = !combat.slowPace;
  try { localStorage.setItem("ew_combat_pace_2x", combat.slowPace ? "1" : "0"); } catch (_) {}
  return combat.slowPace;
}

export function weaponInfo() {
  const sl = store.character?.slots || {};
  const left = String(sl.leftHand || "").trim();
  const right = String(sl.rightHand || "").trim();
  const hands = [right, left].filter(Boolean);

  const isShieldOrUtil = (s) => /\b(shield|buckler|targe|aegis|kite|quiver|lantern|torch|spellbook|tome|grimoire)\b/i.test(s);
  const isWandItem = (s) => /\bwand\b/i.test(s);
  const isRangedItem = (s) => /\b(bow|shortbow|longbow|crossbow|sling|staff|wand|javelin)\b/i.test(s);
  const isTwoHandedItem = (s) => /\b(greatsword|battleaxe|greataxe|warhammer|halberd|claymore|maul|pike|glaive|two-handed)\b/i.test(s);
  const isFinesseItem = (s) => /\b(dagger|dirk|knife|rapier|scimitar|stiletto)\b/i.test(s);

  const rangedItem = hands.find(isRangedItem);
  const primary = rangedItem || hands.find((h) => !isShieldOrUtil(h)) || "";
  const ranged = Boolean(rangedItem);
  const wand = Boolean(primary && isWandItem(primary));
  const twoHanded = Boolean(primary && isTwoHandedItem(primary));
  const finesse = Boolean(primary && isFinesseItem(primary));

  const meleeHands = hands.filter((h) => !isShieldOrUtil(h) && !isRangedItem(h) && !isTwoHandedItem(h));
  const dualWield = meleeHands.length === 2;

  const lvl = primary ? (parseItemBonus(primary)?.val ?? 0) : 0;
  const onHigh = getTerrain(viewState.player.x, viewState.player.y) === "high";
  const stat = wand ? "INT" : ((ranged || finesse) ? "DEX" : "STR");
  const statScore = getEffectiveStat(stat);
  const statMod = getMod(statScore);

  // High-attribute bonuses (16+ grants an extra combat edge)
  const highStrDmg = (!ranged && !wand && !finesse && statScore >= 16) ? 1 : 0;
  const highDexAtk = ((ranged || finesse) && statScore >= 16) ? 1 : 0;
  const highIntDmg = (wand && statScore >= 16) ? 1 : 0;
  const polishAtk = (store.character?.focusPolish > 0) ? 1 : 0;
  const wx = _combatWx();
  const isBowOrSling = Boolean(primary && /\b(bow|shortbow|longbow|sling)\b/i.test(primary) && !wand);
  const wxAtkDelta = isBowOrSling ? (wx.bowAtkDelta || 0) : 0;
  const rawRange = (wand ? wx.spellMaxRange : (ranged ? 3 : 1)) + (ranged && !wand && onHigh ? 1 : 0);
  const finalRange = wand ? wx.spellMaxRange : (ranged ? Math.max(2, rawRange + (wx.rangedRangeDelta || 0)) : 1);

  return {
    ranged,
    wand,
    isBowOrSling,
    dualWield,
    twoHanded,
    stat,
    range: finalRange,
    atkBonus: statMod + lvl + (onHigh ? 2 : 0) + (dualWield ? 2 : 0) + highDexAtk + polishAtk + wxAtkDelta,
    baseDmg: Math.max(2, 4 + Math.max(0, statMod) + Math.max(0, lvl) + (twoHanded ? 2 : 0) + highStrDmg + highIntDmg)
  };
}

export function playerDefense() {
  const dex = getMod(getEffectiveStat("DEX"));
  const soak = getDefenseBreakdown().total;
  const cover = getTerrain(viewState.player.x, viewState.player.y) === "cover" ? 2 : 0;
  return Math.max(10, 10 + dex + soak) + cover + (combat.bracing ? 3 : 0);
}

function unitDefense(u, isRangedAttack = false) {
  const cover = getTerrain(u.x, u.y) === "cover" ? 2 : 0;
  const role = u.role || "melee";
  if (role === "beast") return 8 + cover; // Low/minimal defense for beasts
  if (role === "caster" || role === "healer") return 9 + cover; // Fragile casters/healers
  if (role === "stalker") return 9 + cover; // Fast skirmisher, easy to hit
  if (role === "archer") return (isRangedAttack ? 12 : 9) + cover; // Fragile in melee, average vs archery
  // Melee NPCs: harder to hit
  return 13 + Math.floor((u.atk || 1) / 2) + cover;
}

export function findHealItem() {
  const pack = store.character?.slots?.backpack || [];
  for (let i = 0; i < pack.length; i++) {
    const amt = getHealAmount(pack[i]);
    if (amt > 0) return { idx: i, name: pack[i], heal: amt };
  }
  return null;
}

function inferRole(name, range, role) {
  const s = String(name || "").toLowerCase();
  if (/\b(wolf|warg|hound|bear|boar|spider|bat|rat|crawler|beast|fiend|ghoul-hound|dire|stag|serpent|wyvern|kraken|leviathan|kelpie|eel|lurker|drake)\b/.test(s)) return "beast";
  if (["melee", "archer", "stalker", "healer", "caster", "beast"].includes(role)) return role;
  if (/\b(shaman|healer|priest|druid|cleric|mender)\b/.test(s)) return "healer";
  if (/\b(cultist|mage|wizard|warlock|sorcerer|witch|necromancer|acolyte|shade|siren|sprite)\b/.test(s)) return "caster";
  if (/\b(archer|bow|crossbow|slinger|hunter|ranger|marksman|scout)\b/.test(s) || range >= 3) return "archer";
  if (/\b(stalker|assassin|knife|rogue|skulker|flanker|prowler)\b/.test(s)) return "stalker";
  return "melee";
}

export function getAttackFxStyle(unitOrWeapon, isRanged = false) {
  if (!unitOrWeapon) return isRanged ? "arrow" : "melee";
  if (unitOrWeapon.wand) return "fireball";
  const role = String(unitOrWeapon.role || "").toLowerCase();
  const name = String(unitOrWeapon.name || "").toLowerCase();
  if (role === "caster") return "fireball";
  if (role === "beast" || /\b(wolf|warg|hound|bear|boar|spider|bat|rat|crawler|beast|fiend|dire|serpent|wyvern|kraken|leviathan|kelpie|eel|lurker|drake)\b/.test(name)) {
    return "beast_claw";
  }
  if (role === "archer" || role === "ranged" || unitOrWeapon.ranged || isRanged || Number(unitOrWeapon.range) >= 3) {
    return "arrow";
  }
  return "melee";
}

function occupiedSet(ignoreId = null) {
  const occ = new Set([tKey(viewState.player.x, viewState.player.y)]);
  combat.allies.forEach((a) => { if (a.hp > 0 && !a.escaped && a.id !== ignoreId) occ.add(tKey(a.x, a.y)); });
  combat.enemies.forEach((e) => { if (e.hp > 0 && !e.escaped && e.id !== ignoreId) occ.add(tKey(e.x, e.y)); });
  return occ;
}

function stepToward(from, goalFn, ignoreId, maxSteps = 1) {
  let cur = { x: from.x, y: from.y };
  const occ = occupiedSet(ignoreId);
  for (let s = 0; s < maxSteps; s++) {
    if (goalFn(cur)) break;
    const q = [{ x: cur.x, y: cur.y, first: null }];
    const seen = new Set([tKey(cur.x, cur.y)]);
    let best = null;
    while (q.length) {
      const node = q.shift();
      if (node.first && goalFn(node)) { best = node.first; break; }
      for (const nb of getDetNeighbors(node.x, node.y)) {
        const nk = tKey(nb.x, nb.y);
        if (seen.has(nk) || isBlocked(nb.x, nb.y) || isHexWallBlocked(nb.x, nb.y) || occ.has(nk)) continue;
        seen.add(nk);
        q.push({ x: nb.x, y: nb.y, first: node.first || nb });
      }
    }
    if (!best) break;
    cur = best;
    occ.add(tKey(cur.x, cur.y));
  }
  return cur;
}

function stepAway(from, threat, ignoreId) {
  const occ = occupiedSet(ignoreId);
  const curD = distDet(from, threat);
  const nbs = getDetNeighbors(from.x, from.y).filter((p) => !isBlocked(p.x, p.y) && !isHexWallBlocked(p.x, p.y) && !occ.has(tKey(p.x, p.y)));
  nbs.sort((a, b) => distDet(b, threat) - distDet(a, threat));
  return (nbs.length && distDet(nbs[0], threat) > curD) ? nbs[0] : from;
}

export function pushPopFX(x, y, text, color, subText = "", opts = {}) {
  return new Promise((resolve) => {
    const pace = combat.slowPace ? 2 : 1;
    const dur = (Number(opts.dur) || 450) * pace;
    const flightMs = opts.flightMs ? Number(opts.flightMs) * pace : undefined;
    const fx = {
      kind: "pop", x, y, text, color, subText,
      fromX: opts.fromX, fromY: opts.fromY, tetherColor: opts.tetherColor || null,
      fxStyle: opts.fxStyle || null, fxSeed: Math.floor(Math.random() * 1e9),
      flightMs, isHit: opts.isHit !== false,
      start: performance.now(), dur
    };
    combat.fxList.push(fx);
    setTimeout(() => {
      combat.fxList = combat.fxList.filter((f) => f !== fx);
      resolve();
    }, dur);
  });
}

export function pushDiceFX(x, y, { finalTotal, label, color, dmgText = "", isHit = false, isCrit = false, mode = "player", fromX = null, fromY = null, tetherColor = null, fxStyle = null }) {
  return new Promise((resolve) => {
    const pace = combat.slowPace ? 2 : 1;
    const spinMs = (mode === "player" ? 700 : 480) * pace;
    const holdMs = (mode === "player" ? 500 : 380) * pace;
    const tCol = tetherColor || (mode === "enemy" ? "#ef4444" : "#f59e0b");
    const fx = {
      kind: "dice", x, y, finalTotal, label, color, dmgText, isHit, isCrit, mode,
      fromX, fromY, tetherColor: tCol, fxStyle, fxSeed: Math.floor(Math.random() * 1e9),
      start: performance.now(), spinMs, holdMs,
      displayNum: Math.floor(Math.random() * 20) + 1, nextTick: performance.now() + 55, sounded: false
    };
    combat.fxList.push(fx);
    setTimeout(() => {
      combat.fxList = combat.fxList.filter((f) => f !== fx);
      resolve();
    }, spinMs + holdMs);
  });
}

export function startBattle(parsedEnemies, parsedAllies = [], { surprise = false, ambushed = false } = {}, hooks = {}) {
  if (combat.pendingRevival?.resolve) {
    const staleResolve = combat.pendingRevival.resolve;
    combat.pendingRevival = null;
    staleResolve(null);
  }
  combat.pendingRevival = null;
  combat.fallenLog = [];
  combat.armedSpell = null;
  combat.allyOrder = null;
  combat.concentration = null;
  combat.hexEffects = [];
  combat.lastControlCast = { spellId: null, targetId: null };
  combat.playerStatus = { frozen: 0, feared: 0, poisonTurns: 0, poisonDmg: 0 };
  const _owBiome = (typeof viewState !== "undefined" && viewState.biomeKey) || "plains";
  const _srcMode = (typeof viewState !== "undefined" && viewState.mode) || "overworld";
  if (_srcMode === "overworld" && store?.character?.transport?.mode === "boat") {
    ambushed = false;
  }
  const _srcTpl  = (typeof viewState !== "undefined" && viewState.submapTemplate) || "";
  const _srcHex  = _srcMode === "detail" && viewState.terrain
    ? (viewState.terrain[`${viewState.player?.x ?? 0},${viewState.player?.y ?? 0}`] || "")
    : "";
  combat.arenaContext = {
    sourceMode: _srcMode,
    biomeKey: _owBiome,
    submapTemplate: _srcTpl,
    sourceHexTerrain: _srcHex,
    seed: ((store.atlasState?.playerPos?.q || 0) * 73856093) ^ ((store.atlasState?.playerPos?.r || 0) * 19349663) ^ ((viewState?.player?.x || 0) * 83492791)
  };

  if (!viewState.inDetailMap) {
    const pos = store.atlasState.playerPos || { q: 0, r: 0 };
    const info = getOverworldHexInfo(pos.q, pos.r);
    const bKind = String(info.kind || "meadow").toLowerCase();
    const cols = 34, rows = 24;
    const cx = Math.floor(cols / 2), cy = Math.floor(rows / 2);
    const playerStart = { x: cx, y: cy };
    const escapeHex = { x: Math.max(2, cx - 6), y: cy };

    // Biome-tuned cover, elevation, and rough ground rates
    let blockRate = 0.05, highRate = 0.08, roughRate = 0.07;
    if (bKind === "forest" || bKind === "taiga") {
      blockRate = 0.10; highRate = 0.06; roughRate = 0.14;
    } else if (bKind === "mtn" || bKind === "crag" || bKind === "hills") {
      blockRate = 0.11; highRate = 0.18; roughRate = 0.12;
    } else if (bKind === "moor" || bKind === "swamp" || bKind === "marsh") {
      blockRate = 0.06; highRate = 0.05; roughRate = 0.22;
    } else if (bKind === "river" || bKind === "ford" || bKind === "lake" || bKind === "sea") {
      blockRate = 0.05; highRate = 0.07; roughRate = 0.18;
    } else if (bKind === "desert" || bKind === "badlands" || bKind === "wastes") {
      blockRate = 0.05; highRate = 0.12; roughRate = 0.14;
    }

    const seedBase = ((pos.q || 0) * 73856093) ^ ((pos.r || 0) * 19349663);
    const tileRand = (x, y) => {
      let h = (seedBase ^ ((x + 11) * 83492791) ^ ((y + 23) * 2971215073)) >>> 0;
      h = Math.imul(h ^ (h >>> 16), 2246822507) >>> 0;
      h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };

    const terrain = {};
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const k = tKey(x, y);
        const dp = distDet(playerStart, { x, y });
        const de = distDet(escapeHex, { x, y });
        if (dp <= 2 || de <= 1) {
          terrain[k] = "neutral";
          continue;
        }
        const r = tileRand(x, y);
        if (r < blockRate) terrain[k] = "blocking";
        else if (r < blockRate + highRate) terrain[k] = "high";
        else if (r < blockRate + highRate + roughRate) terrain[k] = "rough";
        else terrain[k] = "neutral";
      }
    }

    viewState.cols = cols; viewState.rows = rows;
    viewState.biomeKey = bKind; viewState.biomeName = info.style?.name || info.name || "Wilds";
    viewState.submapTitle = info.name;
    viewState.terrain = terrain; viewState.player = playerStart;
    viewState.escapeHex = escapeHex; viewState.pois = [];
    viewState.fogEnabled = false;
    viewState.pan = { x: 0, y: 0 };
    combat.arenaContext.biomeKey = bKind;
  }

  const used = new Set([tKey(viewState.player.x, viewState.player.y), tKey(viewState.escapeHex.x, viewState.escapeHex.y)]);
  const pickOpen = (minD, maxD) => {
    const cands = [];
    for (let y = 1; y < viewState.rows - 1; y++) {
      for (let x = 1; x < viewState.cols - 1; x++) {
        const k = tKey(x, y);
        if (used.has(k) || isBlocked(x, y)) continue;
        const d = distDet(viewState.player, { x, y });
        if (d >= minD && d <= maxD) cands.push({ x, y });
      }
    }
    return cands.length ? cands[Math.floor(Math.random() * cands.length)] : { x: viewState.player.x + 2, y: viewState.player.y };
  };

  // Merge party companions (auto-spawn) + any narrative [BATTLE_ALLY]
  const partyAllies = (store.character?.companions || [])
    .filter((c) => c && c.hp > 0)
    .map((c) => ({ ...c, fromParty: true }));
  const allAllySpecs = [...partyAllies];
  parsedAllies.forEach((a) => {
    if (!allAllySpecs.some((x) => x.name.toLowerCase() === a.name.toLowerCase())) {
      allAllySpecs.push({ ...a, fromParty: false });
    }
  });

  combat.allies = allAllySpecs.map((raw, i) => {
    const role = inferRole(raw.name, raw.range, raw.role);
    const pos = pickOpen(1, 3);
    used.add(tKey(pos.x, pos.y));
    return {
      id: `al_${i}_${Date.now()}`, name: raw.name, role, fromParty: Boolean(raw.fromParty),
      hp: raw.hp || 10, maxHp: raw.maxHp || raw.hp || 10,
      atk: raw.atk || 2, dmg: raw.dmg || 3,
      range: role === "archer" ? Math.max(3, raw.range || 3) : (role === "healer" ? 2 : 1),
      x: pos.x, y: pos.y, fleeing: false, escaped: false
    };
  });

  const anchorPoi = (viewState.pois || [])
    .filter((p) => p && typeof p.x === "number" && typeof p.y === "number" && /enemy|foe|boss|encounter|ambush|hostile|raider|bandit|guard/i.test(`${p.kind || ""} ${p.role || ""} ${p.name || ""}`))
    .sort((a, b) => distDet(viewState.player, a) - distDet(viewState.player, b))[0] || null;
  const pickNearAnchor = (anchor, fallbackMin, fallbackMax) => {
    if (!anchor) return pickOpen(fallbackMin, fallbackMax);
    const cands = [];
    for (let y = 1; y < viewState.rows - 1; y++) {
      for (let x = 1; x < viewState.cols - 1; x++) {
        const k = tKey(x, y);
        if (used.has(k) || isBlocked(x, y)) continue;
        const da = distDet(anchor, { x, y });
        const dp = distDet(viewState.player, { x, y });
        if (da <= 2 && dp >= 1) cands.push({ x, y, da, dp });
      }
    }
    if (cands.length) {
      cands.sort((a, b) => (a.da - b.da) || (a.dp - b.dp));
      return { x: cands[0].x, y: cands[0].y };
    }
    return pickOpen(fallbackMin, fallbackMax);
  };

  combat.enemies = parsedEnemies.map((raw, i) => {
    const role = inferRole(raw.name, raw.range, raw.role);
    const pos = (i === 0 && anchorPoi) ? pickNearAnchor(anchorPoi, 2, 5) : pickOpen(2, 5);
    used.add(tKey(pos.x, pos.y));
    const baseHp = raw.hp || 8;
    const tunedHp =
      role === "melee" ? Math.max(8, Math.round(baseHp * 1.25) + 2) :
      (role === "caster" || role === "healer") ? Math.max(4, Math.round(baseHp * 0.65)) :
      role === "stalker" ? Math.max(5, Math.round(baseHp * 0.7)) :
      role === "archer" ? Math.max(5, Math.round(baseHp * 0.8)) :
      baseHp; // beast keeps natural HP, low defense
    const tunedRange =
      role === "beast" ? 1 :
      role === "archer" ? Math.max(3, raw.range || 3) :
      (role === "healer" || role === "caster") ? 2 : 1;
    return {
      id: `en_${i}_${Date.now()}`, name: raw.name, role,
      hp: tunedHp, maxHp: tunedHp,
      atk: raw.atk || 2, dmg: raw.dmg || 3,
      range: tunedRange,
      x: pos.x, y: pos.y, fleeing: false, escaped: false
    };
  });

  viewState.mode = "combat";
  combat.active = true;
  combat.startedAt = performance.now();
  combat.bracing = false;
  combat.armedSpell = null;
  combat.allyOrder = null;
  combat.concentration = null;
  combat.hexEffects = [];
  combat.lastControlCast = { spellId: null, targetId: null };
  combat.playerStatus = { frozen: 0, feared: 0, poisonTurns: 0, poisonDmg: 0 };
  combat.usedSecondWind = false; combat.tauntCooldown = 0;
  combat.movedThisTurn = false;
  combat.pendingNote = "";
  combat.turnBusy = false;
  combat.surpriseChecked = !surprise;
  combat.surprise = false;
  revealDetailAroundPlayer();
  updateCameraTarget(true);

  if (ambushed) {
    hooks.setTicker?.("Ambushed! Enemies act first...");
    setTimeout(() => runNonPlayerTurns("Ambushed", false, hooks), 320);
  } else if (surprise) {
    hooks.setTicker?.("You have the drop on them — Roll for Surprise!");
    hooks.syncUI?.();
  } else {
    hooks.setTicker?.("Battle joined! Your turn.");
  }
}

export async function runSurpriseRoll(hooks) {
  if (!combat.active || combat.surpriseChecked || combat.turnBusy) return;
  combat.turnBusy = true;
  const mod = getMod(getEffectiveStat("DEX"));
  const d20 = Math.floor(Math.random() * 20) + 1;
  const total = d20 + mod;
  const ok = d20 === 20 || (d20 !== 1 && total >= 10);
  combat.surpriseChecked = true;
  combat.surprise = ok;
  await pushPopFX(viewState.player.x, viewState.player.y, String(total), ok ? "#facc15" : "#a1a1aa", ok ? "SURPRISE!" : "SPOTTED");
  combat.turnBusy = false;
  hooks.setTicker?.(ok ? "Surprise! Free turn before enemies react." : "Spotted! Standard combat.");
  hooks.syncUI?.();
}

export async function attemptCombatEscape(hooks) {
  if (!combat.active || combat.turnBusy) return;
  combat.turnBusy = true;
  const adj = combat.enemies.some((e) => e.hp > 0 && !e.escaped && distDet(viewState.player, e) === 1);
  const dc = adj ? 13 : 10;
  const wx = _combatWx();
  const mod = getMod(getEffectiveStat("DEX"));
  const d20 = Math.floor(Math.random() * 20) + 1;
  const wxEsc = wx.escapeRollDelta || 0;
  const total = d20 + mod + wxEsc;
  const ok = d20 === 20 || (d20 !== 1 && total >= dc);
  await pushPopFX(viewState.player.x, viewState.player.y, String(total), ok ? "#5eead4" : "#f87171", ok ? "ESCAPED!" : "BLOCKED!");
  if (ok) finishBattle("escaped", hooks);
  else {
    const wxNote = wxEsc ? ` [wx ${wxEsc > 0 ? `+${wxEsc}` : wxEsc}]` : "";
    runNonPlayerTurns(`Escape failed (${total}${wxNote} vs DC ${dc})`, false, hooks);
  }
}

export async function attackEnemyAt(en, hooks) {
  const w = weaponInfo();
  if (distDet(viewState.player, en) > 1 && !hasLineOfSight(viewState.player, en)) {
    hooks.setTicker?.(`${en.name} is behind a wall or solid cover — no line of sight.`);
    return;
  }
  if (distDet(viewState.player, en) > w.range) {
    hooks.setTicker?.(`${en.name} is out of range (Range ${w.range}).`);
    return;
  }
  combat.turnBusy = true;
  const wx = _combatWx();
  const distToEn = distDet(viewState.player, en);
  const fogPen = (w.ranged && !w.wand && distToEn >= 3) ? (wx.fogLongShotAtkDelta || 0) : 0;
  const d20 = Math.floor(Math.random() * 20) + 1;
  const total = d20 + w.atkBonus + fogPen;
  const hit = d20 === 20 || (d20 !== 1 && total >= unitDefense(en, w.ranged));
  const crit = d20 === 20;

  let note = `Missed ${en.name}`;
  if (hit) {
    const _venomBonus = (store.character?.venomCoating > 0) ? 2 : 0;
    const dmg = (crit ? w.baseDmg + 3 : w.baseDmg) + _venomBonus;
    await pushDiceFX(en.x, en.y, { finalTotal: total, label: crit ? "CRIT!" : "HIT!", dmgText: `-${dmg}`, color: crit ? "#facc15" : "#4ade80", isHit: true, isCrit: crit, mode: "player", fromX: viewState.player.x, fromY: viewState.player.y, tetherColor: "#f59e0b", fxStyle: getAttackFxStyle(w, w.ranged) });
    en.hp = Math.max(0, en.hp - dmg);
    if (en && en.hp <= 0) _awardCombatKillXP(en);
    note = `Hit ${en.name} (-${dmg})`;
  } else {
    await pushDiceFX(en.x, en.y, { finalTotal: total, label: "MISS", color: "#94a3b8", isHit: false, mode: "player", fromX: viewState.player.x, fromY: viewState.player.y, tetherColor: "#f59e0b", fxStyle: getAttackFxStyle(w, w.ranged) });
  }

  if (combat.enemies.filter((e) => e.hp > 0 && !e.escaped).length === 0) {
    finishBattle("victory", hooks);
    return;
  }
  const wasSurp = combat.surprise;
  combat.surprise = false;
  setTimeout(() => runNonPlayerTurns(note, wasSurp, hooks), 160);
}

export async function handleAllyDowned(ally, events = [], hooks = {}) {
  if (!ally || !ally.fromParty || ally.hp > 0 || ally.permadead || ally.pendingRevival) {
    return null;
  }
  ally.hp = 0;
  ally.pendingRevival = true;
  const comp = (store.character?.companions || []).find(
    (c) => c && String(c.name || "").toLowerCase() === String(ally.name || "").toLowerCase()
  );
  if (comp) {
    comp.hp = 0;
    comp.pendingRevival = true;
  }
  await pushPopFX(ally.x, ally.y, "💀 DOWN!", "#f87171", "REVIVAL SAVE");

  return new Promise((resolve) => {
    combat.pendingRevival = {
      allyId: ally.id,
      name: ally.name,
      x: ally.x,
      y: ally.y,
      rolling: false,
      ally,
      events,
      hooks,
      resolve
    };
    saveState();
    hooks?.setTicker?.(`💀 ${ally.name} went down! Roll Revival Save (DC 12)!`);
    hooks?.syncUI?.();
    if (typeof hooks?.autoResolveRevival === "number") {
      void resolvePendingRevivalRoll(hooks.autoResolveRevival);
    }
  });
}

export async function resolvePendingRevivalRoll(forcedD20 = null) {
  const pr = combat.pendingRevival;
  if (!pr || pr.rolling) return null;
  pr.rolling = true;
  pr.hooks?.syncUI?.();

  const d20 = (typeof forcedD20 === "number") ? forcedD20 : (Math.floor(Math.random() * 20) + 1);
  await animateOverlayD20(d20, "REVIVAL", 0, d20, 12);

  const companions = store.character?.companions || [];
  const compIdx = companions.findIndex(
    (c) => c && String(c.name || "").toLowerCase() === String(pr.ally?.name || "").toLowerCase()
  );
  const comp = compIdx >= 0 ? companions[compIdx] : null;

  let result;
  let noticeMsg = "";
  let noticeKind = "info";
  if (d20 === 20) {
    const revivedHp = Math.max(1, Math.round((comp?.maxHp || pr.ally.maxHp || 10) * 0.5));
    pr.ally.hp = revivedHp;
    pr.ally.pendingRevival = false;
    if (comp) {
      comp.hp = revivedHp;
      comp.pendingRevival = false;
    }
    playHealChime();
    await pushPopFX(pr.ally.x, pr.ally.y, "NAT 20!", "#facc15", `+${revivedHp} HP`);
    noticeMsg = `🎲 ${pr.ally.name} rolled a Nat 20! Revived at ${revivedHp} HP!`;
    noticeKind = "heal";
    pr.events?.push(`${pr.ally.name} revived on Nat 20 (${revivedHp} HP)`);
    result = { outcome: "crit", d20, hp: revivedHp, name: pr.ally.name };
  } else if (d20 >= 12) {
    pr.ally.hp = 1;
    pr.ally.pendingRevival = false;
    if (comp) {
      comp.hp = 1;
      comp.pendingRevival = false;
    }
    playHealChime();
    await pushPopFX(pr.ally.x, pr.ally.y, String(d20), "#4ade80", "SAVED! (1 HP)");
    noticeMsg = `🎲 ${pr.ally.name} rolled ${d20} vs DC 12 — stabilized at 1 HP!`;
    noticeKind = "heal";
    pr.events?.push(`${pr.ally.name} saved (${d20} vs DC 12, 1 HP)`);
    result = { outcome: "saved", d20, hp: 1, name: pr.ally.name };
  } else {
    pr.ally.hp = 0;
    pr.ally.pendingRevival = false;
    pr.ally.permadead = true;
    if (compIdx >= 0) companions.splice(compIdx, 1);
    if (!Array.isArray(combat.fallenLog)) combat.fallenLog = [];
    combat.fallenLog.push(pr.ally.name);
    await pushPopFX(pr.ally.x, pr.ally.y, String(d20), "#f87171", "FALLEN");
    noticeMsg = `💀 ${pr.ally.name} rolled ${d20} vs DC 12 and fell in battle.`;
    noticeKind = "dmg";
    pr.events?.push(`${pr.ally.name} fell (${d20} vs DC 12)`);
    result = { outcome: "failed", d20, hp: 0, name: pr.ally.name };
  }

  combat.pendingRevival = null;
  saveState();
  if (pr.hooks?.showNotice) pr.hooks.showNotice(noticeMsg, noticeKind);
  else flashNotice(noticeMsg, 3600);
  pr.hooks?.setTicker?.(noticeMsg);
  pr.hooks?.syncUI?.();
  pr.resolve(result);
  return result;
}

async function runFaction(units, isAlly, events, hooks) {
  for (const u of units) {
    if (!combat.active || u.hp <= 0 || u.escaped) continue;
    /* MAGIC_RUNFACTION_HOOK */
    if ((u.poisonTurns || 0) > 0) {
      const pd = Math.max(1, Number(u.poisonDmg) || 2);
      u.hp = Math.max(0, u.hp - pd);
      u.poisonTurns -= 1;
      events.push(`${u.name} takes -${pd} poison`);
      await pushPopFX(u.x, u.y, `-${pd}`, "#a3e635", "POISON");
      if (u.hp <= 0) {
        if (isAlly) {
          await handleAllyDowned(u, events, hooks);
          continue;
        }
        _awardCombatKillXP(u);
        if (combat.enemies.filter((e) => e.hp > 0 && !e.escaped).length === 0) { finishBattle("victory", hooks); return "stop"; }
        continue;
      }
    }
    if ((u.frozen || 0) > 0) {
      u.frozen -= 1;
      events.push(`${u.name} is frozen and skips turn`);
      await pushPopFX(u.x, u.y, "❄️", "#38bdf8", "FROZEN");
      continue;
    }
    if ((u.feared || 0) > 0) {
      u.feared -= 1;
      events.push(`${u.name} recovers from Fear`);
      await pushPopFX(u.x, u.y, "😱", "#c084fc", "FEARED");
      continue;
    }
    const foes = isAlly
      ? combat.enemies.filter((e) => e.hp > 0 && !e.escaped)
      : [{ isPlayer: true, name: "You", x: viewState.player.x, y: viewState.player.y, hp: store.character.hp, maxHp: store.character.maxHp },
         ...combat.allies.filter((a) => a.hp > 0 && !a.escaped)];
    if (!foes.length) return;

    /* TAUNT_AGGRO_OVERRIDE */
    if (!isAlly && (u.tauntedTurns || 0) > 0) {
      u.tauntedTurns -= 1;
      const playerFoe = foes.find((f) => f && f.isPlayer && f.hp > 0);
      if (playerFoe) {
        foes.length = 0;
        foes.push(playerFoe);
      }
    }

    /* ALLY_FORMATION_AI */
    if (isAlly && u.order && u.order.type === "move") {
      if (u.x === u.order.x && u.y === u.order.y) {
        u.order = u.order.holdOnArrival ? { type: "hold", x: u.x, y: u.y } : null;
      } else {
        const dest = { x: u.order.x, y: u.order.y };
        const step = stepToward(u, (p) => p.x === dest.x && p.y === dest.y, u.id, u.role === "stalker" ? 2 : 1);
        if (step.x !== u.x || step.y !== u.y) {
          u.x = step.x; u.y = step.y;
          const _hzDead = await applyHexHazardOnEnter(u, u.x, u.y, false, events, hooks);
          if (_hzDead) {
            await handleAllyDowned(u, events, hooks);
            continue;
          }
          events.push(`${u.name} moves into formation`);
          if (u.x === dest.x && u.y === dest.y) {
            u.order = u.order.holdOnArrival ? { type: "hold", x: u.x, y: u.y } : null;
          }
          hooks.syncUI?.();
          continue;
        } else {
          // Blocked on path — hold current spot for this turn
          events.push(`${u.name} holds formation (path blocked)`);
        }
      }
    }

    if (u.role === "healer") {
      const pool = isAlly
        ? [{ isPlayer: true, name: "You", x: viewState.player.x, y: viewState.player.y, hp: store.character.hp, maxHp: store.character.maxHp },
           ...combat.allies.filter((a) => a.hp > 0 && !a.escaped)]
        : combat.enemies.filter((e) => e.hp > 0 && !e.escaped);
      // Casters/healers explicitly cannot heal themselves
      const wounded = pool.filter((f) => f !== u && f.id !== u.id && f.hp < f.maxHp && distDet(u, f) <= 3).sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0];
      if (wounded) {
        const amt = Math.min(3, wounded.maxHp - wounded.hp);
        if (wounded.isPlayer) store.character.hp = Math.min(store.character.maxHp, store.character.hp + amt);
        else wounded.hp += amt;
        playHealChime();
        events.push(`${u.name} heals ${wounded.name} (+${amt})`);
        await pushPopFX(wounded.x, wounded.y, `+${amt}`, "#2dd4bf", "HEALED", { fromX: u.x, fromY: u.y, tetherColor: "#2dd4bf", fxStyle: "heal", dur: 760, flightMs: 360 });
        hooks.syncUI?.();
        continue;
      }
    }

    // Enemy Caster AI: Fire Ball, Heal (another enemy), Fear, Poison Gas (Range 5, no hex hazards)
    if (!isAlly && u.role === "caster") {
      const clearShot = (a, b) => distDet(a, b) <= 1 || hasLineOfSight(a, b);
      // 1. Heal a wounded enemy ally (never self)
      const alliesPool = combat.enemies.filter((e) => e !== u && e.id !== u.id && e.hp > 0 && !e.escaped && e.hp < e.maxHp && distDet(u, e) <= 5);
      if (alliesPool.length && Math.random() < 0.45) {
        alliesPool.sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp));
        const hurt = alliesPool[0];
        const amt = Math.min(4, hurt.maxHp - hurt.hp);
        hurt.hp += amt;
        playHealChime();
        events.push(`${u.name} casts Heal on ${hurt.name} (+${amt})`);
        await pushPopFX(hurt.x, hurt.y, `+${amt}`, "#4ade80", "HEAL", { fromX: u.x, fromY: u.y, tetherColor: "#4ade80", fxStyle: "heal", dur: 760, flightMs: 360 });
        hooks.syncUI?.();
        continue;
      }
      // 2. Pick target within 5 hexes with LOS
      const validFoes = foes.filter((f) => distDet(u, f) <= 5 && clearShot(u, f)).sort((a, b) => distDet(u, a) - distDet(u, b));
      if (validFoes.length) {
        const tgt = validFoes[0];
        const rSpell = Math.random();
        const canFear = !(u._lastFearTarget && u._lastFearTarget === (tgt.isPlayer ? "player" : tgt.id));
        if (rSpell < 0.25 && canFear) {
          // Fear: push 1 hex away + skip 1 turn
          u._lastFearTarget = tgt.isPlayer ? "player" : tgt.id;
          const away = stepAway(tgt, u, tgt.isPlayer ? "__player__" : tgt.id);
          if (tgt.isPlayer) {
            if (away.x !== viewState.player.x || away.y !== viewState.player.y) {
              viewState.player = { x: away.x, y: away.y };
              await applyHexHazardOnEnter(null, away.x, away.y, true, events, hooks);
            }
            combat.playerStatus.feared = Math.max(1, combat.playerStatus.feared || 0);
            events.push(`${u.name} casts Fear on You!`);
            await pushPopFX(viewState.player.x, viewState.player.y, "😱", "#c084fc", "FEARED!", { fromX: u.x, fromY: u.y, tetherColor: "#c084fc", fxStyle: "fear", dur: 840, flightMs: 400, isHit: true });
          } else {
            tgt.x = away.x; tgt.y = away.y;
            tgt.feared = Math.max(1, tgt.feared || 0);
            const _fearDead = await applyHexHazardOnEnter(tgt, away.x, away.y, false, events, hooks);
            events.push(`${u.name} casts Fear on ${tgt.name}!`);
            await pushPopFX(tgt.x, tgt.y, "😱", "#c084fc", "FEARED!", { fromX: u.x, fromY: u.y, tetherColor: "#c084fc", fxStyle: "fear", dur: 840, flightMs: 400, isHit: true });
            if (_fearDead) await handleAllyDowned(tgt, events, hooks);
          }
          hooks.syncUI?.();
          continue;
        } else if (rSpell < 0.55) {
          // Poison Gas: moderate damage over 2 turns
          u._lastFearTarget = null;
          const pDmg = Math.max(2, Math.floor((u.dmg || 3) * 0.65));
          if (tgt.isPlayer) {
            combat.playerStatus.poisonTurns = 2;
            combat.playerStatus.poisonDmg = pDmg;
            store.character.poisoned = true;
            events.push(`${u.name} casts Poison Gas on You (${pDmg}/rd, 2r)`);
            await pushPopFX(viewState.player.x, viewState.player.y, "☠️", "#a3e635", "POISON GAS", { fromX: u.x, fromY: u.y, tetherColor: "#a3e635", fxStyle: "poison", dur: 840, flightMs: 400, isHit: true });
          } else {
            tgt.poisonTurns = 2;
            tgt.poisonDmg = pDmg;
            events.push(`${u.name} casts Poison Gas on ${tgt.name}`);
            await pushPopFX(tgt.x, tgt.y, "☠️", "#a3e635", "POISON GAS", { fromX: u.x, fromY: u.y, tetherColor: "#a3e635", fxStyle: "poison", dur: 840, flightMs: 400, isHit: true });
          }
          hooks.syncUI?.();
          continue;
        } else {
          // Fire Ball: ranged attack
          u._lastFearTarget = null;
          const d20 = Math.floor(Math.random() * 20) + 1;
          const total = d20 + (u.atk || 2);
          const def = tgt.isPlayer ? playerDefense() : unitDefense(tgt, true);
          const hit = d20 === 20 || (d20 !== 1 && total >= def);
          const crit = d20 === 20;
          if (hit) {
            const dmg = (u.dmg || 3) + (crit ? 2 : 1);
            await pushDiceFX(tgt.x, tgt.y, {
              finalTotal: total, label: crit ? "CRIT!" : "FIRE BALL!", dmgText: `-${dmg}`,
              color: "#fb923c", isHit: true, isCrit: crit, mode: "enemy",
              fromX: u.x, fromY: u.y, tetherColor: "#f97316", fxStyle: "fireball"
            });
            if (tgt.isPlayer) {
              const res = applyPlayerDamageWithSoak(dmg);
              saveState(); hooks.syncUI?.();
              const soakTxt = res.absorbed > 0 ? ` [${res.absorbed} soaked]` : "";
              events.push(`${u.name} Fire Balls You (-${res.overflow} HP${soakTxt})`);
              if (store.character.hp <= 0) { finishBattle("death", hooks); return "stop"; }
            } else {
              tgt.hp = Math.max(0, tgt.hp - dmg);
              events.push(`${u.name} Fire Balls ${tgt.name} (-${dmg})`);
              if (tgt.hp <= 0) await handleAllyDowned(tgt, events, hooks);
            }
          } else {
            await pushDiceFX(tgt.x, tgt.y, {
              finalTotal: total, label: "MISS", color: "#94a3b8", isHit: false, mode: "enemy",
              fromX: u.x, fromY: u.y, tetherColor: "#f97316", fxStyle: "fireball"
            });
          }
          continue;
        }
      }
    }

    const hasClearShot = (from, to) => distDet(from, to) <= 1 || hasLineOfSight(from, to);
    foes.sort((a, b) => {
      const aShot = (distDet(u, a) <= (u.range || 1) && hasClearShot(u, a)) ? 0 : 1;
      const bShot = (distDet(u, b) <= (u.range || 1) && hasClearShot(u, b)) ? 0 : 1;
      if (aShot !== bShot) return aShot - bShot;
      return distDet(u, a) - distDet(u, b);
    });
    const target = foes[0];
    const d = distDet(u, target);

    const resolveNpcAttack = async () => {
      const highBonus = getTerrain(u.x, u.y) === "high" ? 2 : 0;
      const d20 = Math.floor(Math.random() * 20) + 1;
      const total = d20 + (u.atk || 1) + highBonus;
      const isRangedAtk = (u.range || 1) >= 3;
      const def = target.isPlayer ? playerDefense() : unitDefense(target, isRangedAtk);
      const hit = d20 === 20 || (d20 !== 1 && total >= def);
      const crit = d20 === 20;
      const npcFxStyle = getAttackFxStyle(u, isRangedAtk);
      const isAquaticBeast = npcFxStyle === "beast_claw" && /\b(serpent|kraken|leviathan|kelpie|reef|river\s+drake|eel|lurker|tide)\b/i.test(String(u.name || ""));
      const tetherCol = isAquaticBeast ? "#2dd4bf" : (isAlly ? "#f59e0b" : "#ef4444");
      if (hit) {
        const dmg = crit ? (u.dmg || 3) + 2 : (u.dmg || 3);
        await pushDiceFX(target.x, target.y, {
          finalTotal: total, label: crit ? "CRIT!" : "HIT!", dmgText: `-${dmg}`,
          color: isAlly ? "#38bdf8" : "#f87171", isHit: true, isCrit: crit, mode: isAlly ? "ally" : "enemy",
          fromX: u.x, fromY: u.y, tetherColor: tetherCol, fxStyle: npcFxStyle
        });
        if (target.isPlayer) {
          const res = applyPlayerDamageWithSoak(dmg);
          saveState();
          hooks.syncUI?.();
          const soakTxt = res.absorbed > 0 ? ` [${res.absorbed} soaked]` : "";
          let poisonNote = "";
          if (!store.character.poisoned && res.overflow > 0 && /spider|viper|serpent|snake|venom|bog|mire|plague|rat|ghoul|rot/i.test(String(u.name || "")) && Math.random() < 0.30) {
            store.character.poisoned = true;
            poisonNote = " [POISONED!]";
            await pushPopFX(viewState.player.x, viewState.player.y, "POISON", "#a3e635", "POISONED!");
          }
          events.push(`${u.name} hits You (-${res.overflow} HP${soakTxt}${poisonNote})`);
          if (store.character.hp <= 0) { finishBattle("death", hooks); return "stop"; }
        } else {
          target.hp = Math.max(0, target.hp - dmg);
          if (isAlly && target && target.hp <= 0) _awardCombatKillXP(target);
          events.push(`${u.name} hits ${target.name} (-${dmg})`);
          if (!isAlly && !target.isPlayer && target.hp <= 0) {
            await handleAllyDowned(target, events, hooks);
          }
          if (isAlly && combat.enemies.filter((e) => e.hp > 0 && !e.escaped).length === 0) {
            finishBattle("victory", hooks);
            return "stop";
          }
        }
      } else {
        await pushDiceFX(target.x, target.y, {
          finalTotal: total, label: "MISS", color: "#94a3b8", isHit: false, mode: isAlly ? "ally" : "enemy",
          fromX: u.x, fromY: u.y, tetherColor: tetherCol, fxStyle: npcFxStyle
        });
      }
      return "done";
    };

    if ((u.role === "archer" || u.role === "healer" || u.role === "caster") && d === 1) {
      const away = stepAway(u, target, u.id);
      if (away.x !== u.x || away.y !== u.y) { u.x = away.x; u.y = away.y; continue; }
    }

    if (d <= u.range && hasClearShot(u, target)) {
      const res = await resolveNpcAttack();
      if (res === "stop") return;
      continue;
    }

    if (isAlly && u.order && u.order.type === "hold") {
      events.push(`${u.name} holds position`);
      continue;
    }
    const isRangedUnit = (u.range || 1) > 1 && ["archer", "caster", "healer"].includes(u.role);
    const next = stepToward(
      u,
      (p) => {
        const dp = distDet(p, target);
        return isRangedUnit ? (dp <= u.range && hasClearShot(p, target)) : (dp <= 1);
      },
      u.id,
      u.role === "stalker" ? 2 : 1
    );
    if (next.x !== u.x || next.y !== u.y) { u.x = next.x; u.y = next.y; const _hzDead = await applyHexHazardOnEnter(u, u.x, u.y, false, events, hooks); if (_hzDead) { if (!isAlly) _awardCombatKillXP(u); else await handleAllyDowned(u, events, hooks); if (combat.enemies.filter((e) => e.hp > 0 && !e.escaped).length === 0) { finishBattle("victory", hooks); return "stop"; } continue; } }
    // Stalkers can attack immediately after moving up to 2 hexes into melee range
    if (u.role === "stalker" && distDet(u, target) <= 1) {
      const res = await resolveNpcAttack();
      if (res === "stop") return;
    }
  }
}

export async function runNonPlayerTurns(playerNote = "", skipEnemies = false, hooks = {}) {
  if (!combat.active) return;
  combat.turnBusy = true;
  const events = [];
  const livingAllies = combat.allies.filter((a) => a.hp > 0 && !a.escaped);
  if (livingAllies.length) {
    hooks.setTicker?.("Allies acting...");
    await runFaction(livingAllies, true, events, hooks);
    if (!combat.active) return;
  }
  if (!skipEnemies) {
    const livingEnemies = combat.enemies.filter((e) => e.hp > 0 && !e.escaped);
    if (livingEnemies.length) {
      hooks.setTicker?.("Enemies acting...");
      await runFaction(livingEnemies, false, events, hooks);
      if (!combat.active) return;
    }
  }
  if (combat.enemies.filter((e) => e.hp > 0 && !e.escaped).length === 0) {
    finishBattle("victory", hooks);
    return;
  }
  /* MAGIC_ROUND_TICK */
  // Decrement active 2-round hex overlays
  if (Array.isArray(combat.hexEffects) && combat.hexEffects.length) {
    combat.hexEffects.forEach((h) => { h.roundsLeft -= 1; });
    combat.hexEffects = combat.hexEffects.filter((h) => h.roundsLeft > 0);
  }
  // Tick player poison DoT
  if (combat.playerStatus && combat.playerStatus.poisonTurns > 0) {
    const pd = Math.max(1, Number(combat.playerStatus.poisonDmg) || 2);
    combat.playerStatus.poisonTurns -= 1;
    const res = applyPlayerDamageWithSoak(pd);
    saveState();
    events.push(`Poison ticks (-${res.overflow} HP)`);
    await pushPopFX(viewState.player.x, viewState.player.y, `-${res.overflow}`, "#a3e635", "POISON");
    if (store.character.hp <= 0) { finishBattle("death", hooks); return; }
  }
  // Handle Concentration lock (caster has no turn while maintaining 2-round spell)
  if (combat.concentration && combat.concentration.roundsLeft > 0) {
    combat.concentration.roundsLeft -= 1;
    if (combat.concentration.roundsLeft > 0) {
      const sp = SPELL_BY_ID[combat.concentration.spellId];
      hooks.setTicker?.(`✨ Concentrating on ${sp ? sp.name : "spell"} (${combat.concentration.roundsLeft} round left) — turn locked.`);
      hooks.syncUI?.();
      setTimeout(() => runNonPlayerTurns(`Maintaining ${sp ? sp.name : "spell"}`, false, hooks), 550);
      return;
    } else {
      const sp = SPELL_BY_ID[combat.concentration.spellId];
      combat.concentration = null;
      events.push(`${sp ? sp.name : "Spell"} faded`);
    }
  }
  // Handle Player Feared/Frozen turn skip
  if (combat.playerStatus && (combat.playerStatus.feared > 0 || combat.playerStatus.frozen > 0)) {
    const wasFear = combat.playerStatus.feared > 0;
    if (wasFear) combat.playerStatus.feared -= 1;
    else combat.playerStatus.frozen -= 1;
    hooks.setTicker?.(wasFear ? "😱 You are Feared and lose your turn!" : "❄️ You are Frozen and lose your turn!");
    hooks.syncUI?.();
    setTimeout(() => runNonPlayerTurns(wasFear ? "Feared (skipped)" : "Frozen (skipped)", false, hooks), 550);
    return;
  }

  combat.bracing = false; /* TAUNT_COOLDOWN_TICK */ if (combat.tauntCooldown > 0) combat.tauntCooldown -= 1;
  combat.movedThisTurn = false;
  combat.pendingNote = "";
  combat.turnBusy = false;
  hooks.setTicker?.(`${playerNote ? playerNote + " · " : ""}${events.join(" · ") || "Your turn!"}`);
  hooks.syncUI?.();
}

export function finishBattle(reason, hooks = {}) {
  if (combat.pendingRevival?.resolve) {
    const staleResolve = combat.pendingRevival.resolve;
    combat.pendingRevival = null;
    staleResolve(null);
  }
  combat.active = false;
  combat.turnBusy = false;
  combat.bracing = false;

  // Sync companion HP & preserve unresolved knockdown saves
  const fallen = [];
  const saved = [];
  if (store.character && Array.isArray(store.character.companions)) {
    const byName = new Map(combat.allies.map((a) => [a.name.toLowerCase(), a]));
    for (let i = store.character.companions.length - 1; i >= 0; i--) {
      const comp = store.character.companions[i];
      const u = byName.get(comp.name.toLowerCase());
      if (!u || u.permadead) continue;
      if (u.hp <= 0) {
        comp.hp = 0;
        comp.pendingRevival = true;
        fallen.push(`${comp.name} (Down — roll Revival Save!)`);
      } else {
        comp.hp = Math.max(1, Math.min(comp.maxHp, u.hp));
        comp.pendingRevival = false;
      }
    }
  }
  if (fallen.length || saved.length || (combat.fallenLog && combat.fallenLog.length)) {
    const parts = [];
    if (saved.length) parts.push(`Revived: ${saved.join(", ")}.`);
    if (combat.fallenLog && combat.fallenLog.length) parts.push(`💀 Fallen in battle: ${combat.fallenLog.join(", ")}.`);
    if (fallen.length) parts.push(`Downed: ${fallen.join(", ")}.`);
    store.fallenNotice = parts.join(" ");
  }

  // Clear defeated underworld or overworld map enemy token
  if (store.activeMapEnemy) {
    const me = store.activeMapEnemy;
    if (reason === "victory") {


    // Cull / Kill-Count Quest Progress (matches enemy type across all battles)
    if (Array.isArray(store.leads)) {
      const slainUnits = (combat.enemies || []).filter((e) => e && e.hp <= 0);
      const matchesCull = (unit, cullType) => {
        const nm = String(unit?.name || "").toLowerCase();
        const rl = String(unit?.role || "").toLowerCase();
        if (cullType === "beast") {
          return rl === "beast" || /\b(wolf|wolves|warg|hound|bear|boar|spider|crawler|beast|viper|serpent|bat|rat|wyvern|drake|feral|dire)\b/.test(nm);
        }
        if (cullType === "undead") {
          return /\b(skeleton|wight|ghoul|zombie|undead|shade|specter|wraith|barrow|bone|necromancer|lich)\b/.test(nm);
        }
        if (cullType === "bandit") {
          return /\b(bandit|raider|brigand|reaver|outlaw|thug|orc|goblin|marauder|cutthroat|sellsword|cultist)\b/.test(nm);
        }
        return true;
      };
      for (const lead of store.leads) {
        if (!lead || lead.status !== "active" || lead.objectiveType !== "cull") continue;
        const target = Math.max(1, Number(lead.targetCount) || 4);
        const hits = slainUnits.filter((u) => matchesCull(u, lead.cullType)).length;
        if (hits > 0) {
          lead.progress = Math.min(target, (Number(lead.progress) || 0) + hits);
          if (lead.progress >= target) {
            lead.status = "ready";
            store.leads.forEach((x) => { if (x && typeof x === "object") x.tracked = false; });
            lead.tracked = true;
            hooks.showNotice?.(`✅ ${lead.text} complete (${lead.progress}/${target})! Return to ${lead.turnInName} to collect.`, "heal");
          } else {
            hooks.showNotice?.(`⚔️ ${lead.text}: ${lead.progress}/${target}`, "info");
          }
          saveState();
        }
      }
    }

    // 100% Guaranteed Quest Item Drop for any active kill_loot Tavern/Elder Hall Quest
    if (Array.isArray(store.leads)) {
      const slainNamesLow = (combat.enemies || [])
        .filter((e) => e && e.hp <= 0)
        .map((e) => String(e.name || "").toLowerCase());
      const activePoiId = String(store.activeMapEnemy?.poiId || "");
      for (const lead of store.leads) {
        if (!lead || lead.status !== "active" || (!lead.charterId && lead.kind !== "contract")) continue;
        if (lead.chapterGate || lead.isMainQuest || String(lead.id || "").startsWith("ch_gate_lair_")) continue;
        if (["chest_loot", "sabotage", "cull", "delivery"].includes(lead.objectiveType)) continue;
        const bossLow = String(lead.bossName || "").toLowerCase();
        const poiMatch = activePoiId === `quest_boss_${lead.id}` || activePoiId === `enemy_boss_${lead.id}`;
        const nameMatch = bossLow && slainNamesLow.some((n) => n.includes(bossLow) || bossLow.includes(n));
        if (poiMatch || nameMatch) {
          if (lead.questItem) addItemToBackpack(lead.questItem, 1);
          lead.status = "ready";
          store.leads.forEach((x) => { if (x && typeof x === "object") x.tracked = false; });
          lead.tracked = true;
          saveState();
          const dropTxt = lead.questItem ? `Recovered ${lead.questItem} (100% quest drop)! ` : "";
          hooks.showNotice?.(`✅ ${dropTxt}Return to ${lead.turnInName} (${lead.turnInQ}, ${lead.turnInR}) to turn in.`, "heal");
        }
      }
      // Chapter Boss victory check (strict: only on battle victory vs chapter boss)
      try {
        const gate = store.chapterGate;
        if (gate && gate.stage === "boss_active" && !gate.targetDefeated) {
          const bossLow = String(gate.bossName || "").toLowerCase();
          const isBossPoi = activePoiId === "poi_chapter_boss";
          const matchedBossName = slainNamesLow.some((n) =>
            (bossLow && n.includes(bossLow)) ||
            (gate.chapter === 1 && /bog-reaver captain/.test(n)) ||
            (gate.chapter === 2 && /vault-keeper vane/.test(n)) ||
            (gate.chapter === 3 && /ford warband chief/.test(n)) ||
            (gate.chapter === 4 && /wayfinder's warden/.test(n))
          );
          if (isBossPoi || matchedBossName) {
            gate.targetDefeated = true;
            if (gate.targetItem) {
              const resAdd = typeof addItemToBackpack === "function" ? addItemToBackpack(gate.targetItem, 1) : null;
              if ((!resAdd || !resAdd.added) && Array.isArray(store.character?.slots?.backpack)) {
                const pack = store.character.slots.backpack;
                const already = pack.some((raw) => String(raw || "").toLowerCase().includes(String(gate.targetItem).toLowerCase()));
                if (!already) {
                  const emptyIdx = pack.findIndex((x) => !x || !String(x).trim());
                  if (emptyIdx !== -1) pack[emptyIdx] = gate.targetItem;
                  else store.pendingLoot = { name: gate.targetItem, type: "item" };
                }
              }
              gate.itemCollected = true;
            }
            gate.stage = "ready_to_turn_in";
            gate.status = "ready_to_turn_in";
            resetChapterStall(5);

            // Immediately flip formal Chapter quest card & compass pointer to Turn-In
            const leadId = `ch_gate_lair_${gate.chapter}`;
            if (Array.isArray(store.leads)) {
              const chLead = store.leads.find((l) => l && (l.id === leadId || Number(l.chapterGate) === Number(gate.chapter)));
              if (chLead) {
                chLead.status = "ready";
                chLead.text = `Ch. ${gate.chapter}: Return ${gate.targetItem} to ${gate.turnInNpc || gate.contactNpc}`;
                chLead.turnInName = gate.turnInNpc || gate.contactNpc || "Aldervale";
                chLead.turnInQ = typeof gate.turnInQ === "number" ? gate.turnInQ : 0;
                chLead.turnInR = typeof gate.turnInR === "number" ? gate.turnInR : 0;
                store.leads.forEach((x) => { if (x && typeof x === "object") x.tracked = false; });
                chLead.tracked = true;
              }
            }
            saveState();
            if (typeof window !== "undefined") {
              window.dispatchEvent(new CustomEvent("elderwild-gate-ready", { detail: { gate } }));
            }
          }
        }
      } catch (e) { console.warn("Chapter gate victory hook error:", e); }
    }

    recordChapterChecklistProgress("win_battles", 1);
      if (me.scope === "underworld") {
        viewState.pois = (viewState.pois || []).filter(
          (p) => !(p && p.kind === "enemy" && (p.id === me.poiId || (p.x === me.x && p.y === me.y)))
        );
        persistSubmap();
      } else if (me.scope === "overworld" && Array.isArray(store.atlasState?.roamingEnemies)) {
        store.atlasState.roamingEnemies = store.atlasState.roamingEnemies.filter((e) => e && e.id !== me.enemyId);
      }
    } else if (me.scope === "overworld" && Array.isArray(store.atlasState?.roamingEnemies)) {
      const reEnemy = store.atlasState.roamingEnemies.find((e) => e && e.id === me.enemyId);
      if (reEnemy) { reEnemy.aggro = false; reEnemy.chaseLeft = 0; reEnemy.cooldown = 4; }
    }
    if (reason === "victory" && me.scope === "underworld" && viewState.submapTemplate === "dungeon") {
      const noEnemiesLeft = !(viewState.pois || []).some((p) => p && p.kind === "enemy");
      const wasBoss = Boolean(me.isBoss || (!viewState.stairsHex && noEnemiesLeft));
      const hasPortal = (viewState.pois || []).some((p) => p && p.kind === "portal");
      if (wasBoss && !hasPortal) {
        const px = typeof me.x === "number" ? me.x : viewState.player.x;
        const py = typeof me.y === "number" ? me.y : viewState.player.y;
        viewState.pois.push({
          id: `return_portal_${Date.now()}`,
          x: px,
          y: py,
          kind: "portal",
          name: "Return Portal",
          icon: "🌀"
        });
        persistSubmap();
        hooks.showNotice?.("🌀 A Return Portal shimmers open — step into it to teleport straight to the overworld!", "heal");
      }
    }
    store.activeMapEnemy = null;
  }

  // Legacy proximity auto-complete removed: quests now require defeating their named boss / completing their explicit objective.

  // Victory or escape ALWAYS clears the overworld encounter lock!
  store.activeVenue = null;
  store.encounterLocked = false;
  store.encounterHexKey = null;
  saveState();

  const slainSnapshot = (combat.enemies || []).filter((e) => e && e.hp <= 0).map((e) => ({ name: e.name || "foe", role: e.role || "", kind: e.kind || "", ac: e.ac, hp: e.maxHp || e.hp || 1 }));
  const slain = slainSnapshot.length;
  const allyNote = fallen.length ? ` Fallen allies: ${fallen.join(", ")}.` : "";

  setTimeout(() => {
    _awardDeadEnemiesList(combat.enemies);
    combat.enemies = [];
    combat.allies = [];
    if (reason === "death") {
      store.activeMapEnemy = null;
      hooks.openDrawer?.(false);
      hooks.triggerRevive?.();
      return;
    }
    if (store.character && (store.character.venomCoating || 0) > 0) {
      store.character.venomCoating = Math.max(0, Number(store.character.venomCoating) - 1);
    }
    if (store.character && (store.character.focusPolish || 0) > 0) {
      store.character.focusPolish = Math.max(0, Number(store.character.focusPolish) - 1);
    }
    if (reason === "victory" && store.character) {
      store.character.stepsSinceCampRest = Math.max(5, Number(store.character.stepsSinceCampRest) || 0);
    }
    if (viewState.isCampScene && reason === "victory") {
      viewState.mode = "explore";
      if (!viewState.campState) viewState.campState = {};
      viewState.campState.ambushCleared = true;
      viewState.campState.msg = "⚔️ Ambush defeated! Your camp is secure — you can safely Rest, Craft, or Break Camp.";
      viewState.campState.err = false;
      store.activeVenue = "camp";
    } else if (viewState.isCampScene) {
      viewState.isCampScene = false;
      viewState.campData = null;
      viewState.campState = null;
      store.activeVenue = null;
      exitToOverworld();
    } else if (viewState.inDetailMap && reason === "victory") {
      viewState.mode = "explore";
      persistSubmap();
      hooks.onTownGuardDefeated?.();
    } else if (viewState.inDetailMap) {
      exitToOverworld();
    } else {
      viewState.mode = "overworld";
      viewState.inDetailMap = false;
      updateCameraTarget(true);
    }
    if (reason === "escaped") {
      // Fleeing never grants victory coins or loot
      store.pendingCoinsCopper = 0;
      store.pendingLoot = null;
      store.pendingLootQueue = [];
      store.pendingVictoryLoot = null;
      if (store.history) {
        const escLine = `You break away from the skirmish and put distance between yourself and the danger.${allyNote}`;
        store.history.push(`Player: [BATTLE_RESULT: Escaped!]`);
        store.history.push(`DM: ${escLine}`);
      }
      store.quickActions = [];
      store.rollChoices = [];
      saveState();
      hooks.syncUI?.();
      hooks.openDrawer?.(false);
      hooks.setTicker?.("Escaped the battle safely.");
      return;
    }

    hooks.syncUI?.();
    hooks.openDrawer?.(true);

    if (reason === "victory") {
    try {
      if (typeof window !== "undefined") {
        const rawList = slainSnapshot.length ? slainSnapshot : [];
        const slainUnits = rawList
          .filter(Boolean)
          .map((e) => ({ name: e.name || "foe", kind: e.kind || "", ac: e.ac, hp: e.maxHp || e.hp || 1 }));
        if (!slainUnits.length && typeof slain === "number" && slain > 0) {
          for (let i = 0; i < slain; i++) slainUnits.push({ name: "fallen foe", kind: "", hp: 1 });
        }
        window.dispatchEvent(new CustomEvent("elderwild-ready-to-loot", { detail: { slain: slainUnits, allyNote } }));
      }
    } catch (e) { console.warn("ready-to-loot dispatch error:", e); }
      // Handled locally in a single post-battle card (no redundant DM round-trip)
    }
  }, 550);
}


function _calcEnemyXP(en) {
  const mhp = Number(en?.maxHp || en?.hp || 8);
  const role = String(en?.role || "").toLowerCase();
  let xp = mhp <= 6 ? 5 : (mhp <= 12 ? 10 : (mhp <= 18 ? 15 : 20));
  if (role === "caster" || role === "healer" || /boss|chief|lord|captain/i.test(String(en?.name || ""))) xp += 3;
  return xp;
}


function _awardCombatKillXP(unit) {
  if (!unit || typeof unit !== "object") return 0;
  if (Number(unit.hp) > 0 || unit._xpAwarded) return 0;
  if (typeof store !== "undefined") {
    if (unit === store.character) return 0;
    if ((store.character?.companions || []).includes(unit)) return 0;
  }
  if (typeof viewState !== "undefined" && (viewState.allies || []).includes(unit)) return 0;
  if ((combat.allies || []).includes(unit)) return 0;
  unit._xpAwarded = true;
  const mhp = Number(unit.maxHp || unit.hp || 8);
  const role = String(unit.role || "").toLowerCase();
  let xp = mhp <= 6 ? 5 : (mhp <= 12 ? 10 : (mhp <= 18 ? 15 : 20));
  if (role === "caster" || role === "healer" || /boss|chief|lord|captain/i.test(String(unit.name || ""))) {
    xp += 3;
  }
  awardXP(xp, `Defeated ${unit.name || "foe"}`);
  try {
    const lootRes = { added: [], totalCoins: 0, fullSkipped: [] }; // Coins/loot now only via Search/Loot action
    if (typeof window !== "undefined" && (lootRes.added.length > 0 || lootRes.totalCoins > 0 || lootRes.fullSkipped.length > 0)) {
      window.dispatchEvent(new CustomEvent("elderwild-combat-loot", { detail: { unitName: unit.name || "foe", ...lootRes } }));
    }
  } catch (e) { console.warn("Loot roll error:", e); }
  return xp;
}

function _awardDeadEnemiesList(list) {
  if (!Array.isArray(list)) return 0;
  let total = 0;
  for (const u of list) {
    if (u && Number(u.hp) <= 0 && !u._xpAwarded) {
      total += _awardCombatKillXP(u);
    }
  }
  return total;
}

// === BEGIN PLAYER SPELL ENGINE (12 SPELLS + HEX HAZARDS) ===
export function isHexWallBlocked(x, y) {
  return Array.isArray(combat.hexEffects) && combat.hexEffects.some(
    (h) => h && h.spellId === "brick_wall" && h.roundsLeft > 0 && h.x === x && h.y === y
  );
}

export async function applyHexHazardOnEnter(unit, x, y, isPlayer, events, hooks) {
  if (!Array.isArray(combat.hexEffects) || !combat.hexEffects.length) return false;
  const hz = combat.hexEffects.find((h) => h && h.roundsLeft > 0 && h.x === x && h.y === y && h.spellId !== "brick_wall");
  if (!hz) return false;

  const wx = _combatWx();
  const cfg = hz.spellId === "lava"
    ? { dmg: Math.max(1, 4 + (wx.lavaDmgDelta || 0)), col: "#f97316", lbl: "LAVA!" }
    : hz.spellId === "ice_sheet"
      ? { dmg: Math.max(1, 3 + (wx.iceSheetDmgDelta || 0)), col: "#38bdf8", lbl: "ICE SHEET!" }
      : { dmg: 3, col: "#a3e635", lbl: "GAS CLOUD!" };

  if (isPlayer) {
    const res = applyPlayerDamageWithSoak(cfg.dmg);
    saveState();
    hooks?.syncUI?.();
    events?.push(`You enter ${cfg.lbl} (-${res.overflow} HP)`);
    await pushPopFX(x, y, `-${res.overflow}`, cfg.col, cfg.lbl);
    if (store.character.hp <= 0) { finishBattle("death", hooks); return true; }
    return false;
  } else if (unit) {
    unit.hp = Math.max(0, unit.hp - cfg.dmg);
    events?.push(`${unit.name} enters ${cfg.lbl} (-${cfg.dmg})`);
    await pushPopFX(x, y, `-${cfg.dmg}`, cfg.col, cfg.lbl);
    return unit.hp <= 0;
  }
  return false;
}

function getWandBonus() {
  const sl = store.character?.slots || {};
  const hand = /\bwand\b/i.test(sl.rightHand || "") ? sl.rightHand : sl.leftHand;
  return Math.max(0, parseItemBonus(hand || "")?.val || 0);
}

export function getDefaultPreparedSpellId(charObj = store.character) {
  if (!hasWandEquipped(charObj)) return null;
  const ws = ensureSpellbook(charObj);
  const prep = Array.isArray(ws.prepared) ? ws.prepared : [];
  if (prep[0] && SPELL_BY_ID[prep[0]]) return prep[0];
  for (const sid of prep) {
    if (sid && SPELL_BY_ID[sid]) return sid;
  }
  return null;
}

export function resolveDefaultSpellForEnemyClick(charObj = store.character) {
  const defSid = getDefaultPreparedSpellId(charObj);
  if (!defSid) return { spellId: null, blockedReason: null };
  const sp = SPELL_BY_ID[defSid];
  if (sp.target === "enemy" || (sp.target === "hex" && sp.id !== "brick_wall")) {
    return { spellId: defSid, blockedReason: null };
  }
  const ws = ensureSpellbook(charObj);
  const prep = Array.isArray(ws.prepared) ? ws.prepared : [];
  const firstOffense = prep.find((sid) => sid && SPELL_BY_ID[sid]?.target === "enemy");
  if (firstOffense) return { spellId: firstOffense, blockedReason: null };
  return {
    spellId: null,
    blockedReason: `${sp.icon} ${sp.name} (Slot 1) targets ${sp.target === "ally" ? "allies" : "an empty hex"} — pick an attack spell or click a valid target.`
  };
}

export function shouldCombatClickMoveInsteadOfCast(armedSpellId, { dist, blocked, hasEnemy, hasAlly, isSelf }) {
  if (!armedSpellId || dist !== 1 || blocked || hasEnemy || hasAlly || isSelf) return false;
  const sp = SPELL_BY_ID[armedSpellId];
  if (!sp) return true;
  return sp.target === "enemy" || sp.target === "ally";
}

export async function castPlayerSpell(spellId, tx, ty, hooks = {}) {
  if (!combat.active || combat.turnBusy) return false;
  if (combat.concentration && combat.concentration.roundsLeft > 0) {
    hooks.setTicker?.("You are maintaining Concentration and cannot act yet.");
    return false;
  }
  if (!hasWandEquipped(store.character)) {
    hooks.setTicker?.("Equip a Wand to cast spells.");
    combat.armedSpell = null;
  combat.allyOrder = null;
    return false;
  }
  const sp = SPELL_BY_ID[spellId];
  if (!sp) return false;

  const wx = _combatWx();
  const dist = distDet(viewState.player, { x: tx, y: ty });
  if (dist > wx.spellMaxRange) {
    hooks.setTicker?.(`${sp.name} out of range (max ${wx.spellMaxRange} hexes${wx.kind === "fog" ? " in Fog" : ""}).`);
    return false;
  }
  if (dist > 1 && !hasLineOfSight(viewState.player, { x: tx, y: ty })) {
    hooks.setTicker?.(`No line of sight to that hex for ${sp.name}.`);
    return false;
  }

  /* HIGH_STAT_SPELL_BONUS */
  const intScore = getEffectiveStat("INT");
  const wisScore = getEffectiveStat("WIS");
  const intMod = getMod(intScore);
  const wisMod = getMod(wisScore);
  const highIntBonus = intScore >= 16 ? 1 : 0;
  const highWisBonus = wisScore >= 16 ? 1 : 0;
  const wandBonus = getWandBonus();
  const spellAtk = intMod + wandBonus + 2;

  // --- A. SUPPORT SPELLS (Target: player or living companion) ---
  if (sp.target === "ally") {
    const isSelf = (tx === viewState.player.x && ty === viewState.player.y);
    const ally = isSelf ? null : combat.allies.find((a) => a.hp > 0 && !a.escaped && a.x === tx && a.y === ty);
    if (!isSelf && !ally) {
      hooks.setTicker?.(`Click yourself or a companion (within 5 hexes) to cast ${sp.name}.`);
      return false;
    }
    combat.turnBusy = true;
    combat.armedSpell = null;
  combat.allyOrder = null;
    let note = "";

    if (sp.id === "heal") {
      const amt = Math.max(4, 4 + Math.max(0, wisMod, intMod) + wandBonus + highWisBonus);
      if (isSelf) {
        store.character.hp = Math.min(store.character.maxHp, store.character.hp + amt);
        note = `Cast Heal on Self (+${amt} HP)`;
      } else {
        ally.hp = Math.min(ally.maxHp, ally.hp + amt);
        note = `Cast Heal on ${ally.name} (+${amt} HP)`;
      }
      playHealChime();
      await pushPopFX(tx, ty, `+${amt}`, "#4ade80", "HEAL", { fromX: viewState.player.x, fromY: viewState.player.y, tetherColor: "#4ade80", fxStyle: "heal", dur: isSelf ? 640 : 780, flightMs: isSelf ? 120 : 360, isHit: true });
    } else if (sp.id === "ward") {
      const amt = Math.max(2, 2 + wandBonus + highWisBonus);
      if (isSelf) {
        store.character.ward = { name: "Arcane Ward", soak: amt, hits: 3 };
        if (typeof restorePlayerSoak === "function") restorePlayerSoak("FULL", store.character);
        note = `Cast Ward on Self (Soak ${amt}, 3 hits)`;
      } else {
        ally.hp = Math.min(ally.maxHp, ally.hp + amt);
        ally.wardBonus = Math.max(ally.wardBonus || 0, amt);
        note = `Cast Ward on ${ally.name} (+${amt} guard)`;
      }
      playHealChime();
      await pushPopFX(tx, ty, `🛡️+${amt}`, "#38bdf8", "WARD", { fromX: viewState.player.x, fromY: viewState.player.y, tetherColor: "#38bdf8", fxStyle: "ward", dur: isSelf ? 640 : 780, flightMs: isSelf ? 120 : 360, isHit: true });
    } else if (sp.id === "antidote") {
      if (isSelf) {
        store.character.poisoned = false;
        combat.playerStatus.poisonTurns = 0;
        combat.playerStatus.feared = 0;
        combat.playerStatus.frozen = 0;
        note = "Cast Antidote on Self (cleansed)";
      } else {
        ally.poisonTurns = 0;
        ally.feared = 0;
        ally.frozen = 0;
        note = `Cast Antidote on ${ally.name} (cleansed)`;
      }
      playHealChime();
      await pushPopFX(tx, ty, "✨", "#2dd4bf", "CLEANSED", { fromX: viewState.player.x, fromY: viewState.player.y, tetherColor: "#2dd4bf", fxStyle: "cleanse", dur: isSelf ? 640 : 780, flightMs: isSelf ? 120 : 360, isHit: true });
    }

    combat.lastControlCast = { spellId: null, targetId: null };
    saveState();
    hooks.syncUI?.();
    const wasSurp = combat.surprise; combat.surprise = false;
    setTimeout(() => runNonPlayerTurns(note, wasSurp, hooks), 160);
    return true;
  }

  // --- B. HEX / DEFENSIVE SPELLS (Target: hex, 2-round Concentration) ---
  if (sp.target === "hex") {
    if (isBlocked(tx, ty) || isHexWallBlocked(tx, ty)) {
      hooks.setTicker?.("That hex is already blocked.");
      return false;
    }
    if (sp.id === "brick_wall") {
      const occ = occupiedSet(null);
      if (occ.has(tKey(tx, ty))) {
        hooks.setTicker?.("Brick Wall must be cast on an empty hex.");
        return false;
      }
    }
    combat.turnBusy = true;
    combat.armedSpell = null;
  combat.allyOrder = null;
    combat.lastControlCast = { spellId: null, targetId: null };
    combat.hexEffects = combat.hexEffects.filter((h) => !(h.x === tx && h.y === ty));
    const hexRounds = sp.id === "lava" ? (wx.lavaRounds || 2) : 2;
    combat.hexEffects.push({
      id: `hx_${Date.now()}`,
      spellId: sp.id,
      x: tx,
      y: ty,
      roundsLeft: hexRounds,
      caster: "player"
    });
    combat.concentration = { spellId: sp.id, x: tx, y: ty, roundsLeft: hexRounds };
    const col = sp.id === "lava" ? "#f97316" : sp.id === "ice_sheet" ? "#38bdf8" : sp.id === "gas_cloud" ? "#a3e635" : "#d6d3d1";
    const hexStyle = sp.id === "lava" ? "hex_lava" : sp.id === "ice_sheet" ? "hex_ice" : sp.id === "gas_cloud" ? "hex_gas" : "hex_wall";
    await pushPopFX(tx, ty, sp.icon, col, `${sp.name.toUpperCase()} (${hexRounds}r)`, { fromX: viewState.player.x, fromY: viewState.player.y, tetherColor: col, fxStyle: hexStyle, dur: 840, flightMs: 420, isHit: true });
    hooks.syncUI?.();
    const wasSurp = combat.surprise; combat.surprise = false;
    setTimeout(() => runNonPlayerTurns(`Cast ${sp.name} (Concentrating ${hexRounds}r)`, wasSurp, hooks), 160);
    return true;
  }

  // --- C. OFFENSIVE SPELLS (Target: enemy within 5 hexes) ---
  const en = combat.enemies.find((u) => u.hp > 0 && !u.escaped && u.x === tx && u.y === ty);
  if (!en) {
    hooks.setTicker?.(`Click an enemy (within 5 hexes) to cast ${sp.name}.`);
    return false;
  }
  combat.turnBusy = true;
  combat.armedSpell = null;
  combat.allyOrder = null;
  let note = "";

  // Consecutive Snow Ball or Fear on the same enemy fizzles (per-caster rule)
  if (sp.id === "snow_ball" || sp.id === "fear") {
    if (combat.lastControlCast.spellId === sp.id && combat.lastControlCast.targetId === en.id) {
      combat.lastControlCast = { spellId: null, targetId: null };
      note = `${sp.name} fizzled on ${en.name}!`;
      await pushPopFX(en.x, en.y, "FIZZLE", "#94a3b8", "NO EFFECT", {
        fromX: viewState.player.x,
        fromY: viewState.player.y,
        tetherColor: "#94a3b8",
        fxStyle: sp.id === "snow_ball" ? "snowball" : "fear",
        dur: 840,
        flightMs: sp.id === "snow_ball" ? 450 : 420,
        isHit: false
      });
      const wasSurp = combat.surprise; combat.surprise = false;
      setTimeout(() => runNonPlayerTurns(note, wasSurp, hooks), 160);
      return true;
    }
    combat.lastControlCast = { spellId: sp.id, targetId: en.id };

    if (sp.id === "snow_ball") {
      en.frozen = 1;
      const snowBonus = wx.snowballBonusDmg || 0;
      if (snowBonus > 0) {
        en.hp = Math.max(0, en.hp - snowBonus);
        if (en.hp <= 0) _awardCombatKillXP(en);
      }
      note = snowBonus > 0
        ? `Froze ${en.name} (-${snowBonus} frost DMG, skips next turn)`
        : `Froze ${en.name} (skips next turn)`;
      await pushPopFX(en.x, en.y, snowBonus > 0 ? `-${snowBonus}` : "❄️", "#38bdf8", "FROZEN!", {
        fromX: viewState.player.x,
        fromY: viewState.player.y,
        tetherColor: "#38bdf8",
        fxStyle: "snowball",
        dur: 960,
        flightMs: 500,
        isHit: true
      });
    } else {
      const away = stepAway(en, viewState.player, en.id);
      en.x = away.x; en.y = away.y;
      en.feared = 1;
      note = `Feared ${en.name} (pushed & skips turn)`;
      await pushPopFX(en.x, en.y, "😱", "#c084fc", "FEARED!", { fromX: viewState.player.x, fromY: viewState.player.y, tetherColor: "#c084fc", fxStyle: "fear", dur: 840, flightMs: 420, isHit: true });
      await applyHexHazardOnEnter(en, en.x, en.y, false, null, hooks);
      if (en.hp <= 0) _awardCombatKillXP(en);
    }
  } else {
    combat.lastControlCast = { spellId: null, targetId: null };

    if (sp.id === "fire_ball") {
      const d20 = Math.floor(Math.random() * 20) + 1;
      const total = d20 + spellAtk;
      const hit = d20 === 20 || (d20 !== 1 && total >= unitDefense(en, true));
      const crit = d20 === 20;
      if (hit) {
        const meltBonus = (en.frozen > 0 && (wx.fireVsFrozenBonus || 0) > 0) ? wx.fireVsFrozenBonus : 0;
        const base = Math.max(1, 6 + Math.max(0, intMod) + wandBonus + highIntBonus + (wx.fireDmgDelta || 0) + meltBonus);
        const dmg = crit ? base + 3 : base;
        await pushDiceFX(en.x, en.y, { finalTotal: total, label: crit ? "CRIT!" : (meltBonus ? "MELT!" : "FIRE BALL!"), dmgText: `-${dmg}`, color: "#fb923c", isHit: true, isCrit: crit, mode: "player", fromX: viewState.player.x, fromY: viewState.player.y, tetherColor: "#f97316", fxStyle: "fireball" });
        en.hp = Math.max(0, en.hp - dmg);
        if (en.hp <= 0) _awardCombatKillXP(en);
        note = `Fire Ball hit ${en.name} (-${dmg})`;
      } else {
        await pushDiceFX(en.x, en.y, { finalTotal: total, label: "MISS", color: "#94a3b8", isHit: false, mode: "player", fromX: viewState.player.x, fromY: viewState.player.y, tetherColor: "#f97316", fxStyle: "fireball" });
        note = `Fire Ball missed ${en.name}`;
      }
    } else if (sp.id === "lightning_ball") {
      const d20 = Math.floor(Math.random() * 20) + 1;
      const total = d20 + spellAtk;
      const hit = d20 === 20 || (d20 !== 1 && total >= unitDefense(en, true));
      const crit = d20 === 20;
      if (hit) {
        const base = Math.max(4, 4 + Math.max(0, intMod) + wandBonus + highIntBonus + (wx.lightningDmgDelta || 0));
        const dmg = crit ? base + 2 : base;
        await pushDiceFX(en.x, en.y, { finalTotal: total, label: crit ? "CRIT!" : "LIGHTNING!", dmgText: `-${dmg}`, color: "#facc15", isHit: true, isCrit: crit, mode: "player", fromX: viewState.player.x, fromY: viewState.player.y, tetherColor: "#facc15", fxStyle: "lightning" });
        en.hp = Math.max(0, en.hp - dmg);
        if (en.hp <= 0) _awardCombatKillXP(en);
        note = `Lightning hit ${en.name} (-${dmg})`;
        // Arc to 1 adjacent enemy (distance 1 from primary target)
        const arcTarget = combat.enemies.find((o) => o !== en && o.hp > 0 && !o.escaped && distDet(en, o) === 1);
        if (arcTarget) {
          const arcDmg = Math.max(2, Math.floor(dmg / 2));
          arcTarget.hp = Math.max(0, arcTarget.hp - arcDmg);
          if (arcTarget.hp <= 0) _awardCombatKillXP(arcTarget);
          await pushPopFX(arcTarget.x, arcTarget.y, `-${arcDmg}`, "#fde047", "ARC!", { fromX: en.x, fromY: en.y, tetherColor: "#facc15", fxStyle: "lightning", dur: 640, flightMs: 280, isHit: true });
          note += ` & arced to ${arcTarget.name} (-${arcDmg})`;
        }
      } else {
        await pushDiceFX(en.x, en.y, { finalTotal: total, label: "MISS", color: "#94a3b8", isHit: false, mode: "player", fromX: viewState.player.x, fromY: viewState.player.y, tetherColor: "#facc15", fxStyle: "lightning" });
        note = `Lightning Ball missed ${en.name}`;
      }
    } else if (sp.id === "poison_gas") {
      const pDmg = Math.max(2, 2 + Math.floor(Math.max(0, intMod) / 2) + wandBonus);
      en.poisonTurns = 2;
      en.poisonDmg = pDmg;
      note = `Poison Gas on ${en.name} (${pDmg}/rd for 2r)`;
      await pushPopFX(en.x, en.y, `☠️${pDmg}/r`, "#a3e635", "POISON (2r)", { fromX: viewState.player.x, fromY: viewState.player.y, tetherColor: "#a3e635", fxStyle: "poison", dur: 840, flightMs: 420, isHit: true });
    }
  }

  if (combat.enemies.filter((e) => e.hp > 0 && !e.escaped).length === 0) {
    finishBattle("victory", hooks);
    return true;
  }
  const wasSurp = combat.surprise; combat.surprise = false;
  setTimeout(() => runNonPlayerTurns(note, wasSurp, hooks), 160);
  return true;
}
// === END PLAYER SPELL ENGINE ===

export async function triggerPlayerTaunt(hooks = {}) {
  if (!combat.active || !combat.surpriseChecked || combat.turnBusy) return false;
  if (weaponInfo().wand) {
    hooks.setTicker?.("Cannot Taunt while wielding a Wand (forfeits armor soak).");
    return false;
  }
  if ((combat.tauntCooldown || 0) > 0) {
    hooks.setTicker?.(`Taunt is on cooldown (${combat.tauntCooldown} round${combat.tauntCooldown > 1 ? "s" : ""} left).`);
    return false;
  }
  const inRange = (combat.enemies || []).filter((e) => e && e.hp > 0 && !e.escaped && distDet(viewState.player, e) <= 4);
  if (!inRange.length) {
    hooks.setTicker?.("No enemies within 4 hexes to taunt.");
    return false;
  }
  combat.tauntCooldown = 3;
  inRange.forEach((e) => { e.tauntedTurns = 2; });
  pushPopFX(viewState.player.x, viewState.player.y, "🗣️", "#f97316", "TAUNT!");
  inRange.forEach((e) => pushPopFX(e.x, e.y, "💢", "#f97316", "TAUNTED"));
  hooks.setTicker?.(`🗣️ Taunted ${inRange.length} foe${inRange.length > 1 ? "s" : ""} for 2 rounds! You can still Move, Attack, or Brace.`);
  hooks.syncUI?.();
  return true;
}

