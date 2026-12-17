(function(root){
  "use strict";
  const defaults={enabled:true,confirmed:[30,120],arrived:[30,60],unloading:[120,180],completed:[15,30]};
  const stageNames={confirmed:"逾时未到仓",arrived:"等待卸柜",unloading:"卸柜中",completed:"等待离场"};
  const reasons=["交通拥堵","司机原因","车辆故障","海关查验","港口延误","船期延误","客户原因","仓库原因","提前送达","预约信息错误","其他原因"];
  const planned=new Set(["confirmed","arrived","unloading","completed","departed","no_show"]);
  const clock=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Berlin",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
  const times=new Map();
  // German local timestamps have no offset in older records. Skip ambiguous/missing DST hours.
  function instant(value){
    if(!value)return null;
    if(times.has(value))return times.get(value);
    const str=String(value).replace("T"," ").replaceAll("/","-");
    let result=null;
    if(/(Z|[+-]\d\d:?\d\d)$/.test(str)){
      const date=Date.parse(value);if(Number.isFinite(date))result=date;
    }else if(/^\d{4}-\d\d-\d\d \d\d:\d\d(:\d\d)?$/.test(str)){
      const full=str.length===16?str+":00":str;
      const utc=Date.parse(full.replace(" ","T")+"Z");
      if(Number.isFinite(utc)){
        const possible=[utc-3600000,utc-7200000].filter(t=>clock.format(t)===full);
        if(possible.length===1)result=possible[0];
      }
    }
    if(times.size>=50000)times.clear();
    times.set(value,result);return result;
  }
  function local(value){
    if(!value)return "";
    if(/(Z|[+-]\d\d:?\d\d)$/.test(value)){const t=instant(value);return t===null?"":clock.format(t)}
    return String(value).replace("T"," ").replaceAll("/","-");
  }
  function minutes(a,b){
    const start=instant(a),end=typeof b==="number"?b:instant(b);
    return start===null||end===null||end<start?null:Math.floor((end-start)/60000);
  }
  function stageTimes(b,s){return [s.date+" "+s.time,b.arrivedAt,b.unloadStartedAt,b.completedAt,b.driverDepartedAt]}
  function delays(b,s,w,now=Date.now(),history=false){
    if(!s||!w||b.status==="no_show")return [];
    const rules=w.timers||defaults;
    if(!rules.enabled)return [];
    const points=stageTimes(b,s),list=[];
    Object.keys(stageNames).forEach((stage,i)=>{
      if(stage!==b.status&&(!history||!points[i+1]))return;
      const end=points[i+1]||now,age=minutes(points[i],end),[warn,critical]=rules[stage];
      if(age===null||age<warn||(stage==="confirmed"&&age===warn&&instant(points[0])+warn*60000===(typeof end==="number"?end:instant(end))))return;
      list.push({stage,label:stageNames[stage],age,level:age>=critical?2:1,at:points[i],threshold:age>=critical?critical:warn});
    });
    return list;
  }
  function arrival(b,s){
    const at=local(b.arrivedAt);
    if(!at)return null;
    const base=s.date+" "+s.time;
    const elapsed=instant(at)===null||instant(base)===null?null:Math.trunc((instant(at)-instant(base))/60000);
    return {bad:at.slice(0,10)!==s.date||Date.parse(at.replace(" ","T")+"Z")-Date.parse(base.replace(" ","T")+"Z")>1800000,elapsed};
  }
  function events(b){
    return (b.history||[]).filter(h=>h.changeKind||/改期|指定新日期|接受新日期|拒绝新日期|取消预约/.test(h.title||"")).map(h=>{
      const match=h.note?.match?.(/(\d{4}-\d\d-\d\d \d\d:\d\d) → (\d{4}-\d\d-\d\d \d\d:\d\d)/);
      const kind=h.changeKind||({"运营通过改期":"move","预约改期自动通过":"move","客服取消预约":"cancel","客服接受新日期":"accept"}[h.title]||"legacy");
      return {...h,kind,fromSlot:h.fromSlot||match?.[1]||"",toSlot:h.toSlot||match?.[2]||""};
    });
  }
  function period(date,grain){
    if(grain==="month")return date.slice(0,7);
    if(grain!=="week")return date;
    const d=new Date(date+"T12:00Z");d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
    return d.toISOString().slice(0,10);
  }
  const rate=(a,b)=>b>0?a/b:null;
  const avg=a=>a.length?Math.round(a.reduce((n,x)=>n+x,0)*10/a.length)/10:null;
  function analyze(state,filters,allowed,now=Date.now()){
    const {from,to,warehouse,customer,type,grain}=filters;
    const within=d=>!!d&&d>=from&&d<=to;
    const wh=new Map(state.warehouses.filter(w=>allowed(w.id)&&w.active!==false&&(warehouse==="all"||warehouse===w.id)).map(w=>[w.id,w]));
    const cust=new Set(state.customers.filter(c=>c.active!==false).map(c=>c.code));
    const boxes=new Map(state.containers.map(c=>[c.id,c])),slots=new Map(state.slots.map(s=>[s.id,s]));
    const usage=new Map(),actualRows=[],planRows=[],moves=[],cancellations=[],rows=[],changes=[],issues=[],work=[],timeouts=[],misses=[],days=new Map(),clients=new Map(),sites=new Map();
    const group=(map,key)=>{if(!map.has(key))map.set(key,{key,planned:0,normal:0,abnormal:0,missed:0,super:0,move:0,cancel:0,actual:0,finished:0});return map.get(key)};
    const day=date=>group(days,period(date,grain)),total=group(new Map(),"合计");
    for(const b of state.bookings){
      const c=boxes.get(b.containerId),s=slots.get(b.slotId),code=b.missedCustomer||c?.customer;
      if(!c||!s||!wh.has(s.warehouse)||!allowed(c.warehouse)||!cust.has(code))continue;
      if(["reschedule_pending",...planned].includes(b.status))usage.set(s.id,(usage.get(s.id)||0)+1);
      if((customer!=="all"&&customer!==code)||(type!=="all"&&(type==="super")!==!!b.super))continue;
      const name=wh.get(s.warehouse).name,plan=s.date+" "+s.time;
      const values=[c.number,b.id,name,code,plan],a=arrival(b,s);
      const bump=(date,k,byClient=false)=>{
        if(!within(date))return;
        total[k]++;day(date)[k]++;if(byClient)group(clients,code)[k]++;
      };
      for(const h of events(b)){
        const date=local(h.time).slice(0,10);
        if(!within(date)||h.kind==="miss")continue;
        if(["move","accept"].includes(h.kind))bump(date,"move");
        if(h.kind==="cancel")bump(date,"cancel");
        changes.push([c.number,b.id,name,code,local(h.time),h.title,h.fromSlot||null,h.toSlot||null,h.operatorName||h.user||null,h.changeKind?h.changeReason||null:h.note||null]);
        if(h.kind==="cancel")cancellations.push(changes.at(-1));
        if(["move","accept"].includes(h.kind))moves.push(changes.at(-1));
      }
      bump(local(b.arrivedAt).slice(0,10),"actual");bump(local(b.completedAt).slice(0,10),"finished");
      const current=planned.has(b.status);
      const verdict=b.status==="no_show"?"已爽约":!a?null:a.bad?"异常到仓":"正常到仓";
      const item=[...values,b.super?"超级":"普通",filters.labels[b.status]?.[0]||b.status,verdict,local(b.arrivedAt)||null,local(b.completedAt)||null];
      if(within(local(b.arrivedAt).slice(0,10)))actualRows.push(item);
      if(!within(s.date))continue;
      rows.push(item);
      if(!current)continue;
      planRows.push(item);
      bump(s.date,"planned",true);
      if(b.super)bump(s.date,"super",true);
      if(b.status==="no_show"){bump(s.date,"missed",true);misses.push([...values,b.missedAt]);continue}
      if(a)bump(s.date,a.bad?"abnormal":"normal",true);
      if(a?.bad)issues.push([...values,local(b.arrivedAt),a.elapsed,b.arrivalReason||"未填写",b.arrivalComment||null,b.arrivedBy||null]);
      const times=stageTimes(b,s).slice(1);
      const durations=[minutes(times[0],times[1]),minutes(times[1],times[2]),minutes(times[2],times[3]),minutes(times[0],times[3])];
      const slow=delays(b,s,wh.get(s.warehouse),now,true);
      for(const x of slow)timeouts.push([...values,x.label,x.age,x.threshold,x.level===2?"严重超时":"超时",x.stage===b.status?"进行中":"已结束"]);
      const key=name+" · "+period(s.date,grain)+" · "+s.warehouse;
      if(!sites.has(key))sites.set(key,{samples:[[],[],[],[]],count:0,slow:0});
      const site=sites.get(key);
      durations.forEach((n,i)=>{if(n!==null)site.samples[i].push(n)});
      const valid=wh.get(s.warehouse).timers?.enabled!==false&&(durations.slice(0,3).some(n=>n!==null)||(b.status==="arrived"&&minutes(times[0],now)!==null));
      if(valid){site.count++;if(slow.some(x=>x.stage!=="confirmed"))site.slow++}
      work.push([...values,...times.map(x=>local(x)||null),...durations]);
    }
    const capacity=[];
    for(const [id,w] of wh){
      const dates=new Map();
      for(const t of state.slots){
        if(t.warehouse!==id||!within(t.date)||(!t.active&&!usage.get(t.id)))continue;
        if(!dates.has(t.date))dates.set(t.date,{n:0,configured:false});
        const x=dates.get(t.date);x.n+=usage.get(t.id)||0;x.configured||=t.active&&!t.superOnly;
      }
      for(const [date,x] of dates){
        const cap=x.configured?(state.dailyCaps?.[id+"|"+date]??w.defaultDailyTotal??20):null;
        capacity.push([date,w.name,x.n,cap,rate(x.n,cap),cap===null?null:cap-x.n]);
      }
    }
    const metrics=x=>[x.key,x.planned,x.normal,x.abnormal,x.missed,rate(x.normal+x.abnormal,x.normal+x.abnormal+x.missed),rate(x.missed,x.normal+x.abnormal+x.missed),rate(x.normal,x.normal+x.abnormal),x.super];
    const top=["计划预约","正常到仓","异常到仓","爽约","履约率","爽约率","准时率","超级预约"];
    const summary=x=>[...metrics(x),x.actual,x.finished,x.cancel,x.move];
    const common=["柜号","预约编号","仓库","客户","计划时间"];
    const sheets=[
      ["运营汇总",["统计周期",...top,"实际到仓","实际完成","取消次数","生效改期"],[summary(total),...[...days.values()].sort((a,b)=>a.key.localeCompare(b.key)).map(summary)]],
      ["预约明细",[...common,"类型","状态","到仓判定","到仓时间","完成时间"],rows],
      ["客户履约",["客户",...top],[...clients.values()].map(metrics).sort((a,b)=>b[4]-a[4])],
      ["仓库作业",[...common,"实际到仓","开始卸柜","完成卸货","司机离场","等待(分)","卸柜(分)","离场等待(分)","在仓(分)"],work],
      ["爽约记录",[...common,"判定时间"],misses],
      ["异常到仓",[...common,"实际到仓","偏差(分)","原因","说明","登记人"],issues],
      ["预约变更",["柜号","预约编号","仓库","客户","事件时间","事件","原时段","新时段","操作人","原因或历史说明"],changes],
      ["Slot使用",["日期","仓库","已占用","日容量","使用率","剩余 / 超额负数"],capacity.sort((a,b)=>a[0].localeCompare(b[0]))],
      ["作业超时",[...common,"环节","耗时(分)","阈值(分)","等级","进度"],timeouts],
      ["作业汇总",["仓库 · 周期","平均等待(分)","平均卸柜(分)","平均离场等待(分)","平均在仓(分)","有效作业","作业超时率"],[...sites].map(([k,x])=>[k,...x.samples.map(avg),x.count,rate(x.slow,x.count)])]
    ];
    return {sheets,total,details:[planRows,actualRows,misses,issues,moves,cancellations]};
  }
  const api={defaults,stageNames,reasons,delays,arrival,instant,minutes,events,analyze};
  if(typeof module==="object"&&module.exports)module.exports=api;
  else root.Fulfillment=api;
})(globalThis);
