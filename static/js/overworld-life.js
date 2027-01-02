// ============================================================================
// Elderwild Living Overworld Actors: Caravans, Warden Patrols & Roadside Encounters
// ============================================================================
import {
  store, getCopper, setCopper, fmtGP, saveState, getMaxCompanions,
  addItemToBackpack, parseStackItem, adjustAlignment, getAlignmentInfo,
  adjustCompanionLoyalty, ensureCompanionFields, restorePlayerSoak
} from "./state.js";
import {
  wrapQ, axialDist, isArcticBorder, getOverworldHexInfo, isOverworldWaterHex,
  getOverworldRoadEdges, getRoamingEnemyAt, isRoadHex, revealOverworldAround,
  compassBearing, fmtMiles
} from "./world.js";
import {
  SHOP_CATALOGS, syncCaravanStock, buyShopItem, estimateSellCopper,
  getCompanionUpkeep, shopUI
} from "./economy.js";
import { playCoinClink, playHealChime } from "./audio.js";

export const ACTOR_TYPES = ["caravan", "patrol", "healer", "bard", "trapper", "sellsword", "wagon"];

const CARAVAN_NAMES = [
  "Sable Road Caravan",
  "Amberwheel Traders",
  "Oakhaven Freight Wagon",
  "Borderline Peddler"
];
const PATROL_NAMES = [
  "Warden Road Patrol",
  "Aldervale Outriders",
  "March Watchmen"
];
const WANDERER_TEMPLATES = [
  { type: "healer",    name: "Sister Maren, Pilgrim Healer", icon: "🌿" },
  { type: "bard",      name: "Finn, Wandering Bard",         icon: "🪕" },
  { type: "trapper",   name: "Hal, Frontier Trapper",        icon: "🦊" },
  { type: "sellsword", name: "Kael, Roadside Sellsword",     icon: "⚔️" },
  { type: "wagon",     name: "Overturned Supply Wagon",      icon: "🛞" }
];
const PELT_MAT_RE = /\b(wolf\s*pelt|boar\s*hide|bear\s*pelt|venom\s*sac|prime\s*haunch)\b/i;

function _safeCoin() { try { playCoinClink(); } catch (_) {} }
function _safeHeal() { try { playHealChime(); } catch (_) {} }

function _buildRoadAdj() {
  const edges = getOverworldRoadEdges() || [];
  const adj = new Map();
  const addEdge = (a, b) => {
    const ka = `${wrapQ(a.q)},${a.r}`;
    const kb = `${wrapQ(b.q)},${b.r}`;
    if (!adj.has(ka)) adj.set(ka, []);
    const list = adj.get(ka);
    if (!list.some((p) => `${wrapQ(p.q)},${p.r}` === kb)) {
      list.push({ q: wrapQ(b.q), r: b.r });
    }
  };
  for (const e of edges) {
    if (!e || !e.a || !e.b) continue;
    addEdge(e.a, e.b);
    addEdge(e.b, e.a);
  }
  return adj;
}

function _isValidLandSpot(q, r) {
  if (isArcticBorder(r)) return false;
  const wq = wrapQ(q);
  const info = getOverworldHexInfo(wq, r);
  if (!info || info.isLandmark || info.impassable) return false;
  if (isOverworldWaterHex(wq, r, info)) return false;
  return true;
}

export function getLivingActors() {
  if (!store.atlasState) return [];
  if (!Array.isArray(store.atlasState.livingActors)) store.atlasState.livingActors = [];
  return store.atlasState.livingActors;
}

export function getLivingActorAt(q, r) {
  const wq = wrapQ(q);
  return getLivingActors().find((a) => a && typeof a.q === "number" && wrapQ(a.q) === wq && a.r === r) || null;
}

export function removeLivingActor(id) {
  if (!store.atlasState || !Array.isArray(store.atlasState.livingActors)) return;
  store.atlasState.livingActors = store.atlasState.livingActors.filter((a) => a && a.id !== id);
}

export function ensureOverworldLivingActors() {
  if (!store.atlasState) return [];
  const list = getLivingActors();
  const pos = store.atlasState.playerPos || { q: 0, r: 0 };

  // Cull actors too far away or stranded on invalid terrain
  store.atlasState.livingActors = list.filter((a) => {
    if (!a || typeof a.q !== "number" || typeof a.r !== "number") return false;
    if (axialDist(pos, a) > 18) return false;
    return _isValidLandSpot(a.q, a.r);
  });

  const actors = store.atlasState.livingActors;
  const taken = new Set(actors.map((a) => `${wrapQ(a.q)},${a.r}`));
  taken.add(`${wrapQ(pos.q)},${pos.r}`);

  const roadAdj = _buildRoadAdj();
  const roadHexes = [];
  for (const key of roadAdj.keys()) {
    const [qs, rs] = key.split(",");
    const q = Number(qs), r = Number(rs);
    if (!Number.isFinite(q) || !Number.isFinite(r)) continue;
    if (taken.has(`${wrapQ(q)},${r}`)) continue;
    if (!_isValidLandSpot(q, r)) continue;
    const d = axialDist(pos, { q, r });
    if (d >= 2 && d <= 14) roadHexes.push({ q: wrapQ(q), r, d });
  }

  const pickRoadHex = () => {
    const pool = roadHexes.filter((p) => !taken.has(`${p.q},${p.r}`) && !getRoamingEnemyAt(p.q, p.r));
    if (!pool.length) return null;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    taken.add(`${chosen.q},${chosen.r}`);
    return chosen;
  };

  // Up to 2 Traveling Merchant Caravans on roads
  let caravans = actors.filter((a) => a.type === "caravan").length;
  while (caravans < 2) {
    const spot = pickRoadHex();
    if (!spot) break;
    const seed = Math.floor(Math.random() * 1e9) + 1;
    actors.push({
      id: `caravan_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
      type: "caravan",
      name: CARAVAN_NAMES[Math.floor(Math.random() * CARAVAN_NAMES.length)],
      icon: "🚐",
      q: spot.q,
      r: spot.r,
      prevKey: "",
      seed,
      rumored: false
    });
    caravans++;
  }

  // Up to 2 Warden Road Patrols on roads
  let patrols = actors.filter((a) => a.type === "patrol").length;
  while (patrols < 2) {
    const spot = pickRoadHex();
    if (!spot) break;
    actors.push({
      id: `patrol_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
      type: "patrol",
      name: PATROL_NAMES[Math.floor(Math.random() * PATROL_NAMES.length)],
      icon: "🛡️",
      q: spot.q,
      r: spot.r,
      prevKey: "",
      rumored: false,
      salveGiven: false
    });
    patrols++;
  }

  // Up to 3 Friendly Wandering Characters / Roadside Wagons on valid open land
  const wanderTypes = new Set(WANDERER_TEMPLATES.map((t) => t.type));
  let wanderers = actors.filter((a) => wanderTypes.has(a.type)).length;
  let attempts = 0;
  while (wanderers < 3 && attempts < 60) {
    attempts++;
    const dq = Math.floor(Math.random() * 21) - 10;
    const dr = Math.floor(Math.random() * 21) - 10;
    const cq = wrapQ(pos.q + dq), cr = pos.r + dr;
    const d = axialDist(pos, { q: cq, r: cr });
    if (d < 3 || d > 12) continue;
    const k = `${cq},${cr}`;
    if (taken.has(k) || !_isValidLandSpot(cq, cr) || getRoamingEnemyAt(cq, cr)) continue;

    // Prefer variety among active wanderers
    const activeSet = new Set(actors.map((a) => a.type));
    const candidates = WANDERER_TEMPLATES.filter((t) => !activeSet.has(t.type));
    const tpl = (candidates.length ? candidates : WANDERER_TEMPLATES)[Math.floor(Math.random() * (candidates.length || WANDERER_TEMPLATES.length))];
    const actor = {
      id: `${tpl.type}_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
      type: tpl.type,
      name: tpl.name,
      icon: tpl.icon,
      q: cq,
      r: cr,
      prevKey: "",
      rumored: false,
      used: false,
      discount: false
    };
    if (tpl.type === "sellsword") {
      const heroLv = Math.max(1, Number(store.character?.level) || 1);
      const role = Math.random() < 0.5 ? "melee" : "archer";
      const baseHp = role === "melee" ? 12 + (heroLv - 1) * 2 : 9 + (heroLv - 1) * 2;
      actor.feeCopper = 700 + (heroLv - 1) * 200;
      actor.compData = {
        name: "Kael",
        role,
        level: heroLv,
        hp: baseHp,
        maxHp: baseHp,
        atk: 2 + Math.floor((heroLv - 1) / 2),
        dmg: (role === "melee" ? 4 : 3) + Math.floor((heroLv - 1) / 2),
        range: role === "melee" ? 1 : 3,
        loyalty: 65
      };
    }
    actors.push(actor);
    taken.add(k);
    wanderers++;
  }

  return actors;
}

export function tickOverworldLivingActors(playerPos = store.atlasState?.playerPos || { q: 0, r: 0 }) {
  const alerts = [];
  const actors = ensureOverworldLivingActors();
  const roadAdj = _buildRoadAdj();
  const pKey = `${wrapQ(playerPos.q)},${playerPos.r}`;
  const dirs = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

  const occupied = new Set(actors.map((a) => `${wrapQ(a.q)},${a.r}`));

  for (const a of actors) {
    if (!a) continue;
    const curKey = `${wrapQ(a.q)},${a.r}`;

    if (a.type === "caravan" || a.type === "patrol") {
      // Advance along connected road edges
      const nbs = (roadAdj.get(curKey) || []).filter((p) => {
        const k = `${wrapQ(p.q)},${p.r}`;
        if (k === pKey || occupied.has(k)) return false;
        return _isValidLandSpot(p.q, p.r);
      });
      if (nbs.length) {
        const forward = nbs.filter((p) => `${wrapQ(p.q)},${p.r}` !== a.prevKey);
        const pool = forward.length ? forward : nbs;
        const pick = pool[Math.floor(Math.random() * pool.length)];
        occupied.delete(curKey);
        a.prevKey = curKey;
        a.q = wrapQ(pick.q);
        a.r = pick.r;
        occupied.add(`${a.q},${a.r}`);
      }

      // Warden Patrols push roaming land bandits off nearby road hexes
      if (a.type === "patrol" && Array.isArray(store.atlasState?.roamingEnemies)) {
        for (const en of store.atlasState.roamingEnemies) {
          if (!en || en.aquatic) continue;
          const d = axialDist({ q: a.q, r: a.r }, en);
          if (d <= 1) {
            en.aggro = false;
            en.chaseLeft = 0;
            en.cooldown = 4;
            // Push enemy 1 hex away onto an open non-road land hex if possible
            const pushOpts = dirs
              .map(([dq, dr]) => ({ q: wrapQ(en.q + dq), r: en.r + dr }))
              .filter((p) => _isValidLandSpot(p.q, p.r) && axialDist({ q: a.q, r: a.r }, p) > d && `${p.q},${p.r}` !== pKey);
            const fallback = pushOpts.filter((p) => !isRoadHex(p.q, p.r));
            const dest = (fallback.length ? fallback : pushOpts)[0];
            if (dest) {
              en.q = dest.q;
              en.r = dest.r;
            }
            alerts.push(`🛡️ ${a.name} drove ${en.name || "bandits"} back from the road!`);
            break;
          }
        }
      }
    } else if (a.type !== "wagon" && Math.random() < 0.4) {
      // Friendly wanderers stroll gently on open land (wagon stays put)
      const opts = dirs
        .map(([dq, dr]) => ({ q: wrapQ(a.q + dq), r: a.r + dr }))
        .filter((p) => {
          const k = `${p.q},${p.r}`;
          return k !== pKey && !occupied.has(k) && _isValidLandSpot(p.q, p.r) && !getRoamingEnemyAt(p.q, p.r);
        });
      if (opts.length) {
        const pick = opts[Math.floor(Math.random() * opts.length)];
        occupied.delete(curKey);
        a.prevKey = curKey;
        a.q = pick.q;
        a.r = pick.r;
        occupied.add(`${a.q},${a.r}`);
      }
    }
  }

  return alerts;
}

// ============================================================================
// Encounter Resolvers (Crisp, Instant, Zero AI Delay)
// ============================================================================
export function getCaravanItemsForActor(actor) {
  syncCaravanStock(actor?.seed || 1);
  return SHOP_CATALOGS.caravan?.items || [];
}

export function buyCaravanOffer(actor, itemId) {
  syncCaravanStock(actor?.seed || 1);
  const before = getCopper();
  buyShopItem("caravan", itemId);
  const ok = !shopUI.err && (getCopper() !== before || /purchased|bought|ward|rested/i.test(shopUI.msg || ""));
  return { ok, msg: shopUI.msg || (ok ? "Purchased item." : "Could not purchase item.") };
}

export function claimActorRumor(actor) {
  const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
  const nodes = Object.values(store.atlasState?.nodes || {})
    .filter((n) => n && typeof n.q === "number" && typeof n.r === "number" && n.kind !== "home_base" && n.status !== "visited")
    .filter((n) => /ruin|delve|crypt|barrow|castle|keep|tower|cave|shrine|fort/i.test(`${n.kind || ""} ${n.name || ""}`))
    .map((n) => ({ ...n, d: axialDist(pos, n) }))
    .sort((a, b) => a.d - b.d);

  const pick = nodes[0];
  if (!pick) {
    if (actor) actor.rumored = true;
    return { ok: false, msg: "No unexplored ruins or keeps stand close by — push further into the frontier!" };
  }
  const brg = compassBearing(pos, pick);
  const distTxt = fmtMiles(pick.d);
  const leadId = `rumor_actor_${wrapQ(pick.q)}_${pick.r}`;
  if (Array.isArray(store.leads)) {
    store.leads.forEach((l) => { if (l && typeof l === "object") l.tracked = false; });
    const existing = store.leads.find((l) => l && (l.id === leadId || (l.targetQ === pick.q && l.targetR === pick.r)));
    if (existing) {
      existing.tracked = true;
    } else {
      store.leads.unshift({
        id: leadId,
        text: `Road Rumor: Explore ${pick.name}`,
        kind: "rumor",
        status: "active",
        tracked: true,
        targetQ: wrapQ(pick.q),
        targetR: pick.r,
        targetName: pick.name
      });
    }
  }
  store.compassTarget = {
    id: leadId,
    kind: "rumor",
    text: `🧭 ${pick.name}`,
    targetQ: wrapQ(pick.q),
    targetR: pick.r,
    tracked: true
  };
  if (actor) actor.rumored = true;
  saveState();
  return { ok: true, msg: `Marked ${pick.name} (${distTxt} ${brg}) on your compass!`, target: pick };
}

export function resolveHealerAction(actor, action) {
  const c = store.character;
  if (!c) return { ok: false, msg: "No active character." };
  if (action === "mend") {
    const cost = 150;
    if (getCopper() < cost) return { ok: false, msg: `Need ${fmtGP(cost)} for healing salves and poultices.` };
    setCopper(getCopper() - cost);
    c.hp = Math.min(c.maxHp, (c.hp || 0) + 6);
    c.poisoned = false;
    (c.companions || []).forEach((cm) => { if (cm && cm.hp > 0 && !cm.pendingRevival) cm.hp = Math.min(cm.maxHp || cm.hp, cm.hp + 6); });
    _safeHeal();
    saveState();
    return { ok: true, msg: `Sister Maren mends your wounds (+6 HP to party, poison cured).` };
  }
  if (action === "alms") {
    const cost = 200;
    if (getCopper() < cost) return { ok: false, msg: `Need ${fmtGP(cost)} for an offering to the shrine.` };
    setCopper(getCopper() - cost);
    c.ward = { name: "Pilgrim's Blessing", soak: 2, hits: 3 };
    try { restorePlayerSoak(2, c); } catch (_) {}
    try { adjustAlignment(4, 4); } catch (_) {}
    _safeHeal();
    saveState();
    return { ok: true, msg: `Pilgrim's Blessing granted (Soak 2 · 3 hits). Your mercy is noted.` };
  }
  return { ok: false, msg: "Unknown action." };
}

export function resolveBardAction(actor, action) {
  const c = store.character;
  if (!c) return { ok: false, msg: "No active character." };
  if (action === "ballad") {
    const cost = 100;
    if (getCopper() < cost) return { ok: false, msg: `Need ${fmtGP(cost)} to tip the bard.` };
    setCopper(getCopper() - cost);
    (c.companions || []).forEach((cm) => {
      if (!cm) return;
      try { ensureCompanionFields(cm); adjustCompanionLoyalty(cm, 8); }
      catch (_) { cm.loyalty = Math.min(100, (Number(cm.loyalty) || 60) + 8); }
    });
    if (store.chapterGate && typeof store.chapterGate.stallSteps === "number") {
      store.chapterGate.stallSteps = Math.max(0, store.chapterGate.stallSteps - 4);
    }
    _safeHeal();
    saveState();
    return { ok: true, msg: `Finn strikes up a rousing frontier ballad! Companions gained +8 Loyalty.` };
  }
  if (action === "rumor") {
    return claimActorRumor(actor);
  }
  return { ok: false, msg: "Unknown action." };
}

export function countTrapperPelts() {
  const pack = store.character?.slots?.backpack || [];
  let units = 0, totalCopper = 0;
  for (const raw of pack) {
    if (!raw || !String(raw).trim()) continue;
    const { base, count } = parseStackItem(raw);
    if (!PELT_MAT_RE.test(base)) continue;
    units += count;
    totalCopper += Math.round(estimateSellCopper(base) * 1.5) * count;
  }
  return { units, totalCopper };
}

export function resolveTrapperAction(actor, action) {
  const c = store.character;
  const pack = c?.slots?.backpack;
  if (!c || !Array.isArray(pack)) return { ok: false, msg: "No backpack." };
  if (action === "sell_pelts") {
    let units = 0, total = 0;
    for (let i = 0; i < pack.length; i++) {
      const raw = pack[i];
      if (!raw || !String(raw).trim()) continue;
      const { base, count } = parseStackItem(raw);
      if (!PELT_MAT_RE.test(base)) continue;
      units += count;
      total += Math.round(estimateSellCopper(base) * 1.5) * count;
      pack[i] = "";
    }
    if (!units) return { ok: false, msg: "No pelts, hides, haunches, or venom sacs to sell." };
    setCopper(getCopper() + total);
    _safeCoin();
    saveState();
    return { ok: true, units, totalCopper: total, msg: `Sold ${units} wild spoil${units === 1 ? "" : "s"} at bonus rate for +${fmtGP(total)}!` };
  }
  if (action === "buy_tallow") {
    const cost = 150;
    if (getCopper() < cost) return { ok: false, msg: `Need ${fmtGP(cost)}.` };
    const res = addItemToBackpack("Tallow Oil (+2 Lock)", 1);
    if (!res || res.added <= 0) return { ok: false, msg: "Backpack is full." };
    setCopper(getCopper() - cost);
    _safeCoin();
    saveState();
    return { ok: true, msg: `Bought Tallow Oil (+2 Lock) for ${fmtGP(cost)}.` };
  }
  if (action === "buy_venom") {
    const cost = 200;
    if (getCopper() < cost) return { ok: false, msg: `Need ${fmtGP(cost)}.` };
    const res = addItemToBackpack("Venom Coating (+2 DMG)", 1);
    if (!res || res.added <= 0) return { ok: false, msg: "Backpack is full." };
    setCopper(getCopper() - cost);
    _safeCoin();
    saveState();
    return { ok: true, msg: `Bought Venom Coating (+2 DMG) for ${fmtGP(cost)}.` };
  }
  if (action === "buy_chart") {
    const cost = 300;
    if (getCopper() < cost) return { ok: false, msg: `Need ${fmtGP(cost)}.` };
    const r = claimActorRumor(actor);
    if (!r.ok) return r;
    setCopper(getCopper() - cost);
    if (r.target) revealOverworldAround(r.target.q, r.target.r, 1);
    _safeCoin();
    saveState();
    return { ok: true, msg: `Bought regional chart for ${fmtGP(cost)} — ${r.msg}` };
  }
  return { ok: false, msg: "Unknown action." };
}

export function resolveSellswordAction(actor, action, rollTotal = 0) {
  const c = store.character;
  if (!c || !actor?.compData) return { ok: false, msg: "Sellsword already departed." };
  if (action === "persuade") {
    if (actor.persuaded) return { ok: false, msg: "You already bargained with Kael." };
    actor.persuaded = true;
    if (rollTotal >= 12) {
      actor.feeCopper = Math.max(100, Math.round((actor.feeCopper || 700) / 2));
      actor.discount = true;
      saveState();
      return { ok: true, msg: `Persuasion succeeded (${rollTotal} vs DC 12)! Fee halved to ${fmtGP(actor.feeCopper)}.` };
    }
    saveState();
    return { ok: false, msg: `Kael shrugs off the pitch (${rollTotal} vs DC 12). Full fee stands: ${fmtGP(actor.feeCopper)}.` };
  }
  if (action === "hire") {
    if ((c.companions || []).length >= getMaxCompanions()) {
      return { ok: false, msg: `Your party is full (${c.companions.length}/${getMaxCompanions()}). Station or dismiss someone first.` };
    }
    const fee = Math.max(0, Number(actor.feeCopper) || 700);
    if (getCopper() < fee) return { ok: false, msg: `Need ${fmtGP(fee)} to hire ${actor.compData.name}.` };
    setCopper(getCopper() - fee);
    const hydrated = {
      ...actor.compData,
      upkeepCopper: getCompanionUpkeep(actor.compData),
      stepsWithParty: 0
    };
    c.companions.push(hydrated);
    removeLivingActor(actor.id);
    _safeCoin();
    saveState();
    return { ok: true, hired: true, msg: `${hydrated.name} (${hydrated.role}) joined your party!` };
  }
  return { ok: false, msg: "Unknown action." };
}

export function resolvePatrolAction(actor, action) {
  const c = store.character;
  if (!c) return { ok: false, msg: "No active character." };
  let alignLbl = "Neutral";
  let hostile = false;
  try {
    const info = getAlignmentInfo(c);
    alignLbl = info?.label || "Neutral";
    hostile = /evil|infamous|outlaw|wicked/i.test(alignLbl);
  } catch (_) {}
  if (hostile) {
    return { ok: false, msg: `The Wardens eye you coldly (${alignLbl}). "Keep moving, traveler, and stay out of trouble."` };
  }
  if (action === "salve") {
    if (actor.salveGiven) return { ok: false, msg: "The patrol already shared their spare bandages." };
    actor.salveGiven = true;
    c.hp = Math.min(c.maxHp, (c.hp || 0) + 2);
    _safeHeal();
    saveState();
    return { ok: true, msg: `A Warden shares clean linen (+2 HP). "Safe travels along the king's road."` };
  }
  if (action === "rumor") {
    return claimActorRumor(actor);
  }
  return { ok: false, msg: "Unknown action." };
}

export function resolveWagonAction(actor, action, rollTotal = 0) {
  const c = store.character;
  if (!c || !actor) return { ok: false, msg: "No wagon found." };
  if (action === "help") {
    removeLivingActor(actor.id);
    if (rollTotal >= 11) {
      setCopper(getCopper() + 150);
      try { adjustAlignment(4, 3); } catch (_) {}
      const r = claimActorRumor(null);
      _safeCoin();
      saveState();
      return { ok: true, removed: true, msg: `Helped right the wheel (${rollTotal} vs DC 11)! Earned +1.50 GP${r.ok ? ` & ${r.msg}` : "."}` };
    }
    saveState();
    return { ok: false, removed: true, msg: `You strain against the axle (${rollTotal} vs DC 11), but the driver waves you on in thanks anyway.` };
  }
  if (action === "salvage") {
    removeLivingActor(actor.id);
    if (rollTotal >= 12) {
      addItemToBackpack("Travel Rations (+4 HP)", 1);
      setCopper(getCopper() + 80);
      try { adjustAlignment(-2, -3); } catch (_) {}
      _safeCoin();
      saveState();
      return { ok: true, removed: true, msg: `Salvaged +0.80 GP & Travel Rations from the spilled crate (${rollTotal} vs DC 12).` };
    }
    saveState();
    return {
      ok: false,
      removed: true,
      ambush: true,
      msg: `Bandits were watching the wreck (${rollTotal} vs DC 12)! Ready your weapon!`
    };
  }
  return { ok: false, msg: "Unknown action." };
}
