const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const { join } = require("node:path");

const source = readFileSync(join(__dirname, "app-v2.js"), "utf8");
const start = source.indexOf("  function accountRoleChanged(");
const end = source.indexOf("  async function saveAccount(", start);
assert.ok(start >= 0 && end > start);

test("IT role is exclusive and warehouse scope is disabled only while IT is selected", () => {
  const service = { value: "service", checked: true };
  const it = { value: "it", checked: true };
  const warehouse = { value: "W1", disabled: false };
  const create = { checked: false, disabled: false, dataset: {} };
  const box = { classList: { toggle() {} } };
  const context = {
    $$: (selector) => selector.includes("account-role") ? [service, it] : [warehouse],
    $: (selector) => selector === "#account-can-create-warehouse" ? create : box,
  };
  runInNewContext(`${source.slice(start, end)}; accountRoleChanged("it")`, context);
  assert.equal(service.checked, false);
  assert.equal(warehouse.disabled, true);
  assert.equal(create.checked, true);
  service.checked = true;
  context.accountRoleChanged("service");
  assert.equal(it.checked, false);
  assert.equal(warehouse.disabled, false);
  assert.equal(create.checked, false);
});
