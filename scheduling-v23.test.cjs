const {test}=require("node:test");
const assert=require("node:assert/strict");
const policy=require("./sync-policy.js");
for(const action of ["move","moveApprove","moveReject"]) {
  test(action+" never silently replays a stale move request",()=>{
    const base={bookings:[],customers:[],containers:[],slots:[]};
    assert.equal(policy.canRebase("/api/bookings/actions",{action},base,base),false);
  });
}
