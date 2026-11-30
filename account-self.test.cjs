const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const { join } = require("node:path");

const source = readFileSync(join(__dirname, "app-v2.js"), "utf8");
const start = source.indexOf("  async function saveAccount(");
const end = source.indexOf("  async function toggleAccount(", start);
assert.ok(start >= 0 && end > start);

test("changing one's own role clears privileged data before loading the new scope", async () => {
  const context = {
    session: { user: { id: "U1", role: "it" }, role: "it", view: "accounts" },
    data: { accounts: [], containers: [{ id: "private" }] },
    val: selector => ({ "#account-name": "it-user", "#account-user": "User", "#account-password": "" })[selector] || "",
    $$: selector => selector.includes("account-role") ? [{ value: "service" }] : [{ value: "W1" }],
    $: () => ({ checked: false, disabled: false }),
    AccountPolicy: { validate: () => "", payload: values => values },
    fieldError: () => { throw new Error("unexpected validation error"); },
    flushBusinessData: async () => {},
    api: async path => path === "/api/auth/me" ? { user: { id: "U1", role: "service", roles: ["service"], warehouseIds: ["W1"] } } : {},
    seed: () => ({ accounts: [], containers: [] }),
    defaultViewFor: () => "dashboard",
    refreshState: async () => { assert.equal(context.data.containers.length, 0); },
    isIT: () => false, log() {}, closeModal() {}, toast() {}, renderShell() {}, render() {},
  };
  await runInNewContext(`${source.slice(start, end)}; saveAccount("U1")`, context);
  assert.equal(context.session.role, "service");
  assert.equal(context.session.view, "dashboard");
});
