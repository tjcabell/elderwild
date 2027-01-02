// ============================================================================
// Elderwild Home Settlement (Tiered Relocatable Home Base)
// ============================================================================
import {
  store, getCopper, setCopper, fmtGP, esc, saveState,
  getMaxCompanions, parseStackItem, formatStackItem, isStackableItem,
  MAX_ITEM_STACK, addItemToBackpack, consumeBackpackOne, restorePlayerSoak,
  adjustCompanionLoyalty, ensureCompanionFields, getLoyaltyMeta
} from "./state.js";
import {
  wrapQ, isArcticBorder, getOverworldHexInfo, isOverworldWaterHex,
  getRoamingEnemyAt, revealOverworldAround
} from "./world.js";
import {
  CAMP_RECIPES, getHealAmount, getVendorItemMeta, estimateSellCopper,
  useCampSupplySlot, sellPackItem, sellAllVendorItems, shopUI
} from "./economy.js";
import { playHealChime, playCoinClink } from "./audio.js";
import { advanceTimeToDawn } from "./weather.js";

export const HOME_BASE_RELOCATE_COST_COPPER = 1500; // 15.00 GP wagon train

export const HOME_BASE_TIERS = {
  1: {
    tier: 1,
    title: "Frontier Outpost",
    minLevel: 1,
    upgradeCostCopper: 0,
    stashCap: 16,
    lodgeCap: 0,
    wardSoak: 0,
    wardHits: 0,
    hasVault: false,
    hasPeddler: false,
    hasRespawn: false,
    hasHomeRecipes: false,
    summary: "Safe Full Rest, 16-slot Stash, Stash+Pack Crafting Bench."
  },
  2: {
    tier: 2,
    title: "Timber Homestead",
    minLevel: 2,
    upgradeCostCopper: 2500, // 25.00 GP
    stashCap: 28,
    lodgeCap: 2,
    wardSoak: 2,
    wardHits: 3,
    hasVault: true,
    hasPeddler: false,
    hasRespawn: false,
    hasHomeRecipes: true,
    summary: "28-slot Stash, Coin Strongbox, 2-slot Companion Lodge, Hearth Ward (2 Soak / 3h), Homestead Bench Recipes."
  },
  3: {
    tier: 3,
    title: "Warden's Stronghold",
    minLevel: 4,
    upgradeCostCopper: 6000, // 60.00 GP
    stashCap: 40,
    lodgeCap: 3,
    wardSoak: 3,
    wardHits: 4,
    hasVault: true,
    hasPeddler: true,
    hasRespawn: true,
    hasHomeRecipes: true,
    summary: "40-slot Stash, 3-slot Companion Lodge, Fortified Hearth Ward (3 Soak / 4h), Visiting Peddler, Sanctuary Respawn."
  }
};

export const homeBaseUI = {
  tab: "hearth",
  msg: "",
  err: false,
  confirmPack: false
};

const CRAFT_MAT_RE = /\b(wolf\s*pelt|boar\s*hide|bear\s*pelt|venom\s*sac|prime\s*haunch)\b/i;

const HOME_EXCLUSIVE_RECIPES = [
  {
    id: "whetstone_polish",
    name: "Focus Polish (+1 ATK)",
    minTier: 2,
    costLabel: "1× Wolf Pelt or Boar Hide",
    desc: "Homestead bench · +1 ATK on all attacks in your next battle",
    output: "Focus Polish (+1 ATK)",
    checks: [{ re: /\bwolf\s*pelt\b|\bboar\s*hide\b/i, qty: 1 }],
  },
  {
    id: "fortified_rations",
    name: "Fortified Rations (+6 HP)",
    minTier: 2,
    costLabel: "1× Prime Haunch + 1× Travel Rations or Healing Salve",
    desc: "Homestead bench · Restores +6 HP & boosts a companion's Loyalty +4",
    output: "Fortified Rations (+6 HP)",
    checks: [
      { re: /\bprime\s*haunch\b/i, qty: 1 },
      { re: /\btravel\s*rations\b|\bhealing\s*salve\b/i, qty: 1 },
    ],
  },
];

const BASE_RECIPE_CHECKS = {
  venom_coating: [{ re: /\bvenom\s*sac\b/i, qty: 1 }],
  bearskin_wrap: [{ re: /\bbear\s*pelt\b/i, qty: 1 }],
  tallow_oil: [{ re: /\bboar\s*hide\b|\bprime\s*haunch\b/i, qty: 1 }],
  spiced_jerky: [{ re: /\bprime\s*haunch\b/i, qty: 1 }],
  herbal_poultice: [
    { re: /\bhealing\s*salve\b/i, qty: 1 },
    { re: /\bvenom\s*sac\b/i, qty: 1 },
  ],
  healing_draught: [{ re: /\bhealing\s*salve\b/i, qty: 2 }],
  healing_elixir: [{ re: /\bhealing\s*draught\b/i, qty: 2 }],
};

export const HOME_RECIPES = [
  ...CAMP_RECIPES
    .filter((r) => r.kind !== "watchfire" && BASE_RECIPE_CHECKS[r.id])
    .map((r) => ({
      id: r.id,
      name: r.name,
      minTier: 1,
      costLabel: r.costLabel,
      desc: r.desc,
      output: r.output,
      checks: BASE_RECIPE_CHECKS[r.id],
    })),
  ...HOME_EXCLUSIVE_RECIPES,
];

function _safeHealChime() {
  try { playHealChime(); } catch (_) {}
}

function _safeCoinClink() {
  try { playCoinClink(); } catch (_) {}
}

function _pickDefaultSettlementName(q, r) {
  const info = getOverworldHexInfo(q, r);
  const k = String(info?.kind || "").toLowerCase();
  if (/bog|mire|marsh|swamp/.test(k)) return "Mirewatch Hold";
  if (/mtn|ridge|high|crag|hill/.test(k)) return "Highcrest Camp";
  if (/plains|meadow|grass|steppe/.test(k)) return "Sunvale Homestead";
  if (/snow|tundra|frost/.test(k)) return "Frosthearth";
  if (/coast|shore|sand|desert/.test(k)) return "Driftwood Haven";
  return "Hearthstead";
}

export function getHomeBaseTierDef(tier = 1) {
  const t = Math.max(1, Math.min(3, Math.floor(Number(tier) || 1)));
  return HOME_BASE_TIERS[t] || HOME_BASE_TIERS[1];
}

export function normalizeHomeBase(raw) {
  if (!raw || typeof raw !== "object") return null;
  const tier = Math.max(1, Math.min(3, Math.floor(Number(raw.tier) || 1)));
  const packed = Boolean(raw.packed);
  const q = (!packed && typeof raw.q === "number" && Number.isFinite(raw.q)) ? wrapQ(raw.q) : null;
  const r = (!packed && typeof raw.r === "number" && Number.isFinite(raw.r)) ? Math.round(raw.r) : null;
  const name = String(raw.name || "Hearthstead").trim().slice(0, 26) || "Hearthstead";
  const stash = Array.isArray(raw.stash)
    ? raw.stash.map((s) => String(s || "").trim()).filter(Boolean)
    : [];
  const vaultCopper = Math.max(0, Math.round(Number(raw.vaultCopper) || 0));
  const garrison = Array.isArray(raw.garrison) ? raw.garrison.filter(Boolean) : [];
  const respawnAtHome = raw.respawnAtHome !== false;
  return {
    name,
    tier,
    packed: packed || q === null || r === null,
    q: packed ? null : q,
    r: packed ? null : r,
    stash,
    vaultCopper,
    garrison,
    respawnAtHome
  };
}

export function getHomeBase() {
  if (!store.homeBase) return null;
  store.homeBase = normalizeHomeBase(store.homeBase);
  return store.homeBase;
}

export function syncHomeBaseNode() {
  if (!store.atlasState) return;
  if (!store.atlasState.nodes || typeof store.atlasState.nodes !== "object") {
    store.atlasState.nodes = {};
  }
  const hb = getHomeBase();
  if (hb && !hb.packed && typeof hb.q === "number" && typeof hb.r === "number") {
    const wq = wrapQ(hb.q);
    hb.q = wq;
    store.atlasState.nodes["home_base"] = {
      id: "home_base",
      name: hb.name,
      kind: "home_base",
      tier: hb.tier,
      status: "visited",
      q: wq,
      r: hb.r
    };
  } else {
    delete store.atlasState.nodes["home_base"];
  }
}

export function isPlayerAtHomeBase() {
  const hb = getHomeBase();
  const pos = store.atlasState?.playerPos;
  if (!hb || hb.packed || !pos || typeof hb.q !== "number" || typeof hb.r !== "number") return false;
  return wrapQ(pos.q) === wrapQ(hb.q) && pos.r === hb.r;
}

export function canRespawnAtHomeBase() {
  const hb = getHomeBase();
  return Boolean(
    hb && !hb.packed && hb.tier >= 3 && hb.respawnAtHome !== false &&
    typeof hb.q === "number" && typeof hb.r === "number"
  );
}

export function canFoundHomeBaseAt(q, r) {
  if (store.encounterLocked) {
    return { ok: false, reason: "Cannot build while locked in an encounter." };
  }
  const hb = getHomeBase();
  if (hb && !hb.packed) {
    return { ok: false, reason: `Visit ${hb.name} in person to pack it up before relocating (15.00 GP).` };
  }
  if (isArcticBorder(r)) {
    return { ok: false, reason: "Arctic border mountains are too harsh to settle." };
  }
  const wq = wrapQ(q);
  const info = getOverworldHexInfo(wq, r);
  if (!info) return { ok: false, reason: "Invalid map hex." };
  if (info.impassable) return { ok: false, reason: "Cannot settle impassable terrain." };
  if (info.isLandmark) return { ok: false, reason: "Cannot settle on an existing landmark." };
  if (isOverworldWaterHex(wq, r, info)) return { ok: false, reason: "Cannot build a settlement on water." };
  if (getRoamingEnemyAt(wq, r)) return { ok: false, reason: "Clear nearby foes before founding a settlement." };
  return { ok: true, reason: "" };
}

export function foundOrUnpackHomeBase(q, r, customName = "") {
  const wq = wrapQ(q);
  const check = canFoundHomeBaseAt(wq, r);
  if (!check.ok) {
    return { ok: false, msg: check.reason };
  }
  const existing = getHomeBase();
  const cleanName = String(customName || "").trim().slice(0, 26);
  if (existing && existing.packed) {
    existing.packed = false;
    existing.q = wq;
    existing.r = r;
    if (cleanName.length >= 2) existing.name = cleanName;
    store.homeBase = normalizeHomeBase(existing);
    syncHomeBaseNode();
    revealOverworldAround(wq, r, 2);
    homeBaseUI.tab = "hearth";
    homeBaseUI.confirmPack = false;
    homeBaseUI.msg = `Unpacked ${store.homeBase.name}! All stash, strongbox coin, and garrisoned companions arrived safely.`;
    homeBaseUI.err = false;
    _safeHealChime();
    saveState();
    return { ok: true, unpacked: true, homeBase: store.homeBase, msg: homeBaseUI.msg };
  }

  const name = cleanName.length >= 2 ? cleanName : _pickDefaultSettlementName(wq, r);
  store.homeBase = normalizeHomeBase({
    name,
    tier: 1,
    packed: false,
    q: wq,
    r,
    stash: [],
    vaultCopper: 0,
    garrison: [],
    respawnAtHome: true
  });
  syncHomeBaseNode();
  revealOverworldAround(wq, r, 2);
  homeBaseUI.tab = "hearth";
  homeBaseUI.confirmPack = false;
  homeBaseUI.msg = `Founded ${name} (Tier 1 Frontier Outpost)! Use the Stash to store extra gear safely.`;
  homeBaseUI.err = false;
  _safeHealChime();
  saveState();
  return { ok: true, unpacked: false, homeBase: store.homeBase, msg: homeBaseUI.msg };
}

export function packUpHomeBaseInPerson() {
  const hb = getHomeBase();
  if (!hb || hb.packed) {
    return { ok: false, msg: "Your settlement is already packed or not yet founded." };
  }
  if (!isPlayerAtHomeBase()) {
    return { ok: false, msg: "You must visit your settlement in person to pack it up." };
  }
  if (getCopper() < HOME_BASE_RELOCATE_COST_COPPER) {
    const msg = `Need ${fmtGP(HOME_BASE_RELOCATE_COST_COPPER)} in your purse to hire a wagon train (withdraw from Strongbox if needed).`;
    homeBaseUI.msg = msg;
    homeBaseUI.err = true;
    return { ok: false, msg };
  }

  setCopper(getCopper() - HOME_BASE_RELOCATE_COST_COPPER);
  const oldName = hb.name;
  hb.packed = true;
  hb.q = null;
  hb.r = null;
  store.homeBase = normalizeHomeBase(hb);
  syncHomeBaseNode();
  if (store.compassTarget && store.compassTarget.id === "home_base") {
    store.compassTarget = null;
  }
  homeBaseUI.confirmPack = false;
  homeBaseUI.msg = `Packed up ${oldName} for ${fmtGP(HOME_BASE_RELOCATE_COST_COPPER)}. Unpack on any open wild land hex for free.`;
  homeBaseUI.err = false;
  _safeCoinClink();
  saveState();
  return { ok: true, msg: homeBaseUI.msg };
}

export function upgradeHomeBaseTier() {
  const c = store.character;
  const hb = getHomeBase();
  if (!c || !hb || hb.packed) return { ok: false, msg: "No active settlement." };
  if (!isPlayerAtHomeBase()) return { ok: false, msg: "Visit your settlement in person to upgrade it." };
  if (hb.tier >= 3) return { ok: false, msg: "Your settlement is already at maximum tier." };

  const next = getHomeBaseTierDef(hb.tier + 1);
  const heroLv = Math.max(1, Number(c.level) || 1);
  if (heroLv < next.minLevel) {
    const msg = `Requires Hero Lv ${next.minLevel} to upgrade to ${next.title} (currently Lv ${heroLv}).`;
    homeBaseUI.msg = msg;
    homeBaseUI.err = true;
    return { ok: false, msg };
  }
  if (getCopper() < next.upgradeCostCopper) {
    const msg = `Need ${fmtGP(next.upgradeCostCopper)} in your purse to build ${next.title}.`;
    homeBaseUI.msg = msg;
    homeBaseUI.err = true;
    return { ok: false, msg };
  }

  setCopper(getCopper() - next.upgradeCostCopper);
  hb.tier = next.tier;
  store.homeBase = normalizeHomeBase(hb);
  syncHomeBaseNode();
  homeBaseUI.msg = `Upgraded ${hb.name} to Tier ${next.tier} · ${next.title}!`;
  homeBaseUI.err = false;
  _safeHealChime();
  saveState();
  return { ok: true, tier: hb.tier, msg: homeBaseUI.msg };
}

export function renameHomeBase(rawName) {
  const hb = getHomeBase();
  if (!hb) return { ok: false, msg: "No settlement to rename." };
  const clean = String(rawName || "").trim().slice(0, 26);
  if (clean.length < 2) {
    homeBaseUI.msg = "Settlement name must be at least 2 characters.";
    homeBaseUI.err = true;
    return { ok: false, msg: homeBaseUI.msg };
  }
  hb.name = clean;
  store.homeBase = normalizeHomeBase(hb);
  syncHomeBaseNode();
  if (store.compassTarget && store.compassTarget.id === "home_base") {
    store.compassTarget.text = `🏠 ${clean}`;
  }
  homeBaseUI.msg = `Renamed settlement to "${clean}".`;
  homeBaseUI.err = false;
  saveState();
  return { ok: true, name: clean, msg: homeBaseUI.msg };
}

export function toggleHomeBaseRespawn() {
  const hb = getHomeBase();
  if (!hb || hb.tier < 3) {
    homeBaseUI.msg = "Sanctuary Respawn unlocks at Tier 3 · Warden's Stronghold.";
    homeBaseUI.err = true;
    return { ok: false, msg: homeBaseUI.msg };
  }
  hb.respawnAtHome = !(hb.respawnAtHome !== false);
  store.homeBase = normalizeHomeBase(hb);
  homeBaseUI.msg = hb.respawnAtHome
    ? `Sanctuary Respawn ENABLED — falling in battle returns you to ${hb.name} (25% coin loss, no Resurrection Debt).`
    : `Sanctuary Respawn disabled — falling in battle returns you to Aldervale.`;
  homeBaseUI.err = false;
  saveState();
  return { ok: true, respawnAtHome: hb.respawnAtHome, msg: homeBaseUI.msg };
}

// ============================================================================
// Storage Chest (Stash) Helpers
// ============================================================================
export function addItemToStash(itemName, qty = 1) {
  const hb = getHomeBase();
  if (!hb) return { added: 0, overflow: Math.max(1, Number(qty) || 1) };
  const cap = getHomeBaseTierDef(hb.tier).stashCap;
  const { base, count } = parseStackItem(itemName);
  if (!base) return { added: 0, overflow: Math.max(1, Number(qty) || 1) };

  let remaining = Math.max(1, (Number(qty) || 1) * Math.max(1, count));
  const stackable = isStackableItem(base);
  let added = 0;

  if (stackable) {
    for (let i = 0; i < hb.stash.length && remaining > 0; i++) {
      const parsed = parseStackItem(hb.stash[i]);
      if (parsed.base && parsed.base.toLowerCase() === base.toLowerCase() && parsed.count < MAX_ITEM_STACK) {
        const put = Math.min(MAX_ITEM_STACK - parsed.count, remaining);
        hb.stash[i] = formatStackItem(parsed.base, parsed.count + put);
        remaining -= put;
        added += put;
      }
    }
  }

  while (remaining > 0 && hb.stash.length < cap) {
    const put = stackable ? Math.min(MAX_ITEM_STACK, remaining) : 1;
    hb.stash.push(formatStackItem(base, put));
    remaining -= put;
    added += put;
  }

  return { added, overflow: remaining, base };
}

export function depositPackSlotToStash(packIdx) {
  const c = store.character;
  const hb = getHomeBase();
  const pack = c?.slots?.backpack;
  if (!c || !hb || !Array.isArray(pack)) return { ok: false, msg: "No active stash." };
  const raw = String(pack[packIdx] || "").trim();
  if (!raw) return { ok: false, msg: "Backpack slot is empty." };

  const { base, count } = parseStackItem(raw);
  const res = addItemToStash(base, count);
  if (res.added <= 0) {
    const cap = getHomeBaseTierDef(hb.tier).stashCap;
    homeBaseUI.msg = `Stash is full (${hb.stash.length}/${cap}). Upgrade your settlement or withdraw items.`;
    homeBaseUI.err = true;
    return { ok: false, msg: homeBaseUI.msg };
  }

  if (res.overflow > 0) {
    pack[packIdx] = formatStackItem(base, res.overflow);
    homeBaseUI.msg = `Stored ${formatStackItem(base, res.added)} (stash full; ${res.overflow} left in pack).`;
  } else {
    pack[packIdx] = "";
    homeBaseUI.msg = `Stored ${formatStackItem(base, res.added)} in your settlement stash.`;
  }
  homeBaseUI.err = false;
  saveState();
  return { ok: true, added: res.added, overflow: res.overflow, msg: homeBaseUI.msg };
}

export function withdrawStashSlotToPack(stashIdx) {
  const c = store.character;
  const hb = getHomeBase();
  if (!c || !hb || !Array.isArray(hb.stash)) return { ok: false, msg: "No active stash." };
  const raw = String(hb.stash[stashIdx] || "").trim();
  if (!raw) return { ok: false, msg: "Stash slot is empty." };

  const { base, count } = parseStackItem(raw);
  const res = addItemToBackpack(base, count);
  if (!res || res.added <= 0) {
    homeBaseUI.msg = res?.reason === "torch_cap"
      ? "You already carry a Torch in your backpack."
      : "Your backpack is full — make room before withdrawing.";
    homeBaseUI.err = true;
    return { ok: false, msg: homeBaseUI.msg };
  }

  if (res.overflow > 0) {
    hb.stash[stashIdx] = formatStackItem(base, res.overflow);
    homeBaseUI.msg = `Withdrew ${formatStackItem(base, res.added)} (${res.overflow} left in stash).`;
  } else {
    hb.stash.splice(stashIdx, 1);
    homeBaseUI.msg = `Withdrew ${formatStackItem(base, res.added)} to your backpack.`;
  }
  homeBaseUI.err = false;
  saveState();
  return { ok: true, added: res.added, overflow: res.overflow, msg: homeBaseUI.msg };
}

export function stashAllCraftingMats() {
  const c = store.character;
  const hb = getHomeBase();
  const pack = c?.slots?.backpack;
  if (!c || !hb || !Array.isArray(pack)) return { ok: false, count: 0, msg: "No active stash." };

  let moved = 0;
  let fullStop = false;
  for (let i = 0; i < pack.length; i++) {
    const raw = String(pack[i] || "").trim();
    if (!raw) continue;
    const { base, count } = parseStackItem(raw);
    if (!CRAFT_MAT_RE.test(base)) continue;
    const res = addItemToStash(base, count);
    if (res.added > 0) {
      moved += res.added;
      pack[i] = res.overflow > 0 ? formatStackItem(base, res.overflow) : "";
    }
    if (res.overflow > 0) {
      fullStop = true;
      break;
    }
  }

  if (moved === 0) {
    homeBaseUI.msg = fullStop
      ? "Stash is full — could not store crafting materials."
      : "No crafting materials found in your backpack.";
    homeBaseUI.err = fullStop;
    return { ok: false, count: 0, msg: homeBaseUI.msg };
  }

  homeBaseUI.msg = fullStop
    ? `Stashed ${moved} crafting material${moved === 1 ? "" : "s"} (stash now full).`
    : `Stashed ${moved} crafting material${moved === 1 ? "" : "s"} safely.`;
  homeBaseUI.err = false;
  saveState();
  return { ok: true, count: moved, msg: homeBaseUI.msg };
}

// ============================================================================
// Coin Strongbox (Tier 2+)
// ============================================================================
export function depositCopperToVault(amount = "all") {
  const hb = getHomeBase();
  if (!hb || hb.tier < 2) {
    homeBaseUI.msg = "Coin Strongbox unlocks at Tier 2 · Timber Homestead.";
    homeBaseUI.err = true;
    return { ok: false, msg: homeBaseUI.msg };
  }
  const purse = getCopper();
  if (purse <= 0) {
    homeBaseUI.msg = "No coin in your purse to deposit.";
    homeBaseUI.err = true;
    return { ok: false, msg: homeBaseUI.msg };
  }
  const amt = amount === "all" ? purse : Math.min(purse, Math.max(0, Math.round(Number(amount) || 0)));
  if (amt <= 0) return { ok: false, msg: "Invalid deposit amount." };

  setCopper(purse - amt);
  hb.vaultCopper = (hb.vaultCopper || 0) + amt;
  homeBaseUI.msg = `Deposited ${fmtGP(amt)} into your Coin Strongbox (safe from death).`;
  homeBaseUI.err = false;
  _safeCoinClink();
  saveState();
  return { ok: true, amount: amt, vaultCopper: hb.vaultCopper, msg: homeBaseUI.msg };
}

export function withdrawCopperFromVault(amount = "all") {
  const hb = getHomeBase();
  if (!hb || hb.tier < 2) {
    homeBaseUI.msg = "Coin Strongbox unlocks at Tier 2 · Timber Homestead.";
    homeBaseUI.err = true;
    return { ok: false, msg: homeBaseUI.msg };
  }
  const vault = Math.max(0, Math.round(hb.vaultCopper || 0));
  if (vault <= 0) {
    homeBaseUI.msg = "Your Coin Strongbox is empty.";
    homeBaseUI.err = true;
    return { ok: false, msg: homeBaseUI.msg };
  }
  const amt = amount === "all" ? vault : Math.min(vault, Math.max(0, Math.round(Number(amount) || 0)));
  if (amt <= 0) return { ok: false, msg: "Invalid withdrawal amount." };

  hb.vaultCopper = vault - amt;
  setCopper(getCopper() + amt);
  homeBaseUI.msg = `Withdrew ${fmtGP(amt)} from your Coin Strongbox.`;
  homeBaseUI.err = false;
  _safeCoinClink();
  saveState();
  return { ok: true, amount: amt, vaultCopper: hb.vaultCopper, msg: homeBaseUI.msg };
}

// ============================================================================
// Companion Lodge (Tier 2+)
// ============================================================================
export function stationCompanionAtHome(partyIdx) {
  const c = store.character;
  const hb = getHomeBase();
  if (!c || !hb || hb.tier < 2) {
    homeBaseUI.msg = "Companion Lodge unlocks at Tier 2 · Timber Homestead.";
    homeBaseUI.err = true;
    return { ok: false, msg: homeBaseUI.msg };
  }
  const cap = getHomeBaseTierDef(hb.tier).lodgeCap;
  if (hb.garrison.length >= cap) {
    homeBaseUI.msg = `Companion Lodge is full (${hb.garrison.length}/${cap}).`;
    homeBaseUI.err = true;
    return { ok: false, msg: homeBaseUI.msg };
  }
  const comp = c.companions?.[partyIdx];
  if (!comp) return { ok: false, msg: "Companion not found." };
  if (comp.pendingRevival) {
    homeBaseUI.msg = `Roll ${comp.name}'s Revival Save before stationing them.`;
    homeBaseUI.err = true;
    return { ok: false, msg: homeBaseUI.msg };
  }

  c.companions.splice(partyIdx, 1);
  hb.garrison.push(comp);
  if (store.pendingLeave && store.pendingLeave.name === comp.name) {
    store.pendingLeave = null;
  }
  homeBaseUI.msg = `${comp.name} is now resting at ${hb.name} (0 upkeep, immune to story stall).`;
  homeBaseUI.err = false;
  saveState();
  return { ok: true, msg: homeBaseUI.msg };
}

export function recallCompanionFromHome(garrisonIdx) {
  const c = store.character;
  const hb = getHomeBase();
  if (!c || !hb || !Array.isArray(hb.garrison)) return { ok: false, msg: "No garrisoned companions." };
  const comp = hb.garrison[garrisonIdx];
  if (!comp) return { ok: false, msg: "Companion not found." };
  if (!Array.isArray(c.companions)) c.companions = [];
  if (c.companions.length >= getMaxCompanions()) {
    homeBaseUI.msg = `Active party full (${c.companions.length}/${getMaxCompanions()}). Station someone first.`;
    homeBaseUI.err = true;
    return { ok: false, msg: homeBaseUI.msg };
  }

  hb.garrison.splice(garrisonIdx, 1);
  comp.stepsWithParty = 0;
  c.companions.push(comp);
  homeBaseUI.msg = `${comp.name} rejoined your active party!`;
  homeBaseUI.err = false;
  saveState();
  return { ok: true, msg: homeBaseUI.msg };
}

// ============================================================================
// Hearth Full Rest
// ============================================================================
export function restAtHomeBase() {
  const c = store.character;
  const hb = getHomeBase();
  if (!c || !hb || hb.packed) return { ok: false, msg: "No active settlement." };
  if (!isPlayerAtHomeBase()) return { ok: false, msg: "Visit your settlement in person to rest." };

  const tierDef = getHomeBaseTierDef(hb.tier);
  c.hp = c.maxHp;
  c.poisoned = false;
  c.stepsSinceCampRest = Math.max(5, Number(c.stepsSinceCampRest) || 5);
  try { restorePlayerSoak(999, c); } catch (_) {}

  for (const comp of (c.companions || [])) {
    if (comp && comp.hp > 0 && !comp.pendingRevival) {
      comp.hp = comp.maxHp || comp.hp;
    }
  }
  for (const gComp of (hb.garrison || [])) {
    if (!gComp) continue;
    gComp.hp = gComp.maxHp || gComp.hp || 10;
    try {
      ensureCompanionFields(gComp);
      adjustCompanionLoyalty(gComp, 5);
    } catch (_) {
      gComp.loyalty = Math.min(100, (Number(gComp.loyalty) || 60) + 5);
    }
  }

  let wardNote = "";
  if (tierDef.wardSoak > 0) {
    const curWard = c.ward && c.ward.hits > 0 ? c.ward : null;
    if (!curWard || curWard.soak < tierDef.wardSoak || (curWard.soak === tierDef.wardSoak && curWard.hits < tierDef.wardHits)) {
      c.ward = {
        name: hb.tier >= 3 ? "Stronghold Hearth" : "Homestead Hearth",
        soak: tierDef.wardSoak,
        hits: tierDef.wardHits
      };
      wardNote = ` Granted ${c.ward.name} Ward (${tierDef.wardSoak} Soak · ${tierDef.wardHits} hits).`;
    }
  }

  const garrisonNote = hb.garrison.length ? ` ${hb.garrison.length} garrisoned companion${hb.garrison.length === 1 ? "" : "s"} rested (+5 Loyalty).` : "";
  homeBaseUI.msg = `Full rest at ${hb.name}! HP & Armor Soak restored, poison cured.${wardNote}${garrisonNote}`;
  homeBaseUI.err = false;
  advanceTimeToDawn();
  _safeHealChime();
  saveState();
  return { ok: true, msg: homeBaseUI.msg };
}

// ============================================================================
// Stash + Backpack Crafting Bench
// ============================================================================
function _countInSlots(arr, re) {
  let total = 0;
  for (const raw of (arr || [])) {
    if (!raw || !String(raw).trim()) continue;
    const { base, count } = parseStackItem(raw);
    if (re.test(base)) total += Math.max(1, count);
  }
  return total;
}

function _countCombined(re) {
  const hb = getHomeBase();
  const pack = store.character?.slots?.backpack || [];
  return _countInSlots(hb?.stash || [], re) + _countInSlots(pack, re);
}

function _consumeFromArray(arr, re, need, compact = false) {
  let left = need;
  for (let i = 0; i < arr.length && left > 0; i++) {
    const raw = arr[i];
    if (!raw || !String(raw).trim()) continue;
    const { base, count } = parseStackItem(raw);
    if (!re.test(base)) continue;
    const take = Math.min(left, count);
    const rem = count - take;
    arr[i] = rem > 0 ? formatStackItem(base, rem) : "";
    left -= take;
  }
  if (compact) {
    for (let i = arr.length - 1; i >= 0; i--) {
      if (!arr[i]) arr.splice(i, 1);
    }
  }
  return left;
}

function _canCraftHomeRecipe(rec) {
  const hb = getHomeBase();
  if (!hb) return false;
  if (hb.tier < (rec.minTier || 1)) return false;
  return (rec.checks || []).every((ch) => _countCombined(ch.re) >= ch.qty);
}

export function craftHomeBaseRecipe(recipeId) {
  const c = store.character;
  const hb = getHomeBase();
  if (!c || !hb || hb.packed) return { ok: false, msg: "No active settlement." };
  const rec = HOME_RECIPES.find((r) => r.id === recipeId);
  if (!rec) return { ok: false, msg: "Unknown recipe." };
  if (hb.tier < (rec.minTier || 1)) {
    homeBaseUI.msg = `${rec.name} unlocks at Tier ${rec.minTier}.`;
    homeBaseUI.err = true;
    return { ok: false, msg: homeBaseUI.msg };
  }
  if (!_canCraftHomeRecipe(rec)) {
    homeBaseUI.msg = `Missing materials for ${rec.name} (need ${rec.costLabel}).`;
    homeBaseUI.err = true;
    return { ok: false, msg: homeBaseUI.msg };
  }

  // Ensure space in Backpack or Stash before consuming ingredients
  const pack = c.slots?.backpack || [];
  const cap = getHomeBaseTierDef(hb.tier).stashCap;
  const { base: outBase } = parseStackItem(rec.output);
  const stackable = isStackableItem(outBase);
  const canFitPack = pack.some((s) => !s || !String(s).trim()) ||
    (stackable && pack.some((s) => {
      const p = parseStackItem(s);
      return p.base && p.base.toLowerCase() === outBase.toLowerCase() && p.count < MAX_ITEM_STACK;
    }));
  const canFitStash = hb.stash.length < cap ||
    (stackable && hb.stash.some((s) => {
      const p = parseStackItem(s);
      return p.base && p.base.toLowerCase() === outBase.toLowerCase() && p.count < MAX_ITEM_STACK;
    }));
  if (!canFitPack && !canFitStash) {
    homeBaseUI.msg = "Both Backpack and Stash are full — make room before crafting.";
    homeBaseUI.err = true;
    return { ok: false, msg: homeBaseUI.msg };
  }

  // Consume from Stash first, then Backpack
  for (const ch of rec.checks) {
    const left = _consumeFromArray(hb.stash, ch.re, ch.qty, true);
    if (left > 0) _consumeFromArray(pack, ch.re, left, false);
  }

  const bpRes = addItemToBackpack(rec.output, 1);
  if (bpRes && bpRes.added > 0) {
    homeBaseUI.msg = `Crafted ${rec.output} into your backpack.`;
  } else {
    addItemToStash(rec.output, 1);
    homeBaseUI.msg = `Backpack full — crafted ${rec.output} directly into your stash.`;
  }
  homeBaseUI.err = false;
  _safeCoinClink();
  saveState();
  return { ok: true, msg: homeBaseUI.msg };
}

export function useHomeBaseSupplySlot(packIdx) {
  const c = store.character;
  const pack = c?.slots?.backpack;
  if (!c || !Array.isArray(pack)) return { ok: false, msg: "No backpack." };
  const raw = String(pack[packIdx] || "").trim();
  if (!raw) return { ok: false, msg: "Slot is empty." };
  const { base } = parseStackItem(raw);

  if (/focus\s*polish/i.test(base)) {
    c.focusPolish = Math.max(0, Number(c.focusPolish) || 0) + 1;
    consumeBackpackOne(packIdx);
    homeBaseUI.msg = "⚔️ Applied Focus Polish — +1 ATK on all attacks in your next battle.";
    homeBaseUI.err = false;
    _safeHealChime();
    saveState();
    return { ok: true, msg: homeBaseUI.msg };
  }

  if (/fortified\s*rations/i.test(base)) {
    c.hp = Math.min(c.maxHp, (c.hp || 0) + 6);
    try { restorePlayerSoak(3, c); } catch (_) {}
    let loyNote = "";
    const comps = (c.companions || []).filter(Boolean);
    if (comps.length) {
      const target = [...comps].sort((a, b) => (Number(a.loyalty) || 60) - (Number(b.loyalty) || 60))[0];
      try {
        ensureCompanionFields(target);
        adjustCompanionLoyalty(target, 4);
      } catch (_) {
        target.loyalty = Math.min(100, (Number(target.loyalty) || 60) + 4);
      }
      loyNote = ` ${target.name} gained +4 Loyalty.`;
    }
    consumeBackpackOne(packIdx);
    homeBaseUI.msg = `🍖 Ate Fortified Rations (+6 HP · now ${c.hp}/${c.maxHp}).${loyNote}`;
    homeBaseUI.err = false;
    _safeHealChime();
    saveState();
    return { ok: true, msg: homeBaseUI.msg };
  }

  const res = useCampSupplySlot(packIdx);
  if (res && res.msg) {
    homeBaseUI.msg = res.msg;
    homeBaseUI.err = !res.ok;
  }
  return res;
}

// ============================================================================
// Visiting Peddler (Tier 3)
// ============================================================================
export function sellPackSlotAtHomeBase(packIdx) {
  const hb = getHomeBase();
  if (!hb || hb.tier < 3) {
    homeBaseUI.msg = "Visiting Peddler unlocks at Tier 3 · Warden's Stronghold.";
    homeBaseUI.err = true;
    return { ok: false, msg: homeBaseUI.msg };
  }
  const ok = sellPackItem(packIdx);
  homeBaseUI.msg = shopUI.msg || (ok ? "Sold item." : "Could not sell item.");
  homeBaseUI.err = Boolean(shopUI.err);
  return { ok, msg: homeBaseUI.msg };
}

export function sellAllJunkAtHomeBase() {
  const hb = getHomeBase();
  if (!hb || hb.tier < 3) {
    homeBaseUI.msg = "Visiting Peddler unlocks at Tier 3 · Warden's Stronghold.";
    homeBaseUI.err = true;
    return { ok: false, msg: homeBaseUI.msg };
  }
  const res = sellAllVendorItems();
  homeBaseUI.msg = shopUI.msg || "Sold trade goods.";
  homeBaseUI.err = Boolean(shopUI.err);
  return { ok: res.count > 0, ...res, msg: homeBaseUI.msg };
}

// ============================================================================
// Panel Renderer (Matches renderCampHTML styling)
// ============================================================================
export function renderHomeBaseHTML() {
  const c = store.character;
  const hb = getHomeBase();
  if (!c || !hb || hb.packed) return "";
  const tierDef = getHomeBaseTierDef(hb.tier);
  const tab = homeBaseUI.tab || "hearth";
  const pack = Array.isArray(c.slots?.backpack) ? c.slots.backpack : [];

  const buffChips = [];
  if (c.poisoned) buffChips.push("☠️ Poisoned");
  if ((c.venomCoating || 0) > 0) buffChips.push("🗡️ Venom +2 DMG");
  if ((c.focusPolish || 0) > 0) buffChips.push("⚔️ Polished +1 ATK");
  if (c.ward && c.ward.hits > 0) buffChips.push(`🛡️ ${c.ward.name || "Ward"} ${c.ward.soak} (${c.ward.hits}h)`);
  if ((c.tallowOil || 0) > 0) buffChips.push("🛢️ Tallow +2 Lock");

  let bodyHtml = "";

  if (tab === "hearth") {
    const restDesc = hb.tier >= 2
      ? `Full HP, full Armor Soak, cures Poisoned, grants ${hb.tier >= 3 ? "Stronghold" : "Homestead"} Hearth Ward (${tierDef.wardSoak} Soak / ${tierDef.wardHits} hits), and heals garrisoned companions (+5 Loyalty). 0% ambush risk.`
      : "Full HP, full Armor Soak, and cures Poisoned for you and your party. 0% ambush risk, no step cooldown.";

    const usable = pack
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => {
        if (!item || !String(item).trim()) return false;
        const { base } = parseStackItem(item);
        return getHealAmount(base) > 0 || /(venom\s*coating|focus\s*polish|bearskin\s*wrap|tallow\s*oil|herbal\s*poultice|antidote|spiced\s*jerky|fortified\s*rations)/i.test(base);
      });

    const tendHtml = usable.length
      ? usable.map(({ item, idx }) => {
          const meta = getVendorItemMeta(item);
          return `
            <div class="shop-row">
              <div>
                <div class="shop-name">${esc(item)}</div>
                <div class="shop-desc" style="color:${meta.color};">${esc(meta.label)}</div>
              </div>
              <button type="button" class="shop-btn sell" data-hb-use="${idx}">Use</button>
            </div>`;
        }).join("")
      : `<div class="shop-row"><div class="shop-desc">No usable consumables in your backpack.</div></div>`;

    bodyHtml = `
      <div class="shop-row" style="grid-column:1 / -1;">
        <div>
          <div class="shop-name" style="color:#86efac;">Hearth Full Rest</div>
          <div class="shop-desc">${esc(restDesc)}</div>
        </div>
        <button type="button" class="shop-btn" style="background:#10b981;color:#052e16;" data-hb-rest="1">Rest (Full HP)</button>
      </div>
      <div class="shop-row" style="grid-column:1 / -1;background:rgba(15,23,42,0.45);">
        <div>
          <div class="shop-name">Active Buffs &amp; Conditions</div>
          <div class="shop-desc">${esc(buffChips.length ? buffChips.join(" · ") : "No active buffs or conditions.")}</div>
        </div>
      </div>
      <div style="grid-column:1 / -1;font-size:11.5px;font-weight:700;color:#94a3b8;letter-spacing:0.04em;margin-top:2px;">TEND PARTY (BACKPACK)</div>
      ${tendHtml}`;
  } else if (tab === "stash") {
    const packItems = pack.map((item, idx) => ({ item: String(item || "").trim(), idx })).filter((x) => x.item);
    const packHtml = packItems.length
      ? packItems.map(({ item, idx }) => `
          <div class="shop-row">
            <div>
              <div class="shop-name">${esc(item)}</div>
              <div class="shop-desc">Backpack slot ${idx + 1}</div>
            </div>
            <button type="button" class="shop-btn" data-hb-deposit="${idx}">Deposit</button>
          </div>`).join("")
      : `<div class="shop-row"><div class="shop-desc">Your backpack is empty.</div></div>`;

    const stashHtml = hb.stash.length
      ? hb.stash.map((item, idx) => `
          <div class="shop-row">
            <div>
              <div class="shop-name">${esc(item)}</div>
              <div class="shop-desc">Chest slot ${idx + 1}</div>
            </div>
            <button type="button" class="shop-btn sell" data-hb-withdraw="${idx}">Withdraw</button>
          </div>`).join("")
      : `<div class="shop-row"><div class="shop-desc">Storage chest is empty. Deposit excess items to free backpack space.</div></div>`;

    const vaultHtml = tierDef.hasVault
      ? `
        <div class="shop-row" style="grid-column:1 / -1;background:rgba(6,78,59,0.25);border-color:rgba(52,211,153,0.35);">
          <div>
            <div class="shop-name" style="color:#6ee7b7;">🔐 Coin Strongbox · ${esc(fmtGP(hb.vaultCopper))}</div>
            <div class="shop-desc">Gold stored here is 100% protected if you fall in battle. Purse: ${esc(fmtGP(getCopper()))}</div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:4px;justify-content:flex-end;">
            <button type="button" class="mini-btn" data-hb-vault-dep="500">+5 GP</button>
            <button type="button" class="mini-btn" data-hb-vault-dep="2500">+25 GP</button>
            <button type="button" class="mini-btn" data-hb-vault-dep="all">Dep All</button>
            <button type="button" class="mini-btn" style="border-color:#4ade80;color:#bbf7d0;" data-hb-vault-wd="500">-5 GP</button>
            <button type="button" class="mini-btn" style="border-color:#4ade80;color:#bbf7d0;" data-hb-vault-wd="2500">-25 GP</button>
            <button type="button" class="mini-btn" style="border-color:#4ade80;color:#bbf7d0;" data-hb-vault-wd="all">Wd All</button>
          </div>
        </div>`
      : `
        <div class="shop-row" style="grid-column:1 / -1;background:rgba(15,23,42,0.4);">
          <div>
            <div class="shop-name" style="color:#94a3b8;">🔒 Coin Strongbox (Unlocks at Tier 2)</div>
            <div class="shop-desc">Upgrade to Timber Homestead (Lv 2 · 25.00 GP) to protect gold from death penalties.</div>
          </div>
        </div>`;

    bodyHtml = `
      ${vaultHtml}
      <div style="grid-column:1 / -1;display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:2px;">
        <span style="font-size:11.5px;font-weight:700;color:#94a3b8;letter-spacing:0.04em;">YOUR BACKPACK (${packItems.length}/10)</span>
        <button type="button" class="mini-btn" style="border-color:#f59e0b;color:#fde68a;" data-hb-stash-mats="1">Stash Crafting Mats</button>
      </div>
      ${packHtml}
      <div style="grid-column:1 / -1;font-size:11.5px;font-weight:700;color:#6ee7b7;letter-spacing:0.04em;margin-top:4px;">STORAGE CHEST (${hb.stash.length}/${tierDef.stashCap})</div>
      ${stashHtml}`;
  } else if (tab === "craft") {
    bodyHtml = `
      <div style="grid-column:1 / -1;font-size:12px;color:#cbd5e1;margin-bottom:2px;">Pulls ingredients from your <strong>Stash first</strong>, then Backpack.</div>
      ${HOME_RECIPES.map((rec) => {
        const locked = hb.tier < (rec.minTier || 1);
        const ok = _canCraftHomeRecipe(rec);
        return `
          <div class="shop-row" style="${locked ? "opacity:0.65;" : ""}">
            <div>
              <div class="shop-name">${locked ? "🔒 " : ""}${esc(rec.name)}</div>
              <div class="shop-desc" style="color:#fde68a;">Requires: ${esc(rec.costLabel)} [Stash + Pack]</div>
              <div class="shop-desc">${esc(locked ? `Unlocks at Tier ${rec.minTier} · ${rec.desc}` : rec.desc)}</div>
            </div>
            <button type="button" class="shop-btn" data-hb-craft="${rec.id}" ${ok ? "" : "disabled"}>
              ${locked ? `Tier ${rec.minTier}` : "Craft"}
            </button>
          </div>`;
      }).join("")}`;
  } else if (tab === "lodge") {
    if (tierDef.lodgeCap <= 0) {
      bodyHtml = `
        <div class="shop-row" style="grid-column:1 / -1;">
          <div>
            <div class="shop-name" style="color:#94a3b8;">🔒 Companion Lodge (Unlocks at Tier 2)</div>
            <div class="shop-desc">Upgrade to Timber Homestead (Lv 2 · 25.00 GP) to garrison up to 2 companions here with 0 upkeep and no story-stall restlessness.</div>
          </div>
        </div>`;
    } else {
      const party = Array.isArray(c.companions) ? c.companions : [];
      const partyHtml = party.length
        ? party.map((comp, idx) => {
            if (!comp) return "";
            const lm = getLoyaltyMeta(comp.loyalty);
            return `
              <div class="shop-row">
                <div>
                  <div class="shop-name">${esc(comp.name)} (${esc(comp.role || "ally")})</div>
                  <div class="shop-desc">HP ${comp.hp}/${comp.maxHp || comp.hp} · Loyalty ${lm.score}/100 (${lm.label})</div>
                </div>
                <button type="button" class="shop-btn" data-hb-station="${idx}" ${hb.garrison.length >= tierDef.lodgeCap || comp.pendingRevival ? "disabled" : ""}>Station</button>
              </div>`;
          }).join("")
        : `<div class="shop-row"><div class="shop-desc">No active companions traveling with you.</div></div>`;

      const garrisonHtml = hb.garrison.length
        ? hb.garrison.map((comp, idx) => {
            const lm = getLoyaltyMeta(comp.loyalty);
            return `
              <div class="shop-row" style="background:rgba(6,78,59,0.22);">
                <div>
                  <div class="shop-name">${esc(comp.name)} (${esc(comp.role || "ally")})</div>
                  <div class="shop-desc">HP ${comp.hp}/${comp.maxHp || comp.hp} · Loyalty ${lm.score}/100 · 0 upkeep · no stall</div>
                </div>
                <button type="button" class="shop-btn sell" data-hb-recall="${idx}" ${party.length >= getMaxCompanions() ? "disabled" : ""}>Recall</button>
              </div>`;
          }).join("")
        : `<div class="shop-row"><div class="shop-desc">No companions stationed at ${esc(hb.name)}.</div></div>`;

      bodyHtml = `
        <div style="grid-column:1 / -1;font-size:11.5px;font-weight:700;color:#94a3b8;">ACTIVE PARTY (${party.length}/${getMaxCompanions()})</div>
        ${partyHtml}
        <div style="grid-column:1 / -1;font-size:11.5px;font-weight:700;color:#6ee7b7;margin-top:4px;">GARRISONED AT HOME (${hb.garrison.length}/${tierDef.lodgeCap})</div>
        ${garrisonHtml}`;
    }
  } else if (tab === "peddler") {
    if (!tierDef.hasPeddler) {
      bodyHtml = `
        <div class="shop-row" style="grid-column:1 / -1;">
          <div>
            <div class="shop-name" style="color:#94a3b8;">🔒 Visiting Peddler (Unlocks at Tier 3)</div>
            <div class="shop-desc">Upgrade to Warden's Stronghold (Lv 4 · 60.00 GP) to sell excess gear and trade goods directly at home.</div>
          </div>
        </div>`;
    } else {
      const sellable = pack
        .map((item, idx) => ({ item: String(item || "").trim(), idx }))
        .filter((x) => x.item);
      const junkCount = sellable.filter((x) => getVendorItemMeta(x.item).vendorOnly).length;
      bodyHtml = `
        <div style="grid-column:1 / -1;display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <span class="shop-desc">Visiting Quartermaster buys goods straight from your backpack.</span>
          <button type="button" class="shop-btn sell" data-hb-sell-all="1" ${junkCount > 0 ? "" : "disabled"}>Sell All Junk${junkCount > 0 ? ` (${junkCount})` : ""}</button>
        </div>
        ${sellable.length
          ? sellable.map(({ item, idx }) => {
              const { base, count } = parseStackItem(item);
              const meta = getVendorItemMeta(item);
              const sellVal = estimateSellCopper(base) * Math.max(1, count);
              return `
                <div class="shop-row">
                  <div>
                    <div class="shop-name">${esc(item)}</div>
                    <div class="shop-desc" style="color:${meta.color};">${esc(meta.label)}</div>
                  </div>
                  <button type="button" class="shop-btn sell" data-hb-sell="${idx}">Sell · +${esc(fmtGP(sellVal))}</button>
                </div>`;
            }).join("")
          : `<div class="shop-row"><div class="shop-desc">Your backpack is empty.</div></div>`}`;
    }
  } else {
    // Manage tab
    const nextTier = hb.tier < 3 ? getHomeBaseTierDef(hb.tier + 1) : null;
    const heroLv = Math.max(1, Number(c.level) || 1);
    const canUpgrade = Boolean(nextTier && heroLv >= nextTier.minLevel && getCopper() >= nextTier.upgradeCostCopper);
    const upgradeHtml = nextTier
      ? `
        <div class="shop-row" style="grid-column:1 / -1;border-color:rgba(250,204,21,0.35);">
          <div>
            <div class="shop-name" style="color:#fde68a;">⬆️ Upgrade to Tier ${nextTier.tier} · ${esc(nextTier.title)}</div>
            <div class="shop-desc">Requires Hero Lv ${nextTier.minLevel} (you: Lv ${heroLv}) &amp; ${esc(fmtGP(nextTier.upgradeCostCopper))}</div>
            <div class="shop-desc">${esc(nextTier.summary)}</div>
          </div>
          <button type="button" class="shop-btn" data-hb-upgrade="1" ${canUpgrade ? "" : "disabled"}>Upgrade · ${esc(fmtGP(nextTier.upgradeCostCopper))}</button>
        </div>`
      : `
        <div class="shop-row" style="grid-column:1 / -1;border-color:rgba(52,211,153,0.4);">
          <div>
            <div class="shop-name" style="color:#6ee7b7;">👑 Max Tier Reached · Warden's Stronghold</div>
            <div class="shop-desc">${esc(tierDef.summary)}</div>
          </div>
        </div>`;

    const respawnHtml = tierDef.hasRespawn
      ? `
        <div class="shop-row" style="grid-column:1 / -1;">
          <div>
            <div class="shop-name">Sanctuary Respawn: ${hb.respawnAtHome !== false ? "ON" : "OFF"}</div>
            <div class="shop-desc">If defeated, recover at ${esc(hb.name)} instead of Aldervale with 25% carried-coin loss (Strongbox safe, no Resurrection Debt).</div>
          </div>
          <button type="button" class="shop-btn${hb.respawnAtHome !== false ? " sell" : ""}" data-hb-respawn-toggle="1">${hb.respawnAtHome !== false ? "Enabled ✓" : "Enable"}</button>
        </div>`
      : `
        <div class="shop-row" style="grid-column:1 / -1;opacity:0.75;">
          <div>
            <div class="shop-name" style="color:#94a3b8;">🔒 Sanctuary Respawn (Unlocks at Tier 3)</div>
            <div class="shop-desc">Highest-tier perk: revive at your Stronghold instead of Aldervale with no Resurrection Debt.</div>
          </div>
        </div>`;

    const packConfirmHtml = homeBaseUI.confirmPack
      ? `
        <div style="display:flex;gap:6px;flex-shrink:0;">
          <button type="button" class="shop-btn" style="background:#dc2626;color:#fff;" data-hb-pack-confirm="1">Confirm · ${esc(fmtGP(HOME_BASE_RELOCATE_COST_COPPER))}</button>
          <button type="button" class="mini-btn" data-hb-pack-cancel="1">Cancel</button>
        </div>`
      : `<button type="button" class="shop-btn" style="background:#b45309;color:#fff;" data-hb-pack-arm="1" ${getCopper() >= HOME_BASE_RELOCATE_COST_COPPER ? "" : "disabled"}>Pack Up · ${esc(fmtGP(HOME_BASE_RELOCATE_COST_COPPER))}</button>`;

    bodyHtml = `
      ${upgradeHtml}
      ${respawnHtml}
      <div class="shop-row" style="grid-column:1 / -1;">
        <div style="flex:1;min-width:180px;">
          <div class="shop-name">Rename Settlement</div>
          <div style="display:flex;gap:6px;margin-top:4px;">
            <input id="hb-rename-input" type="text" maxlength="26" value="${esc(hb.name)}" style="flex:1;background:#0f172a;border:1px solid #3f3f46;border-radius:6px;padding:4px 8px;color:#f8fafc;font-size:12.5px;" />
            <button type="button" class="shop-btn" data-hb-rename="1">Rename</button>
          </div>
        </div>
      </div>
      <div class="shop-row" style="grid-column:1 / -1;border-color:rgba(245,158,11,0.35);">
        <div>
          <div class="shop-name" style="color:#fdba74;">🚚 Relocate Settlement (Wagon Train)</div>
          <div class="shop-desc">Pack up ${esc(hb.name)} in person for <strong>${esc(fmtGP(HOME_BASE_RELOCATE_COST_COPPER))}</strong>. Your tier, stash, Strongbox gold, and garrison travel with you until you unpack for free on another open wild land hex.</div>
        </div>
        ${packConfirmHtml}
      </div>`;
  }

  const msgHtml = homeBaseUI.msg ? `
    <div style="margin-top:6px;padding:7px 10px;border-radius:7px;font-size:12.5px;border:1px solid ${homeBaseUI.err ? "rgba(248,113,113,0.35)" : "rgba(74,222,128,0.32)"};background:${homeBaseUI.err ? "rgba(127,29,29,0.22)" : "rgba(20,83,45,0.22)"};color:${homeBaseUI.err ? "#fca5a5" : "#86efac"};">
      ${esc(homeBaseUI.msg)}
    </div>` : "";

  return `
    <div class="shop-card">
      <div class="shop-head shop-panel-head">
        <span class="shop-title">🏡 ${esc(hb.name)} · Tier ${hb.tier} (${esc(tierDef.title)})</span>
        <div style="display:flex;align-items:center;gap:8px;">
          <span class="shop-purse">${esc(fmtGP(getCopper()))} · HP ${c.hp}/${c.maxHp}</span>
          <button type="button" class="shop-btn" style="border-color:#34d399;background:rgba(16,185,129,0.2);color:#d1fae5;" data-hb-leave="1">Leave Base</button>
        </div>
      </div>
      <div class="shop-tabs">
        <button type="button" class="shop-tab${tab === "hearth" ? " active" : ""}" data-hb-tab="hearth">🔥 Hearth</button>
        <button type="button" class="shop-tab${tab === "stash" ? " active" : ""}" data-hb-tab="stash">📦 Stash (${hb.stash.length}/${tierDef.stashCap})</button>
        <button type="button" class="shop-tab${tab === "craft" ? " active" : ""}" data-hb-tab="craft">⚒️ Craft</button>
        <button type="button" class="shop-tab${tab === "lodge" ? " active" : ""}" data-hb-tab="lodge">🤝 Lodge${tierDef.lodgeCap ? ` (${hb.garrison.length}/${tierDef.lodgeCap})` : " 🔒"}</button>
        <button type="button" class="shop-tab${tab === "peddler" ? " active" : ""}" data-hb-tab="peddler">🛒 Peddler${tierDef.hasPeddler ? "" : " 🔒"}</button>
        <button type="button" class="shop-tab${tab === "manage" ? " active" : ""}" data-hb-tab="manage">⚙️ Manage</button>
      </div>
      <div class="shop-list">${bodyHtml}</div>
      ${msgHtml}
    </div>`;
}
