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
  setCopper
} from "../static/js/state.js";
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
  getOverworldWeatherState
} from "../static/js/weather.js";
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
  assert.equal(getStoryStallMeta(gate).tier, 1);
  assert.equal(getStoryStallMeta(gate).label, "Restless");
  const restlessLeave = getCompanionLeaveChance(store.character.companions[0], 0.03);
  assert.ok(restlessLeave > baseLeave);

  gate.stallSteps = 30;
  assert.equal(getStoryStallMeta(gate).tier, 2);
  assert.equal(getStoryStallMeta(gate).label, "Impatient");

  gate.stallSteps = 45;
  assert.equal(getStoryStallMeta(gate).tier, 3);
  assert.equal(getStoryStallMeta(gate).label, "Losing Faith");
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
    tickCompanionOverworld(); // 20 -> (20 - 16) % 4 === 0 => -2 loyalty
    assert.equal(store.character.companions[0].loyalty, 58);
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

  // QEA/ZDC mode passes through 6 hex keys and ignores W/S
  assert.equal(resolveMovementKey("q", "qea"), "q");
  assert.equal(resolveMovementKey("c", "qea"), "c");
  assert.equal(resolveMovementKey("w", "qea"), null);
  assert.equal(resolveMovementKey("s", "qea"), null);

  // WASD mode alternates NW<->NE on W and SW<->SE on S with obstacle fallback
  const alt = { northNext: 0, southNext: 0 };
  assert.equal(resolveMovementKey("w", "wasd", alt), "q");
  assert.equal(resolveMovementKey("w", "wasd", alt), "e");
  assert.equal(resolveMovementKey("w", "wasd", alt), "q");
  assert.equal(resolveMovementKey("s", "wasd", alt), "z");
  assert.equal(resolveMovementKey("s", "wasd", alt), "c");
  assert.equal(resolveMovementKey("a", "wasd", alt), "a");
  assert.equal(resolveMovementKey("d", "wasd", alt), "d");
  assert.equal(resolveMovementKey("q", "wasd", alt), null);

  // When preferred diagonal is blocked, picks the open diagonal and flips state
  const altObs = { northNext: 0, southNext: 0 };
  const picked = resolveMovementKey("w", "wasd", altObs, (k) => k === "e");
  assert.equal(picked, "e");
  assert.equal(altObs.northNext, 0);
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
