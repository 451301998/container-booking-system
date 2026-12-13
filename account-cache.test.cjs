const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { runInNewContext } = require("node:vm");

const source = readFileSync(join(__dirname, "app-v2.js"), "utf8");
function excerpt(from, to) {
  const start = source.indexOf(`  ${from}`), end = source.indexOf(`  ${to}`, start);
  assert.ok(start >= 0 && end > start);
  return source.slice(start, end);
}

test("business cache is scoped to the authenticated account", () => {
  const saved = new Map(), session = { user: { id: "U1" } };
  const context = {
    CACHE_KEY_PREFIX: "cache-", session, syncTimings: {},
    localStorage: { setItem: (key, value) => saved.set(key, value) },
    sharedState: () => ({ containers: [{ id: session.user.id }] }),
    performance: { now: () => 1 }, toast() {},
  };
  runInNewContext(`${excerpt("function cacheKey(", "function pendingKey(")}${excerpt("let localCacheWarningShown=", "function syncLabel(")}; saveLocal()`, context);
  session.user = { id: "U2" };
  context.saveLocal();
  assert.ok(saved.has("cache-U1"));
  assert.ok(saved.has("cache-U2"));
  assert.equal(JSON.parse(saved.get("cache-U2")).containers[0].id, "U2");
});

test("logout clears the current account cache and in-memory business state", async () => {
  const removed = [];
  const context = {
    stateDirty: false, stateWritePromise: null, syncBlockedByConflict: false, recordWritePending: false,
    session: { user: { id: "U1" }, role: "service", token: "token" },
    localStorage: { removeItem: (key) => removed.push(key) },
    cacheKey: () => "cache-U1", LEGACY_STORAGE_KEY: "old-cache",
    api: async () => ({}), stopCloudPolling() {}, clearContainerSelection() {},
    editedFields: new Set(), sessionStorage: { removeItem() {} },
    seed: () => ({ containers: [], bookings: [] }), data: { containers: [{ id: "C1" }] }, showLogin() {},
  };
  await runInNewContext(`${excerpt("async function logout(", "function visibleNavItems(")}; logout()`, context);
  assert.deepEqual(removed, ["cache-U1", "old-cache"]);
  assert.equal(context.session.user, null);
  assert.equal(context.data.containers.length, 0);
});
