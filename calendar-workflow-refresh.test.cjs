const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const { join } = require("node:path");

const source = readFileSync(join(__dirname, "app-v2.js"), "utf8");
const section = (start, end) => source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)));

test("open calendar detail refreshes the same date, row action, focus and scroll", () => {
  let rebuilt = false, focusNext = 0, selected = false, pressed = "false";
  const oldBody = { scrollTop: 137 }, oldTable = { scrollLeft: 52 };
  const newBody = { scrollTop: 0 }, newTable = { scrollLeft: 0 };
  const nextButton = { focus: () => { focusNext++; } };
  const row = { dataset: { bookingId: "BK-1" }, querySelector: (selector) => selector === ".row-actions .btn.primary" ? nextButton : null };
  const drawer = {
    dataset: { calendarDate: "2026-12-09" },
    classList: { contains: () => false },
    querySelector: (selector) => {
      if(selector === ".signature-calendar-drawer")return {};
      if(selector === ".drawer-body")return rebuilt ? newBody : oldBody;
      if(selector === ".drawer-body .table-wrap")return rebuilt ? newTable : oldTable;
      return null;
    },
    querySelectorAll: () => [row],
  };
  const day = { classList: { add: () => { selected = true; } }, setAttribute: (_, value) => { pressed = value; } };
  const calls = [];
  const context = {
    session: { view: "warehouse-calendar", filters: { warehouse: "WH-1" } },
    $: (selector) => selector === "#drawer" ? drawer : day,
    warehouseBookings: (date, warehouse) => { calls.push([date, warehouse]); return [{ id: "BK-1" }]; },
    openCalendarDayDrawer: (date, rows, options) => { rebuilt = true; calls.push([date, rows.length, options.focus]); },
  };
  runInNewContext(section("  function refreshVisibleCalendarDay(", "  function renderAfterWarehouseWorkflow(") + "; refreshVisibleCalendarDay('BK-1')", context);
  assert.deepEqual(calls, [["2026-12-09", "WH-1"], ["2026-12-09", 1, false]]);
  assert.equal(newBody.scrollTop, 137);
  assert.equal(newTable.scrollLeft, 52);
  assert.equal(selected, true);
  assert.equal(pressed, "true");
  assert.equal(focusNext, 1);
});

test("calendar detail shows the next operation immediately for each saved status", () => {
  const booking = { id: "BK-1", containerId: "C-1", slotId: "S-1", status: "confirmed" };
  const drawer = {
    dataset: { calendarDate: "2026-12-09" }, innerHTML: "",
    classList: { contains: () => false, remove: () => {} },
    querySelector: (selector) => {
      if(selector === ".signature-calendar-drawer")return drawer.innerHTML.includes("signature-calendar-drawer") ? {} : null;
      if(selector === ".drawer-body")return { scrollTop: 0 };
      if(selector === ".drawer-body .table-wrap")return { scrollLeft: 0 };
      if(selector === ".drawer-head .close")return { focus: () => {} };
      return null;
    },
    querySelectorAll: () => [],
  };
  const day = { classList: { add: () => {} }, setAttribute: () => {} };
  const context = {
    booking, copyIcon: () => "", slotText: () => "", stageStats: () => [], durationPanel: () => "",
    session: { view: "warehouse-calendar", filters: { warehouse: "WH-1" } },
    $: (selector) => selector === "#drawer" ? drawer : day,
    warehouseBookings: () => [booking],
    cnDateLong: () => "2026年12月9日",
    cnDate: () => "12月9日",
    arrivalState: () => "",
    uiIcon: () => "",
    focusDialog: () => {},
    warehouseTaskTable: null,
    canOperateWarehouse: () => true,
    slot: () => ({ date: "2026-12-09", time: "10:00" }),
    container: () => ({ id: "C-1", number: "ABCU1234567", size: 40, customer: "CU", warehouse: "WH-1" }),
    warehouse: () => ({ name: "WH-1" }),
    displayDateTime: () => "—",
    delayTag: () => "",
    arrivalBadge: () => "",
    badge: () => "",
    esc: (value) => String(value ?? ""),
  };
  const tableCode = source.split(/\r?\n/).find((line) => line.startsWith("  function warehouseTaskTable("));
  runInNewContext(section("  function warehouseActions(", "  function timelineRows(") + tableCode + section("  function openCalendarDayDrawer(", "  function renderAfterWarehouseWorkflow(") + "; openCalendarDayDrawer('2026-12-09',[booking],{focus:false})", context);
  for(const [status, expected] of [["confirmed", "登记到仓"], ["arrived", "开始卸柜"], ["unloading", "完成卸货"], ["completed", "司机离场"]]){
    booking.status = status;
    context.refreshVisibleCalendarDay("BK-1");
    assert.match(drawer.innerHTML, new RegExp(expected), status);
  }
  booking.status = "departed";
  context.refreshVisibleCalendarDay("BK-1");
  assert.doesNotMatch(drawer.innerHTML, /App\.open(?:Arrival|UnloadStart|Complete|DriverDeparture)/);
});

const workflowCode = source.slice(source.lastIndexOf("  submitWorkflowAction=async function("), source.indexOf("  function openCancelArrival("));

test("four warehouse actions refresh the drawer only after cloud confirmation", async () => {
  for(const key of ["arrived", "unloading", "completed", "departed"]){
    const events = [], button = { disabled: false, textContent: "" }, booking = { id: "BK-1" };
    const context = {
      canOperateWarehouse: () => true, recordWritePending: false,
      workflowActions: { [key]: { title: key, endpoint: key, timeField: key + "At" } },
      data: { bookings: [booking] },
      val: () => "2026-12-09T10:00",
      parseRecordedDateTime: () => ({ sortValue: 1 }),
      $: (selector) => selector === "#workflow-submit" ? button : null,
      AbortController,
      setTimeout,
      clearTimeout,
      saveCloudRecord: async (path, options) => {
        assert.equal(path, `/api/warehouse/bookings/BK-1/${key}`);
        assert.equal(options.resultField, "booking");
        events.push("accepted");
        return {};
      },
      closeModal: () => { events.push("close"); },
      toast: () => {},
      renderAfterWarehouseWorkflow: () => { events.push("render"); },
      showWorkflowError: (message) => { throw new Error(message); },
    };
    runInNewContext(workflowCode, context);
    await context.submitWorkflowAction("BK-1", key);
    assert.deepEqual(events, ["accepted", "close", "render"], key);
  }
});

test("failed warehouse save keeps the existing drawer and button state", async () => {
  const button = { disabled: false, textContent: "" }, events = [];
  const context = {
    canOperateWarehouse: () => true, recordWritePending: false,
    workflowActions: { arrived: { title: "登记到仓", endpoint: "arrived", timeField: "arrivedAt" } },
    data: { bookings: [{ id: "BK-1" }] },
    val: () => "2026-12-09T10:00",
    parseRecordedDateTime: () => ({ sortValue: 1 }),
    $: (selector) => selector === "#workflow-submit" ? button : null,
    AbortController,
    setTimeout,
    clearTimeout,
    saveCloudRecord: async () => { throw new Error("network unavailable"); },
    closeModal: () => { events.push("close"); },
    renderAfterWarehouseWorkflow: () => { events.push("render"); },
    showWorkflowError: () => { events.push("error"); },
  };
  runInNewContext(workflowCode, context);
  await context.submitWorkflowAction("BK-1", "arrived");
  assert.deepEqual(events, ["error"]);
  assert.equal(button.disabled, false);
});

test("accounts without warehouse operation role cannot submit a workflow action", async () => {
  const errors = [], context = { recordWritePending: false, canOperateWarehouse: () => false, showWorkflowError: (message) => { errors.push(message); } };
  runInNewContext(workflowCode, context);
  await context.submitWorkflowAction("BK-1", "arrived");
  assert.deepEqual(errors, ["当前账号没有仓库操作权限"]);
});

test("calendar redraw preserves the page and calendar scroll positions", () => {
  const main = { scrollTop: 140 }, oldWrap = { scrollLeft: 85 }, newWrap = { scrollLeft: 0 };
  let refreshed = null, rendered = false;
  const context = {
    $: (selector) => selector === ".main" ? main : selector === "#view .signature-calendar-wrap" ? (rendered ? newWrap : oldWrap) : null,
    window: { scrollY: 220, scrollTo: () => {} },
    render: () => { rendered = true; main.scrollTop = 0; },
    refreshVisibleCalendarDay: (bookingId) => { refreshed = bookingId; },
  };
  runInNewContext(section("  function renderAfterWarehouseWorkflow(", "  function warehouseBookings(") + "; renderAfterWarehouseWorkflow('BK-1')", context);
  assert.equal(main.scrollTop, 140);
  assert.equal(newWrap.scrollLeft, 85);
  assert.equal(refreshed, "BK-1");
});

test("cancel arrival also refreshes the open detail after cloud confirmation", async () => {
  const code = section("  async function cancelArrival(", "  function openAdminDataEditor(");
  const button = { disabled: false, textContent: "" }, events = [];
  const context = {
    $: () => button,
    recordWritePending: false,
    saveCloudRecord: async () => { events.push("accepted"); return {}; },
    closeModal: () => { events.push("close"); },
    toast: () => {},
    renderAfterWarehouseWorkflow: () => { events.push("render"); },
    lastCloudUpdate: "version-1",
  };
  runInNewContext(code, context);
  await context.cancelArrival("BK-1");
  assert.deepEqual(events, ["accepted", "close", "render"]);
});
