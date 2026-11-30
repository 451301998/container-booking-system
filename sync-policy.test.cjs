const { test } = require("node:test");
const assert = require("node:assert/strict");
const policy = require("./sync-policy.js");

test("temporary failures have bounded exponential retries", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((attempt) => policy.nextDelay(attempt, 503)),
    [2000, 4000, 8000, 16000, 32000, null]);
});
test("permission and version conflicts never retry automatically", () => {
  for (const status of [401, 403, 409]) assert.equal(policy.nextDelay(1, status), null);
});
test("unchanged version does not trigger a full state download", () => {
  assert.equal(policy.changed("v1", "v1"), false);
  assert.equal(policy.changed("v2", "v1"), true);
});

test("independent container edits and log entries merge without losing either user", () => {
  const base = { containers: [{ id: "A", pieces: 10 }, { id: "B", pieces: 20 }], logs: [] };
  const local = { containers: [{ id: "A", pieces: 11 }, { id: "B", pieces: 20 }], logs: [{ time: "2026-11-28 10:00", action: "A" }] };
  const remote = { containers: [{ id: "A", pieces: 10 }, { id: "B", pieces: 21 }], logs: [{ time: "2026-11-28 10:01", action: "B" }] };
  const result = policy.mergeSharedState(base, local, remote);
  assert.deepEqual(result.conflicts, []);
  assert.deepEqual(result.state.containers, [{ id: "A", pieces: 11 }, { id: "B", pieces: 21 }]);
  assert.equal(result.state.logs.length, 2);
});

test("same-field changes never merge automatically", () => {
  const base = { containers: [{ id: "A", pieces: 10 }] };
  const local = { containers: [{ id: "A", pieces: 11 }] };
  const remote = { containers: [{ id: "A", pieces: 12 }] };
  const result = policy.mergeSharedState(base, local, remote);
  assert.deepEqual(result.conflicts, ["state.containers[A].pieces"]);
  assert.equal(result.state.containers[0].pieces, 11);
});

test("deleting a record conflicts with another user's edit", () => {
  const base = { containers: [{ id: "A", pieces: 10 }] };
  const local = { containers: [] };
  const remote = { containers: [{ id: "A", pieces: 12 }] };
  assert.deepEqual(policy.mergeSharedState(base, local, remote).conflicts, ["state.containers[A]"]);
});

