const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const { join } = require("node:path");

const source = readFileSync(join(__dirname, "app-v2.js"), "utf8");
const start = source.indexOf("  function buildCalendarIndex(");
const end = source.indexOf("  function calendarCapacityMarkup(", start);
assert.ok(start >= 0 && end > start);
const functions = source.slice(start, end);

test("month index preserves visible bookings and existing capacity semantics", () => {
  const date = "2026-12-01";
  const data = {
    warehouses: [{ id: "W1", active: true }, { id: "W2", active: true }],
    slots: [
      { id: "S1", warehouse: "W1", date, active: true },
      { id: "S2", warehouse: "W2", date, active: true },
      { id: "S3", warehouse: "W1", date: "2026-12-02", active: true, superOnly: true },
    ],
    containers: [
      { id: "C1", warehouse: "W1", visible: true },
      { id: "C2", warehouse: "W1", visible: true },
      { id: "C3", warehouse: "W2", visible: true },
      { id: "C4", warehouse: "W2", visible: false },
    ],
    bookings: [
      { id: "B1", containerId: "C1", slotId: "S1", status: "confirmed" },
      { id: "B2", containerId: "C2", slotId: "S1", status: "reschedule_pending" },
      { id: "B3", containerId: "C3", slotId: "S2", status: "completed" },
      { id: "B4", containerId: "C4", slotId: "S2", status: "confirmed" },
      { id: "B5", containerId: "C1", slotId: "S3", status: "confirmed" },
    ],
  };
  const context = {
    data,
    occupiedStatuses: ["confirmed", "reschedule_pending", "completed"],
    accessibleWarehouses: () => data.warehouses,
    isContainerVisible: (item) => item.visible,
    dailyKey: (warehouse, day) => `${warehouse}|${day}`,
    dailyCap: (warehouse) => warehouse === "W1" ? 2 : 3,
  };
  runInNewContext(`${functions}; all = buildCalendarIndex("all"); first = calendarCapacity("${date}", "all", all); selected = buildCalendarIndex("W1"); second = calendarCapacity("${date}", "W1", selected)`, context);
  assert.deepEqual(Array.from(context.all.bookings.get(date), (item) => item.id), ["B1", "B3"]);
  assert.equal(context.first.total, 5);
  assert.equal(context.first.used, 4); // A hidden customer still occupies its booked capacity.
  assert.equal(context.first.remaining, 1);
  assert.deepEqual(Array.from(context.selected.bookings.get(date), (item) => item.id), ["B1"]);
  assert.equal(context.second.total, 2);
  assert.equal(context.second.used, 2);
  assert.equal(context.all.configured.has("2026-12-02"), false); // Super-only slots do not configure ordinary daily capacity.
});
