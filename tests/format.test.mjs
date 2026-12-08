import assert from "node:assert/strict";
import test from "node:test";
import { normalise } from "../web/src/format.ts";

test("normalise folds case, diacritics, and punctuation", () => {
  assert.equal(normalise("  Amélie  "), "amelie");
  assert.equal(normalise("AMELIE"), "amelie");
  assert.equal(normalise("Parasite"), "parasite");
  assert.equal(normalise("Amélie Poulain"), "amelie poulain");
  assert.equal(normalise("Wicked: For Good"), "wicked for good");
  assert.equal(normalise("Spider-Man"), "spider man");
  assert.equal(normalise("Schindler's List"), "schindlers list");
  assert.equal(normalise("Fast & Furious"), "fast and furious");
  assert.equal(
    normalise("Mission: Impossible – Dead Reckoning"),
    "mission impossible dead reckoning",
  );
  assert.equal(normalise("君の名は。"), "君の名は");
  assert.equal(normalise("Amélie!"), "amelie");
});
