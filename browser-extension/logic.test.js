import test from "node:test";
import assert from "node:assert/strict";
import { closePlan, duplicateTabs, staleTabs } from "./logic.js";
test("duplicates retain exact URL semantics including fragments", () => {
  assert.equal(
    duplicateTabs([
      { id: 1, url: "https://x/a" },
      { id: 2, url: "https://x/a" },
      { id: 3, url: "https://x/a#b" },
    ]).length,
    1,
  );
});
test("close preserves one copy and all protected tabs", () => {
  const tabs = [
    { id: 1, url: "https://x" },
    { id: 2, url: "https://x" },
    { id: 3, url: "https://y", active: true },
    { id: 4, url: "https://z", audible: true },
    { id: 5, url: "https://w", pinned: true },
  ];
  assert.deepEqual(closePlan(tabs, [1, 2, 3, 4, 5]), [2]);
});
test("stale tabs need an observed timestamp and remain protected", () => {
  assert.deepEqual(
    staleTabs(
      [{ id: 1 }, { id: 2 }, { id: 3, active: true }],
      { 1: 0, 3: 0 },
      200,
      100,
    ).map((t) => t.id),
    [1],
  );
});
