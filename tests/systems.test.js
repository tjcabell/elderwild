import "./setup-env.js";
import test from "node:test";
import assert from "node:assert/strict";

import { store, createCharacter, wipeSave } from "../static/js/state.js";
import { viewState } from "../static/js/world.js";
import {
  extractDebtItemName,
  createResurrectionDebtContract,
  getDebtLead
} from "../static/js/resurrection-debt.js";
import {
  buildCampgroundScene,
  pickCampAmbushEnemies
} from "../static/js/campground.js";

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
