import "./setup-env.js";
import test from "node:test";
import assert from "node:assert/strict";

import {
  store,
  createCharacter,
  saveState,
  loadState,
  wipeSave,
  setCopper,
  getCopper,
  fmtGP,
  parseItemBonus,
  getWornBonus,
  getEffectiveStat,
  getDefenseBreakdown,
  applyPlayerDamageWithSoak,
  restorePlayerSoak,
  getMaxCompanions,
  parseStackItem,
  formatStackItem,
  addItemToBackpack,
  consumeBackpackOne,
  mergeBackpackSlots,
  awardXP,
  ensureProgressionFields,
  ensureAlignment,
  adjustAlignment,
  recordWorldDelta,
  hasWorldDelta
} from "../static/js/state.js";

function resetHero(cls = "Vanguard", stats = { STR: 14, DEX: 12, CON: 14, INT: 10, WIS: 10, CHA: 10 }) {
  localStorage.clear();
  wipeSave();
  createCharacter("Rowan", "Human", cls, stats);
  ensureProgressionFields(store.character);
  ensureAlignment(store.character);
  return store.character;
}

test("saveState and loadState round-trip character and copper accurately", () => {
  const hero = resetHero("Vanguard");
  setCopper(345);
  assert.equal(getCopper(), 345);
  assert.equal(fmtGP(345), "3.45 GP");
  setCopper(-50);
  assert.equal(getCopper(), 0);
  setCopper(275);
  saveState();

  store.character = null;
  const loaded = loadState();
  assert.equal(loaded, true);
  assert.equal(store.character.name, hero.name);
  assert.equal(getCopper(), 275);
});

test("parseItemBonus, worn bonuses, and effective stats", () => {
  assert.deepEqual(parseItemBonus("Garrison Sword [+2 STR]"), { val: 2, stat: "STR" });
  assert.deepEqual(parseItemBonus("Signet [CHA +1]"), { val: 1, stat: "CHA" });
  assert.deepEqual(parseItemBonus("Cursed Band [-1 WIS]"), { val: -1, stat: "WIS" });
  assert.equal(parseItemBonus("Plain Torch"), null);

  resetHero("Vanguard", { STR: 14, DEX: 12, CON: 12, INT: 10, WIS: 10, CHA: 10 });
  store.character.slots.leftRing = "Ring of Might [+2 STR]";
  store.character.slots.charm1 = "Ogre Tooth [+1 STR]";
  assert.equal(getWornBonus("STR"), 3);
  assert.equal(getEffectiveStat("STR"), 17);
});

test("defense breakdown and soak pool absorb damage and decrement wards", () => {
  resetHero("Vanguard");
  store.character.slots.armor = "Plate Armor";
  store.character.slots.leftHand = "Oak Heater Shield";
  store.character.slots.rightHand = "Iron Shortsword";
  store.character.ward = { name: "Ironbark", soak: 2, hits: 2 };

  const def = getDefenseBreakdown();
  assert.equal(def.armor, 3);
  assert.equal(def.shield, 1);
  assert.equal(def.ward, 2);
  assert.equal(def.total, 6);

  restorePlayerSoak("FULL");
  store.character.hp = 16;
  const hit1 = applyPlayerDamageWithSoak(4);
  assert.equal(hit1.absorbed, 4);
  assert.equal(hit1.overflow, 0);
  assert.equal(store.character.hp, 16);
  assert.equal(store.character.ward.hits, 1);

  const hit2 = applyPlayerDamageWithSoak(5);
  assert.equal(hit2.absorbed, 2);
  assert.equal(hit2.overflow, 3);
  assert.equal(store.character.hp, 13);
  assert.equal(store.character.ward, null);

  // Equipping a wand disables armor and shield soak
  store.character.slots.rightHand = "Oak Wand";
  const wandDef = getDefenseBreakdown();
  assert.equal(wandDef.armor, 0);
  assert.equal(wandDef.shield, 0);
});

test("getMaxCompanions scales with level and caps at 3", () => {
  resetHero("Vanguard");
  store.character.level = 1;
  assert.equal(getMaxCompanions(), 1);
  store.character.level = 2;
  assert.equal(getMaxCompanions(), 2);
  store.character.level = 3;
  assert.equal(getMaxCompanions(), 3);
  store.character.level = 7;
  assert.equal(getMaxCompanions(), 3);
});

test("backpack stacking, torch cap, consume, and merge", () => {
  resetHero("Vanguard");
  store.character.slots.backpack = Array(10).fill("");

  assert.deepEqual(parseStackItem("Medallion x3"), { base: "Medallion", count: 3 });
  assert.equal(formatStackItem("Medallion", 1), "Medallion");
  assert.equal(formatStackItem("Medallion", 4), "Medallion x4");

  const r1 = addItemToBackpack("Medallion", 3);
  assert.equal(r1.added, 3);
  assert.equal(store.character.slots.backpack[0], "Medallion x3");

  const r2 = addItemToBackpack("Medallion", 4);
  assert.equal(r2.added, 4);
  assert.equal(store.character.slots.backpack[0], "Medallion x5");
  assert.equal(store.character.slots.backpack[1], "Medallion x2");

  const used = consumeBackpackOne(1);
  assert.equal(used, "Medallion");
  assert.equal(store.character.slots.backpack[1], "Medallion");

  // Torch cap allows only 1 torch in backpack
  const t1 = addItemToBackpack("Torch", 1);
  const t2 = addItemToBackpack("Torch", 1);
  assert.equal(t1.added, 1);
  assert.equal(t2.added, 0);
  assert.equal(t2.reason, "torch_cap");

  // Merge two partial stacks
  store.character.slots.backpack[3] = "Wolf Pelt x2";
  store.character.slots.backpack[4] = "Wolf Pelt x2";
  const m = mergeBackpackSlots(3, 4);
  assert.equal(m.ok, true);
  assert.equal(m.action, "merged");
  assert.equal(store.character.slots.backpack[4], "Wolf Pelt x4");
  assert.equal(store.character.slots.backpack[3], "");
});

test("XP progression, alignment shifts, and world deltas persist", () => {
  resetHero("Vanguard");
  assert.equal(store.character.level, 1);
  const res = awardXP(1200, "Quest clear");
  assert.equal(res.leveledUp, true);
  assert.ok(store.character.level >= 2);

  adjustAlignment({ dGoodEvil: 15, dLawChaos: 10 });
  assert.ok(store.character.alignment.goodEvil > 50);

  recordWorldDelta("clearedPois", "barrow_rim");
  assert.equal(hasWorldDelta("clearedPois", "barrow_rim"), true);
  assert.equal(hasWorldDelta("clearedPois", "unknown_site"), false);
});
