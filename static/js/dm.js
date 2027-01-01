import { resolveCannedTurn } from "./canned.js";
import { store, getDefenseBreakdown, getCopper, setCopper, saveState, MAX_COMPANIONS, getMaxCompanions, isRecruitFailed, markRecruitFailed, getInterlocutorName, awardXP, applyPlayerDamageWithSoak, restorePlayerSoak, adjustAlignment , getWorldDeltaSummary } from "./state.js";
import { getStoryPromptContext } from "./state.js";
import { detectVenue, resetTavernMercenaries } from "./economy.js";
import { spawnHiddenLandmarkAt, compassBearing, axialDist, matchKnownLandmarkInText, viewState, discoverAndEnterUnderworld } from "./world.js";
import { startBattle } from "./combat.js";
import { speakDM } from "./audio.js";

const FILLER_ACTION_RE = /^(press\s+onward|head\s+(?:onward|along|toward|to)|continue(?:\s+\w+)?|walk\s+(?:on|along|forward)|follow\s+the\s+(?:road|path|ridge)|wait(?:\s+and\s+\w+)?|linger|move\s+on|leave|exit|return)\b/i;


function isEncounterPocket() {
  const vs = globalThis.viewState || {};
  const key = String(vs.submapKey || "");
  const title = String(vs.submapTitle || "");
  return key.startsWith("enc:") || /tight pocket/i.test(title);
}

function getEncounterPocketActions() {
  if (store._areaSearchedThisFight || isLootCapReached()) return [];
  if (isLootCapReached()) return [];
  return [
    { label: "Loot the fallen enemy", stat: "WIS", dc: 10 }
  ];
}

const MAX_LOOT_CHANCES = 1;
const LOOT_ACTION_RE = /\b(loot|search|scavenge|plunder|ransack|salvage|pry|forage|strip|claim|collect|harvest|grab|take|open|break\s+open|dig)\b|\b(inspect|examine|check)\b[^\n]*\b(tomb|sarcophagus|bier|inlay|relief|chest|cache|corpse|body|chasm|breastplate|stash|coffer|remains|chieftain|altar|urn|coffin|statue|plinth|crypt|skeleton|pile|rubble|crate|barrel)\b/i;

function getLootScopeKey() {
  const vs = globalThis.viewState || {};
  const pos = store.atlasState?.playerPos || {};
  return vs.submapKey || `${vs.mode || "overworld"}:${pos.q ?? 0},${pos.r ?? 0}`;
}

function getLootCapState() {
  const scope = getLootScopeKey();
  if (!store._lootCapState || store._lootCapState.scope !== scope) {
    store._lootCapState = { scope, used: 0 };
  }
  return store._lootCapState;
}

function consumeLootChance(reason = "roll") {
  const st = getLootCapState();
  st.used = Math.min(MAX_LOOT_CHANCES, (st.used || 0) + 1);
  return st.used;
}

function isLootCapReached() {
  return getLootCapState().used >= MAX_LOOT_CHANCES;
}


const UNSUPPORTED_TRAVEL_ACTION_RE = /\b(wade|swim|crawl|march|travel|journey|head|go|walk|run|ride|trek|venture|press\s+onward|follow\s+the\s+(tunnel|passage|path|road|trail)|slip\s+into|cross\s+into|enter\s+(the\s+)?(archway|tunnel|passage|gate|city|town|village|keep|castle|watch|ruin)|tunnel\s+to|passage\s+to|leads?\s+(straight\s+)?(to|into))\b/i;

const INTERACTION_VERB_RE = /\b(ask|question|press|barter|haggle|bribe|threaten|intimidate|persuade|greet|inspect|examine|search|check|pry|force|pick|unlock|disarm|touch|read|decipher|offer|pray|desecrate|light|extinguish|loot|take|claim|challenge|confront|heal|bind|summon)\b/i;

export const APPROVED_INTERACTION_ACTIONS = {
  npc: [
    { label: "Ask about local rumors", stat: "CHA", dc: 11 },
    { label: "Press for a concrete lead", stat: "CHA", dc: 12 },
    { label: "Offer coin for a favor", kind: "npc" }
  ],
  object: [
    { label: "Inspect for hidden seams", stat: "WIS", dc: 11 },
    { label: "Check locks and traps", stat: "DEX", dc: 12 },
    { label: "Force the mechanism", stat: "STR", dc: 12 }
  ],
  hazard: [
    { label: "Read the ward markings", stat: "INT", dc: 12 },
    { label: "Steady your stance", kind: "scene" }
  ]
};

function isApprovedInteractionLabel(label) {
  const s = String(label || "").trim();
  if (!s || FILLER_ACTION_RE.test(s)) return false;
  return INTERACTION_VERB_RE.test(s);
}


const WORD_NUMS = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
  seven: 7, eight: 8, nine: 9, ten: 10, dozen: 12, handful: 5, small: 4, heavy: 8
};

function parseCoinExpr(expr) {
  const clean = String(expr || "").trim().toLowerCase().replaceAll("$", "");
  if (!clean) return 0;
  const sign = clean.startsWith("-") ? -1 : 1;
  let total = 0, hit = false;
  const re = /([+-]?)\s*(\d+(?:\.\d+)?)\s*(gp|g|sp|s|cp|c)\b/gi;
  let m;
  while ((m = re.exec(clean)) !== null) {
    hit = true;
    const s = m[1] === "-" ? -1 : (m[1] === "+" ? 1 : sign);
    const mult = m[3][0] === "g" ? 100 : (m[3][0] === "s" ? 10 : 1);
    total += s * Math.round(parseFloat(m[2]) * mult);
  }
  if (!hit) {
    const n = parseFloat(clean);
    if (!Number.isNaN(n)) total = Math.round(n * 100);
  }
  return total;
}

function detectProseCoins(text) {
  const s = String(text || "");
  if (/shop counter|cannot afford|not enough coin/i.test(s)) return 0;
  if (!/\b(find|found|salvage|uncover|loot|pouch|purse|stash|lockbox|chest|reward|bounty|coins?)\b/i.test(s)) return 0;
  const mNum = s.match(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|dozen|handful|small|heavy)\s+(?:pouch\s+of\s+|of\s+)?(gold|silver|copper)\b/i);
  if (mNum) {
    const raw = mNum[1].toLowerCase();
    const n = /^\d+$/.test(raw) ? parseInt(raw, 10) : (WORD_NUMS[raw] || 4);
    const u = mNum[2].toLowerCase();
    return u === "gold" ? n * 100 : (u === "silver" ? n * 10 : n);
  }
  return 0;
}

function removeItemByName(targetName) {
  const c = store.character;
  if (!c || !targetName) return;
  const t = targetName.toLowerCase().trim();
  const bpIdx = c.slots.backpack.findIndex((x) => x && x.toLowerCase().includes(t));
  if (bpIdx !== -1) { c.slots.backpack[bpIdx] = ""; return; }
  for (const k of ["rightHand", "leftHand", "armor", "leftRing", "rightRing", "charm1", "charm2"]) {
    if (c.slots[k] && c.slots[k].toLowerCase().includes(t)) { c.slots[k] = ""; return; }
  }
}

export function parseDMReply(rawReply, hooks = {}, opts = {}) {
  let text = String(rawReply || "");
  store.pendingLoot = null;
  const lastPlayerMsg = String(opts?.playerMsg || (store.chat || []).slice().reverse().find((m) => m && m.role === "player")?.text || "");
  const isBattleResultTurn = Boolean(opts?.suppressLoot) || /^\[BATTLE_RESULT:/i.test(lastPlayerMsg);
  if (LOOT_ACTION_RE.test(lastPlayerMsg)) consumeLootChance("player_action");
  console.log("[lootCap]", getLootCapState());
  // Preserve unclaimed pendingCoinsCopper until collected or leaving the scene
  
store.quickActions = [];
  store.rollChoices = [];

  // 0. Dynamic underworld discovery tag: [ENTER_UNDERWORLD: Site Name | kind:cave]
  let enteredUnderworld = false;
  text = text.replace(/\[ENTER_UNDERWORLD:\s*([^\]]+)\]/gi, (_, body) => {
    const parts = body.split("|").map((x) => x.trim());
    const siteName = parts[0] || "Hidden Cavern";
    let kind = "cave";
    parts.slice(1).forEach((p) => {
      const [k, v = ""] = p.split(":").map((x) => x.trim());
      if (k.toLowerCase() === "kind" && v) kind = v.toLowerCase();
    });
    const node = discoverAndEnterUnderworld(siteName, kind);
    if (node) {
      enteredUnderworld = true;
      hooks.setTicker?.(`Discovered & entered ${node.name}!`);
      hooks.syncUI?.();
    }
    return "";
  });

  // 1. Encounter lock / resolution
  const explicitLock = /\[ENCOUNTER_LOCK\]/i.test(text);
  const explicitResolved = /\[ENCOUNTER_RESOLVED\]/i.test(text);
  text = text.replace(/\[(?:ENCOUNTER_LOCK|ENCOUNTER_RESOLVED)\]/gi, "");
  if (explicitResolved) {
    store.encounterLocked = false;
    store.encounterHexKey = null;
  } else if (explicitLock) {
    store.encounterLocked = false;
  }

  // 2. Coins ([COIN: +...])
  let tagCoins = 0;
  text = text.replace(/\[(?:COIN|GOLD):\s*([^\]]+)\]/gi, (_, expr) => {
    const delta = parseCoinExpr(expr);
    if (delta > 0) {
      if (!isBattleResultTurn) tagCoins += delta;
    } else if (delta < 0) setCopper(getCopper() + delta);
    return "";
  });

  // 3. Loot ([LOOT: ...])
  text = text.replace(/\[LOOT:\s*([^\]]+)\]/gi, (_, body) => {
    if (isBattleResultTurn) return "";
    const parts = body.split("|").map((x) => x.trim());
    const baseName = (parts[0] || "").replace(/\s*\[[^\]]+\]\s*$/, "").trim();
    let type = "general", stat = "", level = 0;
    parts.slice(1).forEach((p) => {
      const [k, v = ""] = p.split(":").map((x) => x.trim());
      const kl = k.toLowerCase();
      if (kl === "type") type = v.toLowerCase();
      else if (kl === "stat") stat = v.toUpperCase();
      else if (kl === "level") level = parseInt(v, 10) || 0;
    });
    const fullName = (stat && level) ? `${baseName} [${level > 0 ? "+" : ""}${level} ${stat}]` : baseName;
    if (fullName) {
      if (!isLootCapReached()) {
        store.pendingLoot = { name: fullName, type };
        consumeLootChance("loot_tag");
      }
    }
    return "";
  });

  // 4. Remove Item / Debt
  text = text.replace(/\[REMOVE_ITEM:\s*([^\]]+)\]/gi, (_, name) => { removeItemByName(name); return ""; });
  text = text.replace(/\[DEBT_QUEST:\s*([^\]]+)\]/gi, (_, body) => {
    // Engine owns Resurrection Debt contract creation — ignore LLM [DEBT_QUEST]
    return "";
  });
  if (/\[DEBT_PAID\]/i.test(text)) {
    // Engine owns Resurrection Debt turn-in via Mother Verna — ignore LLM [DEBT_PAID]
    text = text.replace(/\[DEBT_PAID\]/gi, "");
  }

  // 5. Ward, Heal, Damage
  text = text.replace(/\[WARD:\s*([^\]]+)\]/gi, (_, body) => {
    const parts = body.split("|").map((x) => x.trim());
    let soak = 2, hits = 3;
    parts.slice(1).forEach((p) => {
      const [k, v] = p.split(":").map((x) => (x || "").trim().toLowerCase());
      if (k === "soak") soak = parseInt(v, 10) || 2;
      if (k === "hits") hits = parseInt(v, 10) || 3;
    });
    if (store.character) {
      store.character.ward = { name: parts[0] || "Magic Ward", soak, hits };
      hooks.showNotice?.(`${parts[0] || "Ward"} active (+${soak} soak, ${hits} hits)`, "ward");
    }
    return "";
  });

  let compHealedByTag = false;
  const applyCompanionHeal = (targetRaw, amtRaw) => {
    const comps = store.character?.companions || [];
    if (!comps.length) return;
    const tLow = String(targetRaw || "ALL").trim().toLowerCase();
    const isFull = String(amtRaw || "").trim().toUpperCase() === "FULL";
    const amt = isFull ? 999 : Math.max(1, parseInt(amtRaw, 10) || 4);
    const healed = [];
    comps.forEach((comp) => {
      const first = comp.name.toLowerCase().split(/\s+/)[0];
      const match = tLow === "all" || tLow === "party" || comp.name.toLowerCase().includes(tLow) || tLow.includes(first);
      if (match && comp.hp < comp.maxHp) {
        const before = comp.hp;
        comp.hp = Math.min(comp.maxHp, comp.hp + amt);
        healed.push(`${comp.name} (+${comp.hp - before} HP, ${comp.hp}/${comp.maxHp})`);
      }
    });
    if (healed.length) {
      compHealedByTag = true;
      hooks.showNotice?.(`Healed ${healed.join(", ")}`, "heal");
    }
  };

  text = text.replace(/\[COMPANION_HEAL:\s*([^\]]+)\]/gi, (_, body) => {
    const parts = body.split("|").map((x) => x.trim());
    if (parts.length >= 2) applyCompanionHeal(parts[0], parts[1]);
    else applyCompanionHeal("ALL", parts[0]);
    return "";
  });

  text = text.replace(/\[HEAL:\s*([^\]]+)\]/gi, (_, val) => {
    if (store.character) {
      const v = val.trim().toUpperCase();
      const amt = v === "FULL" ? store.character.maxHp : (parseInt(v, 10) || 0);
      store.character.hp = Math.min(store.character.maxHp, store.character.hp + amt);
      restorePlayerSoak(v === "FULL" ? "FULL" : Math.max(1, Math.ceil(amt / 2)));
      if (v === "FULL") applyCompanionHeal("ALL", "FULL");
      hooks.showNotice?.(`Restored HP (${store.character.hp}/${store.character.maxHp}) & Soak`, "heal");
    }
    return "";
  });

  text = text.replace(/\[DAMAGE:\s*(\d+)\]/gi, (_, raw) => {
    const dmg = parseInt(raw, 10) || 0;
    if (store.character && dmg > 0) {
      const res = applyPlayerDamageWithSoak(dmg);
      const soakMsg = res.absorbed > 0 ? ` (${res.absorbed} soaked, ${res.soakLeft}/${res.maxSoak} left)` : "";
      hooks.showNotice?.(
        res.overflow === 0
          ? `Soak absorbed all ${dmg} damage! (${res.soakLeft}/${res.maxSoak} Soak left)`
          : `Took ${res.overflow} HP damage${soakMsg} (${store.character.hp}/${store.character.maxHp} HP)`,
        res.overflow === 0 ? "ward" : "dmg"
      );
      if (store.character.hp <= 0) setTimeout(() => hooks.triggerRevive?.(), 800);
    }
    return "";
  });

  // 6. Companions ([COMPANION_JOIN] / [COMPANION_LEAVE])
  text = text.replace(/\[COMPANION_JOIN:\s*([^\]]+)\]/gi, (_, body) => {
    const parts = body.split("|").map((x) => x.trim());
    const name = parts[0] || "";
    if (/mother\s+verna/i.test(name) || (store.activeInterlocutor?.noRecruit && String(store.activeInterlocutor?.name || "").trim().toLowerCase() === name.trim().toLowerCase())) return "";
    let role = "melee", hp = 10, atk = 2, dmg = 3, range = 1, priceCopper = 0;
    parts.slice(1).forEach((p) => {
      const [k, v] = p.split(":").map((x) => (x || "").trim().toLowerCase());
      if (k === "role") role = v;
      if (k === "hp") hp = parseInt(v, 10) || 10;
      if (k === "atk") atk = parseInt(v, 10) || 2;
      if (k === "dmg") dmg = parseInt(v, 10) || 3;
      if (k === "range") range = parseInt(v, 10) || 1;
      if (k === "price" || k === "cost" || k === "fee") priceCopper = Math.max(0, Math.abs(parseCoinExpr(v)));
    });
    if (name && store.character.companions.length < getMaxCompanions() && !store.character.companions.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      store.pendingCompanion = { name, role, hp, maxHp: hp, atk, dmg, range, priceCopper, origin: priceCopper > 0 ? "Hired in Wild" : "Recruited NPC" };
    }
    return "";
  });
  text = text.replace(/\[COMPANION_LEAVE:\s*([^\]]+)\]/gi, (_, name) => {
    const t = name.trim().toLowerCase();
    store.character.companions = store.character.companions.filter((c) => !c.name.toLowerCase().includes(t));
    return "";
  });

  // 6b. Alignment shifts ([ALIGN: good:+2 | law:+1 | evil:+3 | chaos:+2])
  text = text.replace(/\[ALIGN:\s*([^\]]+)\]/gi, (_, body) => {
    let dLC = 0, dGE = 0;
    body.split("|").map((x) => x.trim()).forEach((p) => {
      const m = p.match(/^(law|lawful|chaos|chaotic|good|evil)\s*:\s*([+-]?\d+)$/i);
      if (!m) return;
      const k = m[1].toLowerCase();
      const v = parseInt(m[2], 10) || 0;
      if (k.startsWith("law")) dLC -= Math.abs(v);
      else if (k.startsWith("chao")) dLC += Math.abs(v);
      else if (k === "good") dGE += Math.abs(v);
      else if (k === "evil") dGE -= Math.abs(v);
    });
    if (dLC !== 0 || dGE !== 0) {
      const info = adjustAlignment({ dLawChaos: dLC, dGoodEvil: dGE });
      if (info) {
        hooks.showNotice?.(`⚖️ Alignment shifted → ${info.label}`, "ward");
        if (info.goodEvil <= 33) hooks.onTownGuardsHostile?.("evil_alignment");
      }
    }
    return "";
  });

  // 7. Leads, Ledger & Crisis
  text = text.replace(/\[LEAD_ADD:\s*([^\]]+)\]/gi, (_, rawLead) => {
    const parts = rawLead.split("|").map((x) => x.trim());
    const textLabel = parts[0] || "";
    if (!textLabel) return "";
    let place = "", kind = "ruin", dir = "", dist = 0;
    parts.slice(1).forEach((p) => {
      const [k, v = ""] = p.split(":").map((x) => x.trim());
      const kl = k.toLowerCase();
      if (kl === "place" || kl === "site" || kl === "location") place = v;
      else if (kl === "kind") kind = v.toLowerCase();
      else if (kl === "dir" || kl === "direction") dir = v.toUpperCase();
      else if (kl === "dist" || kl === "distance") dist = parseInt(v, 10) || 14;
    });
    if (!store.leads.some((x) => (typeof x === "string" ? x : x.text).toLowerCase() === textLabel.toLowerCase())) {
      const leadObj = {
        id: `lead_${Date.now()}_${Math.floor(Math.random() * 999)}`,
        text: textLabel,
        kind: "rumor",
        status: "active",
        tracked: false,
        targetQ: null,
        targetR: null,
        targetName: place || "",
        dir: dir || "",
        dist: dist || null
      };
      if (dir && (dist > 0 || place)) {
        const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
        const siteName = place || textLabel.replace(/^(investigate|explore|clear|check|find|visit|search)\s+(the\s+)?/i, "").slice(0, 26).trim() || "Rumor Site";
        const spawned = spawnHiddenLandmarkAt(pos, dir, dist || 14, siteName, kind);
        if (spawned) {
          leadObj.targetQ = spawned.q;
          leadObj.targetR = spawned.r;
          leadObj.targetName = spawned.name;
          leadObj.dir = compassBearing(pos, spawned);
          leadObj.dist = axialDist(pos, spawned);
        }
      }
      if (leadObj.targetQ === null) {
        const matched = matchKnownLandmarkInText(textLabel);
        if (matched) {
          const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
          leadObj.targetQ = matched.q;
          leadObj.targetR = matched.r;
          leadObj.targetName = matched.name;
          leadObj.dir = compassBearing(pos, matched);
          leadObj.dist = axialDist(pos, matched);
        }
      }
      store.leads.unshift(leadObj);
      store.leads = store.leads.slice(0, 8);
    }
    return "";
  });
  text = text.replace(/\[LEAD_DONE:\s*([^\]]+)\]/gi, (_, lead) => {
    const t = lead.trim().toLowerCase();
    store.leads = store.leads.filter((x) => {
      const txt = (typeof x === "string" ? x : x.text).toLowerCase();
      if (x && typeof x === "object" && x.kind === "contract") return true;
      return !txt.includes(t);
    });
    return "";
  });
  text = text.replace(/\[LEDGER:\s*([^\]]+)\]/gi, (_, note) => {
    const clean = note.trim();
    if (clean) store.consequenceLedger = [...store.consequenceLedger, clean].slice(-10);
    return "";
  });
  text = text.replace(/\[CLOCK:\s*([^\]]+)\]/gi, (_, val) => {
    const v = val.trim().toUpperCase();
    if (v === "RESET") store.crisisState.clock = 0;
    else {
      const d = parseInt(v, 10);
      if (!Number.isNaN(d)) store.crisisState.clock = Math.max(0, Math.min(store.crisisState.clockMax || 6, (store.crisisState.clock || 0) + d));
    }
    return "";
  });

  // 8. Quick Actions & Roll Choices (filtering out any stray buy/order actions)
  text = text.replace(/\[(?:ACTION|QUICK_ACTION):\s*([^\]]+)\]/gi, (_, body) => {
    const parts = body.split("|").map((x) => x.trim());
    const label = parts[0] || "";
    let stat = null, dc = null;
    parts.slice(1).forEach((p) => {
      if (p.toLowerCase().startsWith("stat:")) stat = p.slice(5).trim().toUpperCase();
      if (p.toLowerCase().startsWith("dc:")) dc = parseInt(p.slice(3).trim(), 10) || null;
    });
    if (label && !/^(buy|purchase|order\s+a|rent\s+a\s+room)/i.test(label)) {
      if (isApprovedInteractionLabel(label) && !UNSUPPORTED_TRAVEL_ACTION_RE.test(label) && !(isLootCapReached() && LOOT_ACTION_RE.test(label))) {
      store.quickActions.push({ label, stat, dc });
    }
    }
    return "";
  });
  text = text.replace(/\[CHOICE:\s*([^\]]+)\]/gi, (_, body) => {
    const parts = body.split("|").map((x) => x.trim());
    const label = parts[0] || "";
    let stat = "DEX";
    parts.slice(1).forEach((p) => {
      if (p.toLowerCase().startsWith("stat:")) stat = p.slice(5).trim().toUpperCase();
    });
    if (label) store.rollChoices.push({ label, stat });
    return "";
  });

  // 9. Battle Launch ([BATTLE_START], [BATTLE_ALLY])
  const surprise = /\[BATTLE_SURPRISE\]/i.test(text);
  const ambushed = /\[BATTLE_AMBUSHED\]/i.test(text);
  text = text.replace(/\[(?:BATTLE_SURPRISE|BATTLE_AMBUSHED|SHOP:[^\]]+|SUBMAP_REVEAL:[^\]]+|NEW_PLACE:[^\]]+|DETAIL_POI:[^\]]+|CRISIS_SET:[^\]]+|CRISIS_DONE:[^\]]+)\]/gi, "");

  const parseUnits = (re) => {
    const out = [];
    text = text.replace(re, (_, body) => {
      const parts = body.split("|").map((x) => x.trim());
      const u = { name: parts[0] || "Unit", hp: 8, atk: 2, dmg: 3, range: 1, role: "" };
      parts.slice(1).forEach((p) => {
        const [k, v] = p.split(":").map((x) => (x || "").trim().toLowerCase());
        if (k === "hp") u.hp = parseInt(v, 10) || 8;
        if (k === "atk") u.atk = parseInt(v, 10) || 2;
        if (k === "dmg") u.dmg = parseInt(v, 10) || 3;
        if (k === "range") u.range = parseInt(v, 10) || 1;
        if (k === "role") u.role = v;
      });
      out.push(u);
      return "";
    });
    return out;
  };
  const enemies = parseUnits(/\[BATTLE_START:\s*([^\]]+)\]/gi);
  const allies = parseUnits(/\[BATTLE_ALLY:\s*([^\]]+)\]/gi);

  const clean = text.replace(/\n{3,}/g, "\n\n").trim();

  // Prose fallback: if narration heals/tends an injured companion without a tag
  if (!compHealedByTag && store.character?.companions?.length) {
    const healVerb = /\b(heal(?:s|ed|ing)?|mend(?:s|ed|ing)?|stitch(?:es|ed|ing)?|bind(?:s|ing)?|bound|bandag(?:e|es|ed|ing)|tend(?:s|ed|ing)?|salve|poultice|draught|potion|recover(?:s|ed|ing)?|restor(?:e|es|ed|ing)|sooth(?:e|es|ed|ing)|warm\s+light)\b/i;
    const restVerb = /\b(long\s+rest|camp\s+for\s+the\s+night|sleep(?:s|ing)?\s+soundly|full\s+recovery|night'?s\s+rest)\b/i;
    if (healVerb.test(clean) || restVerb.test(clean)) {
      const fullRest = restVerb.test(clean);
      const lowClean = clean.toLowerCase();
      const wounded = store.character.companions.filter((c) => c.hp < c.maxHp);
      wounded.forEach((c) => {
        const first = c.name.toLowerCase().split(/\s+/)[0];
        if (fullRest || lowClean.includes(first) || /\b(companion|ally|allies|party|wounds?)\b/i.test(clean)) {
          applyCompanionHeal(c.name, fullRest ? "FULL" : 4);
        }
      });
    }
  }

  // Stage coins (tag or prose fallback)
  const foundCoins = isBattleResultTurn ? 0 : (tagCoins || detectProseCoins(clean));
  if (foundCoins > 0) {
    store.pendingCoinsCopper = (store.pendingCoinsCopper || 0) + foundCoins;
  }

  // For overworld encounter turns, only lock if an active threat/hazard/confrontation is present
  if (opts.isEncounterTurn && !explicitResolved && !explicitLock && enemies.length === 0) {
    const isThreatOrHazard = /\b(ambush|blocks?\s+your\s+path|corners?\s+you|leaps?\s+out|snarls?|draws?\s+(?:steel|blades?|bows?|weapons?)|demands?\s+your|surrounds?\s+you|sinkhole|rockslide|flash\s+flood|trap\s+snaps|poison\s+spores?|charging\s+toward|hostile)\b/i.test(clean);
    const isPassiveFind = /\b(abandoned|waystone|crevice|niche|cache|lockbox|courier\s+box|clear\s+spring|medicinal\s+herbs|sheltered|omen|forgotten)\b/i.test(clean);
    if (isThreatOrHazard && !isPassiveFind) {
      store.encounterLocked = false;
    } else {
      store.encounterLocked = false;
      store.encounterHexKey = null;
    }
  }

  // Prose fallback: player steps into a newly discovered cave/crypt/ruin while on the overworld
  if (!enteredUnderworld && viewState.mode === "overworld" && enemies.length === 0) {
    const pMsg = String(opts.playerMsg || "");
    const playerSteppedIn = /\b(step\s+inside|enter\s+(?:the|it|this)|go\s+inside|head\s+inside|head\s+down|descend|climb\s+down|crawl\s+in(?:to)?|duck\s+in(?:to)?|explore\s+(?:the\s+)?(?:cave|crypt|cavern|tomb|barrow|vault|tunnel|ruin|shrine))\b/i.test(pMsg);
    const dmInsidePlace = /\b(vaulted\s+crypt|burial\s+niches?|cavern|cave\s+(?:mouth|opens|walls|passage)|underground|subterranean|stairway\s+opens|iron-banded\s+doors?|tomb|barrow|catacomb|cellar|sunken\s+ruin|hidden\s+vault|dark\s+corridor|damp\s+tunnel|stone\s+chamber)\b/i.test(clean);
    if (playerSteppedIn && dmInsidePlace) {
      let kind = "cave";
      let siteName = "Hidden Cavern";
      if (/\b(crypt|tomb|burial|catacomb)\b/i.test(clean)) { kind = "cave"; siteName = "Vaulted Crypt"; }
      else if (/\b(barrow)\b/i.test(clean)) { kind = "cave"; siteName = "Ancient Barrow"; }
      else if (/\b(vault)\b/i.test(clean)) { kind = "cave"; siteName = "Hidden Vault"; }
      else if (/\b(shrine|altar|temple|sanctuary)\b/i.test(clean)) { kind = "altar"; siteName = "Hidden Shrine"; }
      else if (/\b(ruin|keep|tower)\b/i.test(clean)) { kind = "ruin"; siteName = "Forgotten Ruin"; }
      else if (/\b(mine|tunnel)\b/i.test(clean)) { kind = "cave"; siteName = "Deep Tunnel"; }

      const node = discoverAndEnterUnderworld(siteName, kind);
      if (node) {
        enteredUnderworld = true;
        hooks.setTicker?.(`Discovered & entered ${node.name}!`);
        hooks.syncUI?.();
      }
    }
  }

  if (enemies.length > 0) {
    store.encounterLocked = false;
    if (hooks.isInTown?.() && !enemies.some((e) => /guard/i.test(e.name || ""))) {
          hooks.onTownGuardsHostile?.("unprovoked_attack", { alreadyInCombat: true });
          enemies.push({ name: "Town Guard", hp: 13, ac: 14, atk: 3, dmg: 4, range: 1 });
        }
        startBattle(enemies, allies, { surprise, ambushed }, hooks);
  }

  // Award small XP (+3) for passing a rolled skill check
  {
    const pMsg = String(opts.playerMsg || "");
    const hadRoll = /\b(?:rolled\s+d20|d20|\[roll|🎲)/i.test(pMsg);
    const failed = /\b(fail(?:ed|ure)?|miss(?:ed)?|refus|unable|fumble)\b/i.test(pMsg) ||
                   /\b(fails?\s+to|doesn't\s+budge|refuses?|shuts?\s+you\s+down|slips?\s+from\s+your\s+grasp)\b/i.test(clean);
    if (hadRoll && !failed) {
      awardXP(3, "Skill check");
    }
  }

  // Recruitment failure detection: lock interlocutor if a join request failed or was refused
  {
    const pMsg = String(opts.playerMsg || "");
    const activeName = getInterlocutorName();
    if (activeName && !isRecruitFailed(activeName)) {
      const askedToJoin = /\b(join\s+(?:my\s+|the\s+|our\s+)?party|join\s+me|join\s+us|come\s+with\s+me|travel\s+with\s+me|recruit|fight\s+beside\s+me|accompany\s+me)\b/i.test(pMsg);
      const rollFailed = /\b(fail(?:ed|ure)?|miss(?:ed)?)\b/i.test(pMsg);
      const offerGranted = Boolean(store.pendingCompanion && getInterlocutorName(store.pendingCompanion).toLowerCase() === activeName.toLowerCase());
      const alreadyInParty = (store.character?.companions || []).some(
        (c) => c && String(c.name || "").trim().toLowerCase() === activeName.toLowerCase()
      );
      if (askedToJoin && !offerGranted && !alreadyInParty && (rollFailed || /\b(refus|declin|won't|will\s+not|cannot\s+leave|can't\s+leave|my\s+post|my\s+duty|shakes?\s+(?:his|her|their)\s+head|stay(?:ing)?\s+here|not\s+for\s+hire)\b/i.test(clean))) {
        markRecruitFailed(activeName);
        saveState();
        hooks.syncUI?.();
      }
    }
  }

  if (isLootCapReached() && Array.isArray(store.quickActions)) {
    store.quickActions = store.quickActions.filter((a) => !UNSUPPORTED_TRAVEL_ACTION_RE.test(a?.label || "") && !LOOT_ACTION_RE.test(a?.label || ""));
  }
  if (isEncounterPocket()) {
    store.quickActions = getEncounterPocketActions();
  } else if (!store.quickActions.length) {
    store.quickActions = isLootCapReached()
      ? []
      : [
          ...APPROVED_INTERACTION_ACTIONS.npc.slice(0, 1),
          ...APPROVED_INTERACTION_ACTIONS.object.slice(0, 1)
        ];
  }
  return clean;
}

export async function maybeRecap() {
  if (store.history.length - store.recapCursor < 12) return;
  const chunk = store.history.slice(store.recapCursor, store.history.length - 5).join("\n");
  try {
    const res = await fetch("/api/recap", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ previousSummary: store.storySummary, chunk , failedRecruits: store.failedRecruits || [], interlocutorRecruitFailed: isRecruitFailed() })
    });
    const d = await res.json();
    if (d.summary) {
      store.storySummary = d.summary.trim();
      store.recapCursor = Math.max(0, store.history.length - 5);
      saveState();
    }
  } catch (_) {}
}

export async function sendTurn(text, hooks = {}, opts = {}) {
  if (store.busy && store._busySince && (Date.now() - store._busySince > 22000)) {
    store.busy = false;
  }
  if (!store.busy) store._busySince = Date.now();

  const cleanMsg = String(text || "").trim();
  if (!cleanMsg || !store.character) return;

  if (!cleanMsg.includes("[Rolled d20")) store.lastActionText = cleanMsg;
  const isEncounterTurn = /\[HEX_MOVE:[^\]]*ENCOUNTER/i.test(cleanMsg);

  // Venue detection for standardized shop UI
  if (/\b(step back out|leave the|exit)\b/i.test(cleanMsg)) {
    store.activeVenue = null;
    resetTavernMercenaries();
  } else {
    const v = detectVenue(cleanMsg);
    if (v) {
      if (v === "tavern" && (store.activeVenue !== "tavern" || /\[DETAIL_INTERACT:/i.test(cleanMsg))) {
        resetTavernMercenaries();
      }
      store.activeVenue = v;
    }
  }

  // --- Tier 1 & 2: Canned-First Interceptor (skip /api/dm unless forceLLM) ---
  const forceLLM = Boolean(opts?.forceLLM || (typeof window !== "undefined" && window.__ewForceLLMNext));
  if (typeof window !== "undefined") window.__ewForceLLMNext = false;
  if (!forceLLM) {
    const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
    const gate = store.chapterGate || {};
    const hasTargetCoords = typeof gate.targetQ === "number" && typeof gate.targetR === "number";
    const isTurnIn = gate.status === "ready_to_turn_in" || gate.status === "bypassed";
    const dest = isTurnIn
      ? { q: gate.turnInQ ?? 0, r: gate.turnInR ?? 0 }
      : (hasTargetCoords ? { q: gate.targetQ, r: gate.targetR } : null);
    let dist = gate.lairDist || "several";
    let bearing = gate.lairDir || "outward";
    if (dest) {
      const dq = (dest.q || 0) - (pos.q || 0);
      const dr = (dest.r || 0) - (pos.r || 0);
      const d = Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
      if (d > 0) {
        dist = d;
        bearing = dr < 0 ? (dq > 0 ? "NE" : dq < 0 ? "NW" : "N") : (dq > 0 ? "SE" : dq < 0 ? "SW" : "S");
      }
    }

    const canned = resolveCannedTurn(cleanMsg, {
      chapterGate: gate,
      companions: store.character?.companions || [],
      interlocutorName: store.activeInterlocutor?.name || "",
      locationName: store.activeInterlocutor?.location || globalThis.viewState?.submapTitle || "Aldervale",
      bearing,
      dist
    });
    if (canned && canned.handled) {
      store.lastCannedPrompt = cleanMsg;
      store.lastReplyWasCanned = true;
      store.history.push(`Player: ${cleanMsg}`);
      store.history.push(`DM: ${canned.reply}`);
      store.quickActions = Array.isArray(canned.quickActions) ? canned.quickActions : [];
      store.rollChoices = [];
      if (typeof saveState === "function") saveState();
      if (hooks?.renderDrawer) hooks.renderDrawer("", false);
      if (hooks?.syncUI) hooks.syncUI();
      if (canned.reply) {
        if (typeof hooks?.speakDM === "function") hooks.speakDM(canned.reply);
        else speakDM(canned.reply);
      }
      return;
    }
  }
  store.lastReplyWasCanned = false;

  const isNewScene = /^\[(?:DETAIL_INTERACT|HEX_MOVE):/i.test(cleanMsg);
  store.quickActions = [];
  store.rollChoices = [];
  if (isNewScene) {
    store.pendingLoot = null;
    store.pendingCoinsCopper = 0;
    store.pendingCompanion = null;
    store.fallenNotice = "";
    if (!detectVenue(cleanMsg)) store.activeVenue = null;
  }

  let pendingLabel = "DM is thinking...";
  if (isNewScene) {
    const tMatch = cleanMsg.match(/target="([^"]+)"/i);
    const hMatch = cleanMsg.match(/\[HEX_MOVE:\s*([^|(]+)/i);
    if (tMatch) pendingLabel = `Approaching ${tMatch[1]}...`;
    else if (hMatch) pendingLabel = `Exploring ${hMatch[1].trim()}...`;
  }

  store.history.push(`Player: ${cleanMsg}`);
  saveState();
  hooks.renderDrawer?.(pendingLabel, isNewScene);

  const recentTurns = store.history.slice(-6).join("\n");
  try {
    const _ac = new AbortController();
    const _to = setTimeout(() => _ac.abort(), 20000);
    let res;
    try {
      res = await fetch("/api/dm", {
        signal: _ac.signal,
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        character: store.character,
        atlasState: store.atlasState,
        crisisState: store.crisisState,
        leads: (store.leads || []).map((l) => (typeof l === 'string' ? l : `${l.text}${l.status === 'ready' ? ' [READY TO TURN IN]' : ''}`)),
        consequenceLedger: store.consequenceLedger,
        worldDeltasSummary: getWorldDeltaSummary(),
        summary: `${getStoryPromptContext()}\n${store.storySummary || ""}`.trim(),
        recentTurns
      })
    });
    } finally {
      clearTimeout(_to);
    }
    const data = await res.json();
    const raw = data.reply || `Error: ${data.error || res.status}`;
    const reply = parseDMReply(raw, hooks, { isEncounterTurn, playerMsg: cleanMsg });
    store.history.push(`DM: ${reply}`);
    saveState();
    hooks.syncUI?.();
    if (data.reply) speakDM(reply);
    maybeRecap();
  } catch (err) {
    store.history.push(`DM: Error reaching server (${err.message || err}).`);
    saveState();
    hooks.syncUI?.();
  }
}
