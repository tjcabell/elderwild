import "./setup-env.js";
import test from "node:test";
import assert from "node:assert/strict";

import { store, createCharacter, wipeSave } from "../static/js/state.js";
import { combat, weaponInfo, playerDefense } from "../static/js/combat.js";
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
