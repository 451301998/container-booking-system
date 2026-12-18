const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const { join } = require("node:path");

const source = readFileSync(join(__dirname, "app-v2.js"), "utf8");
const start = source.indexOf("  function hasUnsavedFormFields(");
const end = source.indexOf("  async function checkAppVersion(", start);
assert.ok(start >= 0 && end > start);

test("a new-version countdown pauses while a form has unsaved input", () => {
  const field = { isConnected: true };
  const editedFields = new Set([field]);
  const countdown = { textContent: "30" };
  const note = { textContent: "" };
  const button = { addEventListener(_event, handler) { this.click = handler; } };
  const layer = { className: "", innerHTML: "", querySelector(selector) {
    return ({ "#app-update-countdown": countdown, "#app-update-note": note, "#app-update-refresh": button })[selector];
  } };
  let tick, reloads = 0;
  const context = {
    health: {}, performance, AbortSignal, paintNetwork() {},
    editedFields, stateDirty: false, syncTimer: null, stateWritePromise: null, syncBlockedByConflict: false,
    activeCloudWrites: 0, recordWritePending: false,
    updatePromptVisible: false, updateCountdownTimer: null,
    document: { createElement: () => layer, body: { appendChild() {} } },
    setInterval: (callback) => { tick = callback; return 1; }, clearInterval() {},
    reloadForVersion: () => { reloads++; }, toast() {},
  };
  runInNewContext(`${source.slice(start, end)}; showUpdatePrompt("v2")`, context);
  for (let i = 0; i < 35; i++) tick();
  assert.equal(reloads, 0);
  assert.equal(countdown.textContent, "暂停");
  button.click();
  assert.equal(reloads, 0);
  field.isConnected = false;
  context.activeCloudWrites = 1;
  for (let i = 0; i < 30; i++) tick();
  assert.equal(reloads, 0);
  context.activeCloudWrites = 0;
  context.recordWritePending = true;
  for (let i = 0; i < 30; i++) tick();
  assert.equal(reloads, 0);
  context.recordWritePending = false;
  for (let i = 0; i < 30; i++) tick();
  assert.equal(reloads, 1);
});

test("an update prompt can be dismissed and reappears after saving", async () => {
  const field = { isConnected: true };
  const later = { hidden: false, addEventListener(_event, handler) { this.click = handler; } };
  const refresh = { addEventListener() {} };
  let removed = false, cleared = false, fetches = 0;
  const layer = { innerHTML: "", querySelector(selector) {
    return ({ "#app-update-later": later, "#app-update-refresh": refresh })[selector];
  }, remove() { removed = true; } };
  const context = {
    health: {}, performance, AbortSignal, paintNetwork() {},
    editedFields: new Set([field]), stateDirty: false, syncTimer: null, stateWritePromise: null,
    syncBlockedByConflict: false, activeCloudWrites: 0, recordWritePending: false, updatePromptVisible: false, deferredUpdateVersion: "", updateCountdownTimer: null,
    document: { hidden: false, createElement: () => layer, body: { appendChild() {} } },
    setInterval: () => 1, clearInterval: () => { cleared = true; },
    reloadForVersion() {}, toast() {}, APP_RELEASE: "v1",
    fetch: async () => { fetches++; return { ok: true, json: async () => ({ version: "v2" }) }; },
  };
  runInNewContext(`${source.slice(start, end)}; showUpdatePrompt("v2")`, context);
  assert.equal(later.hidden, false);
  later.click();
  assert.equal(removed, true);
  assert.equal(cleared, true);
  assert.equal(context.updatePromptVisible, false);
  assert.equal(context.deferredUpdateVersion, "v2");
  runInNewContext(source.slice(end, source.indexOf("  function startVersionChecks(", end)), context);
  await context.checkAppVersion();
  assert.equal(fetches, 0);
  field.isConnected = false;
  await context.checkAppVersion();
  assert.equal(fetches, 1);
  assert.equal(context.updatePromptVisible, true);
});

test("cloud write counter covers the full API request and clears on completion", async () => {
  let release;
  const pending = new Promise((resolve) => { release = resolve; });
  const context = {
    health: {}, performance, AbortSignal, paintNetwork() {},
    activeCloudWrites: 0,
    API_ORIGIN: "",
    session: { token: "" },
    fetch: () => pending,
  };
  const apiStart = source.indexOf("  async function api(");
  const apiEnd = source.indexOf("  let localCacheWarningShown", apiStart);
  runInNewContext(source.slice(apiStart, apiEnd), context);
  const request = context.api("/api/state", { method: "PUT", body: "{}" });
  assert.equal(context.activeCloudWrites, 1);
  release({ ok: true, json: async () => ({ updatedAt: "v2" }) });
  await request;
  assert.equal(context.activeCloudWrites, 0);
});
