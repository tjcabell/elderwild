import "./setup-env.js";
import test from "node:test";
import assert from "node:assert/strict";

import {
  getOwViewMode,
  owTiltY,
  owHexElev,
  owCurvePt,
  owUncurvePt,
  submapCurvePt,
  submapUncurvePt,
  getDetailTileLift
} from "../static/js/render-overworld.js";
import { isCastleFullyLitView } from "../static/js/render-detail.js";
import { viewState } from "../static/js/world.js";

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
