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

test("an edit made during an in-flight save remains queued for the next cloud write", async () => {
  let completeRequest, scheduled = 0;
  const statuses = [];
  const context = {
    health: {}, performance, AbortSignal, paintNetwork() {},
    session: { user: { id: "user" } }, canEditSharedState: () => true,
    stateDirty: true, syncBlockedByConflict: false, stateWritePromise: null,
    syncRetryCount: 0, syncTimer: null, lastCloudUpdate: "v1", lastCloudWriteAt: "", lastSyncedState: null,
    syncTimings: {}, performance: { now: () => 10 }, Blob,
    sharedState: () => ({ containers: [{ id: "A" }] }),
    api: () => new Promise((resolve) => { completeRequest = resolve; }),
    syncLabel: (value) => statuses.push(value), nowText: () => "2026-11-28 12:00",
    persistPendingDraft() {}, clearPendingDraft() {},
    scheduleCloudSave: () => { scheduled++; },
    ContainerSyncPolicy: { nextDelay: () => null }, prepareSyncConflict() {},
  };
  const running = runInNewContext(`${excerpt("async function pushState(", "function saveBusinessData(")}; pushState()`, context);
  context.stateDirty = true; // Another edit while the first request is still in flight.
  completeRequest({ updatedAt: "v2" });
  await running;
  assert.equal(context.lastCloudUpdate, "v2");
  assert.equal(context.stateDirty, true);
  assert.equal(scheduled, 1);
  assert.equal(statuses.at(-1), "待同步");
});

test("an in-flight edit is not mistaken for the state already accepted by cloud", async () => {
  let completeRequest;
  const local = { containers: [{ id: "A", pieces: 10 }] };
  const context = {
    health: {}, performance, AbortSignal, paintNetwork() {},
    session: { user: { id: "U1" } }, canEditSharedState: () => true,
    stateDirty: true, syncBlockedByConflict: false, stateWritePromise: null,
    syncRetryCount: 0, syncTimer: null, lastCloudUpdate: "v1", lastCloudWriteAt: "", lastSyncedState: null,
    syncTimings: {}, performance: { now: () => 10 }, Blob,
    sharedState: () => local, api: () => new Promise((resolve) => { completeRequest = resolve; }),
    syncLabel() {}, nowText: () => "2026-11-30 12:00", persistPendingDraft() {}, clearPendingDraft() {},
    saveLocal() {}, scheduleCloudSave() {}, ContainerSyncPolicy: { nextDelay: () => null }, prepareSyncConflict() {},
  };
  const running = runInNewContext(`${excerpt("async function pushState(", "function saveBusinessData(")}; pushState()`, context);
  local.containers[0].pieces = 11;
  context.stateDirty = true;
  completeRequest({ updatedAt: "v2" });
  await running;
  assert.equal(context.lastSyncedState.containers[0].pieces, 10);
  assert.equal(context.stateDirty, true);
});

test("an unchanged business snapshot does not issue another full cloud write", async () => {
  const state = { containers: [{ id: "A", pieces: 10 }] };
  let requests = 0, cleared = 0;
  const context = {
    health: {}, performance, AbortSignal, paintNetwork() {},
    session: { user: { id: "U1" } }, canEditSharedState: () => true,
    stateDirty: true, syncBlockedByConflict: false, stateWritePromise: null,
    lastSyncedState: state, lastSyncedSerialized: JSON.stringify(state), lastCloudUpdate: "v1",
    syncTimings: {}, performance: { now: () => 10 }, Blob,
    sharedState: () => state, api: async () => { requests++; },
    clearPendingDraft: () => { cleared++; }, syncLabel() {},
  };
  await runInNewContext(`${excerpt("async function pushState(", "function saveBusinessData(")}; pushState()`, context);
  assert.equal(requests, 0);
  assert.equal(cleared, 1);
  assert.equal(context.stateDirty, false);
});

test("a failed background read does not leave the status at already synced", async () => {
  const statuses = [];
  const context = {
    health: {}, performance, AbortSignal, paintNetwork() {},
    document: { hidden: false }, session: { user: { id: "user" } },
    recordWritePending: false, lastCloudUpdate: "v1",
    syncTimer: null, stateDirty: false, stateWritePromise: null, syncBlockedByConflict: false,
    suppressCloudSave: false, api: async () => { throw new Error("offline"); },
    syncLabel: (value) => statuses.push(value), hasUnsavedFormFields: () => false,
  };
  await runInNewContext(`${excerpt("async function pollCloudState(", "async function prepareSyncConflict(")}; pollCloudState()`, context);
  assert.equal(statuses.at(-1), "云端读取失败，数据可能不是最新");
  context.hasUnsavedFormFields = () => true;
  await context.pollCloudState();
  assert.equal(statuses.at(-1), "编辑中，暂停云端检查");
});

function compactSaveContext(){
  const data={customers:[{code:"A",name:"Old"},{code:"B",name:"Keep"}],logs:[]};
  const context={
    data, lastCloudUpdate:"v1", recordWritePending:false, stateDirty:false,
    syncStatusText:"已同步", syncTimings:{}, Blob, performance,
    sharedState:()=>data, saveLocal(){}, syncLabel(){}, nowText:()=>"15:40",
    flushBusinessData:async()=>{}, refreshState:async()=>assert.fail("unexpected full read"),
  };
  runInNewContext(excerpt("function applySavedRecord(", "async function saveRecordEdit("),context);
  return context;
}

test("one small PATCH waits for confirmation and updates only the saved customer",async()=>{
  const context=compactSaveContext();
  let release, started;
  const requestStarted=new Promise((resolve)=>{started=resolve});
  context.api=async(path,{method,body})=>{
    assert.equal(path,"/api/customers/A");
    assert.equal(method,"PATCH");
    assert.deepEqual(JSON.parse(body),{expectedUpdatedAt:"v1",changes:{name:"New"}});
    started();
    return new Promise((resolve)=>{release=resolve});
  };
  const options={payload:{changes:{name:"New"}},collection:"customers",key:"code"};
  const pending=context.saveCloudRecord("/api/customers/A",options);
  await requestStarted;
  assert.equal(context.data.customers[0].name,"Old");
  await assert.rejects(context.saveCloudRecord("/api/customers/A",options),/等待/);
  release({ok:true,previousUpdatedAt:"v1",updatedAt:"v2",record:{code:"A",name:"New"},legacyLog:{action:"编辑客户"}});
  await pending;
  assert.equal(context.data.customers[0].name,"New");
  assert.equal(context.data.customers[1].name,"Keep");
  assert.equal(context.lastCloudUpdate,"v2");
  assert.equal(context.lastSyncedState.logs[0].action,"编辑客户");
  assert.equal(context.recordWritePending,false);
});

test("a record response on a different base version cannot falsely advance the local snapshot",async()=>{
  const context=compactSaveContext();
  context.api=async()=>({ok:true,previousUpdatedAt:"v2",updatedAt:"v3",record:{code:"A",name:"New"}});
  context.refreshState=async()=>{throw new Error("offline")};
  const result=await context.saveCloudRecord("/api/customers/A",{collection:"customers",key:"code"});
  assert.equal(result.refreshFailed,true);
  assert.equal(context.lastCloudUpdate,"v1");
  assert.equal(context.data.customers[0].name,"Old");
  assert.equal(context.recordWritePending,false);
});
