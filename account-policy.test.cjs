const { test } = require("node:test");
const assert = require("node:assert/strict");
const policy = require("./account-policy.js");

test("existing single-role accounts retain their role", () => {
  assert.deepEqual(policy.roles({ role: "service" }), ["service"]);
  assert.deepEqual(policy.roles({ role: "warehouse", warehouseIds: ["A"] }), ["warehouse"]);
});

test("multiple business roles and warehouses remain independent", () => {
  assert.deepEqual(policy.roles({ roles: ["service", "ops", "warehouse", "ops"] }), ["service", "ops", "warehouse"]);
  assert.deepEqual(policy.warehouseIds({ warehouseIds: ["A", "B", "A"] }), ["A", "B"]);
  assert.equal(policy.validate(["service", "ops"], ["A", "B"]), "");
});

test("IT stands alone and non-IT accounts need a warehouse", () => {
  assert.deepEqual(policy.roles({ roles: ["it", "ops"] }), ["it"]);
  assert.match(policy.validate(["it", "ops"], []), /不能/);
  assert.match(policy.validate(["service"], []), /仓库/);
  assert.equal(policy.validate(["it"], []), "");
});

test("account payload preserves role and warehouse selections without changing an omitted password", () => {
  assert.deepEqual(policy.payload({ account: "clerk", name: "Clerk", selectedRoles: ["service", "ops"],
    selectedWarehouses: ["A", "B"], canCreateWarehouse: false, password: "" }),
  { account: "clerk", name: "Clerk", role: "service", roles: ["service", "ops"],
    canCreateWarehouse: false, warehouseIds: ["A", "B"] });
});
