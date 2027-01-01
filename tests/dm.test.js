import "./setup-env.js";
import test from "node:test";
import assert from "node:assert/strict";

import {
  store,
  createCharacter,
  ensureProgressionFields,
  ensureAlignment,
  wipeSave,
  getCopper,
  restorePlayerSoak
} from "../static/js/state.js";
import { parseDMReply } from "../static/js/dm.js";

function freshDMState(level = 1) {
  localStorage.clear();
  wipeSave();
  createCharacter("Rowan", "Human", "Vanguard", { STR: 14, DEX: 12, CON: 14, INT: 10, WIS: 10, CHA: 12 });
  ensureProgressionFields(store.character);
  ensureAlignment(store.character);
  store.character.level = level;
  store.character.companions = [];
  store.pendingCoinsCopper = 0;
  store.pendingLoot = null;
  store.pendingCompanion = null;
  store._lootCapState = null;
  store.chat = [];
  store.leads = [];
  store.consequenceLedger = [];
}

test("parseDMReply parses coins, loot, damage with soak, ward, and heal", () => {
  freshDMState();
  store.character.hp = 16;
  restorePlayerSoak("FULL");

  const notices = [];
  const hooks = { showNotice: (msg, kind) => notices.push({ msg, kind }) };

  const out = parseDMReply(
    "You crack the coffer open. [COIN: +1g 5s 2c] [LOOT: Silver Dagger | type:weapon | stat:DEX | level:+1] [WARD: Runic Shell | soak:2 | hits:2]",
    hooks
  );

  assert.equal(out.includes("[COIN:"), false);
  assert.equal(out.includes("[LOOT:"), false);
  assert.equal(out.includes("[WARD:"), false);
  assert.equal(store.pendingCoinsCopper, 152);
  assert.deepEqual(store.pendingLoot, { name: "Silver Dagger [+1 DEX]", type: "weapon" });
  assert.deepEqual(store.character.ward, { name: "Runic Shell", soak: 2, hits: 2 });

  // Damage goes through soak first, then overflows to HP
  parseDMReply("A dart grazes you. [DAMAGE: 8]", hooks);
  assert.ok(store.character.hp < 16);

  // Full heal restores HP and soak
  parseDMReply("You rest by the fire. [HEAL: FULL]", hooks);
  assert.equal(store.character.hp, store.character.maxHp);
  assert.ok(notices.length >= 3);
});

test("parseDMReply blocks Mother Verna recruitment and ignores LLM debt tags", () => {
  freshDMState(3);
  store.character.debtQuest = "Bring Marsh Root";

  const reply = parseDMReply(
    "Mother Verna smiles warmly. [COMPANION_JOIN: Mother Verna | role:healer | hp:10] [DEBT_PAID] [DEBT_QUEST: Fake Quest]"
  );

  assert.equal(store.character.companions.length, 0);
  assert.equal(store.pendingCompanion, null);
  assert.equal(store.character.debtQuest, "Bring Marsh Root");
  assert.equal(reply.includes("[DEBT_"), false);
  assert.equal(reply.includes("[COMPANION_JOIN:"), false);
});

test("parseDMReply strips filler/buy actions and keeps concrete interaction actions", () => {
  freshDMState();
  const reply = parseDMReply(
    "Rain lashes the stone doorway.\n[ACTION: Press onward along the road | kind:scene]\n[ACTION: Buy a healing potion | kind:npc]\n[ACTION: Inspect the cracked runestone | kind:scene]\n[ACTION: Ask the wounded outrider about the riders | kind:npc]"
  );
  assert.equal(reply.includes("[ACTION:"), false);
  const labels = store.quickActions.map((a) => a.label);
  assert.ok(labels.includes("Inspect the cracked runestone"));
  assert.ok(labels.includes("Ask the wounded outrider about the riders"));
  assert.ok(!labels.some((l) => /press onward|^buy\b/i.test(l)));
});

test("parseDMReply enforces level-scaled party cap and alignment updates", () => {
  freshDMState(1);
  store.character.companions = [{ name: "Existing Ally", role: "melee", hp: 10, maxHp: 10 }];
  const startGood = store.character.alignment.goodEvil;

  parseDMReply(
    "A sell-sword nods. [COMPANION_JOIN: Bram | role:melee | hp:12 | atk:2 | dmg:3] [ALIGN: good:+4]"
  );

  // Level 1 cap is 1 companion — Bram must not be added when party is already at 1/1
  assert.equal(store.character.companions.length, 1);
  assert.equal(store.pendingCompanion, null);
  assert.ok(store.character.alignment.goodEvil > startGood);
  assert.equal(getCopper(), 150);
});

test("parseDMReply suppresses coins and loot on battle result / escape turns", () => {
  freshDMState();
  parseDMReply(
    "You dash through the brambles and escape. [COIN: +1g 2s] [LOOT: Torch | type:general]",
    {},
    { playerMsg: "[BATTLE_RESULT: Escaped! You broke away from the skirmish.]" }
  );
  assert.equal(store.pendingCoinsCopper, 0);
  assert.equal(store.pendingLoot, null);
});
