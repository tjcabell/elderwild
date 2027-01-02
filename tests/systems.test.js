import "./setup-env.js";
import test from "node:test";
import assert from "node:assert/strict";

import {
  store,
  createCharacter,
  saveState,
  loadState,
  wipeSave,
  selectDrawerHistory,
  ensureChapterGate,
  getStoryStallMeta,
  resetChapterStall,
  getCompanionLeaveChance,
  recordChapterChecklistProgress,
  loadSettings,
  getSettings,
  saveSettings,
  resolveMovementKey,
  getCopper,
  setCopper,
  getWeaponCategory,
  canHandsCoexist,
  getEquippedWeaponType,
  equipHandItemSafely,
  enforceWeaponExclusivity,
  SWORD_XP_PER_TECH,
  SWORD_TECH_DEFS,
  getSwordSkillInfo,
  learnSwordTech,
  setPreparedSwordTech,
  BOW_XP_PER_TECH,
  BOW_TECH_DEFS,
  hasBowEquipped,
  getBowSkillInfo,
  learnBowTech,
  setPreparedBowTech,
  DAGGER_XP_PER_TECH,
  DAGGER_TECH_DEFS,
  hasDaggerEquipped,
  getDaggerSkillInfo,
  learnDaggerTech,
  setPreparedDaggerTech,
  awardXP
} from "../static/js/state.js";
import { SHOP_CATALOGS } from "../static/js/economy.js";
import {
  GUIDE_NAME,
  GUIDE_LORE_POOL,
  GUIDE_TIP_POOL,
  GUIDE_PACING,
  spokenBearing,
  spokenMiles,
  sanitizeForSpeech,
  resetGuideHistory,
  pickNextGuideBeat
} from "../static/js/alden.js";
import {
  isShelteredFromWeather,
  hasWeatherProtection,
  getWeatherEffects,
  getOverworldWeatherState,
  getTimeOfDayState,
  advanceOverworldTime,
  advanceTimeToDawn,
  TIME_CYCLE_STEPS
} from "../static/js/weather.js";
import {
  RADAR_RANGES,
  RADAR_FILTER_KEYS,
  getRadarState,
  setRadarCollapsed,
  cycleRadarRange,
  setRadarFilter,
  toggleRadarFilter,
  resetRadarStateForTests,
  computeRadarBlips,
  drawRadarCanvas
} from "../static/js/radar-compass.js";
import {
  getOpeningTownHex,
  clampWorldMapView,
  projectWorldMapHex,
  unprojectWorldMapPx,
  collectWorldMapPins
} from "../static/js/ui-modals.js";
import {
  ACTOR_TYPES,
  ensureOverworldLivingActors,
  tickOverworldLivingActors,
  resolveHealerAction,
  resolveBardAction,
  resolveTrapperAction,
  resolveWagonAction
} from "../static/js/overworld-life.js";
import { weaponInfo } from "../static/js/combat.js";
import {
  HOME_BASE_RELOCATE_COST_COPPER,
  getHomeBase,
  syncHomeBaseNode,
  canFoundHomeBaseAt,
  foundOrUnpackHomeBase,
  packUpHomeBaseInPerson,
  upgradeHomeBaseTier,
  depositPackSlotToStash,
  withdrawStashSlotToPack,
  stashAllCraftingMats,
  depositCopperToVault,
  withdrawCopperFromVault,
  stationCompanionAtHome,
  recallCompanionFromHome,
  restAtHomeBase,
  craftHomeBaseRecipe,
  canRespawnAtHomeBase,
  toggleHomeBaseRespawn
} from "../static/js/homebase.js";
import {
  viewState,
  axialDist,
  ensureStarterVillage,
  pickStarterOverworldHex,
  getOverworldHexInfo,
  classifyWaterKind,
  biomeAt,
  isOverworldWaterHex,
  canAquaticEnemyEnterHex,
  canRoamingEnemyEnterHex,
  ensureOverworldRoamingEnemies,
  tickOverworldRoamingEnemies,
  getOverworldRoadEdges,
  isRoadHex,
  wrapQ
} from "../static/js/world.js";
import {
  extractDebtItemName,
  createResurrectionDebtContract,
  getDebtLead
} from "../static/js/resurrection-debt.js";
import {
  buildCampgroundScene,
  pickCampAmbushEnemies
} from "../static/js/campground.js";
import { shopUI, renderShopHTML, renderCampHTML, tickCompanionOverworld } from "../static/js/economy.js";
import { preloadDMVoice, getSfxVolume, setSfxVolume, isSfxMuted, toggleSfx } from "../static/js/audio.js";

test("resurrection debt parses item names and creates tracked debt contracts", () => {
  localStorage.clear();
  wipeSave();
  createCharacter("Rowan", "Human", "Vanguard", { STR: 14, DEX: 12, CON: 14, INT: 10, WIS: 10, CHA: 10 });

  assert.equal(
    extractDebtItemName("Gather Bog Iron Herb from the Marsh for Mother Verna"),
    "Bog Iron Herb"
  );

  const lead = createResurrectionDebtContract("Silver Moss");
  assert.ok(lead);
  assert.equal(lead.debtContract, true);
  assert.equal(lead.debtItem, "Silver Moss");
  assert.equal(getDebtLead()?.id, lead.id);
});

test("campground builder creates campfire clearing and biome-matched ambush packs", () => {
  localStorage.clear();
  wipeSave();
  createCharacter("Rowan", "Human", "Vanguard", { STR: 14, DEX: 12, CON: 14, INT: 10, WIS: 10, CHA: 10 });

  buildCampgroundScene({ q: 2, r: 0 });
  assert.equal(viewState.isCampScene, true);
  assert.equal(viewState.cols, 13);
  assert.equal(viewState.rows, 9);
  assert.ok(viewState.campData?.fireHex && viewState.campData?.tentHex && viewState.escapeHex);

  const foes = pickCampAmbushEnemies("forest");
  assert.ok(Array.isArray(foes) && foes.length >= 1);
  assert.ok(foes[0].name && foes[0].hp > 0);
});

test("renderShopHTML resets sticky tab across venues and formats GP once with level-scaled cap", () => {
  localStorage.clear();
  wipeSave();
  createCharacter("Rowan", "Human", "Vanguard", { STR: 14, DEX: 12, CON: 14, INT: 10, WIS: 10, CHA: 10 });
  store.character.level = 1;
  shopUI.lastVenue = "tavern";
  shopUI.tab = "hire";

  // Switching to Castle Armory (no Hire tab) must reset to Buy and render items
  store.activeVenue = "castle_armory";
  const html = renderShopHTML();
  assert.equal(shopUI.tab, "buy");
  assert.ok(html.includes("Garrison Arming Sword"));
  assert.ok(!html.includes("1.50 GP (1.50 GP)"));
  assert.ok(html.includes("1.50 GP"));

  // Tavern shows level-scaled cap 0/1 (not hardcoded 0/3)
  store.activeVenue = "tavern";
  const tavHtml = renderShopHTML();
  assert.ok(tavHtml.includes("Hire (0/1)"));
});

test("ensureStarterVillage spawns a road-connected village within 6 hexes across seeds", () => {
  const seeds = [101, 2024, 3333, 7777, 12345, 23456, 34567, 45678, 56789, 88888];
  for (const seed of seeds) {
    localStorage.clear();
    wipeSave();
    createCharacter("Rowan", "Human", "Vanguard", { STR: 14, DEX: 12, CON: 14, INT: 10, WIS: 10, CHA: 10 });
    store.atlasState.worldSeed = seed;

    const village = ensureStarterVillage();
    assert.ok(village, `Expected starter village for seed ${seed}`);
    assert.equal(village.kind, "town");
    assert.equal(village.status, "discovered");

    const dist = axialDist({ q: 0, r: 0 }, village);
    assert.ok(dist >= 4 && dist <= 6, `Expected dist 4..6 for seed ${seed}, got ${dist}`);

    const vInfo = getOverworldHexInfo(village.q, village.r);
    assert.equal(vInfo.impassable, false, `Village should be passable for seed ${seed}`);
    assert.equal(classifyWaterKind(vInfo), "none", `Village should not be on water for seed ${seed}`);

    const edges = getOverworldRoadEdges();
    assert.ok(edges.length > 0, `Expected road segments for seed ${seed}`);
    assert.equal(isRoadHex(0, 0), true, `Expected Aldervale on road for seed ${seed}`);
    assert.equal(isRoadHex(village.q, village.r), true, `Expected starter village on road for seed ${seed}`);

    // Verify connected road path from Aldervale (0,0) to starter village
    const adj = new Map();
    for (const e of edges) {
      const k1 = `${wrapQ(e.a.q)},${e.a.r}`;
      const k2 = `${wrapQ(e.b.q)},${e.b.r}`;
      if (!adj.has(k1)) adj.set(k1, []);
      if (!adj.has(k2)) adj.set(k2, []);
      adj.get(k1).push(k2);
      adj.get(k2).push(k1);
    }
    const startKey = "0,0";
    const goalKey = `${wrapQ(village.q)},${village.r}`;
    const seen = new Set([startKey]);
    const queue = [startKey];
    let connected = false;
    while (queue.length) {
      const cur = queue.shift();
      if (cur === goalKey) { connected = true; break; }
      for (const nxt of (adj.get(cur) || [])) {
        if (!seen.has(nxt)) { seen.add(nxt); queue.push(nxt); }
      }
    }
    assert.equal(connected, true, `Expected connected frontier road to starter village for seed ${seed}`);

    const startHex = pickStarterOverworldHex(village);
    assert.equal(axialDist({ q: 0, r: 0 }, startHex), 1);
    const sInfo = getOverworldHexInfo(startHex.q, startHex.r);
    assert.equal(sInfo.impassable, false);
    assert.equal(classifyWaterKind(sInfo), "none");
  }
});

test("preloadDMVoice caches clips and deduplicates concurrent requests", async () => {
  const origFetch = globalThis.fetch;
  let fetchCount = 0;
  globalThis.fetch = async () => {
    fetchCount += 1;
    await new Promise((r) => setTimeout(r, 15));
    return {
      ok: true,
      blob: async () => new Blob(["RIFFFAKEWAV"], { type: "audio/wav" })
    };
  };
  try {
    const line = "Preload test line for Alden the Grey.";
    const [b1, b2] = await Promise.all([
      preloadDMVoice(line, { force: true }),
      preloadDMVoice(line, { force: true })
    ]);
    assert.ok(b1 && b1.size > 0);
    assert.equal(b1, b2);
    assert.equal(fetchCount, 1);

    const b3 = await preloadDMVoice(line, { force: true });
    assert.equal(b3, b1);
    assert.equal(fetchCount, 1);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("selectDrawerHistory never stacks consecutive DM entries and respects drawerHistoryStart", () => {
  const hist = [
    "Player: Examine the carved runestone.",
    "DM: You lean close to decipher the faint carvings, but the stone discharges a jolt of raw arcane static.",
    "DM: \"You've got my blade,\" Pip, Street Urchin agrees readily (rolled 20 vs DC 12)."
  ];

  // Consecutive DM entries: only the newest DM entry renders in latest, earlier stays in Story Log
  const r1 = selectDrawerHistory(hist, 0);
  assert.deepEqual(r1.latest, [hist[2]]);
  assert.deepEqual(r1.earlier, [hist[0], hist[1]]);

  // Trailing Player entry awaiting DM reply: latest stays empty so prior DM narration does not leak
  const awaiting = [...hist, "Player: Ask Pip about the road."];
  const r2 = selectDrawerHistory(awaiting, 0);
  assert.deepEqual(r2.latest, []);
  assert.equal(r2.earlier.length, 4);

  // Advancing drawerHistoryStart to hist.length clears latest until a new DM entry arrives
  const r3 = selectDrawerHistory(hist, hist.length);
  assert.deepEqual(r3.latest, []);
  assert.equal(r3.earlier.length, 3);

  const afterReply = [...hist, "DM: Pip nods toward the eastern road."];
  const r4 = selectDrawerHistory(afterReply, hist.length);
  assert.deepEqual(r4.latest, [afterReply[3]]);
  assert.deepEqual(r4.earlier, hist);

  // Reloading a save initializes _drawerHistoryStart to history.length so stale DM text never flashes
  localStorage.clear();
  wipeSave();
  createCharacter("Rowan", "Human", "Vanguard", { STR: 14, DEX: 12, CON: 14, INT: 10, WIS: 10, CHA: 10 });
  store.history = [...hist];
  saveState();
  store._drawerHistoryStart = 0;
  assert.equal(loadState(), true);
  assert.equal(store._drawerHistoryStart, hist.length);
  const reloaded = selectDrawerHistory(store.history, store._drawerHistoryStart);
  assert.deepEqual(reloaded.latest, []);
  assert.deepEqual(reloaded.earlier, hist);
});

test("roaming overworld enemies are blocked from water hexes and culled if stranded in water", () => {
  localStorage.clear();
  wipeSave();
  createCharacter("Rowan", "Human", "Vanguard", { STR: 14, DEX: 12, CON: 14, INT: 10, WIS: 10, CHA: 10 });
  store.atlasState.worldSeed = 1337;

  // Locate real sea, lake, and river/ford hexes and an adjacent land->water pair
  const found = { sea: null, lake: null, riverOrFord: null };
  let shorePair = null;
  const dirs = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
  for (let r = -45; r <= 45; r++) {
    for (let q = -60; q <= 60; q++) {
      const b = biomeAt(q, r);
      if (b === "sea" && !found.sea) found.sea = { q: wrapQ(q), r };
      if (b === "lake" && !found.lake) found.lake = { q: wrapQ(q), r };
      if ((b === "river" || b === "ford") && !found.riverOrFord) found.riverOrFord = { q: wrapQ(q), r };
      if (!shorePair && canRoamingEnemyEnterHex(q, r)) {
        for (const [dq, dr] of dirs) {
          const nq = wrapQ(q + dq), nr = r + dr;
          if (isOverworldWaterHex(nq, nr)) {
            shorePair = { land: { q: wrapQ(q), r }, water: { q: nq, r: nr } };
            break;
          }
        }
      }
      if (found.sea && found.lake && found.riverOrFord && shorePair) break;
    }
    if (found.sea && found.lake && found.riverOrFord && shorePair) break;
  }

  assert.ok(found.sea, "Expected to locate a sea hex");
  assert.ok(found.lake, "Expected to locate a lake hex");
  assert.ok(found.riverOrFord, "Expected to locate a river or ford hex");
  assert.ok(shorePair, "Expected to locate an adjacent land/water pair");

  for (const hex of [found.sea, found.lake, found.riverOrFord]) {
    assert.equal(isOverworldWaterHex(hex.q, hex.r), true);
    assert.equal(canRoamingEnemyEnterHex(hex.q, hex.r), false);
  }

  // Stranded enemy on water is culled, and spawns never land on water
  store.atlasState.playerPos = { q: shorePair.water.q, r: shorePair.water.r };
  store.character.transport = { mode: "boat" };
  store.atlasState.roamingEnemies = [
    { id: "stranded_water", name: "Bandit Scout", q: found.sea.q, r: found.sea.r, aggro: false, chaseLeft: 0, cooldown: 0, enemies: [] }
  ];
  ensureOverworldRoamingEnemies();
  assert.equal(store.atlasState.roamingEnemies.some((e) => e.id === "stranded_water"), false);
  for (const e of store.atlasState.roamingEnemies.filter((x) => !x.aquatic)) {
    assert.equal(isOverworldWaterHex(e.q, e.r), false);
  }

  // Chasing enemy adjacent to player in a boat must NOT enter water
  store.atlasState.roamingEnemies = [
    { id: "shore_chaser", name: "Raider", q: shorePair.land.q, r: shorePair.land.r, aggro: true, chaseLeft: 4, maxChase: 5, cooldown: 0, enemies: [] }
  ];
  const res = tickOverworldRoamingEnemies(shorePair.water);
  const chaser = store.atlasState.roamingEnemies.find((e) => e.id === "shore_chaser");
  assert.ok(chaser);
  assert.equal(res.caughtBy, null);
  assert.equal(isOverworldWaterHex(chaser.q, chaser.r), false);
});

test("story stall pressure erodes companion loyalty, raises leave chance, and resets on progress", () => {
  localStorage.clear();
  wipeSave();
  createCharacter("Rowan", "Human", "Vanguard", { STR: 14, DEX: 12, CON: 14, INT: 10, WIS: 10, CHA: 10 });
  store.character.copper = 10000;
  store.character.companions = [
    { name: "Pip", role: "melee", hp: 10, maxHp: 10, atk: 2, dmg: 3, range: 1, loyalty: 60, level: 1, stepsWithParty: 0 }
  ];
  store.chapterGate = null;
  store.pendingLeave = null;
  store.story = { era: 1, index: 0, finished: false };
  const gate = ensureChapterGate();

  // Tier progression checks
  gate.stallSteps = 0;
  assert.equal(getStoryStallMeta(gate).tier, 0);
  assert.equal(getStoryStallMeta(gate).label, "Focused");
  const baseLeave = getCompanionLeaveChance(store.character.companions[0], 0.03);

  gate.stallSteps = 17;
  const restlessMeta = getStoryStallMeta(gate);
  assert.equal(restlessMeta.tier, 1);
  assert.equal(restlessMeta.label, "Restless");
  assert.equal(restlessMeta.decayStep, 8);
  assert.equal(restlessMeta.decayAmt, 1);
  const restlessLeave = getCompanionLeaveChance(store.character.companions[0], 0.03);
  assert.ok(restlessLeave > baseLeave);

  gate.stallSteps = 30;
  const impatientMeta = getStoryStallMeta(gate);
  assert.equal(impatientMeta.tier, 2);
  assert.equal(impatientMeta.label, "Impatient");
  assert.equal(impatientMeta.decayStep, 4);
  assert.equal(impatientMeta.decayAmt, 1);

  gate.stallSteps = 45;
  const losingMeta = getStoryStallMeta(gate);
  assert.equal(losingMeta.tier, 3);
  assert.equal(losingMeta.label, "Losing Faith");
  assert.equal(losingMeta.decayStep, 2);
  assert.equal(losingMeta.decayAmt, 1);
  assert.ok(getCompanionLeaveChance(store.character.companions[0], 0.03) > restlessLeave);

  // Finished story disables stall pressure
  store.story.finished = true;
  assert.equal(getStoryStallMeta(gate).tier, 0);
  store.story.finished = false;

  // Ticking while stalled emits warning, drains loyalty, and keeps horse upkeep free
  gate.stallSteps = 16;
  gate.stallWarnStage = 0;
  store.character.transport = { mode: "horse" };
  store.character.companions[0].loyalty = 60;
  const origRand = Math.random;
  Math.random = () => 0.99; // prevent leave roll from interrupting loyalty check
  try {
    const t1 = tickCompanionOverworld(); // step 17 -> Restless warning
    assert.equal(t1.paidCopper, 0);
    assert.ok(t1.warning && t1.warning.includes("Pip"));
    assert.equal(gate.stallSteps, 17);

    tickCompanionOverworld(); // 18
    tickCompanionOverworld(); // 19
    tickCompanionOverworld(); // 20 -> no decay yet at 4x slower rate
    assert.equal(store.character.companions[0].loyalty, 60);
    tickCompanionOverworld(); // 21
    tickCompanionOverworld(); // 22
    tickCompanionOverworld(); // 23
    tickCompanionOverworld(); // 24 -> (24 - 16) % 8 === 0 => -1 loyalty
    assert.equal(store.character.companions[0].loyalty, 59);
  } finally {
    Math.random = origRand;
  }

  // Making chapter checklist progress resets stall pressure and boosts loyalty
  const loyBefore = store.character.companions[0].loyalty;
  recordChapterChecklistProgress("pickpocket_success", 1);
  assert.equal(gate.stallSteps, 0);
  assert.equal(gate.stallWarnStage, 0);
  assert.ok(store.character.companions[0].loyalty > loyBefore);

  // Direct resetChapterStall also clears counters and boosts loyalty
  gate.stallSteps = 32;
  gate.stallWarnStage = 2;
  resetChapterStall(4);
  assert.equal(gate.stallSteps, 0);
  assert.equal(gate.stallWarnStage, 0);
});

test("aquatic sea monsters live exclusively in water, chase boats, and break off on land", () => {
  localStorage.clear();
  wipeSave();
  createCharacter("Rowan", "Human", "Vanguard", { STR: 14, DEX: 12, CON: 14, INT: 10, WIS: 10, CHA: 10 });
  store.atlasState.worldSeed = 1337;

  // Locate sea, lake, river, ford, and adjacent water->water / water->land pairs
  let seaHex = null, lakeHex = null, riverHex = null, fordHex = null;
  let waterPair = null, shorePair = null;
  const dirs = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
  for (let r = -45; r <= 45; r++) {
    for (let q = -60; q <= 60; q++) {
      const wq = wrapQ(q);
      const b = biomeAt(wq, r);
      if (b === "sea" && !seaHex) seaHex = { q: wq, r };
      if (b === "lake" && !lakeHex) lakeHex = { q: wq, r };
      if (b === "river" && !riverHex) riverHex = { q: wq, r };
      if (b === "ford" && !fordHex) fordHex = { q: wq, r };
      if (canAquaticEnemyEnterHex(wq, r)) {
        for (const [dq, dr] of dirs) {
          const nq = wrapQ(wq + dq), nr = r + dr;
          if (!waterPair && canAquaticEnemyEnterHex(nq, nr)) {
            waterPair = { a: { q: wq, r }, b: { q: nq, r: nr } };
          }
          if (!shorePair && canRoamingEnemyEnterHex(nq, nr, false)) {
            shorePair = { water: { q: wq, r }, land: { q: nq, r: nr } };
          }
        }
      }
      if (seaHex && lakeHex && riverHex && fordHex && waterPair && shorePair) break;
    }
    if (seaHex && lakeHex && riverHex && fordHex && waterPair && shorePair) break;
  }

  assert.ok(seaHex && lakeHex && riverHex && waterPair && shorePair);
  assert.equal(canAquaticEnemyEnterHex(seaHex.q, seaHex.r), true);
  assert.equal(canAquaticEnemyEnterHex(lakeHex.q, lakeHex.r), true);
  assert.equal(canAquaticEnemyEnterHex(riverHex.q, riverHex.r), true);
  if (fordHex) assert.equal(canAquaticEnemyEnterHex(fordHex.q, fordHex.r), false);
  assert.equal(canAquaticEnemyEnterHex(shorePair.land.q, shorePair.land.r), false);
  assert.equal(canRoamingEnemyEnterHex(shorePair.land.q, shorePair.land.r, true), false);

  // Culls aquatic enemies stranded on dry land, spawns new aquatic sea monsters only in water
  store.atlasState.playerPos = { q: seaHex.q, r: seaHex.r };
  store.character.transport = { mode: "boat" };
  store.atlasState.roamingEnemies = [
    { id: "beached_serpent", name: "Abyssal Sea Serpent", aquatic: true, q: shorePair.land.q, r: shorePair.land.r, aggro: false, chaseLeft: 0, cooldown: 0, enemies: [] }
  ];
  ensureOverworldRoamingEnemies();
  assert.equal(store.atlasState.roamingEnemies.some((e) => e.id === "beached_serpent"), false);
  const aqList = store.atlasState.roamingEnemies.filter((e) => e.aquatic);
  assert.ok(aqList.length > 0, "Expected aquatic sea monsters near sea hex");
  for (const m of aqList) {
    assert.equal(canAquaticEnemyEnterHex(m.q, m.r), true);
  }

  // Aquatic sea monster catches a player sailing in adjacent water
  store.atlasState.playerPos = { q: waterPair.b.q, r: waterPair.b.r };
  store.atlasState.roamingEnemies = [
    { id: "sea_hunter", name: "Kraken Spawn", aquatic: true, q: waterPair.a.q, r: waterPair.a.r, aggro: true, chaseLeft: 4, maxChase: 5, cooldown: 0, enemies: [] }
  ];
  const chaseWater = tickOverworldRoamingEnemies(waterPair.b);
  assert.equal(chaseWater.caughtBy?.id, "sea_hunter");

  // Aquatic sea monster breaks off chase when player steps onto dry land
  store.character.transport = { mode: "foot" };
  store.atlasState.playerPos = { q: shorePair.land.q, r: shorePair.land.r };
  store.atlasState.roamingEnemies = [
    { id: "shore_serpent", name: "Loch Serpent", aquatic: true, q: shorePair.water.q, r: shorePair.water.r, aggro: true, chaseLeft: 4, maxChase: 5, cooldown: 0, enemies: [] }
  ];
  const chaseLand = tickOverworldRoamingEnemies(shorePair.land);
  const serpent = store.atlasState.roamingEnemies.find((e) => e.id === "shore_serpent");
  assert.ok(serpent);
  assert.equal(chaseLand.caughtBy, null);
  assert.equal(serpent.aggro, false);
  assert.equal(canAquaticEnemyEnterHex(serpent.q, serpent.r), true);
});

test("settings persistence, clamping, SFX volume controls, and WASD alternating hex movement", () => {
  localStorage.clear();
  const def = loadSettings();
  assert.equal(def.textScale, 1.0);
  assert.equal(def.moveScheme, "qea");

  // Clamping & validation
  const clamped = saveSettings({ textScale: 2.5, moveScheme: "wasd" });
  assert.equal(clamped.textScale, 1.35);
  assert.equal(clamped.moveScheme, "wasd");
  assert.equal(getSettings().textScale, 1.35);
  assert.equal(loadSettings().moveScheme, "wasd");

  const low = saveSettings({ textScale: 0.4, moveScheme: "invalid" });
  assert.equal(low.textScale, 0.85);
  assert.equal(low.moveScheme, "qea");

  // SFX volume & mute controls
  assert.equal(setSfxVolume(1.5), 1);
  assert.equal(getSfxVolume(), 1);
  assert.equal(setSfxVolume(0.35), 0.35);
  assert.equal(isSfxMuted(), false);
  assert.equal(toggleSfx(), false);
  assert.equal(isSfxMuted(), true);
  assert.equal(toggleSfx(), true);
  assert.equal(isSfxMuted(), false);

  // QEA/ZDC mode passes through 6 hex keys and ignores W/S and Arrow keys
  assert.equal(resolveMovementKey("q", "qea"), "q");
  assert.equal(resolveMovementKey("c", "qea"), "c");
  assert.equal(resolveMovementKey("w", "qea"), null);
  assert.equal(resolveMovementKey("s", "qea"), null);
  assert.equal(resolveMovementKey("ArrowUp", "qea"), null);
  assert.equal(resolveMovementKey("ArrowDown", "qea"), null);
  assert.equal(resolveMovementKey("ArrowLeft", "qea"), null);
  assert.equal(resolveMovementKey("ArrowRight", "qea"), null);

  // WASD mode alternates NW<->NE on W/ArrowUp and SW<->SE on S/ArrowDown with obstacle fallback
  const alt = { northNext: 0, southNext: 0 };
  assert.equal(resolveMovementKey("w", "wasd", alt), "q");
  assert.equal(resolveMovementKey("ArrowUp", "wasd", alt), "e");
  assert.equal(resolveMovementKey("w", "wasd", alt), "q");
  assert.equal(resolveMovementKey("s", "wasd", alt), "z");
  assert.equal(resolveMovementKey("ArrowDown", "wasd", alt), "c");
  assert.equal(resolveMovementKey("a", "wasd", alt), "a");
  assert.equal(resolveMovementKey("ArrowLeft", "wasd", alt), "a");
  assert.equal(resolveMovementKey("d", "wasd", alt), "d");
  assert.equal(resolveMovementKey("ArrowRight", "wasd", alt), "d");
  assert.equal(resolveMovementKey("q", "wasd", alt), null);

  // When preferred diagonal is blocked, picks the open diagonal and flips state
  const altObs = { northNext: 0, southNext: 0 };
  const picked = resolveMovementKey("w", "wasd", altObs, (k) => k === "e");
  assert.equal(picked, "e");
  assert.equal(altObs.northNext, 0);
  const altArrowObs = { northNext: 0, southNext: 0 };
  assert.equal(resolveMovementKey("ArrowUp", "wasd", altArrowObs, (k) => k === "e"), "e");
  assert.equal(altArrowObs.northNext, 0);
});

test("renderCampHTML reserves close-button space and avoids duplicating HP in buffs row", () => {
  localStorage.clear();
  wipeSave();
  createCharacter("Rowan", "Human", "Vanguard", { STR: 14, DEX: 12, CON: 14, INT: 10, WIS: 10, CHA: 10 });
  store.character.hp = store.character.maxHp;
  store.character.poisoned = false;
  store.character.venomCoating = 0;
  store.character.tallowOil = 0;
  store.character.ward = null;
  viewState.campState = { restedThisCamp: false, ambushCleared: false, watchfireLit: false, tab: "rest", riskPct: 0, msg: "", err: false };

  const html = renderCampHTML();
  assert.ok(html.includes("shop-panel-head"));
  assert.ok(html.includes("No active buffs or conditions."));
  assert.ok(!html.includes("Craft Supplies"));
  assert.ok(html.includes("Rest (Full HP)"));
  assert.ok(html.includes("Quiet ground — 0% ambush risk."));
});

function _findTwoWildLandHexes() {
  const found = [];
  for (let r = -12; r <= 12 && found.length < 2; r++) {
    for (let q = -12; q <= 12 && found.length < 2; q++) {
      const info = getOverworldHexInfo(q, r);
      if (info && !info.isLandmark && !info.impassable && !isOverworldWaterHex(q, r, info)) {
        if (!found.some((p) => p.q === info.q && p.r === info.r)) {
          found.push({ q: info.q, r: info.r });
        }
      }
    }
  }
  return found;
}

test("home base founding, validation, persistence, stash, and stash+pack crafting", () => {
  localStorage.clear();
  wipeSave();
  createCharacter("Alder", "Human", "Vanguard", { STR: 14, DEX: 12, CON: 14, INT: 10, WIS: 10, CHA: 10 });
  const [hexA] = _findTwoWildLandHexes();
  assert.ok(hexA, "Expected an open wild land hex");

  // Cannot found on landmark (Aldervale at 0,0)
  assert.equal(canFoundHomeBaseAt(0, 0).ok, false);

  // Found on open wild hex
  const f = foundOrUnpackHomeBase(hexA.q, hexA.r, "Cedar Keep");
  assert.equal(f.ok, true);
  assert.equal(store.atlasState.nodes.home_base?.kind, "home_base");
  assert.equal(store.atlasState.nodes.home_base?.name, "Cedar Keep");

  // Cannot found a second settlement while placed
  assert.equal(canFoundHomeBaseAt(hexA.q + 1, hexA.r).ok, false);

  // Stash deposit, stashAllCraftingMats, and withdraw
  store.character.slots.backpack = [
    "Wolf Pelt x2",
    "Iron Greatsword",
    "Healing Salve x2",
    "", "", "", "", "", "", ""
  ];
  const matRes = stashAllCraftingMats();
  assert.equal(matRes.ok, true);
  assert.equal(matRes.count, 2);
  assert.equal(store.character.slots.backpack[0], "");

  assert.equal(depositPackSlotToStash(1).ok, true);
  assert.equal(store.character.slots.backpack[1], "");

  // Save/load round-trip preserves homeBase and node
  saveState();
  store.character = null;
  store.homeBase = null;
  store.atlasState.nodes = {};
  assert.equal(loadState(), true);
  syncHomeBaseNode();
  const hb = getHomeBase();
  assert.equal(hb.name, "Cedar Keep");
  assert.equal(hb.stash.length, 2);
  assert.equal(store.atlasState.nodes.home_base?.name, "Cedar Keep");

  // Withdraw back to pack
  assert.equal(withdrawStashSlotToPack(1).ok, true);
  assert.ok(store.character.slots.backpack.includes("Iron Greatsword"));

  // Craft Focus Polish is locked at Tier 1, unlocked at Tier 2, consumes Wolf Pelt from stash
  assert.equal(craftHomeBaseRecipe("whetstone_polish").ok, false);
  store.atlasState.playerPos = { q: hexA.q, r: hexA.r };
  store.character.level = 2;
  setCopper(3000);
  assert.equal(upgradeHomeBaseTier().ok, true);
  assert.equal(getHomeBase().tier, 2);
  const cr = craftHomeBaseRecipe("whetstone_polish");
  assert.equal(cr.ok, true);
  assert.ok(store.character.slots.backpack.some((s) => /focus\s*polish/i.test(s)));
});

test("home base relocation, strongbox, companion lodge, tier 3 respawn, and focusPolish ATK buff", () => {
  localStorage.clear();
  wipeSave();
  createCharacter("Sera", "Human", "Blademaster", { STR: 14, DEX: 14, CON: 12, INT: 10, WIS: 10, CHA: 10 });
  const [hexA, hexB] = _findTwoWildLandHexes();
  assert.ok(hexA && hexB, "Expected two open wild land hexes");

  assert.equal(foundOrUnpackHomeBase(hexA.q, hexA.r, "Briar Watch").ok, true);

  // Must be in person to pack up
  store.atlasState.playerPos = { q: hexB.q, r: hexB.r };
  setCopper(5000);
  assert.equal(packUpHomeBaseInPerson().ok, false);

  // Must have 15 GP in purse to pack up
  store.atlasState.playerPos = { q: hexA.q, r: hexA.r };
  setCopper(HOME_BASE_RELOCATE_COST_COPPER - 1);
  assert.equal(packUpHomeBaseInPerson().ok, false);

  // Upgrade to Tier 2 (Lv 2 + 25 GP) -> Strongbox + Lodge
  store.character.level = 2;
  setCopper(5000);
  assert.equal(upgradeHomeBaseTier().ok, true);
  assert.equal(depositCopperToVault(2000).ok, true);
  assert.equal(getHomeBase().vaultCopper, 2000);
  assert.equal(withdrawCopperFromVault(500).ok, true);
  assert.equal(getHomeBase().vaultCopper, 1500);

  store.character.companions = [
    { name: "Torin", role: "melee", hp: 5, maxHp: 12, loyalty: 60, atk: 2, dmg: 3, range: 1 }
  ];
  assert.equal(stationCompanionAtHome(0).ok, true);
  assert.equal(store.character.companions.length, 0);
  assert.equal(getHomeBase().garrison.length, 1);

  // Full rest heals garrison & boosts loyalty + grants Homestead Hearth ward
  store.character.hp = 2;
  store.character.poisoned = true;
  assert.equal(restAtHomeBase().ok, true);
  assert.equal(store.character.hp, store.character.maxHp);
  assert.equal(store.character.poisoned, false);
  assert.equal(store.character.ward?.soak, 2);
  assert.equal(getHomeBase().garrison[0].hp, 12);
  assert.equal(getHomeBase().garrison[0].loyalty, 65);
  assert.equal(recallCompanionFromHome(0).ok, true);
  assert.equal(store.character.companions.length, 1);

  // Pack up in person for 15 GP -> node removed, vault preserved
  setCopper(2000);
  assert.equal(packUpHomeBaseInPerson().ok, true);
  assert.equal(getCopper(), 500);
  assert.equal(getHomeBase().packed, true);
  assert.equal(store.atlasState.nodes.home_base, undefined);

  // Unpack for free on hexB -> vault & tier preserved
  store.atlasState.playerPos = { q: hexB.q, r: hexB.r };
  const unp = foundOrUnpackHomeBase(hexB.q, hexB.r);
  assert.equal(unp.ok, true);
  assert.equal(unp.unpacked, true);
  assert.equal(getHomeBase().tier, 2);
  assert.equal(getHomeBase().vaultCopper, 1500);
  assert.equal(store.atlasState.nodes.home_base?.r, hexB.r);

  // Tier 3 upgrade requires Lv 4 + 60 GP -> unlocks Sanctuary Respawn
  assert.equal(canRespawnAtHomeBase(), false);
  store.character.level = 4;
  setCopper(7000);
  assert.equal(upgradeHomeBaseTier().ok, true);
  assert.equal(canRespawnAtHomeBase(), true);
  assert.equal(toggleHomeBaseRespawn().respawnAtHome, false);
  assert.equal(canRespawnAtHomeBase(), false);
  assert.equal(toggleHomeBaseRespawn().respawnAtHome, true);
  assert.equal(canRespawnAtHomeBase(), true);

  // focusPolish adds +1 ATK in weaponInfo()
  store.character.focusPolish = 0;
  const baseAtk = weaponInfo().atkBonus;
  store.character.focusPolish = 1;
  assert.equal(weaponInfo().atkBonus, baseAtk + 1);
});

test("Bramwell guide settings, TTS-clean phrasing, and context-aware non-repeating beats", () => {
  localStorage.clear();
  wipeSave();
  resetGuideHistory();
  createCharacter("Rowan", "Human", "Vanguard", { STR: 14, DEX: 12, CON: 14, INT: 10, WIS: 10, CHA: 10 });

  assert.equal(GUIDE_NAME, "Bramwell the Old Warden");
  assert.ok(GUIDE_PACING.rare.minMs >= 300_000);
  assert.ok(GUIDE_PACING.rare.minSteps >= 18);

  // Settings normalization & partial topic update
  saveSettings({ guideFrequency: "invalid_mode", guideTopics: { lore: false } });
  const s1 = getSettings();
  assert.equal(s1.guideFrequency, "rare");
  assert.equal(s1.guideTopics.lore, false);
  assert.equal(s1.guideTopics.tips, true);

  saveSettings({ guideFrequency: "badge", guideTopics: { rumors: false } });
  const s2 = getSettings();
  assert.equal(s2.guideFrequency, "badge");
  assert.equal(s2.guideTopics.lore, false);
  assert.equal(s2.guideTopics.rumors, false);
  assert.equal(s2.guideTopics.story, true);

  // TTS helpers expand bearings, miles, and RPG abbreviations cleanly
  assert.equal(spokenBearing("NE"), "northeast");
  assert.equal(spokenBearing("SW"), "southwest");
  assert.equal(spokenBearing("HERE"), "right here");
  assert.equal(spokenMiles(1), "a quarter mile");
  assert.equal(spokenMiles(2), "half a mile");
  assert.equal(spokenMiles(4), "one mile");
  assert.equal(spokenMiles(6), "1 and a half miles");
  assert.equal(spokenMiles(8), "2 miles");

  const spoken = sanitizeForSpeech("Ch. 1: Lv. 2 foes hit +3 DMG vs DEF; bring HP, GP, and Tallow for DEX/DC checks 1.5 mi NE.");
  assert.ok(!/\b(Ch\.|Lv\.|DMG|DEF|HP|GP|DEX|DC|NE)\b/.test(spoken));
  assert.ok(spoken.includes("Chapter 1"));
  assert.ok(spoken.includes("Level 2"));
  assert.ok(spoken.includes("plus 3 damage"));
  assert.ok(spoken.includes("1.5 miles northeast"));

  // Zero TTS-tripping abbreviations across every lore & tip entry
  const badAbbrRe = /\b(HP|GP|ATK|DEF|DMG|XP|DEX|STR|CON|INT|WIS|CHA|HUD|NPC|NPCs|DC|NE|NW|SE|SW|Ch\.|Lv\.|mi\.)\b|\+\d|\d+\/\d+/;
  for (const entry of [...GUIDE_LORE_POOL, ...GUIDE_TIP_POOL]) {
    assert.equal(badAbbrRe.test(entry.text), false, `Abbreviation found in ${entry.key}: ${entry.text}`);
  }

  // Topic filtering: tips-only returns tip beats, never lore or story
  resetGuideHistory();
  saveSettings({
    guideFrequency: "rare",
    guideTopics: { tips: true, lore: false, story: false, rumors: false, alerts: false }
  });
  const vanguardTipKeys = new Set();
  for (let i = 0; i < 6; i++) {
    const beat = pickNextGuideBeat(false);
    assert.ok(beat);
    assert.equal(beat.topic, "tips");
    vanguardTipKeys.add(beat.key);
  }
  assert.ok(!vanguardTipKeys.has("tip_wand_magic"), "Vanguard should not get Wand spell tip");

  // Arcanist gets Wand tip
  resetGuideHistory();
  createCharacter("Lyra", "Elf", "Arcanist", { STR: 8, DEX: 12, CON: 10, INT: 16, WIS: 12, CHA: 10 });
  const casterKeys = new Set();
  for (let i = 0; i < 5; i++) {
    const b = pickNextGuideBeat(false);
    if (b) casterKeys.add(b.key);
  }
  assert.ok(casterKeys.has("tip_wand_magic"), "Arcanist should receive Wand spell tip");

  // Smart alert triggers for crowded backpack without Home Base
  resetGuideHistory();
  saveSettings({ guideTopics: { tips: false, lore: false, story: false, rumors: false, alerts: true } });
  store.character.hp = store.character.maxHp;
  store.character.poisoned = false;
  store.homeBase = null;
  store.character.slots.backpack = ["A", "B", "C", "D", "E", "F", "G", "", "", ""];
  const packAlert = pickNextGuideBeat(false);
  assert.equal(packAlert?.key, "alert_pack_full_no_base");

  // Smart alert triggers for restless companions during story stall
  resetGuideHistory();
  store.chapterGate = { chapter: 1, title: "Iron Seal", stage: "checklist", stallSteps: 20, checklist: [] };
  store.character.companions = [{ name: "Bram", role: "melee", hp: 10, maxHp: 10, loyalty: 55 }];
  store.character.slots.backpack = ["", "", "", "", "", "", "", "", "", ""];
  const stallAlert = pickNextGuideBeat(false);
  assert.ok(stallAlert?.key?.startsWith("alert_stall_tier_"));

  // Manual click rotation never repeats immediately back-to-back
  resetGuideHistory();
  saveSettings({ guideTopics: { tips: false, lore: true, story: false, rumors: false, alerts: false } });
  let prevKey = "";
  for (let i = 0; i < GUIDE_LORE_POOL.length + 4; i++) {
    const b = pickNextGuideBeat(true);
    assert.ok(b && b.key !== prevKey);
    prevKey = b.key;
  }
});

test("weather effects apply on overworld and open-air submaps but never inside caves", () => {
  localStorage.clear();
  wipeSave();
  createCharacter("Rowan", "Human", "Marksman", { STR: 10, DEX: 14, CON: 12, INT: 10, WIS: 10, CHA: 10 });

  // Shelter detection
  assert.equal(isShelteredFromWeather({ mode: "overworld" }), false);
  assert.equal(isShelteredFromWeather({ mode: "explore", submapTemplate: "town" }), false);
  assert.equal(isShelteredFromWeather({ mode: "explore", submapTemplate: "ruin" }), false);
  assert.equal(isShelteredFromWeather({ mode: "explore", submapTemplate: "camp" }), false);
  assert.equal(isShelteredFromWeather({ mode: "explore", submapTemplate: "homebase" }), false);
  assert.equal(isShelteredFromWeather({ mode: "explore", submapTemplate: "dungeon" }), true);
  assert.equal(isShelteredFromWeather({ mode: "combat" }, { submapTemplate: "dungeon" }), true);
  assert.equal(isShelteredFromWeather({ mode: "explore", submapTemplate: "encounter_room", submapTitle: "Sunken Barrow" }), true);
  assert.equal(isShelteredFromWeather({ mode: "explore", submapTemplate: "encounter_room", submapTitle: "Forest Clearing" }), false);

  // Legacy manual override is cleared
  store.atlasState.weather = { kind: "rain", stepsLeft: 5, manual: true };
  assert.equal(getOverworldWeatherState().manual, false);

  // Rain effects (unprotected vs Watchman's Cloak / Bearskin Wrap)
  store.atlasState.weather = { kind: "rain", stepsLeft: 8 };
  const rainFx = getWeatherEffects({ mode: "overworld" });
  assert.equal(rainFx.lightningDmgDelta, 2);
  assert.equal(rainFx.fireDmgDelta, -1);
  assert.equal(rainFx.lavaRounds, 1);
  assert.equal(rainFx.bowAtkDelta, -1);
  assert.equal(rainFx.campRestPenalty, 1);
  assert.ok(rainFx.offroadTrudgeMs > 0);
  assert.equal(rainFx.escapeRollDelta, 1);

  store.character.slots.backpack[0] = "Watchman's Cloak [+1 CON]";
  assert.equal(hasWeatherProtection(store.character), true);
  const rainProt = getWeatherEffects({ mode: "overworld" });
  assert.equal(rainProt.campRestPenalty, 0);
  assert.equal(rainProt.offroadTrudgeMs, 0);
  store.character.slots.backpack[0] = "";

  store.character.ward = { name: "Bearskin Wrap", soak: 2, hits: 3 };
  assert.equal(hasWeatherProtection(store.character), true);
  store.character.ward = null;

  // Snow effects
  store.atlasState.weather = { kind: "snow", stepsLeft: 8 };
  const snowFx = getWeatherEffects({ mode: "overworld" });
  assert.equal(snowFx.snowballBonusDmg, 2);
  assert.equal(snowFx.iceSheetDmgDelta, 1);
  assert.equal(snowFx.fireVsFrozenBonus, 1);
  assert.equal(snowFx.escapeRollDelta, -1);
  assert.ok(snowFx.offroadTrudgeMs > 0);

  // Fog effects (overworld + open-air ruins vs sheltered caves)
  store.atlasState.weather = { kind: "fog", stepsLeft: 8 };
  const fogOw = getWeatherEffects({ mode: "overworld" });
  assert.equal(fogOw.overworldRevealRadius, 1);
  assert.equal(fogOw.roamingAggroRadius, 0);
  assert.equal(fogOw.campAmbushDelta, -0.10);
  assert.equal(fogOw.spellMaxRange, 4);
  assert.equal(fogOw.rangedRangeDelta, -1);
  assert.equal(fogOw.fogLongShotAtkDelta, -1);
  assert.equal(fogOw.escapeRollDelta, 2);

  const fogRuin = getWeatherEffects({ mode: "explore", submapTemplate: "ruin" });
  assert.equal(fogRuin.submapVisionDelta, -2);
  assert.equal(fogRuin.ruinAggroRadius, 2);

  const fogCave = getWeatherEffects({ mode: "explore", submapTemplate: "dungeon" });
  assert.equal(fogCave.sheltered, true);
  assert.equal(fogCave.ruinAggroRadius, 3);
  assert.equal(fogCave.spellMaxRange, 5);
  assert.equal(fogCave.escapeRollDelta, 0);

  // Reset weather to clear
  store.atlasState.weather = { kind: "clear", stepsLeft: 14 };
});

test("day/night cycle, Option 2 night modifiers, and clear full moon shimmer state", () => {
  localStorage.clear();
  wipeSave();
  createCharacter("Rowan", "Human", "Vanguard", { STR: 14, DEX: 12, CON: 14, INT: 10, WIS: 10, CHA: 10 });

  store.atlasState.weather = { kind: "clear", stepsLeft: 14 };
  store.atlasState.timeOfDay = { step: 0 };
  assert.equal(getTimeOfDayState().phase, "dawn");
  advanceOverworldTime(6);
  assert.equal(getTimeOfDayState().phase, "day");
  advanceOverworldTime(15);
  assert.equal(getTimeOfDayState().phase, "dusk");
  advanceOverworldTime(5);
  assert.equal(getTimeOfDayState().phase, "night");

  // Clear Night without Torch: full moon shimmer ON, reveal 1, ambush +10%
  const cnNoTorch = getWeatherEffects({ mode: "overworld" });
  assert.equal(cnNoTorch.isNight, true);
  assert.equal(cnNoTorch.clearFullMoon, true);
  assert.equal(cnNoTorch.overworldRevealRadius, 1);
  assert.equal(cnNoTorch.campAmbushDelta, 0.10);

  // Clear Night with Torch: reveal stays 2
  store.character.slots.backpack[0] = "Torch";
  const cnTorch = getWeatherEffects({ mode: "overworld" });
  assert.equal(cnTorch.overworldRevealRadius, 2);
  assert.equal(cnTorch.clearFullMoon, true);

  // Rainy Night: full moon shimmer OFF
  store.atlasState.weather = { kind: "rain", stepsLeft: 10 };
  assert.equal(getWeatherEffects({ mode: "overworld" }).clearFullMoon, false);

  // Underground cave: night & full moon disabled
  store.atlasState.weather = { kind: "clear", stepsLeft: 10 };
  const caveNight = getWeatherEffects({ mode: "explore", submapTemplate: "dungeon" });
  assert.equal(caveNight.isNight, false);
  assert.equal(caveNight.clearFullMoon, false);

  // Wrap around full cycle & advanceTimeToDawn
  store.atlasState.timeOfDay = { step: TIME_CYCLE_STEPS - 1 };
  advanceOverworldTime(2);
  assert.equal(getTimeOfDayState().phase, "dawn");
  store.atlasState.timeOfDay = { step: 27 };
  advanceTimeToDawn();
  assert.equal(getTimeOfDayState().phase, "dawn");
});

test("living overworld actors spawn validly, patrols deter bandits, and encounters resolve", () => {
  localStorage.clear();
  wipeSave();
  createCharacter("Sera", "Human", "Vanguard", { STR: 14, DEX: 12, CON: 14, INT: 10, WIS: 10, CHA: 10 });
  ensureStarterVillage();
  store.atlasState.playerPos = { q: 0, r: 0 };
  store.atlasState.livingActors = [];

  const actors = ensureOverworldLivingActors();
  assert.ok(actors.length > 0, "Expected living actors to spawn");
  assert.ok(actors.some((a) => a.type === "caravan"), "Expected a traveling caravan");
  assert.ok(actors.some((a) => a.type === "patrol"), "Expected a Warden patrol");
  for (const a of actors) {
    assert.ok(ACTOR_TYPES.includes(a.type));
    const info = getOverworldHexInfo(a.q, a.r);
    assert.equal(isOverworldWaterHex(a.q, a.r, info), false);
    assert.equal(info.isLandmark, false);
  }

  // Warden patrol deters adjacent land bandit
  const patrol = actors.find((a) => a.type === "patrol");
  store.atlasState.roamingEnemies = [
    { id: "bnd_test", name: "Roadside Bandits", q: patrol.q, r: patrol.r, aggro: true, chaseLeft: 5, cooldown: 0, aquatic: false }
  ];
  const alerts = tickOverworldLivingActors({ q: 0, r: 0 });
  assert.ok(alerts.some((s) => /drove/i.test(s)));
  assert.equal(store.atlasState.roamingEnemies[0].aggro, false);

  // Encounter resolvers: Healer, Bard, Trapper, Wagon
  setCopper(1000);
  store.character.hp = 4;
  store.character.poisoned = true;
  assert.equal(resolveHealerAction({}, "mend").ok, true);
  assert.equal(store.character.poisoned, false);
  assert.equal(store.character.hp, 10);

  store.character.companions = [{ name: "Torin", role: "melee", hp: 10, maxHp: 10, loyalty: 50 }];
  assert.equal(resolveBardAction({}, "ballad").ok, true);
  assert.equal(store.character.companions[0].loyalty, 58);

  store.character.slots.backpack[0] = "Wolf Pelt x2";
  const trapRes = resolveTrapperAction({}, "sell_pelts");
  assert.equal(trapRes.ok, true);
  assert.equal(trapRes.units, 2);

  const wag = { id: "wag_test", type: "wagon" };
  store.atlasState.livingActors.push(wag);
  const wRes = resolveWagonAction(wag, "help", 15);
  assert.equal(wRes.ok, true);
  assert.equal(wRes.removed, true);
});

test("radar compass state, category filters, edge clamping, fog culling, wrapping, and live canvas draw", () => {
  localStorage.clear();
  resetRadarStateForTests();
  assert.deepEqual(RADAR_RANGES, [12, 24, 48]);
  assert.deepEqual(RADAR_FILTER_KEYS, ["quest", "home", "town", "landmark", "actor", "enemy", "mount"]);
  const init = getRadarState();
  assert.equal(init.collapsed, false);
  assert.equal(init.rangeHexes, 24);
  for (const k of RADAR_FILTER_KEYS) assert.equal(init.filters[k], true);

  setRadarCollapsed(true);
  assert.equal(getRadarState().collapsed, true);
  assert.equal(cycleRadarRange().rangeHexes, 48);
  assert.equal(cycleRadarRange().rangeHexes, 12);
  assert.equal(cycleRadarRange().rangeHexes, 24);
  assert.equal(toggleRadarFilter("enemy").filters.enemy, false);
  assert.equal(setRadarFilter("town", false).filters.town, false);
  assert.equal(toggleRadarFilter("town").filters.town, true);
  resetRadarStateForTests();
  assert.equal(getRadarState().rangeHexes, 24);
  assert.equal(getRadarState().filters.enemy, true);

  const playerPos = { q: 0, r: 0 };
  const sampleOpts = {
    playerPos,
    rangeHexes: 12,
    revealed: new Set(["4,0", "20,0", "3,1", "18,0", "190,0", "174,0"]),
    visible: new Set(),
    nodes: {
      a: { id: "n1", name: "Aldervale", q: 4, r: 0, kind: "town" },
      farTown: { id: "n3", name: "Farhaven", q: 20, r: 0, kind: "town" }, // revealed & out-of-range -> edge
      b: { id: "n2", name: "Hidden Vault", q: 6, r: 0, kind: "ruin" }, // unrevealed -> culled
    },
    livingActors: [
      { id: "c1", type: "caravan", name: "Silk Caravan", q: 3, r: 1 },
      { id: "c2", type: "patrol", name: "Far Patrol", q: 18, r: 0 }, // revealed & out-of-range -> edge
      { id: "p1", type: "patrol", name: "Hidden Patrol", q: 7, r: 0 }, // unrevealed -> culled
    ],
    roamingEnemies: [
      { id: "e1", name: "Raiders", q: -2, r: 0, aggro: true },
      { id: "e3", name: "Far Bandits", q: -18, r: 0, aggro: false }, // revealed & out-of-range -> edge
      { id: "e2", name: "Fog Wolves", q: -7, r: 0, aggro: false }, // unrevealed -> culled
    ],
    parkedHorse: { q: 0, r: 22 }, // out-of-range -> edge
    homeBase: { name: "Oakstead", q: 0, r: 30, packed: false }, // out of range -> edge
    tracked: { id: "q1", kind: "quest", targetName: "Iron Seal", targetQ: -40, targetR: 0 }, // wrapped & edge
  };
  const { blips, primaryReadout } = computeRadarBlips(sampleOpts);

  const town = blips.find((b) => b.name === "Aldervale");
  assert.ok(town && town.kind === "settlement" && !town.clamped);
  assert.ok(Math.abs(town.plotX - 4 / 12) < 1e-6);
  assert.ok(Math.abs(town.plotY) < 1e-6);

  // Unrevealed fog-of-war objects stay culled
  assert.equal(blips.find((b) => b.name === "Hidden Vault"), undefined);
  assert.equal(blips.find((b) => b.name === "Hidden Patrol"), undefined);
  assert.equal(blips.find((b) => b.name === "Fog Wolves"), undefined);

  // Revealed out-of-range objects clamp to the outer circle edge
  for (const name of ["Farhaven", "Far Patrol", "Far Bandits", "Tethered Horse", "Oakstead", "Iron Seal"]) {
    const b = blips.find((x) => x.name === name);
    assert.ok(b && b.clamped, `${name} should be clamped to circle edge`);
    assert.ok(Math.abs(Math.hypot(b.plotX, b.plotY) - 1) < 1e-6, `${name} should sit on unit circle`);
  }

  // Quest destination is drawn last (topmost)
  assert.equal(blips[blips.length - 1].kind, "tracked");
  assert.equal(primaryReadout?.kind, "tracked");

  // Category filters hide disabled categories cleanly
  const filtered = computeRadarBlips({
    ...sampleOpts,
    filters: { enemy: false, actor: false, mount: false, town: false },
  }).blips;
  assert.equal(filtered.some((b) => b.kind === "enemy"), false);
  assert.equal(filtered.some((b) => b.kind === "actor"), false);
  assert.equal(filtered.some((b) => b.kind === "mount"), false);
  assert.equal(filtered.some((b) => b.kind === "settlement"), false);
  assert.equal(filtered.some((b) => b.kind === "tracked"), true);
  assert.equal(filtered.some((b) => b.kind === "home"), true);

  // Horizontal world wrap check (q=0 to q=190 on a 192-col map wraps west to dq=-2)
  const wrapRes = computeRadarBlips({
    playerPos: { q: 0, r: 0 },
    rangeHexes: 12,
    revealed: new Set(["190,0"]),
    nodes: { w: { id: "nw", name: "Westport", q: 190, r: 0, kind: "town" } },
    livingActors: [],
    roamingEnemies: [],
    homeBase: null,
    tracked: null,
  });
  const wp = wrapRes.blips.find((b) => b.name === "Westport");
  assert.ok(wp && wp.plotX < 0, "Wrapped town should appear to the west");

  // Draw cleanly onto a mock 2D canvas context (both edge-clamped and in-range quest star)
  let ops = 0;
  const noop = () => { ops++; };
  const mockGrad = { addColorStop: noop };
  const mockCtx = {
    save: noop, restore: noop, clearRect: noop, fillRect: noop, rect: noop,
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop,
    arc: noop, stroke: noop, fill: noop, clip: noop, translate: noop,
    rotate: noop, setLineDash: noop, fillText: noop,
    createRadialGradient: () => mockGrad,
  };
  drawRadarCanvas(mockCtx, 248, blips, { hoveredKey: town.key });
  assert.ok(ops > 20);
  assert.equal(typeof town._sx, "number");
  assert.equal(typeof town._sy, "number");

  // Also render an in-range quest destination star
  const inRangeBlips = computeRadarBlips({
    ...sampleOpts,
    tracked: { id: "q2", kind: "quest", targetName: "Nearby Seal", targetQ: 3, targetR: -2 },
  }).blips;
  drawRadarCanvas(mockCtx, 248, inRangeBlips);
});

test("world map centers on opening town, wraps smoothly, round-trips projection, and filters pins", () => {
  const origin = getOpeningTownHex({
    a: { id: "aldervale", name: "Aldervale", q: 0, r: 0, kind: "town" },
    b: { id: "v1", name: "Briarstead", q: 4, r: 1, kind: "village" },
  });
  assert.equal(origin.q, 0);
  assert.equal(origin.r, 0);
  assert.equal(origin.name, "Aldervale");
  assert.deepEqual(getOpeningTownHex({}), { q: 0, r: 0, name: "Aldervale" });

  // Clamp zoom, wrap centerQ, and clamp vertical centerR
  const clamped = clampWorldMapView({ zoom: 9, centerQ: -4, centerR: 99 });
  assert.equal(clamped.zoom, 5);
  assert.equal(clamped.centerQ, 188);
  assert.ok(clamped.centerR < 99);
  assert.equal(clampWorldMapView({ zoom: 0.2, centerQ: 0, centerR: 0 }).zoom, 1);

  // Center (0, 0) renders at canvas midpoint; wrapped q=190 renders immediately west
  const view = clampWorldMapView({ zoom: 2.2, centerQ: 0, centerR: 0 }, 960, 565);
  const centerPt = projectWorldMapHex(0, 0, view, 960, 565);
  assert.ok(Math.abs(centerPt.x - 480) < 1e-6);
  assert.ok(Math.abs(centerPt.y - 282.5) < 1e-6);
  const westPt = projectWorldMapHex(190, 0, view, 960, 565);
  assert.ok(westPt.x < 480 && westPt.x > 400, "Wrapped west hex should sit directly left of origin");

  // Round-trip projection across wrap seam
  const round = unprojectWorldMapPx(westPt.x, westPt.y, view, 960, 565);
  assert.equal(round.q, 190);
  assert.equal(round.r, 0);

  // Collect pins: fog-culled unrevealed, respects sites layer, includes home/treasure/tracked/player
  const pinOpts = {
    playerPos: { q: 0, r: 0 },
    revealed: new Set(["0,0", "4,0", "190,2"]),
    nodes: {
      t1: { id: "aldervale", name: "Aldervale", q: 0, r: 0, kind: "town" },
      s1: { id: "ruin1", name: "Old Barrow", q: 4, r: 0, kind: "ruin" },
      h1: { id: "hidden1", name: "Uncharted Vault", q: 10, r: 10, kind: "ruin" },
    },
    homeBase: { name: "Oakstead", q: 190, r: 2, packed: false },
    leads: [{ id: "tm1", source: "treasure_map", status: "active", targetName: "Sunken Chest", targetQ: 20, targetR: 5 }],
    tracked: { id: "q1", kind: "quest", targetName: "Iron Seal", targetQ: 12, targetR: -3 },
  };
  const pins = collectWorldMapPins(pinOpts);
  assert.ok(pins.some((p) => p.name === "Aldervale" && p.kind === "settlement"));
  assert.ok(pins.some((p) => p.name === "Old Barrow" && p.kind === "landmark"));
  assert.equal(pins.some((p) => p.name === "Uncharted Vault"), false);
  assert.ok(pins.some((p) => p.kind === "home"));
  assert.ok(pins.some((p) => p.kind === "treasure"));
  assert.ok(pins.some((p) => p.kind === "tracked"));
  assert.ok(pins.some((p) => p.kind === "player"));

  const noSites = collectWorldMapPins({ ...pinOpts, layers: { sites: false } });
  assert.equal(noSites.some((p) => p.kind === "landmark"), false);
  assert.ok(noSites.some((p) => p.kind === "settlement"));
});

test("weapon exclusivity separates Heavy vs Light swords, forbids cross-category dual-equip, and tracks separate Sword XP", () => {
  localStorage.clear();
  wipeSave();
  createCharacter("Aldric", "Human", "Vanguard", { STR: 16, DEX: 12, CON: 14, INT: 10, WIS: 10, CHA: 10 });

  assert.equal(getWeaponCategory("Iron Broadsword"), "heavy_sword");
  assert.equal(getWeaponCategory("Steel Greatsword"), "heavy_sword");
  assert.equal(getWeaponCategory("Iron Longsword"), "light_sword");
  assert.equal(getWeaponCategory("Iron Sabre"), "light_sword");
  assert.equal(getWeaponCategory("Ash Wand"), "wand");
  assert.equal(getWeaponCategory("Oak Shortbow"), "bow");
  assert.equal(getWeaponCategory("Oak Heater Shield"), null);

  assert.equal(canHandsCoexist("Iron Broadsword", "Oak Heater Shield"), true);
  assert.equal(canHandsCoexist("Iron Broadsword", "Iron Broadsword"), false); // Cannot dual-wield Broadswords
  assert.equal(canHandsCoexist("Iron Broadsword", "Iron Longsword"), false); // Cannot mix Heavy & Light
  assert.equal(canHandsCoexist("Iron Broadsword", "Iron Sabre"), false);
  assert.equal(canHandsCoexist("Iron Longsword", "Iron Sabre"), true); // Dual-wield DPS allowed!
  assert.equal(canHandsCoexist("Iron Sabre", "Iron Sabre"), true);
  assert.equal(canHandsCoexist("Iron Longsword", "Ash Wand"), false);
  assert.equal(canHandsCoexist("Iron Longsword", "Ash Shortbow"), false);
  assert.equal(canHandsCoexist("Ash Wand", "Ash Shortbow"), false);
  assert.equal(canHandsCoexist("Ash Wand", "Oak Wand"), false);
  assert.equal(canHandsCoexist("Iron Greatsword", "Oak Heater Shield"), false);

  // Equipping a Wand while holding Broadsword + Shield swaps Broadsword for Wand and keeps Shield
  const sl = store.character.slots;
  sl.rightHand = "Iron Broadsword";
  sl.leftHand = "Oak Heater Shield";
  sl.backpack = ["Ash Wand", "Ash Shortbow", ...Array(8).fill("")];
  assert.equal(getEquippedWeaponType(store.character), "heavy_sword");
  const eqRes = equipHandItemSafely(store.character, "rightHand", "Ash Wand", 0);
  assert.equal(eqRes.ok, true);
  assert.equal(sl.rightHand, "Ash Wand");
  assert.equal(sl.leftHand, "Oak Heater Shield");
  assert.equal(getEquippedWeaponType(store.character), "wand");
  assert.ok(sl.backpack.includes("Iron Broadsword"));

  // Equipping a 2H Bow while holding Wand + Shield safely moves both Wand & Shield to bag
  const bowRes = equipHandItemSafely(store.character, "rightHand", "Ash Shortbow", 1);
  assert.equal(bowRes.ok, true);
  assert.equal(sl.rightHand, "Ash Shortbow");
  assert.equal(sl.leftHand, "");
  assert.equal(getEquippedWeaponType(store.character), "bow");
  assert.ok(sl.backpack.includes("Ash Wand"));
  assert.ok(sl.backpack.includes("Oak Heater Shield"));

  // Legacy conflicting save is repaired by enforceWeaponExclusivity
  sl.rightHand = "Iron Broadsword";
  sl.leftHand = "Ash Wand";
  const enf = enforceWeaponExclusivity(store.character, "rightHand");
  assert.equal(enf.changed, true);
  assert.equal(sl.rightHand, "Iron Broadsword");
  assert.equal(sl.leftHand, "");

  // Separate Heavy Sword (Tank) & Light Sword (DPS) Mastery Pools — 6 each (11 unique sharing Whirlwind)
  assert.equal(SWORD_TECH_DEFS.length, 11);
  const hs0 = getSwordSkillInfo(store.character, "heavy_sword");
  assert.deepEqual(hs0.learned, ["crush", "stun"]);
  const ls0 = getSwordSkillInfo(store.character, "light_sword");
  assert.deepEqual(ls0.learned, ["rush", "whirlwind"]);

  // XP with Broadsword goes to heavySwordSkill only
  awardXP(SWORD_XP_PER_TECH, "Tank duel");
  assert.equal(getSwordSkillInfo(store.character, "heavy_sword").xp, SWORD_XP_PER_TECH);
  assert.equal(getSwordSkillInfo(store.character, "heavy_sword").unlocksAvailable, 1);
  assert.equal(getSwordSkillInfo(store.character, "light_sword").xp, 0);

  // Heavy cannot learn Light-only tech; CAN learn battle_cry
  assert.equal(learnSwordTech("rend", store.character, "heavy_sword"), false);
  assert.equal(learnSwordTech("battle_cry", store.character, "heavy_sword"), true);
  assert.equal(setPreparedSwordTech(2, "battle_cry", store.character, "heavy_sword"), true);
  assert.equal(getSwordSkillInfo(store.character, "heavy_sword").prepared[2], "battle_cry");

  // Switch to Longsword + Sabre -> XP goes to lightSwordSkill only
  sl.rightHand = "Iron Longsword";
  sl.leftHand = "Iron Sabre";
  awardXP(SWORD_XP_PER_TECH, "DPS duel");
  assert.equal(getSwordSkillInfo(store.character, "light_sword").xp, SWORD_XP_PER_TECH);
  assert.equal(getSwordSkillInfo(store.character, "light_sword").unlocksAvailable, 1);
  assert.equal(getSwordSkillInfo(store.character, "heavy_sword").xp, SWORD_XP_PER_TECH);
  assert.equal(learnSwordTech("battle_cry", store.character, "light_sword"), false);
  assert.equal(learnSwordTech("execute", store.character, "light_sword"), true);

  // Equipping a Bow awards NO Sword XP and goes to bowSkill
  sl.rightHand = "Ash Shortbow";
  sl.leftHand = "";
  awardXP(100, "Archery");
  assert.equal(getSwordSkillInfo(store.character, "light_sword").xp, SWORD_XP_PER_TECH);
  assert.equal(getSwordSkillInfo(store.character, "heavy_sword").xp, SWORD_XP_PER_TECH);
  assert.equal(getBowSkillInfo(store.character).xp, 100);
});

test("bow & crossbow mastery progression, exclusivity, and crossbow shop availability", () => {
  localStorage.clear();
  wipeSave();
  createCharacter("Lyra", "Elf", "Marksman", { STR: 10, DEX: 16, CON: 12, INT: 10, WIS: 12, CHA: 10 });
  const sl = store.character.slots;
  sl.rightHand = "Ash Shortbow";
  sl.leftHand = "";
  sl.backpack = Array(10).fill("");

  assert.equal(BOW_TECH_DEFS.length, 6);
  assert.equal(hasBowEquipped(store.character), true);
  assert.deepEqual(getBowSkillInfo(store.character).learned, ["aimed_shot", "backstep"]);

  // Bow XP unlocks new technique at BOW_XP_PER_TECH
  awardXP(BOW_XP_PER_TECH, "Hunting");
  assert.equal(getBowSkillInfo(store.character).xp, BOW_XP_PER_TECH);
  assert.equal(getBowSkillInfo(store.character).unlocksAvailable, 1);
  assert.equal(learnBowTech("volley", store.character), true);
  assert.equal(setPreparedBowTech(2, "volley", store.character), true);
  assert.equal(getBowSkillInfo(store.character).prepared[2], "volley");

  // Crossbow behaves identically: same category, 2H exclusivity, awards Bow XP
  sl.rightHand = "Iron Crossbow [+1 DEX]";
  assert.equal(getWeaponCategory("Iron Crossbow [+1 DEX]"), "bow");
  assert.equal(hasBowEquipped(store.character), true);
  assert.equal(canHandsCoexist("Iron Crossbow [+1 DEX]", "Oak Heater Shield"), false);
  assert.equal(canHandsCoexist("Iron Crossbow [+1 DEX]", "Iron Longsword"), false);
  awardXP(BOW_XP_PER_TECH, "Crossbow practice");
  assert.equal(getBowSkillInfo(store.character).xp, BOW_XP_PER_TECH * 2);
  assert.equal(getBowSkillInfo(store.character).unlocksAvailable, 1);
  assert.equal(learnBowTech("pinning_shot", store.character), true);

  // Crossbows are stocked in Fletcher and Smithy shops
  assert.ok(SHOP_CATALOGS.fletcher.items.some((it) => /crossbow/i.test(it.name)), "Fletcher should stock crossbows");
  assert.ok(SHOP_CATALOGS.smithy.items.some((it) => /crossbow/i.test(it.name)), "Smithy should stock crossbows");
  assert.ok(SHOP_CATALOGS.castle_armory.items.some((it) => /crossbow/i.test(it.name)), "Castle Armory should stock crossbows");
});

test("dagger & skirmisher mastery split, exclusivity, XP progression, and shop stocking", () => {
  localStorage.clear();
  wipeSave();
  createCharacter("Vex", "Halfling", "Skirmisher", { STR: 10, DEX: 16, CON: 12, INT: 10, WIS: 12, CHA: 10 });
  const sl = store.character.slots;
  assert.equal(DAGGER_TECH_DEFS.length, 6);
  assert.equal(getWeaponCategory("Steel Dirk"), "dagger");
  assert.equal(getWeaponCategory("Iron Dagger"), "dagger");
  assert.equal(getWeaponCategory("Shadow Stiletto [+2 DEX]"), "dagger");
  assert.equal(canHandsCoexist("Steel Dirk", "Steel Dirk"), true);
  assert.equal(canHandsCoexist("Steel Dirk", "Iron Longsword"), false);
  assert.equal(hasDaggerEquipped(store.character), true);
  assert.deepEqual(getDaggerSkillInfo(store.character).learned, ["shadowstep", "backstab"]);

  awardXP(DAGGER_XP_PER_TECH, "Ambush");
  assert.equal(getDaggerSkillInfo(store.character).xp, DAGGER_XP_PER_TECH);
  assert.equal(getDaggerSkillInfo(store.character).unlocksAvailable, 1);
  assert.equal(learnDaggerTech("smoke_bomb", store.character), true);
  assert.equal(setPreparedDaggerTech(2, "smoke_bomb", store.character), true);
  assert.equal(getDaggerSkillInfo(store.character).prepared[2], "smoke_bomb");

  assert.ok(SHOP_CATALOGS.smithy.items.some((it) => /stiletto|dirk/i.test(it.name)), "Smithy should stock daggers");
  assert.ok(SHOP_CATALOGS.fletcher.items.some((it) => /knife/i.test(it.name)), "Fletcher should stock knives");
});
