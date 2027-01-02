export const STORAGE_KEY = "elderwild_save_v1";
export const VOICE_KEY = "elderwild_voice_enabled_v1";
export const SETTINGS_KEY = "elderwild_settings_v1";
export const GUIDE_SEEN_KEY = "elderwild_guide_seen_v1";
export const DEFAULT_GUIDE_TOPICS = {
  tips: true,
  lore: true,
  story: true,
  rumors: true,
  alerts: true
};
const VALID_GUIDE_FREQS = ["off", "badge", "rare", "occasional"];
export const DEFAULT_SETTINGS = {
  textScale: 1.0,
  moveScheme: "qea",
  guideFrequency: "rare",
  guideTopics: { ...DEFAULT_GUIDE_TOPICS }
};

function _normalizeGuideTopics(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const out = {};
  for (const k of Object.keys(DEFAULT_GUIDE_TOPICS)) {
    out[k] = typeof src[k] === "boolean" ? src[k] : DEFAULT_GUIDE_TOPICS[k];
  }
  return out;
}

function _normalizeSettings(raw) {
  const obj = raw && typeof raw === "object" ? raw : {};
  const scaleRaw = Number(obj.textScale);
  const textScale = Number.isFinite(scaleRaw)
    ? Math.max(0.85, Math.min(1.35, Math.round(scaleRaw * 100) / 100))
    : DEFAULT_SETTINGS.textScale;
  const moveScheme = obj.moveScheme === "wasd" ? "wasd" : "qea";
  const guideFrequency = VALID_GUIDE_FREQS.includes(obj.guideFrequency)
    ? obj.guideFrequency
    : DEFAULT_SETTINGS.guideFrequency;
  const guideTopics = _normalizeGuideTopics(obj.guideTopics);
  return { textScale, moveScheme, guideFrequency, guideTopics };
}

let _settingsCache = null;

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      _settingsCache = _normalizeSettings(DEFAULT_SETTINGS);
      return { ..._settingsCache, guideTopics: { ..._settingsCache.guideTopics } };
    }
    _settingsCache = _normalizeSettings(JSON.parse(raw));
  } catch (_) {
    _settingsCache = _normalizeSettings(DEFAULT_SETTINGS);
  }
  return { ..._settingsCache, guideTopics: { ..._settingsCache.guideTopics } };
}

export function getSettings() {
  if (!_settingsCache) return loadSettings();
  return { ..._settingsCache, guideTopics: { ..._settingsCache.guideTopics } };
}

export function saveSettings(partial = {}) {
  const cur = getSettings();
  const incoming = partial && typeof partial === "object" ? partial : {};
  const mergedTopics = incoming.guideTopics && typeof incoming.guideTopics === "object"
    ? { ...cur.guideTopics, ...incoming.guideTopics }
    : cur.guideTopics;
  const next = _normalizeSettings({ ...cur, ...incoming, guideTopics: mergedTopics });
  _settingsCache = next;
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch (_) {}
  return { ...next, guideTopics: { ...next.guideTopics } };
}

export function resolveMovementKey(rawKey, scheme = "qea", altState = null, canUseKey = null) {
  const k = String(rawKey || "").toLowerCase();
  if (scheme !== "wasd") {
    return ["q", "e", "a", "d", "z", "c"].includes(k) ? k : null;
  }
  if (k === "a" || k === "d") return k;
  const pickAlt = (pair, field) => {
    const state = altState || { northNext: 0, southNext: 0 };
    const prefIdx = (state[field] & 1) ? 1 : 0;
    const altIdx = 1 - prefIdx;
    let chosenIdx = prefIdx;
    if (typeof canUseKey === "function") {
      if (!canUseKey(pair[prefIdx]) && canUseKey(pair[altIdx])) {
        chosenIdx = altIdx;
      }
    }
    state[field] = 1 - chosenIdx;
    return pair[chosenIdx];
  };
  if (k === "w") return pickAlt(["q", "e"], "northNext");
  if (k === "s") return pickAlt(["z", "c"], "southNext");
  return null;
}

export const ABILITIES = ["STR", "DEX", "CON", "INT", "WIS", "CHA"];
export const MAX_COMPANIONS = 3;
export function getMaxCompanions() { return Math.min(MAX_COMPANIONS, Math.max(1, Number(store?.character?.level) || 1)); }
export const BACKPACK_SIZE = 10;

export const CLASS_BASE_HP = {
  Vanguard: 16,
  Marksman: 13,
  Blademaster: 14,
  Arcanist: 10,
  "Heavy Hitter": 15,
  Skirmisher: 12,
  Wayfarer: 13,
  // Legacy aliases
  Warrior: 16, Scout: 13, Knave: 12, Wizard: 10
};

export const STARTER_KITS = [
  {
    id: "Vanguard",
    name: "Vanguard",
    icon: "🛡️",
    accent: "#3b82f6",
    stats: ["STR", "CON"],
    statLabel: "STR / CON",
    tag: "Frontline Tank",
    gear: ["Plate Armor", "Iron Shortsword", "Oak Heater Shield"],
    rule: "Max armor soak + shield protection. Built to hold the line.",
    bonusCopper: 0
  },
  {
    id: "Marksman",
    name: "Marksman",
    icon: "🏹",
    accent: "#10b981",
    stats: ["DEX"],
    statLabel: "DEX",
    tag: "Ranged Skirmisher",
    gear: ["Leather Armor", "Ash Shortbow"],
    rule: "Range 3+ archery. Bows lock out the off-hand slot.",
    bonusCopper: 0
  },
  {
    id: "Blademaster",
    name: "Blademaster",
    icon: "⚔️",
    accent: "#f59e0b",
    stats: ["STR", "DEX"],
    statLabel: "STR / DEX",
    tag: "Dual-Wield Striker",
    gear: ["Chainmail", "Iron Shortsword ×2"],
    rule: "Dual-wielding grants +2 ATK at the cost of a shield.",
    bonusCopper: 0
  },
  {
    id: "Arcanist",
    name: "Arcanist",
    icon: "🪄",
    accent: "#a855f7",
    stats: ["INT", "WIS"],
    statLabel: "INT / WIS",
    tag: "Glass-Cannon Caster",
    gear: ["Cloth Robe", "Ash Wand"],
    rule: "5-hex spells (Fire Ball & Heal). Locks off-hand & forfeits armor soak.",
    bonusCopper: 0
  },
  {
    id: "Heavy Hitter",
    name: "Heavy Hitter",
    icon: "🪓",
    accent: "#ef4444",
    stats: ["STR"],
    statLabel: "STR",
    tag: "Two-Handed Bruiser",
    gear: ["Chainmail", "Iron Greatsword"],
    rule: "Two-handed weapon deals +2 heavy DMG. Locks off-hand.",
    bonusCopper: 0
  },
  {
    id: "Skirmisher",
    name: "Skirmisher",
    icon: "🗡️",
    accent: "#06b6d4",
    stats: ["DEX"],
    statLabel: "DEX",
    tag: "Nimble Delver",
    gear: ["Leather Armor", "Steel Dirk ×2", "Venom & Tallow"],
    rule: "DEX dual-daggers (+2 ATK) plus delve & ambush supplies.",
    bonusCopper: 0
  },
  {
    id: "Wayfarer",
    name: "Wayfarer",
    icon: "🎒",
    accent: "#eab308",
    stats: ["STR", "DEX", "CON", "INT", "WIS", "CHA"],
    statLabel: "Any (Flexible)",
    tag: "Blank Slate",
    gear: ["Traveler's Tunic", "Iron Dagger", "+15 GP & Salves"],
    rule: "Start light with extra coin & heals — buy your own build in town.",
    bonusCopper: 1500
  }
];

export const STARTING_SLOTS = {
  Vanguard:       { armor: "Plate Armor",      leftHand: "Oak Heater Shield", rightHand: "Iron Shortsword", leftRing: "", rightRing: "", charm1: "", charm2: "", backpack: ["Travel Rations (+4 HP)"] },
  Marksman:       { armor: "Leather Armor",    leftHand: "",                  rightHand: "Ash Shortbow",    leftRing: "", rightRing: "", charm1: "", charm2: "", backpack: ["Travel Rations (+4 HP)"] },
  Blademaster:    { armor: "Chainmail",        leftHand: "Iron Shortsword",   rightHand: "Iron Shortsword", leftRing: "", rightRing: "", charm1: "", charm2: "", backpack: ["Travel Rations (+4 HP)"] },
  Arcanist:       { armor: "Cloth Robe",       leftHand: "",                  rightHand: "Ash Wand",        leftRing: "", rightRing: "", charm1: "", charm2: "", backpack: ["Healing Salve (+4 HP)", "Travel Rations (+4 HP)"] },
  "Heavy Hitter": { armor: "Chainmail",        leftHand: "",                  rightHand: "Iron Greatsword", leftRing: "", rightRing: "", charm1: "", charm2: "", backpack: ["Travel Rations (+4 HP)"] },
  Skirmisher:     { armor: "Leather Armor",    leftHand: "Steel Dirk",        rightHand: "Steel Dirk",      leftRing: "", rightRing: "", charm1: "", charm2: "", backpack: ["Venom Coating", "Tallow Oil", "Travel Rations (+4 HP)"] },
  Wayfarer:       { armor: "Traveler's Tunic", leftHand: "",                  rightHand: "Iron Dagger",     leftRing: "", rightRing: "", charm1: "", charm2: "", backpack: ["Healing Salve (+4 HP) x2", "Travel Rations (+4 HP)"] },
  // Legacy aliases
  Warrior: { armor: "Plate Armor",      leftHand: "Oak Heater Shield", rightHand: "Iron Shortsword", leftRing: "", rightRing: "", charm1: "", charm2: "", backpack: ["Travel Rations (+4 HP)"] },
  Scout:   { armor: "Leather Armor",    leftHand: "",                  rightHand: "Ash Shortbow",    leftRing: "", rightRing: "", charm1: "", charm2: "", backpack: ["Travel Rations (+4 HP)"] },
  Wizard:  { armor: "Cloth Robe",       leftHand: "",                  rightHand: "Ash Wand",        leftRing: "", rightRing: "", charm1: "", charm2: "", backpack: ["Healing Salve (+4 HP)", "Travel Rations (+4 HP)"] },
  Knave:   { armor: "Leather Armor",    leftHand: "Steel Dirk",        rightHand: "Steel Dirk",      leftRing: "", rightRing: "", charm1: "", charm2: "", backpack: ["Travel Rations (+4 HP)"] }
};

export const esc = (s) => String(s ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
export const getMod = (n) => Math.floor(((Number(n) || 10) - 10) / 2);
export const fmtMod = (m) => (m >= 0 ? `+${m}` : `${m}`);
export const roll4d6 = () => Array.from({ length: 4 }, () => Math.floor(Math.random() * 6) + 1).sort((a, b) => a - b).slice(1).reduce((a, b) => a + b, 0);

export function defaultCrisisState() {
  return {
    act: 1, clock: 0, clockMax: 6,
    local: { title: "The Crossing at the Border", goal: "Heed the wounded Elven outrider's warning at the river ford." },
    regional: { title: "The Stirring of the Wilds", goal: "Uncover why Orcs and Goblins are pushing into the border vales." },
    kingdom: { title: "The Waking Shadow", goal: "Confront the ancient power stirring in the northern peaks." },
    completed: []
  };
}

export function defaultAtlas() {
  return {
    worldSeed: Math.floor(Math.random() * 90000) + 1000,
    currentNodeId: "aldervale",
    playerPos: { q: 0, r: 0 },
    visited: ["0,0"],
    revealed: ["0,0"],
    nodes: {
      aldervale: { id: "aldervale", name: "Aldervale", kind: "town", status: "visited", q: 0, r: 0 }
    },
    edges: [],
    submaps: {}
  };
}

export const store = {
  character: null,
  homeBase: null,
  atlasState: defaultAtlas(),
  crisisState: defaultCrisisState(),
  leads: [{ id: "lead_intro", text: "Heed the wounded Elven outrider's warning at the river ford", kind: "rumor", status: "active", tracked: false }],
  deletedLeads: [],
  completedContracts: [],
  consequenceLedger: [],
  worldDeltas: {
    clearedPois: [],
    openedChests: [],
    unlockedDoors: [],
    alteredLandmarks: {},
    hostileTowns: [],
    sacredStates: {},
    wizardDebts: []
  },
  history: [],
  storySummary: "",
  story: { era: 1, index: 0, finished: false },
  recapCursor: 0,

  // Ephemeral UI / session state
  pendingLoot: null,
  pendingCoinsCopper: 0,
  pendingCompanion: null,
  fallenNotice: "",
  quickActions: [],
  rollChoices: [],
  activeVenue: null,
  activeInterlocutor: null,
  failedRecruits: [],
  activeMapEnemy: null,
  encounterLocked: false,
  encounterHexKey: null,
  lastActionText: "",
  voiceEnabled: localStorage.getItem(VOICE_KEY) !== "false",
  lastSpokenDM: ""
};

export function normalizeCharacter(c) {
  if (!c) return null;
  if (!c.slots) c.slots = {};
  for (const k of ["armor", "leftHand", "rightHand", "leftRing", "rightRing", "charm1", "charm2"]) {
    if (typeof c.slots[k] !== "string") c.slots[k] = "";
  }
  if (!Array.isArray(c.slots.backpack)) c.slots.backpack = [];
  while (c.slots.backpack.length < BACKPACK_SIZE) c.slots.backpack.push("");
  c.slots.backpack = c.slots.backpack.slice(0, BACKPACK_SIZE);

  // Single source of truth for currency: integer copper
  if (typeof c.copper !== "number" || Number.isNaN(c.copper)) {
    c.copper = typeof c.gold === "number" ? Math.round(c.gold * 100) : 150;
  }
  c.copper = Math.max(0, Math.round(c.copper));
  c.gold = Number((c.copper / 100).toFixed(2));

  if (!Array.isArray(c.companions)) c.companions = [];
  if (!c.transport || typeof c.transport !== "object") {
    c.transport = { mode: "foot", hasBoat: false, hasHorse: false, parkedHorse: null, parkedBoat: null, mountOnExit: false };
  }

  const base = CLASS_BASE_HP[c.class] || 12;
  const conMod = getMod(getEffectiveStat("CON", c));
  const lvlBonus = Math.max(0, (Number(c.level) || 1) - 1) * 3;
  c.maxHp = Math.max(6, base + conMod + lvlBonus);
  if (typeof c.hp !== "number" || Number.isNaN(c.hp)) c.hp = c.maxHp;
  c.hp = Math.max(0, Math.min(c.maxHp, Math.round(c.hp)));
  return c;
}

export function setCopper(amount) {
  if (!store.character) return;
  const c = Math.max(0, Math.round(amount || 0));
  store.character.copper = c;
  store.character.gold = Number((c / 100).toFixed(2));
}

export function getCopper() {
  if (!store.character) return 0;
  return Math.max(0, Math.round(store.character.copper || 0));
}

export function fmtGP(copper) {
  return `${(Math.max(0, Math.round(copper || 0)) / 100).toFixed(2)} GP`;
}

export function fmtCoinsShort(copper) {
  return fmtGP(copper);
}

export function parseItemBonus(raw) {
  const str = String(raw || "");
  let m = str.match(/\[([+-]?\d+)\s+(STR|DEX|CON|INT|WIS|CHA)\]/i);
  if (m) return { val: parseInt(m[1], 10), stat: m[2].toUpperCase() };
  m = str.match(/\[(STR|DEX|CON|INT|WIS|CHA)\s*([+-]?\d+)\]/i);
  if (m) return { val: parseInt(m[2], 10), stat: m[1].toUpperCase() };
  m = str.match(/\[([+-]?\d+)\]/);
  if (m) return { val: parseInt(m[1], 10), stat: "" };
  return null;
}

export function formatItemBadge(raw) {
  const str = String(raw || "").trim();
  const m = str.match(/^(.*?)\s*\[([+-]?\d+)\s+(STR|DEX|CON|INT|WIS|CHA)\]$/i);
  if (!m) return esc(str);
  const val = parseInt(m[2], 10);
  const cls = val >= 0 ? "tier-pos" : "tier-neg";
  return `${esc(m[1].trim())}<span class="tier-badge ${cls}">${val > 0 ? "+" : ""}${val} ${m[3].toUpperCase()}</span>`;
}

export function getWornBonus(stat, charObj = store.character) {
  if (!charObj?.slots) return 0;
  const target = String(stat || "").toUpperCase();
  let total = 0;
  for (const key of ["leftRing", "rightRing", "charm1", "charm2"]) {
    const b = parseItemBonus(charObj.slots[key]);
    if (b && b.stat === target) total += b.val;
  }
  return total;
}

export function getEffectiveStat(stat, charObj = store.character) {
  const key = String(stat || "").toUpperCase();
  const base = charObj?.stats?.[key] ?? charObj?.stats?.[stat] ?? 10;
  return base + getWornBonus(key, charObj);
}

export function getDefenseBreakdown(charObj = store.character) {
  if (!charObj?.slots) return { armor: 0, shield: 0, ward: 0, total: 0 };
  const sl = charObj.slots;
  let armor = 0;
  if (sl.armor) {
    const aName = String(sl.armor).toLowerCase();
    const lvl = parseItemBonus(sl.armor)?.val ?? 0;
    let tierBase = 1;
    if (/\b(plate|full\s*plate|half\s*plate|brigandine)\b/.test(aName)) tierBase = 3;
    else if (/\b(chainmail|chain|scale|mail|hauberk)\b/.test(aName)) tierBase = 2;
    else if (/\b(cloth|robe|tunic|cloak|vestment)\b/.test(aName)) tierBase = 0;
    else tierBase = 1; // Leather / Gambeson / Doublet / Hide
    armor = Math.max(0, tierBase + lvl);
  }
  let shield = 0;
  for (const hand of [sl.leftHand, sl.rightHand]) {
    if (/\b(shield|buckler|targe|aegis|kite)\b/i.test(hand || "")) {
      const lvl = parseItemBonus(hand)?.val ?? 0;
      shield = Math.max(shield, lvl >= 2 ? 2 : 1);
    }
  }
  const ward = (charObj.ward && charObj.ward.hits > 0) ? Math.max(0, charObj.ward.soak || 0) : 0;
  if (hasWandEquipped(charObj)) {
    armor = 0;
    shield = 0;
  }
  return { armor, shield, ward, total: armor + shield + ward };
}

export function getMaxSoak(charObj = store.character) {
  if (!charObj) return 0;
  const base = getDefenseBreakdown(charObj).total;
  const perkBonus = Array.isArray(charObj.perks) && charObj.perks.includes("hardened") ? 1 : 0;
  return Math.max(0, base + perkBonus);
}

export function ensureSoakPool(charObj = store.character) {
  if (!charObj) return { current: 0, max: 0 };
  const max = getMaxSoak(charObj);
  if (typeof charObj.soakPool !== "number" || Number.isNaN(charObj.soakPool)) {
    charObj.soakPool = max;
  } else {
    charObj.soakPool = Math.max(0, Math.min(max, Math.floor(charObj.soakPool)));
  }
  return { current: charObj.soakPool, max };
}

export function applyPlayerDamageWithSoak(rawDmg, charObj = store.character) {
  const dmg = Math.max(0, Math.floor(Number(rawDmg) || 0));
  if (!charObj || dmg <= 0) return { absorbed: 0, overflow: 0, soakLeft: charObj?.soakPool || 0, maxSoak: getMaxSoak(charObj) };
  const { current, max } = ensureSoakPool(charObj);
  const absorbed = Math.min(current, dmg);
  const overflow = Math.max(0, dmg - absorbed);
  charObj.soakPool = Math.max(0, current - absorbed);
  charObj.hp = Math.max(0, (charObj.hp || 0) - overflow);
  if (charObj.ward && charObj.ward.hits > 0) {
    charObj.ward.hits -= 1;
    if (charObj.ward.hits <= 0) charObj.ward = null;
  }
  const newMax = getMaxSoak(charObj);
  charObj.soakPool = Math.min(charObj.soakPool, newMax);
  return { absorbed, overflow, soakLeft: charObj.soakPool, maxSoak: newMax };
}

export function restorePlayerSoak(amount = "FULL", charObj = store.character) {
  if (!charObj) return 0;
  const { current, max } = ensureSoakPool(charObj);
  if (max <= 0) { charObj.soakPool = 0; return 0; }
  const next = String(amount).toUpperCase() === "FULL"
    ? max
    : Math.min(max, current + Math.max(0, Math.floor(Number(amount) || 0)));
  const gained = Math.max(0, next - current);
  charObj.soakPool = next;
  return gained;
}

export function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      character: store.character,
      homeBase: store.homeBase || null,
      atlasState: store.atlasState,
      crisisState: store.crisisState,
      chapterGate: store.chapterGate || null,
      leads: store.leads,
      deletedLeads: store.deletedLeads || [],
      completedContracts: store.completedContracts,
      completedCharters: store.completedCharters || [],
      consequenceLedger: store.consequenceLedger,
      worldDeltas: store.worldDeltas,
      history: store.history,
      storySummary: store.storySummary,
      story: store.story || { era: 1, index: 0, finished: false },
      recapCursor: store.recapCursor,
      encounterLocked: Boolean(store.encounterLocked),
      encounterHexKey: store.encounterHexKey || null
    }));
  } catch (_) {}
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (!parsed.character) return false;
    store.character = normalizeCharacter(parsed.character);
    store.homeBase = parsed.homeBase && typeof parsed.homeBase === "object" ? parsed.homeBase : null;
    store.atlasState = parsed.atlasState && parsed.atlasState.nodes ? parsed.atlasState : defaultAtlas();
    if (store.homeBase && !store.homeBase.packed && typeof store.homeBase.q === "number" && typeof store.homeBase.r === "number") {
      const hb = store.homeBase;
      store.atlasState.nodes["home_base"] = {
        id: "home_base",
        name: hb.name || "Home Settlement",
        kind: "home_base",
        tier: Math.max(1, Math.min(3, Number(hb.tier) || 1)),
        status: "visited",
        q: hb.q,
        r: hb.r
      };
    } else if (store.atlasState?.nodes?.home_base) {
      delete store.atlasState.nodes.home_base;
    }
    store.crisisState = parsed.crisisState && parsed.crisisState.local ? parsed.crisisState : defaultCrisisState();
    if (parsed.chapterGate) store.chapterGate = parsed.chapterGate;
    store.leads = normalizeLeads(Array.isArray(parsed.leads) ? parsed.leads : []);
    store.deletedLeads = Array.isArray(parsed.deletedLeads) ? parsed.deletedLeads : [];
    store.completedContracts = Array.isArray(parsed.completedContracts) ? parsed.completedContracts : [];
    store.completedCharters = Array.isArray(parsed.completedCharters) ? parsed.completedCharters : [];
    store.consequenceLedger = Array.isArray(parsed.consequenceLedger) ? parsed.consequenceLedger : [];
    const wd = parsed.worldDeltas && typeof parsed.worldDeltas === "object" ? parsed.worldDeltas : {};
    store.worldDeltas = {
      clearedPois: Array.isArray(wd.clearedPois) ? wd.clearedPois : [],
      openedChests: Array.isArray(wd.openedChests) ? wd.openedChests : [],
      unlockedDoors: Array.isArray(wd.unlockedDoors) ? wd.unlockedDoors : [],
      alteredLandmarks: wd.alteredLandmarks && typeof wd.alteredLandmarks === "object" ? wd.alteredLandmarks : {},
      hostileTowns: Array.isArray(wd.hostileTowns) ? wd.hostileTowns : [],
      sacredStates: wd.sacredStates && typeof wd.sacredStates === "object" ? wd.sacredStates : {},
      wizardDebts: Array.isArray(wd.wizardDebts) ? wd.wizardDebts : []
    };
    store.history = Array.isArray(parsed.history) ? parsed.history : [];
    store._drawerHistoryStart = store.history.length;
    store.storySummary = parsed.storySummary || "";
    store.story = (parsed.story && typeof parsed.story.index === "number") ? parsed.story : { era: 1, index: 0, finished: false };
    store.recapCursor = parsed.recapCursor || 0;
    store.encounterLocked = false;
    store.encounterHexKey = parsed.encounterHexKey || null;
    return true;
  } catch (_) {
    return false;
  }
}

export function createCharacter(name, race, cls, rolledStats) {
  const tpl = STARTING_SLOTS[cls] || STARTING_SLOTS.Knave;
  store.character = normalizeCharacter({
    name: (name || "").trim() || "Wanderer",
    race,
    class: cls,
    status: "Alive",
    copper: 150,
    debtQuest: "",
    ward: null,
    stats: { ...rolledStats },
    slots: { ...tpl, backpack: [...tpl.backpack] },
    companions: [],
    transport: { mode: "foot", hasBoat: false, hasHorse: false, parkedHorse: null, parkedBoat: null, mountOnExit: false }
  });
  store.homeBase = null;
  store.atlasState = defaultAtlas();
  store.crisisState = defaultCrisisState();
  store.leads = [{ id: "lead_intro", text: "Heed the wounded Elven outrider's warning at the river ford", kind: "rumor", status: "active", tracked: false }];
  store.deletedLeads = [];
  store.completedContracts = [];
  store.completedCharters = [];
  store.chapterGate = null;
  store.failedRecruits = [];
  store.compassTarget = null;
  store.consequenceLedger = [];
  store.history = [];
  store._drawerHistoryStart = 0;
  store.storySummary = STORY_CAMPAIGN.openingHook;
  store.story = defaultStoryState();
  store.recapCursor = 0;
  store.encounterLocked = false;
  store.activeVenue = null;
  try { localStorage.removeItem(GUIDE_SEEN_KEY); } catch (_) {}
  saveState();
}

export function wipeSave() {
  localStorage.removeItem(STORAGE_KEY);
  try { localStorage.removeItem(GUIDE_SEEN_KEY); } catch (_) {}
  store.character = null;
  store.homeBase = null;
  store.atlasState = defaultAtlas();
  store.crisisState = defaultCrisisState();
  store.history = [];
  store._drawerHistoryStart = 0;
  store.leads = [];
  store.deletedLeads = [];
  store.completedContracts = [];
  store.completedCharters = [];
  store.chapterGate = null;
  store.failedRecruits = [];
  store.compassTarget = null;
  store.consequenceLedger = [];
  store.encounterLocked = false;
  store.activeVenue = null;
}


export function normalizeLeads(list) {
  return (list || []).filter(Boolean).map((item, idx) => {
    if (typeof item === "string") {
      return { id: `lead_str_${idx}_${item.length}`, text: item, kind: "rumor", status: "active", tracked: false };
    }
    return {
      ...item,
      id: item.id || `lead_${Date.now()}_${idx}`,
      text: String(item.text || ""),
      kind: item.kind || "rumor",
      status: item.status || "active",
      tracked: Boolean(item.tracked),
      targetQ: typeof item.targetQ === "number" ? item.targetQ : null,
      targetR: typeof item.targetR === "number" ? item.targetR : null,
      targetName: item.targetName || "",
      dir: item.dir || "",
      dist: item.dist || null,
      venueNodeId: item.venueNodeId || "",
      turnInName: item.turnInName || "",
      turnInQ: typeof item.turnInQ === "number" ? item.turnInQ : null,
      turnInR: typeof item.turnInR === "number" ? item.turnInR : null,
      rewardCopper: item.rewardCopper || 0,
      rewardItem: item.rewardItem || "",
      debtContract: Boolean(item.debtContract),
      debtItem: item.debtItem || "",
      debtGiver: item.debtGiver || "",
      debtRewardLabel: item.debtRewardLabel || "",
      collected: Boolean(item.collected)
    };
  }).filter((l) => l.text);
}

export function getTrackedLead() {
  if (store.compassTarget && typeof store.compassTarget.targetQ === "number" && typeof store.compassTarget.targetR === "number") {
    return store.compassTarget;
  }
  return (store.leads || []).find((l) => l && l.tracked && l.status !== "done") || null;
}

export function setCompassTarget(target) {
  store.compassTarget = target || null;
  if (target) {
    (store.leads || []).forEach((l) => { if (l && typeof l === "object") l.tracked = false; });
  }
  saveState();
}

export function setTrackedLead(leadId) {
  store.compassTarget = null;
  (store.leads || []).forEach((l) => {
    if (!l || typeof l !== "object") return;
    l.tracked = (l.id === leadId) ? !l.tracked : false;
  });
  saveState();
}


export function getInterlocutorName(target = null) {
  const t = target ?? store.activeInterlocutor;
  if (!t) return "";
  if (typeof t === "string") return t.trim();
  return String(t.name || t.title || "").trim();
}

export function selectDrawerHistory(history, drawerHistoryStart = 0) {
  const hist = Array.isArray(history) ? history : [];
  const start = Math.min(Math.max(0, Number(drawerHistoryStart) || 0), hist.length);
  const lastEntry = hist.length > start ? hist[hist.length - 1] : null;
  if (typeof lastEntry === "string" && lastEntry.startsWith("DM:")) {
    return { latest: [lastEntry], earlier: hist.slice(0, -1) };
  }
  return { latest: [], earlier: hist.slice(0) };
}

export function getRecruitLockKey(target = null) {
  const name = getInterlocutorName(target).toLowerCase();
  if (!name) return "";
  const loc = String(store.atlasState?.currentNodeId || "overworld").toLowerCase();
  return `${loc}::${name}`;
}

export function isRecruitFailed(target = null) {
  const key = getRecruitLockKey(target);
  if (!key) return false;
  if (!Array.isArray(store.failedRecruits)) store.failedRecruits = [];
  return store.failedRecruits.includes(key);
}

export function markRecruitFailed(target = null) {
  const key = getRecruitLockKey(target);
  if (!key) return false;
  if (!Array.isArray(store.failedRecruits)) store.failedRecruits = [];
  if (!store.failedRecruits.includes(key)) {
    store.failedRecruits.push(key);
  }
  return true;
}


// ============================================================================
// Slow-Burn Classic XP & Leveling (Levels 1–10)
// ============================================================================
export const XP_THRESHOLDS = [
  0,       // Lv 1
  1000,    // Lv 2
  2500,    // Lv 3 (Perk)
  5000,    // Lv 4
  10000,   // Lv 5
  20000,   // Lv 6 (Perk)
  35000,   // Lv 7
  55000,   // Lv 8
  80000,   // Lv 9 (Perk)
  120000   // Lv 10 (Cap)
];

export const MILESTONE_PERKS = [
  { id: "hardened",  name: "Hardened",         desc: "+1 permanent base Armor Soak in all fights" },
  { id: "captain",   name: "Seasoned Captain", desc: "Companion upkeep reduced by 25%" },
  { id: "quickstep", name: "Quickstep",        desc: "+1 hex movement range in tactical combat" }
];

export function ensureProgressionFields(c = store.character) {
  if (!c) return null;
  if (typeof c.level !== "number" || c.level < 1) c.level = 1;
  if (typeof c.xp !== "number" || c.xp < 0) c.xp = 0;
  if (typeof c.unspentStatPoints !== "number" || c.unspentStatPoints < 0) c.unspentStatPoints = 0;
  if (typeof c.unspentPerks !== "number" || c.unspentPerks < 0) c.unspentPerks = 0;
  if (!Array.isArray(c.perks)) c.perks = [];
  if (!Array.isArray(c.discoveredXpKeys)) c.discoveredXpKeys = [];
  return c;
}

export function hasPerk(perkId) {
  const c = store.character;
  return Boolean(c && Array.isArray(c.perks) && c.perks.includes(perkId));
}

export function getXpProgress(c = store.character) {
  ensureProgressionFields(c);
  if (!c) return { level: 1, xp: 0, curFloor: 0, nextFloor: 1000, inLevel: 0, needed: 1000, pct: 0, isMax: false };
  const lv = Math.max(1, Math.min(10, c.level || 1));
  const xp = Math.max(0, Math.floor(c.xp || 0));
  const isMax = lv >= 10;
  const curFloor = XP_THRESHOLDS[lv - 1] ?? 0;
  const nextFloor = isMax ? XP_THRESHOLDS[9] : XP_THRESHOLDS[lv];
  const inLevel = Math.max(0, xp - curFloor);
  const needed = Math.max(1, nextFloor - curFloor);
  const pct = isMax ? 100 : Math.min(100, Math.max(0, (inLevel / needed) * 100));
  return { level: lv, xp, curFloor, nextFloor, inLevel, needed, pct, isMax };
}

export function awardXP(amount, reason = "") {
  const c = ensureProgressionFields(store.character);
  const amt = Math.max(0, Math.round(Number(amount) || 0));
  if (!c || amt <= 0) return { gained: 0, leveledUp: false, newLevel: c?.level || 1, reason };

  const startLevel = c.level;
  c.xp += amt;

  let gainedPerks = 0;
  while (c.level < 10 && c.xp >= XP_THRESHOLDS[c.level]) {
    c.level += 1;
    c.maxHp = (c.maxHp || 15) + 3;
    c.hp = c.maxHp;
    c.unspentStatPoints += 1;
    if (c.level === 3 || c.level === 6 || c.level === 9) {
      c.unspentPerks += 1;
      gainedPerks += 1;
    }
  }

  const leveledUp = c.level > startLevel;
  /* WAND_SKILL_XP_HOOK */
  try {
    const _wc = store.character;
    const _gain = Math.max(0, Math.floor(Number(amount) || 0));
    if (_wc && _gain > 0 && hasWandEquipped(_wc)) {
      const _ws = ensureSpellbook(_wc);
      const _before = Math.floor(_ws.xp / WAND_XP_PER_SPELL);
      _ws.xp += _gain;
      const _after = Math.floor(_ws.xp / WAND_XP_PER_SPELL);
      if (_after > _before && _ws.learned.length < SPELL_DEFS.length && typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("elderwild-wand-spell-ready", { detail: { xp: _ws.xp } }));
      }
    }
  } catch {}
  awardCompanionXP(amt, reason);
  saveState();

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("elderwild-xp-gained", {
      detail: { gained: amt, reason, leveledUp, newLevel: c.level, gainedPerks }
    }));
  }
  return { gained: amt, leveledUp, newLevel: c.level, gainedPerks, reason };
}

export function spendStatPoint(ab) {
  const c = ensureProgressionFields(store.character);
  if (!c || c.unspentStatPoints <= 0) return false;
  if (!c.stats || typeof c.stats[ab] !== "number") return false;
  c.stats[ab] += 1;
  c.unspentStatPoints -= 1;
  saveState();
  return true;
}

export function chooseMilestonePerk(perkId) {
  const c = ensureProgressionFields(store.character);
  if (!c || c.unspentPerks <= 0) return false;
  if (!MILESTONE_PERKS.some((p) => p.id === perkId)) return false;
  if (c.perks.includes(perkId)) return false;
  c.perks.push(perkId);
  c.unspentPerks -= 1;
  saveState();
  return true;
}


// ============================================================================
// Stackable Backpack Helpers (Beast Harvests, Medallions, Iron Keys — Max 5)
// ============================================================================
export const MAX_ITEM_STACK = 5;

const STACKABLE_ITEM_RE = /\b(pelt|hide|fang|antler|venom\s*sac|prime\s*haunch|cured\s*meat|meat|medallion|iron\s*key|treasure\s*map)\b|draught|potion|tonic|elixir|salve|bandage/i;

export function parseStackItem(raw) {
  const s = String(raw || "").trim();
  if (!s) return { base: "", count: 0 };
  const m = s.match(/^(.*?)\s+x(\d+)$/i);
  if (m) {
    return { base: m[1].trim(), count: Math.max(1, parseInt(m[2], 10) || 1) };
  }
  return { base: s, count: 1 };
}

export function formatStackItem(base, count) {
  const b = String(base || "").trim();
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (!b || n <= 0) return "";
  return n > 1 ? `${b} x${n}` : b;
}

const EXTRA_STACKABLE_RE = /\b(ration|rations|bandage|salve|draught|elixir|potion|poultice|tonic|spiced\s*jerky)\b/i;

export function isStackableItem(itemStr) {
  const { base: _ewExtraBase } = parseStackItem(itemStr);
  if (EXTRA_STACKABLE_RE.test(_ewExtraBase)) return true;
  const { base } = parseStackItem(itemStr);
  if (!base) return false;
  // Auto-stack identical non-rated items & consumables/materials up to MAX_ITEM_STACK (5)
  if (STACKABLE_ITEM_RE.test(base)) return true;
  return !/\[[+-]\d+\s+(?:STR|DEX|CON|INT|WIS|CHA)\]/i.test(base);
}

export function mergeBackpackSlots(fromIdx, toIdx) {
  const pack = store.character?.slots?.backpack;
  if (!Array.isArray(pack)) return { ok: false, action: "none" };
  if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= pack.length || toIdx >= pack.length) {
    return { ok: false, action: "none" };
  }
  const srcRaw = String(pack[fromIdx] || "").trim();
  const dstRaw = String(pack[toIdx] || "").trim();
  if (!srcRaw) return { ok: false, action: "none" };

  if (!dstRaw) {
    pack[toIdx] = srcRaw;
    pack[fromIdx] = "";
    saveState();
    return { ok: true, action: "moved" };
  }

  const src = parseStackItem(srcRaw);
  const dst = parseStackItem(dstRaw);
  if (src.base && dst.base && src.base.toLowerCase() === dst.base.toLowerCase() && dst.count < MAX_ITEM_STACK) {
    const space = MAX_ITEM_STACK - dst.count;
    const move = Math.min(space, src.count);
    pack[toIdx] = formatStackItem(dst.base, dst.count + move);
    const rem = src.count - move;
    pack[fromIdx] = rem > 0 ? formatStackItem(src.base, rem) : "";
    saveState();
    return { ok: true, action: "merged", base: dst.base, count: dst.count + move };
  }

  // Different items or target stack already at cap (5): swap slots
  pack[toIdx] = srcRaw;
  pack[fromIdx] = dstRaw;
  saveState();
  return { ok: true, action: "swapped" };
}

export function ensureWorldDeltas() {
  if (!store.worldDeltas || typeof store.worldDeltas !== "object") {
    store.worldDeltas = {
      clearedPois: [],
      openedChests: [],
      unlockedDoors: [],
      alteredLandmarks: {},
      hostileTowns: [],
      sacredStates: {},
      wizardDebts: []
    };
  }
  return store.worldDeltas;
}

export function recordWorldDelta(category, key, value = true) {
  const wd = ensureWorldDeltas();
  if (!key) return;
  if (Array.isArray(wd[category])) {
    if (!wd[category].includes(key)) wd[category].push(key);
  } else if (wd[category] && typeof wd[category] === "object") {
    wd[category][key] = value;
  }
  saveState();
}

export function hasWorldDelta(category, key) {
  const wd = ensureWorldDeltas();
  if (Array.isArray(wd[category])) return wd[category].includes(key);
  if (wd[category] && typeof wd[category] === "object") return Boolean(wd[category][key]);
  return false;
}

export function getWorldDeltaSummary() {
  const wd = ensureWorldDeltas();
  const out = [];
  if (wd.hostileTowns.length) out.push(`Hostile Watch: ${wd.hostileTowns.slice(-4).join(", ")}`);
  if (wd.clearedPois.length) out.push(`Cleared: ${wd.clearedPois.slice(-4).join(", ")}`);
  const sacredEntries = Object.entries(wd.sacredStates || {}).slice(-3).map(([k, v]) => `${k}=${v}`);
  if (sacredEntries.length) out.push(`Sacred Sites: ${sacredEntries.join(", ")}`);
  if (wd.wizardDebts.length) out.push(`Wizard Debts: ${wd.wizardDebts.slice(-3).join(", ")}`);
  return out;
}

export function addItemToBackpack(itemName, qty = 1) {
  const c = store.character;
  if (!c) return { added: 0, overflow: qty };
  if (!c.slots) c.slots = {};
  if (!Array.isArray(c.slots.backpack)) c.slots.backpack = Array(10).fill("");

  const { base, count } = parseStackItem(itemName);
  if (!base) return { added: 0, overflow: qty };
  /* TORCH_CAP_GUARD */
  const isTorchItem = /\btorch(es)?\b/i.test(base);
  if (isTorchItem) {
    const alreadyHasTorch = c.slots.backpack.some((s) => /\btorch(es)?\b/i.test(String(s || "")));
    if (alreadyHasTorch) {
      return { added: 0, overflow: Math.max(1, Number(qty) || 1), base, reason: "torch_cap" };
    }
    const emptyIdx = c.slots.backpack.findIndex((s) => !s || !String(s).trim());
    if (emptyIdx === -1) {
      return { added: 0, overflow: 1, base };
    }
    c.slots.backpack[emptyIdx] = "Torch";
    saveState();
    return { added: 1, overflow: 0, base: "Torch" };
  }
  let remaining = Math.max(1, (Number(qty) || 1) * count);
  const stackable = isStackableItem(base);
  let added = 0;

  // 1. Top off existing matching stacks first (up to MAX_ITEM_STACK = 5)
  if (stackable) {
    for (let i = 0; i < c.slots.backpack.length && remaining > 0; i++) {
      const parsed = parseStackItem(c.slots.backpack[i]);
      if (parsed.base && parsed.base.toLowerCase() === base.toLowerCase() && parsed.count < MAX_ITEM_STACK) {
        const space = MAX_ITEM_STACK - parsed.count;
        const put = Math.min(space, remaining);
        c.slots.backpack[i] = formatStackItem(parsed.base, parsed.count + put);
        remaining -= put;
        added += put;
      }
    }
  }

  // 2. Fill empty slots with remaining units
  for (let i = 0; i < c.slots.backpack.length && remaining > 0; i++) {
    if (!c.slots.backpack[i] || !String(c.slots.backpack[i]).trim()) {
      const put = stackable ? Math.min(MAX_ITEM_STACK, remaining) : 1;
      c.slots.backpack[i] = formatStackItem(base, put);
      remaining -= put;
      added += put;
    }
  }

  if (added > 0) saveState();
  return { added, overflow: remaining, base };
}

export function consumeBackpackOne(packIdx) {
  const pack = store.character?.slots?.backpack;
  if (!Array.isArray(pack) || packIdx < 0 || packIdx >= pack.length) return "";
  const raw = pack[packIdx];
  if (!raw || !String(raw).trim()) return "";
  const { base, count } = parseStackItem(raw);
  pack[packIdx] = count > 1 ? formatStackItem(base, count - 1) : "";
  saveState();
  return base;
}

export function countBackpackItem(targetBase) {
  const pack = store.character?.slots?.backpack || [];
  const low = String(targetBase || "").trim().toLowerCase();
  let total = 0;
  for (const raw of pack) {
    const { base, count } = parseStackItem(raw);
    if (base.toLowerCase() === low) total += count;
  }
  return total;
}

export function consumeNamedBackpackItem(targetBase, qty = 1) {
  const pack = store.character?.slots?.backpack;
  if (!Array.isArray(pack)) return 0;
  const low = String(targetBase || "").trim().toLowerCase();
  let left = Math.max(1, Number(qty) || 1);
  let removed = 0;
  for (let i = 0; i < pack.length && left > 0; i++) {
    const { base, count } = parseStackItem(pack[i]);
    if (base.toLowerCase() === low && count > 0) {
      const take = Math.min(count, left);
      pack[i] = count - take > 0 ? formatStackItem(base, count - take) : "";
      left -= take;
      removed += take;
    }
  }
  if (removed > 0) saveState();
  return removed;
}


// ============================================================================
// Batch 4: 2D Alignment System (Law/Chaos 1-100, Good/Evil 1-100)
// ============================================================================
export function ensureAlignment(charObj = store.character) {
  if (!charObj) return { lawChaos: 50, goodEvil: 50 };
  if (!charObj.alignment || typeof charObj.alignment !== "object") {
    charObj.alignment = { lawChaos: 50, goodEvil: 50 };
  }
  const lc = Number(charObj.alignment.lawChaos);
  const ge = Number(charObj.alignment.goodEvil);
  charObj.alignment.lawChaos = Math.max(1, Math.min(100, Number.isFinite(lc) ? Math.round(lc) : 50));
  charObj.alignment.goodEvil = Math.max(1, Math.min(100, Number.isFinite(ge) ? Math.round(ge) : 50));
  if (!Array.isArray(charObj.alignment.history) || !charObj.alignment.history.length) {
    charObj.alignment.history = [{ lawChaos: charObj.alignment.lawChaos, goodEvil: charObj.alignment.goodEvil }];
  }
  return charObj.alignment;
}

export function getAlignmentInfo(charObj = store.character) {
  const a = ensureAlignment(charObj);
  // lawChaos: 1..33 = Lawful, 34..66 = Neutral, 67..100 = Chaotic
  // goodEvil: 67..100 = Good, 34..66 = Neutral, 1..33 = Evil
  const lcBand = a.lawChaos <= 33 ? "Lawful" : (a.lawChaos >= 67 ? "Chaotic" : "Neutral");
  const geBand = a.goodEvil >= 67 ? "Good" : (a.goodEvil <= 33 ? "Evil" : "Neutral");
  const label = (lcBand === "Neutral" && geBand === "Neutral") ? "True Neutral" : `${lcBand} ${geBand}`;

  // Shop price multiplier in civilized towns:
  // Good & Lawful earn up to -12% discount; Evil & Chaotic face up to +15% markup
  const goodScore = (a.goodEvil - 50) / 50; // -1 (Evil) to +1 (Good)
  const lawScore  = (50 - a.lawChaos) / 50; // -1 (Chaotic) to +1 (Lawful)
  const rep = goodScore * 0.65 + lawScore * 0.35; // -1..+1
  const priceMult = rep >= 0 ? (1 - rep * 0.12) : (1 + Math.abs(rep) * 0.15);

  // Sync label onto character object so server.py receives it automatically
  if (charObj) charObj.alignmentLabel = label;

  return {
    lawChaos: a.lawChaos,
    goodEvil: a.goodEvil,
    lcBand,
    geBand,
    label,
    priceMult: Number(priceMult.toFixed(3)),
    pricePct: Math.round((priceMult - 1) * 100),
    history: Array.isArray(a.history) ? a.history : [{ lawChaos: a.lawChaos, goodEvil: a.goodEvil }]
  };
}

export function adjustAlignment({ dLawChaos = 0, dGoodEvil = 0 } = {}, charObj = store.character) {
  if (!charObj) return null;
  const a = ensureAlignment(charObj);
  a.lawChaos = Math.max(1, Math.min(100, Math.round(a.lawChaos + (Number(dLawChaos) || 0))));
  a.goodEvil = Math.max(1, Math.min(100, Math.round(a.goodEvil + (Number(dGoodEvil) || 0))));
  if (!Array.isArray(a.history)) a.history = [];
  const lastPt = a.history[a.history.length - 1];
  if (!lastPt || lastPt.lawChaos !== a.lawChaos || lastPt.goodEvil !== a.goodEvil) {
    a.history.push({ lawChaos: a.lawChaos, goodEvil: a.goodEvil });
    if (a.history.length > 10) a.history = a.history.slice(-10);
  }
  const info = getAlignmentInfo(charObj);
  saveState();
  return info;
}


// ============================================================================
// Era I: The Cinder-Marked (3 Acts x 3 Chapters Nested Hero's Journey)
// ============================================================================
export const STORY_CAMPAIGN = {
  era: 1,
  eraTitle: "The Cinder-Marked",
  openingHook: "A dying stranger stumbled out of the wilds, pressed a cold iron signet into your palm—searing a faint silver brand into your wrist—and whispered: 'Don't let the Conclave take it. Find Vaelen beyond the frontier.'",
  chapters: [
    { act: 1, ch: 1, actTitle: "Not My Fight", title: "The Hand-Off",
      objective: "Reach a town and try to turn the cold iron signet over to someone in charge.",
      dmDirective: "The player is an unprepared nobody trying to offload a mysterious cold iron signet and silver wrist-brand to local authorities. Authorities seem nervous or evasive; rumors mention Conclave riders asking questions." },
    { act: 1, ch: 2, actTitle: "Not My Fight", title: "No Safe Harbor",
      objective: "Uncover who is hunting the silver brand—and why the local elders won't help.",
      dmDirective: "Town officials are compromised or terrified of the Conclave. Tavern patrons, peddlers, or scouts drop hints that hunters are tracking the player's silver brand and mention an old Wayfinder cache in a nearby delve." },
    { act: 1, ch: 3, actTitle: "Not My Fight", title: "First Stand",
      objective: "Descend into an underworld delve to recover a Wayfinder's trail-mark pointing further out.",
      dmDirective: "The player must stop running and take their first real stand. Inside a delve or ruin, they find proof that the brand only wakes for Wayfinder blood—and a trail-mark pointing toward a disgraced veteran named Vaelen." },
    { act: 2, ch: 1, actTitle: "Out of Your Depth", title: "The Old Guide",
      objective: "Track down Vaelen or a former Wayfinder who recognizes your silver brand.",
      dmDirective: "The player is searching for Vaelen, an old guide/veteran who knows what the Cinder-Mark really is. NPCs speak of Vaelen in hushed tones; the player begins sensing subtle instincts from the brand." },
    { act: 2, ch: 2, actTitle: "Out of Your Depth", title: "The Silver Offer",
      objective: "Confront a Conclave envoy offering gold and safety in exchange for the signet.",
      dmDirective: "A charismatic Conclave envoy or rival faction agent intercepts the player—not to kill them, but to tempt them with wealth, safety, and a quiet life if they surrender the signet." },
    { act: 2, ch: 3, actTitle: "Out of Your Depth", title: "The Cost of the Road",
      objective: "Survive an escalating ambush or crisis and choose to carry the burden willingly.",
      dmDirective: "The stakes turn personal. The Conclave tightens the net, testing the player's loyalty to their companions and the towns they've visited. The player crosses from reluctant survivor to committed hero." },
    { act: 3, ch: 1, actTitle: "The Only One Left", title: "Gathering Allies",
      objective: "Cash in favors across the frontier and prepare your full party for the final march.",
      dmDirective: "Towns and NPCs remember the player's deeds. Allies, peddlers, and mercenaries offer rare supplies, warnings, and routes toward the High Reach." },
    { act: 3, ch: 2, actTitle: "The Only One Left", title: "The High Reach",
      objective: "Push through the outer frontier and breach the final Wayfinder vault.",
      dmDirective: "The final crossing. Enemies are relentless, terrain is harsh, and the silver brand burns bright as the player approaches the heart of the mystery." },
    { act: 3, ch: 3, actTitle: "The Only One Left", title: "The Name You Claim",
      objective: "Face the truth of your Wayfinder blood and decide what the Cinder-Mark stands for.",
      dmDirective: "Climax of Era I. The player confronts the truth of the Conclave and their own heritage, deciding the fate of the signet and what kind of legend they leave behind." }
  ]
};

export function defaultStoryState() {
  return { era: 1, index: 0, finished: false };
}

export function getCurrentStoryChapter() {
  if (!store.story || typeof store.story.index !== "number") store.story = defaultStoryState();
  const idx = Math.max(0, Math.min(STORY_CAMPAIGN.chapters.length - 1, store.story.index));
  const c = STORY_CAMPAIGN.chapters[idx];
  return { ...c, era: STORY_CAMPAIGN.era, eraTitle: STORY_CAMPAIGN.eraTitle, index: idx, total: STORY_CAMPAIGN.chapters.length, finished: Boolean(store.story.finished) };
}

export function advanceStoryChapter() {
  if (!store.story || typeof store.story.index !== "number") store.story = defaultStoryState();
  if (store.story.index < STORY_CAMPAIGN.chapters.length - 1) {
    store.story.index += 1;
  } else {
    store.story.finished = true;
  }
  saveState();
  return getCurrentStoryChapter();
}

export function getStoryPromptContext() {
  const cur = getCurrentStoryChapter();
  if (cur.finished) {
    return `[CAMPAIGN COMPLETE — Era ${cur.era}: ${cur.eraTitle}. The hero has claimed their legend; NPCs recognize their name across the frontier.]`;
  }
  return `[MAIN STORY — Era ${cur.era}: ${cur.eraTitle} | Act ${cur.act} (${cur.actTitle}), Ch ${cur.ch}: ${cur.title} | Objective: ${cur.objective} | DM Guidance: ${cur.dmDirective}]`;
}


// ============================================================================
// Chapter Hard Gates (Checklist -> Contact NPC -> Boss Inside Lair -> Turn-In)
// ============================================================================
export const CHAPTER_GATE_BLUEPRINT = [
  {
    chapter: 1,
    title: "Iron Seal of the Bog",
    verb: "hunt",
    contactNpc: "Local Scout",
    turnInNpc: "Local Scout",
    turnInQ: 0,
    turnInR: 0,
    lairName: "Sunken Mire Hold",
    lairKind: "ruin",
    lairDir: "SE",
    lairDist: 11,
    bossName: "Bog-Reaver Captain",
    targetName: "Bog-Reaver Captain",
    targetItem: "Bog-Reaver Iron Seal",
    rewardCopper: 600,
    rewardXP: 50,
    briefing: "You've proven yourself around Aldervale. I tracked the raiders' supply runners to Sunken Mire Hold ({bearing}, ~{dist}h out). Go inside, put down the Bog-Reaver Captain, and bring me his Bog-Reaver Iron Seal.",
    checklist: [
      { id: "hire_companion", label: "Hire or recruit a companion", target: 1 },
      { id: "pickpocket_success", label: "Successfully pickpocket an NPC", target: 1 },
      { id: "complete_tavern_contract", label: "Complete a Tavern quest", target: 1 },
      { id: "complete_elder_charter", label: "Complete an Elder Hall quest", target: 1 }
    ]
  },
  {
    chapter: 2,
    title: "The Ciphered Writ",
    verb: "retrieve",
    contactNpc: "Elder's Hall",
    turnInNpc: "Elder's Hall",
    turnInQ: 0,
    turnInR: 0,
    lairName: "Sunken Cipher Vault",
    lairKind: "ruin",
    lairDir: "SW",
    lairDist: 14,
    bossName: "Vault-Keeper Vane",
    targetName: "Ciphered Writ",
    targetItem: "Ciphered Writ",
    rewardCopper: 900,
    rewardXP: 75,
    briefing: "Our scouts finally pinpointed the missing courier's vault: Sunken Cipher Vault ({bearing}, ~{dist}h out). Vault-Keeper Vane holds the interior. Defeat Vane inside and bring the Ciphered Writ back here.",
    checklist: [
      { id: "camp_wilds", label: "Make camp in the wilderness", target: 1 },
      { id: "win_battles", label: "Win 3 battles", target: 3 },
      { id: "turn_in_medallion", label: "Turn in a Medallion at Elder's Hall", target: 1 }
    ]
  },
  {
    chapter: 3,
    title: "Clear the Mountain Ford",
    verb: "clear",
    contactNpc: "Gate Guard",
    turnInNpc: "Gate Guard",
    turnInQ: 0,
    turnInR: 0,
    lairName: "Ironford Watchtower",
    lairKind: "tower",
    lairDir: "NE",
    lairDist: 16,
    bossName: "Ford Warband Chief",
    targetName: "Ford Warband",
    targetItem: "Warband Banner",
    rewardCopper: 1200,
    rewardXP: 100,
    briefing: "The warband dug into Ironford Watchtower ({bearing}, ~{dist}h out) overlooking the crossing. Storm the tower, defeat the Ford Warband Chief inside, and bring back their Warband Banner.",
    checklist: [
      { id: "explore_delve", label: "Explore a Cave or Ruin delve", target: 1 },
      { id: "complete_tavern_contract", label: "Complete a Tavern quest", target: 1 },
      { id: "win_battles", label: "Win 4 battles", target: 4 }
    ]
  },
  {
    chapter: 4,
    title: "Wayfinder's Sanctum",
    verb: "retrieve",
    contactNpc: "Elder's Hall",
    turnInNpc: "Elder's Hall",
    turnInQ: 0,
    turnInR: 0,
    lairName: "Wayfinder's Sanctum",
    lairKind: "castle",
    lairDir: "N",
    lairDist: 18,
    bossName: "Wayfinder's Warden",
    targetName: "Wayfinder's Key",
    targetItem: "Wayfinder's Key",
    rewardCopper: 2000,
    rewardXP: 150,
    briefing: "The northern threshold is unsealed. March to Wayfinder's Sanctum ({bearing}, ~{dist}h out), confront Wayfinder's Warden within its walls, and return with the Wayfinder's Key to end the crisis.",
    checklist: [
      { id: "complete_elder_charter", label: "Complete an Elder Hall quest", target: 1 },
      { id: "buy_gear", label: "Buy gear or supplies at a shop", target: 1 },
      { id: "win_battles", label: "Win 5 battles", target: 5 }
    ]
  }
];

export function createChapterGate(chapterNum = 1) {
  const idx = Math.max(0, Math.min(CHAPTER_GATE_BLUEPRINT.length - 1, (Number(chapterNum) || 1) - 1));
  const tpl = CHAPTER_GATE_BLUEPRINT[idx];
  return {
    chapter: tpl.chapter,
    title: tpl.title,
    verb: tpl.verb,
    contactNpc: tpl.contactNpc,
    turnInNpc: tpl.turnInNpc,
    turnInQ: tpl.turnInQ,
    turnInR: tpl.turnInR,
    lairName: tpl.lairName,
    lairKind: tpl.lairKind,
    lairDir: tpl.lairDir,
    lairDist: tpl.lairDist,
    lairId: null,
    targetQ: null,
    targetR: null,
    bossName: tpl.bossName,
    targetName: tpl.targetName,
    targetItem: tpl.targetItem,
    rewardCopper: tpl.rewardCopper,
    rewardXP: tpl.rewardXP,
    briefing: tpl.briefing,
    checklist: tpl.checklist.map((item) => ({
      id: item.id,
      label: item.label,
      progress: 0,
      target: item.target || 1,
      done: false
    })),
    stage: "checklist",  // checklist | report_to_npc | boss_active | ready_to_turn_in | cleared
    status: "checklist", // mirrors stage for backward compatibility
    targetDefeated: false,
    itemCollected: false,
    stallSteps: 0,
    stallWarnStage: 0
  };
}

export const STORY_STALL_GRACE_STEPS = 16;

export function getStoryStallMeta(gate = store.chapterGate) {
  if (store.story?.finished || !gate || typeof gate !== "object" || gate.stage === "cleared") {
    return { tier: 0, steps: 0, label: "Focused", color: "#4ade80", leaveMult: 1.0, decayStep: 0, decayAmt: 0 };
  }
  const steps = Math.max(0, Math.floor(Number(gate.stallSteps) || 0));
  if (steps <= STORY_STALL_GRACE_STEPS) {
    return { tier: 0, steps, label: "Focused", color: "#4ade80", leaveMult: 1.0, decayStep: 0, decayAmt: 0 };
  }
  if (steps <= 28) {
    return { tier: 1, steps, label: "Restless", color: "#fde047", leaveMult: 1.6, decayStep: 4, decayAmt: 2 };
  }
  if (steps <= 42) {
    return { tier: 2, steps, label: "Impatient", color: "#fb923c", leaveMult: 2.6, decayStep: 3, decayAmt: 3 };
  }
  return { tier: 3, steps, label: "Losing Faith", color: "#f87171", leaveMult: 4.0, decayStep: 2, decayAmt: 4 };
}

export function resetChapterStall(loyaltyBoost = 0) {
  const gate = ensureChapterGate();
  gate.stallSteps = 0;
  gate.stallWarnStage = 0;
  const boost = Math.max(0, Math.round(Number(loyaltyBoost) || 0));
  if (boost > 0 && Array.isArray(store.character?.companions)) {
    for (const comp of store.character.companions) {
      if (!comp || comp.hp <= 0 || comp.pendingRevival) continue;
      adjustCompanionLoyalty(comp, boost);
    }
  }
  return gate;
}

export function isChapterChecklistComplete(gate) {
  if (!gate || !Array.isArray(gate.checklist) || !gate.checklist.length) return true;
  return gate.checklist.every((c) => Boolean(c.done) || (Number(c.progress) || 0) >= (Number(c.target) || 1));
}

export function ensureChapterGate() {
  if (!store.chapterGate || typeof store.chapterGate !== "object" || !Array.isArray(store.chapterGate.checklist)) {
    const ch = typeof store.chapterGate?.chapter === "number"
      ? store.chapterGate.chapter
      : (typeof getCurrentStoryChapter === "function" ? (getCurrentStoryChapter()?.ch || 1) : 1);
    store.chapterGate = createChapterGate(ch);
  }
  const g = store.chapterGate;
  if (!g.stage) g.stage = g.status === "cleared" ? "cleared" : "checklist";
  if (typeof g.stallSteps !== "number" || Number.isNaN(g.stallSteps) || g.stallSteps < 0) g.stallSteps = 0;
  if (typeof g.stallWarnStage !== "number" || Number.isNaN(g.stallWarnStage) || g.stallWarnStage < 0) g.stallWarnStage = 0;
  return g;
}

export function recordChapterChecklistProgress(taskId, amount = 1) {
  const gate = ensureChapterGate();
  if (gate.stage !== "checklist") return { updated: false, gate };

  let updated = false;
  for (const item of gate.checklist) {
    if (item.id === taskId && !item.done) {
      item.progress = Math.min(item.target, (Number(item.progress) || 0) + Math.max(1, Number(amount) || 1));
      if (item.progress >= item.target) item.done = true;
      updated = true;
    }
  }

  if (updated) {
    resetChapterStall(3);
    if (isChapterChecklistComplete(gate)) {
      gate.stage = "report_to_npc";
      gate.status = "report_to_npc";
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("elderwild-checklist-complete", { detail: { gate } }));
      }
    }
    saveState();
  }
  return { updated, gate };
}

export function evaluateChapterGateProgress() {
  const gate = ensureChapterGate();
  if (gate.stage === "cleared") return gate;

  // Auto-credit companion if player already has one in party
  if (gate.stage === "checklist" && (store.character?.companions?.length || 0) > 0) {
    recordChapterChecklistProgress("hire_companion", 1);
  }

  if (gate.stage === "boss_active") {
    const pack = Array.isArray(store.character?.slots?.backpack) ? store.character.slots.backpack : [];
    const hasItem = gate.targetItem
      ? pack.some((raw) => String(raw || "").toLowerCase().includes(String(gate.targetItem).toLowerCase()))
      : true;
    if (hasItem) gate.itemCollected = true;
    if (gate.targetDefeated && hasItem) {
      gate.stage = "ready_to_turn_in";
      gate.status = "ready_to_turn_in";
      resetChapterStall(3);
      saveState();
    }
  }
  return gate;
}

export function bypassChapterGate(reason = "Playtest / DM override") {
  const gate = ensureChapterGate();
  gate.bypassReason = reason;
  if (gate.stage === "checklist") {
    gate.checklist.forEach((c) => { c.progress = c.target; c.done = true; });
    gate.stage = "report_to_npc";
    gate.status = "report_to_npc";
  } else if (gate.stage === "report_to_npc") {
    if (typeof window !== "undefined" && typeof window.unlockChapterBossLair === "function") {
      window.unlockChapterBossLair(true);
    } else {
      gate.stage = "boss_active";
      gate.status = "boss_active";
    }
  } else if (gate.stage === "boss_active") {
    gate.targetDefeated = true;
    if (gate.targetItem && typeof addItemToBackpack === "function") {
      addItemToBackpack(gate.targetItem, 1);
      gate.itemCollected = true;
    }
    gate.stage = "ready_to_turn_in";
    gate.status = "ready_to_turn_in";
  }
  resetChapterStall(0);
  saveState();
  return gate;
}

export function resetChapterGate(chapterNum = 1) {
  store.chapterGate = createChapterGate(chapterNum);
  saveState();
  return store.chapterGate;
}


// ============================================================================
// Static Chapter Noticeboard Bulletins (Updates only when chapter advances)
// ============================================================================
export const CHAPTER_NOTICEBOARD_POSTS = [
  {
    chapter: 1,
    kicker: "CHAPTER 1 · FRONTIER PROCLAMATION",
    heading: "Iron Seal of the Bog",
    requirement: "Slay the Bog-Reaver Captain in the eastern mire ruins and deliver his Bog-Reaver Iron Seal to the Aldervale Magistrate.",
    paragraphs: [
      "Trade along the frontier roads around Aldervale has slowed to a crawl. Timber carts and couriers bound for the outer keeps have been turning back at the mire's edge, reporting armed raiders flying torn iron pennants out of the sunken ruins to the east. The Elder's Hall has posted extra watchmen at the west gate, but the local garrison is stretched too thin to march into the bog itself.",
      "The Aldervale Magistrate has issued an open quest to anyone with steel and nerve enough to break the chokehold. Track down the Bog-Reaver Captain lurking in the nearby marsh ruins, put an end to his raids, and bring his Bog-Reaver Iron Seal back to the Magistrate in Aldervale. Until that seal is laid on the council table and the eastern road is declared safe, the frontier passes will remain shut."
    ]
  },
  {
    chapter: 2,
    kicker: "CHAPTER 2 · COUNCIL DISPATCH",
    heading: "The Ciphered Writ",
    requirement: "Recover the Ciphered Writ from the southwestern vault and deliver it to the Keep Magistrate.",
    paragraphs: [
      "With the Bog-Reaver Captain's iron seal broken, travelers are finally moving out of Aldervale again—yet the relief has been short-lived. Papers pulled from the raiders' baggage point to a larger hand funding the borderland unrest, and a royal courier carrying proof of the conspiracy never reached the inland keep. Rumors in the taverns whisper that his dispatch was stashed inside a ruined vault to the southwest before he vanished.",
      "The Keep Magistrate is offering a formal writ of passage to whoever recovers the missing Ciphered Writ before rival agents claim it. Venture southwest to the sunken vault, secure the Ciphered Writ, and deliver it directly into the hands of the Keep Magistrate. Only with those sealed dispatches in council hands can the garrisons coordinate a push toward the northern passes."
    ]
  },
  {
    chapter: 3,
    kicker: "CHAPTER 3 · GARRISON NOTICE",
    heading: "Clear the Mountain Ford",
    requirement: "Defeat the Ford Warband holding the northeast mountain crossing and report to the Caravan Captain.",
    paragraphs: [
      "The Ciphered Writ exposed what the border towns feared most: an organized warband has marched down from the high ridges and seized the mountain ford, cutting off the northern supply line completely. Provisions, medicine, and winter iron are piling up behind the river crossing while the Quartermaster's Caravan waits under heavy guard, unable to risk the ambush waiting in the gorge.",
      "No traveler or supply train can reach the northern sanctum while the crossing is held. Ride northeast to the mountain ford, shatter the Ford Warband holding the banks, and report the cleared crossing to the Caravan Captain waiting at the far gate. Once the wagons roll across, the northern frontier will finally lie open."
    ]
  },
  {
    chapter: 4,
    kicker: "CHAPTER 4 · FINAL SUMMONS",
    heading: "Wayfinder's Sanctum",
    requirement: "Claim the Wayfinder's Key from the northern sanctum and carry it to the Final Threshold.",
    paragraphs: [
      "With the mountain ford retaken and the supply caravans rolling north, the frontier's attention has turned to the ancient sanctum brooding beyond the high ridges. Strange smoke has been seen rising above the old waystones at dusk, and scouts returning from the frostline speak of an inner threshold sealed against ordinary steel—behind which the architect of the borderland crisis waits.",
      "To force the final reckoning, you must claim the Wayfinder's Key from the northern sanctum and carry it to the Final Threshold at the edge of the ridge. Gather your strongest gear, stock up on draughts and companions, and march north—once the Wayfinder's Key turns in that lock, the fate of the Elderwild will be decided."
    ]
  }
];

export const EPILOGUE_NOTICEBOARD_POST = {
  chapter: 5,
  kicker: "FRONTIER PROCLAMATION · CAMPAIGN COMPLETE",
  heading: "The Roads Are Open",
  requirement: "All main story chapters have been cleared. The Elderwild remains open for free exploration, charters, and delves.",
  paragraphs: [
    "Word has reached every tavern and market square from Aldervale to the northern ridges: the Wayfinder's Threshold has been breached, the frontier warbands are scattered, and the old roads are open once more. Caravans are rolling north without armed escort for the first time in seasons.",
    "Though the main crisis has been broken, the wilds remain vast and untamed. Local Elder Halls still post quests, merchant caravans still seek trade, and forgotten delves across the hexes still hold unclaimed relics for anyone willing to wander."
  ]
};

export function getNoticeboardPostForChapter(chapterNum = 1, allCleared = false) {
  if (allCleared) return EPILOGUE_NOTICEBOARD_POST;
  const idx = Math.max(0, Math.min(CHAPTER_NOTICEBOARD_POSTS.length - 1, (Number(chapterNum) || 1) - 1));
  return CHAPTER_NOTICEBOARD_POSTS[idx];
}

// ============================================================================
// Companion Progression: XP/Levels, Loyalty (0-100), and Gear Upgrades
// ============================================================================
export function ensureCompanionFields(comp) {
  if (!comp || typeof comp !== "object") return comp;
  if (typeof comp.level !== "number" || comp.level < 1) comp.level = 1;
  if (typeof comp.xp !== "number" || comp.xp < 0) comp.xp = 0;
  if (typeof comp.loyalty !== "number" || Number.isNaN(comp.loyalty)) comp.loyalty = 50;
  comp.loyalty = Math.max(0, Math.min(100, Math.round(comp.loyalty)));
  if (!Array.isArray(comp.loadout)) comp.loadout = [];
  return comp;
}

export function getLoyaltyMeta(score) {
  const s = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
  if (s >= 90) return { label: "Sworn",     color: "#38bdf8", mult: 0.08, icon: "💙" };
  if (s >= 75) return { label: "Loyal",     color: "#4ade80", mult: 0.35, icon: "💚" };
  if (s >= 50) return { label: "Steady",    color: "#fde047", mult: 0.75, icon: "💛" };
  if (s >= 25) return { label: "Uncertain", color: "#fb923c", mult: 1.15, icon: "🧡" };
  return              { label: "Wary",      color: "#f87171", mult: 1.50, icon: "❤️‍🩹" };
}

export function adjustCompanionLoyalty(comp, delta) {
  if (!comp) return 50;
  ensureCompanionFields(comp);
  comp.loyalty = Math.max(0, Math.min(100, Math.round(comp.loyalty + (Number(delta) || 0))));
  return comp.loyalty;
}

export function getCompanionGearTier(comp) {
  if (!comp || !Array.isArray(comp.loadout)) return 0;
  let best = 0;
  for (const item of comp.loadout) {
    const m = String(item || "").match(/\+(\d+)/);
    if (m) best = Math.max(best, Number(m[1]) || 0);
  }
  return best;
}

export function getCompanionLeaveChance(comp, baseChance = 0.03) {
  if (!comp) return baseChance;
  ensureCompanionFields(comp);
  const meta = getLoyaltyMeta(comp.loyalty);
  const lvlMult = Math.max(0.25, 1 - (comp.level - 1) * 0.15);
  const gearMult = Math.max(0.50, 1 - getCompanionGearTier(comp) * 0.10);
  const stallMult = getStoryStallMeta(store.chapterGate).leaveMult;
  return Math.min(0.45, Math.max(0.0005, baseChance * meta.mult * lvlMult * gearMult * stallMult));
}

export function getCompanionXpThreshold(level) {
  const lv = Math.max(1, Math.min(9, Number(level) || 1));
  const heroNeed = (typeof XP_THRESHOLDS !== "undefined" && XP_THRESHOLDS[lv]) ? XP_THRESHOLDS[lv] : (lv * 1000);
  return Math.max(250, Math.round(heroNeed * 0.75));
}

export function awardCompanionXP(heroXpAmount, reason = "") {
  const c = store.character;
  const list = c?.companions;
  const amt = Math.max(0, Math.round((Number(heroXpAmount) || 0) * 0.75));
  if (!c || !Array.isArray(list) || list.length === 0 || amt <= 0) return [];

  const heroLv = Math.max(1, Number(c.level) || 1);
  const isBattle = /defeat|battle|slay|kill|skirmish|ambush|boss/i.test(String(reason || ""));
  const isContract = /contract|charter|bounty|quest/i.test(String(reason || ""));
  const loyaltyGain = isContract ? 3 : (isBattle ? 2 : 1);
  const leveled = [];

  for (const comp of list) {
    if (!comp || comp.hp <= 0 || comp.pendingRevival) continue;
    ensureCompanionFields(comp);
    comp.xp += amt;
    adjustCompanionLoyalty(comp, loyaltyGain);

    let gainedLevels = 0;
    while (comp.level < heroLv && comp.level < 10 && comp.xp >= getCompanionXpThreshold(comp.level)) {
      comp.level += 1;
      gainedLevels += 1;
      comp.maxHp = (comp.maxHp || 10) + 2;
      comp.hp = Math.min(comp.maxHp, (comp.hp || comp.maxHp) + 2);
      if (comp.level % 2 === 0) comp.atk = (comp.atk || 2) + 1;
      else comp.dmg = (comp.dmg || 3) + 1;
      adjustCompanionLoyalty(comp, 10);
    }
    // Cap banked XP at current threshold if waiting on hero level
    const nextCap = getCompanionXpThreshold(comp.level);
    if (comp.level >= heroLv && comp.xp > nextCap) comp.xp = nextCap;

    if (gainedLevels > 0) {
      leveled.push({ name: comp.name, level: comp.level, loyalty: comp.loyalty });
    }
  }

  if (leveled.length > 0 && typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("elderwild-comp-levelup", { detail: { leveled } }));
  }
  return leveled;
}

const COMP_GEAR_POOLS = {
  melee:   [
    { slot: "weapon", stat: "dmg", names: ["Tempered Shortsword", "Frontier Broadsword", "Steel War-Axe", "Runed Longsword"] },
    { slot: "armor",  stat: "hp",  names: ["Riveted Brigandine", "Oak-Banded Shield", "Reinforced Mail", "Knight's Hauberk"] },
    { slot: "weapon", stat: "atk", names: ["Balanced Mace", "Weighted Warhammer", "Honed Gladius", "Masterwork Blade"] }
  ],
  archer:  [
    { slot: "weapon", stat: "atk", names: ["Yew Hunting Bow", "Recurve Longbow", "Ash Warbow", "Heartwood Bow"] },
    { slot: "weapon", stat: "dmg", names: ["Bodkin Quiver", "Broadhead Arrows", "Steel-Tipped Bolts", "Fletched War-Arrows"] },
    { slot: "armor",  stat: "hp",  names: ["Ranger's Leathers", "Boiled Hide Jerkin", "Scout's Mantle", "Warden's Coat"] }
  ],
  healer:  [
    { slot: "weapon", stat: "atk", names: ["Carved Ash Staff", "Silvered Censer", "Sanctified Rod", "Elderwood Crosier"] },
    { slot: "armor",  stat: "hp",  names: ["Blessed Vestments", "Ward-Woven Robes", "Acolyte's Mantle", "Sanctuary Cloak"] },
    { slot: "weapon", stat: "dmg", names: ["Sun-Etched Talisman", "Iron Prayer-Mace", "Chalice Focus", "Dawnstone Relic"] }
  ],
  stalker: [
    { slot: "weapon", stat: "atk", names: ["Honed Stiletto", "Balanced Kris", "Twin Steel Dirks", "Shadowsteel Blade"] },
    { slot: "weapon", stat: "dmg", names: ["Serrated Kukri", "Wicked Shortblade", "Venom-Grooved Dagger", "Nightedge Dirk"] },
    { slot: "armor",  stat: "hp",  names: ["Shadow-Stitched Cloak", "Supple Leather Vest", "Soft-Soled Gambeson", "Duskweave Coat"] }
  ]
};

export function tryCompanionSearchGearUpgrade() {
  const c = store.character;
  const list = (c?.companions || []).filter((x) => x && x.hp > 0 && !x.pendingRevival);
  if (!c || list.length === 0) return null;

  const heroLv = Math.max(1, Number(c.level) || 1);
  const comp = list[Math.floor(Math.random() * list.length)];
  ensureCompanionFields(comp);

  const curBest = getCompanionGearTier(comp);
  const nextTier = curBest + 1;
  if (nextTier > heroLv) return null;

  const roleKey = String(comp.role || "melee").toLowerCase();
  const pool = COMP_GEAR_POOLS[roleKey] || COMP_GEAR_POOLS.melee;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  const baseName = pick.names[Math.min(pick.names.length - 1, nextTier - 1)];
  const statTag = pick.stat === "hp" ? `+${nextTier * 2} HP` : `+${nextTier} ${pick.stat.toUpperCase()}`;
  const fullItem = `${baseName} [${statTag}]`;

  // Replace an older lower-tier piece if loadout already has 3+ items, else push
  if (comp.loadout.length >= 3) {
    const lowIdx = comp.loadout.findIndex((it) => {
      const m = String(it || "").match(/\+(\d+)/);
      return !m || Number(m[1]) < nextTier;
    });
    if (lowIdx >= 0) comp.loadout[lowIdx] = fullItem;
    else comp.loadout.push(fullItem);
  } else {
    comp.loadout.push(fullItem);
  }

  let statMsg = "";
  if (pick.stat === "hp") {
    comp.maxHp = (comp.maxHp || 10) + 2;
    comp.hp = Math.min(comp.maxHp, (comp.hp || comp.maxHp) + 2);
    statMsg = "+2 Max HP";
  } else if (pick.stat === "atk") {
    comp.atk = (comp.atk || 2) + 1;
    statMsg = "+1 ATK";
  } else {
    comp.dmg = (comp.dmg || 3) + 1;
    statMsg = "+1 DMG";
  }
  adjustCompanionLoyalty(comp, 8);
  saveState();
  return { compName: comp.name, item: fullItem, statMsg, tier: nextTier, loyalty: comp.loyalty };
}

// ============================================================================
// Practice-by-Doing Lockpicking Skill (Ranks 0-5)
// ============================================================================
export const LOCKPICK_TITLES = ["Untrained", "Apprentice", "Journeyman", "Adept", "Expert", "Master"];
export const LOCKPICK_THRESHOLDS = [3, 5, 8, 12, 16]; // Picks needed for Ranks 1..5

export function ensureLockpickSkill(c = store.character) {
  if (!c) return { rank: 0, xp: 0 };
  if (!c.skills || typeof c.skills !== "object") c.skills = {};
  if (!c.skills.lockpicking || typeof c.skills.lockpicking !== "object") {
    c.skills.lockpicking = { rank: 0, xp: 0 };
  }
  const lp = c.skills.lockpicking;
  lp.rank = Math.max(0, Math.min(5, Math.floor(Number(lp.rank) || 0)));
  lp.xp = Math.max(0, Math.floor(Number(lp.xp) || 0));
  return lp;
}

export function getLockpickInfo(c = store.character) {
  const lp = ensureLockpickSkill(c);
  const isMax = lp.rank >= 5;
  const nextXp = isMax ? 0 : LOCKPICK_THRESHOLDS[lp.rank];
  return {
    rank: lp.rank,
    title: LOCKPICK_TITLES[lp.rank] || "Master",
    xp: lp.xp,
    nextXp,
    bonus: lp.rank * 2,
    isMax,
    pct: isMax ? 100 : Math.min(100, Math.round((lp.xp / Math.max(1, nextXp)) * 100))
  };
}

export function grantLockpickPractice(amount = 1, c = store.character) {
  if (!c) return { rankedUp: false, info: getLockpickInfo(c) };
  const lp = ensureLockpickSkill(c);
  const add = Math.max(1, Math.floor(Number(amount) || 1));
  let rankedUp = false;
  if (lp.rank < 5) {
    lp.xp += add;
    while (lp.rank < 5 && lp.xp >= LOCKPICK_THRESHOLDS[lp.rank]) {
      lp.xp -= LOCKPICK_THRESHOLDS[lp.rank];
      lp.rank += 1;
      rankedUp = true;
    }
    if (lp.rank >= 5) lp.xp = 0;
  }
  saveState();
  return { rankedUp, info: getLockpickInfo(c) };
}

// === BEGIN WAND SKILL & SPELLBOOK ===
export const WAND_XP_PER_SPELL = 250;

export const SPELL_DEFS = [
  // Offensive
  { id: "fire_ball",      name: "Fire Ball",      cat: "offense", icon: "🔥", target: "enemy", concentration: false, starter: true,
    desc: "Ranged attack dealing max single-target fire damage." },
  { id: "snow_ball",      name: "Snow Ball",      cat: "offense", icon: "❄️", target: "enemy", concentration: false, starter: false,
    desc: "0 damage; freezes target enemy so they skip their next turn." },
  { id: "lightning_ball", name: "Lightning Ball", cat: "offense", icon: "⚡", target: "enemy", concentration: false, starter: false,
    desc: "Ranged lightning strike that arcs to 1 adjacent enemy." },
  { id: "poison_gas",     name: "Poison Gas",     cat: "offense", icon: "☠️", target: "enemy", concentration: false, starter: false,
    desc: "Inflicts moderate poison damage over 2 rounds." },
  { id: "fear",           name: "Fear",           cat: "offense", icon: "😱", target: "enemy", concentration: false, starter: false,
    desc: "Drives target 1 hex away and causes them to skip 1 turn." },
  // Defensive / Hex Hazards (2-round Concentration)
  { id: "brick_wall",     name: "Brick Wall",     cat: "hex",     icon: "🧱", target: "hex",   concentration: true,  starter: false,
    desc: "Makes a hex impassable for 2 rounds (Concentration)." },
  { id: "gas_cloud",      name: "Gas Cloud",      cat: "hex",     icon: "🌫️", target: "hex",   concentration: true,  starter: false,
    desc: "Immediate moderate poison damage to anyone entering hex for 2 rounds (Concentration)." },
  { id: "lava",           name: "Lava",           cat: "hex",     icon: "🌋", target: "hex",   concentration: true,  starter: false,
    desc: "Fire damage to anyone entering hex for 2 rounds (Concentration)." },
  { id: "ice_sheet",      name: "Ice Sheet",      cat: "hex",     icon: "🧊", target: "hex",   concentration: true,  starter: false,
    desc: "Freeze damage to anyone entering hex for 2 rounds (Concentration)." },
  // Support / Healing
  { id: "heal",           name: "Heal",           cat: "support", icon: "💚", target: "ally",  concentration: false, starter: true,
    desc: "Restores HP to you or a companion." },
  { id: "ward",           name: "Ward",           cat: "support", icon: "🛡️", target: "ally",  concentration: false, starter: false,
    desc: "Restores armor soak / damage sink for you or a companion." },
  { id: "antidote",       name: "Antidote",       cat: "support", icon: "✨", target: "ally",  concentration: false, starter: false,
    desc: "Clears Poison, Fear, and Frozen/Chill from a party member." },
];

export const SPELL_BY_ID = Object.fromEntries(SPELL_DEFS.map((s) => [s.id, s]));

export function hasWandEquipped(charObj = store.character) {
  const sl = charObj?.slots;
  if (!sl) return false;
  return /\bwand\b/i.test(String(sl.rightHand || "")) || /\bwand\b/i.test(String(sl.leftHand || ""));
}

export function ensureSpellbook(charObj = store.character) {
  if (!charObj) return { xp: 0, learned: ["fire_ball", "heal"], prepared: ["fire_ball", "heal", "", ""] };
  if (!charObj.wandSkill || typeof charObj.wandSkill !== "object") {
    charObj.wandSkill = { xp: 0, learned: ["fire_ball", "heal"], prepared: ["fire_ball", "heal", "", ""] };
  }
  const ws = charObj.wandSkill;
  ws.xp = Math.max(0, Math.floor(Number(ws.xp) || 0));
  if (!Array.isArray(ws.learned)) ws.learned = ["fire_ball", "heal"];
  for (const sid of ["fire_ball", "heal"]) {
    if (!ws.learned.includes(sid)) ws.learned.unshift(sid);
  }
  ws.learned = [...new Set(ws.learned.filter((id) => Boolean(SPELL_BY_ID[id])))];
  if (!Array.isArray(ws.prepared)) ws.prepared = ["fire_ball", "heal", "", ""];
  while (ws.prepared.length < 4) ws.prepared.push("");
  ws.prepared = ws.prepared.slice(0, 4).map((id) => (id && ws.learned.includes(id) ? id : ""));
  return ws;
}

export function getWandSkillInfo(charObj = store.character) {
  const ws = ensureSpellbook(charObj);
  const starterCount = 2;
  const maxSpells = SPELL_DEFS.length;
  const unlocksEarned = Math.floor(ws.xp / WAND_XP_PER_SPELL);
  const totalAllowed = Math.min(maxSpells, starterCount + unlocksEarned);
  const unlocksAvailable = Math.max(0, totalAllowed - ws.learned.length);
  const allLearned = ws.learned.length >= maxSpells;
  const nextThreshold = allLearned ? ws.xp : (unlocksEarned + 1) * WAND_XP_PER_SPELL;
  const prevThreshold = unlocksEarned * WAND_XP_PER_SPELL;
  const pct = allLearned ? 100 : Math.min(100, Math.max(0, ((ws.xp - prevThreshold) / WAND_XP_PER_SPELL) * 100));
  return {
    xp: ws.xp,
    learned: ws.learned,
    prepared: ws.prepared,
    unlocksEarned,
    unlocksAvailable,
    allLearned,
    nextThreshold,
    xpIntoLevel: ws.xp - prevThreshold,
    pct,
  };
}

export function learnWandSpell(spellId, charObj = store.character) {
  if (!charObj || !SPELL_BY_ID[spellId]) return false;
  const info = getWandSkillInfo(charObj);
  if (info.unlocksAvailable <= 0) return false;
  if (info.learned.includes(spellId)) return false;
  const ws = ensureSpellbook(charObj);
  ws.learned.push(spellId);
  const openIdx = ws.prepared.findIndex((x) => !x);
  if (openIdx !== -1) ws.prepared[openIdx] = spellId;
  saveState();
  return true;
}

export function setPreparedSpell(slotIdx, spellId, charObj = store.character) {
  if (!charObj) return false;
  const idx = Number(slotIdx);
  if (!Number.isInteger(idx) || idx < 0 || idx > 3) return false;
  const ws = ensureSpellbook(charObj);
  if (!spellId) {
    ws.prepared[idx] = "";
    saveState();
    return true;
  }
  if (!ws.learned.includes(spellId)) return false;
  const existingIdx = ws.prepared.indexOf(spellId);
  if (existingIdx !== -1 && existingIdx !== idx) {
    ws.prepared[existingIdx] = ws.prepared[idx] || "";
  }
  ws.prepared[idx] = spellId;
  saveState();
  return true;
}
// === END WAND SKILL & SPELLBOOK ===

