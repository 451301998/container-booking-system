// Pure read model. No network calls, timers or writes to booking data.
(function(root){
  "use strict";
  const stages={
    confirmed:["登记到仓","arrived"],arrived:["开始卸柜","unloading"],
    unloading:["完成卸货","completed"],completed:["司机离场","departed"]
  };
  const results={
    "运营审核通过":"service","运营拒绝预约":"service","运营通过改期":"service","运营拒绝改期":"service",
    "客服接受新日期":"ops","客服拒绝新日期":"ops"
  };
  function build({state,roles,userId,allowed,now,today,stamp,activeStatuses,failures,delays,realNow=Date.now()}){
    const has=role=>roles.includes("it")||roles.includes(role);
    const wh=new Map(state.warehouses.filter(w=>w.active!==false&&allowed(w.id)).map(w=>[w.id,w.name]));
    const customers=new Set(state.customers.filter(x=>x.active!==false).map(x=>x.code));
    const boxes=new Map(state.containers.filter(c=>!c.cancelled&&wh.has(c.warehouse)&&customers.has(c.customer)).map(c=>[c.id,c]));
    const whRows=new Map(state.warehouses.map(w=>[w.id,w]));
    const slots=new Map(state.slots.map(s=>[s.id,s]));
    const messages=[],active=new Set(),latest=new Map();
    const minutes=text=>{const t=stamp(text);return t==null?null:Math.floor((now-t)/60000)};
    const seen=new Set(),receipts=new Map();
    function add(c,b,kind,role,title,reason,time,action,urgent=false,identity=""){
      if(!has(role))return;
      const key=JSON.stringify([c.id,b?.id||"",kind,identity||time||"",urgent]);
      if(seen.has(key))return;
      seen.add(key);
      const entry={key,kind,role,title,reason,time,action,urgent,containerId:c.id,number:c.number,
        warehouse:wh.get(c.warehouse),bookingId:b?.id,task:action!=="detail",sort:stamp(time)??0};
      messages.push(entry);
      if(kind==="result")receipts.set(identity,entry);
    }
    for(const b of state.bookings){
      const c=boxes.get(b.containerId),s=slots.get(b.slotId);
      if(!c||!s||c.warehouse!==s.warehouse)continue;
      latest.set(c.id,b);
      if(activeStatuses.includes(b.status))active.add(c.id);
      const plan=s.date+" "+s.time,history=b.history||[];
      const move=b.status==="confirmed"&&b.changeRequest,target=move&&slots.get(move.slotId);
      if(b.status==="pending")add(c,b,"review","ops","预约待审核",plan+" · "+(b.pendingReason||"等待运营审核"),b.createdAt,"review");
      if(move&&target?.warehouse===c.warehouse)
        add(c,b,"move","ops","改期待审核",plan+" → "+target.date+" "+target.time+" · "+(move.moveReason||move.reason||"待审核"),move.requestedAt,"review",false,move.id);
      if(b.status==="reschedule_pending"){
        const since=history.find(x=>x.title==="运营指定新日期")?.time;
        const age=minutes(since),tier=age>=1440?24:age>=120?2:0;
        const reason=plan+" · "+(b.reviewNote||"请核对运营指定的新时段");
        add(c,b,"hold","service",tier?"待确认改期 · 已满 "+tier+" 小时":"请确认新时段",reason,since,"confirm",tier>0,tier+":"+since);
        if(tier&&!has("service"))add(c,b,"held","ops","临时占用已满 "+tier+" 小时",reason,since,"follow",true,tier+":"+since);
      }
      const timer=delays?.(b,s,whRows.get(c.warehouse),realNow)?.[0];
      const alert=timer&&(timer.level===2?"严重超时":"超时提醒")+" · "+timer.label;
      const detail=timer&&("预约 "+plan+" · 已过 "+timer.age+" 分钟 · 阈值 "+timer.threshold+" 分钟");
      if(timer&&!has("warehouse"))add(c,b,"delay","ops",alert,detail,timer.at,"detail",true,[s.id,timer.stage,timer.at,timer.level].join(":"));
      if(has("warehouse")&&Object.hasOwn(stages,b.status)&&(b.status!=="confirmed"||s.date<=today)){
        const [label,action]=stages[b.status],late=delays?!!timer:b.status==="confirmed"&&minutes(plan)!=null&&now-stamp(plan)>1800000;
        const when=b.status==="confirmed"?plan:b.status==="arrived"?b.arrivedAt:b.status==="unloading"?b.unloadStartedAt:b.completedAt;
        const step=history.find(x=>/登记到仓|开始卸柜|完成卸货|取消到仓|后台 IT 数据修正|运营通过改期|预约改期自动通过/.test(x.title));
        add(c,b,"work","warehouse",alert||(late?"逾时未到仓":label+"待处理"),detail||"预约 "+plan,when,action,late,timer?[s.id,b.status,timer.at,timer.level].join(":"):[s.id,b.status,step?.time,step?.title,history.length].join(":"));
      }
      for(const h of history){
        if(h.changeId&&["move","accept","cancel"].includes(h.changeKind)&&(has("ops")||has("warehouse"))){
          const cancel=h.changeKind==="cancel",label=cancel?"预约已取消":h.changeKind==="accept"?"客服接受新日期":"预约已改期";
          const info=[h.fromSlot+(cancel?"":" → "+h.toSlot),h.operatorName,h.changeReason].filter(Boolean).join(" · ");
          add(c,b,"change",has("ops")?"ops":"warehouse",label,info,h.time,"detail",false,h.changeId);
          if(h.changeKind==="accept")continue;
        }
        if(!h.noticeId||!Object.hasOwn(results,h.title))continue;
        const role=results[h.title];
        if(!has(role)||(h.notifyUserId&&h.notifyUserId!==userId))continue;
        // The same event appears only once when it is also an actionable rejection.
        add(c,b,"result",role,h.title,h.note||plan,h.time,"detail",false,h.noticeId);
      }
    }
    for(const b of state.bookings){
      if(b.status!=="no_show")continue;
      const c=boxes.get(b.containerId),s=slots.get(b.slotId);
      if(!c||c.warehouse!==s?.warehouse)continue;
      const retry=has("service")&&!active.has(c.id)&&latest.get(c.id)===b;
      add(c,b,"miss",has("service")?"service":has("ops")?"ops":"warehouse",retry?"已爽约 · 请提醒客户重新预约":"已爽约",
        s.date+" "+s.time+" · 原预约保留"+(retry?"，可重新选择时段":""),b.missedAt,retry?"book":"detail",true,b.id);
    }
    if(has("service"))for(const c of boxes.values()){
      const b=latest.get(c.id),h=b?.history?.[0],unbooked=!active.has(c.id);
      const retryMove=b?.status==="confirmed"&&!b.super&&!b.arrivedAt&&!b.changeRequest&&h?.title==="运营拒绝改期";
      const retry=unbooked&&["rejected","customer_rejected"].includes(b?.status);
      if(retryMove||retry){
        const title=retryMove?"改期被拒 · 原预约有效":b.status==="customer_rejected"?"已拒绝新时段，需重新预约":"预约被拒，需重新预约";
        const event=receipts.get(h?.noticeId);
        if(event){event.action=retryMove?"move":"book";event.task=true;event.title=title}
        else add(c,b,"retry","service",title,h?.note||b.reviewNote||"请重新选择时段",h?.time,retryMove?"move":"book");
      }
      if(!unbooked)continue;
      const failure=failures?.get(c.id);
      if(failure)add(c,null,"failure","service","提交异常，需核对",failure.message,failure.time,"verify",true);
      const since=b?(b.cancelledAt||h?.time):c.createdAt;
      if(b?.status!=="no_show"&&minutes(since)>=10080&&!retry)add(c,b,"idle","service","待预约已满 7 天","请核对货柜是否需要安排预约",since,"book");
    }
    return messages.sort((a,b)=>Number(b.urgent)-Number(a.urgent)||Number(b.task)-Number(a.task)||
      (a.task?a.sort-b.sort:b.sort-a.sort)||a.key.localeCompare(b.key));
  }
  if(typeof module==="object"&&module.exports)module.exports={build};
  else root.BookingNotifications={build};
})(globalThis);
