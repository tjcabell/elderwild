// ============================================================================
// Bramwell the Old Warden — Retro CRPG Chronicler, Guide, Rumors & Live DM
// ============================================================================
import {
  store, saveState, getSettings, GUIDE_SEEN_KEY, getCopper, getStoryStallMeta
} from "./state.js";
import { viewState, axialDist, compassBearing as owCompassBearing } from "./world.js";
import { speakDM, stopDMVoice, preloadDMVoice, isVoiceMuted } from "./audio.js";

export const GUIDE_NAME = "Bramwell the Old Warden";
export const GUIDE_SHORT_NAME = "Bramwell";
export const GUIDE_TITLE = "Keeper of the Frontier Chronicles";
const GUIDE_PORTRAIT = "/static/img/dm_alden.jpeg";

// Calm default pacing profiles (can be tuned in Settings)
export const GUIDE_PACING = {
  off:        { autoPop: false, badgeOnly: false, minMs: Infinity, minSteps: Infinity },
  badge:      { autoPop: false, badgeOnly: true,  minMs: 180_000,  minSteps: 12 },
  rare:       { autoPop: true,  badgeOnly: false, minMs: 300_000,  minSteps: 18 },
  occasional: { autoPop: true,  badgeOnly: false, minMs: 180_000,  minSteps: 12 }
};

const MAX_SEEN_KEYS = 120;

const guideState = {
  open: false,
  askOpen: false,
  busy: false,
  lastPopupAt: 0,
  stepsSincePopup: 0,
  lastPosKey: "",
  seenKeys: new Set(),
  seenLoaded: false,
  lastShownKey: "",
  currentCard: null,
  unread: false
};

function _loadSeenKeys() {
  if (guideState.seenLoaded) return;
  guideState.seenLoaded = true;
  try {
    const raw = localStorage.getItem(GUIDE_SEEN_KEY);
    if (!raw) return;
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      guideState.seenKeys = new Set(arr.filter((k) => typeof k === "string" && k).slice(-MAX_SEEN_KEYS));
    }
  } catch (_) {}
}

function _persistSeenKeys() {
  try {
    const arr = Array.from(guideState.seenKeys).slice(-MAX_SEEN_KEYS);
    guideState.seenKeys = new Set(arr);
    localStorage.setItem(GUIDE_SEEN_KEY, JSON.stringify(arr));
  } catch (_) {}
}

function _markSeen(key) {
  if (!key) return;
  _loadSeenKeys();
  guideState.seenKeys.add(key);
  guideState.lastShownKey = key;
  _persistSeenKeys();
}

export function resetGuideHistory() {
  guideState.seenKeys = new Set();
  guideState.seenLoaded = true;
  guideState.lastShownKey = "";
  guideState.lastPopupAt = 0;
  guideState.stepsSincePopup = 0;
  guideState.currentCard = null;
  guideState.unread = false;
  try { localStorage.removeItem(GUIDE_SEEN_KEY); } catch (_) {}
}

// ============================================================================
// TTS-Clean Speech Helpers
// ============================================================================
const BEARING_WORDS = {
  E: "east",
  SE: "southeast",
  SW: "southwest",
  W: "west",
  NW: "northwest",
  NE: "northeast",
  N: "north",
  S: "south",
  HERE: "right here"
};

export function spokenBearing(dir) {
  const key = String(dir || "").trim().toUpperCase();
  return BEARING_WORDS[key] || String(dir || "ahead").toLowerCase();
}

export function spokenMiles(hexes) {
  const h = Math.max(0, Math.round(Number(hexes) || 0));
  if (h <= 0) return "right here";
  if (h === 1) return "a quarter mile";
  if (h === 2) return "half a mile";
  if (h === 3) return "three quarters of a mile";
  if (h === 4) return "one mile";
  if (h % 4 === 0) return `${h / 4} miles`;
  if (h % 4 === 2) return `${Math.floor(h / 4)} and a half miles`;
  const approx = Math.max(1, Math.round(h * 0.25));
  return approx === 1 ? "about one mile" : `about ${approx} miles`;
}

export function sanitizeForSpeech(text) {
  return String(text || "")
    .replace(/\bCh\.\s*(\d+)/gi, "Chapter $1")
    .replace(/\bLv\.?\s*(\d+)/gi, "Level $1")
    .replace(/(\d+(?:\.\d+)?)\s*mi\.?\b/gi, "$1 miles")
    .replace(/\bHP\b/g, "health")
    .replace(/\bGP\b/g, "gold")
    .replace(/\bATK\b/g, "attack")
    .replace(/\bDEF\b/g, "defense")
    .replace(/\bDMG\b/g, "damage")
    .replace(/\bXP\b/g, "experience")
    .replace(/\bDC\b/g, "difficulty")
    .replace(/\bHUD\b/g, "top bar")
    .replace(/\bNPCs\b/g, "townsfolk")
    .replace(/\bNPC\b/g, "villager")
    .replace(/\bSTR\b/g, "Strength")
    .replace(/\bDEX\b/g, "Dexterity")
    .replace(/\bCON\b/g, "Constitution")
    .replace(/\bINT\b/g, "Intelligence")
    .replace(/\bWIS\b/g, "Wisdom")
    .replace(/\bCHA\b/g, "Charisma")
    .replace(/\bNE\b/g, "northeast")
    .replace(/\bNW\b/g, "northwest")
    .replace(/\bSE\b/g, "southeast")
    .replace(/\bSW\b/g, "southwest")
    .replace(/\+(\d+)\b/g, "plus $1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

// ============================================================================
// Lore & Context-Aware Tip Pools (Crafted for Clean, Natural Speech)
// ============================================================================
export const GUIDE_LORE_POOL = [
  {
    key: "lore_wardens_cairns",
    topic: "lore",
    tag: "📜 Frontier Lore",
    title: "The Old Frontier Markers",
    text: "Before the border roads fell quiet, the Wardens raised stone cairns at every crossroads. Even where old hamlets have crumbled, those markers still point toward forgotten vaults."
  },
  {
    key: "lore_treasure_maps",
    topic: "lore",
    tag: "📜 Frontier Lore",
    title: "Charts and Treasure Maps",
    text: "Hidden vaults rarely show themselves by chance. Read any Treasure Map from your Loadout to mark a buried hoard on the map, or buy a Cartographer Chart at an Elder Hall to reveal distant landmarks."
  },
  {
    key: "lore_companions_road",
    topic: "lore",
    tag: "📜 Frontier Lore",
    title: "Companions of the Road",
    text: "Sellswords walk for coin at first, traveler. Fight beside them, keep their upkeep paid, and keep moving through the chapters. Rising loyalty turns hired blades into steadfast friends."
  },
  {
    key: "lore_underworld",
    topic: "lore",
    tag: "📜 Frontier Lore",
    title: "What Sleeps Beneath",
    text: "Every cave, watchtower, and sunken crypt holds more than bones. Carry a Torch to push back dungeon gloom, search corners for hidden stashes, and pack healing salves before descending deeper."
  },
  {
    key: "lore_sea_monsters",
    topic: "lore",
    tag: "📜 Frontier Lore",
    title: "Perils of Deep Water",
    text: "Bandits and beasts refuse to chase you past the shoreline, yet the lakes and open seas are hardly peaceful. Sea serpents and kraken spawn prowl deep currents, waiting for careless sailors."
  },
  {
    key: "lore_crowns",
    topic: "lore",
    tag: "📜 Frontier Lore",
    title: "The Shifting Frontier",
    text: "Lords hold the stone keeps while raiders stalk the wild roads between them. Clearing tavern bounties, Elder Hall charters, and chapter trials is how a wanderer earns renown and coin."
  }
];

function _hasWand(c) {
  const sl = c?.slots || {};
  return /\bwand\b/i.test(`${sl.rightHand || ""} ${sl.leftHand || ""}`) || c?.class === "Arcanist";
}

function _hasRanged(c) {
  const sl = c?.slots || {};
  return /\b(bow|shortbow|longbow|crossbow|sling|javelin)\b/i.test(`${sl.rightHand || ""} ${sl.leftHand || ""}`) && !_hasWand(c);
}

export const GUIDE_TIP_POOL = [
  {
    key: "tip_high_ground",
    topic: "tips",
    tag: "🧭 Survival Tip",
    title: "Terrain Wins Fights",
    text: "Claim elevated ground in battle whenever you can. High ground grants two extra attack, extends bow and sling range by one hex, and cover adds two extra defense."
  },
  {
    key: "tip_wand_magic",
    topic: "tips",
    tag: "🧭 Survival Tip",
    title: "Wands and Prepared Spells",
    when: (c) => _hasWand(c),
    text: "With a wand in hand, clicking an enemy casts your first prepared spell automatically. Press number keys one through four to switch spells, and click any open nearby hex when you need to move. Remember that casting forfeits armor soak."
  },
  {
    key: "tip_ranged_archery",
    topic: "tips",
    tag: "🧭 Survival Tip",
    title: "Keep Your Distance",
    when: (c) => _hasRanged(c),
    text: "Ranged weapons shine from high ground, where you gain an extra hex of reach and two extra attack. Step behind cover whenever foes close the gap."
  },
  {
    key: "tip_melee_weapons",
    topic: "tips",
    tag: "🧭 Survival Tip",
    title: "Steel and Stance",
    when: (c) => !_hasWand(c) && !_hasRanged(c),
    text: "Dual wielding two light weapons adds two to your attack, while heavy two-handed steel strikes for two extra damage. If you carry a shield, it bolsters your armor soak against every blow."
  },
  {
    key: "tip_home_base",
    topic: "tips",
    tag: "🧭 Survival Tip",
    title: "Claim a Home Settlement",
    when: () => !store.homeBase,
    text: "You can found a free Home Settlement on any open wild land hex. It gives you a safe full rest with zero ambush risk, a chest for excess gear, and upgrades later for a coin strongbox and companion lodge."
  },
  {
    key: "tip_home_relocate",
    topic: "tips",
    tag: "🧭 Survival Tip",
    title: "Moving Your Settlement",
    when: () => Boolean(store.homeBase && !store.homeBase.packed),
    text: "Your Home Settlement stays pinned to the compass so you can always walk back to it. If you ever want to move it to a new region, visit it in person with fifteen gold to hire a wagon train."
  },
  {
    key: "tip_camp_crafting",
    topic: "tips",
    tag: "🧭 Survival Tip",
    title: "Make Use of Wild Spoils",
    text: "Pelts, venom sacs, and prime haunches are worth more than shop coin. Open the Craft tab at camp to make Venom Coating, Bearskin Wrap, Tallow Oil, or stronger healing draughts. A Home Settlement bench crafts straight from your chest."
  },
  {
    key: "tip_companion_revival",
    topic: "tips",
    tag: "🧭 Survival Tip",
    title: "Saving Fallen Allies",
    when: (c) => Array.isArray(c?.companions) && c.companions.length > 0,
    text: "When a companion drops in battle, the fight pauses so you can roll their revival save right away. Twelve or higher stabilizes them at one health, and a natural twenty restores half their strength."
  },
  {
    key: "tip_companion_upkeep",
    topic: "tips",
    tag: "🧭 Survival Tip",
    title: "Keeping Allies Steadfast",
    when: (c) => Array.isArray(c?.companions) && c.companions.length > 0,
    text: "Keep moving toward your current chapter goals so companions do not grow restless and leave. Once your Home Settlement reaches tier two, you can station spare allies in the lodge with zero upkeep."
  },
  {
    key: "tip_search",
    topic: "tips",
    tag: "🧭 Survival Tip",
    title: "Search After Victory",
    text: "Take a moment to search cleared battlefields before leaving. Careful looting turns up extra coin, field supplies, and occasional gear upgrades for your companions."
  },
  {
    key: "tip_tavern_hire",
    topic: "tips",
    tag: "🧭 Survival Tip",
    title: "Strength in Numbers",
    text: "Visit Taverns, Mercenary Guildhalls, or Castle Chanceries to hire allies. Your party grows with your experience, allowing one companion at level one and up to three by level three."
  },
  {
    key: "tip_lockpicking",
    topic: "tips",
    tag: "🧭 Survival Tip",
    title: "Locks and Tallow Oil",
    text: "Locked dungeon stashes rely on your Dexterity and lockpicking practice instead of disposable keys. Applying Tallow Oil from your Loadout adds two to your next attempt or frees a jammed lock."
  },
  {
    key: "tip_sailing_waters",
    topic: "tips",
    tag: "🧭 Survival Tip",
    title: "Shoreline Tactics",
    text: "Wandering raiders on land cannot follow you onto lakes or coastal waters. If a sea serpent gives chase while you sail, steer onto dry ground to break their pursuit."
  },
  {
    key: "tip_weather_tactics",
    topic: "tips",
    tag: "🧭 Survival Tip",
    title: "Reading the Weather",
    text: "Weather shapes every open air march and battle. Rain empowers lightning and weakens fire and bows, snow strengthens frost magic and slows off road travel, and fog shrinks sight while helping you slip past foes. Caves stay sheltered, and roads or a Watchman Cloak ease the road."
  },
  {
    key: "tip_settings_controls",
    topic: "tips",
    tag: "🧭 Survival Tip",
    title: "Tailor Your Journey",
    text: "Open Settings anytime from the gear button in the top bar. You can adjust text size, balance music and sound effects separately, switch to alternating movement keys, or choose what I speak about."
  }
];

function stripEngineTags(text) {
  return String(text || "")
    .replace(/\[(?:CHOICE|LOOT|COIN|COINS|GOLD|ATLAS|CRISIS|LEDGER|DEBT_QUEST|DEBT_PAID|WARD|HEAL|DAMAGE|COMPANION_JOIN|COMPANION_LEAVE|BATTLE_START|BATTLE_RESULT|ASK_LEAD|RECRUIT_ATTEMPT|DETAIL_INTERACT|HEX_MOVE)[^\]]*\]/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function getSmartAlertBeat(c) {
  if (!c) return null;
  const pack = Array.isArray(c.slots?.backpack) ? c.slots.backpack : [];
  const usedPack = pack.filter((s) => s && String(s).trim()).length;

  if (c.hp > 0 && c.hp <= Math.max(3, Math.floor((c.maxHp || 12) * 0.35))) {
    return {
      key: "alert_low_hp",
      topic: "alerts",
      tag: "⚠️ Field Warning",
      title: "Tend Your Wounds",
      text: "You are badly wounded, friend. Use healing supplies from your Loadout, pitch camp on the road, or rest at a tavern or Home Settlement before the next ambush finds you."
    };
  }

  if (c.poisoned) {
    return {
      key: "alert_poisoned",
      topic: "alerts",
      tag: "⚠️ Field Warning",
      title: "Poison in Your Veins",
      text: "You are poisoned and losing strength. Brew or use an Herbal Poultice or Antidote from camp, or take a full rest at your Home Settlement to clear it."
    };
  }

  if ((Number(c.unspentStatPoints) || 0) > 0 || (Number(c.unspentPerks) || 0) > 0) {
    return {
      key: "alert_unspent_points",
      topic: "alerts",
      tag: "✨ Ready to Grow",
      title: "Unspent Level Rewards",
      text: "You have unspent attribute points or a milestone perk waiting. Open your Character Profile from the menu or your level bar to put them to work."
    };
  }

  const stall = getStoryStallMeta(store.chapterGate);
  if (stall && stall.tier >= 1 && Array.isArray(c.companions) && c.companions.length > 0) {
    return {
      key: `alert_stall_tier_${stall.tier}`,
      topic: "alerts",
      tag: "⚠️ Party Mood",
      title: "Companions Growing Restless",
      text: "Your companions are starting to lose patience while the chapter waits. Press forward on your current chapter objective soon, or station spare allies at a tier two Home Settlement."
    };
  }

  if (usedPack >= 7 && !store.homeBase) {
    return {
      key: "alert_pack_full_no_base",
      topic: "alerts",
      tag: "⚠️ Heavy Pack",
      title: "Time for a Home Base",
      text: "Your backpack is getting crowded. Step onto any open wild land hex and found a free Home Settlement so you can store excess gear safely."
    };
  }

  if (pack.some((s) => /treasure\s*map/i.test(String(s || "")))) {
    return {
      key: "alert_treasure_map_pack",
      topic: "alerts",
      tag: "🧭 Quick Tip",
      title: "Unread Treasure Map",
      text: "You are carrying an unread Treasure Map in your backpack. Open your Loadout and use it to chart a buried hoard right on the overworld."
    };
  }

  if (getCopper() >= 2000 && store.homeBase && !store.homeBase.packed && store.homeBase.tier >= 2) {
    return {
      key: "alert_vault_coin",
      topic: "alerts",
      tag: "⚠️ Heavy Purse",
      title: "Protect Your Gold",
      text: "You are carrying a hefty purse across dangerous roads. Stop by your Home Settlement and lock spare gold inside the Coin Strongbox so it stays safe if you fall."
    };
  }

  return null;
}

function getChapterBeat() {
  const gate = store.chapterGate;
  if (!gate || typeof gate !== "object") return null;
  const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
  const stage = gate.stage || gate.status || "checklist";
  const isTurnIn = stage === "ready_to_turn_in" || stage === "bypassed";
  const isReportNpc = stage === "report_to_npc";
  const hasTarget = typeof gate.targetQ === "number" && typeof gate.targetR === "number";

  if (isTurnIn) {
    const dest = { q: gate.turnInQ ?? 0, r: gate.turnInR ?? 0 };
    const dist = axialDist(pos, dest);
    const dir = spokenBearing(owCompassBearing(pos, dest));
    const name = gate.turnInNpc ? `${gate.turnInNpc} in Aldervale` : "Aldervale";
    return {
      key: `chap_turnin_${gate.chapter || 1}`,
      topic: "story",
      tag: "📖 Main Plot",
      title: `Report Back: Chapter ${gate.chapter || 1}`,
      text: dist === 0
        ? `You have done what was asked, traveler. Speak to ${gate.turnInNpc || "your contact"} here to complete the chapter.`
        : `Your task is complete. Travel ${spokenMiles(dist)} ${dir} back to ${name} to report in and unlock the next chapter.`,
      trackTarget: { id: `chap_turnin_${dest.q}_${dest.r}`, name: "Aldervale", q: dest.q, r: dest.r }
    };
  }

  if (isReportNpc) {
    const dest = { q: gate.turnInQ ?? 0, r: gate.turnInR ?? 0 };
    const dist = axialDist(pos, dest);
    const dir = spokenBearing(owCompassBearing(pos, dest));
    const npc = gate.contactNpc || "your chapter contact";
    return {
      key: `chap_report_${gate.chapter || 1}`,
      topic: "story",
      tag: "📖 Main Plot",
      title: `Seek ${npc}`,
      text: dist === 0
        ? `Your Chapter ${gate.chapter || 1} tasks are finished. Speak with ${npc} here to uncover ${gate.lairName || "the boss lair"}.`
        : `Your Chapter ${gate.chapter || 1} tasks are finished. Head ${spokenMiles(dist)} ${dir} back to Aldervale and speak with ${npc} to learn where ${gate.lairName || "the boss lair"} lies.`,
      trackTarget: { id: `chap_report_${dest.q}_${dest.r}`, name: "Aldervale", q: dest.q, r: dest.r }
    };
  }

  if (hasTarget) {
    const dest = { q: gate.targetQ, r: gate.targetR };
    const dist = axialDist(pos, dest);
    const dir = spokenBearing(owCompassBearing(pos, dest));
    const name = gate.lairName || gate.targetName || "your chapter objective";
    return {
      key: `chap_obj_${gate.chapter || 1}_${dest.q}_${dest.r}`,
      topic: "story",
      tag: "📖 Main Plot",
      title: `Next Step: ${name}`,
      text: dist === 0
        ? `You stand at ${name}. Step inside, steady your party, and defeat ${gate.bossName || "the foe waiting within"}.`
        : `The main trail leads ${spokenMiles(dist)} ${dir} to ${name}. Track it on your compass and prepare your party before stepping inside.`,
      trackTarget: { id: `chap_obj_${dest.q}_${dest.r}`, name, q: dest.q, r: dest.r }
    };
  }

  if (stage === "checklist" && Array.isArray(gate.checklist)) {
    const remaining = gate.checklist.filter((item) => item && !item.done);
    if (remaining.length) {
      const doneCount = gate.checklist.length - remaining.length;
      const nextTask = remaining[0];
      const curProg = Number(nextTask.progress) || 0;
      const tgtProg = Math.max(1, Number(nextTask.target) || 1);
      const taskLabel = sanitizeForSpeech(nextTask.label || "complete the next objective");
      return {
        key: `chap_check_${gate.chapter || 1}_${doneCount}`,
        topic: "story",
        tag: "📖 Main Plot",
        title: `Chapter ${gate.chapter || 1}: ${gate.title || "Frontier Trials"}`,
        text: `You have finished ${doneCount} of ${gate.checklist.length} tasks for Chapter ${gate.chapter || 1}. Next up: ${taskLabel}, with ${curProg} of ${tgtProg} done. Check the chapter button in the top bar anytime.`
      };
    }
  }
  return null;
}

function findBestRumorTarget() {
  const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
  const leads = Array.isArray(store.leads) ? store.leads : [];
  const untracked = leads.find((l) => l && typeof l === "object" && !l.tracked && l.status !== "done" && typeof l.targetQ === "number");
  if (untracked) {
    const dist = axialDist(pos, { q: untracked.targetQ, r: untracked.targetR });
    const dir = spokenBearing(owCompassBearing(pos, { q: untracked.targetQ, r: untracked.targetR }));
    const lbl = sanitizeForSpeech(untracked.targetName || untracked.text || "an untracked lead");
    return {
      key: `rumor_${untracked.targetQ}_${untracked.targetR}`,
      topic: "rumors",
      kind: "lead",
      id: untracked.id,
      name: untracked.targetName || untracked.text || "an untracked lead",
      q: untracked.targetQ,
      r: untracked.targetR,
      text: `Word along the road points ${spokenMiles(dist)} ${dir} toward ${lbl}. Track it on your compass when you are ready to follow that trail.`
    };
  }
  const nodes = Object.values(store.atlasState?.nodes || {});
  const interesting = nodes
    .filter((n) => n && typeof n.q === "number" && typeof n.r === "number" && (n.q !== pos.q || n.r !== pos.r))
    .filter((n) => n.kind !== "home_base")
    .filter((n) => /ruin|delve|crypt|barrow|castle|keep|tower|cave|shrine|fort/i.test(`${n.kind || ""} ${n.name || ""}`))
    .map((n) => ({ ...n, dist: axialDist(pos, n), dir: spokenBearing(owCompassBearing(pos, n)) }))
    .sort((a, b) => a.dist - b.dist);

  const pick = interesting.find((n) => !guideState.seenKeys.has(`rumor_${n.q}_${n.r}`)) || interesting[0];
  if (pick) {
    return {
      key: `rumor_${pick.q}_${pick.r}`,
      topic: "rumors",
      kind: "node",
      id: `guide_rumor_${pick.q}_${pick.r}`,
      name: pick.name || "a forgotten site",
      q: pick.q,
      r: pick.r,
      text: `Travelers whisper of movement near ${pick.name || "an old ruin"}, ${spokenMiles(pick.dist)} ${pick.dir}. Mark it on your map if you seek coin, lore, or a thread of the wider tale.`
    };
  }
  return null;
}

function getEligiblePool(topics) {
  const c = store.character;
  const out = [];
  if (topics.tips) {
    for (const item of GUIDE_TIP_POOL) {
      if (typeof item.when === "function" && !item.when(c)) continue;
      out.push(item);
    }
  }
  if (topics.lore) {
    for (const item of GUIDE_LORE_POOL) out.push(item);
  }
  return out;
}

export function pickNextGuideBeat(force = false, { consume = true } = {}) {
  const c = store.character;
  if (!c) return null;
  _loadSeenKeys();

  const settings = getSettings();
  const topics = settings.guideTopics || { tips: true, lore: true, story: true, rumors: true, alerts: true };
  const record = (key) => { if (consume && key) _markSeen(key); };

  // 1. Opening orientation (once ever, only if story is enabled)
  if (topics.story && !guideState.seenKeys.has("intro_plot")) {
    record("intro_plot");
    const chap = getChapterBeat();
    if (chap) {
      record(chap.key);
      return {
        key: chap.key,
        topic: "story",
        tag: "📖 Story Guidance",
        title: `Well Met, ${c.name || "Traveler"}`,
        text: `I am ${GUIDE_SHORT_NAME}. ${chap.text}`,
        trackTarget: chap.trackTarget
      };
    }
    const starterVillage = store.atlasState?.nodes?.starter_village;
    const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
    if (starterVillage) {
      const dist = axialDist(pos, starterVillage);
      const dir = spokenBearing(owCompassBearing(pos, starterVillage));
      return {
        key: "intro_plot",
        topic: "story",
        tag: "📖 Story Guidance",
        title: `Well Met, ${c.name || "Traveler"}`,
        text: `I am ${GUIDE_SHORT_NAME}. Aldervale rests right beside you with its tavern and Elder Hall, and ${starterVillage.name} lies ${spokenMiles(dist)} ${dir} down the road. Step into either town for supplies, contracts, and allies, or strike out into the wilds.`,
        trackTarget: { id: starterVillage.id, name: starterVillage.name, q: starterVillage.q, r: starterVillage.r }
      };
    }
    return {
      key: "intro_plot",
      topic: "story",
      tag: "📖 Story Guidance",
      title: `Well Met, ${c.name || "Traveler"}`,
      text: `I am ${GUIDE_SHORT_NAME}. Visit Aldervale's tavern or Elder Hall for contracts and allies, then follow your compass into the wilds. You can adjust how often I speak, and what I share, in Settings.`
    };
  }

  // 2. Context-aware smart alerts
  if (topics.alerts) {
    const alert = getSmartAlertBeat(c);
    if (alert && !guideState.seenKeys.has(alert.key)) {
      record(alert.key);
      return alert;
    }
  }

  // 3. Active chapter beat (story)
  if (topics.story) {
    const chap = getChapterBeat();
    if (chap && (!guideState.seenKeys.has(chap.key) || (force && chap.key !== guideState.lastShownKey && Math.random() < 0.35))) {
      record(chap.key);
      return chap;
    }
  }

  // 4. Actionable rumor if nothing is tracked or requested manually
  if (topics.rumors) {
    const hasTracked = (store.leads || []).some((l) => l && l.tracked) || Boolean(store.compassTarget);
    const rumor = findBestRumorTarget();
    if (rumor && (!guideState.seenKeys.has(rumor.key) && (!hasTracked || force))) {
      record(rumor.key);
      return {
        key: rumor.key,
        topic: "rumors",
        tag: "🗣️ Frontier Rumor",
        title: `Whispers of ${rumor.name}`,
        text: rumor.text,
        trackTarget: rumor
      };
    }
  }

  // 5. Unseen contextual tips & lore
  const pool = getEligiblePool(topics);
  const fresh = pool.filter((item) => !guideState.seenKeys.has(item.key));
  if (fresh.length) {
    const pick = fresh[0];
    record(pick.key);
    return { key: pick.key, topic: pick.topic, tag: pick.tag, title: pick.title, text: pick.text };
  }

  // On manual click, rotate cleanly without repeating the immediately previous line
  if (force) {
    const fallbacks = [...pool];
    if (topics.story) {
      const chap = getChapterBeat();
      if (chap) fallbacks.push(chap);
    }
    if (topics.rumors) {
      const r = findBestRumorTarget();
      if (r) fallbacks.push({ key: r.key, topic: "rumors", tag: "🗣️ Frontier Rumor", title: `Whispers of ${r.name}`, text: r.text, trackTarget: r });
    }
    if (!fallbacks.length) return null;
    const candidates = fallbacks.filter((it) => it.key !== guideState.lastShownKey);
    const chooseFrom = candidates.length ? candidates : fallbacks;
    const pick = chooseFrom[Math.floor(Math.random() * chooseFrom.length)];
    record(pick.key);
    return {
      key: pick.key,
      topic: pick.topic,
      tag: pick.tag,
      title: pick.title,
      text: pick.text,
      trackTarget: pick.trackTarget
    };
  }

  return null;
}

function trackGuideTarget(target) {
  if (!target || typeof target.q !== "number" || typeof target.r !== "number") return;
  if (Array.isArray(store.leads)) {
    store.leads.forEach((l) => { if (l && typeof l === "object") l.tracked = false; });
    const existing = store.leads.find((l) => l && (l.id === target.id || (l.targetQ === target.q && l.targetR === target.r)));
    if (existing) {
      existing.tracked = true;
    } else {
      store.leads.unshift({
        id: target.id || `guide_${target.q}_${target.r}`,
        text: `${GUIDE_SHORT_NAME}'s Lead: ${target.name}`,
        kind: "rumor",
        status: "active",
        tracked: true,
        targetQ: target.q,
        targetR: target.r,
        targetName: target.name
      });
    }
  }
  store.compassTarget = {
    id: target.id || `guide_${target.q}_${target.r}`,
    kind: "rumor",
    text: `🧭 ${target.name}`,
    targetQ: target.q,
    targetR: target.r,
    tracked: true
  };
  saveState();
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("elderwild-alden-track"));
  }
}

function cleanDrawerClutter() {
  if (typeof document === "undefined") return;
  const drawer = document.getElementById("story-drawer");
  if (!drawer) return;
  const inp = drawer.querySelector("#action-input");
  if (inp) {
    const box = inp.closest("form, .action-box, .composer, .input-row, .drawer-input") || inp.parentElement;
    if (box && box !== drawer) box.style.display = "none";
  }
  const elab = drawer.querySelector("#btn-dm-elaborate");
  if (elab) elab.style.display = "none";
  const latest = drawer.querySelector("#latest-exchange");
  if (latest && /DM is thinking/i.test(latest.textContent || "")) {
    latest.innerHTML = "";
  }
}

function ensureGuideDOM() {
  if (typeof document === "undefined") return;
  if (document.getElementById("alden-dock")) return;

  const dock = document.createElement("button");
  dock.id = "alden-dock";
  dock.type = "button";
  dock.className = "alden-dock hidden";
  dock.title = `Consult ${GUIDE_NAME} (Plot, Rumors & Questions)`;
  dock.innerHTML = `
    <img class="alden-dock-img" src="${GUIDE_PORTRAIT}" alt="${GUIDE_NAME}" />
    <span class="alden-dock-label">${GUIDE_SHORT_NAME}</span>
    <span id="alden-dot" class="alden-dot hidden"></span>
  `;
  dock.addEventListener("click", () => {
    if (guideState.open) {
      closeGuideCard();
    } else {
      if (!guideState.currentCard) {
        guideState.currentCard = pickNextGuideBeat(true);
      }
      if (guideState.currentCard) {
        void openGuideCard(guideState.currentCard, { auto: false });
      }
    }
  });
  document.body.appendChild(dock);

  const card = document.createElement("section");
  card.id = "alden-card";
  card.className = "alden-card hidden";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-label", GUIDE_NAME);
  card.innerHTML = `
    <div class="alden-head">
      <div class="alden-portrait-wrap">
        <img class="alden-portrait" src="${GUIDE_PORTRAIT}" alt="${GUIDE_NAME}" />
      </div>
      <div class="alden-meta">
        <div class="alden-name-row">
          <strong class="alden-name">${GUIDE_NAME}</strong>
          <span id="alden-tag" class="alden-tag">📖 Story Guidance</span>
        </div>
        <div class="alden-sub">${GUIDE_TITLE}</div>
        <div id="alden-title" class="alden-title"></div>
      </div>
      <button type="button" id="alden-close" class="alden-close" title="Dismiss (Esc)">✕</button>
    </div>
    <div id="alden-body" class="alden-body"></div>
    <div id="alden-actions" class="alden-actions"></div>
    <form id="alden-ask-form" class="alden-ask-form hidden">
      <input id="alden-ask-input" type="text" placeholder="Ask ${GUIDE_SHORT_NAME} about the plot, a rumor, or what to do next..." autocomplete="off" />
      <button type="submit" id="alden-ask-send" class="alden-btn primary">Ask</button>
    </form>
  `;
  document.body.appendChild(card);

  card.querySelector("#alden-close").addEventListener("click", closeGuideCard);
  card.querySelector("#alden-ask-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const inp = card.querySelector("#alden-ask-input");
    const q = (inp.value || "").trim();
    if (!q || guideState.busy) return;
    inp.value = "";
    await askGuideLive(q);
  });
}

function renderGuideCard() {
  ensureGuideDOM();
  if (typeof document === "undefined") return;
  const card = document.getElementById("alden-card");
  const dot = document.getElementById("alden-dot");
  const data = guideState.currentCard;

  if (dot) dot.classList.toggle("hidden", !guideState.unread || guideState.open);
  if (!card || !data) return;

  card.querySelector("#alden-tag").textContent = data.tag || "📖 Story Guidance";
  card.querySelector("#alden-title").textContent = data.title || "";
  card.querySelector("#alden-body").textContent = data.text || "";

  const actEl = card.querySelector("#alden-actions");
  actEl.innerHTML = "";

  if (data.trackTarget) {
    const trBtn = document.createElement("button");
    trBtn.type = "button";
    trBtn.className = "alden-btn accent";
    trBtn.textContent = `🧭 Track ${data.trackTarget.name}`;
    trBtn.onclick = () => {
      trackGuideTarget(data.trackTarget);
      trBtn.textContent = `✓ Tracking ${data.trackTarget.name}`;
      trBtn.disabled = true;
    };
    actEl.appendChild(trBtn);
  }

  const askBtn = document.createElement("button");
  askBtn.type = "button";
  askBtn.className = "alden-btn";
  askBtn.textContent = guideState.askOpen ? "Hide Question Box" : `💬 Ask ${GUIDE_SHORT_NAME}…`;
  askBtn.onclick = () => {
    guideState.askOpen = !guideState.askOpen;
    const form = card.querySelector("#alden-ask-form");
    form.classList.toggle("hidden", !guideState.askOpen);
    if (guideState.askOpen) card.querySelector("#alden-ask-input").focus();
    askBtn.textContent = guideState.askOpen ? "Hide Question Box" : `💬 Ask ${GUIDE_SHORT_NAME}…`;
  };
  actEl.appendChild(askBtn);

  const nextBtn = document.createElement("button");
  nextBtn.type = "button";
  nextBtn.className = "alden-btn";
  nextBtn.textContent = "🗣️ Rumor / Plot Hint";
  nextBtn.onclick = () => {
    const next = pickNextGuideBeat(true);
    if (next) void openGuideCard(next, { auto: false });
  };
  actEl.appendChild(nextBtn);

  const form = card.querySelector("#alden-ask-form");
  form.classList.toggle("hidden", !guideState.askOpen);
}

let _guideOpenSeq = 0;
let _guidePoolWarmed = false;

function isGuideBlockedByModal() {
  if (typeof document === "undefined") return false;
  return Array.from(
    document.querySelectorAll(".modal-backdrop, #alignment-modal, #noticeboard-modal, #creator-screen, #ew-chapter-modal, #ew-worldmap-modal, #ew-recruit-modal, #ew-victory-modal, #ew-actor-modal, #ew-tmap-card")
  ).some((el) => {
    if (!el || el.classList.contains("hidden") || el.style?.display === "none") return false;
    if (el.matches("#ew-chapter-modal, #ew-worldmap-modal") && !el.classList.contains("open")) return false;
    return typeof window === "undefined" || !window.getComputedStyle || window.getComputedStyle(el).display !== "none";
  });
}

function _queueBadgeBeat(cardData) {
  if (!cardData) return;
  guideState.currentCard = cardData;
  guideState.unread = true;
  guideState.lastPopupAt = Date.now();
  guideState.stepsSincePopup = 0;
  const dot = typeof document !== "undefined" ? document.getElementById("alden-dot") : null;
  if (dot) dot.classList.remove("hidden");
  if (cardData.text && !isVoiceMuted()) void preloadDMVoice(cardData.text);
}

async function warmGuideVoicePool() {
  if (isVoiceMuted()) return;
  const nextUp = pickNextGuideBeat(false, { consume: false });
  if (nextUp?.text) {
    await preloadDMVoice(nextUp.text);
  }
  const topics = getSettings().guideTopics || {};
  const pool = getEligiblePool(topics);
  for (const item of pool) {
    if (isVoiceMuted()) return;
    if (item && item.text) {
      await preloadDMVoice(item.text);
      await new Promise((r) => setTimeout(r, 120));
    }
  }
}

export async function openAldenCard(cardData, opts = {}) {
  return openGuideCard(cardData, opts);
}

export async function openGuideCard(cardData, { auto = true, syncVoice = true } = {}) {
  if (!cardData) return;
  ensureGuideDOM();
  if (auto) {
    const freq = getSettings().guideFrequency || "rare";
    const profile = GUIDE_PACING[freq] || GUIDE_PACING.rare;
    if (!profile.autoPop && !profile.badgeOnly) return;
    if (profile.badgeOnly) {
      _queueBadgeBeat(cardData);
      return;
    }
    if (isGuideBlockedByModal()) {
      _queueBadgeBeat(cardData);
      return;
    }
  }
  const seq = ++_guideOpenSeq;
  if (syncVoice && cardData.text && !isVoiceMuted()) {
    await preloadDMVoice(cardData.text, { timeoutMs: 4500 });
    if (seq !== _guideOpenSeq) return;
    if (auto && (viewState?.mode === "combat" || isGuideBlockedByModal())) {
      _queueBadgeBeat(cardData);
      return;
    }
  }
  guideState.currentCard = cardData;
  guideState.open = true;
  guideState.unread = false;
  if (auto) {
    guideState.lastPopupAt = Date.now();
    guideState.stepsSincePopup = 0;
  }
  renderGuideCard();
  const card = document.getElementById("alden-card");
  if (card) card.classList.remove("hidden");
  if (cardData.text) speakDM(cardData.text);
}

export function closeAldenCard() {
  return closeGuideCard();
}

export function closeGuideCard() {
  _guideOpenSeq += 1;
  guideState.open = false;
  guideState.askOpen = false;
  const card = typeof document !== "undefined" ? document.getElementById("alden-card") : null;
  if (card) card.classList.add("hidden");
  stopDMVoice();
  const dot = typeof document !== "undefined" ? document.getElementById("alden-dot") : null;
  if (dot) dot.classList.toggle("hidden", !guideState.unread);
}

async function askGuideLive(question) {
  const card = document.getElementById("alden-card");
  const sendBtn = card?.querySelector("#alden-ask-send");
  const bodyEl = card?.querySelector("#alden-body");
  guideState.busy = true;
  if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = "…"; }
  if (bodyEl) bodyEl.textContent = `${GUIDE_SHORT_NAME} studies his weathered notes, considering your question…`;

  try {
    const promptLine = `Player asks ${GUIDE_NAME} (wise in-world chronicler and guide, answer concisely in 2-3 sentences of natural spoken English with ZERO abbreviations like HP, GP, ATK, DEF, DMG, XP, DC, HUD, NPC, NE, mi, Ch., or Lv — write full words instead, and ground advice strictly in actual Elderwild mechanics: hex overworld travel, towns, taverns, Elder Halls, keeps, free Home Settlement with stash, tier two Coin Strongbox and Companion Lodge, tier three Sanctuary Respawn and Peddler, Treasure Maps for hidden vaults, Cartographer Charts, keyless Lockpicking with Tallow Oil, Wands with four prepared spells, camp crafting, sailing and sea monsters, story momentum for companions, and Settings controls; never invent mechanics or landmarks): ${question}`;
    const res = await fetch("/api/dm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        character: store.character,
        atlasState: store.atlasState,
        crisisState: store.crisisState || {},
        summary: store.storySummary || "",
        recentTurns: promptLine
      })
    });
    const data = await res.json().catch(() => ({}));
    const raw = data.reply || data.text || data.response || data.error || "The road keeps its secrets for now. Try asking again in a moment.";
    const clean = sanitizeForSpeech(stripEngineTags(raw)) || "Keep your lantern trimmed and your compass true, traveler.";
    if (!isVoiceMuted()) await preloadDMVoice(clean, { timeoutMs: 4500 });
    guideState.currentCard = {
      tag: `🧙 ${GUIDE_SHORT_NAME} Answers`,
      title: `“${question.slice(0, 48)}${question.length > 48 ? "…" : ""}”`,
      text: clean
    };
    renderGuideCard();
    speakDM(clean);
  } catch (err) {
    guideState.currentCard = {
      tag: `🧙 ${GUIDE_NAME}`,
      title: "Lost in the Mist",
      text: "My voice cannot reach across the frontier right now. Make sure the local server is running."
    };
    renderGuideCard();
  } finally {
    guideState.busy = false;
    const sb = document.getElementById("alden-ask-send");
    if (sb) { sb.disabled = false; sb.textContent = "Ask"; }
  }
}

function canCheckAutoBeat() {
  const stage = document.getElementById("game-stage");
  if (!stage || stage.classList.contains("hidden")) return false;
  if (!store.character) return false;
  if (viewState?.mode === "combat") return false;
  if (guideState.open) return false;
  if (document.getElementById("ew-recruit-modal") || document.getElementById("ew-comp-save-modal") || document.getElementById("ew-victory-modal") || document.getElementById("ew-actor-modal") || document.getElementById("ew-tmap-card")) return false;
  const freq = getSettings().guideFrequency || "rare";
  const profile = GUIDE_PACING[freq] || GUIDE_PACING.rare;
  if (!profile.autoPop && !profile.badgeOnly) return false;
  return (Date.now() - guideState.lastPopupAt >= profile.minMs) && (guideState.stepsSincePopup >= profile.minSteps);
}

function initGuideWatcher() {
  _loadSeenKeys();
  ensureGuideDOM();
  cleanDrawerClutter();

  setInterval(() => {
    cleanDrawerClutter();
    const stage = document.getElementById("game-stage");
    const dock = document.getElementById("alden-dock");
    if (!dock) return;
    const inGame = Boolean(stage && !stage.classList.contains("hidden") && store.character);
    dock.classList.toggle("hidden", !inGame);
    if (!inGame) return;

    if (!_guidePoolWarmed) {
      _guidePoolWarmed = true;
      setTimeout(() => { void warmGuideVoicePool(); }, 3500);
    }

    if (viewState?.mode === "combat" && guideState.open) {
      closeGuideCard();
    }

    const pos = store.atlasState?.playerPos;
    if (pos) {
      const key = `${pos.q},${pos.r}`;
      if (guideState.lastPosKey && guideState.lastPosKey !== key) {
        guideState.stepsSincePopup += 1;
        if (canCheckAutoBeat()) {
          const beat = pickNextGuideBeat(false);
          if (beat) void openGuideCard(beat, { auto: true });
        }
      }
      guideState.lastPosKey = key;
    }

    const settings = getSettings();
    const profile = GUIDE_PACING[settings.guideFrequency || "rare"] || GUIDE_PACING.rare;
    if (settings.guideTopics?.story && !guideState.seenKeys.has("intro_plot") && viewState?.mode !== "combat" && !guideState.open && (profile.autoPop || profile.badgeOnly)) {
      const intro = pickNextGuideBeat(false);
      if (intro) {
        if (intro.text && !isVoiceMuted()) void preloadDMVoice(intro.text);
        if (profile.badgeOnly) {
          _queueBadgeBeat(intro);
        } else {
          setTimeout(() => {
            if (viewState?.mode !== "combat" && !guideState.open) void openGuideCard(intro, { auto: true });
          }, 1800);
        }
      }
    }
  }, 850);

  window.addEventListener("elderwild-settings-changed", () => {
    const freq = getSettings().guideFrequency || "rare";
    if (freq === "off") {
      guideState.unread = false;
      const dot = document.getElementById("alden-dot");
      if (dot) dot.classList.add("hidden");
    }
  });

  window.addEventListener("elderwild-xp-gained", (ev) => {
    const d = ev?.detail;
    if (!d?.leveledUp) return;
    const s = getSettings();
    if (!s.guideTopics?.alerts || s.guideFrequency === "off") return;
    void openGuideCard({
      key: `milestone_lv_${d.newLevel}`,
      topic: "alerts",
      tag: "✨ Milestone",
      title: `Level ${d.newLevel} Reached`,
      text: `You grow stronger, ${store.character?.name || "traveler"}. Click your level bar to open your Character Profile and spend your new attribute point. Your party capacity grows as you rise.`
    }, { auto: true });
  });

  window.addEventListener("elderwild-comp-levelup", (ev) => {
    const list = ev?.detail?.leveled || [];
    if (!list.length || viewState?.mode === "combat") return;
    const s = getSettings();
    if (!s.guideTopics?.alerts || s.guideFrequency === "off") return;
    const first = list[0];
    void openGuideCard({
      key: `comp_lv_${first.name}_${first.level}`,
      topic: "alerts",
      tag: "🤝 Party Bond",
      title: `${first.name} Reached Level ${first.level}`,
      text: `Hard roads forge steadfast allies. ${first.name} has grown sharper in battle and far more loyal to your banner.`
    }, { auto: true });
  });

  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && guideState.open) {
      closeGuideCard();
    }
  });
}

if (typeof window !== "undefined") {
  window.aldenDM = { open: openGuideCard, close: closeGuideCard, ask: askGuideLive };
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initGuideWatcher);
  } else {
    initGuideWatcher();
  }
}
