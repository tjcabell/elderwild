import "./setup-env.js";
import test from "node:test";
import assert from "node:assert/strict";

import { store, createCharacter, wipeSave } from "../static/js/state.js";
import { combat, weaponInfo, playerDefense, pushDiceFX, pushPopFX, handleAllyDowned, resolvePendingRevivalRoll, getDefaultPreparedSpellId, resolveDefaultSpellForEnemyClick, shouldCombatClickMoveInsteadOfCast, getAttackFxStyle } from "../static/js/combat.js";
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

  // Dual-wielding melee adds +2 atkBonus
  setupCombatHero({ rightHand: "Iron Shortsword", leftHand: "Iron Shortsword" });
  const dual = weaponInfo();
  assert.equal(dual.dualWield, true);
  assert.equal(dual.atkBonus, 5); // +3 STR + 2 dualWield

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
