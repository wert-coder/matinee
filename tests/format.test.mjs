import assert from "node:assert/strict";
import test from "node:test";
import { normalise } from "../web/src/format.ts";

test("normalise folds case and diacritics", () => {
  assert.equal(normalise("  Amélie  "), "amelie");
  assert.equal(normalise("AMELIE"), "amelie");
  assert.equal(normalise("Parasite"), "parasite");
  assert.equal(normalise("Amélie Poulain"), "amelie poulain");
});
