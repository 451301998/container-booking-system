(function(root){
  "use strict";
  const clock=typeof module==="object"?require("./fulfillment.js"):root.Fulfillment;
  const normalize=v=>String(v??"").trim().toUpperCase();
  function parseBatch(text){
    const all=text.split(/[\s,，;；、]+/u).filter(Boolean).map(normalize);
    const values=[...new Set(all)];
    return {total:all.length,duplicates:all.length-values.length,values};
  }
  function duration(b,s){
    const {arrivedAt:a,unloadStartedAt:u,completedAt:c,driverDepartedAt:d}=b;
    const t=clock.instant(s&&s.date+" "+s.time),arrival=clock.instant(a);
    return [t==null||arrival==null?null:Math.trunc((arrival-t)/60000),clock.minutes(a,u),clock.minutes(u,c),clock.minutes(c,d),clock.minutes(a,d)];
  }
  function week(date){
    const d=new Date(date+"T12:00Z");
    d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
    return Array.from({length:7},(_,i)=>new Date(+d+86400000*i).toISOString().slice(0,10));
  }
  function tracks(bookings,slots){
    // The server appends bookings. Match by immutable container ID, never by reused numbers.
    const chains=new Map(),result=new Map();
    for(const b of bookings){
      if(!chains.has(b.containerId))chains.set(b.containerId,[]);
      chains.get(b.containerId).push(b);
    }
    for(const rows of chains.values())rows.forEach((b,i)=>{
      if(b.status!=="no_show")return;
      const later=rows.slice(i+1),end=later.findIndex(x=>x.arrivedAt);
      const list=end<0?later:later.slice(0,end+1),last=list.at(-1);
      const label=last?.arrivedAt?"已实际到仓":last?.status==="no_show"?"再次爽约":
        ["pending","reschedule_pending"].includes(last?.status)?"重新预约审核中":
        last?.status==="confirmed"?"已重新预约":"待重新预约";
      const next=list.find(x=>!["rejected","cancelled","customer_rejected"].includes(x.status));
      result.set(b.id,{label,list,minutes:clock.minutes(b.missedAt,next?.createdAt),next:slots.get(next?.slotId),arrival:last?.arrivedAt});
    });
    return result;
  }
  function changes(oldState,state){
    const result=[],boxes=new Map(oldState.containers.map(c=>[c.id,c])),prior=new Map(oldState.bookings.map(b=>[b.id,b]));
    const visible=new Map(state.containers.map(c=>[c.id,c]));
    function add(c,tone,label,field,b){
      if(c)result.push({id:c.id,number:c.number,tone,label,field,booking:b?.id});
    }
    for(const c of state.containers){
      const x=boxes.get(c.id);
      if(!x)add(c,"blue","新增货柜","row");
      else{
        if(x.sku!==c.sku||x.pieces!==c.pieces)add(c,"yellow","数量变更","qty");
        if(x.warehouse!==c.warehouse)add(c,"orange","切换仓库","wh");
        if(x.cancelled!==c.cancelled)add(c,"red",c.cancelled?"货柜作废":"恢复货柜","row");
      }
    }
    for(const b of state.bookings){
      const x=prior.get(b.id),c=visible.get(b.containerId);
      if(!c||x&&JSON.stringify(b)===JSON.stringify(x))continue;
      const title=b.history?.[0]?.title||"";
      const move=x&&(x.slotId!==b.slotId||JSON.stringify(x.changeRequest)!==JSON.stringify(b.changeRequest));
      const tone=/管理员|后台 IT|IT 修正/.test(title)?"purple":b.status==="cancelled"?"red":move?"orange":
        ["confirmed","completed","departed"].includes(b.status)?"green":b.status==="arrived"?"teal":"blue";
      add(c,tone,title||(move?"预约改期":"预约变更"),"state",b);
      for(const k of ["arrivedAt","unloadStartedAt","completedAt","driverDepartedAt"])
        if(x?.[k]!==b[k]&&(x?.[k]||b[k]))add(c,tone,title||"作业变更",k,b);
    }
    return result;
  }
  const api={normalize,parseBatch,duration,week,tracks,changes};
  if(typeof module==="object")module.exports=api;else root.Dispatch=api;
})(globalThis);
