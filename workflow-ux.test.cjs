const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const { join } = require("node:path");

const source = readFileSync(join(__dirname, "app-v2.js"), "utf8");
const between = (start, end) => source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)));
const oneLine = (name) => source.split(/\r?\n/).find((line) => line.startsWith(`  function ${name}(`));

test("overdue arrival is a read-only German-time alert after 30 minutes", () => {
  const context = {
    slot: () => ({ date: "2026-12-09", time: "10:00" }),
    parseRecordedDateTime: (value) => {
      const date = new Date(value.replace(" ", "T") + ":00Z");
      return { sortValue: date.getTime() };
    },
  };
  const code = oneLine("isOverdueArrival");
  assert.ok(code);
  runInNewContext(code + "; result = [isOverdueArrival({status:'confirmed'}, {sortValue: Date.UTC(2026,11,9,10,30)}), isOverdueArrival({status:'confirmed'}, {sortValue: Date.UTC(2026,11,9,10,31)}), isOverdueArrival({status:'arrived'}, {sortValue: Date.UTC(2026,11,9,11,0)})]", context);
  assert.deepEqual(Array.from(context.result), [false, true, false]);
});

test("warehouse task default shows today and unfinished history, with status and search filters", () => {
  const containers = { a: { number: "ABCU123", reference: "REF-1" } };
  const slots = { today: { date: "2026-12-09" }, past: { date: "2026-12-08" }, future: { date: "2026-12-10" } };
  const context = { container: (id) => containers[id], slot: (id) => slots[id], isOverdueArrival: () => false };
  const base = { containerId: "a", status: "confirmed" };
  const filters = { taskQuery: "", taskStatus: "all", taskDateMode: "focus", taskDate: "2026-12-09" };
  Object.assign(context, { base, filters });
  runInNewContext(oneLine("taskMatchesFilters") + "; result = [taskMatchesFilters({...base,slotId:'today'},filters,'2026-12-09'),taskMatchesFilters({...base,slotId:'past'},filters,'2026-12-09'),taskMatchesFilters({...base,status:'departed',slotId:'past'},filters,'2026-12-09'),taskMatchesFilters({...base,slotId:'future'},filters,'2026-12-09'),taskMatchesFilters({...base,slotId:'today'},{...filters,taskQuery:'REF-1',taskStatus:'arrived'},'2026-12-09')]", context);
  assert.deepEqual(Array.from(context.result), [true, true, false, false, false]);
});

test("batch preview projection accounts for earlier rows before assigning review status", () => {
  const rows = [1, 2].map((rowNumber) => ({ rowNumber, c: { id: String(rowNumber), warehouse: "WH", customer: "CU" }, s: { id: "slot", date: "2026-12-09" } }));
  const context = {
    dailyKey: (w, d) => w + "|" + d,
    limitKey: (w, d, c) => w + "|" + d + "|" + c,
    remaining: () => 1,
    dailyCount: () => 0,
    dailyCap: () => 2,
    customerDayCount: () => 0,
    customerLimit: () => 2,
    rows,
  };
  runInNewContext(between("  function planBatchBookingRows(", "  function batchBookingSignature(") + "; result=planBatchBookingRows(rows)", context);
  assert.deepEqual(Array.from(context.result, (row) => row.status), ["confirmed", "pending"]);
  assert.equal(context.result[1].reason, "该 Slot 已满");
});

test("upload step only opens a preview and does not commit bookings", async () => {
  let previewed = null;
  const input = { files: [{ name: "batch.xlsx" }] };
  const context = {
    hasRole: () => true,
    $: () => input,
    readXlsxRows: async () => [{ rowNumber: 2, columns: ["ABCU123", "2026-12-09", "10:00"] }],
    showBatchBookingPreview: (rows) => { previewed = rows; },
    showBatchBookingErrors: () => { throw new Error("unexpected validation error"); },
    fieldError: () => { throw new Error("unexpected missing file"); },
  };
  await runInNewContext(between("  async function importBookings(", "  async function confirmBatchBookings(") + "; importBookings()", context);
  assert.equal(previewed.length, 1);
  assert.equal(previewed[0].rowNumber, 2);
});

test("review filters keep the selected warehouse and oldest pending request first", () => {
  const bookings = [
    { id: "new", containerId: "one", status: "pending", createdAt: "2026-12-09 10:00" },
    { id: "old", containerId: "one", status: "pending", createdAt: "2026-12-08 10:00" },
    { id: "other", containerId: "two", status: "pending", createdAt: "2026-12-07 10:00" },
  ];
  const context = {
    data: { bookings },
    session: { filters: { reviewQuery: "", reviewWarehouse: "WH-1", reviewFrom: "", reviewTo: "" } },
    container: (id) => id === "one" ? { warehouse: "WH-1", number: "ABCU123" } : { warehouse: "WH-2", number: "XYZU456" },
    isContainerVisible: () => true,
    parseRecordedDateTime: (value) => {
      const date = new Date(value.replace(" ", "T") + ":00Z");
      return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate(), sortValue: date.getTime() };
    },
    pad: (value) => String(value).padStart(2, "0"),
  };
  runInNewContext(oneLine("reviewAppliedAt") + oneLine("filteredReviewRows") + "; result=filteredReviewRows()", context);
  assert.deepEqual(Array.from(context.result, (row) => row.id), ["old", "new"]);
});

test("batch confirmation reopens preview if cloud changes the outcome", async () => {
  const button = { disabled: false, textContent: "确认整批提交", isConnected: true };
  const session = { batchBookingPreview: { sourceRows: [{ rowNumber: 2, columns: ["ABCU123", "2026-12-09", "10:00"] }], signature: "old" }, batchBookingSubmitting: false };
  const context = {
    session,
    hasRole: () => true,
    $: () => button,
    refreshState: async () => {},
    validateBatchBookingRows: () => ({ rows: [{}], errors: [] }),
    planBatchBookingRows: () => [{}],
    batchBookingSignature: () => "new",
    showBatchBookingPreview: () => { context.reopened = true; },
    showBatchBookingErrors: () => { throw new Error("unexpected validation error"); },
    toast: () => {},
  };
  await runInNewContext(between("  async function confirmBatchBookings(", "  window.App.confirmBatchBookings") + "; confirmBatchBookings()", context);
  assert.equal(context.reopened, true);
  assert.equal(session.batchBookingSubmitting, false);
  assert.equal(button.disabled, false);
});
