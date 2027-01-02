import "./setup-env.js";
import test from "node:test";
import assert from "node:assert/strict";

import { store, createCharacter, wipeSave } from "../static/js/state.js";
import { combat, weaponInfo, playerDefense, pushDiceFX, pushPopFX, handleAllyDowned, resolvePendingRevivalRoll, getDefaultPreparedSpellId, resolveDefaultSpellForEnemyClick, shouldCombatClickMoveInsteadOfCast, getAttackFxStyle, executeSwordTech, shouldCombatClickMoveInsteadOfSwordTech, executeBowTech, shouldCombatClickMoveInsteadOfBowTech, executeDaggerTech, shouldCombatClickMoveInsteadOfDaggerTech } from "../static/js/combat.js";
import {
  viewState,
  WORLD_WIDTH,
  MAX_R,
  wrapQ,
  clampR,
  shortestDeltaQ,
  axialDist,
  distDet,
  getDetNeighbors,
  tKey
} from "../static/js/world.js";

function setupCombatHero(slots, stats = { STR: 16, DEX: 14, CON: 12, INT: 16, WIS: 10, CHA: 10 }) {
  localStorage.clear();
  wipeSave();
  createCharacter("Rowan", "Human", "Vanguard", stats);
  store.character.slots = {
    rightHand: "",
    leftHand: "",
    armor: "",
    leftRing: "",
    rightRing: "",
    charm1: "",
    charm2: "",
    backpack: Array(10).fill(""),
    ...slots
  };
  viewState.cols = 14;
  viewState.rows = 12;
  viewState.player = { x: 5, y: 5 };
  viewState.terrain = {};
  combat.bracing = false;
  combat.ironGuardRounds = 0;
  combat.smokeVeilRounds = 0;
  combat.envenomRounds = 0;
  combat.battleCryRounds = 0;
}

test("weaponInfo computes melee, two-handed, dual-wield, ranged, and wand stats", () => {
  // Standard melee + high STR (>=16 adds +1 dmg)
  setupCombatHero({ rightHand: "Iron Shortsword [+1 STR]" });
  const melee = weaponInfo();
  assert.equal(melee.stat, "STR");
  assert.equal(melee.ranged, false);
  assert.equal(melee.range, 1);
  assert.equal(melee.atkBonus, 4); // STR 16 (+3) + 1
  assert.equal(melee.baseDmg, 9);  // 4 + 3 + 1 + 1 (high STR)

  // Two-handed greatsword adds +2 baseDmg
  setupCombatHero({ rightHand: "Steel Greatsword" });
  const twoH = weaponInfo();
  assert.equal(twoH.twoHanded, true);
  assert.equal(twoH.baseDmg, 10); // 4 + 3 + 2 (twoHanded) + 1 (high STR)

  // Dual-wielding light swords (Longsword + Sabre) adds +2 ATK and +2 DMG
  setupCombatHero({ rightHand: "Iron Longsword", leftHand: "Iron Sabre" });
  const dual = weaponInfo();
  assert.equal(dual.dualWield, true);
  assert.equal(dual.lightSword, true);
  assert.equal(dual.dualWieldDmgBonus, 2);
  assert.equal(dual.atkBonus, 5); // +3 STR + 2 dualWield
  assert.equal(dual.baseDmg, 10); // 4 + 3 + 2 dualWieldDmg + 1 high STR

  // Chainmail + Light Sword Skirmisher synergy adds +1 ATK and +1 DMG
  setupCombatHero({ armor: "Chainmail", rightHand: "Iron Longsword", leftHand: "Iron Sabre [+1 DEX]" });
  const dualChain = weaponInfo();
  assert.equal(dualChain.skirmishSynergy, true);
  assert.equal(dualChain.dualWieldDmgBonus, 3); // 2 + 1 offhand bonus
  assert.equal(dualChain.atkBonus, 6); // +3 STR + 2 dualWield + 1 skirmishSynergy
  assert.equal(dualChain.baseDmg, 12); // 4 + 3 + 3 dualWieldDmg + 1 skirmishSynergy + 1 high STR

  // Heavy Sword (1H Broadsword) adds +1 heft DMG; Tank Plate synergy adds +1 Soak
  setupCombatHero({ armor: "Plate Armor", rightHand: "Iron Broadsword", leftHand: "Oak Heater Shield" });
  const broad = weaponInfo();
  assert.equal(broad.heavySword, true);
  assert.equal(broad.dualWield, false);
  assert.equal(broad.baseDmg, 9); // 4 + 3 + 1 heavyHeft + 1 high STR

  // Bow on high ground gets +1 range and +2 atkBonus
  setupCombatHero({ rightHand: "Recurve Bow [+1 DEX]" });
  viewState.terrain[tKey(5, 5)] = "high";
  const bow = weaponInfo();
  assert.equal(bow.ranged, true);
  assert.equal(bow.stat, "DEX");
  assert.equal(bow.range, 4); // 3 + 1 high ground
  assert.equal(bow.atkBonus, 5); // DEX 14 (+2) + 1 + 2 high ground

  // Wand scales with INT and has range 5
  setupCombatHero({ rightHand: "Ash Wand" });
  const wand = weaponInfo();
  assert.equal(wand.wand, true);
  assert.equal(wand.stat, "INT");
  assert.equal(wand.range, 5);
});

test("playerDefense accounts for DEX, armor soak, cover, and bracing", () => {
  setupCombatHero({ armor: "Plate Armor", leftHand: "Oak Heater Shield" });
  // DEX 14 (+2), Plate (3) + Shield (1) = 4 soak -> 10 + 2 + 4 = 16
  assert.equal(playerDefense(), 16);

  viewState.terrain[tKey(5, 5)] = "cover";
  assert.equal(playerDefense(), 18);

  combat.bracing = true;
  assert.equal(playerDefense(), 21);
});

test("overworld wrapping and detail odd-r neighbor geometry are consistent", () => {
  assert.equal(wrapQ(-1), WORLD_WIDTH - 1);
  assert.equal(wrapQ(WORLD_WIDTH + 3), 3);
  assert.equal(clampR(999), MAX_R);
  assert.equal(clampR(-999), -MAX_R);
  assert.equal(shortestDeltaQ(WORLD_WIDTH - 1, 1), 2);
  assert.equal(axialDist({ q: 0, r: 0 }, { q: 3, r: -1 }), 3);

  viewState.cols = 14;
  viewState.rows = 12;
  for (const center of [{ x: 4, y: 4 }, { x: 4, y: 5 }]) {
    const nbs = getDetNeighbors(center.x, center.y);
    assert.equal(nbs.length, 6);
    for (const nb of nbs) {
      assert.equal(distDet(center, nb), 1);
    }
  }
});

test("pushDiceFX stores fxStyle and numeric fxSeed on queued FX entries", () => {
  const before = combat.fxList.length;
  pushDiceFX(7, 5, {
    finalTotal: 18,
    label: "FIRE BALL!",
    dmgText: "-9",
    color: "#fb923c",
    isHit: true,
    isCrit: false,
    mode: "player",
    fromX: 5,
    fromY: 5,
    tetherColor: "#f97316",
    fxStyle: "fireball"
  });
  assert.equal(combat.fxList.length, before + 1);
  const fx = combat.fxList[combat.fxList.length - 1];
  assert.equal(fx.fxStyle, "fireball");
  assert.equal(typeof fx.fxSeed, "number");
  assert.ok(Number.isFinite(fx.fxSeed));
  // Clean up immediately so no dangling timer alters later state
  combat.fxList = combat.fxList.filter((item) => item !== fx);
});

test("handleAllyDowned pauses for immediate Revival Save and resolves pass, crit, and fail", async () => {
  const makeFixture = (name = "Pip") => {
    localStorage.clear();
    wipeSave();
    createCharacter("Rowan", "Human", "Vanguard", { STR: 14, DEX: 12, CON: 14, INT: 10, WIS: 10, CHA: 10 });
    const comp = { name, role: "melee", hp: 0, maxHp: 10, atk: 2, dmg: 3, range: 1, pendingRevival: false };
    store.character.companions = [comp];
    const ally = { id: `al_${name}`, name, fromParty: true, role: "melee", hp: 0, maxHp: 10, x: 5, y: 6 };
    combat.allies = [ally];
    combat.pendingRevival = null;
    combat.fallenLog = [];
    combat.slowPace = false;
    return { comp, ally };
  };

  // Pass (15 >= DC 12): stabilizes at 1 HP and keeps companion in party
  {
    const { comp, ally } = makeFixture("Pip");
    const events = [];
    const p = handleAllyDowned(ally, events, {});
    await new Promise((r) => setTimeout(r, 480));
    assert.ok(combat.pendingRevival);
    assert.equal(combat.pendingRevival.name, "Pip");
    assert.equal(comp.pendingRevival, true);

    const res = await resolvePendingRevivalRoll(15);
    const awaited = await p;
    assert.equal(res.outcome, "saved");
    assert.equal(awaited.outcome, "saved");
    assert.equal(ally.hp, 1);
    assert.equal(comp.hp, 1);
    assert.equal(comp.pendingRevival, false);
    assert.equal(combat.pendingRevival, null);
    assert.equal(store.character.companions.length, 1);
  }

  // Nat 20: revives at 50% maxHp
  {
    const { comp, ally } = makeFixture("Tamsin");
    const res = await handleAllyDowned(ally, [], { autoResolveRevival: 20 });
    assert.equal(res.outcome, "crit");
    assert.equal(ally.hp, 5);
    assert.equal(comp.hp, 5);
    assert.equal(comp.pendingRevival, false);
    assert.equal(combat.pendingRevival, null);
  }

  // Fail (7 < DC 12): marks permadead, removes from party, logs in fallenLog
  {
    const { ally } = makeFixture("Garrick");
    const res = await handleAllyDowned(ally, [], { autoResolveRevival: 7 });
    assert.equal(res.outcome, "failed");
    assert.equal(ally.permadead, true);
    assert.equal(store.character.companions.length, 0);
    assert.deepEqual(combat.fallenLog, ["Garrick"]);
    assert.equal(combat.pendingRevival, null);
  }
});

test("pushPopFX stores snowball fxStyle, timing, isHit, and numeric fxSeed", () => {
  combat.slowPace = false;
  const before = combat.fxList.length;
  pushPopFX(8, 5, "❄️", "#38bdf8", "FROZEN!", {
    fromX: 5,
    fromY: 5,
    tetherColor: "#38bdf8",
    fxStyle: "snowball",
    dur: 960,
    flightMs: 500,
    isHit: true
  });
  assert.equal(combat.fxList.length, before + 1);
  const fx = combat.fxList[combat.fxList.length - 1];
  assert.equal(fx.fxStyle, "snowball");
  assert.equal(fx.dur, 960);
  assert.equal(fx.flightMs, 500);
  assert.equal(fx.isHit, true);
  assert.equal(typeof fx.fxSeed, "number");
  assert.ok(Number.isFinite(fx.fxSeed));
  combat.fxList = combat.fxList.filter((item) => item !== fx);
});

test("default caster spell helpers select Slot 1 and prevent generic wand fallback", () => {
  // Without a wand: returns null and no blockedReason
  setupCombatHero({ rightHand: "Iron Shortsword" });
  assert.equal(getDefaultPreparedSpellId(store.character), null);
  assert.deepEqual(resolveDefaultSpellForEnemyClick(store.character), { spellId: null, blockedReason: null });

  // With wand and default spellbook (fire_ball in Slot 1)
  setupCombatHero({ rightHand: "Ash Wand" });
  store.character.wandSkill = {
    xp: 0,
    learned: ["fire_ball", "snow_ball", "lava", "heal", "ward"],
    prepared: ["fire_ball", "snow_ball", "heal", ""]
  };
  assert.equal(getDefaultPreparedSpellId(store.character), "fire_ball");
  assert.equal(resolveDefaultSpellForEnemyClick(store.character).spellId, "fire_ball");

  // Snow Ball in Slot 1
  store.character.wandSkill.prepared = ["snow_ball", "fire_ball", "", ""];
  assert.equal(getDefaultPreparedSpellId(store.character), "snow_ball");
  assert.equal(resolveDefaultSpellForEnemyClick(store.character).spellId, "snow_ball");

  // Empty Slot 1 falls back to first non-empty slot
  store.character.wandSkill.prepared = ["", "lava", "", ""];
  assert.equal(getDefaultPreparedSpellId(store.character), "lava");
  assert.equal(resolveDefaultSpellForEnemyClick(store.character).spellId, "lava");

  // Support spell in Slot 1 falls back to first offensive spell for enemy clicks
  store.character.wandSkill.prepared = ["heal", "fire_ball", "", ""];
  assert.equal(getDefaultPreparedSpellId(store.character), "heal");
  assert.equal(resolveDefaultSpellForEnemyClick(store.character).spellId, "fire_ball");

  // Support-only spellbook returns spellId: null + blockedReason
  store.character.wandSkill.prepared = ["heal", "ward", "", ""];
  const blocked = resolveDefaultSpellForEnemyClick(store.character);
  assert.equal(blocked.spellId, null);
  assert.ok(blocked.blockedReason && blocked.blockedReason.includes("Heal"));
});

test("shouldCombatClickMoveInsteadOfCast allows movement on open adjacent hexes for enemy/ally spells", () => {
  const openAdj = { dist: 1, blocked: false, hasEnemy: false, hasAlly: false, isSelf: false };
  assert.equal(shouldCombatClickMoveInsteadOfCast("fire_ball", openAdj), true);
  assert.equal(shouldCombatClickMoveInsteadOfCast("snow_ball", openAdj), true);
  assert.equal(shouldCombatClickMoveInsteadOfCast("heal", openAdj), true);
  assert.equal(shouldCombatClickMoveInsteadOfCast("ward", openAdj), true);

  // Blocked, occupied, self, or non-adjacent hexes should not convert to a move
  assert.equal(shouldCombatClickMoveInsteadOfCast("fire_ball", { ...openAdj, hasEnemy: true }), false);
  assert.equal(shouldCombatClickMoveInsteadOfCast("fire_ball", { ...openAdj, blocked: true }), false);
  assert.equal(shouldCombatClickMoveInsteadOfCast("fire_ball", { ...openAdj, dist: 2 }), false);
  assert.equal(shouldCombatClickMoveInsteadOfCast("heal", { ...openAdj, hasAlly: true }), false);
  assert.equal(shouldCombatClickMoveInsteadOfCast("heal", { ...openAdj, isSelf: true }), false);

  // Hex-target spells keep click placement semantics (movement uses Q/E/A/D/Z/C)
  assert.equal(shouldCombatClickMoveInsteadOfCast("lava", openAdj), false);
  assert.equal(shouldCombatClickMoveInsteadOfCast("brick_wall", openAdj), false);
});

test("getAttackFxStyle maps wand, ranged, beast, and melee attackers accurately", () => {
  assert.equal(getAttackFxStyle({ wand: true, ranged: true }), "fireball");
  assert.equal(getAttackFxStyle({ role: "caster", range: 2 }), "fireball");
  assert.equal(getAttackFxStyle({ ranged: true, range: 3 }), "arrow");
  assert.equal(getAttackFxStyle({ role: "archer", range: 3 }), "arrow");
  assert.equal(getAttackFxStyle({ role: "beast", name: "Dire Wolf" }), "beast_claw");
  assert.equal(getAttackFxStyle({ name: "Sea Serpent", range: 1 }), "beast_claw");
  assert.equal(getAttackFxStyle({ name: "Iron Shortsword", range: 1 }), "melee");
  assert.equal(getAttackFxStyle({ role: "melee", name: "Bandit" }), "melee");
});

test("weaponInfo applies Rain bow penalty and Fog range limits only outside caves", () => {
  const prevTpl = viewState.submapTemplate;
  const prevMode = viewState.mode;
  const prevCtx = combat.arenaContext;
  const prevWx = store.atlasState.weather;

  viewState.mode = "combat";
  viewState.submapTemplate = "wilderness";
  combat.arenaContext = { sourceMode: "overworld", submapTemplate: "" };

  // Bow in Clear vs Rain vs Fog vs Sheltered Cave
  store.character = {
    hp: 12, maxHp: 12,
    stats: { STR: 10, DEX: 12, CON: 10, INT: 10, WIS: 10, CHA: 10 },
    slots: { armor: "", leftHand: "", rightHand: "Ash Shortbow", leftRing: "", rightRing: "", charm1: "", charm2: "", backpack: [] }
  };
  store.atlasState.weather = { kind: "clear", stepsLeft: 10 };
  const clearBow = weaponInfo();
  store.atlasState.weather = { kind: "rain", stepsLeft: 10 };
  const rainBow = weaponInfo();
  assert.equal(rainBow.atkBonus, clearBow.atkBonus - 1);
  assert.equal(rainBow.range, clearBow.range);

  store.atlasState.weather = { kind: "fog", stepsLeft: 10 };
  const fogBow = weaponInfo();
  assert.equal(fogBow.range, Math.max(2, clearBow.range - 1));

  // Inside a cave/dungeon, weather has zero effect
  combat.arenaContext = { sourceMode: "underworld", submapTemplate: "dungeon" };
  store.atlasState.weather = { kind: "rain", stepsLeft: 10 };
  assert.equal(weaponInfo().atkBonus, clearBow.atkBonus);
  store.atlasState.weather = { kind: "fog", stepsLeft: 10 };
  assert.equal(weaponInfo().range, clearBow.range);

  // Wand range in open-air Fog = 4, Clear = 5, Cave Fog = 5
  combat.arenaContext = { sourceMode: "overworld", submapTemplate: "" };
  store.character.slots.rightHand = "Ash Wand";
  store.atlasState.weather = { kind: "fog", stepsLeft: 10 };
  assert.equal(weaponInfo().range, 4);
  store.atlasState.weather = { kind: "clear", stepsLeft: 10 };
  assert.equal(weaponInfo().range, 5);

  viewState.mode = prevMode;
  viewState.submapTemplate = prevTpl;
  combat.arenaContext = prevCtx;
  store.atlasState.weather = prevWx || { kind: "clear", stepsLeft: 14 };
});

test("sword techniques: Heavy Tank vs Light DPS pools, Rush, Battle Cry, Whirlwind, Rend, Execute, Crush, Stun, Hamstring", async () => {
  // Start as Light Sword DPS (Longsword + Sabre + Chainmail)
  setupCombatHero({ armor: "Chainmail", rightHand: "Iron Longsword", leftHand: "Iron Sabre" });
  store.character.lightSwordSkill = {
    xp: 2000,
    learned: ["rush", "whirlwind", "rend", "execute", "hamstring", "flurry"],
    prepared: ["rush", "whirlwind", "rend", "execute"]
  };
  store.character.heavySwordSkill = {
    xp: 2000,
    learned: ["crush", "stun", "battle_cry", "whirlwind", "iron_guard", "sunder"],
    prepared: ["crush", "stun", "battle_cry", "whirlwind"]
  };
  viewState.mode = "combat";
  viewState.player = { x: 4, y: 4 };
  viewState.terrain = {};
  viewState.escapeHex = { x: 0, y: 0 };
  combat.active = true;
  combat.turnBusy = false;
  combat.surpriseChecked = true;
  combat.surprise = false;
  combat.pendingRevival = null;
  combat.concentration = null;
  combat.swordCooldowns = {};
  combat.battleCryRounds = 0;
  combat.hexEffects = [];
  combat.allies = [{ id: "ally1", name: "Pip", role: "melee", hp: 12, maxHp: 12, atk: 3, dmg: 3, range: 1, x: 3, y: 4, escaped: false }];
  combat.enemies = [];

  const origRand = Math.random;
  const origSetTimeout = globalThis.setTimeout;
  Math.random = () => 0.9; // deterministic high d20=19 hit
  globalThis.setTimeout = (fn, ms) => (ms === 160 ? 0 : origSetTimeout(fn, 0)); // let FX resolve immediately; suppress 160ms runNonPlayerTurns timers

  try {
    // shouldCombatClickMoveInsteadOfSwordTech allows free adjacent step for enemy-targeted techs
    assert.equal(shouldCombatClickMoveInsteadOfSwordTech("rend", { dist: 1, blocked: false, hasEnemy: false, hasAlly: false, isSelf: false }), true);
    assert.equal(shouldCombatClickMoveInsteadOfSwordTech("rush", { dist: 1, blocked: false, hasEnemy: false, hasAlly: false, isSelf: false }), false);

    // Light sword CANNOT execute Heavy-only techniques
    assert.equal(await executeSwordTech("crush", 5, 4, {}), false);
    assert.equal(await executeSwordTech("battle_cry", 4, 4, {}), false);

    // 1. Rush (Light) moves up to 3 hexes as a free action (turnBusy stays false, CD=2)
    const rushOk = await executeSwordTech("rush", 7, 4, {});
    assert.equal(rushOk, true);
    assert.deepEqual(viewState.player, { x: 7, y: 4 });
    assert.equal(combat.turnBusy, false);
    assert.equal(combat.swordCooldowns.rush, 2);

    // 2. Whirlwind (Shared) hits all adjacent enemies
    const e1 = { id: "e1", name: "Goblin A", role: "melee", hp: 30, maxHp: 30, atk: 1, dmg: 2, range: 1, x: 8, y: 4, escaped: false };
    const e2 = { id: "e2", name: "Goblin B", role: "melee", hp: 30, maxHp: 30, atk: 1, dmg: 2, range: 1, x: 7, y: 3, escaped: false };
    combat.enemies = [e1, e2];
    const wwOk = await executeSwordTech("whirlwind", 7, 4, {});
    assert.equal(wwOk, true);
    assert.ok(e1.hp < 30 && e2.hp < 30, "Whirlwind must hit both adjacent foes");
    assert.equal(combat.swordCooldowns.whirlwind, 3);

    // 3. Rend (Light) applies 2-round bleed
    combat.turnBusy = false;
    e1.hp = 30;
    const rendOk = await executeSwordTech("rend", 8, 4, {});
    assert.equal(rendOk, true);
    assert.equal(e1.bleedTurns, 2);
    assert.ok(e1.bleedDmg >= 2);

    // 4. Execute (Light) deals double damage below 50% HP
    combat.turnBusy = false;
    e1.hp = 10; e1.maxHp = 30;
    const exOk = await executeSwordTech("execute", 8, 4, {});
    assert.equal(exOk, true);
    assert.equal(e1.hp, 0);

    // 5. Hamstring (Light) roots for 2 rounds
    combat.turnBusy = false;
    e2.hp = 40; e2.x = 8; e2.y = 4;
    const hamOk = await executeSwordTech("hamstring", 8, 4, {});
    assert.equal(hamOk, true);
    assert.equal(e2.rootedTurns, 2);

    // 5b. Flurry (Light) lands 2 swift strikes
    combat.turnBusy = false;
    const wLight = weaponInfo().baseDmg;
    e2.hp = 40; e2.x = 8; e2.y = 4;
    const flOk = await executeSwordTech("flurry", 8, 4, {});
    assert.equal(flOk, true);
    assert.equal(e2.hp, 40 - 2 * Math.max(2, Math.round(wLight * 0.65)));

    // Switch to Heavy Sword Tank (Broadsword + Plate Armor + Shield)
    store.character.slots.armor = "Plate Armor";
    store.character.slots.rightHand = "Iron Broadsword";
    store.character.slots.leftHand = "Oak Heater Shield";
    combat.turnBusy = false;
    combat.swordCooldowns = {};

    // Heavy sword CANNOT execute Light-only techniques
    assert.equal(await executeSwordTech("rush", 5, 4, {}), false);
    assert.equal(await executeSwordTech("rend", 8, 4, {}), false);

    // 6. Battle Cry (Heavy) grants 2 rounds of +2 DMG as a free action (CD=4)
    const cryOk = await executeSwordTech("battle_cry", 7, 4, {});
    assert.equal(cryOk, true);
    assert.equal(combat.battleCryRounds, 2);
    assert.equal(combat.turnBusy, false);
    assert.equal(combat.swordCooldowns.battle_cry, 4);

    // 6b. Iron Guard (Heavy) restores Soak and grants +2 DEF for 2 rounds as a free action
    const defBeforeGuard = playerDefense();
    const guardOk = await executeSwordTech("iron_guard", 7, 4, {});
    assert.equal(guardOk, true);
    assert.equal(combat.ironGuardRounds, 2);
    assert.equal(combat.turnBusy, false);
    assert.equal(playerDefense(), defBeforeGuard + 2);

    // 7. Crush (Heavy) deals baseDmg + 4 (+2 Battle Cry)
    const wHeavy = weaponInfo().baseDmg;
    e2.hp = 40; e2.maxHp = 40; e2.x = 8; e2.y = 4;
    const crushOk = await executeSwordTech("crush", 8, 4, {});
    assert.equal(crushOk, true);
    assert.equal(e2.hp, 40 - (wHeavy + 4 + 2));

    // 7b. Sunder (Heavy) deals baseDmg + 2 (+2 Battle Cry) and applies sunderedTurns = 2
    combat.turnBusy = false;
    e2.hp = 40; e2.x = 8; e2.y = 4;
    const sundOk = await executeSwordTech("sunder", 8, 4, {});
    assert.equal(sundOk, true);
    assert.equal(e2.sunderedTurns, 2);
    assert.equal(e2.hp, 40 - (wHeavy + 2 + 2));

    // 8. Stun (Heavy) knocks back and stuns for 1 turn
    combat.turnBusy = false;
    e2.hp = 40; e2.x = 8; e2.y = 4;
    const stunOk = await executeSwordTech("stun", 8, 4, {});
    assert.equal(stunOk, true);
    assert.equal(e2.stunned, 1);
    assert.ok(distDet(viewState.player, e2) >= 2, "Stun should knock target back 1 hex");
  } finally {
    Math.random = origRand;
    globalThis.setTimeout = origSetTimeout;
    combat.active = false;
    combat.turnBusy = false;
    combat.armedSwordTech = null;
    combat.swordCooldowns = {};
    combat.battleCryRounds = 0;
    combat.ironGuardRounds = 0;
    combat.fxList = [];
  }
});

test("bows and crossbows share identical weaponInfo stats, weather penalties, and Leather/Cloak synergy", () => {
  const prevWx = store.atlasState.weather;
  const prevMode = viewState.mode;
  const prevCtx = combat.arenaContext;
  viewState.mode = "combat";
  combat.arenaContext = { sourceMode: "overworld", submapTemplate: "" };

  setupCombatHero({ armor: "", rightHand: "Ash Shortbow [+1 DEX]" });
  store.atlasState.weather = { kind: "clear", stepsLeft: 10 };
  const clearBow = weaponInfo();

  setupCombatHero({ armor: "", rightHand: "Iron Crossbow [+1 DEX]" });
  const clearXbow = weaponInfo();
  assert.equal(clearXbow.bow, true);
  assert.equal(clearXbow.weaponStyle, "bow");
  assert.equal(clearXbow.isBowOrSling, true);
  assert.equal(clearXbow.atkBonus, clearBow.atkBonus);
  assert.equal(clearXbow.baseDmg, clearBow.baseDmg);
  assert.equal(clearXbow.range, clearBow.range);
  assert.equal(clearXbow.rangerSynergy, false);

  // Rain affects crossbows identically to bows (-1 ATK)
  store.atlasState.weather = { kind: "rain", stepsLeft: 10 };
  assert.equal(weaponInfo().atkBonus, clearBow.atkBonus - 1);

  // Leather Armor / Ranger's Cloak synergy adds +1 ATK and +1 DMG
  store.atlasState.weather = { kind: "clear", stepsLeft: 10 };
  setupCombatHero({ armor: "Leather Armor", rightHand: "Iron Crossbow [+1 DEX]" });
  const leatherXbow = weaponInfo();
  assert.equal(leatherXbow.rangerSynergy, true);
  assert.equal(leatherXbow.atkBonus, clearBow.atkBonus + 1);
  assert.equal(leatherXbow.baseDmg, clearBow.baseDmg + 1);

  setupCombatHero({ armor: "Ranger's Cloak", rightHand: "Ash Shortbow [+1 DEX]" });
  const cloakBow = weaponInfo();
  assert.equal(cloakBow.rangerSynergy, true);
  assert.equal(cloakBow.atkBonus, clearBow.atkBonus + 1);
  assert.equal(cloakBow.baseDmg, clearBow.baseDmg + 1);

  store.atlasState.weather = prevWx || { kind: "clear", stepsLeft: 14 };
  viewState.mode = prevMode;
  combat.arenaContext = prevCtx;
});

test("bow techniques: Backstep, Aimed Shot, Pinning Shot, Piercing Shot, Poison Arrow, and Volley work with bows and crossbows", async () => {
  setupCombatHero({ armor: "Leather Armor", rightHand: "Ash Shortbow" });
  store.character.bowSkill = {
    xp: 2000,
    learned: ["aimed_shot", "backstep", "pinning_shot", "volley", "piercing_shot", "poison_arrow"],
    prepared: ["aimed_shot", "backstep", "pinning_shot", "volley"]
  };
  viewState.mode = "combat";
  viewState.escapeHex = { x: 0, y: 0 };
  combat.active = true;
  combat.surpriseChecked = true;
  combat.turnBusy = false;
  combat.armedBowTech = null;
  combat.bowCooldowns = {};
  combat.allies = [];
  combat.hexEffects = [];
  combat.battleCryRounds = 0;

  const origRand = Math.random;
  const origSetTimeout = globalThis.setTimeout;
  Math.random = () => 0.9; // deterministic hit (roll 19)
  globalThis.setTimeout = (fn, ms) => (ms === 160 ? 0 : origSetTimeout(fn, 0));

  try {
    // Adjacent open hex moves instead of firing single-target enemy tech
    assert.equal(shouldCombatClickMoveInsteadOfBowTech("aimed_shot", { dist: 1, blocked: false, hasEnemy: false, hasAlly: false, isSelf: false }), true);
    assert.equal(shouldCombatClickMoveInsteadOfBowTech("backstep", { dist: 1, blocked: false, hasEnemy: false, hasAlly: false, isSelf: false }), false);
    assert.equal(shouldCombatClickMoveInsteadOfBowTech("volley", { dist: 1, blocked: false, hasEnemy: false, hasAlly: false, isSelf: false }), false);

    const e1 = { id: "e1", name: "Bandit", hp: 50, maxHp: 50, atk: 2, dmg: 3, range: 1, role: "melee", x: 7, y: 5 };
    const e2 = { id: "e2", name: "Archer", hp: 50, maxHp: 50, atk: 2, dmg: 3, range: 3, role: "archer", x: 8, y: 5 };
    combat.enemies = [e1, e2];

    const wBow = weaponInfo();

    // 1. Backstep (free 2-hex retreat without ending turn)
    const bsOk = await executeBowTech("backstep", 3, 5, {});
    assert.equal(bsOk, true);
    assert.equal(viewState.player.x, 3);
    assert.equal(viewState.player.y, 5);
    assert.equal(combat.turnBusy, false);
    assert.equal(combat.bowCooldowns.backstep, 2);

    // Move back closer so targets are within range 3
    viewState.player = { x: 5, y: 5 };

    // 2. Aimed Shot ignores cover and deals baseDmg + 2
    viewState.terrain[tKey(7, 5)] = "cover";
    const aimOk = await executeBowTech("aimed_shot", 7, 5, {});
    assert.equal(aimOk, true);
    assert.equal(e1.hp, 50 - (wBow.baseDmg + 2));

    // Switch to Steel Crossbow — functions identically!
    store.character.slots.rightHand = "Steel Crossbow";
    combat.turnBusy = false;
    combat.bowCooldowns = {};

    // 3. Pinning Shot roots for 2 rounds
    e1.hp = 50;
    const pinOk = await executeBowTech("pinning_shot", 7, 5, {});
    assert.equal(pinOk, true);
    assert.equal(e1.rootedTurns, 2);
    assert.equal(e1.hp, 50 - wBow.baseDmg);

    // 4. Piercing Shot deals baseDmg + 4
    combat.turnBusy = false;
    e1.hp = 50;
    const pierceOk = await executeBowTech("piercing_shot", 7, 5, {});
    assert.equal(pierceOk, true);
    assert.equal(e1.hp, 50 - (wBow.baseDmg + 4));

    // 5. Poison Arrow applies poisonTurns = 2
    combat.turnBusy = false;
    e1.hp = 50;
    const poisOk = await executeBowTech("poison_arrow", 7, 5, {});
    assert.equal(poisOk, true);
    assert.equal(e1.poisonTurns, 2);
    assert.ok(e1.poisonDmg >= 2);
    assert.equal(e1.hp, 50 - wBow.baseDmg);

    // 6. Volley hits both adjacent enemies (e1 at 7,5 and e2 at 8,5)
    combat.turnBusy = false;
    e1.hp = 50; e2.hp = 50;
    const volOk = await executeBowTech("volley", 7, 5, {});
    assert.equal(volOk, true);
    assert.equal(e1.hp, 50 - Math.max(2, wBow.baseDmg - 1));
    assert.equal(e2.hp, 50 - Math.max(2, wBow.baseDmg - 1));
  } finally {
    Math.random = origRand;
    globalThis.setTimeout = origSetTimeout;
    combat.active = false;
    combat.turnBusy = false;
    combat.armedBowTech = null;
    combat.bowCooldowns = {};
    combat.fxList = [];
  }
});

test("dagger techniques: dual-wield + Leather synergy, Shadowstep, Smoke Bomb, Envenom, Backstab, Throwing Knives, and Eviscerate", async () => {
  setupCombatHero({ armor: "Leather Armor", rightHand: "Steel Dirk", leftHand: "Steel Dirk" });
  store.character.daggerSkill = {
    xp: 2000,
    learned: ["shadowstep", "backstab", "throwing_knives", "smoke_bomb", "envenom", "eviscerate"],
    prepared: ["shadowstep", "backstab", "throwing_knives", "smoke_bomb"]
  };
  viewState.mode = "combat";
  viewState.escapeHex = { x: 0, y: 0 };
  combat.active = true;
  combat.surpriseChecked = true;
  combat.turnBusy = false;
  combat.armedDaggerTech = null;
  combat.daggerCooldowns = {};
  combat.allies = [];
  combat.hexEffects = [];

  const origRand = Math.random;
  const origSetTimeout = globalThis.setTimeout;
  Math.random = () => 0.9; // deterministic hit (roll 19)
  globalThis.setTimeout = (fn, ms) => (ms === 160 ? 0 : origSetTimeout(fn, 0));

  try {
    const wDag = weaponInfo();
    assert.equal(wDag.dagger, true);
    assert.equal(wDag.dualWield, true);
    assert.equal(wDag.rogueSynergy, true);
    assert.equal(wDag.atkBonus, 5); // DEX 14 (+2) + 2 dualWield + 1 rogueSynergy
    assert.equal(wDag.baseDmg, 9);  // 4 + 2 DEX + 2 dualWield + 1 rogueSynergy

    assert.equal(shouldCombatClickMoveInsteadOfDaggerTech("backstab", { dist: 1, blocked: false, hasEnemy: false, hasAlly: false, isSelf: false }), true);
    assert.equal(shouldCombatClickMoveInsteadOfDaggerTech("shadowstep", { dist: 1, blocked: false, hasEnemy: false, hasAlly: false, isSelf: false }), false);

    const e1 = { id: "e1", name: "Bandit", hp: 60, maxHp: 60, atk: 2, dmg: 3, range: 1, role: "melee", x: 8, y: 5 };
    combat.enemies = [e1];

    // 1. Shadowstep (free 3-hex move)
    const stepOk = await executeDaggerTech("shadowstep", 7, 5, {});
    assert.equal(stepOk, true);
    assert.equal(viewState.player.x, 7);
    assert.equal(combat.turnBusy, false);

    // 2. Smoke Bomb (free +3 DEF & empowers Backstab)
    const defBefore = playerDefense();
    const smokeOk = await executeDaggerTech("smoke_bomb", 7, 5, {});
    assert.equal(smokeOk, true);
    assert.equal(combat.smokeVeilRounds, 2);
    assert.equal(playerDefense(), defBefore + 3);
    assert.equal(combat.turnBusy, false);

    // 3. Envenom (free +2 DMG & Poison 2r)
    const envOk = await executeDaggerTech("envenom", 7, 5, {});
    assert.equal(envOk, true);
    assert.equal(combat.envenomRounds, 2);
    assert.equal(combat.turnBusy, false);

    // 4. Backstab (empowered by Smoke Veil -> 1.5x baseDmg + 2 Envenom, applies Poison)
    const bsOk = await executeDaggerTech("backstab", 8, 5, {});
    assert.equal(bsOk, true);
    assert.equal(e1.hp, 60 - (Math.round(wDag.baseDmg * 1.5) + 2));
    assert.equal(e1.poisonTurns, 2);

    // 5. Eviscerate (2x baseDmg against Poisoned target + 2 Envenom)
    combat.turnBusy = false;
    e1.hp = 60;
    const evisOk = await executeDaggerTech("eviscerate", 8, 5, {});
    assert.equal(evisOk, true);
    assert.equal(e1.hp, 60 - (wDag.baseDmg * 2 + 2));

    // 6. Throwing Knives (Range 3)
    combat.turnBusy = false;
    viewState.player = { x: 5, y: 5 };
    e1.hp = 60;
    const throwOk = await executeDaggerTech("throwing_knives", 8, 5, {});
    assert.equal(throwOk, true);
    assert.equal(e1.hp, 60 - (wDag.baseDmg + 2));
  } finally {
    Math.random = origRand;
    globalThis.setTimeout = origSetTimeout;
    combat.active = false;
    combat.turnBusy = false;
    combat.armedDaggerTech = null;
    combat.daggerCooldowns = {};
    combat.smokeVeilRounds = 0;
    combat.envenomRounds = 0;
    combat.ironGuardRounds = 0;
    combat.fxList = [];
  }
});
