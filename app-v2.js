(() => {
  const LEGACY_STORAGE_KEY="container-booking-production-v1",CACHE_KEY_PREFIX="container-booking-cache-v2-",PENDING_KEY_PREFIX="container-booking-pending-v1-";
  const APP_RELEASE="v25-coordination-rc1",VERSION_CHECK_INTERVAL=120000;
  function cleanDocumentUrl({home=false}={}){const url=new URL(location.href);url.search="";if(home){url.hash="";if(url.pathname.endsWith("/index.html"))url.pathname=url.pathname.slice(0,-"index.html".length)}return url.toString()}
  function clearDocumentQuery(){if(!location.search)return;const url=new URL(location.href);url.search="";history.replaceState(history.state,"",`${url.pathname}${url.hash}`)}
  clearDocumentQuery();
  const roles={service:{label:"客服",defaultView:"dashboard"},ops:{label:"运营",defaultView:"ops-dashboard"},warehouse:{label:"仓库",defaultView:"warehouse-calendar"},it:{label:"后台 IT",defaultView:"it-dashboard"}};
  const navItems={
    service:[["dashboard","▦","预约总览"],["containers","▤","货柜清单"],["booking","＋","发起预约"],["customers","◎","客户管理"],["warehouses","⌂","仓库管理"],["warehouse-calendar","□","仓库日历"],["audit-logs","☷","系统预约日志"]],
    ops:[["ops-dashboard","▦","运营看板"],["audit","✓","预约审核"],["slots","◷","Slot 配置"],["super","⚡","超级预约"],["warehouse-calendar","□","仓库日历"],["audit-logs","☷","系统预约日志"]],
    warehouse:[["warehouse-calendar","□","仓库日历"],["warehouse-tasks","▤","作业清单"],["audit-logs","☷","系统预约日志"]],
    it:[["it-dashboard","◆","系统总览"],["data-admin","✎","数据修改"],["containers","▤","货柜清单"],["customers","◎","客户管理"],["warehouses","⌂","仓库管理"],["audit","✓","预约审核"],["slots","◷","Slot 配置"],["super","⚡","超级预约"],["warehouse-calendar","□","仓库日历"],["warehouse-tasks","▤","作业清单"],["audit-logs","☷","系统预约日志"],["accounts","♙","账号管理"]]
  };
  for(const menus of Object.values(navItems))menus.push(["reports","","预约报表"],["follow","","异常跟进"]);
  const statusMap={no_show:["已爽约","bad"],draft:["待预约","neutral"],pending:["待运营审核","wait"],reschedule_pending:["待客服确认","info"],confirmed:["已预约","ok"],arrived:["已到仓","info"],unloading:["卸柜中","wait"],completed:["已完成卸货","ok"],departed:["司机已离场","neutral"],rejected:["已拒绝","bad"],customer_rejected:["客服拒绝改期","bad"],cancelled:["已取消","neutral"]};
  const occupiedStatuses=["no_show","reschedule_pending","confirmed","arrived","unloading","completed","departed"],activeStatuses=["pending",...occupiedStatuses.filter(status=>status!=="no_show")];
  const accountRoles=user=>AccountPolicy.roles(user);
  const hasRole=role=>accountRoles(session.user).includes("it")||accountRoles(session.user).includes(role);
  const isIT=()=>accountRoles(session.user).includes("it");
  const canOperateWarehouse=()=>hasRole("warehouse");
  const canEditSharedState=()=>isIT()||hasRole("service")||hasRole("ops");
  const roleLabels=user=>accountRoles(user).map(role=>roles[role]?.label||role).join("、")||"未分配";
  const defaultViewFor=user=>{const list=accountRoles(user);return list.includes("it")?"it-dashboard":list.includes("service")?"dashboard":list.includes("ops")?"ops-dashboard":"warehouse-calendar"};
  const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
  const esc=v=>String(v??"").replace(/[&<>'"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c]));
  const APP_TIME_ZONE="Europe/Berlin",pad=n=>String(n).padStart(2,"0"),iso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  const berlinFormatter=new Intl.DateTimeFormat("en-CA",{timeZone:APP_TIME_ZONE,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
  function berlinParts(date=new Date()){const parts={};berlinFormatter.formatToParts(date).forEach(({type,value})=>{if(type!=="literal")parts[type]=Number(value)});return parts}
  const berlinDateTimeParts=date=>{const p=berlinParts(date);return {year:p.year,month:p.month,day:p.day,hour:p.hour,minute:p.minute,second:p.second,sortValue:Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second)}};
  const plusDays=n=>{const p=berlinParts(),d=new Date(Date.UTC(p.year,p.month-1,p.day+n,12));return `${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}`};
  const isValidIsoDate=value=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const [y,m,d]=value.split("-").map(Number),check=new Date(Date.UTC(y,m-1,d,12));return check.getUTCFullYear()===y&&check.getUTCMonth()+1===m&&check.getUTCDate()===d};
  const cnDate=v=>{const [,m,d]=v.split("-").map(Number);return `${m}月${d}日`},cnDateLong=v=>{const [y,m,d]=v.split("-").map(Number);return `${y}年${m}月${d}日`};
  const nowText=()=>{const p=berlinParts();return `${p.year}-${pad(p.month)}-${pad(p.day)} ${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}`},uid=p=>`${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,6)}`;
  const localDateTimeValue=(date=new Date())=>{const p=berlinParts(date);return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`};
  function parseRecordedDateTime(value){if(!value)return null;const text=String(value).trim();if(/[zZ]$|[+-]\d{2}:?\d{2}$/.test(text)){const date=new Date(text);return Number.isNaN(date.getTime())?null:berlinDateTimeParts(date)}const match=text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?/);if(!match)return null;const year=Number(match[1]),month=Number(match[2]),day=Number(match[3]),hour=Number(match[4]),minute=Number(match[5]),second=Number(match[6]||0),check=new Date(Date.UTC(year,month-1,day,hour,minute,second));if(check.getUTCFullYear()!==year||check.getUTCMonth()+1!==month||check.getUTCDate()!==day||hour>23||minute>59||second>59)return null;return {year,month,day,hour,minute,second,sortValue:check.getTime()}}
  function displayDateTime(value){const p=parseRecordedDateTime(value);return p?`${p.year}-${pad(p.month)}-${pad(p.day)} ${pad(p.hour)}:${pad(p.minute)}`:(value||"—")}
  function seed(){
    return {version:5,warehouses:[],customers:[],containers:[],slots:[],bookings:[],dailyCaps:{},dailyLimits:{},accounts:[],logs:[]};
  }
  function migrate(raw){const fresh=seed(),d=raw||fresh;d.version=5;d.logs=d.logs||[];d.dailyCaps=d.dailyCaps||{};d.dailyLimits=d.dailyLimits||{};d.accounts=[];d.warehouses=(d.warehouses||[]).map(w=>({active:true,defaultDailyTotal:20,...w}));d.customers=(d.customers||[]).map(c=>({active:true,defaultDailyMax:6,...c}));d.containers=(d.containers||[]).map(c=>({cancelled:false,...c}));d.slots=d.slots||[];d.bookings=d.bookings||[];d.bookings.forEach(b=>b.history=b.history||[]);return d}
  let data=seed();
  let session={role:null,user:null,token:sessionStorage.getItem("container-session-token")||"",view:null,filters:{warehouse:"all",customer:"all",query:"",statuses:["draft","reschedule_pending","no_show"],slotDate:"",adminQuery:"",calendarMonth:plusDays(0).slice(0,7),taskDateMode:"focus",taskDate:plusDays(0),taskStatus:"all",taskQuery:"",reviewWarehouse:"all",reviewQuery:"",reviewFrom:"",reviewTo:""},pages:{},pageSizes:{},audit:{rows:[],total:0,page:1,pageSize:20,loading:false,filters:{query:"",warehouseId:"",eventType:"",operator:"",from:"",to:""}},statusMenuOpen:false,selectedDate:plusDays(0),superSelected:null,batchBookingPreview:null,batchBookingSubmitting:false};
  session.selectedContainerIds=new Set();session.batchMenuOpen=false;session.batchDraft=null;
  const CLOUD_POLL_INTERVAL=120000;
  let suppressCloudSave=false,syncTimer=null,cloudPollTimer=null,lastBusinessDate="",lastCloudUpdate="",stateReadPromise=null,stateWritePromise=null,stateDirty=false,syncRetryCount=0,versionCheckTimer=null,updateCountdownTimer=null,updatePromptVisible=false,deferredUpdateVersion="",activeCloudWrites=0;
  let syncStatusText="正在读取云端",lastCloudReadAt="",lastCloudWriteAt="",lastSyncedState=null,lastSyncedSerialized="",syncBlockedByConflict=false,syncConflict=null;
  let recordWritePending=false;
  const syncTimings={localSaveMs:0,serializeMs:0,requestMs:0,refreshMs:0,payloadBytes:0};
  const editedFields=new Set();
  function sharedState(){const {accounts,...state}=data;return state}
  function cacheKey(){return `${CACHE_KEY_PREFIX}${session.user?.id||session.user?.account||""}`}
  function pendingKey(){return `${PENDING_KEY_PREFIX}${session.user?.id||session.user?.account||""}`}
  let pendingDraftWarningShown=false;
  function persistPendingDraft(){
    if(!session.user)return;
    try{localStorage.setItem(pendingKey(),JSON.stringify({state:sharedState(),base:lastSyncedState,version:lastCloudUpdate}));pendingDraftWarningShown=false}
    catch{if(!pendingDraftWarningShown){pendingDraftWarningShown=true;toast("本机空间不足，无法保留离线草稿；请等待云端显示已同步后再离开页面","warning")}}
  }
  function clearPendingDraft(){if(session.user)localStorage.removeItem(pendingKey())}
  const API_ORIGIN=location.hostname.endsWith(".app.tcloudbase.com")||location.hostname.endsWith(".tcloudbaseapp.com")?"":"https://container-booking-d6doib212e061e-1494951598.ap-shanghai.app.tcloudbase.com";
  // A lost HTTP response is not proof that the transaction failed.
  const health={last:null,problem:"",pending:null,checking:false,savedMs:null};
  const quality=()=>navigator.onLine===false?"已断开":health.problem||(health.last==null?"待检测":health.last<=3000?"良好":health.last<=8000?"一般":"较慢");
  function paintNetwork(){
    const el=$("#v25-net");if(!el)return;
    el.textContent=quality();el.title=health.last==null?"最近一次请求尚未完成":"最近一次云端请求 "+health.last+" ms";
    el.dataset.slow=String(!["良好","一般","待检测"].includes(el.textContent));
  }
  function resetWorkspace(){
    Object.assign(health,{last:null,problem:"",pending:null,checking:false,savedMs:null});
    session.focusDate=null;session.calendarMode=null;session.follow=null;session.lookupCalendar=false;session.batchReturn=null;session.lastChanges=[];
    lastCloudReadAt="";lastCloudWriteAt="";
    Object.keys(syncTimings).forEach(k=>syncTimings[k]=0);
    $("#v25-notice")?.remove();closeDrawer();closeModal();paintNetwork();
  }
  async function verifyPending(retryBody){
    const job=health.pending;
    if(!job)return;
    if(job.token!==session.token||health.checking)throw Error("请等待同步核对完成");
    health.checking=true;
    try{
      const remote=await api("/api/state/version");
      if(job!==health.pending||job.token!==session.token)throw Error("账号或待提交内容已更改");
      if(!remote.updatedAt||remote.updatedAt!==job.base||remote.businessDate&&job.date&&remote.businessDate!==job.date){
        // Only a deliberate repeat of the same booking can enter the existing
        // version-conflict path, after proving the target and capacity are untouched.
        if(job.path==="/api/bookings/actions"&&retryBody===job.body&&remote.businessDate===job.date){
          const latest=await requestState(true);
          const scope=u=>JSON.stringify([u?.id,u?.roles,u?.role,u?.warehouseIds]);
          if(health.pending===job&&job.token===session.token&&scope(latest.user)===scope(session.user)&&
             ContainerSyncPolicy.canRebase(job.path,JSON.parse(job.body),lastSyncedState,migrate(latest.state))){
            health.pending=null;return;
          }
        }
        const e=Error("云端版本已更新，原操作可能已生效。已停止重试，请保留表单并核对最新数据。");
        e.status=409;e.code="RECHECK_REQUIRED";throw e;
      }
    }finally{health.checking=false}
  }
  async function checkCloud(){
    if(health.checking||recordWritePending||activeCloudWrites)return toast("请等待当前请求完成");
    if(stateDirty||syncBlockedByConflict||!health.pending)return retryCloudSync();
    const job=health.pending;
    try{
      await verifyPending();
      if(health.pending!==job)return;
      if(!$("#modal").classList.contains("is-hidden")||hasUnsavedFormFields()){
        toast("云端版本未变，请在原表单重新确认提交");return;
      }
      if(!window.confirm("云端版本未变，重新提交上次未确认的操作？")){
        if(window.confirm("放弃本次本机重试，并重新读取云端？此操作不会删除云端记录。")){
          await refreshState();renderShell();render();refreshVisibleCalendarDay();
        }
        return;
      }
      recordWritePending=true;
      await api(job.path,{method:job.method,body:job.body});
      await refreshState();renderShell();render();refreshVisibleCalendarDay();
      toast("已保存并核对最新数据");
    }catch(error){
      if(error.code==="RECHECK_REQUIRED"&&!hasUnsavedFormFields()&&$("#modal").classList.contains("is-hidden")){
        try{await refreshState();renderShell();render();refreshVisibleCalendarDay();toast("已读取最新版本，未重新提交。请核对原操作结果。");return}
        catch{toast("读取失败，保留原操作待核对");return}
      }
      toast(error.message,"error");
    }finally{recordWritePending=false}
  }
  async function api(path,options={}){
    const method=String(options.method||"GET").toUpperCase(),isWrite=!(["GET","HEAD","OPTIONS"].includes(method));
    const versioned=isWrite&&typeof options.body==="string"&&JSON.parse(options.body)?.expectedUpdatedAt;
    const token=session.token;
    if(versioned&&health.pending){
      await verifyPending(options.body);
      if(health.pending&&(health.pending.path!==path||health.pending.base!==versioned||path!=="/api/state"&&health.pending.body!==options.body))throw Error("请先核对上一次未确认的提交");
    }
    const start=performance.now();
    if(isWrite)activeCloudWrites++;
    try{
      const response=await fetch(`${API_ORIGIN}${path}`,{headers:{"Content-Type":"application/json",...(session.token?{Authorization:`Bearer ${session.token}`}:{}) ,...(options.headers||{})},...options,
        signal:options.signal||AbortSignal.timeout(30000)});
      let payload={};try{payload=await response.json()}catch{if(response.ok)throw Error("云端响应不完整，请核对同步结果")}
      if(!response.ok){const error=new Error(payload.error||"云端服务暂时不可用");error.status=response.status;error.code=payload.code;throw error}
      if(token===session.token){
        health.last=Math.round(performance.now()-start);health.problem="";
        if(versioned){
          if(!payload?.updatedAt&&!payload?.ok)throw Error("保存结果未确认");
          health.pending=null;health.savedMs=health.last;lastCloudWriteAt=nowText();
        }
      }
      return payload;
    }catch(e){
      if(token===session.token){
        health.problem=e.status===401?"登录过期":e.status===403?"权限受限":e.status===409?"数据冲突":!e.status?"连接异常":e.status>=500?"服务异常":"";
        if(versioned&&(!e.status||e.status>=500||e.status===408)){
          health.pending={path,method,body:options.body,base:versioned,date:lastBusinessDate,token};
          syncLabel("提交未确认，请核对");
        }
      }
      throw e;
    }finally{if(isWrite)activeCloudWrites--;paintNetwork()}
  }
  function markCloudChanges(before){
    const changes=Dispatch.changes(before,data).filter(x=>{
      const c=container(x.id);return c&&canAccessWarehouse(c.warehouse)&&warehouse(c.warehouse)?.active&&customer(c.customer)?.active;
    });
    if(!changes.length)return;
    const unique=new Map(),rows=$$("[data-box]");
    for(const x of changes){
      unique.set(x.id+"|"+x.label,x);
      for(const row of rows.filter(r=>r.dataset.box===x.id&&(!x.booking||!r.dataset.bookingId||r.dataset.bookingId===x.booking))){
        const cell=row.querySelector('[data-field="'+x.field+'"]')||row;cell.dataset.flash=x.tone;
        setTimeout(()=>{delete cell.dataset.flash},4500);
      }
      const b=data.bookings.find(b=>b.id===x.booking),s=slot(b?.slotId);
      if(s){
        for(const node of $$(".v25-cell").filter(n=>n.value===s.id)){
          const label=node.firstElementChild;label.dataset.flash=x.tone;setTimeout(()=>{delete label.dataset.flash},4500);
        }
        const day=$$(".signature-calendar-day").find(d=>d.getAttribute("aria-label")?.startsWith(s.date));
        if(day){day.dataset.flash=x.tone;setTimeout(()=>{delete day.dataset.flash},4500)}
      }
    }
    session.lastChanges=[...unique.values()];
    $("#v25-notice")?.remove();
    const message=document.createElement("button");message.id="v25-notice";message.type="button";message.className="btn";
    message.textContent=`${new Set(changes.map(x=>x.id)).size} 柜有更新 · 查看变化`;
    message.onclick=()=>{message.remove();openReadOnlyDrawer("本次云端变化",session.lastChanges.map(x=>{
      const c=container(x.id);if(!c||!canAccessWarehouse(c.warehouse))return "";
      return `<p class="v23-item"><strong>${esc(c.number)}</strong> ${esc(x.label)} ${readableBox(c)?hitActions(c):"已移出清单"}</p>`;
    }).join(""))};
    document.body.append(message);setTimeout(()=>message.remove(),9000);
  }
  let localCacheWarningShown=false;
  function saveLocal(){
    if(!session.user)return;
    const start=performance.now();
    try{localStorage.setItem(cacheKey(),JSON.stringify(sharedState()));localCacheWarningShown=false}
    catch{if(!localCacheWarningShown){localCacheWarningShown=true;toast("本机缓存空间不足，请等待云端显示已同步后再离开页面","warning")}}
    syncTimings.localSaveMs=Math.round(performance.now()-start);
  }
  function syncLabel(text){if(health.pending&&text==="已同步")text="上次提交未确认，请核对";syncStatusText=text;const el=$("#sync-status");if(el){$("#sync-retry").textContent=health.pending||stateDirty?"核对并重试":"刷新数据";el.textContent=text;el.dataset.sync=/失败|错误|冲突/.test(text)?"error":/未同步|待同步|同步中|正在|未确认/.test(text)?"pending":"ok";el.title=`最近读取：${lastCloudReadAt||"尚未成功"}；最近保存：${lastCloudWriteAt||"尚未提交"}；上次本地保存 ${syncTimings.localSaveMs}ms，序列化 ${syncTimings.serializeMs}ms，云端请求 ${syncTimings.requestMs}ms，刷新 ${syncTimings.refreshMs}ms，提交 ${(syncTimings.payloadBytes/1024).toFixed(1)} KiB`}}
  function scheduleCloudSave(delay=250){if(syncBlockedByConflict)return;clearTimeout(syncTimer);syncTimer=setTimeout(()=>{syncTimer=null;pushState().catch(error=>toast(`云端同步失败：${error.message}`))},delay)}
  async function pushState(){
    if(!session.user||!canEditSharedState()||!stateDirty||syncBlockedByConflict)return;
    if(stateWritePromise)return stateWritePromise;
    const serializeAt=performance.now(),stateJson=JSON.stringify(sharedState());
    if(lastSyncedState&&stateJson===lastSyncedSerialized){stateDirty=false;clearPendingDraft();syncLabel("已同步");return {updatedAt:lastCloudUpdate,skipped:true}}
    const body=`{"state":${stateJson},"expectedUpdatedAt":${JSON.stringify(lastCloudUpdate)}}`;
    const sentState=JSON.parse(stateJson);
    syncTimings.serializeMs=Math.round(performance.now()-serializeAt);syncTimings.payloadBytes=new Blob([body]).size;
    stateDirty=false;syncLabel("正在保存云端");const requestAt=performance.now();
    stateWritePromise=api("/api/state",{method:"PUT",body});
    try{
      const payload=await stateWritePromise;
      syncTimings.requestMs=Math.round(performance.now()-requestAt);lastCloudUpdate=payload.updatedAt||lastCloudUpdate;
      lastCloudWriteAt=nowText();lastSyncedState=sentState;lastSyncedSerialized=stateJson;syncRetryCount=0;
      if(stateDirty)persistPendingDraft();else{clearPendingDraft();saveLocal()}
      syncLabel(stateDirty?"待同步":"已同步");return payload;
    }catch(error){
      syncTimings.requestMs=Math.round(performance.now()-requestAt);stateDirty=true;syncRetryCount+=1;persistPendingDraft();
      if(error.status===409){syncBlockedByConflict=true;syncLabel("数据冲突，本地修改未提交");try{await prepareSyncConflict()}catch{syncLabel("数据冲突，云端读取失败")}}
      else{syncLabel("保存失败，未同步到云端");const delay=ContainerSyncPolicy.nextDelay(syncRetryCount,error.status);if(delay!==null)scheduleCloudSave(delay)}
      throw error;
    }finally{
      stateWritePromise=null;
      if(stateDirty&&!syncBlockedByConflict&&!syncTimer&&syncRetryCount===0)scheduleCloudSave();
    }
  }
  function saveBusinessData(){if(session.user&&canEditSharedState()&&!suppressCloudSave){stateDirty=true;syncRetryCount=0;const started=performance.now();persistPendingDraft();syncTimings.localSaveMs=Math.round(performance.now()-started);syncLabel(syncBlockedByConflict?"数据冲突，本地修改未提交":"待同步");scheduleCloudSave()}else saveLocal()}
  const save=saveBusinessData;
  // Keep configuration drafts and conflict recovery, but wait for cloud confirmation.
  async function confirmSharedSave(message,close=true){
    recordWritePending=true;
    const modal=$("#modal");
    if(modal)modal.inert=true;
    try{
      save();
      await flushBusinessData();
      recordWritePending=false;
      if(close)closeModal();
      render();toast(message);
    }catch(error){
      recordWritePending=false;
      if(close)closeModal();
      toast("尚未确认保存，请查看同步状态或处理草稿："+error.message,"error");
    }finally{if(modal)modal.inert=false;recordWritePending=false}
  }
  async function flushBusinessData(){clearTimeout(syncTimer);syncTimer=null;if(stateWritePromise)await stateWritePromise;if(syncBlockedByConflict)throw new Error("本地修改与云端冲突，请先处理同步冲突");while(stateDirty&&session.user&&canEditSharedState())await pushState()}
  async function requestState(fresh=false){if(fresh&&stateReadPromise){try{await stateReadPromise}catch{}}if(stateReadPromise)return stateReadPromise;const request=api("/api/state");stateReadPromise=request;try{return await request}finally{if(stateReadPromise===request)stateReadPromise=null}}
  async function refreshState(){
    if(syncBlockedByConflict)throw new Error("本地修改与云端冲突，请先处理同步冲突");
    if(syncTimer||stateDirty||stateWritePromise)await flushBusinessData();
    syncLabel("正在读取云端");const started=performance.now();
    try{const payload=await requestState(true),accounts=data.accounts||[];suppressCloudSave=true;
      if(payload.user){session.user=payload.user;session.role=payload.user.role}
      data=migrate(payload.state||seed());lastBusinessDate=payload.businessDate||"";data.accounts=accounts;lastCloudUpdate=payload.updatedAt||"";
      lastSyncedSerialized=JSON.stringify(sharedState());lastSyncedState=JSON.parse(lastSyncedSerialized);lastCloudReadAt=nowText();saveLocal();clearPendingDraft();
      health.pending=null;syncTimings.refreshMs=Math.round(performance.now()-started);syncLabel("已同步");return data;
    }catch(error){syncLabel("云端读取失败，数据可能不是最新");throw error}
    finally{suppressCloudSave=false}
  }
  function applySavedRecord(result, collection, record, key){
    if(!result.updatedAt||!lastCloudUpdate||result.previousUpdatedAt!==lastCloudUpdate||stateDirty)return false;
    const groups=collection==="bookingChanges"?["containers","slots","bookings"]:[collection];
    const patch=collection==="bookingChanges"?result.changes:{[collection]:[record]};
    if(!patch || groups.some(group=>!Array.isArray(patch[group])||patch[group].some(row=>!row?.[key])))return false;
    if(collection==="bookingChanges"&&!patch.bookings.length)return false;
    for(const group of groups){
      const rows=data[group],indices=new Map(rows.map((row,i)=>[row[key],i]));
      for(const item of patch[group]){
        const index=indices.get(item[key]);
        if(index===undefined)rows.push(item);
        else rows[index]=item;
      }
    }
    if(result.legacyLog)data.logs=[result.legacyLog,...data.logs].slice(0,200);
    lastCloudUpdate=result.updatedAt;
    lastSyncedSerialized=JSON.stringify(sharedState());
    lastSyncedState=JSON.parse(lastSyncedSerialized);
    saveLocal();
    return true;
  }
  async function saveCloudRecord(path,{method="PATCH",payload,collection,resultField="record",key="id",signal}){
    if(recordWritePending)throw new Error("请等待当前云端保存完成");
    recordWritePending=true;
    try{
      await flushBusinessData();
      const started=performance.now();
      const body=JSON.stringify({...payload,expectedUpdatedAt:lastCloudUpdate});
      syncTimings.serializeMs=Math.round(performance.now()-started);
      syncTimings.payloadBytes=new Blob([body]).size;
      syncLabel("正在保存云端");
      const requestAt=performance.now();
      let result;
      try{
        try{result=await api(path,{method,signal,body})}
        catch(error){
          if(error.status!==409||error.code!=="VERSION_CHANGED"||stateDirty||signal?.aborted)throw error;
          const latest=await requestState(true);
          const scope=u=>JSON.stringify([u?.id,u?.role,u?.roles,u?.warehouseIds,u?.canCreateWarehouse]);
          if(!latest.updatedAt||!latest.user||scope(latest.user)!==scope(session.user)||stateDirty||
             !ContainerSyncPolicy.canRebase(path,payload,lastSyncedState,migrate(latest.state))){
            throw new Error("相关记录、容量或权限已更新，本次未提交。请刷新核对后再操作");
          }
          result=await api(path,{method,signal,body:JSON.stringify({...payload,expectedUpdatedAt:latest.updatedAt})});
          if(result?.ok&&result.previousUpdatedAt===latest.updatedAt&&!stateDirty){
            const accounts=data.accounts;
            data=migrate(latest.state);data.accounts=accounts;
            lastCloudUpdate=latest.updatedAt;
          }
        }
      }
      finally{syncTimings.requestMs=Math.round(performance.now()-requestAt)}
      if(!result?.ok)throw new Error("云端未确认保存，请先检查最新数据");
      lastCloudWriteAt=nowText();
      if(!applySavedRecord(result,collection,result[resultField],key)){
        try{await refreshState()}
        catch{
          syncLabel("已保存，最新数据读取失败");
          return {...result,refreshFailed:true};
        }
      }
      syncLabel("已同步");
      return result;
    }catch(error){
      if(!stateDirty&&!syncBlockedByConflict)syncLabel(error.status && error.status<500 ? "本次提交失败，请核对" : "保存未确认，请刷新核对");
      throw error;
    }finally{recordWritePending=false}
  }
  async function saveRecordEdit(path,options,successText){
    if(recordWritePending)return;
    const button=$("#confirm-deactivate")||$(".modal-foot .btn.primary");
    const form=$(".modal-body");
    const label=button?.textContent;
    if(button){button.disabled=true;button.textContent="正在保存…"}
    if(form)form.inert=true;
    try{
      const result=await saveCloudRecord(path,options);
      if(button?.isConnected)closeModal();
      render();
      toast(result.refreshFailed?"云端已保存，请刷新数据查看最新结果":successText);
    }catch(error){toast(error.message)}
    finally{
      if(button?.isConnected){button.disabled=false;button.textContent=label}
      if(form)form.inert=false;
    }
  }
  async function pollCloudState(){
    if(session.follow?.saving||health.pending||document.hidden||!session.user||syncTimer||stateDirty||stateWritePromise||syncBlockedByConflict||recordWritePending)return;
    if(hasUnsavedFormFields()){syncLabel("编辑中，暂停云端检查");return}
    const user=session.user,readVersion=lastCloudUpdate;
    const superseded=()=>recordWritePending||session.user!==user||lastCloudUpdate!==readVersion||syncTimer||stateDirty||stateWritePromise;
    try{syncLabel("正在检查云端");const version=await api("/api/state/version");
      if(superseded())return;
      if(session.inbox&&(session.inbox.rows?.length||session.inbox.pending.size))syncReceipts(session.inbox);
      const newDay=!!version.businessDate&&version.businessDate!==lastBusinessDate;
      if(!newDay&&!ContainerSyncPolicy.changed(version.updatedAt,lastCloudUpdate)){lastCloudReadAt=nowText();syncLabel("已同步");return}
      const payload=await requestState();if(superseded())return;
      if(payload.user){session.user=payload.user;session.role=payload.user.role}
      if(newDay||payload.updatedAt&&payload.updatedAt!==lastCloudUpdate){if(hasUnsavedFormFields())return;const previous=data,offsets=$$("#view .table-wrap,#view .calendar-wrap").map(x=>[x.scrollTop,x.scrollLeft]),y=window.scrollY;const accounts=data.accounts||[];suppressCloudSave=true;
        data=migrate(payload.state||seed());lastBusinessDate=payload.businessDate||"";data.accounts=accounts;lastCloudUpdate=payload.updatedAt;
        lastSyncedSerialized=JSON.stringify(sharedState());lastSyncedState=JSON.parse(lastSyncedSerialized);saveLocal();suppressCloudSave=false;renderShell();render();
        $$("#view .table-wrap,#view .calendar-wrap").forEach((x,i)=>{if(offsets[i]){x.scrollTop=offsets[i][0];x.scrollLeft=offsets[i][1]}});
        if(y!==window.scrollY)window.scrollTo(0,y);
        refreshVisibleCalendarDay();markCloudChanges(previous)}
      lastCloudReadAt=nowText();syncLabel("已同步");
    }catch{if(!superseded()&&!syncBlockedByConflict)syncLabel("云端读取失败，数据可能不是最新")}
    finally{suppressCloudSave=false}
  }
  async function prepareSyncConflict(){
    const payload=await requestState(true),remoteData=migrate(payload.state||seed()),{accounts:ignored,...remote}=remoteData;
    syncConflict={remote,updatedAt:payload.updatedAt||"",comparison:ContainerSyncPolicy.mergeSharedState(lastSyncedState||remote,sharedState(),remote)};
    showSyncConflict();
  }
  function showSyncConflict(){
    if(!syncConflict)return;
    let layer=$("#sync-conflict-layer");if(!layer){layer=document.createElement("div");layer.id="sync-conflict-layer";layer.className="sync-conflict-layer";document.body.appendChild(layer)}
    const count=syncConflict.comparison.conflicts.length;
    layer.innerHTML=`<section class="sync-conflict-card" role="alertdialog" aria-modal="true" aria-labelledby="sync-conflict-title"><h2 id="sync-conflict-title">云端数据已被其他账号更新</h2><p>你的修改仍保留在本机，尚未覆盖云端。${count?`有 ${count} 处修改与云端重叠，暂不能自动合并。`:"修改没有重叠，可以安全合并后重新提交。"}</p><div class="sync-conflict-actions"><button class="btn" type="button" id="sync-conflict-download">下载本地草稿</button>${count?'<button class="btn danger" type="button" id="sync-conflict-discard" disabled>放弃本地修改并读取云端</button>':'<button class="btn primary" type="button" id="sync-conflict-merge">合并并重新提交</button>'}<button class="btn" type="button" id="sync-conflict-later">稍后处理</button></div></section>`;
    layer.querySelector("#sync-conflict-download").onclick=downloadSyncDraft;
    layer.querySelector("#sync-conflict-discard")?.addEventListener("click",discardSyncConflict);
    layer.querySelector("#sync-conflict-merge")?.addEventListener("click",resolveSyncConflict);
    layer.querySelector("#sync-conflict-later").onclick=()=>layer.remove();
  }
  function downloadSyncDraft(){const blob=new Blob([JSON.stringify(sharedState())],{type:"application/json"}),link=document.createElement("a");link.href=URL.createObjectURL(blob);link.download=`货柜预约-未同步草稿-${nowText().replace(/[: ]/g,"-")}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);const discard=$("#sync-conflict-discard");if(discard)discard.disabled=false;toast("本地草稿已下载，请妥善保管")}
  async function discardSyncConflict(){if(!window.confirm("已下载本地草稿？继续将放弃本机未同步的修改，并读取云端最新数据。"))return;try{const payload=await requestState(true),accounts=data.accounts||[];suppressCloudSave=true;data=migrate(payload.state||seed());lastBusinessDate=payload.businessDate||"";data.accounts=accounts;lastCloudUpdate=payload.updatedAt||"";lastSyncedSerialized=JSON.stringify(sharedState());lastSyncedState=JSON.parse(lastSyncedSerialized);stateDirty=false;syncBlockedByConflict=false;syncConflict=null;lastCloudReadAt=nowText();health.pending=null;saveLocal();clearPendingDraft();$("#sync-conflict-layer")?.remove();syncLabel("已同步");renderShell();render()}catch(error){syncLabel("云端读取失败，数据可能不是最新");toast(error.message)}finally{suppressCloudSave=false}}
  async function resolveSyncConflict(){
    const button=$("#sync-conflict-merge");if(button)button.disabled=true;
    try{
      const payload=await requestState(true),remoteData=migrate(payload.state||seed()),{accounts:ignored,...remote}=remoteData;
      const comparison=ContainerSyncPolicy.mergeSharedState(lastSyncedState||remote,sharedState(),remote);
      if(comparison.conflicts.length){syncConflict={remote,updatedAt:payload.updatedAt||"",comparison};showSyncConflict();return}
      const accounts=data.accounts||[];suppressCloudSave=true;data=migrate(comparison.state);data.accounts=accounts;
      health.pending=null;lastCloudUpdate=payload.updatedAt||"";lastSyncedSerialized=JSON.stringify(remote);lastSyncedState=JSON.parse(lastSyncedSerialized);
      stateDirty=true;syncBlockedByConflict=false;syncConflict=null;saveLocal();persistPendingDraft();suppressCloudSave=false;
      $("#sync-conflict-layer")?.remove();await pushState();renderShell();render();toast("本地修改和云端更新已合并并保存");
    }catch(error){toast(error.message)}
    finally{suppressCloudSave=false;if(button?.isConnected)button.disabled=false}
  }
  async function retryCloudSync(){if(recordWritePending)return toast("请等待当前云端保存完成");if(syncBlockedByConflict){try{await prepareSyncConflict()}catch(error){syncLabel("数据冲突，云端读取失败");toast(error.message)}return}if(syncTimer||stateDirty||stateWritePromise){try{await flushBusinessData()}catch(error){toast(error.message)}return}if(hasUnsavedFormFields())return toast("请先保存或关闭正在编辑的内容，再刷新云端数据");try{await refreshState();renderShell();render()}catch(error){toast(error.message)}}
  function stopCloudPolling(){clearInterval(cloudPollTimer);cloudPollTimer=null}
  function startCloudPolling(){stopCloudPolling();if(!session.user||document.hidden)return;cloudPollTimer=setInterval(pollCloudState,CLOUD_POLL_INTERVAL)}
  function handleVisibilityChange(){if(document.hidden){stopCloudPolling();return}checkAppVersion();if(session.user){pollCloudState();startCloudPolling()}}
  function reloadForVersion(){location.replace(cleanDocumentUrl({home:true}))}
  function hasUnsavedFormFields(){for(const field of editedFields)if(!field.isConnected||field.closest?.(".v25-filters,.signature-calendar-toolbar,.container-panel .toolbar"))editedFields.delete(field);return editedFields.size>0}
  function hasUnsavedWork(){return !!(health.pending||stateDirty||syncTimer||stateWritePromise||syncBlockedByConflict||recordWritePending||activeCloudWrites>0||hasUnsavedFormFields())}
  function showUpdatePrompt(version){
    if(updatePromptVisible)return;updatePromptVisible=true;deferredUpdateVersion="";let seconds=30;
    const layer=document.createElement("div");layer.id="app-update-layer";layer.className="app-update-layer";
    layer.innerHTML=`<section class="app-update-card" role="alertdialog" aria-modal="true" aria-labelledby="app-update-title"><div class="app-update-icon">↻</div><h2 id="app-update-title">系统已发布新版本</h2><p>系统将在 <strong id="app-update-countdown">${seconds}</strong><span id="app-update-note"> 秒后刷新。若有未保存内容，倒计时会暂停。</span></p><div class="app-update-actions"><button id="app-update-later" class="btn" type="button">返回继续保存</button><button id="app-update-refresh" class="btn primary" type="button">立即刷新</button></div></section>`;
    document.body.appendChild(layer);
    const refresh=()=>{if(hasUnsavedWork()){toast("请先保存或关闭正在编辑的内容，避免丢失修改");return false}reloadForVersion(version);return true};
    layer.querySelector("#app-update-refresh")?.addEventListener("click",refresh);
    const later=layer.querySelector("#app-update-later");
    if(later){later.hidden=!hasUnsavedWork();later.addEventListener("click",()=>{deferredUpdateVersion=version;clearInterval(updateCountdownTimer);updateCountdownTimer=null;updatePromptVisible=false;layer.remove()})}
    updateCountdownTimer=setInterval(()=>{const paused=hasUnsavedWork(),countdown=layer.querySelector("#app-update-countdown"),note=layer.querySelector("#app-update-note");if(later)later.hidden=!paused;
      if(paused){if(note)note.textContent="；有未保存内容，更新已暂停。";if(countdown)countdown.textContent="暂停";return}
      if(note)note.textContent=" 秒后刷新。";seconds-=1;if(countdown)countdown.textContent=String(Math.max(seconds,0));
      if(seconds<=0){if(refresh()){clearInterval(updateCountdownTimer);updateCountdownTimer=null}else seconds=30}
    },1000);
  }
  async function checkAppVersion(){if(document.hidden||updatePromptVisible||(deferredUpdateVersion&&hasUnsavedWork()))return;try{const response=await fetch(`version.json?t=${Date.now()}`,{cache:"no-store"});if(!response.ok)return;const manifest=await response.json();const latest=String(manifest.version||"").trim();if(latest&&latest!==APP_RELEASE)showUpdatePrompt(latest)}catch{}}
  function startVersionChecks(){clearInterval(versionCheckTimer);checkAppVersion();versionCheckTimer=setInterval(checkAppVersion,VERSION_CHECK_INTERVAL)}
  async function refreshAccounts(){const payload=await api("/api/accounts");data.accounts=payload.accounts||[];saveLocal();return data.accounts}
  const warehouse=id=>data.warehouses.find(x=>x.id===id),customer=code=>data.customers.find(x=>x.code===code),container=id=>data.containers.find(x=>x.id===id),slot=id=>data.slots.find(x=>x.id===id);
  const accessibleWarehouses=()=>data.warehouses.filter(w=>isIT()||(session.user?.warehouseIds||[]).includes(w.id));
  const canAccessWarehouse=id=>isIT()||(session.user?.warehouseIds||[]).includes(id);
  const canCreateWarehouse=()=>isIT()||session.user?.canCreateWarehouse===true;
  function arrivalState(booking){if(!booking?.arrivedAt)return "";const actual=parseRecordedDateTime(booking.arrivedAt),scheduledSlot=slot(booking.slotId);if(!actual||!scheduledSlot)return "";const actualDate=`${actual.year}-${pad(actual.month)}-${pad(actual.day)}`;if(actualDate!==scheduledSlot.date)return "abnormal";const [scheduledHour,scheduledMinute]=scheduledSlot.time.split(":").map(Number),delaySeconds=(actual.hour*60+actual.minute-scheduledHour*60-scheduledMinute)*60+actual.second;return delaySeconds<=30*60?"normal":"abnormal"}
  function isOverdueArrival(booking,now=berlinDateTimeParts()){if(booking?.status!=="confirmed"||booking.arrivedAt)return false;const scheduled=slot(booking.slotId);if(!scheduled)return false;const planned=parseRecordedDateTime(`${scheduled.date} ${scheduled.time}`);return !!planned&&now.sortValue>planned.sortValue+30*60*1000}
  function arrivalBadge(booking){if(booking?.status==="no_show")return '<span class="badge bad">已爽约</span>';const state=arrivalState(booking);return state==="normal"?'<span class="badge ok">正常到仓</span>':state==="abnormal"?'<span class="badge bad">异常到仓</span>':isOverdueArrival(booking)?'<span class="badge bad">逾时未到仓</span>':'<span class="badge neutral">未到场</span>'}
  const isContainerVisible=c=>!!c&&!c.cancelled&&customer(c.customer)?.active!==false&&warehouse(c.warehouse)?.active!==false&&!!customer(c.customer)&&!!warehouse(c.warehouse);
  const bookingForContainer=id=>[...data.bookings].reverse().find(b=>b.containerId===id&&activeStatuses.includes(b.status)),bookingCount=id=>data.bookings.filter(b=>b.slotId===id&&occupiedStatuses.includes(b.status)).length,remaining=s=>s.capacity-bookingCount(s.id);
  const dailyKey=(w,d)=>`${w}|${d}`,limitKey=(w,d,c)=>`${w}|${d}|${c}`;
  const dailyCount=(w,d)=>data.bookings.filter(b=>occupiedStatuses.includes(b.status)&&(b.missedWarehouse||container(b.containerId)?.warehouse)===w&&slot(b.slotId)?.date===d).length;
  const customerDayCount=(w,d,c)=>data.bookings.filter(b=>occupiedStatuses.includes(b.status)&&(b.missedWarehouse||container(b.containerId)?.warehouse)===w&&container(b.containerId)?.customer===c&&slot(b.slotId)?.date===d).length;
  const dailyCap=(w,d)=>Number(data.dailyCaps[dailyKey(w,d)]??warehouse(w)?.defaultDailyTotal??999),customerLimit=(w,d,c)=>Number(data.dailyLimits[limitKey(w,d,c)]??customer(c)?.defaultDailyMax??999);
  function capacityDecision(c,s){if(remaining(s)<=0)return {ok:false,reason:"该 Slot 已满"};if(dailyCount(c.warehouse,s.date)>=dailyCap(c.warehouse,s.date))return {ok:false,reason:"当日总预约量已满"};if(customerDayCount(c.warehouse,s.date,c.customer)>=customerLimit(c.warehouse,s.date,c.customer))return {ok:false,reason:"该客户当日预约量已达上限"};return {ok:true,reason:"Slot、当日总量和客户限额均有余量"}}
  function badge(status,isSuper=false){
    const m=statusMap[status]||[status,"neutral"];
    const stage=`<span class="badge ${m[1]}">${esc(m[0])}</span>`;
    return isSuper?`<span class="booking-badges"><span class="badge super">超级预约</span>${stage}</span>`:stage;
  }
  function slotBadge(s){const rem=remaining(s);return !s.active?'<span class="badge neutral">已停用</span>':rem>0?'<span class="badge ok">可预约</span>':'<span class="badge wait">已满</span>'}
  function log(action,detail){data.logs.unshift({action,detail,time:nowText(),role:session.role,user:session.user?.name||"系统"});data.logs=data.logs.slice(0,200)}
  function toast(msg,kind){const el=$("#toast");el.textContent=msg;const tone=kind||(/失败|错误|无效|禁止|不能|请先/.test(msg)?"error":/成功|完成|已保存|已更新/.test(msg)?"success":/提醒|注意|警告/.test(msg)?"warning":"info");el.dataset.tone=tone;el.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),3600)}
  let modalReturnFocus=null,drawerReturnFocus=null;
  function returnDialogFocus(element){if(element?.isConnected)element.focus({preventScroll:true})}
  function closeModal(){
    if(recordWritePending)return;
    const el=$("#modal");if(el.classList.contains("is-hidden"))return;
    el.classList.add("is-hidden");el.innerHTML="";
    returnDialogFocus(modalReturnFocus);modalReturnFocus=null;
  }
  function closeDrawer(){
    if(session.follow?.saving)return;
    const el=$("#drawer");if(el.classList.contains("is-hidden"))return;
    if(el.dataset.calendarDate)$$(".signature-calendar-day.is-selected").forEach(day=>{day.classList.remove("is-selected");day.setAttribute("aria-pressed","false")});
    delete el.dataset.calendarDate;
    el.classList.add("is-hidden");el.innerHTML="";
    returnDialogFocus(drawerReturnFocus);drawerReturnFocus=null;
    const back=session.batchReturn;session.batchReturn=null;
    if(back&&session.user&&session.view==="containers"){
      openBatchLookup(back.text);queryBatch();
      ["status","warehouse","customer"].forEach((k,i)=>{$("#v25-"+k).value=back.filters[i]});
      queryBatch("filter");$(".modal-body").scrollTop=back.top||0;
    }
  }
  function focusDialog(layer){
    requestAnimationFrame(()=>{if(layer.classList.contains("is-hidden")||layer.contains(document.activeElement))return;const target=layer.querySelector(".modal-body input:not([disabled]),.modal-body select:not([disabled]),.drawer-body input:not([disabled])")||layer.querySelector(".close");target?.focus({preventScroll:true})});
  }
  function trapDialogTab(event){
    if(event.key!=="Tab")return;
    const layer=event.currentTarget;
    if(layer.classList.contains("is-hidden"))return;
    const focusable=[...layer.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])')].filter(item=>item.getClientRects().length);
    if(!focusable.length)return;
    const first=focusable[0],last=focusable[focusable.length-1];
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}
  }
  function openModal(title,body,footer="",wide=false){
    const el=$("#modal");if(el.classList.contains("is-hidden"))modalReturnFocus=document.activeElement;
    el.innerHTML=`<section class="modal ${wide?"wide":""}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header class="modal-head"><h2>${esc(title)}</h2><button class="close icon-btn" type="button" aria-label="关闭弹窗" title="关闭" onclick="App.closeModal()">${uiIcon("close")}</button></header><div class="modal-body">${body}</div>${footer?`<footer class="modal-foot">${footer}</footer>`:""}</section>`;
    el.classList.remove("is-hidden");focusDialog(el);
  }
  function openReadOnlyDrawer(title,body){
    const el=$("#drawer");if(el.classList.contains("is-hidden"))drawerReturnFocus=document.activeElement;
    delete el.dataset.calendarDate;
    el.innerHTML=`<aside class="drawer signature-readonly-drawer" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header class="drawer-head"><h2>${esc(title)}</h2><button class="close icon-btn" type="button" aria-label="关闭详情" title="关闭" onclick="App.closeDrawer()">${uiIcon("close")}</button></header><div class="drawer-body">${body}</div></aside>`;
    el.classList.remove("is-hidden");focusDialog(el);
  }
  function options(items,selected,allLabel){return `${allLabel?`<option value="all">${esc(allLabel)}</option>`:""}${items.map(x=>`<option value="${esc(x.value)}" ${x.value===selected?"selected":""}>${esc(x.label)}</option>`).join("")}`}
  function setHeader(t,s,a=""){$("#page-title").textContent=t;$("#page-subtitle").textContent=s;$("#page-actions").innerHTML=a;const crumb=$("#page-breadcrumb");if(crumb)crumb.textContent=`${navGroupFor(session.view)} / ${t}`}
  const pageSizeOptions=[20,50,100,200];
  function paginationBar(key,total,page,pageSize){const pages=Math.max(1,Math.ceil(total/pageSize)),safe=Math.min(Math.max(1,page),pages),start=total?(safe-1)*pageSize+1:0,end=Math.min(total,safe*pageSize);return `<div class="pagination-bar"><span class="pagination-total">共 <strong>${total}</strong> 条${total?` · 当前 ${start}-${end} 条`:""}</span><div class="pagination-actions"><label>每页 <select class="select small-select" onchange="App.setListPageSize('${key}',this.value)">${pageSizeOptions.map(size=>`<option value="${size}" ${size===pageSize?"selected":""}>${size} 条</option>`).join("")}</select></label><button class="btn small" ${safe<=1?"disabled":""} onclick="App.setListPage('${key}',${safe-1})">上一页</button><span>第 ${safe} / ${pages} 页</span><button class="btn small" ${safe>=pages?"disabled":""} onclick="App.setListPage('${key}',${safe+1})">下一页</button></div></div>`}
  function paginateRows(key,rows){const pageSize=pageSizeOptions.includes(Number(session.pageSizes[key]))?Number(session.pageSizes[key]):20,pages=Math.max(1,Math.ceil(rows.length/pageSize)),page=Math.min(Math.max(1,Number(session.pages[key])||1),pages);session.pages[key]=page;session.pageSizes[key]=pageSize;return {rows:rows.slice((page-1)*pageSize,page*pageSize),footer:paginationBar(key,rows.length,page,pageSize),total:rows.length,page,pageSize}}
  function setListPage(key,page){if(key==="audit-logs"){session.audit.page=Math.max(1,Number(page)||1);loadAuditLogs();return}if(key==="containers")clearContainerSelection();session.pages[key]=Math.max(1,Number(page)||1);render()}
  function setListPageSize(key,size){const value=pageSizeOptions.includes(Number(size))?Number(size):20;if(key==="audit-logs"){session.audit.pageSize=value;session.audit.page=1;loadAuditLogs();return}if(key==="containers")clearContainerSelection();session.pageSizes[key]=value;session.pages[key]=1;render()}
  const stat=(l,v,n,c="")=>`<article class="stat"><span class="stat-label">${l}</span><strong class="stat-value">${v}</strong><span class="stat-note ${c}">${n}</span></article>`;
  function clearError(id){const e=$(id);if(!e)return;e.classList.remove("input-invalid");e.closest(".field")?.querySelector(".field-error")?.remove()}
  function fieldError(id,msg){const e=$(id);if(e){clearError(id);e.classList.add("input-invalid");const p=document.createElement("span");p.className="field-error";p.textContent=msg;e.closest(".field")?.appendChild(p);e.focus()}toast(msg);return false}
  const val=id=>$(id)?.value?.trim()||"";
  function showLogin(){resetWorkspace();resetMessages();session.bookingFailures=null;session.batchErrorRows=null;session.batchBookingPreview=null;$("#app").classList.add("is-hidden");$("#login-screen").classList.remove("is-hidden");$("#login-screen").innerHTML=`<section class="login-card-wrap login-only"><div class="login-card"><div class="login-brand"><span class="brand-mark" aria-hidden="true">${uiIcon("container")}</span><strong>货柜预约调度台</strong></div><div class="login-eyebrow">LOGISTICS CONTROL PLATFORM · SIGNATURE EDITION</div><h2>登录工作台</h2><p>使用已分配的账号进入货柜预约系统。</p><div class="login-fields"><div class="field"><label for="login-account">账号</label><input id="login-account" class="input" placeholder="请输入账号" autocomplete="username" onkeydown="if(event.key==='Enter') App.login()"></div><div class="field"><label for="login-password">密码</label><div class="password-field"><input id="login-password" class="input" type="password" placeholder="请输入密码" autocomplete="current-password" onkeydown="if(event.key==='Enter') App.login()"><button class="password-toggle icon-btn" type="button" aria-label="显示密码" title="显示密码" onclick="App.togglePassword()">${uiIcon("eye")}</button></div></div></div><button class="btn primary login-btn" onclick="App.login()">登录工作台</button><p class="login-support">账号由后台 IT 管理 · 需要协助请联系系统管理员</p></div></section>`}
  function togglePassword(){const input=$("#login-password"),button=$(".password-toggle");if(!input||!button)return;const visible=input.type==="password";input.type=visible?"text":"password";button.innerHTML=uiIcon(visible?"eyeOff":"eye");button.setAttribute("aria-label",visible?"隐藏密码":"显示密码");button.title=visible?"隐藏密码":"显示密码"}
  async function login(){
    const account=val("#login-account"),password=$("#login-password")?.value||"",button=$(".login-btn");
    if(!account)return fieldError("#login-account","请输入账号");if(!password)return fieldError("#login-password","请输入密码");
    button.disabled=true;button.setAttribute("aria-busy","true");button.textContent="正在登录…";
    try{const payload=await api("/api/auth/login",{method:"POST",body:JSON.stringify({account,password})}),a=payload.user;
      session.token=payload.token||"";sessionStorage.setItem("container-session-token",session.token);session.user=a;session.role=a.role;session.view=defaultViewFor(a);
      let pending=null;try{pending=JSON.parse(localStorage.getItem(pendingKey()))}catch{}
      if(pending?.state&&pending?.base){data=migrate(pending.state);lastSyncedState=pending.base;lastSyncedSerialized=JSON.stringify(pending.base);lastCloudUpdate=pending.version||"";stateDirty=true;syncBlockedByConflict=true;syncLabel("本机有未同步草稿");try{await prepareSyncConflict()}catch{syncLabel("本机草稿未同步，云端读取失败")}}
      else await refreshState();
      if(isIT())await refreshAccounts();else data.accounts=[];
      try{localStorage.removeItem(LEGACY_STORAGE_KEY)}catch{}
      startCloudPolling();$("#login-screen").classList.add("is-hidden");$("#app").classList.remove("is-hidden");editedFields.clear();renderShell();render();
    }catch(error){session.token="";sessionStorage.removeItem("container-session-token");toast(error.message)}
    finally{if(button){button.disabled=false;button.removeAttribute("aria-busy");button.textContent="登录工作台"}}
  }
  async function logout(){
    if(recordWritePending)return toast("请等待当前云端保存完成");
    if(stateDirty||stateWritePromise||syncBlockedByConflict){try{await flushBusinessData()}catch(error){toast(`仍有未同步的修改：${error.message}`);if(syncBlockedByConflict)showSyncConflict();return}}
    try{await api("/api/auth/logout",{method:"POST",body:"{}"})}catch{}
    stopCloudPolling();clearContainerSelection();editedFields.clear();try{localStorage.removeItem(cacheKey());localStorage.removeItem(LEGACY_STORAGE_KEY)}catch{}session.role=null;session.user=null;session.token="";sessionStorage.removeItem("container-session-token");data=seed();showLogin();
  }
  function visibleNavItems(){if(isIT())return navItems.it;const seen=new Set(),items=[];accountRoles(session.user).forEach(role=>(navItems[role]||[]).forEach(item=>{if(!seen.has(item[0])){seen.add(item[0]);items.push(item)}}));return items}
  const navIconPaths={
    follow:'<path d="M4 21V4c5-4 10 4 16 0v11c-6 4-11-4-16 0"/>',
    reports:'<path d="M4 3v17h17M8 15v-4m5 4V5m5 10V8"/>',
    dashboard:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    containers:'<rect x="2.5" y="5" width="19" height="14" rx="1.5"/><path d="M7 7v10m4-10v10m4-10v10m4-10v10"/>',
    booking:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6m10-6v6M3 10h18m-9 3v6m-3-3h6"/>',
    customers:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2H3Zm13-14a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5h-4"/>',
    warehouses:'<path d="m2 9 10-6 10 6v12H2V9Zm0 4h20M8 21v-8m8 8v-8"/>',
    audit:'<path d="M5 4h14v17H5zM9 9h6m-6 4h7m-7 4h5"/>',
    slots:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
    super:'<path d="m13 2-9 12h7l-1 8 10-12h-7l0-8Z"/>',
    accounts:'<circle cx="12" cy="7" r="3"/><path d="M4 21v-2a8 8 0 0 1 16 0v2H4Z"/>',
    "data-admin":'<path d="M4 20h16M6 16l10-10 3 3-10 10-4 1 1-4Z"/>'
  };
  function navIconMarkup(view){const key=view.includes("calendar")?"booking":view.includes("tasks")?"audit":view.includes("dashboard")?"dashboard":view.includes("audit-logs")?"audit":view;return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${navIconPaths[key]||navIconPaths.dashboard}</svg>`}
  function uiIcon(name){const paths={container:'<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M7 8v9m4-9v9m4-9v9m4-9v9M6 19v2m12-2v2"/>',close:'<path d="M5 5l14 14M19 5 5 19"/>',eye:'<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="3"/>',eyeOff:'<path d="M3 3l18 18M10.6 6.1A11.2 11.2 0 0 1 12 6c6.4 0 10 6 10 6a13.7 13.7 0 0 1-3.1 3.5M6.2 7.8C3.5 9.5 2 12 2 12s3.6 6 10 6c1.3 0 2.5-.2 3.6-.6"/>',plus:'<path d="M12 5v14M5 12h14"/>',bolt:'<path d="m13 2-9 12h7l-1 8 10-12h-7V2Z"/>',chevronLeft:'<path d="m15 18-6-6 6-6"/>',chevronRight:'<path d="m9 18 6-6-6-6"/>'};return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name]||paths.container}</svg>`}
  function decorateActionIcons(root){const buttons=root.matches?.("button")?[root]:root.querySelectorAll?.("button")||[];for(const button of buttons){if(button.dataset.iconized)continue;const first=button.firstChild,last=button.lastChild,lead=first?.nodeType===Node.TEXT_NODE?first.textContent.match(/^(\s*)([＋⚡‹×])\s*/):null,tail=last?.nodeType===Node.TEXT_NODE?last.textContent.match(/\s*([›])\s*$/):null;if(lead){const icon=document.createElement("span");icon.className="button-icon";icon.setAttribute("aria-hidden","true");icon.innerHTML=uiIcon(({"＋":"plus","⚡":"bolt","‹":"chevronLeft","×":"close"})[lead[2]]);first.textContent=first.textContent.slice(lead[0].length);button.prepend(icon);button.dataset.iconized="true"}else if(tail){const icon=document.createElement("span");icon.className="button-icon";icon.setAttribute("aria-hidden","true");icon.innerHTML=uiIcon("chevronRight");last.textContent=last.textContent.slice(0,-tail[0].length);button.append(icon);button.dataset.iconized="true"}}}
  const navGroups=[{label:"工作台",views:["dashboard","ops-dashboard","it-dashboard"]},{label:"预约与调度",views:["booking","audit","slots","super","warehouse-calendar","warehouse-tasks"]},{label:"基础数据",views:["containers","customers","warehouses","data-admin"]},{label:"数据分析",views:["follow","reports"]},{label:"系统管理",views:["audit-logs","accounts"]}];
  function navGroupFor(view){return navGroups.find(group=>group.views.includes(view))?.label||"工作台"}
  function renderShell(){
    const labels=roleLabels(session.user),items=visibleNavItems();syncLabel(syncStatusText);
    $("#role-pill").textContent=`当前权限 · ${labels}`;
    $("#nav").innerHTML=navGroups.map(group=>{const groupItems=items.filter(([view])=>group.views.includes(view));return groupItems.length?`<div class="nav-group"><div class="nav-group-label">${group.label}</div>${groupItems.map(([view,,label])=>`<button class="nav-item ${session.view===view?"active":""}" type="button" title="${esc(label)}" aria-label="${esc(label)}" ${session.view===view?'aria-current="page"':""} onclick="App.go('${view}')"><span class="nav-icon">${navIconMarkup(view)}</span><span class="nav-label">${esc(label)}</span>${view==="audit"&&pendingCount()?`<span class="count-chip">${pendingCount()}</span>`:""}</button>`).join("")}</div>`:""}).join("");
    const button=$("#profile-button");
    button.innerHTML=`<span class="profile-avatar" aria-hidden="true">${esc((session.user?.name||"U").slice(0,1))}</span><span class="profile-copy"><strong>${esc(session.user?.name||session.user?.account||"账号")}</strong><span>${esc(labels)}</span></span><span class="profile-chevron" aria-hidden="true">⌃</span>`;
    button.setAttribute("aria-label",`${session.user?.name||"账号"}，打开账号菜单`);
    button.title="打开账号菜单";button.onclick=toggleProfileMenu;
    const crumb=$("#page-breadcrumb");if(crumb)crumb.textContent=navGroupFor(session.view);
  }
  function toggleProfileMenu(){const popover=$("#profile-popover"),open=popover.classList.toggle("is-hidden");$("#profile-button").setAttribute("aria-expanded",String(!open));if(!open)popover.querySelector("[role=menuitem]")?.focus()}
  function closeProfileMenu(){const popover=$("#profile-popover");popover.classList.add("is-hidden");$("#profile-button").setAttribute("aria-expanded","false")}
  function openProfileDetails(){
    closeProfileMenu();const user=session.user;if(!user)return;
    const assigned=accountRoles(user).includes("it")?"全部仓库":AccountPolicy.warehouseIds(user).map(id=>warehouse(id)?.name||id).join("、")||"未分配";
    const body=`<div class="detail-grid"><div class="detail"><span>姓名</span><strong>${esc(user.name||"—")}</strong></div><div class="detail"><span>登录账号</span><strong>${esc(user.account||"—")}</strong></div><div class="detail"><span>角色权限</span><strong>${esc(roleLabels(user))}</strong></div><div class="detail"><span>授权仓库</span><strong>${esc(assigned)}</strong></div><div class="detail"><span>新增仓库</span><strong>${canCreateWarehouse()?"允许":"未开通"}</strong></div></div><p class="profile-permission-note">权限由后台 IT 配置；如需调整，请联系系统管理员。</p>`;
    openReadOnlyDrawer("我的账号与权限",body);
  }
  function openSyncDiagnostics(){
    closeProfileMenu();
    const body=`<div class="detail-grid"><div class="detail"><span>当前状态</span><strong>${esc(syncStatusText)}</strong></div><div class="detail"><span>最近读取</span><strong>${esc(lastCloudReadAt||"尚未成功")}</strong></div><div class="detail"><span>最近保存</span><strong>${esc(lastCloudWriteAt||"尚未提交")}</strong></div><div class="detail"><span>上次成功保存耗时</span><strong>${health.savedMs==null?"—":health.savedMs+" ms"}</strong></div><div class="detail"><span>网络质量</span><strong>${quality()} · ${health.last==null?"—":health.last+" ms"}</strong></div><div class="detail"><span>待同步批次</span><strong>${Number(!!(health.pending||stateDirty||stateWritePromise||recordWritePending))}</strong></div><div class="detail"><span>提交数据</span><strong>${(syncTimings.payloadBytes/1024).toFixed(1)} KiB</strong></div><div class="detail"><span>序列化 / 本机草稿</span><strong>${syncTimings.serializeMs} / ${syncTimings.localSaveMs} ms</strong></div></div><p class="profile-permission-note">这些数值仅记录当前页面最近一次操作；可用于排查“已同步”出现较慢的问题。</p>`;
    openReadOnlyDrawer("同步诊断",body+`<button class="btn primary" onclick="App.closeDrawer();App.checkCloud()">${health.pending||stateDirty?"核对并重试":"立即检查更新"}</button>`);
  }
  async function go(view){closeProfileMenu();if(view!=="containers")clearContainerSelection();if(view==="follow")session.follow=null;session.view=view;$(".sidebar").classList.remove("open");document.body.classList.remove("mobile-nav-open");$("#mobile-menu").setAttribute("aria-expanded","false");if(view==="accounts"&&isIT()){try{await refreshAccounts()}catch(error){toast(error.message)}}renderShell();if(view==="audit-logs"){renderAuditLogs();await loadAuditLogs();return}render()}
  const pendingCount=()=>data.bookings.filter(b=>(b.status==="pending"||b.changeRequest)&&isContainerVisible(container(b.containerId))).length,activeBookings=()=>data.bookings.filter(b=>activeStatuses.includes(b.status)&&isContainerVisible(container(b.containerId)));
  function render(){if(!session.role){showLogin();return}quickActions();const views={follow:renderCases,reports:renderReports,dashboard:renderDashboard,containers:renderContainers,booking:renderBookingCenter,customers:renderCustomers,warehouses:renderWarehouses,"ops-dashboard":renderOpsDashboard,audit:renderAudit,slots:renderSlots,super:renderSuperView,"warehouse-calendar":renderWarehouseCalendar,"warehouse-tasks":renderWarehouseTasks,"audit-logs":renderAuditLogs,"it-dashboard":renderITDashboard,"data-admin":renderDataAdmin,accounts:renderAccounts};(views[session.view]||views[defaultViewFor(session.user)])()}

  /* Signature dashboard: read-only projections of already authorized state. */
  function operationDate(value){
    const parts=parseRecordedDateTime(value);
    return parts?`${parts.year}-${pad(parts.month)}-${pad(parts.day)}`:"";
  }
  function operationRows(wid="all"){
    return data.bookings.filter(booking=>{
      const item=container(booking.containerId);
      return isContainerVisible(item)&&canAccessWarehouse(item.warehouse)&&(wid==="all"||item.warehouse===wid);
    });
  }
  function uniqueContainers(rows){return new Set(rows.map(row=>row.containerId)).size}
  function operationMetrics(wid="all"){
    const today=plusDays(0),rows=operationRows(wid),plannedStatuses=["confirmed","arrived","unloading","completed","departed","no_show"];
    return {
      today,
      planned:uniqueContainers(rows.filter(b=>plannedStatuses.includes(b.status)&&slot(b.slotId)?.date===today)),
      arrived:uniqueContainers(rows.filter(b=>operationDate(b.arrivedAt)===today)),
      completed:uniqueContainers(rows.filter(b=>operationDate(b.completedAt)===today)),
      departed:uniqueContainers(rows.filter(b=>operationDate(b.driverDepartedAt)===today)),
      pending:uniqueContainers(rows.filter(b=>b.status==="pending"||b.changeRequest)),
      awaiting:uniqueContainers(rows.filter(b=>b.status==="reschedule_pending"))
    };
  }
  function warehouseProgress(wid){
    const m=operationMetrics(wid),configured=data.slots.some(s=>s.warehouse===wid&&s.date===m.today&&!s.superOnly&&s.active);
    const capacity=configured?dailyCap(wid,m.today):null,used=configured?dailyCount(wid,m.today):0;
    return {...m,capacity,used,remaining:capacity===null?null:Math.max(0,capacity-used),over:capacity===null?0:Math.max(0,used-capacity)};
  }
  function overviewMetric(label,value,description,tone=""){
    return `<article class="stat signature-stat ${tone}"><span class="stat-label">${label}</span><strong class="stat-value">${value}</strong><span class="stat-note">${description}</span></article>`;
  }
  function renderOperationsCenter(mode){
    const requested=session.filters.warehouse||"all",wid=requested==="all"||canAccessWarehouse(requested)?requested:"all";
    if(wid!==requested)session.filters.warehouse=wid;
    const m=operationMetrics(wid),scope=wid==="all"?"全部授权仓库":warehouse(wid)?.name||wid;
    const actions=mode==="service"?`<button class="btn" onclick="App.openImport()">导入货柜</button><button class="btn primary" onclick="App.openAddContainer()">新增货柜</button>`:mode==="ops"?`<button class="btn" onclick="App.go('slots')">配置 Slot</button><button class="btn primary" onclick="App.openSuperBooking()">创建超级预约</button>`:`<button class="btn" onclick="App.go('data-admin')">数据修改</button><button class="btn primary" onclick="App.go('accounts')">账号管理</button>`;
    setHeader(mode==="service"?"预约总览":mode==="ops"?"运营看板":"系统总览",`${cnDateLong(m.today)} · 按德国时间统计 · ${scope}`,`<select class="select overview-warehouse-filter" aria-label="筛选仓库" onchange="App.setFilter('warehouse',this.value)">${warehouseFilterOptions(wid)}</select>${actions}`);
    const warehouseRows=accessibleWarehouses().filter(w=>w.active&&(wid==="all"||w.id===wid));
    const progress=warehouseRows.length?`<div class="table-wrap"><table class="data-table overview-table"><thead><tr><th>仓库</th><th>计划预约</th><th>实际到仓</th><th>完成卸货</th><th>日容量使用</th><th>剩余容量</th></tr></thead><tbody>${warehouseRows.map(w=>{const row=warehouseProgress(w.id),percentage=row.capacity&&row.capacity>0?Math.min(100,Math.round(row.used/row.capacity*100)):0,capText=row.capacity===null?"未配置":`${row.used} / ${row.capacity}`;return `<tr><td><b>${esc(w.name)}</b><span class="sub">${esc(w.id)}</span></td><td>${row.planned}</td><td>${row.arrived}</td><td>${row.completed}</td><td><span class="capacity-label">${capText}</span>${row.capacity===null?"":`<span class="capacity-track"><span class="capacity-fill ${row.over?"is-over":""}" style="width:${percentage}%"></span></span>`}</td><td>${row.capacity===null?"—":row.over?`超额 ${row.over}`:`${row.remaining} 柜`}</td></tr>`}).join("")}</tbody></table></div>`:'<div class="empty"><strong>暂无可查看的仓库</strong>请检查仓库授权及启用状态。</div>';
    const issues=`<div class="signature-action-list"><div><strong>待运营审核</strong><span>${m.pending} 条申请待处理</span></div>${visibleNavItems().some(([view])=>view==="audit")?`<button class="btn small" onclick="App.go('audit')">查看审核</button>`:""}</div><div class="signature-action-list"><div><strong>待客服确认</strong><span>${m.awaiting} 条改期申请待确认</span></div>${visibleNavItems().some(([view])=>view==="containers")?`<button class="btn small" onclick="App.go('containers')">查看货柜</button>`:""}</div>`;
    const extra=mode==="service"?`<section class="grid-2 signature-overview-bottom"><div class="panel"><div class="panel-head"><div><h2>近期可预约日期</h2><p>仅展示当前有权限查看的仓库</p></div><button class="btn small" onclick="App.go('booking')">查看全部</button></div>${warehouseRows[0]?`<div class="date-strip">${[0,1,2,3,4].map(n=>dateCard(plusDays(n),warehouseRows[0].id)).join("")}</div>`:'<div class="empty"><strong>暂无仓库</strong>请先维护仓库资料。</div>'}<div class="panel-head"><h2>最近预约任务</h2></div>${bookingTable(operationRows(wid).filter(b=>activeStatuses.includes(b.status)).slice(0,6),true)}</div>${warehouseRows[0]?slotPanel(warehouseRows[0].id,m.today):'<div class="panel"><div class="empty">暂无 Slot</div></div>'}</section>`:mode==="ops"?`<section class="panel signature-overview-bottom"><div class="panel-head"><div><h2>待处理预约</h2><p>按现有审核规则处理</p></div><button class="btn small" onclick="App.go('audit')">全部审核</button></div>${reviewTable(operationRows(wid).map(asReview).filter(b=>b.status==="pending").slice(0,5))}</section>`:`<section class="panel signature-overview-bottom"><div class="panel-head"><div><h2>系统运行概览</h2><p>账号与基础资料；仅后台 IT 可见</p></div></div><div class="signature-system-counts">${overviewMetric("启用账号",data.accounts.filter(a=>a.active).length,"全部岗位")}${overviewMetric("客户",data.customers.length,"含停用客户")}${overviewMetric("仓库",data.warehouses.length,"含停用仓库")}</div></section>`;
    $("#view").innerHTML=`<section class="signature-intro"><div><span class="signature-eyebrow">OPERATIONS CONTROL CENTER</span><h2>今天的作业，一目了然</h2><p>计划按预约日期统计；到仓、卸货和离场按实际登记日期统计。</p></div><span class="signature-date">${cnDateLong(m.today)}</span></section>${fulfillmentSummary(wid)}<section class="stat-grid signature-kpi-grid">${overviewMetric("今日计划预约",m.planned,"预约日期为今天")}${overviewMetric("今日实际到仓",m.arrived,"按到仓登记时间")}${overviewMetric("今日完成卸货",m.completed,"按完成登记时间")}${overviewMetric("今日司机离场",m.departed,"按离场登记时间")}${overviewMetric("待运营审核",m.pending,"当前待处理","is-attention")}${overviewMetric("待客服确认",m.awaiting,"当前待确认","is-attention")}</section><section class="grid-2 signature-operations-grid"><div class="panel"><div class="panel-head"><div><h2>仓库作业进度</h2><p>容量占用沿用现有 Slot 与日总量口径</p></div></div>${progress}</div><div class="panel"><div class="panel-head"><div><h2>待处理事项</h2><p>仅显示当前授权范围内的记录</p></div></div><div class="panel-body">${issues}</div></div></section>${extra}`;
  }
  function renderDashboard(){renderOperationsCenter("service")}
  function statusSummary(){const selected=session.filters.statuses||[];if(selected.length===Object.keys(statusMap).length)return "全部预约状态";if(selected.length<=2)return selected.map(s=>statusMap[s]?.[0]).filter(Boolean).join("、")||"预约状态";return `已选 ${selected.length} 个状态`}
  function statusFilterControl(){const selected=session.filters.statuses||[],all=selected.length===Object.keys(statusMap).length;return `<details class="status-filter" ${session.statusMenuOpen?"open":""} ontoggle="App.statusMenuToggled(this.open)"><summary class="select">${esc(statusSummary())}<span class="select-chevron" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></span></summary><div class="status-menu"><label class="status-all"><input type="checkbox" ${all?"checked":""} onchange="App.toggleStatus('all',this.checked)">全部预约状态</label>${Object.entries(statusMap).map(([key,m])=>`<label><input type="checkbox" ${selected.includes(key)?"checked":""} onchange="App.toggleStatus('${key}',this.checked)">${esc(m[0])}</label>`).join("")}</div></details>`}
  function renderContainers(onlyAvailable=false){
    const actions=onlyAvailable?`<button class="btn primary" onclick="App.openBatchBooking()">批量预约</button>`:`<button class="btn" onclick="App.openImport()">导入货柜</button><button class="btn" onclick="App.openBatchLookup()">批量查询</button>${isIT()?'<button class="btn" onclick="App.openBatchBooking()">批量预约</button>':""}<button class="btn primary" onclick="App.openAddContainer()">＋ 新增货柜</button>`;
    setHeader(onlyAvailable?"发起预约":"货柜清单",onlyAvailable?"选择系统已有的未预约货柜，可跨月查看已配置的可预约量":"默认显示待预约、待客服确认和已爽约货柜，可多选状态组合筛选",actions);
    const f=session.filters,selected=f.statuses?.length?f.statuses:["draft","reschedule_pending","no_show"];
    let rows=data.containers.filter(c=>isContainerVisible(c)&&(f.warehouse==="all"||c.warehouse===f.warehouse)&&(f.customer==="all"||c.customer===f.customer)&&(!f.query||`${c.number} ${c.reference} ${c.customer}`.toLowerCase().includes(f.query.toLowerCase())));
    if(onlyAvailable)rows=rows.filter(c=>!bookingForContainer(c.id));
    else if(selected.length<Object.keys(statusMap).length)rows=rows.filter(c=>selected.includes(listStatus(c.id)));
    if(!onlyAvailable){const visible=new Set(rows.map(c=>c.id));for(const id of session.selectedContainerIds)if(!visible.has(id))session.selectedContainerIds.delete(id)}
    $("#view").innerHTML=`<section class="panel container-panel"><div class="toolbar"><input class="input" placeholder="搜索柜号或参考号" value="${esc(f.query)}" oninput="App.setFilter('query',this.value)"><select class="select" onchange="App.setFilter('customer',this.value)">${options(data.customers.filter(x=>x.active).map(x=>({value:x.code,label:`${x.code} · ${x.name}`})),f.customer,"全部客户")}</select><select class="select" onchange="App.setFilter('warehouse',this.value)">${options(data.warehouses.filter(x=>x.active).map(x=>({value:x.id,label:x.name})),f.warehouse,"全部仓库")}</select>${onlyAvailable?"":statusFilterControl()}</div>${containerTable(rows,onlyAvailable?"booking":"containers")}</section>`;
  }
  function renderBookingCenter(){renderContainers(true)}function setFilter(k,v){const search=k==="query",cursor=search&&document.activeElement?.selectionStart;if(session.view==="containers")clearContainerSelection();session.filters[k]=v;session.pages[session.view]=1;render();if(search){const input=$(".toolbar .input");input?.focus();if(Number.isInteger(cursor))input?.setSelectionRange(cursor,cursor)}}
  function statusMenuToggled(open){session.statusMenuOpen=open}
  function toggleStatus(status,checked){clearContainerSelection();const allKeys=Object.keys(statusMap),selected=new Set(session.filters.statuses||[]);if(status==="all"){session.filters.statuses=checked?[...allKeys]:["draft","reschedule_pending","no_show"]}else{checked?selected.add(status):selected.delete(status);session.filters.statuses=selected.size?[...selected]:["draft","reschedule_pending","no_show"]}session.pages.containers=1;session.statusMenuOpen=true;renderContainers(false)}
  function containerTable(rows,key="containers"){
    const paged=paginateRows(key,rows),canManage=hasRole("service"),selectable=key==="containers"&&canManage;
    const pageIds=paged.rows.map(c=>c.id),selectedIds=session.selectedContainerIds,allSelected=pageIds.length>0&&pageIds.every(id=>selectedIds.has(id));
    const selectionBar=selectable?`<div class="batch-selection-bar"><span class="batch-selection-count">${selectedIds.size?`已选 <strong>${selectedIds.size}</strong> 柜`:'勾选货柜后可批量处理'}</span><div class="batch-selection-actions"><button class="btn small" type="button" ${selectedIds.size?"":"disabled"} onclick="App.openBatchAction('quantity')">批量修改数量</button><button class="btn small" type="button" ${selectedIds.size?"":"disabled"} onclick="App.openBatchAction('warehouse')">批量切换仓库</button><button class="btn small danger" type="button" ${selectedIds.size?"":"disabled"} onclick="App.openBatchAction('void')">批量作废货柜</button>${selectedIds.size?'<button class="btn ghost small" onclick="App.clearContainerSelection(true)">清空选择</button>':""}</div></div>`:"";
    if(!rows.length)return selectionBar+'<div class="empty"><strong>没有符合条件的货柜</strong>调整筛选条件或新增货柜。</div>'+paged.footer;
    return `${selectionBar}<div class="table-wrap"><table class="data-table container-table"><thead><tr>${selectable?`<th class="select-col"><input type="checkbox" aria-label="全选当前页" ${allSelected?"checked":""} onchange="App.selectContainerPage(this.checked)"></th>`:""}<th>柜号</th><th>客户</th><th>仓库</th><th>尺寸</th><th>参考号</th><th>SKU / 件数</th><th>预约状态</th><th>操作</th></tr></thead><tbody>${paged.rows.map(c=>{const b=bookingForContainer(c.id);return `<tr data-box="${esc(c.id)}">${selectable?`<td class="select-col"><input type="checkbox" aria-label="选择货柜 ${esc(c.number)}" ${selectedIds.has(c.id)?"checked":""} onchange="App.selectContainer('${c.id}',this.checked)"></td>`:""}<td><a href="#" onclick="App.openDetail('${c.id}');return false">${esc(c.number)}</a>${copyIcon(c.number)}</td><td>${esc(c.customer)}${copyIcon(c.customer)}<span class="sub">${esc(customer(c.customer)?.name)}</span></td><td data-field="wh">${esc(warehouse(c.warehouse)?.name)}${copyIcon(warehouse(c.warehouse)?.name)}</td><td>${c.size} 尺</td><td>${esc(c.reference)}${copyIcon(c.reference)}</td><td data-field="qty">${c.sku} / ${c.pieces}</td><td data-field="state">${b?badge(b.status,b.super):badge(listStatus(c.id))}</td><td><div class="row-actions">${!b?`<button class="btn small primary" onclick="App.openBooking('${c.id}')">${listStatus(c.id)==="no_show"?"重新预约":"预约"}</button>`:""}${b?.status==="reschedule_pending"?`<button class="btn small primary" onclick="App.acceptReschedule('${b.id}')">接受</button><button class="btn small" onclick="App.rejectReschedule('${b.id}')">拒绝</button>`:""}${b?.status==="confirmed"&&!b.super&&!b.arrivedAt&&hasRole("service")?(b.changeRequest?'<span class="badge wait">改期待审</span>':`<button class="btn small" onclick="App.openMove('${b.id}')">改期</button>`):""}${b?.status==="confirmed"?`<button class="btn small danger" onclick="App.cancelBooking('${b.id}')">取消预约</button>`:""}<button class="btn small" onclick="App.openDetail('${c.id}')">详情</button></div></td></tr>`}).join("")}</tbody></table></div>${paged.footer}`;
  }
  function clearContainerSelection(redraw=false){session.selectedContainerIds.clear();session.batchMenuOpen=false;if(redraw)renderContainers(false)}
  function selectContainer(id,checked){if(checked)session.selectedContainerIds.add(id);else session.selectedContainerIds.delete(id);session.batchMenuOpen=false;renderContainers(false)}
  function selectContainerPage(checked){const rows=data.containers.filter(c=>isContainerVisible(c)&&(session.filters.warehouse==="all"||c.warehouse===session.filters.warehouse)&&(session.filters.customer==="all"||c.customer===session.filters.customer)&&(!session.filters.query||`${c.number} ${c.reference} ${c.customer}`.toLowerCase().includes(session.filters.query.toLowerCase())));const selected=session.filters.statuses?.length?session.filters.statuses:["draft","reschedule_pending","no_show"],filtered=selected.length<Object.keys(statusMap).length?rows.filter(c=>selected.includes(listStatus(c.id))):rows;for(const c of paginateRows("containers",filtered).rows){if(checked)session.selectedContainerIds.add(c.id);else session.selectedContainerIds.delete(c.id)}session.batchMenuOpen=false;renderContainers(false)}
  function toggleBatchMenu(){session.batchMenuOpen=!session.batchMenuOpen;renderContainers(false)}
  function openBatchAction(action){
    if(!hasRole("service"))return toast("只有客服或后台 IT 可以批量处理货柜");
    const ids=[...session.selectedContainerIds],rows=ids.map(id=>container(id)).filter(Boolean);
    if(!rows.length)return toast("请先选择货柜");
    session.batchDraft={action,ids};session.batchMenuOpen=false;
    const list=rows.map(c=>`<li><strong>${esc(c.number)}</strong><span>${esc(warehouse(c.warehouse)?.name||c.warehouse)} · ${bookingForContainer(c.id)?"已有预约":"待预约"}</span></li>`).join("");
    const title={quantity:"批量修改数量",warehouse:"批量切换仓库",void:"批量作废货柜"}[action];
    const fields=action==="quantity"?`<div class="batch-edit-table"><div class="batch-edit-heading"><span>柜号</span><span>SKU 数量</span><span>件数</span></div>${rows.map((c,i)=>`<div class="batch-edit-row"><strong>${esc(c.number)}</strong><input id="batch-sku-${i}" class="input" type="number" min="1" step="1" value="${c.sku}" aria-label="${esc(c.number)} 的 SKU 数量"><input id="batch-pieces-${i}" class="input" type="number" min="1" step="1" value="${c.pieces}" aria-label="${esc(c.number)} 的件数"></div>`).join("")}</div>`:action==="warehouse"?`<div class="field"><label>目标仓库 *</label><select id="batch-target-warehouse" class="select"><option value="">请选择仓库</option>${accessibleWarehouses().filter(w=>w.active).map(w=>`<option value="${esc(w.id)}">${esc(w.name)}</option>`).join("")}</select></div><ul class="batch-target-list">${list}</ul>`:`<div class="notice warn"><strong>请核对</strong>作废后货柜将不再显示，柜号可重新创建。此操作不等于取消预约。</div><ul class="batch-target-list">${list}</ul>`;
    openModal(`${title} · ${rows.length} 柜`,`<p class="batch-explain">逐柜校验权限与状态；任一货柜不符合条件，整批不提交。</p>${fields}<div id="batch-error" class="batch-error is-hidden" role="alert"></div>`,`<button class="btn" onclick="App.closeModal()">取消</button><button id="batch-submit" class="btn ${action==="void"?"danger":"primary"}" onclick="App.submitBatchAction()">${action==="void"?"确认作废":"确认提交"}</button>`,true);
  }
  async function submitBatchAction(){
    const draft=session.batchDraft;if(!draft||!hasRole("service"))return;
    const {action,ids}=draft,rows=ids.map(id=>container(id)),problems=[];
    if(rows.some(c=>!c||c.cancelled||!canAccessWarehouse(c.warehouse)))problems.push("部分货柜不存在、已作废或无所属仓库权限");
    if(action!=="quantity")for(const c of rows)if(c&&bookingForContainer(c.id))problems.push(`${c.number} 已有有效预约`);
    const quantities=action==="quantity"?rows.map((c,i)=>({id:c?.id,sku:Number(val(`#batch-sku-${i}`)),pieces:Number(val(`#batch-pieces-${i}`))})):[];
    if(action==="quantity")quantities.forEach((q,i)=>{if(!Number.isInteger(q.sku)||q.sku<1||!Number.isInteger(q.pieces)||q.pieces<1)problems.push(`${rows[i]?.number||`第 ${i+1} 行`}：SKU 数量和件数必须是大于 0 的整数`)});
    const warehouseId=action==="warehouse"?val("#batch-target-warehouse"):"",target=warehouse(warehouseId);
    if(action==="warehouse"){if(!target?.active||!canAccessWarehouse(warehouseId))problems.push("请选择当前账号有权限的启用仓库");else for(const c of rows)if(c?.warehouse===warehouseId)problems.push(`${c.number} 已属于目标仓库`)}
    const errorBox=$("#batch-error");if(problems.length){errorBox.textContent=`整批未提交：${problems.join("；")}`;errorBox.classList.remove("is-hidden");return}
    if(action==="void"&&!confirm(`确认作废选中的 ${ids.length} 个货柜吗？`))return;
    const button=$("#batch-submit");button.disabled=true;button.textContent="正在提交…";
    try{await flushBusinessData();await api("/api/containers/batch",{method:"POST",body:JSON.stringify({action,ids,warehouseId,quantities,expectedUpdatedAt:lastCloudUpdate})});await refreshState();clearContainerSelection();closeModal();toast(`批量处理成功：${ids.length} 柜`);render()}catch(error){errorBox.textContent=error.message||"提交失败，请稍后重试";errorBox.classList.remove("is-hidden");button.disabled=false;button.textContent=action==="void"?"确认作废":"重新提交"}
  }
  function dateInfo(date,wid){const ss=data.slots.filter(s=>s.warehouse===wid&&s.date===date&&s.active&&!s.superOnly);if(!ss.length)return {state:"closed",label:"未开放"};const slotRem=ss.reduce((n,s)=>n+Math.max(0,remaining(s)),0),totalRem=Math.max(0,dailyCap(wid,date)-dailyCount(wid,date)),rem=Math.min(slotRem,totalRem);return rem>0?{state:"open",label:`可约 ${rem} 柜`}:{state:"full",label:"已满 · 可申请"}}
  function dateCard(date,wid,selected=false,click=""){const i=dateInfo(date,wid);return `<button class="date-card ${i.state} ${selected?"selected":""}" ${click?`onclick="${click}"`:""}><strong>${cnDate(date)}</strong><span>${i.label}</span></button>`}
  function slotPanel(wid,date){const ss=data.slots.filter(s=>s.warehouse===wid&&s.date===date);return `<aside class="panel"><div class="panel-head"><div><h2>当日 Slot</h2><p>${esc(warehouse(wid)?.name)} · ${cnDate(date)} · 总量 ${dailyCount(wid,date)}/${dailyCap(wid,date)}</p></div></div><div class="slot-list">${ss.length?ss.map(slotRow).join(""):'<div class="empty"><strong>尚未配置</strong>该日期没有开放 Slot。</div>'}</div></aside>`}
  function slotRow(s){const used=bookingCount(s.id),pct=s.capacity?Math.min(100,Math.round(used/s.capacity*100)):100,rem=remaining(s);return `<div class="slot-row"><div class="slot-top"><div><strong>${s.time}</strong><div class="slot-meta">${used} / ${s.capacity} 柜 · ${rem>0?`剩余 ${rem}`:rem===0?"已满":`超额 ${Math.abs(rem)}`}</div></div>${slotBadge(s)}</div><div class="progress"><i class="${rem<0?"over":rem===0?"hot":""}" style="width:${pct}%"></i></div></div>`}
  function bookingTable(rows,compact=false,pageKey=""){rows=rows.filter(b=>isContainerVisible(container(b.containerId)));const paged=pageKey?paginateRows(pageKey,rows):{rows,footer:""};if(!rows.length)return '<div class="empty"><strong>暂无预约</strong>新的预约会显示在这里。</div>'+paged.footer;return `<div class="table-wrap"><table class="data-table"><thead><tr><th>柜号</th><th>客户 / 仓库</th><th>尺寸</th><th>预约时间</th><th>状态</th>${compact?"":"<th>操作</th>"}</tr></thead><tbody>${paged.rows.map(b=>{const c=container(b.containerId),s=slot(b.slotId);return `<tr><td><a href="#" onclick="App.openDetail('${c.id}');return false">${esc(c.number)}</a></td><td>${esc(c.customer)}<span class="sub">${esc(warehouse(c.warehouse)?.name)}</span></td><td>${c.size} 尺</td><td>${s?`${cnDate(s.date)} ${s.time}`:"待指定"}</td><td>${badge(b.status,b.super)}</td>${compact?"":`<td><button class="btn small" onclick="App.openDetail('${c.id}')">详情</button></td>`}</tr>`}).join("")}</tbody></table></div>${paged.footer}`}

  function renderCustomers(){const paged=paginateRows("customers",data.customers);setHeader("客户管理","由客服维护客户主数据，已有业务记录的客户通过停用管理",`<button class="btn primary" onclick="App.openCustomer()">＋ 新增客户</button>`);$("#view").innerHTML=`<section class="panel"><div class="table-wrap"><table class="data-table"><thead><tr><th>客户代码</th><th>客户名称</th><th>联系人</th><th>电话</th><th>默认每日上限</th><th>状态</th><th>操作</th></tr></thead><tbody>${paged.rows.map(c=>`<tr><td><b>${esc(c.code)}</b></td><td>${esc(c.name)}</td><td>${esc(c.contact||"—")}</td><td>${esc(c.phone||"—")}</td><td>${c.defaultDailyMax||"—"} 柜</td><td>${c.active?'<span class="badge ok">启用</span>':'<span class="badge neutral">停用</span>'}</td><td><div class="row-actions"><button class="btn small" onclick="App.openCustomer('${c.code}')">编辑</button><button class="btn small ${c.active?"danger":""}" onclick="App.toggleCustomer('${c.code}')">${c.active?"停用":"启用"}</button></div></td></tr>`).join("")}</tbody></table></div>${paged.footer}</section>`}
  function openCustomer(code=""){const c=customer(code)||{};const body=`<div class="form-grid"><div class="field"><label>客户代码 *</label><input id="master-code" class="input" value="${esc(c.code||"")}" ${code?"disabled":""} placeholder="例如 ALP-001"></div><div class="field"><label>客户名称 *</label><input id="master-name" class="input" value="${esc(c.name||"")}"></div><div class="field"><label>联系人</label><input id="master-contact" class="input" value="${esc(c.contact||"")}"></div><div class="field"><label>联系电话</label><input id="master-phone" class="input" value="${esc(c.phone||"")}"></div><div class="field"><label>默认单日最大预约量 *</label><input id="master-limit" class="input" type="number" min="1" value="${c.defaultDailyMax||6}"></div><div class="field wide"><label>备注</label><textarea id="master-note" class="textarea">${esc(c.note||"")}</textarea></div></div>`;openModal(code?"编辑客户":"新增客户",body,`<button class="btn" onclick="App.closeModal()">取消</button><button class="btn primary" onclick="App.saveCustomer('${esc(code)}')">保存</button>`)}
  function saveCustomer(oldCode=""){
    const code=oldCode||val("#master-code").toUpperCase();
    const name=val("#master-name"),limit=Number(val("#master-limit"));
    if(!code)return fieldError("#master-code","请填写客户代码");
    if(!name)return fieldError("#master-name","请填写客户名称");
    if(!Number.isSafeInteger(limit)||limit<1)return fieldError("#master-limit","每日最大预约量至少为 1，且必须为整数");
    if(!oldCode&&customer(code))return fieldError("#master-code","客户代码已存在");
    const changes={name,contact:val("#master-contact"),phone:val("#master-phone"),defaultDailyMax:limit,note:val("#master-note")};
    const current=oldCode?customer(oldCode):null;
    if(current)for(const field of Object.keys(changes)){
      if((current[field]??"")===changes[field])delete changes[field];
    }
    const path=oldCode?`/api/customers/${encodeURIComponent(oldCode)}`:"/api/customers";
    return saveRecordEdit(path,{method:oldCode?"PATCH":"POST",payload:oldCode?{changes}:{code,changes},collection:"customers",key:"code"},"客户资料已保存");
  }
  function toggleCustomer(code){return toggleMaster("customers",code)}
  function toggleWarehouse(id){return toggleMaster("warehouses",id)}
  function toggleMaster(group,id){
    if(recordWritePending||stateDirty||stateWritePromise||syncBlockedByConflict)return toast("请先完成当前同步");
    const isCustomer=group==="customers",record=isCustomer?customer(id):warehouse(id);
    if(!record)return toast("资料不存在，请刷新后重试");
    const label=isCustomer?"客户":"仓库",active=!record.active,version=lastCloudUpdate;
    const submit=()=>{
      if(version!==lastCloudUpdate||stateDirty||stateWritePromise)return toast("数据已更新，请关闭后重新核对停用影响");
      const path=isCustomer?"/api/customers/":"/api/warehouses/";
      return saveRecordEdit(path+encodeURIComponent(id)+(isCustomer?"":"/status"),
        {payload:{changes:{active}},collection:group,key:isCustomer?"code":"id"},
        label+(active?"已启用":"已停用，历史数据保留"));
    };
    if(active)return submit();
    const impact=ContainerSyncPolicy.deactivationImpact(data,group,id,canAccessWarehouse,occupiedStatuses);
    const scope=isCustomer&&!isIT()?"仅统计您有权限的仓库。停用客户会影响其他仓库，请先与相关人员核实。":"以下统计包含授权范围内未作废的货柜。";
    const body=`<div class="notice warn"><strong>${esc(id)} · ${esc(record.name)}</strong>
      停用后关联货柜将从业务列表隐藏，已有预约不会取消，已占用容量不会释放。</div>
      <p>${scope}</p><div class="detail-grid">
      <div class="detail"><span>关联货柜</span><strong>${impact.count} 柜</strong></div>
      <div class="detail"><span>未完成预约（含待审核和待确认）</span><strong>${impact.unfinished} 条</strong></div>
      <div class="detail"><span>占用容量（含历史时段）</span><strong>${impact.occupied} 柜</strong></div>
      <div class="detail"><span>相关柜号</span><strong>${esc(impact.examples.join("、")||"无")}${impact.count>5?" 等":""}</strong></div></div>`;
    openModal("确认停用"+label,body,`<button class="btn" onclick="App.closeModal()">取消</button>
      <button type="button" class="btn danger" id="confirm-deactivate">确认停用${label}</button>`);
    $("#confirm-deactivate").addEventListener("click",submit);
  }
  function renderWarehouses(){const rows=isIT()?data.warehouses:data.warehouses.filter(w=>canAccessWarehouse(w.id)),paged=paginateRows("warehouses",rows);setHeader("仓库管理","由获授权账号维护仓库主数据，仓库可停用但不会删除历史记录",canCreateWarehouse()?`<button class="btn primary" onclick="App.openWarehouse()">＋ 新增仓库</button>`:"");$("#view").innerHTML=`<section class="panel">${canCreateWarehouse()?"":'<div class="panel-body"><div class="notice"><strong>只读权限</strong>当前账号没有新增仓库权限，如需创建请联系后台 IT 开通。</div></div>'}<div class="table-wrap"><table class="data-table"><thead><tr><th>仓库代码</th><th>仓库名称</th><th>地址</th><th>联系人</th><th>默认日总量</th><th>状态</th><th>操作</th></tr></thead><tbody>${paged.rows.map(w=>`<tr><td><b>${esc(w.id)}</b></td><td>${esc(w.name)}</td><td>${esc(w.address||"—")}</td><td>${esc(w.contact||"—")}<span class="sub">${esc(w.phone||"")}</span></td><td>${w.defaultDailyTotal||"—"} 柜</td><td>${w.active?'<span class="badge ok">启用</span>':'<span class="badge neutral">停用</span>'}</td><td><div class="row-actions">${isIT()?`<button class="btn small" value="${esc(w.id)}" onclick="App.openTimers(this.value)">超时提醒</button>`:""}<button class="btn small" onclick="App.openWarehouse('${w.id}')">编辑</button><button class="btn small ${w.active?"danger":""}" onclick="App.toggleWarehouse('${w.id}')">${w.active?"停用":"启用"}</button></div></td></tr>`).join("")}</tbody></table></div>${paged.footer}</section>`}
  function openWarehouse(id=""){if(!id&&!canCreateWarehouse())return toast("当前账号没有新增仓库权限");const w=warehouse(id)||{};const body=`<div class="form-grid"><div class="field"><label>仓库代码 *</label><input id="master-code" class="input" value="${esc(w.id||"")}" ${id?"disabled":""} placeholder="例如 WH04"></div><div class="field"><label>仓库名称 *</label><input id="master-name" class="input" value="${esc(w.name||"")}"></div><div class="field wide"><label>地址</label><input id="master-address" class="input" value="${esc(w.address||"")}"></div><div class="field"><label>联系人</label><input id="master-contact" class="input" value="${esc(w.contact||"")}"></div><div class="field"><label>联系电话</label><input id="master-phone" class="input" value="${esc(w.phone||"")}"></div><div class="field"><label>默认单日总预约量 *</label><input id="master-limit" class="input" type="number" min="1" value="${w.defaultDailyTotal||20}"></div><div class="field wide"><label>备注</label><textarea id="master-note" class="textarea">${esc(w.note||"")}</textarea></div></div>`;openModal(id?"编辑仓库":"新增仓库",body,`<button class="btn" onclick="App.closeModal()">取消</button><button class="btn primary" onclick="App.saveWarehouse('${esc(id)}')">保存</button>`)}
  function saveWarehouse(oldId=""){if(recordWritePending||stateDirty||stateWritePromise||syncBlockedByConflict)return toast("请先完成当前同步");if(!oldId&&!canCreateWarehouse())return toast("当前账号没有新增仓库权限");const id=val("#master-code").toUpperCase(),name=val("#master-name"),limit=Number(val("#master-limit"));if(!id)return fieldError("#master-code","请填写仓库代码");if(!name)return fieldError("#master-name","请填写仓库名称");if(limit<1)return fieldError("#master-limit","单日总预约量至少为 1");if(!oldId&&warehouse(id))return fieldError("#master-code","仓库代码已存在");const target=warehouse(oldId),obj={id,name,address:val("#master-address"),contact:val("#master-contact"),phone:val("#master-phone"),defaultDailyTotal:limit,note:val("#master-note"),active:target?.active??true};target?Object.assign(target,obj):data.warehouses.push(obj);log(oldId?"编辑仓库":"新增仓库",id);return confirmSharedSave("仓库资料已保存")}


  function renderOpsDashboard(){renderOperationsCenter("ops")}
  function reviewAppliedAt(booking){return parseRecordedDateTime(booking?.createdAt)?.sortValue??null}
  function reviewWaitingMinutes(booking,now=berlinDateTimeParts()){const applied=reviewAppliedAt(booking);return applied===null?null:Math.max(0,Math.floor((now.sortValue-applied)/60000))}
  function reviewWaitingLabel(booking){const minutes=reviewWaitingMinutes(booking);return minutes===null?"提交时间未记录":minutes<60?`${minutes} 分钟`:minutes<1440?`${Math.floor(minutes/60)} 小时`:`${Math.floor(minutes/1440)} 天 ${Math.floor(minutes%1440/60)} 小时`}
  function filteredReviewRows(){const f=session.filters,query=f.reviewQuery.trim().toLowerCase();return data.bookings.map(b=>b.changeRequest?asReview(b):b).filter(b=>{if(b.status!=="pending")return false;const c=container(b.containerId);if(!isContainerVisible(c))return false;if(f.reviewWarehouse!=="all"&&c.warehouse!==f.reviewWarehouse)return false;if(query&&!`${c.number} ${c.reference||""} ${b.id}`.toLowerCase().includes(query))return false;const applied=parseRecordedDateTime(b.createdAt),date=applied?`${applied.year}-${pad(applied.month)}-${pad(applied.day)}`:"";if(f.reviewFrom&&(!date||date<f.reviewFrom))return false;if(f.reviewTo&&(!date||date>f.reviewTo))return false;return true}).sort((a,b)=>(reviewAppliedAt(a)??Infinity)-(reviewAppliedAt(b)??Infinity))}
  function renderAudit(){const f=session.filters;if(f.reviewWarehouse!=="all"&&!canAccessWarehouse(f.reviewWarehouse))f.reviewWarehouse="all";const rows=filteredReviewRows();setHeader("预约审核",`${pendingCount()} 条申请等待处理 · 当前筛选 ${rows.length} 条`,"");$("#view").innerHTML=`<section class="panel"><div class="toolbar review-toolbar"><input class="input" aria-label="搜索柜号、参考号或预约编号" placeholder="搜索柜号、参考号或预约编号" value="${esc(f.reviewQuery)}" onchange="App.setFilter('reviewQuery',this.value)" onkeydown="if(event.key==='Enter') this.blur()"><select class="select" aria-label="筛选申请仓库" onchange="App.setFilter('reviewWarehouse',this.value)">${warehouseFilterOptions(f.reviewWarehouse)}</select><label class="compact-date-filter">申请日期从 <input class="input" type="date" value="${esc(f.reviewFrom)}" onchange="App.setFilter('reviewFrom',this.value)"></label><label class="compact-date-filter">至 <input class="input" type="date" value="${esc(f.reviewTo)}" onchange="App.setFilter('reviewTo',this.value)"></label><button class="btn small" onclick="App.clearReviewFilters()">清除筛选</button></div><div class="panel-body"><span class="notice warn"><strong>审核规则</strong>通过可人工超额；指定新日期会临时占用 Slot，直到客服确认或拒绝。</span></div>${reviewTable(rows,"audit")}</section>`}
  function clearReviewFilters(){Object.assign(session.filters,{reviewWarehouse:"all",reviewQuery:"",reviewFrom:"",reviewTo:""});session.pages.audit=1;renderAudit()}
  function reviewTable(rows,pageKey=""){rows=rows.filter(b=>isContainerVisible(container(b.containerId)));const paged=pageKey?paginateRows(pageKey,rows):{rows,footer:""};if(!rows.length)return '<div class="empty"><strong>没有符合条件的待审核预约</strong>可以调整筛选条件查看其他申请。</div>'+paged.footer;return `<div class="table-wrap"><table class="data-table"><thead><tr><th>预约编号</th><th>柜号 / 尺寸</th><th>客户</th><th>申请仓库</th><th>申请 Slot</th><th>提交时间 / 已等待</th><th>容量</th><th>操作</th></tr></thead><tbody>${paged.rows.map(b=>{const c=container(b.containerId),s=slot(b.slotId),waiting=reviewWaitingMinutes(b);return `<tr><td>${esc(b.id)}${b.changeRequest?'<span class="badge wait">改期</span>':""}</td><td><a href="#" onclick="App.openDetail('${c.id}');return false">${esc(c.number)}</a><span class="sub">${c.size} 尺</span></td><td>${esc(c.customer)}</td><td>${esc(warehouse(c.warehouse)?.name)}</td><td>${cnDate(s.date)} ${s.time}</td><td>${esc(displayDateTime(b.createdAt))}<span class="sub ${waiting!==null&&waiting>=1440?"review-wait-alert":""}">已等待 ${esc(reviewWaitingLabel(b))}</span></td><td>${bookingCount(s.id)}/${s.capacity} · ${b.pendingReason||"已满"}</td><td><button class="btn small primary" onclick="App.openReview('${b.id}')">审核</button></td></tr>`}).join("")}</tbody></table></div>${paged.footer}`}
  function daySlotBadge(wid,date,slots){const used=dailyCount(wid,date),dayRem=dailyCap(wid,date)-used,active=slots.filter(s=>s.active),over=dayRem<0||slots.some(s=>remaining(s)<0),available=dayRem>0&&active.some(s=>remaining(s)>0);return over?'<span class="badge bad">已超额</span>':available?'<span class="badge ok">可预约</span>':active.length?'<span class="badge wait">已满</span>':'<span class="badge neutral">已停用</span>'}
  function slotDayRows(wid,date){return data.slots.filter(s=>s.warehouse===wid&&s.date===date&&!s.superOnly).sort((a,b)=>a.time.localeCompare(b.time))}
  function renderSlots(){setHeader("Slot 配置","按日期查看配置；时间点不可修改，接柜数量可在详情中调整",`<button class="btn primary" onclick="App.openAddSlot()">＋ 批量配置 Slot</button>`);const wid=session.filters.warehouse==="all"?data.warehouses.find(x=>x.active)?.id:session.filters.warehouse,dateFilter=session.filters.slotDate||"",today=plusDays(0),dates=[...new Set(data.slots.filter(s=>s.warehouse===wid&&!s.superOnly&&(dateFilter?s.date===dateFilter:s.date>=today)).map(s=>s.date))].sort(),rows=dates.map(date=>({date,slots:slotDayRows(wid,date)})),paged=paginateRows("slots",rows);$("#view").innerHTML=`<section class="panel"><div class="toolbar"><select class="select" onchange="App.setFilter('warehouse',this.value)">${options(data.warehouses.filter(x=>x.active).map(x=>({value:x.id,label:x.name})),wid)}</select><div class="slot-date-filter"><input class="input" type="date" value="${esc(dateFilter)}" onchange="App.setFilter('slotDate',this.value)" aria-label="筛选配置日期">${dateFilter?'<button class="btn" onclick="App.setFilter(\'slotDate\',\'\')">清除日期</button>':""}</div><span class="notice"><strong>覆盖规则</strong>同仓库同日期可用新增配置整日覆盖；当天已有预约时禁止覆盖。</span></div>${rows.length?`<div class="table-wrap"><table class="data-table"><thead><tr><th>日期</th><th>时间点</th><th>时间点容量合计</th><th>当日总量</th><th>已占用</th><th>当日剩余 / 超额</th><th>状态</th><th>操作</th></tr></thead><tbody>${paged.rows.map(({date,slots})=>{const used=dailyCount(wid,date),cap=dailyCap(wid,date),rem=cap-used,activeCapacity=slots.filter(s=>s.active).reduce((sum,s)=>sum+Number(s.capacity||0),0);return `<tr><td><b>${cnDateLong(date)}</b></td><td>${slots.length} 个</td><td>${activeCapacity}</td><td>${cap}</td><td>${used}</td><td>${rem>=0?`剩余 ${rem}`:`超额 ${Math.abs(rem)}`}</td><td>${daySlotBadge(wid,date,slots)}</td><td><button class="btn small" onclick="App.openSlotDay('${wid}','${date}')">详情</button> <button class="btn small" onclick="App.openSlotCopy('${wid}','${date}')">复制</button></td></tr>`}).join("")}</tbody></table></div>`:`<div class="empty"><strong>${dateFilter?"该日期没有 Slot 配置":"暂无未来 Slot 配置"}</strong>${dateFilter?"可以通过批量配置为该日期新增配置。":"请点击右上角批量配置 Slot。"}</div>`}${paged.footer}</section>`}
  function openSlotDay(wid,date){const slots=slotDayRows(wid,date),used=dailyCount(wid,date),cap=dailyCap(wid,date),rem=cap-used,limitPrefix=`${wid}|${date}|`,limits=Object.entries(data.dailyLimits).filter(([key])=>key.startsWith(limitPrefix)).map(([key,value])=>{const code=key.slice(limitPrefix.length);return `${esc(code)} · ${esc(customer(code)?.name||"未知客户")}：${value} 柜`});const canEdit=session.role==="ops"||session.role==="it";const body=`<div class="detail-grid"><div class="detail"><span>仓库</span><strong>${esc(warehouse(wid)?.name)}</strong></div><div class="detail"><span>配置日期</span><strong>${cnDateLong(date)}</strong></div><div class="detail"><span>当日总量</span><strong>${cap} 柜</strong></div><div class="detail"><span>已占用 / 剩余</span><strong>${used} / ${rem>=0?rem:`超额 ${Math.abs(rem)}`}</strong></div><div class="detail"><span>客户单日限制</span><strong>${limits.length?limits.join("；"):"使用客户默认上限"}</strong></div><div class="detail"><span>配置规则</span><strong>时间点只读；可按时间点调整接柜数量。当天有预约时不能停用。</strong></div></div><div class="table-wrap" style="margin-top:18px"><table class="data-table"><thead><tr><th>时间点（只读）</th><th>接柜数量</th><th>已占用</th><th>剩余 / 超额</th><th>状态</th>${canEdit?"<th>操作</th>":""}</tr></thead><tbody>${slots.map(s=>{const slotUsed=bookingCount(s.id),slotRem=remaining(s),actions=canEdit?`<td><div class="row-actions"><button class="btn small" onclick="App.openSlotQuantity('${s.id}')">修改数量</button><button class="btn small ${s.active?"danger":"primary"}" onclick="App.toggleSlotActive('${s.id}')">${s.active?"停用":"启用"}</button></div></td>`:"";return `<tr><td><b>${s.time}</b></td><td>${s.capacity}</td><td>${slotUsed}</td><td>${slotRem>=0?`剩余 ${slotRem}`:`超额 ${Math.abs(slotRem)}`}</td><td>${slotBadge(s)}</td>${actions}</tr>`}).join("")}</tbody></table></div>`;openModal(`${cnDateLong(date)} · Slot 详情`,body,`<button class="btn" onclick="App.closeModal()">关闭</button>`,true)}
  function openSlotQuantity(id){const s=slot(id);if(!s)return toast("Slot 不存在");if(!hasRole("ops"))return toast("只有运营或后台 IT 可以修改 Slot 数量");const used=bookingCount(id);const body=`<div class="notice"><strong>${cnDateLong(s.date)} · ${s.time}</strong> 时间点不可修改，当前已占用 ${used} 柜。${used>0?`新接柜数量必须大于 ${used}；`:"未占用时可设为 0；"}当日总预约量仍独立限制预约。</div><div class="field" style="margin-top:18px"><label for="slot-quantity">接柜数量 *</label><input id="slot-quantity" class="input" type="number" min="${used>0?used+1:0}" step="1" value="${s.capacity}"></div>`;openModal("修改 Slot 接柜数量",body,`<button class="btn" onclick="App.closeModal()">取消</button><button class="btn primary" onclick="App.saveSlotQuantity('${id}')">保存修改</button>`)}
  function saveSlotQuantity(id){
    const current=slot(id),raw=String(val("#slot-quantity")??"").trim(),capacity=Number(raw);
    if(!current)return toast("Slot 不存在");
    if(!hasRole("ops"))return toast("只有运营或后台 IT 可以修改 Slot 数量");
    if(!raw||!Number.isSafeInteger(capacity)||capacity<0)return fieldError("#slot-quantity","接柜数量必须是大于或等于 0 的整数");
    const used=bookingCount(id);
    if(used>0&&capacity<=used)return fieldError("#slot-quantity",`修改失败：接柜数量必须大于已占用数量 ${used}`);
    return saveRecordEdit(`/api/slots/${encodeURIComponent(id)}/capacity`,{payload:{changes:{capacity}},collection:"slots"},"Slot 接柜数量已更新");
  }
  function toggleSlotActive(id){if(recordWritePending||stateDirty||stateWritePromise||syncBlockedByConflict)return toast("请先完成当前同步");const s=slot(id);if(!s)return toast("Slot 不存在");if(!hasRole("ops"))return toast("只有运营或后台 IT 可以停用 Slot");const dayUsed=dailyCount(s.warehouse,s.date);if(s.active&&dayUsed>0)return toast(`停用失败：${cnDateLong(s.date)} 当天已有 ${dayUsed} 个预约，不能停用任何 Slot`);if(!s.active){const daySlots=slotDayRows(s.warehouse,s.date),activeTotal=daySlots.filter(x=>x.active&&x.id!==id).reduce((sum,x)=>sum+Number(x.capacity||0),0);if(activeTotal+Number(s.capacity||0)>dailyCap(s.warehouse,s.date))return toast(`启用失败：启用后时间点容量合计 ${activeTotal+Number(s.capacity||0)} 超过当日总预约量 ${dailyCap(s.warehouse,s.date)}`)}s.active=!s.active;log(s.active?"启用 Slot":"停用 Slot",`${s.warehouse} · ${s.date} · ${s.time}`);return confirmSharedSave(s.active?"Slot 已启用":"Slot 已停用")}
  function renderSuperView(){setHeader("超级预约","不受 Slot 时间、日总量和客户限额约束，仅限授权运营或 IT",`<button class="btn primary" onclick="App.openSuperBooking()">⚡ 创建超级预约</button>`);$("#view").innerHTML=`<section class="panel"><div class="panel-body"><div class="notice warn"><strong>高权限操作</strong>超级预约直接进入仓库日历；每次必须选择货柜并填写原因，操作会记录日志。</div></div>${bookingTable(data.bookings.filter(b=>b.super),false,"super")}</section>`}

  function warehouseFilterOptions(wid){return options(accessibleWarehouses().filter(x=>x.active).map(x=>({value:x.id,label:x.name})),wid,"全部授权仓库")}
  function validCalendarMonth(value){return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(value||""))}
  function selectedCalendarMonth(){const current=plusDays(0).slice(0,7);if(!validCalendarMonth(session.filters.calendarMonth))session.filters.calendarMonth=current;return session.filters.calendarMonth}
  function setCalendarMonth(value){session.filters.calendarMonth=validCalendarMonth(value)?value:plusDays(0).slice(0,7);render()}
  function changeCalendarMonth(delta){const [year,month]=selectedCalendarMonth().split("-").map(Number),next=new Date(Date.UTC(year,month-1+Number(delta||0),1,12));session.filters.calendarMonth=`${next.getUTCFullYear()}-${pad(next.getUTCMonth()+1)}`;render()}
  function resetCalendarMonth(){session.filters.calendarMonth=plusDays(0).slice(0,7);render()}
  /* Calendar presentation only: appointment and capacity rules remain unchanged. */
  function buildCalendarIndex(wid){
    const slotById=new Map(data.slots.map(item=>[item.id,item])),containerById=new Map(data.containers.map(item=>[item.id,item]));
    const allowed=new Set(accessibleWarehouses().filter(w=>w.active&&(wid==="all"||w.id===wid)).map(w=>w.id));
    const configured=new Map(),used=new Map(),bookings=new Map();
    for(const item of data.slots){if(!item.active||item.superOnly||!allowed.has(item.warehouse))continue;if(!configured.has(item.date))configured.set(item.date,new Set());configured.get(item.date).add(item.warehouse)}
    for(const booking of data.bookings){const item=containerById.get(booking.containerId),target=slotById.get(booking.slotId);if(!item||!target)continue;
      if(occupiedStatuses.includes(booking.status)){const key=dailyKey(booking.missedWarehouse||item.warehouse,target.date);used.set(key,(used.get(key)||0)+1)}
      if(!["confirmed","arrived","unloading","completed","departed","no_show"].includes(booking.status)||!allowed.has(item.warehouse)||!isContainerVisible(item))continue;
      if(!bookings.has(target.date))bookings.set(target.date,[]);bookings.get(target.date).push(booking);
    }
    return {configured,used,bookings};
  }
  function calendarCapacity(date,wid,index){
    const configured=[...(index.configured.get(date)||[])];
    if(!configured.length)return null;
    const total=configured.reduce((sum,id)=>sum+dailyCap(id,date),0);
    const used=configured.reduce((sum,id)=>sum+(index.used.get(dailyKey(id,date))||0),0);
    return {total,used,remaining:Math.max(0,total-used),percent:total?Math.min(100,Math.round(used/total*100)):0};
  }
  function calendarCapacityMarkup(capacity){
    if(!capacity)return "";
    const excess=Math.max(0,capacity.used-capacity.total),tone=excess?"is-over":capacity.used===capacity.total?"is-full":"";
    return `<span class="signature-day-capacity ${tone}"><span class="signature-capacity-numbers"><span>容量 <strong>${capacity.used}/${capacity.total}</strong></span><span>${excess?`超额 <strong>${excess}</strong>`:`剩余 <strong>${capacity.remaining}</strong>`}</span></span><span class="capacity-track" role="img" aria-label="已使用 ${capacity.used}，总容量 ${capacity.total}${excess?`，超额 ${excess}`:`，剩余 ${capacity.remaining}`}"><span class="capacity-fill ${tone}" style="width:${capacity.percent}%"></span></span></span>`;
  }
  function calendarMetric(label,count,tone){return count?`<span class="signature-day-metric ${tone}"><span>${label}</span><strong>${count}</strong></span>`:""}
  const durationNames=["到仓偏差","等待卸柜","卸货用时","卸后等待","总在仓"];
  function stageStats(b,s){
    return Dispatch.duration(b,s).map((v,i)=>v===null?"—":(i===0&&v>0?"+":"")+v+" 分");
  }
  function durationPanel(b,s){
    if(!b)return "";
    const stats=stageStats(b,s);
    return `<section class="v25-stats">${durationNames.map((n,i)=>`<div>${n}<strong>${stats[i]}</strong></div>`).join("")}</section>`;
  }
  function canLocate(b){
    const s=slot(b?.slotId);
    return !!s&&canAccessWarehouse(s.warehouse)&&readableBox(container(b.containerId))&&["confirmed","arrived","unloading","completed","departed","no_show"].includes(b.status);
  }
  async function locateBooking(id){
    const b=data.bookings.find(x=>x.id===id);
    if(!canLocate(b))return toast("当前预约无法定位，请检查预约状态");
    const s=slot(b.slotId);closeModal();closeDrawer();
    session.filters.warehouse=s.warehouse;
    session.focusDate=s.date;session.filters.calendarMonth=s.date.slice(0,7);
    await go("warehouse-calendar");openDay(s.date);
    const row=$$("#drawer tr[data-booking-id]").find(e=>e.dataset.bookingId===id);
    row?.classList.add("v25-pick");row?.scrollIntoView({block:"center"});
  }
  function switchCalendar(mode,date){
    if(!["month","week","day"].includes(mode))return;
    if(date&&!isValidIsoDate(date))return;
    session.calendarMode=mode;
    if(date){session.focusDate=date;session.filters.calendarMonth=date.slice(0,7)}
    render();
  }
  function viewSwitch(mode){
    return `<div class="v25-mode">${["month","week","day"].map((k,i)=>`<button class="btn small" type="button" aria-pressed="${mode===k}" onclick="App.switchCalendar('${k}')">${["月","周","日"][i]}</button>`).join("")}</div><button class="btn small" onclick="App.openLookup(true)">定位柜号</button>`;
  }
  function schedule(mode,wid,date){
    const week=mode==="week",days=week?Dispatch.week(date):[date],delta=days.length;
    const sites=new Set(accessibleWarehouses().filter(w=>w.active&&(wid==="all"||w.id===wid)).map(w=>w.id));
    const bySlot=new Map(),times=new Set(),groups=new Map(),used=new Map();
    const allowedBoxes=new Set(data.containers.filter(readableBox).map(c=>c.id));
    const targetSlots=new Set(data.slots.filter(s=>sites.has(s.warehouse)&&days.includes(s.date)).map(s=>s.id));
    for(const b of data.bookings){
      if(occupiedStatuses.includes(b.status))used.set(b.slotId,(used.get(b.slotId)||0)+1);
      if(!targetSlots.has(b.slotId)||!allowedBoxes.has(b.containerId)||!occupiedStatuses.includes(b.status)||b.status==="reschedule_pending")continue;
      if(!bySlot.has(b.slotId))bySlot.set(b.slotId,[]);
      bySlot.get(b.slotId).push(b);
    }
    for(const s of data.slots){
      if(!sites.has(s.warehouse)||!days.includes(s.date)||s.superOnly&&!bySlot.has(s.id))continue;
      const key=s.date+"|"+s.time;
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(s);times.add(s.time);
    }
    const title=week?days[0]+" — "+days[6]:cnDateLong(date);
    const move=(n,label)=>`<button class="btn small" onclick="App.switchCalendar('${mode}','${n?shiftDay(date,delta*n):plusDays(0)}')">${label}</button>`;
    setHeader("仓库日历","德国时间 · "+title,`<div class="signature-calendar-toolbar">${viewSwitch(mode)}
      <select class="select signature-calendar-warehouse" aria-label="筛选仓库" onchange="App.setFilter('warehouse',this.value)">${warehouseFilterOptions(wid)}</select>
      <div class="v25-mode">${move(-1,week?"上周":"前日")}${move(0,week?"本周":"今天")}${move(1,week?"下周":"次日")}</div>
      <input type="date" class="input" value="${date}" aria-label="日历日期" onchange="App.switchCalendar('${mode}',this.value)"></div>`);
    function cell(s){
      const count=used.get(s.id)||0,rows=bySlot.get(s.id)||[],left=s.capacity-count;
      const label=!s.active?"已停用":s.superOnly?"超级预约":left<0?"超额 "+(-left):left===0?"已满":"剩余 "+left;
      const cls=!s.active?"off":s.superOnly?"special":left<0?"over":left===0?"full":"free";
      const head=`<span class="v25-slot ${cls}"><span>${esc(warehouse(s.warehouse)?.name)}${rows.some(b=>b.super)&&!s.superOnly?" · 含超级预约":""}</span><strong>${count}/${s.capacity}</strong><span>${label}</span></span>`;
      return week?`<button class="v25-cell" value="${esc(s.id)}" onclick="App.showSlot(this.value)">${head}</button>`:
        `<section class="v25-daygroup">${head}${rows.length?timelineRows(rows,s):'<p class="sub">暂无预约货柜</p>'}</section>`;
    }
    const sorted=[...times].sort(),idx=buildCalendarIndex(wid);
    const body=week?`<div class="table-wrap v25-week signature-calendar-wrap"><table class="data-table"><thead><tr><th>时间</th>${days.map((d,i)=>`<th><button type="button" class="btn small ${d===plusDays(0)?"primary":""}" onclick="App.switchCalendar('day','${d}')">周${"一二三四五六日"[i]} · ${d.slice(5)}</button>${calendarCapacityMarkup(calendarCapacity(d,wid,idx))}</th>`).join("")}</tr></thead>
      <tbody>${sorted.map(t=>`<tr><th>${esc(t)}</th>${days.map(d=>`<td>${(groups.get(d+"|"+t)||[]).map(cell).join("")||'<span class="sub">未配置</span>'}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`:
      sorted.map(t=>`<div class="v25-time"><time>${esc(t)}</time><div>${groups.get(date+"|"+t).map(cell).join("")}</div></div>`).join("");
    $("#view").innerHTML=`<section class="panel"><div class="panel-head"><h2>${title}</h2><span class="sub">已占用 / 接柜数量 · ${week?"点击时段查看明细":"按预约时间排列"}</span></div>${sorted.length?body:'<div class="empty">本时段暂无配置或预约</div>'}</section>`;
    const wrap=$("#view .v25-week");
    if(wrap&&wrap.scrollWidth>wrap.clientWidth){
      const cell=wrap.querySelectorAll("thead th")[1+days.indexOf(date)];
      if(cell)wrap.scrollLeft=Math.max(0,cell.offsetLeft-wrap.clientWidth/2+cell.clientWidth/2);
    }
  }
  function showSlot(id){
    const s=slot(id);if(!s||!canAccessWarehouse(s.warehouse))return;
    session.focusDate=s.date;session.filters.calendarMonth=s.date.slice(0,7);
    openCalendarDayDrawer(s.date,warehouseBookings(s.date,session.filters.warehouse).filter(b=>b.slotId===id),{target:s});
  }
  function renderWarehouseCalendar(){
    const wid=session.filters.warehouse;
    if(wid!=="all"&&!canAccessWarehouse(wid))session.filters.warehouse="all";
    const selectedWid=session.filters.warehouse,calendarMonth=selectedCalendarMonth();
    if(session.focusDate?.slice(0,7)!==calendarMonth)session.focusDate=plusDays(0).startsWith(calendarMonth)?plusDays(0):calendarMonth+"-01";
    if(session.calendarMode&&session.calendarMode!=="month")return schedule(session.calendarMode,selectedWid,session.focusDate);
    setHeader("仓库日历","按月份查看历史及未来预约，点击日期查看货柜详情",
      `<div class="signature-calendar-toolbar">${viewSwitch("month")}<select class="select signature-calendar-warehouse" aria-label="筛选仓库" onchange="App.setFilter('warehouse',this.value)">${warehouseFilterOptions(selectedWid)}</select><div class="signature-calendar-month-controls" role="group" aria-label="切换日历月份"><button class="btn" type="button" onclick="App.changeCalendarMonth(-1)" aria-label="上一个月">上月</button><button class="btn" type="button" onclick="App.resetCalendarMonth()">本月</button><button class="btn" type="button" onclick="App.changeCalendarMonth(1)" aria-label="下一个月">下月</button></div><input class="input calendar-month-filter" type="month" aria-label="选择日历月份" value="${calendarMonth}" onchange="App.setCalendarMonth(this.value)"><button class="btn signature-calendar-export" type="button" onclick="App.exportMonth()">导出所选月份</button></div>`);
    const todayDate=plusDays(0),[y,month]=calendarMonth.split("-").map(Number),m=month-1;
    const first=new Date(Date.UTC(y,m,1,12)),offset=(first.getUTCDay()+6)%7,start=new Date(Date.UTC(y,m,1-offset,12)),days=[],calendarIndex=buildCalendarIndex(selectedWid);
    let monthPlanned=0,monthArrived=0,monthCompleted=0;
    for(let i=0;i<42;i++){
      const d=new Date(start);d.setUTCDate(start.getUTCDate()+i);
      const date=d.toISOString().slice(0,10),bs=calendarIndex.bookings.get(date)||[],hasSuper=bs.some(b=>b.super);
      const normal=bs.filter(b=>arrivalState(b)==="normal").length,abnormal=bs.filter(b=>arrivalState(b)==="abnormal").length;
      const unloading=bs.filter(b=>b.status==="unloading").length,completed=bs.filter(b=>["completed","departed"].includes(b.status)).length;
      const capacity=calendarCapacity(date,selectedWid,calendarIndex),inMonth=d.getUTCMonth()===m,isWeekend=i%7>=5;
      if(inMonth){monthPlanned+=bs.length;monthArrived+=bs.filter(b=>!!b.arrivedAt).length;monthCompleted+=completed}
      const metrics=calendarMetric("爽约",bs.filter(b=>b.status==="no_show").length,"is-abnormal")+calendarMetric("超时",bs.filter(b=>timeoutFor(b)).length,"is-abnormal")+calendarMetric("正常到仓",normal,"is-normal")+calendarMetric("异常到仓",abnormal,"is-abnormal")+calendarMetric("卸柜中",unloading,"is-unloading")+calendarMetric("已完成",completed,"is-completed");
      days.push(`<button type="button" class="calendar-day signature-calendar-day${inMonth?"":" is-outside"}${isWeekend?" is-weekend":""}${date===todayDate?" is-today":""}" aria-label="${date}，预约 ${bs.length} 柜${capacity?`，已用容量 ${capacity.used}/${capacity.total}，剩余 ${capacity.remaining}${capacity.used>capacity.total?`，超额 ${capacity.used-capacity.total}`:""}`:""}${hasSuper?"，含超级预约":""}" ${date===todayDate?'aria-current="date"':""} onclick="App.openDay('${date}')"><span class="signature-day-top"><span class="signature-day-number">${d.getUTCDate()}</span>${hasSuper?'<span class="signature-day-super">超级预约</span>':""}</span>${bs.length||capacity?`<span class="signature-day-main"><strong>${bs.length}</strong><span>预约货柜</span></span>`:""}${metrics?`<span class="signature-day-metrics">${metrics}</span>`:""}${calendarCapacityMarkup(capacity)}</button>`);
    }
    $("#view").innerHTML=`<section class="panel signature-calendar-panel"><div class="panel-head signature-calendar-panel-head"><div><h2>${y}年${month}月</h2><p>${selectedWid==="all"?"全部授权仓库":esc(warehouse(selectedWid)?.name||selectedWid)}</p></div><div class="signature-month-summary"><span>计划预约 <strong>${monthPlanned}</strong></span><span>已到仓 <strong>${monthArrived}</strong></span><span>已完成 <strong>${monthCompleted}</strong></span></div></div><div class="signature-calendar-legend"><span>正常到仓</span><span>异常到仓</span><span>已完成</span><span>容量已满</span><span>容量超额</span><span>超级预约</span></div>${session.role==="warehouse"&&!accessibleWarehouses().length?'<div class="panel-body"><div class="notice warn"><strong>尚未分配仓库</strong>请联系后台 IT 为当前账号开通仓库查看和处理权限。</div></div>':`<div class="calendar-wrap signature-calendar-wrap"><div class="calendar-head signature-calendar-weekdays"><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span></div><div class="calendar signature-calendar-grid">${days.join("")}</div></div>`}</section>`;
  }
  function openCalendarDayDrawer(date,rows,{focus=true,target=null}={}){
    const el=$("#drawer"),title=`${cnDateLong(date)}${target?" "+target.time+" · "+warehouse(target.warehouse)?.name:""} · 预约货柜`;
    if(el.classList.contains("is-hidden"))drawerReturnFocus=document.activeElement;
    el.dataset.calendarDate=date;el.dataset.targetSlot=target?.id||"";
    const normal=rows.filter(b=>arrivalState(b)==="normal").length,abnormal=rows.filter(b=>arrivalState(b)==="abnormal").length,completed=rows.filter(b=>["completed","departed"].includes(b.status)).length;
    el.innerHTML=`<aside class="drawer signature-calendar-drawer" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header class="drawer-head"><div><h2>${esc(title)}</h2><p>按预约时间顺序查看当日货柜及作业进度</p></div><button class="close icon-btn" type="button" aria-label="关闭日期详情" title="关闭" onclick="App.closeDrawer()">${uiIcon("close")}</button></header><div class="drawer-body"><div class="signature-calendar-detail-summary"><span>计划预约 <strong>${rows.length}</strong></span><span>正常到仓 <strong>${normal}</strong></span><span>异常到仓 <strong>${abnormal}</strong></span><span>已完成 <strong>${completed}</strong></span></div>${rows.length?warehouseTaskTable(rows):'<div class="empty"><strong>当天没有预约</strong>请切换日期查看。</div>'}</div><footer class="signature-calendar-drawer-foot"><button class="btn" type="button" onclick="App.exportDay('${date}')">导出当日明细</button><button class="btn" type="button" onclick="App.closeDrawer()">关闭</button></footer></aside>`;
    el.classList.remove("is-hidden");if(focus)focusDialog(el);
  }
  function refreshVisibleCalendarDay(bookingId){
    const el=$("#drawer"),date=el?.dataset.calendarDate;
    if(session.view!=="warehouse-calendar"||!date||el.classList.contains("is-hidden")||!el.querySelector(".signature-calendar-drawer"))return;
    const bodyScroll=el.querySelector(".drawer-body")?.scrollTop||0,tableScroll=el.querySelector(".drawer-body .table-wrap")?.scrollLeft||0;
    const target=el.dataset.targetSlot&&slot(el.dataset.targetSlot);openCalendarDayDrawer(date,warehouseBookings(date,session.filters.warehouse).filter(b=>!target||b.slotId===target.id),{focus:false,target});
    const body=el.querySelector(".drawer-body"),table=el.querySelector(".drawer-body .table-wrap");
    if(body)body.scrollTop=bodyScroll;
    if(table)table.scrollLeft=tableScroll;
    const selected=$(`.signature-calendar-day[aria-label^="${date}"]`);
    if(selected){selected.classList.add("is-selected");selected.setAttribute("aria-pressed","true")}
    const row=[...el.querySelectorAll("tr[data-booking-id]")].find(item=>item.dataset.bookingId===bookingId);
    if(!bookingId)return;
    (row?.querySelector(".row-actions .btn.primary")||row?.querySelector(".row-actions .btn:last-child")||el.querySelector(".drawer-head .close"))?.focus({preventScroll:true});
  }
  function renderAfterWarehouseWorkflow(bookingId){
    const main=$(".main"),mainScroll=main?.scrollTop||0,calendarScroll=$("#view .signature-calendar-wrap")?.scrollLeft||0,windowScroll=window.scrollY;
    render();
    if(main)main.scrollTop=mainScroll;
    const wrap=$("#view .signature-calendar-wrap");if(wrap)wrap.scrollLeft=calendarScroll;
    if(window.scrollY!==windowScroll)window.scrollTo({top:windowScroll,behavior:"auto"});
    refreshVisibleCalendarDay(bookingId);
  }
  function warehouseBookings(date,wid="all"){return data.bookings.filter(b=>["confirmed","arrived","unloading","completed","departed","no_show"].includes(b.status)&&isContainerVisible(container(b.containerId))&&slot(b.slotId)?.date===date&&canAccessWarehouse(container(b.containerId)?.warehouse)&&(wid==="all"||container(b.containerId)?.warehouse===wid))}
  function taskBaseRows(wid){return data.bookings.filter(b=>["confirmed","arrived","unloading","completed","departed","no_show"].includes(b.status)&&isContainerVisible(container(b.containerId))&&canAccessWarehouse(container(b.containerId)?.warehouse)&&(wid==="all"||container(b.containerId)?.warehouse===wid))}
  function taskMatchesFilters(b,f=session.filters,today=plusDays(0)){const c=container(b.containerId),s=slot(b.slotId);if(!c||!s)return false;const query=f.taskQuery.trim().toLowerCase();if(query&&!`${c.number} ${c.reference||""}`.toLowerCase().includes(query))return false;if(f.taskStatus==="timeout"?!timeoutFor(b):f.taskStatus==="overdue"?!isOverdueArrival(b):f.taskStatus!=="all"&&b.status!==f.taskStatus)return false;if(f.taskDateMode==="today"&&s.date!==today)return false;if(f.taskDateMode==="date"&&s.date!==f.taskDate)return false;if(f.taskDateMode==="focus"&&s.date!==today&&(s.date>today||b.status==="departed"||b.status==="no_show"&&f.taskStatus!=="no_show"))return false;return true}
  function filteredTaskRows(){const wid=session.filters.warehouse;return taskBaseRows(wid).filter(b=>taskMatchesFilters(b))}
  function showOverdueTasks(){session.filters.taskDateMode="all";session.filters.taskStatus="overdue";session.pages["warehouse-tasks"]=1;renderWarehouseTasks()}
  function clearTaskFilters(){Object.assign(session.filters,{taskDateMode:"focus",taskDate:plusDays(0),taskStatus:"all",taskQuery:""});session.pages["warehouse-tasks"]=1;renderWarehouseTasks()}
  function renderWarehouseTasks(){const f=session.filters,wid=f.warehouse;if(wid!=="all"&&!canAccessWarehouse(wid))f.warehouse="all";const selectedWid=f.warehouse,allRows=taskBaseRows(selectedWid),overdue=allRows.filter(b=>isOverdueArrival(b)).length,rows=allRows.filter(b=>taskMatchesFilters(b));setHeader("仓库作业清单",`${canOperateWarehouse()?"登记到仓、卸柜开始、完成卸货和司机离场":"仅供查看；现场处理按钮只对仓库角色开放"} · 当前筛选 ${rows.length} 条`,`<select class="select" aria-label="筛选仓库" onchange="App.setFilter('warehouse',this.value)">${warehouseFilterOptions(selectedWid)}</select><button class="btn" onclick="App.exportTasks()">导出筛选结果</button>`);$("#view").innerHTML=`<section class="panel"><div class="toolbar task-toolbar"><input class="input" aria-label="搜索柜号或参考号" placeholder="搜索柜号或参考号" value="${esc(f.taskQuery)}" onchange="App.setFilter('taskQuery',this.value)" onkeydown="if(event.key==='Enter') this.blur()"><select class="select" aria-label="筛选作业日期" onchange="App.setFilter('taskDateMode',this.value)"><option value="focus" ${f.taskDateMode==="focus"?"selected":""}>今天及历史未完成</option><option value="today" ${f.taskDateMode==="today"?"selected":""}>仅今天</option><option value="all" ${f.taskDateMode==="all"?"selected":""}>全部日期</option><option value="date" ${f.taskDateMode==="date"?"selected":""}>指定日期</option></select>${f.taskDateMode==="date"?`<input class="input" type="date" aria-label="指定作业日期" value="${esc(f.taskDate)}" onchange="App.setFilter('taskDate',this.value)">`:""}<select class="select" aria-label="筛选作业状态" onchange="App.setFilter('taskStatus',this.value)"><option value="all" ${f.taskStatus==="all"?"selected":""}>全部状态</option><option value="timeout" ${f.taskStatus==="timeout"?"selected":""}>作业超时</option><option value="overdue" ${f.taskStatus==="overdue"?"selected":""}>逾时未到仓</option>${["confirmed","arrived","unloading","completed","departed","no_show"].map(status=>`<option value="${status}" ${f.taskStatus===status?"selected":""}>${statusMap[status][0]}</option>`).join("")}</select><button class="btn small" onclick="App.clearTaskFilters()">恢复默认</button></div>${overdue?`<div class="task-overdue-notice"><span><strong>${overdue} 柜逾时未到仓</strong> · 预约时间超过 30 分钟仍未登记到仓，按德国时间判断；预约状态未改变。</span><button class="btn small" onclick="App.showOverdueTasks()">查看货柜</button></div>`:""}${warehouseTaskTable(rows,"warehouse-tasks")}</section>`}
  function warehouseActions(b,c,canOperate){
    return `<div class="row-actions">${canOperate&&b.status==="confirmed"?`<button class="btn small primary" onclick="App.openArrival('${b.id}')">登记到仓</button>`:""}${canOperate&&b.status==="arrived"?`<button class="btn small primary" onclick="App.openUnloadStart('${b.id}')">开始卸柜</button><button class="btn small danger" onclick="App.openCancelArrival('${b.id}')">取消到仓</button>`:""}${canOperate&&b.status==="unloading"?`<button class="btn small primary" onclick="App.openComplete('${b.id}')">完成卸货</button>`:""}${canOperate&&b.status==="completed"?`<button class="btn small primary" onclick="App.openDriverDeparture('${b.id}')">司机离场</button>`:""}<button class="btn small" onclick="App.openDetail('${c.id}','${b.id}')">详情</button></div>`;
  }
  function timelineRows(rows,s){
    const op=canOperateWarehouse();
    return [...rows].sort((a,b)=>container(a.containerId).number.localeCompare(container(b.containerId).number)).map(b=>{
      const c=container(b.containerId);
      return `<article class="v25-event" data-box="${esc(c.id)}" data-booking-id="${esc(b.id)}">
        <div><strong>${esc(c.number)}</strong>${copyIcon(c.number)}<span class="sub">${esc(c.customer)} · ${esc(customer(c.customer)?.name)}</span></div>
        <div>${esc(c.size)} 尺<span class="sub">SKU ${esc(c.sku)} / ${esc(c.pieces)} 件</span></div>
        <div data-field="arrivedAt">${arrivalBadge(b)}<span class="sub">${b.arrivedAt?esc(displayDateTime(b.arrivedAt)):"尚未到仓"}</span></div>
        <div data-field="state">${badge(b.status,b.super)}${delayTag(b)}</div>
        ${warehouseActions(b,c,op)}
        <details><summary>查看作业时长</summary>${durationPanel(b,s)}</details></article>`;
    }).join("");
  }
  function warehouseTaskTable(rows,pageKey=""){const ordered=[...rows].sort((a,b)=>{if(pageKey==="warehouse-tasks"){const today=plusDays(0),ad=slot(a.slotId)?.date||"",bd=slot(b.slotId)?.date||"",ag=ad===today?0:ad<today?1:2,bg=bd===today?0:bd<today?1:2;if(ag!==bg)return ag-bg;const ap=a.status==="departed"?1:0,bp=b.status==="departed"?1:0;if(ap!==bp)return ap-bp;if(ag===1&&ad!==bd)return bd.localeCompare(ad)}const left=slot(a.slotId),right=slot(b.slotId),byTime=`${left?.date||""} ${left?.time||""}`.localeCompare(`${right?.date||""} ${right?.time||""}`);return byTime||String(container(a.containerId)?.number||"").localeCompare(String(container(b.containerId)?.number||""))});const paged=pageKey?paginateRows(pageKey,ordered):{rows:ordered,footer:`<div class="pagination-bar"><span class="pagination-total">共 <strong>${ordered.length}</strong> 条</span></div>`};if(!ordered.length)return '<div class="empty"><strong>暂无仓库任务</strong>已通过的预约会显示在这里。</div>'+paged.footer;const canOperate=canOperateWarehouse();return `<div class="table-wrap"><table class="data-table"><thead><tr><th>预约时间</th><th>柜号</th><th>仓库 / 客户</th><th>到仓时间</th><th>卸柜开始</th><th>完成卸货</th><th>司机离场</th><th>作业时长</th><th>到仓判定</th><th>当前状态</th><th>操作</th></tr></thead><tbody>${paged.rows.map(b=>{const c=container(b.containerId),s=slot(b.slotId);return `<tr data-booking-id="${esc(b.id)}" data-box="${esc(c.id)}"><td>${cnDate(s.date)} ${s.time}${copyIcon(slotText(s))}</td><td><a href="#" onclick="App.openDetail('${c.id}','${b.id}');return false">${esc(c.number)}</a>${copyIcon(c.number)}<span class="sub">${c.size} 尺</span></td><td>${esc(warehouse(c.warehouse)?.name)}<span class="sub">${esc(c.customer)}</span></td><td data-field="arrivedAt">${esc(displayDateTime(b.arrivedAt))}</td><td data-field="unloadStartedAt">${esc(displayDateTime(b.unloadStartedAt))}</td><td data-field="completedAt">${esc(displayDateTime(b.completedAt))}</td><td data-field="driverDepartedAt">${esc(displayDateTime(b.driverDepartedAt))}</td><td><details><summary>${stageStats(b,s)[4]==="—"?"查看时长":stageStats(b,s)[4]}</summary>${durationPanel(b,s)}</details></td><td>${arrivalBadge(b)}</td><td data-field="state">${badge(b.status,b.super)}${delayTag(b)}</td><td>${warehouseActions(b,c,canOperate)}</td></tr>`}).join("")}</tbody></table></div>${paged.footer}`}
  function exportRows(rows,name){const header=["预约时间","柜号","客户代码","客户名称","仓库","到仓时间","卸柜开始时间","卸货完成时间","司机离场时间","到仓状态","到仓备注","卸柜开始备注","卸货完成备注","司机离场备注",...durationNames.map(n=>n+"(分钟)")],csv=[header,...rows.map(b=>{const c=container(b.containerId),s=slot(b.slotId),state=arrivalState(b);return [`${s?.date||""} ${s?.time||""}`,c?.number||"",c?.customer||"",customer(c?.customer)?.name||"",warehouse(c?.warehouse)?.name||"",b.arrivedAt?displayDateTime(b.arrivedAt):"",b.unloadStartedAt?displayDateTime(b.unloadStartedAt):"",b.completedAt?displayDateTime(b.completedAt):"",b.driverDepartedAt?displayDateTime(b.driverDepartedAt):"",state==="normal"?"正常到仓":state==="abnormal"?"异常到仓":"未到仓",b.arrivalNote||"",b.unloadStartNote||"",b.completionNote||"",b.departureNote||"",...Dispatch.duration(b,s).map(x=>x??"—")]})].map(row=>row.map(v=>`"${String(v).replaceAll('"','""')}"`).join(",")).join("\r\n");const blob=new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.click();URL.revokeObjectURL(a.href);toast("明细已导出，可直接用 Excel 打开")}
  function exportMonth(){const prefix=selectedCalendarMonth(),wid=session.filters.warehouse,rows=data.bookings.filter(b=>{const s=slot(b.slotId),c=container(b.containerId);return ["confirmed","arrived","unloading","completed","departed","no_show"].includes(b.status)&&isContainerVisible(c)&&canAccessWarehouse(c?.warehouse)&&s?.date.startsWith(prefix)&&(wid==="all"||c?.warehouse===wid)});exportRows(rows,`仓库预约明细-${prefix}.csv`)}
  function exportTasks(){exportRows(filteredTaskRows(),"仓库作业明细-筛选结果.csv")}
  function openDay(date){session.focusDate=date;const rows=warehouseBookings(date,session.filters.warehouse);$$(".signature-calendar-day.is-selected").forEach(day=>{day.classList.remove("is-selected");day.setAttribute("aria-pressed","false")});const selected=$(`.signature-calendar-day[aria-label^="${date}"]`);if(selected){selected.classList.add("is-selected");selected.setAttribute("aria-pressed","true")}openCalendarDayDrawer(date,rows)}
  function exportDay(date){exportRows(warehouseBookings(date,session.filters.warehouse),`预约明细-${date}.csv`)}

  function renderITDashboard(){renderOperationsCenter("it")}
  function logsTable(rows,pageKey=""){const paged=pageKey?paginateRows(pageKey,rows):{rows,footer:""};if(!rows.length)return '<div class="empty"><strong>暂无日志</strong>新的系统操作会显示在这里。</div>'+paged.footer;return `<div class="table-wrap"><table class="data-table"><thead><tr><th>时间</th><th>操作人</th><th>岗位</th><th>动作</th><th>详情</th></tr></thead><tbody>${paged.rows.map(l=>`<tr><td>${esc(l.time)}</td><td>${esc(l.user||"—")}</td><td>${esc(roles[l.role]?.label||l.role||"—")}</td><td><b>${esc(l.action)}</b></td><td>${esc(l.detail)}</td></tr>`).join("")}</tbody></table></div>${paged.footer}`}

  const auditTypeLabels={container:"货柜信息",booking:"预约处理",warehouse_workflow:"仓库作业",slot:"Slot 配置",customer:"客户资料",warehouse:"仓库资料",admin:"后台修正"};
  const auditTypeClasses={container:"audit-container",booking:"audit-booking",warehouse_workflow:"audit-workflow",slot:"audit-slot",customer:"audit-customer",warehouse:"audit-warehouse",admin:"audit-admin"};
  function auditStatusChange(row){if(!row.beforeStatus&&!row.afterStatus)return "—";if(row.beforeStatus&&row.afterStatus&&row.beforeStatus!==row.afterStatus)return `${statusMap[row.beforeStatus]?.[0]||row.beforeStatus} → ${statusMap[row.afterStatus]?.[0]||row.afterStatus}`;return statusMap[row.afterStatus||row.beforeStatus]?.[0]||row.afterStatus||row.beforeStatus}
  function auditTable(rows){if(!rows.length)return '<div class="empty"><strong>没有符合条件的预约日志</strong>可调整柜号、仓库、事件类型、操作人或时间范围后重试。</div>';return `<div class="table-wrap"><table class="data-table audit-table"><thead><tr><th>德国时间</th><th>柜号 / 参考号</th><th>仓库 / 客户</th><th>事件</th><th>状态变化</th><th>操作人</th><th>详情</th></tr></thead><tbody>${rows.map(row=>`<tr><td>${esc(displayDateTime(row.eventTime))}</td><td>${row.containerNumber?`<button class="link-button" onclick="App.openAuditTimeline('${esc(row.containerNumber)}')">${esc(row.containerNumber)}</button>`:"—"}<span class="sub">${esc(row.reference||row.bookingId||"")}</span></td><td>${esc(row.warehouseName||row.warehouseId||"—")}<span class="sub">${esc(row.customerCode||"")}${row.customerName?` · ${esc(row.customerName)}`:""}</span></td><td><span class="badge ${auditTypeClasses[row.eventType]||"neutral"}">${esc(auditTypeLabels[row.eventType]||row.eventType)}</span><span class="sub strong-sub">${esc(row.action)}</span></td><td>${esc(auditStatusChange(row))}<span class="sub">${row.appointmentDate?`${esc(row.appointmentDate)} ${esc(row.appointmentTime)}`:""}</span></td><td>${esc(row.operatorName||"系统")}<span class="sub">${esc(row.operatorAccount||"")}</span></td><td>${esc(row.detail||"—")}${row.reason?`<span class="sub">原因：${esc(row.reason)}</span>`:""}</td></tr>`).join("")}</tbody></table></div>`}
  function auditFilterOptions(){return Object.entries(auditTypeLabels).map(([value,label])=>`<option value="${value}" ${session.audit.filters.eventType===value?"selected":""}>${label}</option>`).join("")}
  function renderAuditLogs(){const audit=session.audit,f=audit.filters;setHeader("系统预约日志","所有角色均可查看；日志只追加不修改，并继续遵循账号现有仓库数据范围",`<button class="btn" onclick="App.resetAuditFilters()">重置筛选</button><button class="btn primary" onclick="App.applyAuditFilters()">查询日志</button>`);const warehouseRows=accessibleWarehouses().filter(item=>item.active||item.id===f.warehouseId);$("#view").innerHTML=`<section class="panel"><div class="panel-body"><div class="notice"><strong>完整预约流水</strong>可按柜号检索新增、预约、取消、超级预约、审核、到仓、卸柜、完成卸货及司机离场等节点。发布前已有数据会按系统现存处理记录只读补充。</div><div class="audit-filters"><div class="field"><label>柜号、参考号或预约编号</label><input id="audit-query" class="input" value="${esc(f.query)}" placeholder="输入完整柜号可查看全部时间线" onkeydown="if(event.key==='Enter') App.applyAuditFilters()"></div><div class="field"><label>仓库</label><select id="audit-warehouse" class="select"><option value="">全部授权仓库</option>${warehouseRows.map(item=>`<option value="${esc(item.id)}" ${f.warehouseId===item.id?"selected":""}>${esc(item.name)}</option>`).join("")}</select></div><div class="field"><label>事件类型</label><select id="audit-event-type" class="select"><option value="">全部事件</option>${auditFilterOptions()}</select></div><div class="field"><label>操作人</label><input id="audit-operator" class="input" value="${esc(f.operator)}" placeholder="姓名或账号"></div><div class="field"><label>操作日期从</label><input id="audit-from" class="input" type="date" value="${esc(f.from)}"></div><div class="field"><label>操作日期至</label><input id="audit-to" class="input" type="date" value="${esc(f.to)}"></div></div></div>${audit.loading?'<div class="skeleton-list" role="status" aria-label="正在读取日志"><div class="skeleton-line"></div><div class="skeleton-line"></div><div class="skeleton-line"></div></div>':auditTable(audit.rows)}${paginationBar("audit-logs",audit.total,audit.page,audit.pageSize)}</section>`}
  function auditQueryString(extra={}){const params=new URLSearchParams({page:String(extra.page||session.audit.page),pageSize:String(extra.pageSize||session.audit.pageSize)}),filters={...session.audit.filters,...extra};for(const key of ["query","warehouseId","eventType","operator","from","to","containerNumber"]){if(filters[key])params.set(key,filters[key])}return params.toString()}
  async function loadAuditLogs(){session.audit.loading=true;if(session.view==="audit-logs")renderAuditLogs();try{const payload=await api(`/api/audit-logs?${auditQueryString()}`);session.audit.rows=payload.rows||[];session.audit.total=Number(payload.total||0);session.audit.page=Number(payload.page||1);session.audit.pageSize=Number(payload.pageSize||20)}catch(error){toast(`日志读取失败：${error.message}`);session.audit.rows=[];session.audit.total=0}finally{session.audit.loading=false;if(session.view==="audit-logs")renderAuditLogs()}}
  function applyAuditFilters(){session.audit.filters={query:val("#audit-query"),warehouseId:val("#audit-warehouse"),eventType:val("#audit-event-type"),operator:val("#audit-operator"),from:val("#audit-from"),to:val("#audit-to")};if(session.audit.filters.from&&session.audit.filters.to&&session.audit.filters.from>session.audit.filters.to)return fieldError("#audit-to","结束日期不能早于开始日期");session.audit.page=1;loadAuditLogs()}
  function resetAuditFilters(){session.audit.filters={query:"",warehouseId:"",eventType:"",operator:"",from:"",to:""};session.audit.page=1;loadAuditLogs()}
  async function openAuditTimeline(containerNumber){try{const rows=[];
    let page=1,total=0;
    do{
      const payload=await api(`/api/audit-logs?${auditQueryString({query:"",warehouseId:"",eventType:"",operator:"",from:"",to:"",containerNumber,page,pageSize:200})}`);
      total=payload.total||0;
      if(!payload.rows?.length)break;
      rows.push(...payload.rows);page++;
    }while(rows.length<total);
    rows.sort((left,right)=>String(left.eventTime).localeCompare(String(right.eventTime)));const body=rows.length?`<div class="timeline-summary"><strong>${esc(containerNumber)}</strong><span>共 ${rows.length} 条流水，按时间从早到晚排列</span></div><div class="audit-timeline">${rows.map(row=>`<article class="audit-timeline-item"><time>${esc(displayDateTime(row.eventTime))}</time><div><h3>${esc(row.action)}</h3><p>${esc(row.warehouseName||row.warehouseId||"—")} · ${esc(row.operatorName||"系统")}${row.operatorAccount?`（${esc(row.operatorAccount)}）`:""}</p><p>${esc(row.detail||"")}${row.reason?` · 原因：${esc(row.reason)}`:""}</p>${row.beforeStatus||row.afterStatus?`<span class="badge info">${esc(auditStatusChange(row))}</span>`:""}</div></article>`).join("")}</div>`:'<div class="empty"><strong>暂无可用流水</strong>该货柜可能属于当前账号未授权的仓库。</div>';openReadOnlyDrawer(`${containerNumber} · 全流程时间线`,body)}catch(error){toast(`时间线读取失败：${error.message}`)}}
  function accountWarehouseSummary(a){
    if(accountRoles(a).includes("it"))return "全部仓库";
    const ids=AccountPolicy.warehouseIds(a);
    if(!ids.length)return '<span class="badge bad">未分配</span>';
    return ids.map(id=>esc(warehouse(id)?.name||id)).join("、");
  }
  function renderAccounts(){
    setHeader("账号管理","云端共享账号：角色与仓库范围分别配置",`<button class="btn primary" onclick="App.openAccount()">＋ 新增账号</button>`);
    $("#view").innerHTML=`<section class="panel"><div class="panel-body"><div class="notice warn"><strong>权限规则</strong>一个非 IT 账号可拥有多个角色和多个仓库；角色决定可执行的操作，仓库决定可访问的数据。后台 IT 单独选择并可访问全部仓库。</div></div><div class="table-wrap"><table class="data-table"><thead><tr><th>账号</th><th>姓名</th><th>角色</th><th>新增仓库</th><th>仓库权限</th><th>状态</th><th>最近登录（德国时间）</th><th>操作</th></tr></thead><tbody>${data.accounts.map(a=>`<tr><td><b>${esc(a.account)}</b></td><td>${esc(a.name)}</td><td>${esc(roleLabels(a))}</td><td>${accountRoles(a).includes("it")||a.canCreateWarehouse?'<span class="badge ok">允许</span>':'<span class="badge neutral">未开通</span>'}</td><td>${accountWarehouseSummary(a)}</td><td>${a.active?'<span class="badge ok">启用</span>':'<span class="badge neutral">停用</span>'}</td><td>${esc(displayDateTime(a.lastLogin))}</td><td><div class="row-actions"><button class="btn small" onclick="App.openAccount('${a.id}')">编辑 / 权限</button><button class="btn small ${a.active?"danger":""}" onclick="App.toggleAccount('${a.id}')">${a.active?"停用":"启用"}</button></div></td></tr>`).join("")}</tbody></table></div></section><section class="panel" style="margin-top:18px"><div class="panel-head"><h2>账号操作日志</h2></div>${logsTable(data.logs.filter(l=>/账号|登录|密码|权限/.test(l.action)).slice(0,20))}</section>`;
  }
  function openAccount(id=""){
    const a=data.accounts.find(x=>x.id===id)||{},selectedWarehouses=new Set(AccountPolicy.warehouseIds(a));
    const selectedRoles=new Set(id?accountRoles(a):["service"]);
    const roleChoices=Object.entries(roles).map(([role,meta])=>`<label class="permission-option"><input type="checkbox" name="account-role" value="${role}" ${selectedRoles.has(role)?"checked":""} onchange="App.accountRoleChanged(this.value)"><span><strong>${esc(meta.label)}</strong></span></label>`).join("");
    const warehouseChoices=data.warehouses.map(w=>`<label class="permission-option"><input type="checkbox" name="account-warehouse" value="${esc(w.id)}" ${selectedWarehouses.has(w.id)?"checked":""}><span><strong>${esc(w.name)}</strong><small>${esc(w.id)} · ${w.active?"启用":"已停用"}</small></span></label>`).join("")||'<div class="empty"><strong>尚无仓库</strong>请先在仓库管理中创建仓库。</div>';
    const body=`<div class="form-grid"><div class="field"><label>登录账号 *</label><input id="account-name" class="input" value="${esc(a.account||"")}" ${id?"disabled":""}></div><div class="field"><label>姓名 *</label><input id="account-user" class="input" value="${esc(a.name||"")}"></div><div class="field wide" id="account-role-permissions" tabindex="-1"><label>角色权限 *（可多选）</label><div class="permission-grid">${roleChoices}</div><span class="field-hint">后台 IT 需单独选择，不能与其他角色组合。</span></div><div class="field wide" id="account-warehouse-permissions" tabindex="-1"><label>仓库权限 *（可多选）</label><div class="permission-grid">${warehouseChoices}</div><span class="field-hint">所有非 IT 账号都必须选择至少一个仓库；所选角色的操作只在授权仓库内生效。</span></div><div class="field wide"><label class="permission-switch"><input id="account-can-create-warehouse" type="checkbox" ${selectedRoles.has("it")||a.canCreateWarehouse?"checked":""}><span><strong>允许新增仓库</strong><small>开通后，该账号可在仓库管理中创建新仓库。</small></span></label></div><div class="field wide"><label>${id?"新密码（留空则不修改）":"初始密码 *"}</label><input id="account-password" class="input" type="password" autocomplete="new-password" placeholder="至少 6 位"></div></div>`;
    openModal(id?"编辑账号与权限":"新增账号",body,`<button class="btn" onclick="App.closeModal()">取消</button><button class="btn primary" onclick="App.saveAccount('${id}')">保存账号</button>`,true);
    accountRoleChanged();
  }
  function accountRoleChanged(changed=""){
    const inputs=$$('input[name="account-role"]'),it=inputs.find(input=>input.value==="it");
    if(it?.checked&&changed==="it")inputs.forEach(input=>{if(input!==it)input.checked=false});
    else if(changed&&changed!=="it"&&it)it.checked=false;
    const selected=inputs.filter(input=>input.checked).map(input=>input.value),isAdmin=selected.includes("it");
    const warehouseBox=$("#account-warehouse-permissions"),createToggle=$("#account-can-create-warehouse");
    if(warehouseBox)warehouseBox.classList.toggle("permission-disabled",isAdmin);
    $$('input[name="account-warehouse"]').forEach(input=>input.disabled=isAdmin);
    if(createToggle){
      createToggle.disabled=isAdmin;
      if(isAdmin){createToggle.checked=true;createToggle.dataset.autoIt="true"}
      else if(createToggle.dataset.autoIt==="true"){createToggle.checked=false;delete createToggle.dataset.autoIt}
    }
  }
  async function saveAccount(id=""){
    const account=val("#account-name"),name=val("#account-user"),password=val("#account-password");
    const selectedRoles=$$('input[name="account-role"]:checked').map(input=>input.value);
    const warehouseIds=selectedRoles.includes("it")?[]:$$('input[name="account-warehouse"]:checked').map(input=>input.value);
    const invalid=AccountPolicy.validate(selectedRoles,warehouseIds);
    if(!account)return fieldError("#account-name","请填写登录账号");
    if(!/^[A-Za-z0-9._-]{3,50}$/.test(account))return fieldError("#account-name","账号限 3 至 50 位英文、数字、点、下划线或短横线");
    if(!name)return fieldError("#account-user","请填写姓名");
    if(invalid)return fieldError(invalid.includes("仓库")?"#account-warehouse-permissions":"#account-role-permissions",invalid);
    if(!id&&data.accounts.some(a=>a.account.toLowerCase()===account.toLowerCase()))return fieldError("#account-name","登录账号已存在");
    if(!id&&password.length<6)return fieldError("#account-password","初始密码至少 6 位");
    if(id&&password&&password.length<6)return fieldError("#account-password","新密码至少 6 位");
    const body=AccountPolicy.payload({account,name,selectedRoles,selectedWarehouses:warehouseIds,canCreateWarehouse:$("#account-can-create-warehouse")?.checked===true,password});
    const button=$(".modal-foot .btn.primary");if(button)button.disabled=true;
    try{
      await flushBusinessData();
      await api(id?`/api/accounts/${encodeURIComponent(id)}`:"/api/accounts",{method:id?"PATCH":"POST",body:JSON.stringify(body)});
      if(id===session.user?.id){
        try{localStorage.removeItem(cacheKey())}catch{}
        data=seed();
        const me=await api("/api/auth/me");session.user=me.user;session.role=me.user.role;session.view=defaultViewFor(me.user);
        await refreshState();
      }
      if(isIT())await refreshAccounts();else data.accounts=[];
      log(id?(password?"编辑账号、权限并重置密码":"编辑账号权限"):"新增账号",account);
      closeModal();toast("账号和仓库权限已保存，未修改的密码保持不变");renderShell();render();
    }catch(error){toast(error.message);if(button)button.disabled=false}
  }
  async function toggleAccount(id){const a=data.accounts.find(x=>x.id===id),targetActive=!a.active;if(a.id===session.user.id&&a.active){toast("不能停用当前登录账号");return}if(a.role==="it"&&a.active&&data.accounts.filter(x=>x.role==="it"&&x.active).length<=1){toast("系统必须至少保留一个启用的后台 IT 账号");return}try{await api(`/api/accounts/${encodeURIComponent(id)}`,{method:"PATCH",body:JSON.stringify({active:targetActive})});await refreshAccounts();log(targetActive?"启用账号":"停用账号",a.account);toast(targetActive?"账号已启用":"账号已停用");render()}catch(error){toast(error.message)}}

  function openAddContainer(){const body=`<div class="form-grid"><div class="field"><label>客户代码 *</label><select id="c-customer" class="select">${options(data.customers.filter(x=>x.active).map(x=>({value:x.code,label:`${x.code} · ${x.name}`})))}</select></div><div class="field"><label>仓库 *</label><select id="c-warehouse" class="select">${options(data.warehouses.filter(x=>x.active).map(x=>({value:x.id,label:x.name})))}</select></div><div class="field"><label>柜号 *</label><input id="c-number" class="input" placeholder="例如 MSCU-728194"></div><div class="field"><label>货柜尺寸 *</label><select id="c-size" class="select"><option value="20">20 尺</option><option value="40">40 尺</option><option value="45">45 尺</option></select></div><div class="field wide"><label>参考号 *</label><input id="c-ref" class="input" placeholder="客户参考号"></div><div class="field"><label>SKU 数量 *</label><input id="c-sku" class="input" type="number" min="1"></div><div class="field"><label>件数 *</label><input id="c-pieces" class="input" type="number" min="1"></div></div>`;openModal("新增货柜",body,`<button class="btn" onclick="App.closeModal()">取消</button><button id="container-submit" class="btn primary" onclick="App.addContainer()">保存货柜</button>`)}
  const normalizeContainerNumber=value=>String(value||"").trim().toUpperCase();
  const containerNumberExists=number=>data.containers.some(c=>!c.cancelled&&normalizeContainerNumber(c.number)===normalizeContainerNumber(number));
  function addContainer(){
    const number=normalizeContainerNumber(val("#c-number")),size=val("#c-size"),reference=val("#c-ref");
    const sku=Number(val("#c-sku")),pieces=Number(val("#c-pieces"));
    const customerCode=val("#c-customer"),warehouseCode=val("#c-warehouse");
    if(!customerCode||!customer(customerCode)?.active)return fieldError("#c-customer","请先选择启用的客户");
    if(!warehouseCode||!warehouse(warehouseCode)?.active)return fieldError("#c-warehouse","请先选择启用的仓库");
    if(!number)return fieldError("#c-number","请填写柜号");
    if(containerNumberExists(number))return fieldError("#c-number",`柜号 ${number} 已存在，不能重复创建`);
    if(!reference)return fieldError("#c-ref","请填写参考号");
    if(!Number.isInteger(sku)||sku<1)return fieldError("#c-sku","SKU 数量必须为大于 0 的整数");
    if(!Number.isInteger(pieces)||pieces<1)return fieldError("#c-pieces","件数必须为大于 0 的整数");
    const payload={number,size,reference,sku,pieces,customer:customerCode,warehouse:warehouseCode};
    return saveRecordEdit("/api/containers",{method:"POST",payload,collection:"containers",resultField:"container"},"货柜已保存并同步到云端");
  }
  function openEditContainer(id){if(session.role!=="service"&&session.role!=="it"){toast("只有客服可以修改货柜数量");return}const c=container(id);if(!c||c.cancelled)return toast("货柜不存在或已取消");const body=`<div class="notice"><strong>${esc(c.number)}</strong>创建后柜号、客户、仓库、尺寸和参考号不可修改，仅可调整 SKU 数量与件数。</div><div class="form-grid" style="margin-top:18px"><div class="field"><label>SKU 数量 *</label><input id="edit-container-sku" class="input" type="number" min="1" value="${c.sku}"></div><div class="field"><label>件数 *</label><input id="edit-container-pieces" class="input" type="number" min="1" value="${c.pieces}"></div></div>`;openModal("修改货柜数量",body,`<button class="btn" onclick="App.closeModal()">取消</button><button class="btn primary" onclick="App.saveContainerQuantity('${id}')">保存修改</button>`)}
  function saveContainerQuantity(id){
    if(!hasRole("service"))return toast("只有客服可以修改货柜数量");
    const current=container(id),sku=Number(val("#edit-container-sku")),pieces=Number(val("#edit-container-pieces"));
    if(!current||current.cancelled)return toast("货柜不存在或已作废");
    if(!Number.isSafeInteger(sku)||sku<1)return fieldError("#edit-container-sku","SKU 数量必须是大于 0 的整数");
    if(!Number.isSafeInteger(pieces)||pieces<1)return fieldError("#edit-container-pieces","件数必须是大于 0 的整数");
    const changes={};
    if(current.sku!==sku)changes.sku=sku;
    if(current.pieces!==pieces)changes.pieces=pieces;
    return saveRecordEdit(`/api/containers/${encodeURIComponent(id)}/quantity`,{payload:{changes},collection:"containers"},"货柜 SKU 数量和件数已更新");
  }
  function openMoveContainer(id){if(!hasRole("service"))return toast("只有客服可以切换未预约货柜的仓库");const c=container(id);if(!c||c.cancelled)return toast("货柜不存在或已作废");if(!canAccessWarehouse(c.warehouse))return toast("当前账号没有该货柜所属仓库的权限");if(bookingForContainer(id))return toast("该货柜已有有效预约，不能切换仓库");const targets=accessibleWarehouses().filter(w=>w.active&&w.id!==c.warehouse);if(!targets.length)return toast("当前账号没有其他可切换的启用仓库");const body=`<div class="notice"><strong>${esc(c.number)}</strong>仅修改该未预约货柜的所属仓库，客户、柜号、尺寸、参考号及数量保持不变。</div><div class="form-grid" style="margin-top:18px"><div class="field"><label>当前仓库</label><input class="input" value="${esc(warehouse(c.warehouse)?.name||c.warehouse)}" disabled></div><div class="field"><label>目标仓库 *</label><select id="move-container-warehouse" class="select">${options(targets.map(w=>({value:w.id,label:`${w.id} · ${w.name}`})))}</select></div></div>`;openModal("切换货柜仓库",body,`<button class="btn" onclick="App.closeModal()">取消</button><button id="move-container-submit" class="btn primary" onclick="App.moveContainerWarehouse('${id}')">确认切换</button>`)}
  async function moveContainerWarehouse(id){if(!hasRole("service"))return toast("只有客服可以切换未预约货柜的仓库");const c=container(id),targetWarehouse=val("#move-container-warehouse"),button=$("#move-container-submit");if(!c||c.cancelled)return toast("货柜不存在或已作废");if(bookingForContainer(id))return toast("该货柜已有有效预约，不能切换仓库");if(!targetWarehouse)return fieldError("#move-container-warehouse","请选择目标仓库");if(targetWarehouse===c.warehouse)return fieldError("#move-container-warehouse","目标仓库不能与当前仓库相同");const target=warehouse(targetWarehouse);if(!target?.active||!canAccessWarehouse(targetWarehouse))return fieldError("#move-container-warehouse","目标仓库未启用或当前账号没有权限");if(button){button.disabled=true;button.textContent="正在切换…"}try{await flushBusinessData();await api(`/api/containers/${encodeURIComponent(id)}/warehouse`,{method:"PATCH",body:JSON.stringify({warehouseId:targetWarehouse})});await refreshState();closeModal();toast(`货柜 ${c.number} 已切换至 ${target.name}`);render()}catch(error){toast(error.message);if(button){button.disabled=false;button.textContent="确认切换"}}}
  function cancelContainer(id){if(recordWritePending||stateDirty||stateWritePromise||syncBlockedByConflict)return toast("请先完成当前同步");if(session.role!=="service"&&session.role!=="it")return toast("只有客服可以作废未预约货柜");const c=container(id);if(!c||c.cancelled)return;if(bookingForContainer(id)){toast("该货柜已有有效预约，不能作废货柜；如需释放 Slot，请使用“取消预约”");return}if(!confirm(`这是“作废货柜”，不是“取消预约”。确认作废货柜 ${c.number} 吗？作废后货柜将不再显示；该柜号可用于重新创建新的货柜记录。`))return;c.cancelled=true;c.cancelledAt=nowText();c.cancelledBy=session.user.name;log("作废未预约货柜",c.number);return confirmSharedSave("未预约货柜已作废",false)}
  function openBooking(containerId){const c=container(containerId);if(!c||!isContainerVisible(c)){toast("货柜、客户或仓库不可用");return}if(bookingForContainer(containerId)){toast("该货柜已有有效预约");return}const initial=plusDays(1);session.bookingDraft={containerId,date:initial,slotId:null,month:initial.slice(0,7),sku:c.sku,pieces:c.pieces};renderBookingModal()}
  function bookingCalendarHtml(){const d=session.bookingDraft,c=container(d.containerId),[year,month]=d.month.split("-").map(Number),first=new Date(year,month-1,1,12),offset=(first.getDay()+6)%7,start=new Date(year,month-1,1-offset,12),today=plusDays(0),cells=[];for(let i=0;i<42;i++){const day=new Date(start);day.setDate(start.getDate()+i);const date=iso(day),outside=day.getMonth()!==month-1,past=date<today,info=dateInfo(date,c.warehouse),disabled=past||outside||info.state==="closed";cells.push(`<button type="button" class="booking-calendar-day ${outside?"outside":""} ${info.state} ${d.date===date?"selected":""}" ${disabled?"disabled":""} onclick="App.chooseBookingDate('${date}')"><strong>${day.getDate()}</strong><span>${outside?"":info.label}</span></button>`)}return `<div class="booking-calendar-head"><button type="button" onclick="App.changeBookingMonth(-1)" ${d.month<=today.slice(0,7)?"disabled":""} aria-label="上个月">‹</button><strong>${year}年${month}月</strong><button type="button" onclick="App.changeBookingMonth(1)" aria-label="下个月">›</button></div><div class="booking-calendar-week"><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span></div><div class="booking-calendar-grid">${cells.join("")}</div>`}
  function renderBookingModal(){const d=session.bookingDraft,c=container(d.containerId),ss=data.slots.filter(s=>s.warehouse===c.warehouse&&s.date===d.date&&s.active&&!s.superOnly).sort((a,b)=>a.time.localeCompare(b.time));const body=`<div class="notice"><strong>已有货柜：${esc(c.number)}</strong>柜号不可在预约时新增或修改 · ${esc(customer(c.customer)?.name)} · ${c.size} 尺 · ${esc(warehouse(c.warehouse)?.name)}</div>${recommendSlots(c)}<div class="form-grid booking-edit-grid" style="margin-top:18px"><div class="field"><label>SKU 数量 *</label><input id="booking-sku" class="input" type="number" min="1" value="${esc(d.sku)}" oninput="App.updateBookingQuantity('sku',this.value)"></div><div class="field"><label>件数 *</label><input id="booking-pieces" class="input" type="number" min="1" value="${esc(d.pieces)}" oninput="App.updateBookingQuantity('pieces',this.value)"></div></div><h3 class="section-title" style="margin-top:20px">1. 选择预约日期</h3><div class="booking-calendar">${bookingCalendarHtml()}</div><h3 class="section-title" style="margin-top:20px">2. 选择 Slot</h3><div class="slot-list" style="padding:0">${ss.length?ss.map(s=>{const decision=capacityDecision(c,s);return `<button class="slot-row ${d.slotId===s.id?"selected":""}" onclick="App.chooseBookingSlot('${s.id}')" style="text-align:left;${d.slotId===s.id?"box-shadow:0 0 0 2px var(--blue)":""}"><div class="slot-top"><strong>${s.time}</strong>${decision.ok?'<span class="badge ok">可预约</span>':'<span class="badge wait">已满 / 需审核</span>'}</div><div class="slot-meta">${bookingCount(s.id)} / ${s.capacity} 柜 · ${decision.reason}</div></button>`}).join(""):'<div class="empty"><strong>当日未开放</strong>请在日历中选择已配置的日期。</div>'}</div>`;openModal("为货柜发起预约",body,`<button class="btn" onclick="App.closeModal()">取消</button><button class="btn primary" ${d.slotId?"":"disabled"} onclick="App.submitBooking()">提交预约</button>`,true)}
  function updateBookingQuantity(key,value){if(session.bookingDraft&&["sku","pieces"].includes(key))session.bookingDraft[key]=value}
  function changeBookingMonth(delta){const d=session.bookingDraft,[year,month]=d.month.split("-").map(Number),next=new Date(year,month-1+delta,1,12),minMonth=plusDays(0).slice(0,7);d.month=`${next.getFullYear()}-${pad(next.getMonth()+1)}`;if(d.month<minMonth)d.month=minMonth;d.date="";d.slotId=null;renderBookingModal()}
  function chooseBookingDate(date){session.bookingDraft.date=date;session.bookingDraft.month=date.slice(0,7);session.bookingDraft.slotId=null;renderBookingModal()}function chooseBookingSlot(id){session.bookingDraft.slotId=id;renderBookingModal()}
  async function sendBooking(payload){
    return saveCloudRecord("/api/bookings/actions",{method:"POST",payload,collection:"bookingChanges"});
  }
  async function bookingAction(payload,message){
    if(recordWritePending)return;
    const modal=$("#modal"),form=$(".modal-body"),footer=$(".modal-foot");
    const wasOpen=modal&&!modal.classList.contains("is-hidden");
    const button=footer?.querySelector("button:focus")||footer?.querySelector(".primary");
    if(wasOpen){
      if(form)form.inert=true;
      if(footer)footer.inert=true;
      button?.classList.add("booking-submitting");
      button?.setAttribute("aria-busy","true");
    }
    try{
      const result=await sendBooking(payload);
      if(wasOpen)closeModal();
      renderShell();render();
      const b=result.changes.bookings[0];
      session.bookingFailures?.delete(b.containerId);
      toast(result.refreshFailed?"预约已保存，请刷新查看最新数据":typeof message==="function"?message(b):message);
    }catch(error){if(payload.action==="create")rememberFailure(payload.containerId,error.message||"提交未确认");toast(error.message||"云端未确认，请刷新核对","error")}
    finally{
      if(form)form.inert=false;
      if(footer)footer.inert=false;
      button?.removeAttribute("aria-busy");
      button?.classList.remove("booking-submitting");
    }
  }
  function submitBooking(){
    const d=session.bookingDraft,s=slot(d.slotId),c=container(d.containerId),sku=Number(d.sku),pieces=Number(d.pieces);
    if(!Number.isSafeInteger(sku)||sku<1)return fieldError("#booking-sku","SKU 数量必须是大于 0 的整数");
    if(!Number.isSafeInteger(pieces)||pieces<1)return fieldError("#booking-pieces","件数必须是大于 0 的整数");
    if(!c||!s||!s.active||s.superOnly)return toast("请选择有效的预约 Slot");
    if(bookingForContainer(c.id))return toast("该货柜已有有效预约");
    return bookingAction({action:"create",containerId:c.id,slotId:s.id,sku,pieces},
      b=>b.status==="confirmed"?"预约已自动通过":b.pendingReason+"，已提交运营审核");
  }

  function requireXlsx(){if(!window.XLSX)throw new Error("Excel 组件加载失败，请刷新页面后重试");return window.XLSX}
  function sheetText(value){if(value instanceof Date)return `${value.getFullYear()}-${pad(value.getMonth()+1)}-${pad(value.getDate())}`;return String(value??"").replace(/^\uFEFF/,"").trim()}
  function sheetDate(value){if(value instanceof Date)return `${value.getFullYear()}-${pad(value.getMonth()+1)}-${pad(value.getDate())}`;if(typeof value==="number"){const parsed=requireXlsx().SSF.parse_date_code(value);return parsed?`${parsed.y}-${pad(parsed.m)}-${pad(parsed.d)}`:""}const text=sheetText(value).replace(/[/.]/g,"-");const match=text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);return match?`${match[1]}-${pad(Number(match[2]))}-${pad(Number(match[3]))}`:text}
  function sheetTime(value){if(value instanceof Date)return `${pad(value.getHours())}:${pad(value.getMinutes())}`;if(typeof value==="number"){const total=Math.round((((value%1)+1)%1)*1440)%1440;return `${pad(Math.floor(total/60))}:${pad(total%60)}`}const text=sheetText(value),match=text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);return match?`${pad(Number(match[1]))}:${match[2]}`:text}
  function downloadXlsxTemplate(filename,sheetName,rows,widths){const XLSX=requireXlsx(),sheet=XLSX.utils.aoa_to_sheet(rows);sheet["!cols"]=widths.map(wch=>({wch}));const workbook=XLSX.utils.book_new();XLSX.utils.book_append_sheet(workbook,sheet,sheetName);XLSX.writeFile(workbook,filename,{bookType:"xlsx",compression:true})}
  async function readXlsxRows(file,expectedHeaders){if(!file?.name?.toLowerCase().endsWith(".xlsx"))throw new Error("只支持 .xlsx 格式的 Excel 文件");const XLSX=requireXlsx(),buffer=await file.arrayBuffer(),workbook=XLSX.read(buffer,{type:"array",cellDates:false}),sheetName=workbook.SheetNames[0];if(!sheetName)throw new Error("Excel 文件中没有工作表");const matrix=XLSX.utils.sheet_to_json(workbook.Sheets[sheetName],{header:1,raw:true,defval:"",blankrows:true,range:0});if(!matrix.length)throw new Error("Excel 文件中没有表头");const header=matrix[0].map(sheetText);if(header.length!==expectedHeaders.length||header.some((value,index)=>value!==expectedHeaders[index]))throw new Error(`第 1 行：表头必须为 ${expectedHeaders.join("、")}`);return matrix.slice(1).map((columns,index)=>({rowNumber:index+2,columns:expectedHeaders.map((_,columnIndex)=>columns[columnIndex]??"")})).filter(row=>row.columns.some(value=>sheetText(value)!==""))}
  function downloadBookingTemplate(){downloadXlsxTemplate("货柜批量预约模板.xlsx","批量预约",[["柜号","预约日期","预约时间"],["MSCU-123456",plusDays(1),"08:00"]],[20,16,14]);toast("XLSX 预约模板已下载")}
  function openBatchBooking(){session.batchBookingPreview=null;const body=`<div class="notice"><strong>整批校验、先预览再提交</strong>只填写系统中已有且未预约的柜号、预约日期和预约时间。任意一行错误时整批不会写入，并会显示具体报错行。</div><div class="form-grid" style="margin-top:18px"><div class="field wide"><label>上传批量预约 XLSX *</label><input id="booking-import-file" class="input" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></div></div><div class="notice warn" style="margin-top:14px"><strong>处理规则</strong>容量充足时自动通过；Slot、当日总量或客户限额已满时自动进入运营审核。预览结果以正式提交时的云端复核为准。</div>`;openModal("批量预约货柜",body,`<button class="btn" onclick="App.downloadBookingTemplate()">下载 XLSX 模板</button><button class="btn primary" onclick="App.importBookings()">校验并预览</button>`,true)}
  function parseCsvLine(line){const values=[];let value="",quoted=false;for(let i=0;i<line.length;i++){const char=line[i];if(char==='"'){if(quoted&&line[i+1]==='"'){value+='"';i++}else quoted=!quoted}else if(char===","&&!quoted){values.push(value.trim());value=""}else value+=char}values.push(value.trim());return values}
  function showBatchBookingErrors(errors,sourceRows=[]){
    const originals=new Map(sourceRows.map(x=>[x.rowNumber,x.columns]));
    session.batchErrorRows=errors.map(error=>{
      const match=error.match(/^第 (\d+) 行：(.*)$/s),n=Number(match?.[1]);
      const cells=originals.get(n)||["","",""];
      return [n||"",...cells.slice(0,3).map(x=>String(x??"").slice(0,32767)),match?.[2]||error];
    });
    const rows=session.batchErrorRows.map(row=>`<tr>${row.map(x=>`<td>${esc(x)||"—"}</td>`).join("")}</tr>`).join("");
    const body=`<div class="notice warn"><strong>本次批量预约已取消</strong>发现 ${errors.length} 项错误，整批未写入。请修正原表后重新上传。</div>
      <div class="table-wrap v23-errors"><table class="data-table"><thead><tr><th>原行号</th><th>柜号</th><th>日期原值</th><th>时间原值</th><th>错误原因</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="v23-note">日期和时间可能以 Excel 原始数值显示。错误明细仅供核对。</p>`;
    openModal("批量预约失败：请修正表格",body,`<button class="btn" onclick="App.closeModal()">关闭</button><button class="btn" onclick="App.downloadBookingErrors()">下载错误明细</button><button class="btn primary" onclick="App.openBatchBooking()">重新上传</button>`,true);
  }
  function downloadBookingErrors(){
    if(!hasRole("service")||!session.batchErrorRows?.length)return;
    downloadXlsxTemplate("批量预约错误明细.xlsx","错误明细",[["原行号","柜号","日期原值","时间原值","错误原因"],...session.batchErrorRows],[10,22,18,18,76]);
  }

  function openReview(id){const original=data.bookings.find(x=>x.id===id);if(!original||!hasRole("ops"))return toast("申请不可用");const b=asReview(original),c=container(b.containerId),s=slot(b.slotId);if(b.status!=="pending"||!s||!isContainerVisible(c)||!canAccessWarehouse(c.warehouse))return toast("申请已变更，请刷新");const body=`${b.changeRequest?`<p class="notice warn">改期申请 · ${esc(b.changeRequest.requestedBy)} · 原预约 ${esc(slotText(slot(original.slotId)))}，拒绝后保留原预约。改期原因 ${esc(b.changeRequest.moveReason||"未填写")}</p>`:""}<div class="detail-grid"><div class="detail"><span>柜号</span><strong>${esc(c.number)} · ${c.size} 尺</strong></div><div class="detail"><span>客户</span><strong>${esc(c.customer)}</strong></div><div class="detail"><span>申请仓库</span><strong>${esc(warehouse(c.warehouse)?.name)}</strong></div><div class="detail"><span>申请 Slot</span><strong>${cnDateLong(s.date)} ${s.time}</strong></div><div class="detail"><span>当前容量</span><strong>${bookingCount(s.id)} / ${s.capacity}</strong></div><div class="detail"><span>触发规则</span><strong>${esc(b.pendingReason||"Slot 已满")}</strong></div></div>${reviewForecast(original,c,s)}<div class="field" style="margin-top:18px"><label>审核意见（拒绝时必填）</label><textarea id="review-note" class="textarea" placeholder="填写处理说明"></textarea></div>`;if(b.changeRequest){const args=`'${id}','${original.slotId}','${b.changeRequest.id}'`;return openModal("审核改期",body,`<button class="btn danger" onclick="App.decideMove(${args},false)">拒绝改期</button><button class="btn primary" onclick="App.decideMove(${args},true)">通过改期</button>`)}openModal("审核预约",body,`<button class="btn danger" onclick="App.rejectBooking('${id}')">拒绝</button><button class="btn" onclick="App.openReschedule('${id}')">指定新日期</button><button class="btn primary" onclick="App.approveBooking('${id}')">通过</button>`)}
  function changeBooking(action,id,message,extra={}){
    const b=data.bookings.find(x=>x.id===id);
    if(!b)return toast("预约记录不存在，请刷新核对");
    return bookingAction({action,bookingId:id,previousSlotId:b.slotId,...extra},message);
  }
  function approveBooking(id){return changeBooking("approve",id,"预约已通过",{note:val("#review-note")})}
  function rejectBooking(id){
    const note=val("#review-note");
    if(!note)return fieldError("#review-note","请填写拒绝原因");
    return changeBooking("reject",id,"预约已拒绝，可重新预约",{note});
  }
  function openReschedule(id){const b=data.bookings.find(x=>x.id===id),c=container(b.containerId),ss=data.slots.filter(s=>s.warehouse===c.warehouse&&s.active&&!s.superOnly&&s.date>=plusDays(0));const body=`<div class="notice warn"><strong>临时占用</strong>指定后将保留该 Slot，直到客服接受或拒绝。</div><div class="form-grid" style="margin-top:18px"><div class="field wide"><label>新日期与 Slot *</label><select id="new-slot" class="select">${ss.map(s=>`<option value="${s.id}">${cnDateLong(s.date)} ${s.time} · ${remaining(s)>0?`剩余 ${remaining(s)}`:"已满"}</option>`).join("")}</select></div><div class="field wide"><label>调整原因（选填）</label><textarea id="new-note" class="textarea" placeholder="例如：原时段已满，建议调整至新时段"></textarea></div></div>`;openModal("指定新日期",body,`<button class="btn" onclick="App.closeModal()">取消</button><button class="btn primary" onclick="App.submitReschedule('${id}')">发送客服确认</button>`)}
  function submitReschedule(id){
    const note=val("#new-note"),slotId=val("#new-slot");
    if(!slotId)return fieldError("#new-slot","请选择已开放的普通 Slot");

    return changeBooking("reschedule",id,"已发送客服确认并临时占用 Slot",{slotId,note});
  }
  function acceptReschedule(id){return changeBooking("accept",id,"已接受新日期")}
  function rejectReschedule(id){if(!confirm("拒绝后将释放当前 Slot，本次预约结束，需要重新预约。确认拒绝吗？"))return;return changeBooking("decline",id,"已拒绝新日期，可重新预约")}
  function cancelBooking(id){const b=data.bookings.find(x=>x.id===id);if(!b)return toast("预约记录不存在，请刷新页面后重试");const c=container(b.containerId);if(!c)return toast("预约对应的货柜不存在，请联系后台 IT");if(!confirm(`确认取消货柜 ${c.number} 的预约吗？取消后会立即释放 Slot，货柜恢复为“待预约”，如需更换日期需重新预约。`))return;return changeBooking("cancel",id,"预约已取消，Slot 已释放，货柜已恢复为待预约")}

  function openAddSlot(){const selected=session.filters.warehouse!=="all"?warehouse(session.filters.warehouse):null,wh=selected?.active?selected:data.warehouses.find(x=>x.active);if(!wh){toast("请先创建并启用仓库");go("warehouses");return}const initial=plusDays(1);session.slotRows=[{time:"08:00",capacity:5},{time:"10:00",capacity:5}];session.slotMeta={wh:wh.id,dates:[initial],calendarMonth:initial.slice(0,7),total:20,cust:"",custMax:""};renderSlotModal()}
  function slotCalendarHtml(){const m=session.slotMeta,parts=m.calendarMonth.split("-").map(Number),year=parts[0],month=parts[1],first=new Date(year,month-1,1,12),offset=(first.getDay()+6)%7,start=new Date(year,month-1,1-offset,12),today=plusDays(0),cells=[];for(let i=0;i<42;i++){const d=new Date(start);d.setDate(start.getDate()+i);const date=iso(d),outside=d.getMonth()!==month-1,selected=m.dates.includes(date),past=date<today;cells.push(`<button type="button" class="slot-calendar-day ${outside?"outside":""} ${selected?"selected":""}" ${past?"disabled":""} onclick="App.toggleSlotDate('${date}')" aria-pressed="${selected}">${d.getDate()}</button>`)}return `<div class="slot-calendar-head"><button type="button" onclick="App.changeSlotMonth(-1)" aria-label="上个月">‹</button><strong>${year}年${month}月</strong><button type="button" onclick="App.changeSlotMonth(1)" aria-label="下个月">›</button></div><div class="slot-calendar-week"><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span></div><div class="slot-calendar-grid">${cells.join("")}</div>`}
  function renderSlotModal(){const m=session.slotMeta||{},dateChips=(m.dates||[]).map((d,i)=>`<span class="date-chip">${cnDateLong(d)}<button type="button" onclick="App.removeSlotDate(${i})" aria-label="移除 ${d}">×</button></span>`).join(""),rows=session.slotRows.map((r,i)=>`<div class="batch-slot-row"><div class="field"><label>时间点 ${i+1}</label><input class="input slot-time" type="time" value="${r.time}" onchange="App.updateSlotRow(${i},'time',this.value)"></div><div class="field"><label>可预约柜数</label><input class="input slot-cap" type="number" min="1" value="${r.capacity}" onchange="App.updateSlotRow(${i},'capacity',this.value)"></div><button class="icon-btn remove-row" onclick="App.removeSlotRow(${i})" aria-label="删除">×</button></div>`).join("");const body=`<div class="notice warn"><strong>整日覆盖规则</strong>所选日期已有配置但没有任何预约记录时，新配置将覆盖当天全部时间点、日总量和客户限制；只要当天已有预约记录就会整批报错且不写入。</div><div class="form-grid" style="margin-top:18px"><div class="field"><label>仓库 *</label><select id="slot-wh" class="select">${options(data.warehouses.filter(x=>x.active).map(x=>({value:x.id,label:x.name})),m.wh)}</select></div><div class="field wide"><label>日期（可多选）*</label>${weeklyPicker(m)}<div id="slot-calendar" class="multi-date-picker"><div class="selected-count">已选择 <strong>${m.dates.length}</strong> 个日期</div>${slotCalendarHtml()}</div><div class="date-chips">${dateChips||'<span class="muted-text">请直接在日历中选择日期</span>'}</div><small>点击日期选中或取消；切换月份可跨月选择。</small></div><div class="field"><label>每日总预约量 *</label><input id="slot-total" class="input" type="number" min="1" value="${m.total||20}"></div><div class="field"><label>指定客户（可选）</label><select id="slot-customer" class="select"><option value="" ${m.cust?"":"selected"}>不单独配置</option>${options(data.customers.filter(x=>x.active).map(x=>({value:x.code,label:`${x.code} · ${x.name}`})),m.cust)}</select></div><div class="field"><label>该客户每日上限（可选）</label><input id="slot-customer-max" class="input" type="number" min="1" value="${esc(m.custMax||"")}" placeholder="选择客户后填写"></div></div><div class="batch-head"><h3 class="section-title">时间点与容量</h3><button class="btn small" onclick="App.addSlotRow()">＋ 添加时间点</button></div><div id="slot-rows" class="batch-list">${rows}</div>`;openModal("批量配置 Slot",body,`<button class="btn" onclick="App.closeModal()">取消</button><button class="btn primary" onclick="App.addSlots()">保存 / 覆盖配置</button>`,true)}
  function captureSlotMeta(){if(!$("#slot-wh"))return;session.slotMeta={wh:val("#slot-wh"),dates:session.slotMeta?.dates||[],calendarMonth:session.slotMeta?.calendarMonth||plusDays(1).slice(0,7),total:Number(val("#slot-total")),cust:val("#slot-customer"),custMax:val("#slot-customer-max")};$$('.slot-time').forEach((e,i)=>session.slotRows[i].time=e.value);$$('.slot-cap').forEach((e,i)=>session.slotRows[i].capacity=Number(e.value))}
  function toggleSlotDate(date){captureSlotMeta();const dates=session.slotMeta.dates,index=dates.indexOf(date);index>=0?dates.splice(index,1):dates.push(date);dates.sort();renderSlotModal()}
  function changeSlotMonth(delta){captureSlotMeta();const [y,m]=session.slotMeta.calendarMonth.split("-").map(Number),d=new Date(y,m-1+delta,1,12);session.slotMeta.calendarMonth=`${d.getFullYear()}-${pad(d.getMonth()+1)}`;renderSlotModal()}
  function removeSlotDate(i){captureSlotMeta();session.slotMeta.dates.splice(i,1);renderSlotModal()}
  function updateSlotRow(i,key,value){session.slotRows[i][key]=key==="capacity"?Number(value):value}function addSlotRow(){captureSlotMeta();session.slotRows.push({time:"14:00",capacity:5});renderSlotModal()}function removeSlotRow(i){if(session.slotRows.length===1){toast("至少保留一个时间点");return}captureSlotMeta();session.slotRows.splice(i,1);renderSlotModal()}
  function addSlots(){if(recordWritePending||stateDirty||stateWritePromise||syncBlockedByConflict)return toast("请先完成当前同步");captureSlotMeta();const {wh,dates,total,cust}=session.slotMeta,custMax=Number(session.slotMeta.custMax),rows=session.slotRows.map(r=>({time:r.time,capacity:Number(r.capacity)}));if(!dates.length)return fieldError("#slot-calendar","请至少在日历中选择一个日期");if(total<1)return fieldError("#slot-total","每日总预约量至少为 1");if(cust&&custMax<1)return fieldError("#slot-customer-max","选择客户后必须填写每日上限");if(rows.some(r=>!r.time||r.capacity<1)){toast("请完整填写每个时间点及容量");return}if(new Set(rows.map(r=>r.time)).size!==rows.length){toast("批量配置中不能有重复时间点");return}const sum=rows.reduce((n,r)=>n+r.capacity,0);if(sum>total)return fieldError("#slot-total",`时间点容量合计 ${sum}，不能超过每日总预约量 ${total}`);const existingDates=dates.filter(date=>slotDayRows(wh,date).length),locked=reservedDays(wh),blockedDates=existingDates.filter(date=>locked.has(date));if(blockedDates.length)return fieldError("#slot-calendar",`以下日期已有预约记录，不能覆盖配置：${blockedDates.map(cnDateLong).join("、")}`);const overwritten=existingDates.length;dates.forEach(date=>{const existingIds=new Set(slotDayRows(wh,date).map(s=>s.id));if(existingIds.size)data.slots=data.slots.filter(s=>!existingIds.has(s.id));const prefix=`${wh}|${date}|`;Object.keys(data.dailyLimits).filter(key=>key.startsWith(prefix)).forEach(key=>delete data.dailyLimits[key]);rows.forEach(r=>data.slots.push({id:uid("S"),warehouse:wh,date,time:r.time,capacity:r.capacity,active:true}));data.dailyCaps[dailyKey(wh,date)]=total;if(cust)data.dailyLimits[limitKey(wh,date,cust)]=custMax});log("多日配置 Slot",`${wh} · ${dates.length} 天 · 覆盖 ${overwritten} 天 · 每天 ${rows.length} 个时间点 · 日总量 ${total}${cust?` · ${cust} 上限 ${custMax}`:""}`);return confirmSharedSave(`已保存 ${dates.length} 个日期${overwritten?`，覆盖 ${overwritten} 个原配置`:""}`)}

  function openSuperBooking(){session.superSelected=null;const body=`<div class="notice warn"><strong>超级权限</strong>可在任何日期和时间直接预约，不受 Slot、日总量与客户限额约束。</div><div class="form-grid" style="margin-top:18px"><div class="field wide search-wrap"><label>选择或检索货柜 *</label><div class="combo-input"><input id="super-search" class="input" placeholder="点击选择，或输入客户代码、客户名称、柜号、参考号" onfocus="App.openSuperList()" oninput="App.searchSuper(this.value)" autocomplete="off" role="combobox" aria-controls="super-results" aria-expanded="false"><button type="button" class="combo-toggle" onclick="App.toggleSuperList(event)" aria-label="展开货柜列表">⌄</button></div><input id="super-container" type="hidden"><div id="super-results" class="search-results" role="listbox"></div><div id="super-selected" class="selected-item is-hidden"></div></div><div class="field"><label>预约日期 *</label><input id="super-date" class="input" type="date" value="${plusDays(0)}"></div><div class="field"><label>预约时间 *</label><input id="super-time" class="input" type="time" value="18:00"></div><div class="field wide"><label>超级预约原因 *</label><textarea id="super-reason" class="textarea" placeholder="必须填写高权限操作原因"></textarea></div></div>`;openModal("创建超级预约",body,`<button class="btn" onclick="App.closeModal()">取消</button><button class="btn primary" onclick="App.createSuperBooking()">确认预约</button>`,true)}
  function openSuperList(){searchSuper($("#super-search")?.value||"")}
  function toggleSuperList(event){event?.stopPropagation();const box=$("#super-results");if(box?.classList.contains("open")){box.classList.remove("open");$("#super-search")?.setAttribute("aria-expanded","false")}else openSuperList()}
  function searchSuper(q){const box=$("#super-results");if(!box)return;const term=q.trim().toLowerCase(),available=data.containers.filter(c=>isContainerVisible(c)&&!bookingForContainer(c.id)&&(!term||`${c.customer} ${customer(c.customer)?.name} ${c.number} ${c.reference}`.toLowerCase().includes(term))).slice(0,10);box.innerHTML=available.length?available.map(c=>`<button type="button" role="option" onclick="App.selectSuper('${c.id}')"><strong>${esc(c.number)} · ${c.size} 尺</strong><span>${esc(c.customer)} · ${esc(customer(c.customer)?.name)} · ${esc(warehouse(c.warehouse)?.name)} · ${esc(c.reference)}</span></button>`).join(""):'<div class="search-empty">没有匹配的可预约货柜</div>';box.classList.add("open");$("#super-search")?.setAttribute("aria-expanded","true")}
  function selectSuper(id){const c=container(id);session.superSelected=id;$("#super-container").value=id;$("#super-search").value=`${c.number} · ${c.customer}`;$("#super-results").classList.remove("open");$("#super-search").setAttribute("aria-expanded","false");const picked=$("#super-selected");picked.innerHTML=`已选择 <strong>${esc(c.number)}</strong> · ${c.size} 尺 · ${esc(warehouse(c.warehouse)?.name)} <button onclick="App.clearSuper()">清除</button>`;picked.classList.remove("is-hidden");clearError("#super-search")}
  function clearSuper(){session.superSelected=null;$("#super-container").value="";$("#super-search").value="";$("#super-selected").classList.add("is-hidden");$("#super-results").classList.remove("open");$("#super-search").setAttribute("aria-expanded","false")}
  function createSuperBooking(){const containerId=val("#super-container"),reason=val("#super-reason"),date=val("#super-date"),time=val("#super-time");if(!containerId)return fieldError("#super-search","请先检索并选择一个货柜");if(!date)return fieldError("#super-date","请选择预约日期");if(!time)return fieldError("#super-time","请选择预约时间");if(!reason)return fieldError("#super-reason","请填写超级预约原因");return bookingAction({action:"super",containerId,date,time,note:reason},"超级预约已创建并同步仓库日历")}

  const workflowActions={arrived:{title:"登记到仓",expected:"confirmed",timeField:"arrivedAt",input:"workflow-time",noteField:"arrivalNote",previous:null,endpoint:"arrived",hint:"同日且不晚于预约时间 30 分钟为正常；跨日或超过 30 分钟为异常到仓。"},unloading:{title:"开始卸柜",expected:"arrived",timeField:"unloadStartedAt",input:"workflow-time",noteField:"unloadStartNote",previous:"arrivedAt",endpoint:"unload-started",hint:"卸柜开始时间不能早于到仓时间。"},completed:{title:"完成卸货",expected:"unloading",timeField:"completedAt",input:"workflow-time",noteField:"completionNote",previous:"unloadStartedAt",endpoint:"completed",hint:"卸货完成时间不能早于卸柜开始时间。"},departed:{title:"司机离场",expected:"completed",timeField:"driverDepartedAt",input:"workflow-time",noteField:"departureNote",previous:"completedAt",endpoint:"departed",hint:"司机离场时间不能早于卸货完成时间。"}};
  function openWorkflowAction(id,key){if(!canOperateWarehouse())return toast("只有仓库角色可以执行仓库作业处理");const config=workflowActions[key],b=data.bookings.find(x=>x.id===id);if(!config||!b)return toast("预约记录不存在");const c=container(b.containerId),s=slot(b.slotId);if(!c||!canAccessWarehouse(c.warehouse))return toast("当前账号没有该仓库的查看和处理权限");if(b.status!==config.expected)return toast("请按照到仓、卸柜开始、完成卸货、司机离场的顺序操作");const previous=config.previous?`<div class="detail"><span>上一步时间</span><strong>${esc(displayDateTime(b[config.previous]))}</strong></div>`:"";const body=`<div class="notice"><strong>${esc(config.title)}</strong>${esc(config.hint)}</div><div class="detail-grid" style="margin-top:18px"><div class="detail"><span>柜号</span><strong>${esc(c.number)}</strong></div><div class="detail"><span>仓库</span><strong>${esc(warehouse(c.warehouse)?.name)}</strong></div><div class="detail"><span>预约时间</span><strong>${esc(s?`${s.date} ${s.time}`:"—")}</strong></div>${previous}</div><div class="field" style="margin-top:18px"><label>${esc(config.title)}日期和时间 *</label><input id="workflow-time" class="input" type="datetime-local" value="${localDateTimeValue()}"></div><div class="field" style="margin-top:18px"><label>备注（可选）</label><textarea id="workflow-note" class="textarea" maxlength="500" placeholder="可填写现场情况，最多 500 字"></textarea></div>`;openModal(config.title,body,`<button class="btn" onclick="App.closeModal()">取消</button><button class="btn primary" onclick="App.submitWorkflowAction('${id}','${key}')">确认${esc(config.title)}</button>`) }
  async function submitWorkflowAction(id,key){if(!canOperateWarehouse())return toast("只有仓库角色可以执行仓库作业处理");const config=workflowActions[key],b=data.bookings.find(x=>x.id===id),recordedAt=val("#workflow-time"),parsed=parseRecordedDateTime(recordedAt);if(!config||!b)return toast("预约记录不存在");if(!parsed)return fieldError("#workflow-time",`请选择有效的${config.title}日期和时间`);if(config.previous){const previous=parseRecordedDateTime(b[config.previous]);if(!previous)return fieldError("#workflow-time","上一步作业时间不存在，请先完成上一步操作");if(parsed.sortValue<previous.sortValue)return fieldError("#workflow-time",`${config.title}时间不能早于上一步作业时间`)}const button=$(".modal-foot .btn.primary");if(button){button.disabled=true;button.textContent="正在保存…"}try{await api(`/api/warehouse/bookings/${encodeURIComponent(id)}/${config.endpoint}`,{method:"PATCH",body:JSON.stringify({recordedAt,note:val("#workflow-note")})});await refreshState();closeModal();toast(`${config.title}时间已记录`);render()}catch(error){toast(error.message);if(button){button.disabled=false;button.textContent=`确认${config.title}`}}}
  function openArrival(id){openWorkflowAction(id,"arrived")}
  function markArrived(id){return submitWorkflowAction(id,"arrived")}
  function openUnloadStart(id){openWorkflowAction(id,"unloading")}
  function markUnloadStarted(id){return submitWorkflowAction(id,"unloading")}
  function openComplete(id){openWorkflowAction(id,"completed")}
  function markCompleted(id){return submitWorkflowAction(id,"completed")}
  function openDriverDeparture(id){openWorkflowAction(id,"departed")}
  function markDriverDeparted(id){return submitWorkflowAction(id,"departed")}
  function openDetail(containerId,bookingId){drawerReturnFocus=document.activeElement;const c=container(containerId),b=[...data.bookings].reverse().find(x=>x.containerId===containerId&&(!bookingId||x.id===bookingId)),s=b?slot(b.slotId):null,el=$("#drawer");if(!c||!canAccessWarehouse(c.warehouse))return toast("当前账号没有该仓库的查看权限");el.innerHTML=`<aside class="drawer" role="dialog" aria-modal="true"><header class="drawer-head"><div><h2>${esc(c.number)}${copyIcon(c.number)}</h2><span>${c.size} 尺 · ${esc(customer(c.customer)?.name)}</span></div><button class="close icon-btn" type="button" aria-label="关闭详情" title="关闭" onclick="App.closeDrawer()">${uiIcon("close")}</button></header><div class="drawer-body"><div class="detail-grid"><div class="detail"><span>仓库</span><strong>${esc(warehouse(c.warehouse)?.name)}${copyIcon(warehouse(c.warehouse)?.name)}</strong></div><div class="detail"><span>客户代码</span><strong>${esc(c.customer)}${copyIcon(c.customer)}</strong></div><div class="detail"><span>参考号</span><strong>${esc(c.reference)}${copyIcon(c.reference)}</strong></div><div class="detail"><span>SKU / 件数</span><strong>${c.sku} / ${c.pieces}</strong></div><div class="detail"><span>预约状态</span><strong>${b?badge(b.status,b.super):"待预约"}</strong></div><div class="detail"><span>预约编号</span><strong>${esc(b?.id||"—")}${copyIcon(b?.id)}</strong></div><div class="detail"><span>预约时间</span><strong>${copyIcon(s&&slotText(s))}${s?`${cnDateLong(s.date)} ${s.time}`:"—"}</strong></div><div class="detail"><span>到仓时间</span><strong>${esc(displayDateTime(b?.arrivedAt))}<span class="sub">${esc(b?.arrivedBy||"")}${b?.arrivalNote?` · ${esc(b.arrivalNote)}`:""}</span></strong></div><div class="detail"><span>到仓状态</span><strong>${b?arrivalBadge(b):"—"}</strong></div><div class="detail"><span>卸柜开始</span><strong>${esc(displayDateTime(b?.unloadStartedAt))}<span class="sub">${esc(b?.unloadStartedBy||"")}${b?.unloadStartNote?` · ${esc(b.unloadStartNote)}`:""}</span></strong></div><div class="detail"><span>完成卸货</span><strong>${esc(displayDateTime(b?.completedAt))}<span class="sub">${esc(b?.completedBy||"")}${b?.completionNote?` · ${esc(b.completionNote)}`:""}</span></strong></div><div class="detail"><span>司机离场</span><strong>${esc(displayDateTime(b?.driverDepartedAt))}<span class="sub">${esc(b?.driverDepartedBy||"")}${b?.departureNote?` · ${esc(b.departureNote)}`:""}</span></strong></div></div>${b?.changeRequest?`<div class="notice warn">改期待审 · ${esc(slotText(slot(b.changeRequest.slotId)))}，原预约仍有效</div>`:""}${b?.reviewNote?`<div class="notice warn" style="margin-top:16px"><strong>处理意见</strong>${esc(b.reviewNote)}</div>`:""}${durationPanel(b,s)}${b?.status==="no_show"?trackPanel(Dispatch.tracks(data.bookings.filter(x=>x.containerId===c.id&&canAccessWarehouse(slot(x.slotId)?.warehouse)),new Map(data.slots.map(x=>[x.id,x]))).get(b.id),b):""}${changesPanel(c)}<section class="history"><h3 class="section-title">处理记录</h3>${b?.history?.length?b.history.map(h=>`<div class="history-item"><b>${esc(h.title)}</b><p>${esc(h.time)} · ${esc(h.note)}</p></div>`).join(""):'<div class="empty">暂无处理记录</div>'}</section></div></aside>`;el.classList.remove("is-hidden");focusDialog(el)}
  function downloadTemplate(){downloadXlsxTemplate("货柜批量导入模板.xlsx","批量导入货柜",[["仓库代码","柜号","货柜尺寸","参考号","SKU数量","件数","客户代码"],["WH01","MSCU-123456",40,"REF-001",20,500,"ALP-001"]],[14,20,12,18,12,12,16]);toast("XLSX 货柜模板已下载")}
  function openImport(){const body=`<div class="notice"><strong>Excel 导入</strong>请使用 XLSX 模板。必填：仓库代码、柜号、货柜尺寸、参考号、SKU数量、件数、客户代码。任意一行错误时整批不会录入。</div><div class="form-grid" style="margin-top:18px"><div class="field wide"><label>上传填写后的 XLSX *</label><input id="import-file" class="input" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></div></div>`;openModal("批量导入货柜",body,`<button class="btn" onclick="App.downloadTemplate()">下载 XLSX 模板</button><button class="btn primary" onclick="App.importContainersXlsx()">开始导入</button>`)}
  async function importContainersXlsx(){if(recordWritePending||stateDirty||stateWritePromise||syncBlockedByConflict)return toast("请先完成当前同步");const file=$("#import-file")?.files[0];if(!file)return fieldError("#import-file","请先选择 XLSX 文件");let sheetRows;try{sheetRows=await readXlsxRows(file,["仓库代码","柜号","货柜尺寸","参考号","SKU数量","件数","客户代码"])}catch(error){const body=`<div class="notice warn"><strong>本次导入已取消</strong>${esc(error.message||"Excel 文件读取失败")}</div>`;openModal("导入失败：请修正文件",body,`<button class="btn primary" onclick="App.closeModal()">知道了</button>`);return}if(!sheetRows.length){toast("文件中没有可导入数据");return}const rows=[],errors=[],existingNumbers=new Set(data.containers.filter(c=>!c.cancelled).map(c=>normalizeContainerNumber(c.number))),fileNumbers=new Map();sheetRows.forEach(({rowNumber,columns})=>{const [rawWh,rawNumber,rawSize,rawReference,rawSku,rawPieces,rawCust]=columns,wh=sheetText(rawWh),number=normalizeContainerNumber(sheetText(rawNumber)),size=sheetText(rawSize),reference=sheetText(rawReference),sku=Number(sheetText(rawSku)),pieces=Number(sheetText(rawPieces)),cust=sheetText(rawCust),rowErrors=[];if(!number)rowErrors.push("柜号不能为空");else if(existingNumbers.has(number))rowErrors.push(`柜号 ${number} 已存在于系统`);else if(fileNumbers.has(number))rowErrors.push(`柜号 ${number} 与第 ${fileNumbers.get(number)} 行重复`);else fileNumbers.set(number,rowNumber);const whRecord=warehouse(wh);if(!whRecord)rowErrors.push(`仓库代码 ${wh||"（空）"} 不存在`);else if(!whRecord.active)rowErrors.push(`仓库代码 ${wh} 已停用`);const customerRecord=customer(cust);if(!customerRecord)rowErrors.push(`客户代码 ${cust||"（空）"} 不存在`);else if(!customerRecord.active)rowErrors.push(`客户代码 ${cust} 已停用`);if(!["20","40","45"].includes(size))rowErrors.push("货柜尺寸只能是 20、40 或 45");if(!reference)rowErrors.push("参考号不能为空");if(!Number.isInteger(sku)||sku<1)rowErrors.push("SKU 数量必须是大于 0 的整数");if(!Number.isInteger(pieces)||pieces<1)rowErrors.push("件数必须是大于 0 的整数");if(rowErrors.length)errors.push(`第 ${rowNumber} 行：${rowErrors.join("；")}`);else rows.push({id:uid("C"),createdAt:nowText(),number,size,reference,sku,pieces,customer:cust,warehouse:wh})});if(errors.length){log("批量导入失败",`${errors.length} 行数据有误，未写入任何货柜`);save();const body=`<div class="notice warn"><strong>本次导入已取消</strong>发现 ${errors.length} 行错误。为避免部分数据写入，文件内所有货柜均未录入。</div><div class="import-errors" style="margin-top:16px;max-height:360px;overflow:auto">${errors.map(message=>`<p style="margin:0 0 10px">${esc(message)}</p>`).join("")}</div>`;openModal("导入失败：请修正文件",body,`<button class="btn primary" onclick="App.closeModal()">知道了</button>`);return}if(recordWritePending||stateDirty||stateWritePromise||syncBlockedByConflict)return toast("请先完成当前同步");data.containers.push(...rows);log("批量导入",`成功 ${rows.length}，失败 0`);return confirmSharedSave(`导入完成：成功录入 ${rows.length} 个货柜`)}
  function registerWebMCP(){const ctx=document.modelContext;if(!ctx?.registerTool)return;const controller=new AbortController(),tools=[{name:"list_available_slots",title:"查询可预约 Slot",description:"查询指定仓库和日期的预约时间、容量及剩余数量。",inputSchema:{type:"object",properties:{warehouseId:{type:"string"},date:{type:"string"}},required:["warehouseId","date"],additionalProperties:false},annotations:{readOnlyHint:true,untrustedContentHint:false},execute:({warehouseId,date})=>data.slots.filter(s=>s.warehouse===warehouseId&&s.date===date&&s.active&&!s.superOnly).map(s=>({id:s.id,time:s.time,capacity:s.capacity,remaining:remaining(s),dailyRemaining:dailyCap(warehouseId,date)-dailyCount(warehouseId,date),status:remaining(s)>0?"available":"full"}))},{name:"create_container_booking",title:"创建货柜预约",description:"为未预约货柜创建预约；满足 Slot、日总量和客户限额时自动通过，否则进入运营审核。",inputSchema:{type:"object",properties:{containerId:{type:"string"},slotId:{type:"string"}},required:["containerId","slotId"],additionalProperties:false},annotations:{readOnlyHint:false,untrustedContentHint:false},execute:async({containerId,slotId})=>{
      const result=await sendBooking({action:"create",containerId,slotId});
      const b=result.changes.bookings[0];render();
      return {id:b.id,status:b.status,reason:b.history[0].note};
    }}];tools.forEach(t=>Promise.resolve(ctx.registerTool(t,{signal:controller.signal})).catch(()=>{}))}
  accountWarehouseSummary=function(a){const ids=a.warehouseIds||[];if(accountRoles(a).includes("it"))return "全部仓库";if(!ids.length)return '<span class="badge bad">未分配</span>';return ids.map(id=>esc(warehouse(id)?.name||id)).join("、")};
  renderAccounts=function(){const paged=paginateRows("accounts",data.accounts);setHeader("账号管理","角色权限和仓库范围分别设置，可同时选择多个角色与多个仓库",`<button class="btn primary" onclick="App.openAccount()">＋ 新增账号</button>`);$("#view").innerHTML=`<section class="panel"><div class="panel-body"><div class="notice warn"><strong>权限规则</strong>角色权限统一作用于所选仓库；客服、运营、仓库角色可多选。新增仓库权限单独设置。后台 IT 默认拥有全部系统和仓库作业权限。</div></div><div class="table-wrap"><table class="data-table"><thead><tr><th>账号</th><th>姓名</th><th>角色权限</th><th>新增仓库</th><th>仓库范围</th><th>状态</th><th>最近登录（德国时间）</th><th>操作</th></tr></thead><tbody>${paged.rows.map(a=>`<tr><td><b>${esc(a.account)}</b></td><td>${esc(a.name)}</td><td>${esc(roleLabels(a))}</td><td>${accountRoles(a).includes("it")||a.canCreateWarehouse?'<span class="badge ok">允许</span>':'<span class="badge neutral">未开通</span>'}</td><td>${accountWarehouseSummary(a)}</td><td>${a.active?'<span class="badge ok">启用</span>':'<span class="badge neutral">停用</span>'}</td><td>${esc(displayDateTime(a.lastLogin))}</td><td><div class="row-actions"><button class="btn small" onclick="App.openAccount('${a.id}')">编辑 / 权限</button><button class="btn small ${a.active?"danger":""}" onclick="App.toggleAccount('${a.id}')">${a.active?"停用":"启用"}</button></div></td></tr>`).join("")}</tbody></table></div>${paged.footer}</section><section class="panel" style="margin-top:18px"><div class="panel-head"><h2>账号操作日志</h2></div>${logsTable(data.logs.filter(l=>/账号|登录|密码|权限/.test(l.action)).slice(0,20))}</section>`};
  openAccount=function(id=""){const a=data.accounts.find(x=>x.id===id)||{},selectedWarehouses=new Set(a.warehouseIds||[]),selectedRoles=new Set(accountRoles(a).length?accountRoles(a):["service"]),roleChoices=[["service","客服权限","货柜、客户及预约处理"],["ops","运营权限","审核、Slot 配置和超级预约"],["warehouse","仓库权限","仓库日历及现场作业处理"],["it","后台 IT","全部系统权限及账号管理"]].map(([value,label,hint])=>`<label class="permission-option"><input type="checkbox" name="account-role" value="${value}" ${selectedRoles.has(value)?"checked":""} onchange="App.accountRoleChanged(this)"><span><strong>${label}</strong><small>${hint}</small></span></label>`).join(""),warehouseChoices=data.warehouses.map(w=>`<label class="permission-option"><input type="checkbox" name="account-warehouse" value="${esc(w.id)}" ${selectedWarehouses.has(w.id)?"checked":""}><span><strong>${esc(w.name)}</strong><small>${esc(w.id)} · ${w.active?"启用":"已停用"}</small></span></label>`).join("")||'<div class="empty"><strong>尚无仓库</strong>请先在仓库管理中创建仓库。</div>';const body=`<div class="form-grid"><div class="field"><label>登录账号 *</label><input id="account-name" class="input" value="${esc(a.account||"")}" ${id?"disabled":""}></div><div class="field"><label>姓名 *</label><input id="account-user" class="input" value="${esc(a.name||"")}"></div><div class="field wide" id="account-role-permissions"><label>角色权限（可多选）*</label><div class="permission-grid">${roleChoices}</div></div><div class="field"><label>${id?"新密码（留空则不修改）":"初始密码 *"}</label><input id="account-password" class="input" type="password" autocomplete="new-password" placeholder="至少 6 位"></div><div class="field"><label class="permission-switch"><input id="account-can-create-warehouse" type="checkbox" ${accountRoles(a).includes("it")||a.canCreateWarehouse?"checked":""}><span><strong>允许新增仓库</strong><small>独立权限，可创建仓库主数据。</small></span></label></div><div class="field wide" id="account-warehouse-permissions"><label>仓库范围（可多选）*</label><div class="permission-grid">${warehouseChoices}</div><span class="field-hint">货柜、预约、Slot、日历和作业记录仅展示所选仓库；客户基础资料保持共享。</span></div></div>`;openModal(id?"编辑账号与权限":"新增账号",body,`<button class="btn" onclick="App.closeModal()">取消</button><button class="btn primary" onclick="App.saveAccount('${id}')">保存账号</button>`,true);accountRoleChanged()};
  accountRoleChanged=function(changed){const roleInputs=$$('input[name="account-role"]'),itInput=roleInputs.find(input=>input.value==="it"),businessInputs=roleInputs.filter(input=>input.value!=="it");if(changed?.value==="it"&&changed.checked)businessInputs.forEach(input=>input.checked=false);else if(changed&&changed.value!=="it"&&changed.checked&&itInput)itInput.checked=false;const itSelected=itInput?.checked===true,warehouseBox=$("#account-warehouse-permissions"),createToggle=$("#account-can-create-warehouse");if(warehouseBox)warehouseBox.classList.toggle("permission-disabled",itSelected);$$('input[name="account-warehouse"]').forEach(input=>input.disabled=itSelected);if(createToggle){createToggle.disabled=itSelected;if(itSelected)createToggle.checked=true}};
  saveAccount=async function(id=""){const account=val("#account-name"),name=val("#account-user"),selectedRoles=$$('input[name="account-role"]:checked').map(input=>input.value),isItAccount=selectedRoles.includes("it"),rolesToSave=isItAccount?["it"]:selectedRoles.filter(role=>role!=="it"),role=rolesToSave[0]||"",password=val("#account-password"),canCreateWarehouse=isItAccount||$("#account-can-create-warehouse")?.checked===true,warehouseIds=isItAccount?[]:$$('input[name="account-warehouse"]:checked').map(input=>input.value);if(!account)return fieldError("#account-name","请填写登录账号");if(!/^[A-Za-z0-9._-]{3,50}$/.test(account))return fieldError("#account-name","账号限 3 至 50 位英文、数字、点、下划线或短横线");if(!name)return fieldError("#account-user","请填写姓名");if(!rolesToSave.length)return fieldError("#account-role-permissions","请至少选择一个角色权限");if(!isItAccount&&!warehouseIds.length)return fieldError("#account-warehouse-permissions","非 IT 账号必须至少分配一个仓库");if(!id&&data.accounts.some(a=>a.account.toLowerCase()===account.toLowerCase()))return fieldError("#account-name","登录账号已存在");if(!id&&password.length<6)return fieldError("#account-password","初始密码至少 6 位");if(id&&password&&password.length<6)return fieldError("#account-password","新密码至少 6 位");try{await api(id?`/api/accounts/${encodeURIComponent(id)}`:"/api/accounts",{method:id?"PATCH":"POST",body:JSON.stringify({account,name,role,roles:rolesToSave,canCreateWarehouse,warehouseIds,...(password?{password}:{})})});await refreshAccounts();log(id?(password?"编辑账号、权限并重置密码":"编辑账号权限"):"新增账号",account);save();closeModal();toast("账号角色和仓库范围已保存，未修改的密码保持不变");render()}catch(error){toast(error.message)}};
  toggleAccount=async function(id){const a=data.accounts.find(x=>x.id===id),targetActive=!a.active;if(a.id===session.user.id&&a.active)return toast("不能停用当前登录账号");if(accountRoles(a).includes("it")&&a.active&&data.accounts.filter(x=>accountRoles(x).includes("it")&&x.active).length<=1)return toast("系统必须至少保留一个启用的后台 IT 账号");try{await api(`/api/accounts/${encodeURIComponent(id)}`,{method:"PATCH",body:JSON.stringify({active:targetActive})});await refreshAccounts();log(targetActive?"启用账号":"停用账号",a.account);save();toast(targetActive?"账号已启用":"账号已停用");render()}catch(error){toast(error.message)}};
  openSlotDay=function(wid,date){const slots=slotDayRows(wid,date),used=dailyCount(wid,date),cap=dailyCap(wid,date),rem=cap-used,limitPrefix=`${wid}|${date}|`,limits=Object.entries(data.dailyLimits).filter(([key])=>key.startsWith(limitPrefix)).map(([key,value])=>{const code=key.slice(limitPrefix.length);return `${esc(code)} · ${esc(customer(code)?.name||"未知客户")}：${value} 柜`}),canEdit=hasRole("ops"),body=`<div class="detail-grid"><div class="detail"><span>仓库</span><strong>${esc(warehouse(wid)?.name)}</strong></div><div class="detail"><span>配置日期</span><strong>${cnDateLong(date)}</strong></div><div class="detail"><span>当日总量</span><strong>${cap} 柜</strong></div><div class="detail"><span>已占用 / 剩余</span><strong>${used} / ${rem>=0?rem:`超额 ${Math.abs(rem)}`}</strong></div><div class="detail"><span>客户单日限制</span><strong>${limits.length?limits.join("；"):"使用客户默认上限"}</strong></div><div class="detail"><span>配置规则</span><strong>时间点只读；可按时间点调整接柜数量。当天有预约时不能停用。</strong></div></div><div class="table-wrap" style="margin-top:18px"><table class="data-table"><thead><tr><th>时间点（只读）</th><th>接柜数量</th><th>已占用</th><th>剩余 / 超额</th><th>状态</th>${canEdit?"<th>操作</th>":""}</tr></thead><tbody>${slots.map(s=>{const slotUsed=bookingCount(s.id),slotRem=remaining(s),actions=canEdit?`<td><div class="row-actions"><button class="btn small" onclick="App.openSlotQuantity('${s.id}')">修改数量</button><button class="btn small ${s.active?"danger":"primary"}" onclick="App.toggleSlotActive('${s.id}')">${s.active?"停用":"启用"}</button></div></td>`:"";return `<tr><td><b>${s.time}</b></td><td>${s.capacity}</td><td>${slotUsed}</td><td>${slotRem>=0?`剩余 ${slotRem}`:`超额 ${Math.abs(slotRem)}`}</td><td>${slotBadge(s)}</td>${actions}</tr>`}).join("")}</tbody></table></div>`;openModal(`${cnDateLong(date)} · Slot 详情`,body,`<button class="btn" onclick="App.closeModal()">关闭</button>`,true)};
  openWorkflowAction=function(id,key){if(!canOperateWarehouse())return toast("当前账号没有仓库操作权限");const config=workflowActions[key],b=data.bookings.find(x=>x.id===id);if(!config||!b)return toast("预约记录不存在");const c=container(b.containerId),s=slot(b.slotId);if(!c||!canAccessWarehouse(c.warehouse))return toast("当前账号没有该仓库的查看和处理权限");if(b.status!==config.expected)return toast("请按照到仓、卸柜开始、完成卸货、司机离场的顺序操作");const previous=config.previous?`<div class="detail"><span>上一步时间</span><strong>${esc(displayDateTime(b[config.previous]))}</strong></div>`:"",noteField=key==="completed"?`<div class="field" style="margin-top:18px"><label>备注（可选）</label><textarea id="workflow-note" class="textarea" maxlength="500" placeholder="可填写卸货完成情况，最多 500 字"></textarea></div>`:"",body=`<div class="notice"><strong>${esc(config.title)}</strong>${esc(config.hint)}</div><div class="detail-grid" style="margin-top:18px"><div class="detail"><span>柜号</span><strong>${esc(c.number)}</strong></div><div class="detail"><span>仓库</span><strong>${esc(warehouse(c.warehouse)?.name)}</strong></div><div class="detail"><span>预约时间</span><strong>${esc(s?`${s.date} ${s.time}`:"—")}</strong></div>${previous}</div><div class="field" style="margin-top:18px"><label>${esc(config.title)}日期和时间 *</label><input id="workflow-time" class="input" type="datetime-local" value="${localDateTimeValue()}"></div>${noteField}${key==="arrived"?arrivalForm():""}`;openModal(config.title,body,`<button type="button" class="btn" onclick="App.closeModal()">取消</button><button type="button" id="workflow-submit" class="btn primary">确认${esc(config.title)}</button>`);if(key==="arrived"){
      const input=$("#workflow-time"),update=()=>updateArrivalForm(s,input.value);
      input.addEventListener("input",update);input.addEventListener("change",update);update()
    }const submitButton=$("#workflow-submit");submitButton?.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();submitWorkflowAction(id,key)})};
  submitWorkflowAction=async function(id,key){if(!canOperateWarehouse())return toast("当前账号没有仓库操作权限");const config=workflowActions[key],b=data.bookings.find(x=>x.id===id),recordedAt=val("#workflow-time"),parsed=parseRecordedDateTime(recordedAt);if(!config||!b)return toast("预约记录不存在");if(!parsed)return fieldError("#workflow-time",`请选择有效的${config.title}日期和时间`);if(config.previous){const previous=parseRecordedDateTime(b[config.previous]);if(!previous)return fieldError("#workflow-time","上一步作业时间不存在，请先完成上一步操作");if(parsed.sortValue<previous.sortValue)return fieldError("#workflow-time",`${config.title}时间不能早于上一步作业时间`)}const button=$(".modal-foot .btn.primary");if(button){button.disabled=true;button.textContent="正在保存…"}try{const requestBody={recordedAt};if(key==="completed")requestBody.note=val("#workflow-note");await api(`/api/warehouse/bookings/${encodeURIComponent(id)}/${config.endpoint}`,{method:"PATCH",body:JSON.stringify(requestBody)});await refreshState();closeModal();toast(`${config.title}时间已记录`);render()}catch(error){toast(error.message);if(button){button.disabled=false;button.textContent=`确认${config.title}`}}};

  function showWorkflowError(message){let box=$("#workflow-error");if(!box){box=document.createElement("div");box.id="workflow-error";box.className="notice warn";box.style.marginTop="16px";$(".modal-body")?.appendChild(box)}box.textContent=message;toast(message)}
  submitWorkflowAction=async function(id,key){
    if(recordWritePending)return;
    if(!canOperateWarehouse())return showWorkflowError("当前账号没有仓库操作权限");
    const config=workflowActions[key],booking=data.bookings.find(row=>row.id===id);
    const recordedAt=val("#workflow-time"),parsed=parseRecordedDateTime(recordedAt);
    if(!config||!booking)return showWorkflowError("预约记录不存在，请刷新页面后重试");
    if(!parsed)return fieldError("#workflow-time",`请选择有效的${config.title}日期和时间`);
    if(config.previous){
      const previous=parseRecordedDateTime(booking[config.previous]);
      if(!previous)return fieldError("#workflow-time","上一步作业时间不存在，请先完成上一步操作");
      if(parsed.sortValue<previous.sortValue)return fieldError("#workflow-time",`${config.title}时间不能早于上一步作业时间`);
    }
    $("#workflow-error")?.remove();
    const button=$("#workflow-submit"),form=$(".modal-body"),controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),20000);
    if(button){button.disabled=true;button.textContent="正在提交到云端…"}
    if(form)form.inert=true;
    try{
      const payload={recordedAt};
      if(key==="arrived"&&$("#abnormal-reason")&&!$("#abnormal-reason").hidden){
        payload.arrivalReason=val("#arrival-reason");payload.arrivalComment=val("#arrival-comment");
      }
      if(key==="completed")payload.note=val("#workflow-note");
      const result=await saveCloudRecord(`/api/warehouse/bookings/${encodeURIComponent(id)}/${config.endpoint}`,{payload,collection:"bookings",resultField:"booking",signal:controller.signal});
      closeModal();
      renderAfterWarehouseWorkflow(id);
      toast(result.refreshFailed?"作业已记录，请刷新数据查看最新状态":result.alreadyRecorded?`${config.title}已经登记，页面已同步`:`${config.title}时间已记录`);
    }catch(error){
      const message=error?.name==="AbortError"?"保存超时，请先刷新数据核对结果；重复提交不会重复登记":`保存失败：${error.message||"云端服务暂时不可用"}`;
      showWorkflowError(message);
      if(button){button.disabled=false;button.textContent=`重新确认${config.title}`}
    }finally{
      clearTimeout(timeout);
      if(form)form.inert=false;
    }
  };

  function openCancelArrival(id){if(!canOperateWarehouse())return toast("当前账号没有仓库操作权限");const b=data.bookings.find(item=>item.id===id),c=b?container(b.containerId):null;if(!b||!c)return toast("预约记录不存在");if(b.status!=="arrived"||b.unloadStartedAt)return toast("只有已到仓且尚未开始卸柜的货柜可以取消到仓");const body=`<div class="notice warn"><strong>确认取消到仓？</strong>货柜 ${esc(c.number)} 将从“已到仓”退回“已预约”，到仓时间和到仓判定会被清除，但原预约和 Slot 保持不变。</div>`;openModal("取消到仓",body,`<button class="btn" onclick="App.closeModal()">返回</button><button id="cancel-arrival-submit" class="btn danger" onclick="App.cancelArrival('${id}')">确认取消到仓</button>`) }
  async function cancelArrival(id){
    if(recordWritePending)return;
    const button=$("#cancel-arrival-submit");
    if(button){button.disabled=true;button.textContent="正在提交…"}
    try{
      const result=await saveCloudRecord(`/api/warehouse/bookings/${encodeURIComponent(id)}/cancel-arrival`,{collection:"bookings",resultField:"booking"});
      closeModal();
      renderAfterWarehouseWorkflow(id);
      toast(result.refreshFailed?"云端已取消到仓，请刷新数据查看最新状态":"已取消到仓，状态恢复为已预约");
    }catch(error){
      toast(error.message);
      if(button){button.disabled=false;button.textContent="重新确认取消"}
    }
  }
  const adminBookingForContainer=containerId=>{const rows=[...data.bookings].reverse().filter(item=>item.containerId===containerId);return rows.find(item=>activeStatuses.includes(item.status))||rows[0]};
  function adminDataRows(query=""){const keyword=String(query||"").trim().toUpperCase(),rows=data.containers.filter(c=>!c.cancelled&&(!keyword||[c.number,c.reference,c.customer,c.warehouse].some(value=>String(value||"").toUpperCase().includes(keyword)))),paged=paginateRows("data-admin",rows),footer=`<tr class="table-pagination-row"><td colspan="7">${paged.footer}</td></tr>`;if(!rows.length)return '<tr><td colspan="7"><div class="empty"><strong>没有匹配的数据</strong>请检查柜号、参考号、客户或仓库关键词。</div></td></tr>'+footer;return paged.rows.map(c=>{const b=adminBookingForContainer(c.id),s=b?slot(b.slotId):null;return `<tr><td><b>${esc(c.number)}</b><span class="sub">${esc(c.size)} 尺</span></td><td>${esc(c.reference)}</td><td>${esc(c.customer)}</td><td>${esc(warehouse(c.warehouse)?.name||c.warehouse)}</td><td>${c.sku} / ${c.pieces}</td><td>${b?badge(b.status,b.super):'<span class="badge neutral">待预约</span>'}<span class="sub">${s?`${esc(s.date)} ${esc(s.time)}`:"无预约时间"}</span></td><td><button class="btn small primary" onclick="App.openAdminDataEditor('${c.id}')">修改数据</button></td></tr>`}).join("")+footer}
  function adminAuditTable(){const allRows=data.adminAuditLogs||[],paged=paginateRows("admin-audit",allRows);if(!allRows.length)return '<div class="empty"><strong>暂无后台修改记录</strong>首次修改后会在这里展示审计记录。</div>'+paged.footer;return `<div class="table-wrap"><table class="data-table"><thead><tr><th>德国时间</th><th>货柜</th><th>操作人</th><th>原因</th><th>强制修改</th><th>操作</th></tr></thead><tbody>${paged.rows.map(row=>`<tr><td>${esc(row.time)}</td><td><b>${esc(row.containerNumber)}</b></td><td>${esc(row.user)}<span class="sub">${esc(row.account)}</span></td><td>${esc(row.reason)}</td><td>${row.force?'<span class="badge wait">是</span>':'<span class="badge neutral">否</span>'}</td><td><button class="btn small" onclick="App.openAdminAudit('${esc(row.id)}')">查看前后值</button></td></tr>`).join("")}</tbody></table></div>${paged.footer}`}
  function renderDataAdmin(){if(!isIT())return go(defaultViewFor(session.user));setHeader("数据修改","仅后台 IT 可修改指定货柜及其预约、仓库作业状态；所有修改必须填写原因并留痕");$("#view").innerHTML=`<section class="panel"><div class="panel-body"><div class="notice warn"><strong>高权限操作</strong>修改只作用于选中的货柜及其预约记录。状态回退会清除后续作业时间；修改预约时间会重新校验 Slot 和容量。</div><div class="field" style="margin-top:16px"><label>检索货柜</label><input id="admin-data-search" class="input" value="${esc(session.filters.adminQuery||"")}" placeholder="输入柜号、参考号、客户代码或仓库" oninput="App.filterAdminData(this.value)"></div></div><div class="table-wrap"><table class="data-table"><thead><tr><th>柜号 / 尺寸</th><th>参考号</th><th>客户</th><th>仓库</th><th>SKU / 件数</th><th>预约状态 / 时间</th><th>操作</th></tr></thead><tbody id="admin-data-body">${adminDataRows(session.filters.adminQuery)}</tbody></table></div></section><section class="panel" style="margin-top:18px"><div class="panel-head"><div><h2>数据修改审计</h2><p>记录后台 IT 修改原因及修改前后值</p></div></div>${adminAuditTable()}</section>`}
  function filterAdminData(value){session.filters.adminQuery=value;session.pages["data-admin"]=1;const body=$("#admin-data-body");if(body)body.innerHTML=adminDataRows(value)}
  function openAdminAudit(id){const row=(data.adminAuditLogs||[]).find(item=>item.id===id);if(!row)return toast("审计记录不存在");const labels={number:"柜号",reference:"参考号",size:"尺寸",sku:"SKU数量",pieces:"件数",customer:"客户",warehouse:"仓库",status:"预约状态",slotId:"预约Slot",arrivedAt:"到仓时间",arrivedBy:"到仓登记人",arrivalNote:"到仓备注",unloadStartedAt:"卸柜开始时间",unloadStartedBy:"卸柜登记人",unloadStartNote:"卸柜备注",completedAt:"完成卸货时间",completedBy:"完成登记人",completionNote:"完成备注",driverDepartedAt:"司机离场时间",driverDepartedBy:"离场登记人",departureNote:"离场备注"},changes=[];for(const scope of ["container","booking"]){const before=row.before?.[scope]||{},after=row.after?.[scope]||{};for(const key of new Set([...Object.keys(before),...Object.keys(after)])){if(JSON.stringify(before[key]??null)!==JSON.stringify(after[key]??null))changes.push(`<tr><td>${esc(labels[key]||key)}</td><td>${esc(before[key]??"—")}</td><td>${esc(after[key]??"—")}</td></tr>`)}}const body=`<div class="detail-grid"><div class="detail"><span>货柜</span><strong>${esc(row.containerNumber)}</strong></div><div class="detail"><span>修改时间</span><strong>${esc(row.time)}</strong></div><div class="detail"><span>操作人</span><strong>${esc(row.user)} · ${esc(row.account)}</strong></div><div class="detail"><span>修改原因</span><strong>${esc(row.reason)}</strong></div></div><div class="table-wrap" style="margin-top:18px"><table class="data-table"><thead><tr><th>字段</th><th>修改前</th><th>修改后</th></tr></thead><tbody>${changes.join("")||'<tr><td colspan="3">无字段差异</td></tr>'}</tbody></table></div>`;openModal("数据修改审计详情",body,`<button class="btn" onclick="App.closeModal()">关闭</button>`,true)}
  function adminStatusStage(status){return ({arrived:1,unloading:2,completed:3,departed:4})[status]||0}
  function adminStatusChanged(){const stage=adminStatusStage(val("#admin-booking-status"));$$('[data-admin-stage]').forEach(section=>{const visible=Number(section.dataset.adminStage)<=stage;section.classList.toggle("is-hidden",!visible);section.querySelectorAll("input,textarea").forEach(input=>input.disabled=!visible)})}
  function openAdminDataEditor(id){if(!isIT())return toast("只有后台 IT 可以修改业务数据");const c=container(id);if(!c||c.cancelled)return toast("货柜不存在或已作废");const b=adminBookingForContainer(id),statusChoices=b?.status==="no_show"?["no_show","arrived","unloading","completed","departed"]:["draft","pending","reschedule_pending","confirmed","arrived","unloading","completed","departed","rejected","customer_rejected","cancelled"],customerChoices=data.customers.filter(item=>item.active||item.code===c.customer).map(item=>({value:item.code,label:`${item.code} · ${item.name}`})),warehouseChoices=data.warehouses.filter(item=>item.active||item.id===c.warehouse).map(item=>({value:item.id,label:`${item.id} · ${item.name}`})),slotChoices=[...data.slots].filter(item=>item.active||item.id===b?.slotId).sort((a,z)=>`${a.date} ${a.time}`.localeCompare(`${z.date} ${z.time}`)).map(item=>({value:item.id,label:`${item.warehouse} · ${item.date} ${item.time}${item.active?"":" · 已停用"}`})),workflowSection=(stage,label,timeField,userField,noteField)=>`<div class="admin-workflow-step" data-admin-stage="${stage}"><h3>${label}</h3><div class="form-grid"><div class="field"><label>${label}时间 *</label><input id="admin-${timeField}" class="input" type="datetime-local" value="${esc(b?.[timeField]||"")}"></div><div class="field"><label>登记人</label><input id="admin-${userField}" class="input" value="${esc(b?.[userField]||"")}" maxlength="80"></div><div class="field wide"><label>备注</label><textarea id="admin-${noteField}" class="textarea" maxlength="500">${esc(b?.[noteField]||"")}</textarea></div></div></div>`,bookingSection=b?`<div class="batch-head"><h3 class="section-title">预约与仓库作业状态</h3></div><div class="notice"><strong>状态联动</strong>${b.status==="no_show"?"爽约只允许凭实际到仓时间和原因纠正，不得改期、取消或重复激活。":""}退回较早状态会自动清除其后的作业时间；已取消、已拒绝或待预约状态不占用 Slot。</div><div class="form-grid" style="margin-top:16px"><div class="field"><label>预约状态 *</label><select id="admin-booking-status" class="select" onchange="App.adminStatusChanged()">${options(statusChoices.map(value=>({value,label:statusMap[value]?.[0]||value})),b.status)}</select></div><div class="field"><label>预约 Slot *</label><select id="admin-booking-slot" class="select">${options(slotChoices,b.slotId)}</select></div><div class="field wide"><label>预约处理说明</label><textarea id="admin-booking-review-note" class="textarea" maxlength="500">${esc(b.reviewNote||"")}</textarea></div><div class="field wide"><label class="permission-switch"><input id="admin-booking-super" type="checkbox" ${b.super?"checked":""}><span><strong>超级预约标记</strong><small>开启后该预约将在系统中标记为超级预约。</small></span></label></div></div>${workflowSection(1,"到仓","arrivedAt","arrivedBy","arrivalNote")}${workflowSection(2,"卸柜开始","unloadStartedAt","unloadStartedBy","unloadStartNote")}${workflowSection(3,"完成卸货","completedAt","completedBy","completionNote")}${workflowSection(4,"司机离场","driverDepartedAt","driverDepartedBy","departureNote")}`:`<div class="notice" style="margin-top:18px"><strong>该货柜没有预约记录</strong>本次只能修改货柜基础信息；创建预约仍需通过正常预约流程。</div>`,body=`<div class="notice warn"><strong>${esc(c.number)}</strong>本次修改只作用于该货柜${b?"及预约 "+esc(b.id):""}。提交后不可直接撤销，请认真核对。</div><div class="batch-head"><h3 class="section-title">货柜基础信息</h3></div><div class="form-grid"><div class="field"><label>柜号 *</label><input id="admin-container-number" class="input" value="${esc(c.number)}"></div><div class="field"><label>参考号 *</label><input id="admin-container-reference" class="input" value="${esc(c.reference)}"></div><div class="field"><label>尺寸 *</label><select id="admin-container-size" class="select">${options([20,40,45].map(value=>({value:String(value),label:`${value} 尺`})),String(c.size))}</select></div><div class="field"><label>SKU 数量 *</label><input id="admin-container-sku" class="input" type="number" min="1" step="1" value="${c.sku}"></div><div class="field"><label>件数 *</label><input id="admin-container-pieces" class="input" type="number" min="1" step="1" value="${c.pieces}"></div><div class="field"><label>客户 *</label><select id="admin-container-customer" class="select">${options(customerChoices,c.customer)}</select></div><div class="field wide"><label>仓库 *</label><select id="admin-container-warehouse" class="select">${options(warehouseChoices,c.warehouse)}</select></div></div>${bookingSection}<div class="batch-head"><h3 class="section-title">修改确认</h3></div><div class="field"><label>修改原因 *</label><textarea id="admin-change-reason" class="textarea" maxlength="500" placeholder="必须说明为什么修改，至少 2 个字符"></textarea></div><label class="permission-switch" style="margin-top:14px"><input id="admin-force-change" type="checkbox"><span><strong>强制修改</strong><small>仅在确需突破 Slot 容量、当日总量或客户限额时使用，并会写入审计记录。</small></span></label>`;openModal("后台 IT · 修改数据",body,`<button class="btn" onclick="App.closeModal()">取消</button><button id="admin-data-submit" class="btn primary" onclick="App.saveAdminData('${id}','${b?.id||""}')">保存修改</button>`,true);adminStatusChanged();
    if(b?.status==="no_show")for(const key of ["booking-slot","booking-super","container-warehouse","container-customer"]){
      const field=$("#admin-"+key);if(field)field.disabled=true;
    }
  }
  async function saveAdminData(containerId,bookingId=""){if(!isIT())return toast("只有后台 IT 可以修改业务数据");const reason=val("#admin-change-reason");if(reason.length<2)return fieldError("#admin-change-reason","请填写至少 2 个字符的修改原因");const payload={reason,expectedUpdatedAt:lastCloudUpdate,force:$("#admin-force-change")?.checked===true,container:{number:val("#admin-container-number"),reference:val("#admin-container-reference"),size:val("#admin-container-size"),sku:Number(val("#admin-container-sku")),pieces:Number(val("#admin-container-pieces")),customer:val("#admin-container-customer"),warehouse:val("#admin-container-warehouse")}};if(bookingId)payload.booking={id:bookingId,status:val("#admin-booking-status"),slotId:val("#admin-booking-slot"),super:$("#admin-booking-super")?.checked===true,reviewNote:val("#admin-booking-review-note"),arrivedAt:val("#admin-arrivedAt"),arrivedBy:val("#admin-arrivedBy"),arrivalNote:val("#admin-arrivalNote"),unloadStartedAt:val("#admin-unloadStartedAt"),unloadStartedBy:val("#admin-unloadStartedBy"),unloadStartNote:val("#admin-unloadStartNote"),completedAt:val("#admin-completedAt"),completedBy:val("#admin-completedBy"),completionNote:val("#admin-completionNote"),driverDepartedAt:val("#admin-driverDepartedAt"),driverDepartedBy:val("#admin-driverDepartedBy"),departureNote:val("#admin-departureNote")};const button=$("#admin-data-submit");if(button){button.disabled=true;button.textContent="正在保存到云端…"}try{await flushBusinessData();payload.expectedUpdatedAt=lastCloudUpdate;await api(`/api/admin/containers/${encodeURIComponent(containerId)}`,{method:"PATCH",body:JSON.stringify(payload)});await refreshState();closeModal();toast("指定货柜数据已修改并记录审计日志");render()}catch(error){toast(error.message);if(button){button.disabled=false;button.textContent="重新保存修改"}}}

  window.App={login,togglePassword,logout,go,setFilter,setListPage,setListPageSize,selectContainer,selectContainerPage,clearContainerSelection,toggleBatchMenu,openBatchAction,submitBatchAction,statusMenuToggled,toggleStatus,closeModal,closeDrawer,applyAuditFilters,resetAuditFilters,openAuditTimeline,openAddContainer,addContainer,openEditContainer,saveContainerQuantity,openMoveContainer,moveContainerWarehouse,cancelContainer,openBooking,changeBookingMonth,updateBookingQuantity,chooseBookingDate,chooseBookingSlot,submitBooking,openBatchBooking,downloadBookingTemplate,importBookings,openDetail,openImport,downloadTemplate,importContainersXlsx,openReview,approveBooking,rejectBooking,openReschedule,submitReschedule,acceptReschedule,rejectReschedule,cancelBooking,openAddSlot,renderSlotModal,updateSlotRow,addSlotRow,removeSlotRow,toggleSlotDate,changeSlotMonth,removeSlotDate,addSlots,openSlotDay,openSlotQuantity,saveSlotQuantity,toggleSlotActive,openSuperBooking,openSuperList,toggleSuperList,searchSuper,selectSuper,clearSuper,createSuperBooking,openArrival,markArrived,openUnloadStart,markUnloadStarted,openComplete,markCompleted,openDriverDeparture,markDriverDeparted,openWorkflowAction,submitWorkflowAction,openCancelArrival,cancelArrival,renderDataAdmin,filterAdminData,openAdminAudit,openAdminDataEditor,adminStatusChanged,saveAdminData,setCalendarMonth,changeCalendarMonth,resetCalendarMonth,openDay,exportDay,exportMonth,exportTasks,openCustomer,saveCustomer,toggleCustomer,openWarehouse,saveWarehouse,toggleWarehouse,openAccount,accountRoleChanged,saveAccount,toggleAccount};
  function validateBatchBookingRows(sheetRows){
    const rows=[],errors=[],fileNumbers=new Map(),today=plusDays(0);
    sheetRows.forEach(({rowNumber,columns})=>{
      const [rawNumber,rawDate,rawTime]=columns,number=normalizeContainerNumber(sheetText(rawNumber)),date=sheetDate(rawDate),time=sheetTime(rawTime);
      const c=data.containers.find(item=>normalizeContainerNumber(item.number)===number&&!item.cancelled),rowErrors=[];
      if(!number)rowErrors.push("柜号不能为空");
      else if(fileNumbers.has(number))rowErrors.push("柜号 "+number+" 与第 "+fileNumbers.get(number)+" 行重复");
      else fileNumbers.set(number,rowNumber);
      if(number&&!c)rowErrors.push("柜号 "+number+" 不存在，不能通过预约新增货柜");
      if(c&&!isContainerVisible(c))rowErrors.push("柜号 "+number+" 对应的客户、仓库已停用，或货柜已取消");
      if(c&&bookingForContainer(c.id))rowErrors.push("柜号 "+number+" 已有有效预约");
      if(!isValidIsoDate(date))rowErrors.push("预约日期格式必须为有效的 YYYY-MM-DD");
      else if(date<today)rowErrors.push("预约日期不能早于今天");
      if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))rowErrors.push("预约时间格式必须为 HH:MM");
      const s=c&&data.slots.find(item=>item.warehouse===c.warehouse&&item.date===date&&item.time===time&&item.active&&!item.superOnly);
      if(c&&isValidIsoDate(date)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time)&&!s)rowErrors.push("仓库 "+c.warehouse+" 未配置 "+date+" "+time+" 的有效 Slot");
      if(rowErrors.length)errors.push("第 "+rowNumber+" 行："+rowErrors.join("；"));
      else rows.push({rowNumber,number,date,time,c,s});
    });
    return {rows,errors};
  }
  function planBatchBookingRows(rows){
    const slotHolds=new Map(),dayHolds=new Map(),customerHolds=new Map();
    return rows.map(row=>{
      const {c,s}=row,dayKey=dailyKey(c.warehouse,s.date),customerKey=limitKey(c.warehouse,s.date,c.customer);
      let reason="";
      if(remaining(s)-(slotHolds.get(s.id)||0)<=0)reason="该 Slot 已满";
      else if(dailyCount(c.warehouse,s.date)+(dayHolds.get(dayKey)||0)>=dailyCap(c.warehouse,s.date))reason="当日总预约量已满";
      else if(customerDayCount(c.warehouse,s.date,c.customer)+(customerHolds.get(customerKey)||0)>=customerLimit(c.warehouse,s.date,c.customer))reason="该客户当日预约量已达上限";
      if(!reason){slotHolds.set(s.id,(slotHolds.get(s.id)||0)+1);dayHolds.set(dayKey,(dayHolds.get(dayKey)||0)+1);customerHolds.set(customerKey,(customerHolds.get(customerKey)||0)+1)}
      return {...row,status:reason?"pending":"confirmed",reason:reason||"Slot、当日总量和客户限额均有余量"};
    });
  }
  function batchBookingSignature(plan){return JSON.stringify(plan.map(row=>[row.rowNumber,row.c.id,row.s.id,row.status,row.reason]))}
  function showBatchBookingPreview(sourceRows,changed=false){
    const {rows,errors}=validateBatchBookingRows(sourceRows);
    if(errors.length){session.batchBookingPreview=null;showBatchBookingErrors(errors,sourceRows);return}
    if(!rows.length){session.batchBookingPreview=null;showBatchBookingErrors(["表格中没有可预约的数据行"]);return}
    const plan=planBatchBookingRows(rows),confirmed=plan.filter(row=>row.status==="confirmed").length,pending=plan.length-confirmed;
    session.batchBookingPreview={plan,sourceRows:sourceRows.map(row=>({rowNumber:row.rowNumber,columns:[...row.columns]})),signature:batchBookingSignature(plan)};
    const body=`<div class="notice ${changed?"warn":""}"><strong>${changed?"云端数据发生变化，请重新确认":"提交前预览"}</strong>共 ${plan.length} 柜 · 预计自动通过 ${confirmed} 柜 · 待运营审核 ${pending} 柜。正式提交时会再次读取云端并整批校验。</div><div class="table-wrap batch-preview-table"><table class="data-table"><thead><tr><th>表格行</th><th>柜号</th><th>仓库</th><th>预约日期及时间</th><th>预计处理</th><th>原因</th></tr></thead><tbody>${plan.map(row=>`<tr><td>${row.rowNumber}</td><td><strong>${esc(row.c.number)}</strong></td><td>${esc(warehouse(row.c.warehouse)?.name||row.c.warehouse)}</td><td>${esc(row.date)} ${esc(row.time)}</td><td>${row.status==="confirmed"?'<span class="badge ok">自动通过</span>':'<span class="badge wait">待运营审核</span>'}</td><td>${esc(row.reason)}</td></tr>`).join("")}</tbody></table></div><p id="batch-preview-error" class="field-error" role="alert"></p>`;
    openModal("核对批量预约",body,'<button class="btn" onclick="App.openBatchBooking()">重新选择文件</button><button id="batch-booking-confirm" class="btn primary" onclick="App.confirmBatchBookings()">确认整批提交</button>',true);
  }
  async function importBookings(){
    if(!hasRole("service"))return toast("当前账号没有批量预约权限");
    const file=$("#booking-import-file")?.files[0];
    if(!file)return fieldError("#booking-import-file","请先选择批量预约 XLSX 文件");
    try{const rows=await readXlsxRows(file,["柜号","预约日期","预约时间"]);showBatchBookingPreview(rows)}
    catch(error){showBatchBookingErrors([error.message||"Excel 文件读取失败"])}
  }
  async function confirmBatchBookings(){
    if(!session.batchBookingPreview||session.batchBookingSubmitting)return;
    session.batchBookingSubmitting=true;
    const button=$("#batch-booking-confirm");
    if(button){button.disabled=true;button.textContent="正在复核云端…"}
    try{
      await refreshState();
      if(!hasRole("service"))throw new Error("当前账号没有批量预约权限");
      const preview=session.batchBookingPreview;
      if(!preview||!button?.isConnected)return;
      const {rows,errors}=validateBatchBookingRows(preview.sourceRows);
      if(errors.length){session.batchBookingPreview=null;showBatchBookingErrors(errors,preview.sourceRows);return}
      const plan=planBatchBookingRows(rows),signature=batchBookingSignature(plan);
      if(signature!==preview.signature){showBatchBookingPreview(preview.sourceRows,true);return}
      const result=await sendBooking({action:"batch",rows:plan.map(({rowNumber,c,s,status,reason})=>({
        rowNumber,containerId:c.id,slotId:s.id,status,pendingReason:status==="pending"?reason:""
      }))});
      const bookings=result.changes.bookings,confirmed=bookings.filter(b=>b.status==="confirmed").length;
      for(const b of bookings)session.bookingFailures?.delete(b.containerId);
      session.batchBookingPreview=null;
      closeModal();
      toast(result.refreshFailed?"整批已保存，请刷新查看最新数据":"批量预约已同步到云端：自动通过 "+confirmed+" 柜，待运营审核 "+(bookings.length-confirmed)+" 柜");
      render();
    }catch(error){
      for(const row of session.batchBookingPreview?.plan||[])rememberFailure(row.c.id,error.message||"整批提交未确认");
      const message="整批保存未确认，请核对后再试："+(error.message||"请稍后重试");
      const box=$("#batch-preview-error");if(box)box.textContent=message;
      toast(message);
    }finally{
      session.batchBookingSubmitting=false;
      if(session.batchBookingPreview&&button?.isConnected){button.disabled=false;button.textContent="确认整批提交"}
    }
  }
  window.App.confirmBatchBookings=confirmBatchBookings;

  // A pending move retains its original confirmed booking. Only the review list projects the target.
  function asReview(b){
    if(!b.changeRequest)return b;
    const q=b.changeRequest;
    return {...b,status:"pending",createdAt:q.requestedAt,slotId:q.slotId,pendingReason:q.reason};
  }
  function slotText(s){return s?s.date+" "+s.time:"时段不可用"}
  function slotForecast(c,except){
    const used=new Map(),days=new Map(),customers=new Map();
    const slots=new Map(data.slots.map(x=>[x.id,x])),boxes=new Map(data.containers.map(x=>[x.id,x]));
    const inc=(m,k)=>m.set(k,(m.get(k)||0)+1);
    for(const b of data.bookings){
      if(b.id===except?.id||!occupiedStatuses.includes(b.status))continue;
      const t=slots.get(b.slotId),box=boxes.get(b.containerId);
      if(!t||box?.warehouse!==c.warehouse)continue;
      inc(used,t.id);inc(days,t.date);
      if(box.customer===c.customer)inc(customers,t.date);
    }
    return t=>[["时间点",used.get(t.id)||0,t.capacity],["仓库当日",days.get(t.date)||0,dailyCap(c.warehouse,t.date)],
      ["客户当日",customers.get(t.date)||0,customerLimit(c.warehouse,t.date,c.customer)]];
  }
  function targetSlots(c,b){
    const now=nowText().slice(0,16);
    return data.slots.filter(t=>t.warehouse===c.warehouse&&t.active&&!t.superOnly&&t.id!==b?.slotId&&slotText(t)>=now)
      .sort((x,y)=>slotText(x).localeCompare(slotText(y)));
  }
  function recommendSlots(c){
    const forecast=slotForecast(c),choices=targetSlots(c).filter(t=>forecast(t).every(([,n,max])=>n<max)).slice(0,3);
    return `<section class="v23-strip"><strong>最近可自动通过</strong>${choices.map(t=>`<button class="btn small" onclick="App.pickRecommendation(this.value)" value="${esc(t.id)}">${esc(slotText(t))}</button>`).join("")||"暂无符合全部限额的未来时段"}<small>提交时重新核对余量</small></section>`;
  }
  function pickRecommendation(id){
    const d=session.bookingDraft,t=slot(id);
    if(!t||!d||t.warehouse!==container(d.containerId)?.warehouse)return toast("请重新选择时段");
    Object.assign(d,{date:t.date,month:t.date.slice(0,7),slotId:id});renderBookingModal();
  }
  function openMove(id){
    const b=data.bookings.find(x=>x.id===id),c=container(b?.containerId);
    if(!hasRole("service")||!isContainerVisible(c)||!canAccessWarehouse(c.warehouse)||b.status!=="confirmed"||b.super||b.arrivedAt||b.changeRequest)
      return toast("当前预约不支持直接改期");
    const forecast=slotForecast(c,b),choices=targetSlots(c,b);
    const opts=choices.map(t=>{
      const reasons=forecast(t).filter(([,n,max])=>n>=max).map(([k])=>k);
      return `<option value="${esc(t.id)}">${esc(slotText(t))} · ${reasons.length?reasons.join("、")+"需审核":"可直接改期"}</option>`;
    });
    openModal("预约改期",`<div class="notice"><strong>${esc(c.number)}</strong>${esc(warehouse(c.warehouse)?.name)} · 原预约 ${esc(slotText(slot(b.slotId)))}</div>
      <label class="field v23-gap">目标时段（德国时间）<select class="select" id="move-slot">${opts.join("")||"<option>暂无其他开放时段</option>"}</select></label>
      <label class="field v23-gap">改期原因（选填）<textarea id="move-note" class="textarea" maxlength="500"></textarea></label>
      <p class="v23-note">有余量时直接改期。超限时保留原预约并提交运营审核，通过后才切换。到仓或取消预约将结束未决申请。</p>`,
      `<button class="btn" onclick="App.closeModal()">取消</button><button class="btn primary" ${opts.length?"":"disabled"} onclick="App.submitMove('${id}','${b.slotId}')">确认改期</button>`);
  }
  function submitMove(bookingId,previousSlotId){
    return bookingAction({action:"move",bookingId,previousSlotId,note:val("#move-note"),slotId:val("#move-slot")},b=>b.changeRequest?"已提交运营审核，原预约仍有效":"改期已生效");
  }
  function reviewForecast(b,c,t){
    const original=slot(b.slotId),same=b.changeRequest&&original?.date===t.date;
    const numbers=slotForecast(c)(t);
    return `<div class="v23-forecast">${numbers.map(([label,n,max],i)=>{
      const after=n+(same&&i?0:1);
      return `<div><span>${label} · 当前 ${n}/${max}</span><strong class="${after>max?"v23-alert":""}">通过后 ${after}/${max}${after>max?" · 超 "+(after-max):""}</strong></div>`;
    }).join("")}</div>`;
  }
  function decideMove(bookingId,previousSlotId,requestId,approve){
    const note=val("#review-note").trim();
    if(!approve&&!note)return fieldError("#review-note","请填写拒绝原因");
    return bookingAction({action:approve?"moveApprove":"moveReject",bookingId,previousSlotId,requestId,note},approve?"改期已通过，原时段已释放":"已拒绝改期，保留原预约");
  }

  function readableBox(c){return isContainerVisible(c)&&canAccessWarehouse(c.warehouse)}
  // V2.5 · search and copy only the signed-in user's visible records.
  const copyIcon=value=>value==null||value===""?"":`<button type="button" title="复制完整内容" aria-label="复制完整内容" class="v25-copy" data-copy="${esc(value)}" onclick="event.stopPropagation();App.copyValue(this.dataset.copy)"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 5V3H3v13h2"/></svg></button>`;
  async function copyValue(text){
    try{await navigator.clipboard.writeText(text)}
    catch{
      const field=document.createElement("textarea");field.value=text;document.body.append(field);field.select();
      let ok=false;try{ok=document.execCommand("copy")}catch{}finally{field.remove()}
      if(!ok){window.prompt("请手动复制",text);return}
    }
    toast("已复制");
  }
  function sheet(name,header,rows){
    if(!rows.length)return toast("当前无可导出的记录");
    const x=requireXlsx(),book=x.utils.book_new(),ws=x.utils.aoa_to_sheet([header,...rows]);
    ws["!cols"]=header.map((_,i)=>({wch:Math.min(55,Math.max(15,...rows.map(row=>String(row[i]??"").length*2+2)))}));
    ws["!autofilter"]={ref:ws["!ref"]};x.utils.book_append_sheet(book,ws,name);
    x.writeFile(book,name+"_"+plusDays(0)+".xlsx");
  }
  function openLookup(calendar=false){
    session.lookupCalendar=calendar;
    openModal(calendar?"定位预约":"查找货柜",`<input class="input" type="search" id="lookup-q" autocomplete="off" placeholder="${calendar?"输入柜号，选择预约日期":"柜号、参考号、客户代码、客户名称或预约编号"}" aria-label="查找货柜" oninput="App.lookupBoxes(this.value)"><div id="lookup-rows" aria-live="polite"></div>`,"",true);
    lookupBoxes("");$("#lookup-q").focus();
    $("#lookup-q").onkeydown=e=>{
      if(e.isComposing)return;
      const rows=$$("#lookup-rows .v23-item"),i=rows.findIndex(row=>row.classList.contains("v25-pick"));
      if(!rows.length||!["ArrowDown","ArrowUp","Enter"].includes(e.key))return;
      e.preventDefault();
      if(e.key==="Enter")return rows[Math.max(i,0)].querySelector("button")?.click();
      rows[i]?.classList.remove("v25-pick");
      const item=rows[(i+(e.key==="ArrowDown"?1:-1)+rows.length)%rows.length];
      item.classList.add("v25-pick");item.scrollIntoView({block:"nearest"});
    };
  }
  function openBatchResult(button,history){
    const input=$("#v25-input");
    if(input){
      session.batchReturn={text:input.value,filters:["status","warehouse","customer"].map(k=>$("#v25-"+k)?.value),top:$(".modal-body")?.scrollTop};
    }
    closeModal();if(history)openAuditTimeline(button.value);else openDetail(button.value,button.dataset.bid);
  }
  function hitActions(c,b){
    return `<button class="btn small" value="${esc(c.id)}" data-bid="${esc(b?.id)}" onclick="App.openBatchResult(this,false)">详情</button>
      <button class="btn small" value="${esc(c.number)}" onclick="App.openBatchResult(this,true)">历史流水</button>`;
  }
  function lookupBoxes(q,page=0){
    const exact=Dispatch.normalize(q),cal=session.lookupCalendar,el=$("#lookup-rows");
    if(!exact){el.innerHTML='<p class="v23-note">仅搜索已授权仓库 · ↑ ↓ 选择，Enter 打开，Esc 关闭</p>';return}
    const rows=[],byBox=new Map();
    for(const b of data.bookings){
      if(!byBox.has(b.containerId))byBox.set(b.containerId,[]);
      byBox.get(b.containerId).push(b);
    }
    for(const c of data.containers.filter(readableBox)){
      const fields=(cal?[c.number]:[c.number,c.reference,c.customer,customer(c.customer)?.name]).map(Dispatch.normalize);
      const bookings=byBox.get(c.id)||[],matched=fields.some(v=>v.includes(exact));
      if(!matched&&cal)continue;
      const hits=bookings.filter(b=>Dispatch.normalize(b.id).includes(exact));
      if(!matched&&!hits.length)continue;
      const targets=cal?bookings.filter(canLocate):hits.length&&!matched?hits:[bookings.findLast(b=>activeStatuses.includes(b.status))||bookings.at(-1)];
      for(const b of targets)rows.push({c,b,exact:fields.includes(exact)||Dispatch.normalize(b?.id)===exact});
    }
    rows.sort((a,b)=>Number(b.exact)-Number(a.exact)||slotText(slot(a.b?.slotId)).localeCompare(slotText(slot(b.b?.slotId))));
    const first=page*20;
    el.innerHTML=`<div class="v23-strip"><strong>共 ${rows.length} 条${cal?"可定位预约":""}</strong>
      ${page?`<button class="btn small" onclick="App.lookupBoxes(document.getElementById('lookup-q').value,${page-1})">上一页</button>`:""}
      ${rows.length>first+20?`<button class="btn small" onclick="App.lookupBoxes(document.getElementById('lookup-q').value,${page+1})">下一页</button>`:""}</div>`+
      rows.slice(first,first+20).map(({c,b},i)=>{
        const jump=canLocate(b)?`<button class="btn small" value="${esc(b.id)}" onclick="App.locateBooking(this.value)">定位日历</button>`:"";
        return `<div class="v23-item ${i?"":"v25-pick"}"><div><strong>${esc(c.number)}</strong> · ${esc(warehouse(c.warehouse).name)}
          <span class="sub">${esc(c.customer)} · ${esc(customer(c.customer)?.name)} · ${esc(c.reference||"无参考号")}</span>
          ${b?`<span class="sub">${esc(b.id)} · ${esc(slotText(slot(b.slotId)))}</span>`:""}</div>
          ${badge(b?.status||listStatus(c.id),b?.super)}
          ${cal?jump+hitActions(c,b):hitActions(c,b)+jump}</div>`;
      }).join("");
  }
  function openBatchLookup(text=""){
    openModal("批量查询",`<textarea id="v25-input" class="input" aria-label="批量柜号" placeholder="粘贴 Excel 柜号，支持换行、空格和逗号，最多 500 个不同柜号">${esc(text)}</textarea><div id="v25-results"></div>`,'<button class="btn" onclick="App.closeModal()">关闭</button><button class="btn primary" onclick="App.queryBatch()">查询</button>',true);
    $("#v25-input").oninput=()=>$("#v25-results").replaceChildren();
    $("#v25-input").focus();
  }
  function queryBatch(action=""){
    const input=Dispatch.parseBatch($("#v25-input").value),el=$("#v25-results");
    if(!input.total||input.values.length>500){el.textContent="请输入 1–500 个不同柜号";return}
    const index=new Map(data.containers.filter(readableBox).map(c=>[Dispatch.normalize(c.number),c]));
    const all=input.values.map(n=>{const c=index.get(n);return {n,c,status:c?listStatus(c.id):"missing"}});
    const filters=["status","warehouse","customer"].map(k=>action?$("#v25-"+k)?.value||"":"");
    const rows=all.filter(({c,status})=>[status,c?.warehouse,c?.customer].every((v,i)=>!filters[i]||filters[i]==="all"||filters[i]===v));
    const label=k=>statusMap[k]?.[0]||"未找到";
    const cells=rows.map(({n,c,status})=>[n,label(status),warehouse(c?.warehouse)?.name||"",c?.customer||"",customer(c?.customer)?.name||"",c?.reference||"",slotText(slot(bookingForContainer(c?.id)?.slotId))]);
    if(action==="export")return sheet("柜号查询",["柜号","状态","仓库","客户代码","客户","参考号","当前预约"],cells);
    if(action==="copy")return copyValue(rows.map(x=>x.n).join("\n"));
    const missing=all.filter(x=>!x.c).length;
    el.innerHTML=`<p>输入 ${input.total} · 重复 ${input.duplicates} · 有效 ${all.length} · 找到 ${all.length-missing} · 未找到 ${missing} · 当前 ${rows.length}</p>
      <div class="toolbar">${["status","warehouse","customer"].map((k,i)=>`<select id="v25-${k}" class="select" aria-label="${["状态","仓库","客户"][i]}" onchange="App.queryBatch('filter')">${options([...new Set(all.map(x=>i?x.c?.[k]:x.status).filter(Boolean))].map(value=>({value,label:i===0?label(value):i===1?warehouse(value).name:value})),filters[i],"全部"+["状态","仓库","客户"][i])}</select>`).join("")}
      <button class="btn small" onclick="App.queryBatch('export')">导出 XLSX</button><button class="btn small" ${rows.length?"":"disabled"} onclick="App.queryBatch('copy')">复制柜号</button></div>
      <div class="table-wrap"><table class="data-table"><thead><tr><th>柜号</th><th>状态</th><th>仓库 / 客户</th><th>操作</th></tr></thead><tbody>${rows.map(({n,c,status},i)=>`<tr><td>${esc(n)}</td><td>${label(status)}</td><td>${esc(cells[i][2])} · ${esc(c?.customer)}</td><td>${c?hitActions(c):"—"}</td></tr>`).join("")}</tbody></table></div>`;
  }
  function rememberFailure(id,message){
    if(!id||!session.user||!readableBox(container(id)))return;
    (session.bookingFailures??=new Map()).set(id,{time:nowText(),message});
    refreshMessages();
  }
  function todoRows(days){
    const items=[],last=new Map(),current=new Map(),service=hasRole("service"),now=berlinDateTimeParts();
    for(const b of data.bookings){
      last.set(b.containerId,b);
      if(activeStatuses.includes(b.status))current.set(b.containerId,b);
    }
    for(const c of data.containers){
      if(!readableBox(c))continue;
      const b=current.get(c.id),latest=last.get(c.id);
      const add=(type,time,reason)=>{
        const age=reviewWaitingMinutes({createdAt:time},now);
        items.push({c,b,type,time,reason,age});
      };
      if(b?.status==="reschedule_pending"){
        const entry=b.history?.find(h=>h.title==="运营指定新日期");
        add("hold",entry?.time,slotText(slot(b.slotId))+" · "+(b.reviewNote||"待确认新时段"));
      }
      if(service&&b?.status==="confirmed"&&b.history?.[0]?.title==="运营拒绝改期")
        add("rejected",b.history[0].time,b.history[0].note);
      if(!service||b)continue;
      const failure=session.bookingFailures?.get(c.id);
      if(failure)add("failed",failure.time,failure.message);
      if(latest?.status==="rejected")add("rejected",latest.history?.[0]?.time,latest.reviewNote||"运营拒绝预约");
      const since=latest?(latest.cancelledAt||latest.history?.[0]?.time):c.createdAt;
      if((reviewWaitingMinutes({createdAt:since},now)??-1)>=days*1440)add("idle",since,"未预约已满 "+days+" 天");
    }
    return items.sort((a,b)=>(b.age??-1)-(a.age??-1));
  }
  function openTodos(type="hold",days=7,page=0){
    const service=hasRole("service");
    if(!service&&!hasRole("ops"))return toast("没有查看待办的权限");
    const labels={hold:"待客服确认",...(service?{rejected:"审核被拒绝",failed:"预约失败 / 待核实",idle:"长期未预约"}:{})};
    const all=todoRows(days),rows=all.filter(x=>x.type===type);
    const tabs=Object.entries(labels).map(([key,label])=>`<button class="btn small ${key===type?"primary":""}" onclick="App.openTodos('${key}',${days})">${label} ${all.filter(x=>x.type===key).length}</button>`).join("");
    const help=type==="hold"?"按临时占用时间排序，满 2 小时提醒，满 24 小时标红。不会自动释放。":type==="failed"?"仅记录本页面会话的提交异常。网络中断时请先刷新核对结果。":type==="idle"?"从创建或最近一次恢复待预约起算，缺少时间的旧记录不计入。":"列出尚未重新预约的拒绝记录，以及仍保留原时段的改期拒绝记录。";
    const filter=type==="idle"?`<select class="select" aria-label="等待天数" onchange="App.openTodos('idle',Number(this.value))">${[3,7,14,30].map(n=>`<option value="${n}" ${n===days?"selected":""}>满 ${n} 天</option>`).join("")}</select>`:"";
    const list=rows.slice(page*20,page*20+20).map(({c,b,reason,time,age})=>`<div class="v23-item"><div><strong>${esc(c.number)}</strong> · ${esc(warehouse(c.warehouse).name)}
       <span class="sub">${esc(time||"时间未记录")} · ${esc(reason)}</span></div>
       ${type==="hold"?`<span class="badge ${age>=1440?"bad":age>=120?"wait":"neutral"}">${age===null?"时长未知":"已等待 "+reviewWaitingLabel({createdAt:time})}</span>`:""}
       ${service?(b?.status==="confirmed"?`<button class="btn primary small" value="${esc(b.id)}" onclick="App.openMove(this.value)">重新改期</button>`:b?`<button class="btn primary small" onclick="App.acceptReschedule('${b.id}')">接受</button><button class="btn small" onclick="App.rejectReschedule('${b.id}')">拒绝</button>`:`<button class="btn primary small" value="${esc(c.id)}" onclick="App.openBooking(this.value)">预约</button>`):""}
       <button class="btn small" value="${esc(c.id)}" onclick="App.closeModal();App.openDetail(this.value)">详情</button></div>`).join("");
    const pager=rows.length>20?`<button class="btn small" ${page?"":"disabled"} onclick="App.openTodos('${type}',${days},${page-1})">上一页</button><span>${page+1} / ${Math.ceil(rows.length/20)}</span><button class="btn small" ${(page+1)*20>=rows.length?"disabled":""} onclick="App.openTodos('${type}',${days},${page+1})">下一页</button>`:"";
    openModal(service?"客服待办":"临时占用提醒",`<div class="v23-strip">${tabs}${filter}</div><p class="v23-note">${help}</p>${list||'<div class="empty">暂无符合条件的货柜</div>'}`,pager,true);
  }
  function quickActions(){
    refreshMessages();
    const el=$("#quick-actions");if(!el)return;
    const holds=data.bookings.filter(b=>b.status==="reschedule_pending"&&readableBox(container(b.containerId)));
    const overdue=holds.filter(b=>(reviewWaitingMinutes({createdAt:b.history?.find(h=>h.title==="运营指定新日期")?.time})??0)>=120);
    el.innerHTML=`<button class="btn small" onclick="App.openLookup()" title="搜索货柜、客户或预约" aria-keyshortcuts="Control+k">查柜 <kbd>Ctrl K</kbd></button>${hasRole("service")||hasRole("ops")?`<button class="btn small ${overdue.length?"v23-alert":""}" onclick="App.openTodos()">${hasRole("service")?"待办":"临时占用"}${overdue.length?" · 超时 "+overdue.length:""}</button>`:""}`;
  }

  function shiftDay(iso,n){
    const stamp=new Date(iso+"T12:00:00Z");stamp.setUTCDate(stamp.getUTCDate()+n);
    return stamp.toISOString().slice(0,10);
  }
  function weeklyPicker(m){
    const start=m.dates[0]||plusDays(1);
    return `<details class="v23-period"><summary>按星期批量选择日期</summary>
      <div class="form-grid v23-gap"><label>开始日期<input type="date" class="input" id="period-start" min="${plusDays(0)}" value="${start}"></label>
      <label>结束日期<input type="date" class="input" id="period-end" value="${shiftDay(start,27)}"></label></div>
      <div class="v23-strip">${Array.from("一二三四五六日",(day,i)=>`<label><input name="period-week" type="checkbox" value="${(i+1)%7}" ${i<5?"checked":""}> 周${day}</label>`).join("")}</div>
      <label>排除日期（可选）<input class="input" id="period-skip" placeholder="YYYY-MM-DD，多个日期用逗号分隔"></label>
      <div class="v23-strip"><button type="button" class="btn small" onclick="App.generateDates()">生成并替换所选日期</button><small>最多 366 天，仅修改草稿，可继续在日历上增减。</small></div></details>`;
  }
  function generateDates(){
    if(!hasRole("ops"))return;
    const from=val("#period-start"),until=val("#period-end"),skip=val("#period-skip").split(/[，,\s]+/).filter(Boolean);
    const week=$$('input[name="period-week"]:checked').map(x=>Number(x.value));
    if(!isValidIsoDate(from)||from<plusDays(0))return fieldError("#period-start","请选择今天或以后的日期");
    if(!isValidIsoDate(until)||until<from||until>shiftDay(from,365))return fieldError("#period-end","结束日期须在开始日期起 366 天内");
    if(skip.some(x=>!isValidIsoDate(x)||x<from||x>until))return fieldError("#period-skip","排除日期必须是所选范围内的有效日期");
    const dates=[];
    for(let d=from;d<=until;d=shiftDay(d,1)){
      if(week.includes(new Date(d+"T12:00:00Z").getUTCDay())&&!skip.includes(d))dates.push(d);
      if(d===until)break;
    }
    if(!dates.length)return toast("没有匹配的日期，请检查星期和排除日期");
    captureSlotMeta();Object.assign(session.slotMeta,{dates,calendarMonth:dates[0].slice(0,7)});renderSlotModal();
  }
  function reservedDays(wid){
    const links=new Set(data.bookings.flatMap(b=>[b.slotId,b.changeRequest?.slotId]));
    return new Set(data.slots.filter(t=>t.warehouse===wid&&links.has(t.id)).map(t=>t.date));
  }
  function openSlotCopy(wid,source){
    if(!hasRole("ops")||!canAccessWarehouse(wid)||!warehouse(wid)?.active)return toast("无权为该仓库配置时段");
    session.slotCopy={wid,source};
    openModal("复制 Slot 配置",`<div class="notice"><strong>${esc(warehouse(wid).name)}</strong>从 ${source} 开始，按日期顺序复制普通时段、启停状态、容量和客户限额。不会复制预约。</div>
      <div class="form-grid v23-gap"><label>复制范围<select id="copy-span" class="select" onchange="App.previewCopy()"><option value="1">当天</option><option value="7">连续七天（跳过无配置日）</option></select></label>
      <label>目标起始日期<input id="copy-start" class="input" type="date" min="${plusDays(0)}" value="${shiftDay(source,7)>=plusDays(0)?shiftDay(source,7):plusDays(1)}" onchange="App.previewCopy()"></label></div>
      <div id="copy-preview" aria-live="polite" class="v23-gap"></div>`,
      '<button class="btn" onclick="App.closeModal()">取消</button><button id="copy-confirm" disabled class="btn primary" onclick="App.applyCopy()">确认复制</button>',true);
    previewCopy();
  }
  function copyPlan(){
    const {wid,source}=session.slotCopy,span=Number(val("#copy-span")),start=val("#copy-start");
    if(!hasRole("ops")||!canAccessWarehouse(wid)||!warehouse(wid)?.active)throw Error("当前仓库不可用");
    if(![1,7].includes(span)||!isValidIsoDate(start)||start<plusDays(0)||start>"9999-12-25")throw Error("请选有效目标日期");
    if(start<=shiftDay(source,span-1)&&shiftDay(start,span-1)>=source)throw Error("目标日期与来源日期不能重叠");
    const days=[],locked=reservedDays(wid);
    for(let i=0;i<span;i++){
      const from=shiftDay(source,i),date=shiftDay(start,i),rows=slotDayRows(wid,from);
      if(!rows.length)continue;
      const prefix=dailyKey(wid,from)+"|",limits=Object.entries(data.dailyLimits).filter(([k])=>k.startsWith(prefix)).map(([k,n])=>[k.slice(prefix.length),n]);
      days.push({from,date,rows,limits,total:dailyCap(wid,from),existing:slotDayRows(wid,date),blocked:locked.has(date)});
    }
    if(!days.length)throw Error("来源没有普通 Slot 配置");
    return days;
  }
  function previewCopy(){
    const el=$("#copy-preview"),button=$("#copy-confirm");button.disabled=true;
    try{
      const days=copyPlan(),blocked=days.some(x=>x.blocked),count=days.filter(x=>x.existing.length).length;
      el.innerHTML=`<p class="notice ${blocked||count?"warn":""}">${blocked?"目标有预约记录或待审改期，整批不可复制。":`共 ${days.length} 天，将整日覆盖 ${count} 天原配置。`}</p>`+
        days.map(x=>`<div class="v23-item"><div><strong>${x.from} → ${x.date}</strong>
          <span class="sub">${x.rows.map(t=>esc(t.time)+" × "+Number(t.capacity)+(t.active?"":"（停用）")).join(" · ")}</span>
          <span class="sub">日总量 ${x.total} · ${x.limits.length} 条客户限制</span></div><span class="badge ${x.blocked?"bad":x.existing.length?"wait":"ok"}">${x.blocked?"有预约":x.existing.length?"覆盖":"新增"}</span></div>`).join("");
      session.slotCopy.preview=JSON.stringify(days);button.disabled=blocked;
    }catch(error){el.textContent=error.message}
  }
  function applyCopy(){
    if(recordWritePending||stateDirty||stateWritePromise||syncBlockedByConflict)return toast("请先完成当前同步");
    const {wid,preview}=session.slotCopy;
    let days;
    try{days=copyPlan()}catch{previewCopy();return}
    if(days.some(x=>x.blocked)||preview!==JSON.stringify(days)){previewCopy();return toast("配置已变化，请重新核对")}
    if(days.some(x=>x.existing.length)&&!confirm("将覆盖目标日的全部普通时段、日总量和客户限制，确认继续？"))return;
    const replacing=new Set(days.flatMap(x=>x.existing.map(t=>t.id)));
    data.slots=data.slots.filter(t=>!replacing.has(t.id));
    for(const {date,rows,total,limits} of days){
      const key=dailyKey(wid,date);
      for(const k of Object.keys(data.dailyLimits))if(k.startsWith(key+"|"))delete data.dailyLimits[k];
      for(const [code,n] of limits)data.dailyLimits[limitKey(wid,date,code)]=n;
      data.dailyCaps[key]=total;
      for(const {time,capacity,active} of rows)data.slots.push({id:uid("S"),warehouse:wid,date,time,capacity,active});
    }
    log("复制 Slot 配置",wid+" · "+days.map(x=>x.from+" → "+x.date).join("、"));
    return confirmSharedSave("已复制 "+days.length+" 天配置");
  }

  // Notifications reuse the authorized state. Read markers are local and never submitted with a booking.
  const messageLabels={review:"去审核",confirm:"确认时段",follow:"查看占用",move:"重新改期",book:"去预约",verify:"核对详情",detail:"查看详情",
    arrived:"登记到仓",unloading:"开始卸柜",completed:"完成卸货",departed:"司机离场"};
  function messageRows(){
    if(!session.user||!session.role)return [];
    return BookingNotifications.build({state:data,roles:accountRoles(session.user),userId:session.user.id,
      allowed:canAccessWarehouse,now:berlinDateTimeParts().sortValue,today:plusDays(0),activeStatuses,
      stamp:t=>parseRecordedDateTime(t)?.sortValue,failures:session.bookingFailures,delays:Fulfillment.delays});
  }
  function hideMessagePop(){
    clearTimeout(hideMessagePop.timer);
    const pop=$("#message-pop");if(pop){pop.hidden=true;pop.firstElementChild.textContent=""}
  }
  function resetMessages(){
    session.inbox=null;hideMessagePop();
    if($("#message-center"))closeDrawer();
    const count=$("#message-count");if(count){count.hidden=true;count.textContent=""}
  }
  function refreshMessages(announce=true){
    if(!session.user||!session.role||!$("#message-bell"))return;
    if(!globalThis.BookingNotifications){
      $("#message-bell").disabled=true;$("#message-bell").title="消息组件未加载，请刷新页面";return;
    }
    const key="booking-inbox-v1:"+session.user.id;
    if(session.inbox?.key!==key){
      let read=[];
      try{const items=JSON.parse(localStorage.getItem(key)||"[]");if(Array.isArray(items))read=items}catch{}
      session.inbox={key,read:new Set(read),known:new Set(),tab:"all",page:0,pending:new Map(),hashes:new Map(),sync:"正在获取已读状态"};
    }
    const box=session.inbox,rows=messageRows(),unread=rows.filter(x=>!box.read.has(x.key));
    const fresh=unread.filter(x=>!box.known.has(x.key));
    box.known=new Set(rows.map(x=>x.key));box.rows=rows;
    if(!box.started&&rows.length){box.started=true;syncReceipts(box)}
    else if(box.remote&&rows.some(x=>!box.hashes.has(x.key)))syncReceipts(box,true);
    const count=$("#message-count");
    count.textContent=unread.length>99?"99+":String(unread.length);count.hidden=!unread.length;
    const summary="消息中心，"+unread.length+" 条未读，"+rows.filter(x=>x.task).length+" 条待处理";
    $("#message-bell").setAttribute("aria-label",summary);$("#message-bell").title=summary;
    if($("#message-center"))paintMessages();
    if(!unread.length||$("#message-center"))hideMessagePop();
    else if(announce&&fresh.length&&!document.hidden&&!stateDirty&&!syncBlockedByConflict){
      const pop=$("#message-pop");
      clearTimeout(hideMessagePop.timer);
      pop.firstElementChild.textContent=fresh.length===1?fresh[0].title+" · "+fresh[0].number:`${fresh.length} 条新消息 · ${fresh[0].title} 等`;
      pop.hidden=false;hideMessagePop.timer=setTimeout(hideMessagePop,7000);
    }
  }
  function openMessages(tab="all"){
    if(!session.user||recordWritePending||!globalThis.BookingNotifications)return;
    refreshMessages(false);hideMessagePop();
    const box=session.inbox;if(!box)return;
    box.tab=tab;box.page=0;if(Date.now()-(box.checked||0)>10000)syncReceipts(box);
    openReadOnlyDrawer("消息中心",'<div id="message-center"></div>');paintMessages();
  }
  function paintMessages(){
    const box=session.inbox,el=$("#message-center");if(!box||!el)return;
    const unread=x=>!box.read.has(x.key);
    const tabs=[["all","全部",box.rows],["unread","未读",box.rows.filter(unread)],["task","待处理",box.rows.filter(x=>x.task)],["read","已读",box.rows.filter(x=>!unread(x))],
      ["booking","预约",box.rows.filter(x=>["review","retry","result","idle"].includes(x.kind))],
      ["change","变更",box.rows.filter(x=>["move","change","hold","held"].includes(x.kind))],
      ["risk","异常",box.rows.filter(x=>x.urgent)],["work","仓库",box.rows.filter(x=>["work","delay"].includes(x.kind))],
      ["system","系统",box.rows.filter(x=>x.kind==="failure")],["history","历史",box.rows.filter(x=>!x.task)]];
    const rows=tabs.find(t=>t[0]===box.tab)?.[2]||box.rows,limit=20,pages=Math.max(1,Math.ceil(rows.length/limit));
    box.page=Math.min(box.page,pages-1);
    const start=box.page*limit;
    const item=(x,i)=>{
      const role={warehouse:"仓库",ops:"运营",service:"客服"}[x.role],n=start+i;
      return `<article class="message-item ${unread(x)?"is-unread":""}">
        <div class="message-head"><span class="badge ${x.urgent?"bad":x.task?"info":"neutral"}">${role} · ${x.urgent?"优先 · ":""}${x.task?"待处理":"处理结果"}</span>
        <time>${esc(x.time||"时间未记录")}</time></div>
        <h3>${esc(x.title)}</h3><div><b>${esc(x.number)}</b> · ${esc(x.warehouse)}</div>
        <p>${esc(x.reason)}</p>
        <div class="message-actions"><button class="btn small ${x.task?"primary":""}" onclick="App.useMessage(${n},'action')">${messageLabels[x.action]}</button>
        ${!["detail","verify","follow"].includes(x.action)?`<button class="btn small" onclick="App.useMessage(${n},'detail')">详情</button>`:""}
        <button class="btn small" onclick="App.useMessage(${n},'timeline')">历史流水</button>
        <button class="message-link" onclick="App.useMessage(${n},'read')">${unread(x)?"标为已读":"标为未读"}</button></div>
      </article>`;
    };
    box.filtered=rows;
    const html=`<div class="message-tabs">${tabs.map(([id,title,list])=>`<button class="btn small" aria-pressed="${box.tab===id}" onclick="App.messageTab('${id}')">${title} ${list.length}</button>`).join("")}</div>
      <div class="message-head"><small>${esc(box.sync)} · 已读不影响待办</small><button type="button" class="message-link" ${tabs[1][2].length?"":"disabled"} onclick="App.readAllMessages()">全部已读</button></div>
      ${rows.slice(start,start+limit).map(item).join("")||'<div class="empty"><strong>暂无相关消息</strong>随预约数据同步更新</div>'}
      ${pages>1?`<div class="message-actions"><button class="btn small" ${!box.page?"disabled":""} onclick="App.messageTab('${box.tab}',${box.page-1})">上一页</button>${box.page+1} / ${pages}<button class="btn small" ${box.page+1>=pages?"disabled":""} onclick="App.messageTab('${box.tab}',${box.page+1})">下一页</button></div>`:""}`;
    if(box.html!==html||!el.childElementCount){el.innerHTML=html;box.html=html}
  }
  function messageTab(tab,page=0){
    const box=session.inbox;box.tab=tab;box.page=page;paintMessages();
    const body=$("#message-center")?.closest(".drawer-body");if(body)body.scrollTop=0;
  }
  async function syncReceipts(box,localOnly=false){
    if(box!==session.inbox||box.busy||!session.token)return;
    box.busy=true;
    const hash=async key=>{
      if(!box.hashes.has(key)){
        const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(key));
        box.hashes.set(key,Array.from(new Uint8Array(bytes,0,16),n=>n.toString(16).padStart(2,"0")).join(""));
      }
      return box.hashes.get(key);
    };
    const path="/api/inbox/receipts";
    try{
      do{
        const batch=[...box.pending].slice(0,10000);
        const changes=await Promise.all(batch.map(async ([key,read])=>({key:await hash(key),read})));
        if(session.inbox!==box)return;
        const result=changes.length?await api(path,{method:"PATCH",body:JSON.stringify({changes})}):
          localOnly&&box.remote?{unchanged:true,ok:true}:await api(path+"?rev="+encodeURIComponent(box.rev||""));
        if(session.inbox!==box)return;
        if(!result.ok||(!result.unchanged&&!Array.isArray(result.keys)))throw Error();
        for(const [k,value] of batch)if(box.pending.get(k)===value)box.pending.delete(k);
        if(!result.unchanged){box.remote=new Set(result.keys);box.rev=result.rev}
        const rows=box.rows;
        await Promise.all(rows.map(x=>hash(x.key)));
        if(session.inbox!==box)return;
        for(const {key} of rows){
          if(box.pending.has(key))continue;
          if(box.remote.has(box.hashes.get(key)))box.read.add(key);
          else if(!box.rev&&box.read.has(key))continue;
          else box.read.delete(key);
        }
        if(!localOnly||batch.length)box.checked=Date.now();
        box.sync="已读状态已同步";
        try{localStorage.setItem(box.key,JSON.stringify([...box.read].slice(-10000)))}catch{}
      }while(box.pending.size);
    }catch{box.sync="已读同步失败，稍后重试"}
    finally{
      if(session.inbox===box){refreshMessages(false);box.busy=false}
    }
  }
  function saveReadMarkers(keys){
    const box=session.inbox;
    for(const k of keys)box.pending.set(k,box.read.has(k));
    box.sync="正在同步已读状态";syncReceipts(box);
    const {read,key}=session.inbox;
    try{localStorage.setItem(key,JSON.stringify([...read].slice(-10000)))}catch{toast("本机无法保存已读状态，仅本次登录有效")}
    refreshMessages(false);
  }
  function readAllMessages(){
    const box=session.inbox;
    const keys=box.rows.filter(x=>!box.read.has(x.key)).map(x=>x.key);
    for(const key of keys)box.read.add(key);
    if(keys.length)saveReadMarkers(keys);
  }
  function useMessage(n,mode){
    const box=session.inbox,shown=box?.filtered[n];if(!shown)return;
    const x=messageRows().find(v=>v.key===shown.key);
    if(!x||x.action!==shown.action){refreshMessages(false);return toast("该事项已更新，请查看最新消息")}
    if(mode==="read"&&box.read.has(x.key))box.read.delete(x.key);else box.read.add(x.key);
    saveReadMarkers([x.key]);
    if(mode==="read")return;
    closeDrawer();
    if(mode==="timeline")return openAuditTimeline(x.number);
    if(mode==="detail")return openDetail(x.containerId);
    const id=x.bookingId;
    if(x.action==="review")return openReview(id);
    if(x.action==="book")return openBooking(x.containerId);
    if(x.action==="move")return openMove(id);
    if(x.action==="confirm"){
      const b=data.bookings.find(t=>t.id===id);
      if(!hasRole("service")||b?.status!=="reschedule_pending")return toast("申请已更新");
      return openModal("确认运营指定的新时段",`<div class="notice"><strong>${esc(x.number)}</strong>${esc(x.warehouse)}</div>
        <p>${esc(x.reason)}</p><p class="v23-note">接受后转为正式预约，拒绝后释放临时占用。</p>`,
        `<button class="btn danger" value="${esc(id)}" onclick="App.rejectReschedule(this.value)">拒绝</button><button class="btn primary" value="${esc(id)}" onclick="App.acceptReschedule(this.value)">接受新时段</button>`);
    }
    if(Object.hasOwn(workflowActions,x.action))return openWorkflowAction(id,x.action);
    return openDetail(x.containerId);
  }
  window.addEventListener("storage",event=>{
    const box=session.inbox;if(!box||event.key!==box.key)return;
    try{const keys=JSON.parse(event.newValue||"[]");if(Array.isArray(keys))box.read=new Set(keys)}catch{return}
    refreshMessages(false);
  });
  // Re-evaluate German date / overdue boundaries locally, without another cloud request.
  setInterval(()=>{if(session.user&&!document.hidden&&!recordWritePending)refreshMessages()},60000);


  function listStatus(id){
    const active=bookingForContainer(id);
    if(active)return active.status;
    return data.bookings.findLast(b=>b.containerId===id)?.status==="no_show"?"no_show":"draft";
  }
  function arrivalForm(){
    return `<p id="arrival-check" class="v23-note"></p><section id="abnormal-reason" hidden>
      <label class="field">异常原因（选填）<select id="arrival-reason" class="select"><option value="">未填写</option>${Fulfillment.reasons.map(x=>`<option>${x}</option>`).join("")}</select></label>
      <label class="field v23-gap">补充说明（选填）<textarea class="textarea" maxlength="500" id="arrival-comment"></textarea></label></section>`;
  }
  function updateArrivalForm(s,value){
    const a=s&&Fulfillment.arrival({arrivedAt:value},s);
    $("#abnormal-reason").hidden=!a?.bad;
    $("#arrival-check").textContent=a?[(a.bad?"异常到仓":"正常到仓"),a.elapsed===null?"":a.elapsed===0?"准时":(a.elapsed<0?"提前":"迟到")+Math.abs(a.elapsed)+" 分钟"].filter(Boolean).join(" · "):"";
  }
  function changesPanel(c){
    const events=[];
    for(const b of data.bookings.filter(x=>x.containerId===c.id)){
      const t=slot(b.slotId);if(!t||!canAccessWarehouse(t.warehouse))continue;
      const a=Fulfillment.arrival(b,t);
      if(a?.bad)events.push({title:"异常到仓",time:b.arrivedAt,operatorName:b.arrivedBy,note:[b.arrivalReason||"未填写",b.arrivalComment,a.elapsed===null?"":(a.elapsed<0?"提前":"迟到")+Math.abs(a.elapsed)+" 分钟"].filter(Boolean).join(" · "),id:b.id});
      for(const h of Fulfillment.events(b))events.push({...h,id:b.id});
    }
    if(!events.length)return "";
    return `<section class="history"><h3 class="section-title">预约变更与异常记录</h3>${events.sort((a,b)=>String(b.time).localeCompare(String(a.time))).map(h=>`<div class="history-item"><b>${esc(h.title)}</b><span class="sub">${esc(h.id)}</span><p>${esc(displayDateTime(h.time))} · ${esc(h.operatorName||h.user||"操作人未记录")}</p>
      ${h.fromSlot||h.toSlot?`<p>${esc(h.fromSlot||"—")} → ${esc(h.toSlot||"—")}</p>`:""}<p>${esc(h.changeKind?h.changeReason||h.note||"未填写":h.note||"未填写")}</p></div>`).join("")}</section>`;
  }
  function timeoutFor(b){
    const t=slot(b.slotId);return t&&Fulfillment.delays(b,t,warehouse(t.warehouse))[0];
  }
  function delayTag(b){
    const x=timeoutFor(b);
    return x?`<span class="sub"><span class="badge ${x.level===2?"bad":"wait"}">${x.label} · ${x.age} 分钟</span></span>`:"";
  }
  function fulfillmentSummary(wid){
    const list=operationRows(wid),today=plusDays(0);
    const missed=list.filter(b=>b.status==="no_show"&&b.missedAt?.startsWith(today)).length;
    const abnormal=list.filter(b=>operationDate(b.arrivedAt)===today&&arrivalState(b)==="abnormal").length;
    return `<div class="v23-strip"><b>今日零点爽约 ${missed}</b><span>今日异常到仓 ${abnormal}</span><span>当前超时 ${list.filter(b=>timeoutFor(b)).length}</span>
      <button class="btn small" onclick="App.go('reports')">查看报表</button></div>`;
  }
  // The follow-up panel reads its own revisioned records only on entry or refresh.
  const issueNames={confirmed:"逾时未到仓",abnormal:"异常到仓",miss:"爽约",arrived:"等待卸柜超时",unloading:"卸货超时",completed:"等待离场超时",reject:"改期申请被拒绝"};
  const caseNames={open:"待跟进",active:"跟进中",resolved:"已解决",closed:"已关闭"};
  const steps={claim:"认领",note:"添加记录",resolve:"标记解决",close:"关闭事项"};
  const caseStatus=x=>x.progress==="closed"?"closed":x.done?"resolved":x.progress||"open";
  function caseFilters(){
    return {site:"all",client:"all",kind:"all",status:"all",owner:"all",from:"",to:"",query:""};
  }
  async function loadCases(manual=false){
    const panel=session.follow??={items:[],filters:caseFilters()};
    if(panel.loading||panel.saving)return;
    panel.loading=true;panel.error="";renderCases();
    try{
      if(manual){
        if(health.pending||stateDirty||recordWritePending||syncBlockedByConflict)throw Error("请先处理待同步操作");
        await refreshState();renderShell();
      }
      const result=await api("/api/followups");
      if(panel!==session.follow)return;
      if(result.base!==lastCloudUpdate)throw Error("业务数据已变化，请点击刷新跟进");
      panel.items=result.items;panel.base=result.base;
    }catch(e){panel.error=e.message}
    finally{panel.loading=false;if(panel===session.follow&&session.view==="follow")renderCases()}
  }
  function caseRows(){
    const panel=session.follow;
    if(!panel||panel.base!==lastCloudUpdate)return [];
    const f=panel.filters,bookings=new Map(data.bookings.map(b=>[b.id,b])),slots=new Map(data.slots.map(s=>[s.id,s]));
    const visible=data.bookings.filter(b=>readableBox(container(b.containerId))&&canAccessWarehouse(slots.get(b.slotId)?.warehouse));
    const tracks=Dispatch.tracks(visible,slots);
    const result=[];
    for(const x of panel.items){
      const b=bookings.get(x.bookingId),s=slots.get(b?.slotId),c=container(x.containerId);
      if(!s||s.warehouse!==x.warehouse||!canAccessWarehouse(s.warehouse)||!readableBox(c)||b.containerId!==c.id)continue;
      const progress=caseStatus(x);
      if(f.site!=="all"&&f.site!==s.warehouse||f.client!=="all"&&f.client!==c.customer||
         f.kind!=="all"&&f.kind!==x.kind||f.status!=="all"&&f.status!==progress||
         f.owner!=="all"&&f.owner!==(x.owner?.id||"_")||f.from&&s.date<f.from||f.to&&s.date>f.to||
         !Dispatch.normalize(c.number).includes(Dispatch.normalize(f.query)))continue;
      result.push({x,b,c,s,progress,track:x.kind==="miss"?tracks.get(b.id):null});
    }
    const order=Object.keys(caseNames);
    return result.sort((a,b)=>order.indexOf(a.progress)-order.indexOf(b.progress)||slotText(b.s).localeCompare(slotText(a.s)));
  }
  function changeCases(k,v){
    const panel=session.follow;if(!panel)return;
    if(k==="reset")panel.filters=caseFilters();else panel.filters[k]=v;
    session.pages.follow=1;renderCases();
  }
  function renderCases(){
    const panel=session.follow;
    setHeader("异常跟进","按计划预约日期筛选 · 跟进不改变预约和作业状态",`<button class="btn" onclick="App.loadCases(true)">刷新跟进</button><button class="btn primary" onclick="App.exportCases()">导出跟进</button>`);
    if(!panel)return loadCases();
    if(panel.base&&panel.base!==lastCloudUpdate&&!panel.loading&&!panel.error)return loadCases();
    if(panel.loading){$("#view").innerHTML='<section class="panel empty">正在读取跟进记录…</section>';return}
    if(panel.error||panel.base!==lastCloudUpdate){
      $("#view").innerHTML=`<div class="notice warn">${esc(panel.error||"预约数据已更新，请刷新跟进")} <button class="btn small" onclick="App.loadCases(true)">刷新跟进</button></div>`;return;
    }
    const f=panel.filters,rows=caseRows(),paged=paginateRows("follow",rows);
    const select=(key,name,values)=>`<select class="select" aria-label="${name}" onchange="App.changeCases('${key}',this.value)">${options(values.map(([value,label])=>({value,label})),f[key],"全部"+name)}</select>`;
    const owners=new Map([["_","未认领"]]);for(const x of panel.items)if(x.owner)owners.set(x.owner.id,x.owner.name);
    $("#view").innerHTML=`<section class="panel">
      <div class="toolbar v25-filters">
        <input class="input" type="search" aria-label="筛选柜号" placeholder="搜索柜号，回车查询" value="${esc(f.query)}" onchange="App.changeCases('query',this.value)">
        ${select("site","仓库",accessibleWarehouses().filter(w=>w.active).map(w=>[w.id,w.name]))}
        ${select("client","客户",data.customers.filter(c=>c.active).map(c=>[c.code,c.code+" · "+c.name]))}
        ${select("kind","异常",Object.entries(issueNames))}
        ${select("status","状态",Object.entries(caseNames))}
        ${select("owner","跟进人",[...owners])}
        ${["from","to"].map((k,i)=>`<label>${i?"至":"从"} <input class="input" type="date" value="${esc(f[k])}" onchange="App.changeCases('${k}',this.value)"></label>`).join("")}
        <button class="btn small" onclick="App.changeCases('reset')">重置</button>
      </div>
      <div class="v25-summary">${Object.entries(caseNames).map(([k,name])=>`<span>${name} <strong>${rows.filter(r=>r.progress===k).length}</strong></span>`).join("")}</div>
      ${f.to&&f.from>f.to?'<div class="notice warn">结束日期不能早于开始日期</div>':""}
      ${!rows.length?'<div class="empty">暂无匹配事项</div>':`<div class="table-wrap"><table class="data-table"><thead><tr><th>预约时间</th><th>柜号</th><th>仓库 / 客户</th><th>异常类型</th><th>跟进状态</th><th>跟进人</th><th>最近记录</th><th>操作</th></tr></thead>
        <tbody>${paged.rows.map(({x,b,c,s,progress,track})=>`<tr data-box="${esc(c.id)}"><td>${esc(slotText(s))}</td>
          <td><strong>${esc(c.number)}</strong>${copyIcon(c.number)}<span class="sub">${esc(b.id)}</span></td>
          <td>${esc(warehouse(s.warehouse)?.name)}<span class="sub">${esc(c.customer)}</span></td>
          <td><span class="badge ${["open","active"].includes(progress)?"wait":"neutral"}">${issueNames[x.kind]}</span>${track?`<span class="sub">${track.label} · ${track.list.length} 次重新申请</span>`:""}</td>
          <td><span class="badge ${({open:"wait",active:"info",resolved:"ok",closed:"neutral"})[progress]}">${caseNames[progress]}</span></td><td>${esc(x.owner?.name||"未认领")}</td>
          <td>${esc(x.history?.[0]?.time||"—")}</td><td><button class="btn small" value="${esc(x.key)}" onclick="App.openCase(this.value)">跟进详情</button></td></tr>`).join("")}</tbody></table></div>`}${paged.footer}</section>`;
  }
  function trackPanel(track,b){
    if(!track)return "";
    return `<section class="history"><h3 class="section-title">爽约追踪 · ${track.label}</h3>
      <p>原预约 ${esc(slotText(slot(b.slotId)))} · 爽约判定 ${esc(b.missedAt||"—")}</p>
      <p>重新申请 ${track.list.length} 次 · 首次有效申请间隔 ${track.minutes==null?"—":track.minutes+" 分钟"} · 最终到仓 ${esc(track.arrival||"—")}</p>
      ${track.list.map(x=>`<div class="history-item"><b>${esc(slotText(slot(x.slotId)))}</b> ${badge(x.status,x.super)}<p>申请 ${esc(x.createdAt||"—")} · ${esc(x.id)}</p></div>`).join("")}</section>`;
  }
  function openCase(key){
    const row=caseRows().find(r=>r.x.key===key);
    if(!row)return toast("请先刷新跟进列表");
    const {x,b,c,s,progress,track}=row;
    const actions=progress==="closed"?[]:progress==="resolved"?["note","close"]:["claim","note","resolve"];
    openReadOnlyDrawer(c.number+" · "+issueNames[x.kind],`<p>${esc(warehouse(s.warehouse).name)} · ${esc(c.customer)} · ${esc(slotText(s))}</p>
      <div class="v23-strip">${badge(b.status,b.super)}${hitActions(c,b)}</div>
      ${trackPanel(track,b)}
      <h3 class="section-title">${caseNames[progress]} · ${esc(x.owner?.name||"未认领")}</h3>
      ${x.done?'<p class="sub">原异常条件已解除，保留已有跟进记录。</p>':""}
      ${actions.length?`<textarea class="input" id="case-note" maxlength="500" placeholder="跟进备注（可选）" aria-label="跟进备注"></textarea>
      <div class="row-actions">${actions.map(a=>`<button class="btn small" type="button" data-action="${a}" value="${esc(x.key)}" onclick="App.saveCase(this.value,this.dataset.action)">${a==="claim"&&x.owner?"重新认领":steps[a]}</button>`).join("")}</div><p id="case-error" role="alert"></p>`:""}
      <section class="history"><h3 class="section-title">跟进记录</h3>${(x.history||[]).map(h=>`<div class="history-item"><b>${steps[h.action]} · ${esc(h.actor.name)}</b><p>${esc(h.time)} ${esc(h.note)}</p></div>`).join("")||'<p class="sub">尚无人工记录</p>'}</section>`);
  }
  async function saveCase(key,action){
    const panel=session.follow,field=$("#case-note");
    if(!field||!panel||panel.saving)return;
    const x=panel.items.find(item=>item.key===key);
    if(!x||panel.base!==lastCloudUpdate)return toast("请先刷新跟进列表");
    const note=field.value.trim();
    if(action==="note"&&!note)return toast("请先输入跟进内容");
    if(action==="claim"&&x.owner&&x.owner.id!==session.user.id&&!confirm("该事项已由其他人认领，确认接手？"))return;
    if(action==="close"&&!confirm("关闭后将保留历史且不可继续填写，确认关闭？"))return;
    panel.saving=true;field.disabled=true;
    const buttons=$$("#drawer [data-action]");buttons.forEach(el=>el.disabled=true);
    const user=session.user;
    try{
      const result=await api("/api/followups",{method:"PATCH",body:JSON.stringify({key,rev:x.rev||"",base:panel.base,action,note})});
      if(panel!==session.follow||session.user?.id!==user.id)return;
      Object.assign(x,result.row);if(session.view==="follow")renderCases();
      if(field.isConnected)openCase(key);toast("跟进已保存");
    }catch(e){if(field.isConnected)$("#case-error").textContent=e.message+"，请核对后重试";else toast(e.message)}
    finally{panel.saving=false;field.disabled=false;buttons.forEach(el=>el.disabled=false)}
  }
  function exportCases(){
    if(session.follow?.error||session.follow?.loading)return toast("请先刷新跟进列表");
    sheet("异常跟进",["柜号","预约编号","仓库","客户","计划时间","异常","跟进状态","跟进人","最近跟进","跟进记录","爽约后续","重新申请次数","下次预约","申请间隔(分)","最终到仓"],
      caseRows().map(({x,b,c,s,progress,track})=>[c.number,b.id,warehouse(s.warehouse).name,c.customer,slotText(s),issueNames[x.kind],caseNames[progress],x.owner?.name,x.history?.[0]?.time,
        (x.history||[]).map(h=>[h.time,h.actor.name,steps[h.action],h.note].join(" ")).join("\n").slice(0,32767),
        track?.label,track?.list.length,track?.next&&slotText(track.next),track?.minutes,track?.arrival]));
  }
  function openTimers(id){
    if(!isIT()||!warehouse(id))return;
    const w=warehouse(id),t=w.timers||Fulfillment.defaults;
    openModal("作业超时提醒",`<div class="notice">${esc(w.name)} · 以分钟为单位，仅提醒，不改变作业状态。关闭提醒不影响到仓判定。</div>
      <label class="v23-strip"><input type="checkbox" id="timers-enabled" ${t.enabled?"checked":""}>启用本仓提醒</label>
      ${Object.entries(Fulfillment.stageNames).map(([k,label])=>`<h3 class="section-title">${label}</h3><div class="form-grid">${["黄色提醒","红色提醒"].map((name,i)=>`<label class="field">${name}<input id="delay-${k}-${i}" type="number" min="1" max="10080" class="input" value="${Number(t[k][i])}"></label>`).join("")}</div>`).join("")}`,
      `<button class="btn" onclick="App.closeModal()">取消</button><button class="btn primary" value="${esc(id)}" onclick="App.saveTimers(this.value)">保存设置</button>`);
  }
  async function saveTimers(id){
    if(!isIT()||recordWritePending)return;
    const timers={enabled:$("#timers-enabled").checked};
    for(const k of Object.keys(Fulfillment.stageNames)){
      const pair=[0,1].map(i=>Number(val("#delay-"+k+"-"+i)));
      if(pair.some(v=>!Number.isInteger(v)||v<1||v>10080)||pair[0]>=pair[1])return toast("请输入 1–10080 之间的整数，红色阈值应大于黄色阈值");
      timers[k]=pair;
    }
    try{
      await saveCloudRecord("/api/warehouses/"+encodeURIComponent(id)+"/status",{payload:{changes:{timers}},collection:"warehouses"});
      closeModal();render();toast("超时设置已保存");
    }catch(error){toast(error.message,"error")}
  }

  function reportFilters(){
    const today=plusDays(0);
    return session.reports??={from:today.slice(0,7)+"-01",to:today,warehouse:"all",customer:"all",type:"all",grain:"day",index:0,drill:-1};
  }
  function reportData(){
    const q=reportFilters();
    if(!isValidIsoDate(q.from)||!isValidIsoDate(q.to)||q.from>q.to)return null;
    return Fulfillment.analyze(data,{...q,labels:statusMap},canAccessWarehouse);
  }
  function changeReport(k,value){
    const q=reportFilters();
    if(!Object.hasOwn(q,k))return;
    if(k==="drill"){q.drill=Number(value);q.index=[1,1,4,5,6,6][q.drill]}
    else {q[k]=k==="index"?Number(value):value;q.drill=-1}session.pages.reports=1;renderReports();
  }
  const drillLabels=["计划预约","实际到仓","已爽约","异常到仓","生效改期","取消预约"];
  function reportSelection(report,q){
    const [title,head,rows]=report.sheets[q.index];
    return q.drill<0?[title,head,rows]:[drillLabels[q.drill],head,report.details[q.drill]];
  }
  function renderReports(){
    const q=reportFilters(),w=accessibleWarehouses().filter(x=>x.active!==false);
    if(!w.some(x=>x.id===q.warehouse))q.warehouse="all";
    const codes=new Set(data.containers.filter(c=>canAccessWarehouse(c.warehouse)&&isContainerVisible(c)).map(c=>c.customer));
    if(!codes.has(q.customer))q.customer="all";
    const report=reportData();
    const choices=(k,title,items)=>`<label>${title}<select class="select" id="report-${k}" onchange="App.changeReport('${k}',this.value)">${items.map(([value,label])=>`<option value="${esc(value)}" ${q[k]===value?"selected":""}>${esc(label)}</option>`).join("")}</select></label>`;
    const date=(k,title)=>`<label>${title}<input class="input" id="report-${k}" type="date" value="${esc(q[k])}" onchange="App.changeReport('${k}',this.value)"></label>`;
    setHeader("预约报表","德国时间 · 限当前账号已授权仓库",`<button class="btn" onclick="App.exportReports(false)" ${!report?"disabled":""}>导出当前表</button><button class="btn primary" onclick="App.exportReports(true)" ${!report?"disabled":""}>导出综合 Excel</button>`);
    const filters=`<section class="panel report-filter">${date("from","开始日期")}${date("to","结束日期")}
      ${choices("warehouse","仓库",[["all","全部仓库"],...w.map(x=>[x.id,x.name])])}
      ${choices("customer","客户",[["all","全部客户"],...[...codes].sort().map(x=>[x,x])])}
      ${choices("type","预约类型",[["all","全部类型"],["ordinary","普通预约"],["super","超级预约"]])}
      ${choices("grain","汇总粒度",[["day","按日"],["week","按周（周一起）"],["month","按月"]])}</section>`;
    if(!report){$("#view").innerHTML=filters+'<div class="notice warn">请填写完整日期，开始日期不能晚于结束日期。</div>';return}
    const {sheets,total:t}=report,[title,head,rows]=reportSelection(report,q),paged=paginateRows("reports",rows);
    const cards=[["计划预约",t.planned,1],["实际到仓",t.actual,1],["已爽约",t.missed,4],["异常到仓",t.abnormal,5],["生效改期",t.move,6],["取消预约",t.cancel,6]];
    const note=q.drill>=0?title+"明细 · "+(q.drill===1?"按实际到仓日":q.drill>=4?"按变更发生日":"按计划日")+"，点击下列表签可返回完整报表。":["按计划日统计履约，到仓和完成按实际时间，变更按事件时间。周汇总显示周一日期。","按计划日期，含取消、待审等全部状态。","按计划日统计。履约率和爽约率仅用有到仓判定或已爽约的预约作分母。准时率以有效到仓判定为分母。","按计划日期，时长单位为分钟。缺失或夏令时歧义不计。","按原预约日期统计，后续重约不覆盖历史记录。","偏差为实际到仓减预约时间，负数表示提前。","按变更发生日期，历史缺失字段以横线显示。","仓库整体每日容量和占用，含临时占用、历史爽约及超级预约，不按客户或类型拆分。","按计划日统计，按当前仓库阈值计算，含已结束环节。","按计划日统计，平均值仅使用完整有效时长。作业超时率不含逾时未到仓。"][q.index];
    const fmt=(v,i)=>v==null?"—":typeof v==="number"&&head[i].endsWith("率")?(v*100).toFixed(1)+"%":esc(v);
    const tags=new Map();if(q.index===5)for(const row of rows)tags.set(row[7],(tags.get(row[7])||0)+1);
    const table=rows.length?`<div class="table-wrap"><table class="data-table"><thead><tr>${head.map(x=>`<th>${x}</th>`).join("")}</tr></thead><tbody>${paged.rows.map(row=>`<tr>${row.map((v,i)=>`<td>${i===0&&head[0]==="柜号"?`<button class="link-button" onclick="App.openAuditTimeline(this.value)" value="${esc(v)}">${esc(v)}</button>`:fmt(v,i)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`:'<div class="empty">当前筛选条件下暂无有效数据</div>';
    $("#view").innerHTML=filters+`<div class="report-kpi">${cards.map(([label,n],i)=>`<button class="report-card" aria-pressed="${q.drill===i}" onclick="App.changeReport('drill',${i})"><span>${label}</span><strong>${n}</strong></button>`).join("")}</div>
      <section class="panel"><div class="report-tabs">${sheets.map(([name],i)=>`<button class="btn small ${i===q.index?"primary":""}" onclick="App.changeReport('index',${i})">${name}</button>`).join("")}</div>
      <div class="report-note">${note}${[...tags].map(([k,n])=>` <span class="badge info">${esc(k)} ${n}</span>`).join("")}</div>${table}${paged.footer}</section>`;
  }
  function exportReports(all){
    const q=reportFilters(),report=reportData();if(!report)return toast("请检查统计日期");
    try{
      const lib=requireXlsx(),book=lib.utils.book_new(),parts=all?report.sheets:[reportSelection(report,q)];
      for(const [title,head,rows] of parts){
        const ws=lib.utils.aoa_to_sheet([head,...rows.map(row=>row.map(v=>typeof v==="string"?v.slice(0,32767):v))]);
        const widths=head.map(x=>Math.max(13,x.length*2+4));
        rows.forEach((row,i)=>row.forEach((v,j)=>{
          widths[j]=Math.min(54,Math.max(widths[j],String(v??"").replace(/[^\x00-\xff]/g,"XX").length+3));
          if(typeof v==="number"&&head[j].endsWith("率"))ws[lib.utils.encode_cell({r:i+1,c:j})].z="0.0%";
        }));
        ws["!cols"]=widths.map(wch=>({wch}));ws["!autofilter"]={ref:ws["!ref"]};
        lib.utils.book_append_sheet(book,ws,title);
      }
      // SheetJS Community Edition omits frozen panes. Patch just the workbook view XML.
      const zip=lib.CFB.read(new Uint8Array(lib.write(book,{type:"array",bookType:"xlsx"})),{type:"array"});
      let count=0;
      zip.FullPaths.forEach((path,i)=>{
        if(!/worksheets\/sheet\d+\.xml$/.test(path))return;
        const file=zip.FileIndex[i],xml=new TextDecoder().decode(file.content);
        const frozen=xml.replace(/<sheetViews>[\s\S]*?<\/sheetViews>/,'<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>');
        if(!frozen.includes('state="frozen"'))throw Error("冻结表头失败");
        file.content=new TextEncoder().encode(frozen);file.size=file.content.length;count++;
      });
      if(count!==parts.length)throw Error("工作表数量异常");
      const bytes=lib.CFB.write(zip,{fileType:"zip",type:"array",compression:true});
      const a=document.createElement("a");
      a.href=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
      a.download=(all?"货柜预约运营报表":parts[0][0])+"_"+q.from+"_"+q.to+".xlsx";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }catch(e){toast("导出失败："+e.message,"error")}
  }
  document.addEventListener("keydown",e=>{
    if(session.user&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){
      e.preventDefault();if($("#modal").classList.contains("is-hidden")&&$("#drawer").classList.contains("is-hidden"))openLookup();
    }
  });
  Object.assign(window.App,{openBatchResult,loadCases,openCase,saveCase,changeCases,exportCases,checkCloud,copyValue,openBatchLookup,queryBatch,locateBooking,switchCalendar,showSlot,clearReviewFilters,changeReport,exportReports,openTimers,saveTimers,openMessages,messageTab,readAllMessages,useMessage,hideMessagePop,openSlotCopy,previewCopy,applyCopy,generateDates,downloadBookingErrors,openLookup,lookupBoxes,openTodos,pickRecommendation,openMove,submitMove,decideMove,clearTaskFilters,showOverdueTasks});
  $("#modal").addEventListener("keydown",trapDialogTab);$("#drawer").addEventListener("keydown",trapDialogTab);
  $("#sync-retry").addEventListener("click",checkCloud);
  $("#sync-status").addEventListener("click",openSyncDiagnostics);
  window.addEventListener("offline",paintNetwork);
  window.addEventListener("online",()=>{paintNetwork();if(session.user&&!document.hidden&&!health.pending)pollCloudState()});
  $("#profile-details").addEventListener("click",openProfileDetails);
  $("#profile-sync").addEventListener("click",openSyncDiagnostics);
  $("#profile-logout").addEventListener("click",()=>{closeProfileMenu();logout()});
  $("#profile-popover").addEventListener("keydown",event=>{if(!["ArrowDown","ArrowUp","Home","End"].includes(event.key))return;event.preventDefault();const items=[$("#profile-details"),$("#profile-sync"),$("#profile-logout")],current=items.indexOf(document.activeElement);const next=event.key==="Home"?0:event.key==="End"?items.length-1:event.key==="ArrowDown"?(current+1)%items.length:(current-1+items.length)%items.length;items[next]?.focus()});
  document.addEventListener("click",event=>{if(!event.target.closest?.("#profile-menu"))closeProfileMenu()});
  document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!$("#profile-popover").classList.contains("is-hidden")){closeProfileMenu();$("#profile-button").focus()}});
  for(const eventName of ["input","change"])document.addEventListener(eventName,event=>{const field=event.target;if(field?.matches?.("input,textarea,select")&&field.closest("#view,#modal,#drawer,#login-screen"))editedFields.add(field)});
  $("#mobile-menu").addEventListener("click",()=>{const open=$(".sidebar").classList.toggle("open");$("#mobile-menu").setAttribute("aria-expanded",String(open));document.body.classList.toggle("mobile-nav-open",open)});$("#sidebar-scrim").addEventListener("click",()=>{$(".sidebar").classList.remove("open");document.body.classList.remove("mobile-nav-open");$("#mobile-menu").setAttribute("aria-expanded","false")});$("#sidebar-collapse").addEventListener("click",()=>{const collapsed=$("#app").classList.toggle("sidebar-collapsed");$("#sidebar-collapse").setAttribute("aria-label",collapsed?"展开导航":"折叠导航");$("#sidebar-collapse").title=collapsed?"展开导航":"折叠导航"});$("#modal").addEventListener("click",e=>{if(e.target.id==="modal")closeModal()});$("#drawer").addEventListener("click",e=>{if(e.target.id==="drawer")closeDrawer()});document.addEventListener("click",e=>{if(!e.target.closest?.(".search-wrap")){const box=$("#super-results"),input=$("#super-search");box?.classList.remove("open");input?.setAttribute("aria-expanded","false")}});document.addEventListener("keydown",e=>{if(e.key==="Escape"){closeModal();closeDrawer();$(".sidebar").classList.remove("open");document.body.classList.remove("mobile-nav-open");$("#mobile-menu").setAttribute("aria-expanded","false")}});document.addEventListener("visibilitychange",handleVisibilityChange);const iconObserver=new MutationObserver(changes=>{for(const change of changes)for(const node of change.addedNodes)if(node.nodeType===Node.ELEMENT_NODE)decorateActionIcons(node)});iconObserver.observe(document.body,{childList:true,subtree:true});showLogin();decorateActionIcons(document);registerWebMCP();startVersionChecks();
})();
