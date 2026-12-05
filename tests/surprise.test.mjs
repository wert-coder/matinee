import assert from "node:assert/strict";
import test from "node:test";
import { eligibleSurprises } from "../web/src/surprise.ts";

const films = [
  { id: 1, title: "Loved" },
  { id: 2, title: "Passed" },
  { id: 3, title: "Saved" },
  { id: 4, title: "Current" },
  { id: 5, title: "Fresh" },
];

test("surprise eligibility removes judged, saved, and current films", () => {
  const result = eligibleSurprises(films, { 1: 1, 2: -1 }, [3], 4);
  assert.deepEqual(
    result.map((film) => film.id),
    [5],
  );
});

test("surprise eligibility keeps every unrated film", () => {
  const result = eligibleSurprises(films, { 1: 1 }, [3]);
  assert.deepEqual(
    result.map((film) => film.id),
    [2, 4, 5],
  );
});
