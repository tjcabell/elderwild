import "./setup-env.js";
import test from "node:test";
import assert from "node:assert/strict";

import {
  getOwViewMode,
  owTiltY,
  owHexElev,
  owSkirtPalette,
  owCurvePt,
  owUncurvePt,
  submapCurvePt,
  submapUncurvePt,
  getDetailTileLift
} from "../static/js/render-overworld.js";
import { isCastleFullyLitView, getFireballAnimState, getSnowballAnimState, getCombatFxAnimState } from "../static/js/render-detail.js";
import { SUPPORTED_COMBAT_FX_STYLES, drawCombatFX } from "../static/js/render-combat-fx.js";
import { viewState, BIOME_STYLE, getBiomeFill } from "../static/js/world.js";

test("overworld projection modes, elevation, and globe curve round-trip", () => {
  window.__ewOwViewMode = "hybrid";
  assert.equal(getOwViewMode(), "hybrid");
  assert.equal(owTiltY(), 0.82);
  assert.ok(owHexElev("crag") > owHexElev("mtn"));
  assert.ok(owHexElev("mtn") > owHexElev("meadow"));

  const curved = owCurvePt(500, 320, 1000, 800);
  const back = owUncurvePt(curved.x, curved.y, 1000, 800);
  assert.ok(Math.abs(back.x - 500) < 1.5);
  assert.ok(Math.abs(back.y - 320) < 1.5);

  window.__ewOwViewMode = "flat";
  assert.equal(owTiltY(), 1);
  assert.equal(owHexElev("crag"), 0);
  window.__ewOwViewMode = "hybrid";
});

test("submap globe curve round-trip, detail tile lift, and castle lit check", () => {
  window.__ewOwViewMode = "hybrid";
  viewState.mode = "explore";
  const sc = submapCurvePt(420, 290, 900, 700);
  const sb = submapUncurvePt(sc.x, sc.y, 900, 700);
  assert.ok(Math.abs(sb.x - 420) < 1.5);
  assert.ok(Math.abs(sb.y - 290) < 1.5);

  assert.equal(getDetailTileLift("blocking", false), 14);
  assert.equal(getDetailTileLift("high", false), 8);
  assert.equal(getDetailTileLift("high", true), 3);
  assert.equal(getDetailTileLift("neutral", false), 0);

  viewState.isCastle = true;
  viewState.submapTemplate = "castle";
  assert.equal(isCastleFullyLitView(), true);
  viewState.isCastle = false;
  viewState.submapTemplate = "town";
  viewState.mode = "overworld";
});

test("getFireballAnimState transitions cleanly from flight to impact and clamps bounds", () => {
  const fx = { start: 1000, spinMs: 700, holdMs: 500 };

  const pre = getFireballAnimState(fx, 500);
  assert.equal(pre.phase, "flight");
  assert.equal(pre.flightT, 0);
  assert.equal(pre.headT, 0);
  assert.equal(pre.impactT, 0);

  const mid = getFireballAnimState(fx, 1350);
  assert.equal(mid.phase, "flight");
  assert.ok(mid.flightT > 0.49 && mid.flightT < 0.51);
  assert.ok(mid.headT > mid.flightT && mid.headT < 1);
  assert.equal(mid.impactT, 0);

  const hit = getFireballAnimState(fx, 1700);
  assert.equal(hit.phase, "impact");
  assert.equal(hit.headT, 1);
  assert.equal(hit.impactT, 0);

  const midBoom = getFireballAnimState(fx, 1950);
  assert.equal(midBoom.phase, "impact");
  assert.equal(midBoom.headT, 1);
  assert.ok(midBoom.impactT > 0.49 && midBoom.impactT < 0.51);

  const after = getFireballAnimState(fx, 9999);
  assert.equal(after.phase, "impact");
  assert.equal(after.headT, 1);
  assert.equal(after.impactT, 1);
});

test("getSnowballAnimState transitions cleanly from flight to impact and clamps bounds", () => {
  const fx = { start: 2000, dur: 960, flightMs: 500 };

  const pre = getSnowballAnimState(fx, 1500);
  assert.equal(pre.phase, "flight");
  assert.equal(pre.flightT, 0);
  assert.equal(pre.headT, 0);
  assert.equal(pre.impactT, 0);

  const mid = getSnowballAnimState(fx, 2250);
  assert.equal(mid.phase, "flight");
  assert.ok(mid.flightT > 0.49 && mid.flightT < 0.51);
  assert.ok(mid.headT > mid.flightT && mid.headT < 1);
  assert.equal(mid.impactT, 0);

  const hit = getSnowballAnimState(fx, 2500);
  assert.equal(hit.phase, "impact");
  assert.equal(hit.headT, 1);
  assert.equal(hit.impactT, 0);

  const midShatter = getSnowballAnimState(fx, 2730);
  assert.equal(midShatter.phase, "impact");
  assert.equal(midShatter.headT, 1);
  assert.ok(midShatter.impactT > 0.49 && midShatter.impactT < 0.51);

  const after = getSnowballAnimState(fx, 9999);
  assert.equal(after.phase, "impact");
  assert.equal(after.headT, 1);
  assert.equal(after.impactT, 1);
});

test("all 38 combat FX styles render cleanly in flight, impact, miss, and self-cast", () => {
  assert.equal(SUPPORTED_COMBAT_FX_STYLES.length, 38);

  const expected = [
    "fireball", "snowball", "lightning", "poison", "fear",
    "heal", "ward", "cleanse",
    "hex_lava", "hex_ice", "hex_gas", "hex_wall",
    "arrow", "melee", "beast_claw",
    "sword_rush", "sword_whirlwind", "sword_rend", "sword_execute",
    "sword_crush", "sword_stun", "sword_hamstring", "sword_battle_cry",
    "sword_iron_guard", "sword_sunder", "sword_flurry",
    "bow_aimed", "bow_backstep", "bow_pin", "bow_volley", "bow_pierce", "bow_poison",
    "dagger_shadowstep", "dagger_backstab", "dagger_throw", "dagger_smoke", "dagger_envenom", "dagger_eviscerate"
  ];
  for (const s of expected) {
    assert.ok(SUPPORTED_COMBAT_FX_STYLES.includes(s), `Missing FX style: ${s}`);
  }

  let saveDepth = 0;
  let lineDashCalls = 0;
  const noop = () => {};
  const grad = { addColorStop: noop };
  const mockCtx = {
    save() { saveDepth += 1; },
    restore() { saveDepth -= 1; assert.ok(saveDepth >= 0, "Unbalanced ctx.restore()"); },
    setLineDash() { lineDashCalls += 1; },
    createRadialGradient(x0, y0, r0, x1, y1, r1) {
      assert.ok([x0, y0, r0, x1, y1, r1].every((v) => Number.isFinite(v)), "NaN gradient arg");
      return grad;
    },
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop,
    quadraticCurveTo: noop, bezierCurveTo: noop, arc: noop,
    fill: noop, stroke: noop, fillRect: noop,
    translate: noop, rotate: noop,
    globalAlpha: 1, globalCompositeOperation: "source-over",
    fillStyle: "", strokeStyle: "", lineWidth: 1, lineCap: "butt", lineJoin: "miter"
  };

  for (const style of SUPPORTED_COMBAT_FX_STYLES) {
    for (const isHit of [true, false]) {
      for (const isCrit of [false, true]) {
        const fx = {
          kind: "dice", fxStyle: style, fxSeed: 4242,
          start: 1000, spinMs: 600, holdMs: 400, dur: 900, flightMs: 450,
          isHit, isCrit, mode: isCrit ? "enemy" : "player",
          tetherColor: style === "beast_claw" ? "#2dd4bf" : "#f59e0b"
        };
        assert.equal(getCombatFxAnimState(fx, 1250).phase, "flight");
        assert.equal(getCombatFxAnimState(fx, 1750).phase, "impact");

        // Ranged flight & impact
        assert.equal(drawCombatFX(mockCtx, fx, 100, 100, 260, 140, 1250, 26), true);
        assert.equal(drawCombatFX(mockCtx, fx, 100, 100, 260, 140, 1750, 26), true);
        // Self-cast (from === to)
        assert.equal(drawCombatFX(mockCtx, fx, 180, 180, 180, 180, 1750, 26), true);
      }
    }
  }
  assert.equal(saveDepth, 0, "Expected balanced ctx.save()/ctx.restore()");
  assert.equal(lineDashCalls, 0, "Expected zero setLineDash calls in combat FX");
});

test("BIOME_STYLE, owSkirtPalette, and getBiomeFill provide distinct palettes and safe patterns", () => {
  const keyBiomes = ["forest", "meadow", "taiga", "moor", "mtn", "crag", "badlands", "tundra", "river", "lake", "sea", "home_base"];
  const fills = new Set();
  for (const k of keyBiomes) {
    assert.ok(BIOME_STYLE[k]?.fill, `Missing fill for ${k}`);
    fills.add(BIOME_STYLE[k].fill);
    const sk = owSkirtPalette(k, true);
    assert.ok(sk && typeof sk.left === "string" && typeof sk.right === "string", `Invalid skirt palette for ${k}`);
  }
  assert.equal(fills.size, keyBiomes.length, "Expected distinct fills across key biomes");

  const noop = () => {};
  const mockCtx = {
    createPattern: () => ({ __mockPat: true }),
    fillRect: noop, strokeRect: noop, beginPath: noop, closePath: noop,
    moveTo: noop, lineTo: noop, quadraticCurveTo: noop, arc: noop, ellipse: noop,
    fill: noop, stroke: noop,
  };
  const prevDoc = globalThis.document;
  globalThis.document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => mockCtx }),
  };
  try {
    for (const k of Object.keys(BIOME_STYLE)) {
      const fill = getBiomeFill(mockCtx, k);
      assert.ok(fill, `getBiomeFill returned empty for ${k}`);
    }
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});
