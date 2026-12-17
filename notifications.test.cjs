const test=require("node:test");
const assert=require("node:assert/strict");
const {build}=require("./notifications.js");
const stamp=v=>v?Date.parse(v.replace(" ","T")+"Z"):null;
function make(roles,bookings,time="2026-12-17 12:00",more={}){
  const state={warehouses:[{id:"W",name:"测试"},{id:"W2",name:"隔离"}],customers:[{code:"A"}],
    containers:[{id:"C",warehouse:"W",number:"BOX",customer:"A"},{id:"C2",warehouse:"W2",customer:"A"}],
    slots:[{id:"S",date:"2026-12-17",time:"11:30",warehouse:"W"},{id:"S2",date:"2026-12-18",time:"08:00",warehouse:"W"}],
    bookings:bookings.map((x,i)=>({id:String(i),slotId:"S",containerId:"C",...x}))};
  return build({state,roles,userId:"1",allowed:x=>x==="W",now:stamp(time),today:time.slice(0,10),stamp,
    activeStatuses:["pending","reschedule_pending","confirmed","arrived","unloading","completed","departed"],...more});
}
test("scope is applied to every role and includes only active boxes",()=>{
 for(const role of ["ops","service","warehouse","it"]){
   assert.equal(make([role],[{containerId:"C2",status:"pending"},{status:"pending",slotId:"unknown"}]).length,0);
   assert.equal(make([role],[{status:"confirmed"},{status:"pending"}],undefined,{allowed:()=>false}).length,0);
 }
});
test("approval belongs to requesting account even for same name and multiple roles",()=>{
 const row={status:"confirmed",history:[{title:"运营审核通过",noticeId:"ok",notifyUserId:"1",time:"2026-12-17 11:25"}]};
 assert.equal(make(["service"],[row]).length,1);
 assert.equal(make(["service"],[row],undefined,{userId:"2"}).length,0);
 assert.equal(make(["ops"],[row]).length,0);
 assert.equal(make(["service","ops"],[row]).length,1);
});
test("pending approvals and moves have distinct operations",()=>{
 const rows=make(["ops"],[{status:"pending"},{status:"confirmed",changeRequest:{id:"n",slotId:"S2"}}]);
 assert.deepEqual(rows.map(x=>x.kind).sort(),["move","review"]);
 assert(rows.every(x=>x.action==="review"));
});
test("temporary holds escalate without duplicate assignments",()=>{
 const row={status:"reschedule_pending",history:[{title:"运营指定新日期",time:"2026-12-17 10:00"}]};
 assert.equal(make(["ops"],[row],"2026-12-17 11:59").length,0);
 const two=make(["ops","service"],[row]);
 assert.equal(two.length,1);assert.equal(two[0].action,"confirm");assert(two[0].urgent);
 const day=make(["service"],[row],"2026-12-18 10:00");
 assert.notEqual(two[0].key,day[0].key);assert.match(day[0].title,/24/);
 assert.equal(make(["ops"],[{status:"reschedule_pending"}]).length,0);
});
test("arrival threshold, no future or departed reminders, workflow progression",()=>{
 const rows=[{status:"confirmed"},{status:"confirmed",slotId:"S2"},{status:"departed"}];
 const onTime=make(["warehouse"],rows);
 assert.equal(onTime.length,1);assert(!onTime[0].urgent);
 const late=make(["warehouse"],rows,"2026-12-17 12:00:01")[0];
 assert(late.urgent);assert.notEqual(late.key,onTime[0].key);
 for(const [status,next] of Object.entries({arrived:"unloading",unloading:"completed",completed:"departed"})){
   assert.equal(make(["warehouse"],[{status}])[0].action,next);
 }
});
test("reject stays actionable once and becomes a receipt after rebooking",()=>{
 const row={status:"rejected",history:[{title:"运营拒绝预约",noticeId:"reject",notifyUserId:"1",note:"原因"}]};
 const result=make(["service"],[row]);
 assert.equal(result.length,1);assert.equal(result[0].action,"book");
 const after=make(["service"],[row,{status:"confirmed"}]);assert.equal(after[0].task,false);
 assert.equal(after[0].key,result[0].key);
});
test("service decisions return only to proposing operator",()=>{
 const row={status:"customer_rejected",history:[{title:"客服拒绝新日期",notifyUserId:"1",noticeId:"n"}]};
 assert.equal(make(["ops"],[row])[0].action,"detail");
 assert.equal(make(["ops"],[row],undefined,{userId:"2"}).length,0);
 assert.equal(make(["service"],[row])[0].action,"book");
});
