const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const { join } = require("node:path");

const source = readFileSync(join(__dirname, "app-v2.js"), "utf8");
function excerpt(from, to) {
  const start = source.indexOf(`  ${from}`);
  const end = source.indexOf(`  ${to}`, start);
  assert.ok(start >= 0 && end > start);
  return source.slice(start, end);
}

test("logging in with a pending draft does not overwrite it with cloud state", async () => {
  const draft = { containers: [{ id: "C1", pieces: 11 }], accounts: [] };
  const base = { containers: [{ id: "C1", pieces: 10 }] };
  const button = { disabled: false, setAttribute() {}, removeAttribute() {}, textContent: "" };
  const element = { classList: { add() {}, remove() {} } };
  let cloudRefreshes = 0, conflictChecks = 0;
  const context = {
    session: { user: null, token: "", role: null, view: null }, data: {},
    val: () => "worker", $: (selector) => ({ "#login-password": { value: "password" }, ".login-btn": button, "#login-screen": element, "#app": element })[selector],
    api: async () => ({ token: "test-token", user: { id: "U1", role: "service" } }),
    sessionStorage: { setItem() {}, removeItem() {} },
    localStorage: { getItem: () => JSON.stringify({ state: draft, base, version: "v1" }) },
    pendingKey: () => "pending-U1", migrate: (value) => value, defaultViewFor: () => "dashboard",
    refreshState: async () => { cloudRefreshes++; }, prepareSyncConflict: async () => { conflictChecks++; },
    isIT: () => false, refreshAccounts: async () => {}, startCloudPolling() {},
    editedFields: new Set(), renderShell() {}, render() {}, toast() {}, fieldError() {}, syncLabel() {},
    lastSyncedState: null, lastCloudUpdate: "", stateDirty: false, syncBlockedByConflict: false,
  };
  await runInNewContext(`${excerpt("async function login(", "function visibleNavItems(")}; login()`, context);
  assert.equal(cloudRefreshes, 0);
  assert.equal(conflictChecks, 1);
  assert.equal(context.data.containers[0].pieces, 11);
  assert.equal(context.syncBlockedByConflict, true);
});

test("logout is blocked while a local cloud write remains unresolved", async () => {
  let logoutRequests = 0;
  const context = {
    stateDirty: true, stateWritePromise: null, syncBlockedByConflict: true, recordWritePending: false,
    flushBusinessData: async () => { throw new Error("conflict"); },
    api: async () => { logoutRequests++; }, toast() {}, showSyncConflict() {},
  };
  await runInNewContext(`${excerpt("async function logout(", "function visibleNavItems(")}; logout()`, context);
  assert.equal(logoutRequests, 0);
});
