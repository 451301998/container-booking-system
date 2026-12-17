const {test}=require("node:test");
const assert=require("node:assert/strict");
const policy=require("./sync-policy.js");
const state=()=>({
  warehouses:[{id:"W",name:"One",active:true}],
  customers:[{code:"A",name:"A"},{code:"B",name:"B"}],
  dailyCaps:{},dailyLimits:{},slots:[{id:"S",warehouse:"W",date:"2099-02-01",capacity:2}],
  containers:[{id:"C",warehouse:"W",customer:"A",pieces:5},{id:"D",warehouse:"W",customer:"B"}],
  bookings:[]
});
const cmd={action:"create",containerId:"C",slotId:"S"};
const can=(a,b)=>policy.canRebase("/api/bookings/actions",cmd,a,b);
test("different customer and property order can rebase",()=>{
  const a=state(),b=state();
  b.warehouses[0]={active:true,id:"W",name:"One"};
  b.customers[1].name="B2";
  assert.equal(can(a,b),true);
});
test("reject a retry if the selected record, scope, capacity or occupancy changed",()=>{
  for(const edit of [
    b=>b.containers[0].pieces++, b=>b.customers[0].active=false, b=>b.slots[0].capacity++,
    b=>b.dailyCaps["W|2099-02-01"]=1,b=>b.dailyLimits["W|2099-02-01|A"]=1,
    b=>b.bookings.push({id:"B",slotId:"S",containerId:"D",status:"reschedule_pending"})
  ]){const b=state();edit(b);assert.equal(can(state(),b),false)}
});
test("different record edit can retry but deactivation needs fresh confirmation",()=>{
  const b=state();b.containers[1].pieces=3;
  assert.equal(policy.canRebase("/api/containers/C/quantity",{changes:{pieces:9}},state(),b),true);
  assert.equal(policy.canRebase("/api/customers/A",{changes:{active:false}},state(),b),false);
  assert.equal(policy.canRebase("/api/containers/D/quantity",{changes:{pieces:9}},state(),b),false);
});
test("preview filters by scope, separates occupied from unfinished and omits void records",()=>{
  const a=state();
  a.containers.push({id:"E",number:"private",warehouse:"X",customer:"A"},{id:"F",warehouse:"W",customer:"A",cancelled:true});
  a.bookings=[{containerId:"C",status:"pending"},{containerId:"D",status:"departed"},{containerId:"E",status:"confirmed"}];
  const impact=policy.deactivationImpact(a,"warehouses","W",id=>id==="W",["confirmed","departed"]);
  assert.deepEqual([impact.count,impact.unfinished,impact.occupied],[2,1,1]);
  const customer=policy.deactivationImpact(a,"customers","A",id=>id==="W",["confirmed","departed"]);
  assert.equal(customer.count,1);assert.equal(customer.occupied,0);
  assert(!customer.examples.includes("private"));
});
