import "./setup-env.js";
import test from "node:test";
import assert from "node:assert/strict";

import { store } from "../static/js/state.js";
import {
  classifyLandmarkCategory,
  drawLandmarkIcon,
  classifyDetailPoi,
  isBossPoi,
  isRoamingAquatic,
  isRoamingBeast,
  classifyCombatRole,
  classifyNpcFigurine
} from "../static/js/render-icons.js";

test("classifyLandmarkCategory maps landmark kinds and names accurately", () => {
  assert.equal(classifyLandmarkCategory({ name: "Aldervale", kind: "town" }), "town");
  assert.equal(classifyLandmarkCategory({ name: "Crow's Watch", kind: "" }), "tower");
  assert.equal(classifyLandmarkCategory({ name: "Sunken Barrow", kind: "" }), "cave");
  assert.equal(classifyLandmarkCategory({ name: "Mistwall Keep", kind: "" }), "castle");
  assert.equal(classifyLandmarkCategory({ name: "Sun Shrine", kind: "" }), "altar");
  assert.equal(classifyLandmarkCategory({ name: "Ancient Waystone", kind: "" }), "grove");
  assert.equal(classifyLandmarkCategory({ name: "Broken Wall", kind: "" }), "ruin");
});

test("classifyDetailPoi, classifyNpcFigurine, and classifyCombatRole categorize units", () => {
  assert.equal(classifyDetailPoi({ name: "Rusty Tavern", kind: "building" }), "tavern");
  assert.equal(classifyDetailPoi({ name: "Iron Smithy", kind: "building" }), "smithy");
  assert.equal(classifyDetailPoi({ name: "Locked Chest", kind: "chest" }), "chest");
  assert.equal(classifyDetailPoi({ name: "Market Guard", kind: "npc" }), "npc");

  assert.equal(classifyNpcFigurine({ name: "Mother Verna", role: "healer" }), "healer");
  assert.equal(classifyNpcFigurine({ name: "Captain Vance", role: "guard" }), "guard");
  assert.equal(classifyNpcFigurine({ name: "Lord Aldric", role: "lord" }), "lord");
  assert.equal(classifyNpcFigurine({ name: "Archivist Oren", role: "wizard" }), "wizard");

  assert.equal(classifyCombatRole({ name: "Dire Wolf", range: 1 }), "beast");
  assert.equal(classifyCombatRole({ name: "Goblin Archer", range: 3 }), "ranged");
  assert.equal(classifyCombatRole({ name: "Cultist Mage", range: 2 }), "caster");
  assert.equal(classifyCombatRole({ name: "Orc Raider", range: 1 }), "melee");
});

test("isBossPoi and isRoamingBeast identify special threats", () => {
  store.chapterGate = { bossName: "Barrow Lord" };
  assert.equal(isBossPoi({ name: "Barrow Lord", kind: "enemy" }), true);
  assert.equal(isBossPoi({ name: "Goblin Scout", kind: "enemy" }), false);
  assert.equal(isBossPoi({ name: "Sunken Captain", kind: "enemy", isBoss: true }), false);

  assert.equal(isRoamingBeast({ name: "Timber Wolf" }), true);
  assert.equal(isRoamingBeast({ name: "Bandit Raider" }), false);

  assert.equal(isRoamingAquatic({ name: "Abyssal Sea Serpent", aquatic: true }), true);
  assert.equal(isRoamingAquatic({ name: "Kraken Spawn" }), true);
  assert.equal(isRoamingAquatic({ name: "Highway Bandits" }), false);
  assert.equal(isRoamingAquatic({ name: "Dire Wolves" }), false);
});

test("home_base landmark category and tiered icon rendering work cleanly", () => {
  assert.equal(classifyLandmarkCategory({ name: "Hearthstead", kind: "home_base" }), "home_base");
  let saves = 0, restores = 0;
  const ctx = {
    save() { saves++; },
    restore() { restores++; },
    translate() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    arc() {},
    fill() {},
    stroke() {},
    fillRect() {},
    strokeRect() {},
  };
  for (const tier of [1, 2, 3]) {
    drawLandmarkIcon(ctx, 100, 100, "home_base", tier);
  }
  assert.equal(saves, 3);
  assert.equal(restores, 3);
});
