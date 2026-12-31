import {knownRaid} from './bandit-state.mjs';
import {coordinatedOrderError} from './ai-policy/faction-coordination.mjs';
import {pendingAidDeployments} from './ai-policy/resource-commitments.mjs';
import {reconcileStaffingExecution} from './strategic-staffing.mjs';
import {domesticAssignmentError} from './domestic-staffing.mjs';
import {dispatchScout,scoutDispatchError,recallScout} from './scouting.mjs';
import {validScoutRoute,scoutRoute} from './scouting-state.mjs';
import {validMapRoute,threatenedTransportRoute} from './strategic-movement.mjs';
import {armySupplyCapacity} from './army-supply.mjs';
import {intelligenceWorld} from './strategic-vision.mjs';
import {mapNode} from './road-network.mjs';
import {playerFaction,isAIControlled,isPlayerControlled} from './player-faction.mjs';
import {strategicDepartureError} from './ai-policy/departure.mjs';
import {lastFrontlineDefender} from './ai-policy/frontline-garrison.mjs';
import {missionOfficer,missionUnits,residentOfficer,queuedMarchArmy} from './city-personnel.mjs';
import {recallOfficerMission,isTransport} from './personnel-journey.mjs';
import {missionStatus} from './officer-missions.mjs';
import {DIRECTIONS} from './domestic-designs.mjs';
import {TECHS} from './city-technology.mjs';
import {turnPlan} from './turn-planning.mjs';
import {validAdviceCode} from './domestic-incidents.mjs';
import {assignmentFor,actionName} from './domestic-state.mjs';
import {assignDomestic,dismissDomestic,interruptDomesticWork,cancelOrdersFor,removeDomesticOrder,recordDomesticOrder} from './domestic-appointments.mjs';
import {appointGovernor,transferOfficer,governorDismissalLoss} from './campaign-personnel.mjs';
import {prepareDepartureUnits} from './campaign-muster.mjs';
import {expeditionError,launchExpedition,orderCampaignArmy,holdCampaignArmy} from './campaign-armies.mjs';
import {isPlanning,armyBattle} from './campaign-state.mjs';
import {findCampaignRoute} from './campaign-routes.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {requestDiplomaticInterruption,clearDiplomaticAppointments} from './diplomatic-operations.mjs';

export {armyWaitingOrder} from './campaign-state.mjs';

const town=mapNode;
const requestedCarry=(s,q)=>armySupplyCapacity(q.officerIds.flatMap(id=>{const u=town(s,q.cityId).units.find(u=>u.id===id);return u?[{...u,troops:q.troops?.[id]??u.troops}]:[];}));
export function strategicOrderLabel(s,q){
 if(q.kind==='hold')return '就地驻守';
 if(q.kind==='scout')return `侦察${town(s,q.target)?.name||'目标据点'}`;
 if(q.kind==='expedition'&&q.banditTarget)return '讨伐'+(knownRaid(s,q.banditTarget,q.target,q.faction)?.name||'贼寨');
 if(q.kind==='expedition')return `编组出征${town(s,q.target)?.name||'目标据点'}`;
 if(q.kind==='march')return `${q.reverse?'原路折返，前往':'前往'}${town(s,q.target)?.name||'目标据点'}`;
 if(q.kind==='transfer')return `调任${town(s,q.target)?.name||'目标据点'}`;
 return q.kind==='dismiss'?'解除内政委任':`改任${DIRECTIONS[q.direction]}`;
}
export function currentDomesticWork(s,id){
 const a=assignmentFor(s,id),x=a?.action,c=a&&town(s,a.cityId);
 return x?{officerId:id,name:OFFICER_BY_ID[id].name,actionId:x.id,cityId:c.id,key:x.key,title:actionName(c,x.key)+(missionOfficer(s,id)?' · '+missionStatus(missionOfficer(s,id).unit.mission):''),target:TECHS[x.targetId]?.name||town(s,x.targetId)?.name||OFFICER_BY_ID[x.targetId]?.name||'',remaining:x.remaining,paused:x.paused,cost:x.cost}:null;
}
function normalize(s,command){
 if(command.kind==='scout')return {kind:'scout',cityId:command.cityId,officerIds:[...new Set(command.officerIds||[])],target:command.target,...(command.route?{route:[...command.route]}:{})};
 if(command.kind==='expedition')return {kind:'expedition',cityId:command.cityId,officerIds:[...new Set(command.officerIds||[])],leader:command.leader,advisor:command.advisor,target:command.target,...(command.banditTarget?{banditTarget:command.banditTarget}:{}),policy:command.policy||'auto',...(command.route?{route:[...command.route]}:{}),...(command.notBeforeDay!==undefined?{notBeforeDay:command.notBeforeDay}:{}),minSupply:command.minSupply??0};
 if(command.kind==='march'){
  const a=s.armies.find(a=>a.id===command.armyId);
  return {kind:'march',...(command.reverse===true?{reverse:true}:{}),armyId:command.armyId,cityId:a?.location,officerIds:a?.units.map(u=>u.id)||[],target:command.target,policy:command.policy||'auto',...(command.route?{route:[...command.route]}:{})};
 }
 return {kind:command.kind,cityId:command.cityId,officerIds:[...new Set(command.officerIds||[])],...(command.kind==='assign'?{direction:command.direction}:command.kind==='transfer'?{target:command.target,cargo:{gold:0,grain:0,manpower:0,...command.cargo},relay:command.relay||null,cycles:command.cycles||0,safeOnly:command.safeOnly===true,...(command.route?{route:[...command.route]}:{})}:{})};
}
function check(s,q){
 if(q.kind==='transfer'&&q.target!==q.cityId&&q.officerIds.length===1&&isAIControlled(s,q.faction)){
  const from=town(s,q.cityId);
  if(from?.owner===q.faction&&lastFrontlineDefender(s,from,q.officerIds[0],q.cargo))return '前线尚无其他可接防的守军，暂缓调任';
 }
 return checkEligibility(s,q);
}
function checkEligibility(s,q){
 const faction=q.faction;
 if(q.kind==='scout')return q.officerIds.length!==1?'请选择一名执行人':scoutDispatchError(s,q.cityId,q.officerIds[0],q.target,{faction,scheduled:true,route:q.route,reassign:true});
 if(q.officerIds.some(id=>missionOfficer(s,id))){const local=structuredClone(s);for(const u of missionUnits(local))delete u.mission;return checkEligibility(local,q);}
 if(s.finished)return '本局已结束';
 if(!['assign','march','expedition','transfer','dismiss','scout'].includes(q.kind)||!q.officerIds.length)return '命令或武将无效';
 if(q.officerIds.some(id=>residentOfficer(s,id)?.unit.scouting))return '该武将正在负责侦察，请先停止侦察';
 if(q.kind==='expedition'){const error=expeditionError(s,q,{scheduled:true,faction});if(error)return error;if(!Number.isSafeInteger(q.minSupply)||q.minSupply<0||q.minSupply>requestedCarry(s,q))return '携粮要求无效';return town(s,q.cityId).grain<q.minSupply?'粮草未达到出征要求':null;}
 if(q.kind==='march'){
  const a=s.armies.find(a=>a.id===q.armyId);
  if(!a||a.disbanded||a.faction!==faction||a.location!==q.cityId)return '军团已不在原处';
  if(a.units.length!==q.officerIds.length||a.units.some(u=>!q.officerIds.includes(u.id)))return '军团编制已变化，请重新下令';
  if(armyBattle(s,a.id))return '军团正在交战';
  if(!town(s,q.target)||!['auto','main'].includes(q.policy))return '目标或道路选择无效';
  if(q.target!==a.location&&a.units.filter(u=>u.troops>0).length>10)return '出征军团最多10队，请先拆分';
  if(!a.units.some(u=>u.troops>0))return '请先征募兵员';
  if(q.reverse&&!a.travel)return '军团已不在行军路段，请重新下令';
  const from=(q.reverse?a.travel?.from:a.travel?.to)||a.location;
  if(q.route!==undefined&&!validMapRoute(s,from,q.target,q.route))return '所选道路不连续或已失效';
  if(!findCampaignRoute(s,from,q.target,null,q.policy))return '道路不通';
  return null;
 }
 const c=town(s,q.cityId);if(c?.owner!==faction)return '原据点已不属于己方';
 if(q.kind==='assign'){const error=domesticAssignmentError(s,q.cityId,q.direction,q.officerIds);if(error)return error;}
 if(q.kind==='transfer'&&(q.officerIds.length!==1||town(s,q.target)?.owner!==faction))return '调任目标无效';
 for(const id of q.officerIds){
  const o=residentOfficer(s,id);if(!o||o.faction!==faction||o.location!==q.cityId)return '武将已离开原据点';
  if(q.kind==='dismiss'&&!assignmentFor(s,id))return '武将已解除委任';
  if(q.kind==='transfer'){
   if(isAIControlled(s,faction)&&(o.cityUnit&&o.unit.troops>0||s.campaign.ai?.staffing.some(p=>p.officerId===id))){const guard=strategicDepartureError(s,q);if(guard)return guard;}
   const error=transferOfficer(s,id,q.target,{scheduled:true,cargo:q.cargo,relay:q.relay,cycles:q.cycles,route:q.route,checkOnly:true,faction});if(error)return error;
   if(s.cities.some(c=>c.governor===id))return '请先解除太守任命';
   const transport=isTransport({unit:o.unit,destination:q.target,cargo:q.cargo}),routeFaction=transport?faction:null;
   const path=q.route||(q.relay?[...findCampaignRoute(s,o.location,q.relay,faction),...findCampaignRoute(s,q.relay,q.target,faction)]:findCampaignRoute(s,o.location,q.target,routeFaction));if(!path)return '调任道路不通';
   if(q.safeOnly&&transport&&threatenedTransportRoute(intelligenceWorld(s,faction),o.location,path,faction))return '运输道路出现敌军，取消本次安排';
  }
 }
 return null;
}
function affected(s,q){
 if(q.kind==='march'){const a=s.armies.find(a=>a.id===q.armyId);if(!a.travel&&q.target===a.location)return [];}
 if(q.kind==='transfer'&&q.target===q.cityId)return [];
 return q.officerIds.filter(id=>q.kind!=='assign'||assignmentFor(s,id)?.direction!==q.direction);
}
function apply(s,q,scheduled=false){
 const faction=q.faction;
 if(q.kind==='scout'){
  const error=check(s,q);if(error)return error;
  const id=q.officerIds[0];if(assignmentFor(s,id)){const error=dismissDomestic(s,id,{scheduled:true,faction});if(error)return error;}
  return dispatchScout(s,q.cityId,id,q.target,{faction,scheduled,route:q.route});
 }
 if(q.kind==='expedition'){const error=launchExpedition(s,q,{scheduled,faction});if(!error)clearDiplomaticAppointments(s,q.officerIds);return error;}
 if(q.kind==='march')return orderCampaignArmy(s,q.armyId,q.target,q.policy,{scheduled,faction,path:q.route,reverse:q.reverse===true});
 if(q.kind==='transfer'){const error=transferOfficer(s,q.officerIds[0],q.target,{scheduled,cargo:q.cargo,relay:q.relay,cycles:q.cycles,route:q.route,faction});if(!error)clearDiplomaticAppointments(s,q.officerIds);return error;}
 for(const id of q.officerIds){const error=q.kind==='assign'?assignDomestic(s,q.cityId,q.direction,id,{scheduled,faction}):dismissDomestic(s,id,{scheduled,faction,manual:true});if(error)return error;}
 if(q.adviceCode)assignmentFor(s,q.officerIds[0]).adviceCode=q.adviceCode;
 clearDiplomaticAppointments(s,q.officerIds);
 return null;
}
// Used only on a disposable player preview until the replacement order succeeds.
export function preparePlayerReassignment(s,ids){
 const duties=[],faction=playerFaction(s);
 for(const id of ids){
  const o=residentOfficer(s,id);if(!o||o.faction!==faction||o.destination||o.retreating||o.unit.mission||o.army)continue;
  const labels=[],c=s.cities.find(c=>c.owner===faction&&c.governor===id);
  const loss=governorDismissalLoss(s,c);
  if(c){labels.push('太守');appointGovernor(s,c.id,null,{faction});}
  if(o.unit.scouting){labels.push('侦察');recallScout(s,id,{faction});}
  const domestic=assignmentFor(s,id);if(domestic)labels.push(DIRECTIONS[domestic.direction]+'负责人');
  const diplomatic=s.campaign.diplomacy.assignments.find(a=>a.officerId===id);
  if(diplomatic&&!diplomatic.projectId){labels.push('外交委任');clearDiplomaticAppointments(s,[id]);}
  if(labels.length)duties.push({officerId:id,name:o.unit.name,titles:labels,...(loss?{loss}:{})});
 }
 return duties;
}
export function canPlayerCancelOrder(s,order){
 return !!order&&isPlanning(s)&&isPlayerControlled(s,order.faction);
}
export function cancelPlayerOrder(s,id){
 const order=s.campaign.domestic.orders.find(q=>q.id===id);
 if(!canPlayerCancelOrder(s,order))return false;
 return removeDomesticOrder(s,id,'玩家取消等待');
}
function orderInBattle(s,q){
 return q.kind==='march'&&armyBattle(s,q.armyId)||['expedition','scout'].includes(q.kind)&&s.campaign.battles.some(r=>!r.settled&&r.kind==='siege'&&r.cityId===q.cityId);
}
export function executePendingOrder(s,id,stop=null){
 const order=s.campaign.domestic.orders.find(q=>q.id===id);
 if(!canPlayerCancelOrder(s,order))return {error:'当前无法调整这条命令'};
 if(orderInBattle(s,order))return {error:'交战结束后才能执行这条命令'};
 // Commit interruptions, refunds and the new command together, only if valid.
 const next=structuredClone(s),d=next.campaign.domestic,q=d.orders.find(q=>q.id===id);
 const error=check(next,q);if(error)return {error};
 let changed=false,waiting=false,returning=false;
 for(const w of [...q.waits]){
  const a=assignmentFor(next,w.officerId);
  if(a?.action?.id!==w.actionId){
   const history=d.workHistory[w.officerId]?.find(x=>x.actionId===w.actionId);
   if(a?.action||!history||history.status==='interrupted')return {error:'原事务已变化，请重新核对命令'};
   continue;
  }
  if(stop&&(w.officerId!==stop.officerId||w.actionId!==stop.actionId)){waiting=true;continue;}
  const unit=missionOfficer(next,w.officerId)?.unit;
  if(unit){
   if(unit.mission.actionId!==w.actionId)return {error:'外出任务已变化'};
   waiting=true;
   if(unit.mission.phase==='return')continue;
   recallOfficerMission(next,unit);returning=true;
  }else{
   interruptDomesticWork(next,a,'接到立即停办的命令');
   q.waits=q.waits.filter(entry=>entry!==w);
  }
  delete q.adviceCode;
  changed=true;
 }
 if(stop&&!changed)return {error:'该事务已结束或武将已在返程'};
 if(!stop)delete q.notBeforeDay;
 if(!waiting&&!(q.notBeforeDay>next.campaign.day)){
  d.orders=d.orders.filter(entry=>entry!==q);
  const failure=apply(next,q);if(failure)return {error:failure};
  recordDomesticOrder(next,q,'order-done',`立即执行：${strategicOrderLabel(next,q)}。`);
  Object.assign(s,next);return {applied:true};
 }
 Object.assign(s,next);return {queued:true,returning};
}
export function requestStrategicOrder(s,command,choice=null){
 if(s.campaign.allAI)return {error:'观战时无法下令'};
 if(!['expedition','scout'].includes(command.kind))return requestFactionOrder(s,playerFaction(s),command,choice,false);
 if(!isPlanning(s))return {error:'须在筹划阶段下令'};
 if(choice!==null&&choice!=='now')return {error:'出征与侦察请确认后立即执行'};
 const next=structuredClone(s),duties=preparePlayerReassignment(next,command.officerIds||[]);
 const result=requestFactionOrder(duties.length?next:s,playerFaction(s),command,choice,false);
 if(result.error)return result;
 if(result.confirmation){result.confirmation.immediateOnly=true;result.confirmation.duties=duties;result.confirmation.command=structuredClone(command);return result;}
 if(choice===null&&duties.length)return {confirmation:{command:structuredClone(command),work:[],replacing:[],duties,immediateOnly:true}};
 if(duties.length)Object.assign(s,next);return result;
}
// Called on a disposable world by both the preview and the order transaction.
// Only the marching roster can interrupt duties. Home edits share its budget.
export function prepareExpeditionFormation(s,cityId,officerIds,formation,options={}){
 const {garrisonIds=[],types,reinforce,troops,disbandIds=[],equipment}=formation;
 const home=new Set([...garrisonIds,...disbandIds]);
 if(home.size){
  const {domestic,diplomacy}=s.campaign;
  const reserved=[...domestic.orders,...diplomacy.orders].some(order=>{
   const q=order.command??order;
   return ['expedition','transfer'].includes(q.kind)&&
    [...order.officerIds,...(q.formation?.garrisonIds||[]),...(q.formation?.disbandIds||[])].some(id=>home.has(id));
  });
  if(reserved)return '留守部队已有待执行军令';
  for(const {clause} of pendingAidDeployments(s)){
   if(clause.officerIds.some(id=>home.has(id)))return '留守部队已编入援军';
  }
 }
 const away=missionUnits(s).filter(u=>officerIds.includes(u.id)).map(u=>({u,mission:u.mission}));
 for(const {u} of away)delete u.mission;
 try{
  return prepareDepartureUnits(s,cityId,[...officerIds,...garrisonIds],types,reinforce,troops,disbandIds,equipment,options);
 }finally{
  for(const {u,mission} of away)u.mission=mission;
 }
}

// Controller identity is explicit; never swap the player's faction or treasury.
export function requestFactionOrder(s,faction,command,choice='after',scheduled=true){
 const coordinationError=coordinatedOrderError(s,faction,command);if(coordinationError)return {error:coordinationError};
 if(!scheduled&&!isPlanning(s))return {error:'须在筹划阶段下令'};
 if(command.kind==='hold'){
  const error=holdCampaignArmy(s,command.armyId,{scheduled,faction});if(error)return {error};
  const a=s.armies.find(a=>a.id===command.armyId);
  cancelOrdersFor(s,a.units.map(u=>u.id),'收到驻守命令');
  return {applied:true};
 }
 if(command.kind==='assign'){const error=domesticAssignmentError(s,command.cityId,command.direction,command.officerIds||[]);if(error)return {error};}
 // Validate the full muster before recalling an envoy or replacing a pending order.
 // A diplomatic wait queues the original command and pays only on actual return.
 const muster=command.kind==='expedition'&&command.formation;
 const next=muster?structuredClone(s):s;
 if(muster){
  const error=prepareExpeditionFormation(next,command.cityId,command.officerIds,muster,{scheduled,faction})||
   check(next,{...normalize(next,command),faction});
  if(error)return {error};
 }
 const diplomatic=requestDiplomaticInterruption(s,faction,command,choice);if(diplomatic)return diplomatic;
 if(muster){
  const clean={...command};delete clean.formation;const result=requestFactionOrder(next,faction,clean,choice,scheduled);
  if(result.confirmation)result.confirmation.command=structuredClone(command);
  else if(!result.error)Object.assign(s,next);
  return result;
 }

 if(!scheduled&&!isPlanning(s))return {error:'须在筹划阶段下令'};
 if(choice!==null&&!['now','after'].includes(choice))return {error:'执行时机无效'};
 const q={...normalize(s,command),faction},error=check(s,q);if(error)return {error};
 if(q.notBeforeDay!==undefined&&(!Number.isSafeInteger(q.notBeforeDay)||q.notBeforeDay<s.campaign.day))return {error:'预定出发日期无效'};
 if(!scheduled&&command.adviceKey&&q.kind==='assign'&&q.officerIds.length===1&&faction===playerFaction(s)){
  const p=turnPlan(s)?.proposals.find(x=>x.key===command.adviceKey&&x.city.id===q.cityId&&x.direction===q.direction&&x.unit.id===q.officerIds[0]);
  if(p?.adviceCode)q.adviceCode=p.adviceCode;
 }
 const timed=q.notBeforeDay>s.campaign.day;
 const ids=affected(s,q),work=ids.map(id=>currentDomesticWork(s,id)).filter(Boolean),replacing=s.campaign.domestic.orders.filter(old=>old.officerIds.some(id=>q.officerIds.includes(id)));
 if(choice===null&&(work.length||replacing.length))return {confirmation:{command:q.adviceCode?{...q,adviceKey:command.adviceKey}:q,work,replacing}};
 if(choice==='now'&&work.length)delete q.adviceCode;
 cancelOrdersFor(s,q.officerIds,'收到新的安排');
 const travelers=q.officerIds.map(id=>missionOfficer(s,id)).filter(Boolean);if(choice==='now')for(const o of travelers)recallOfficerMission(s,o.unit);
 if(!timed&&!travelers.length&&(choice!=='after'||!work.length)){const error=apply(s,q,scheduled);return error?{error}:{applied:true};}
 const groups=q.kind==='assign'?q.officerIds.map(id=>({...q,officerIds:[id]})):[q];
 for(const group of groups){
  const waits=(timed&&choice==='now'?[]:work).filter(w=>group.officerIds.includes(w.officerId)).map(w=>({officerId:w.officerId,actionId:w.actionId}));
  if(!timed&&!waits.length){const error=apply(s,group,scheduled);if(error)return {error};continue;}
  const order={...group,id:s.campaign.domestic.nextId++,requestedDay:s.campaign.day,waits};
  s.campaign.domestic.orders.push(order);recordDomesticOrder(s,order,'order-wait',`${group.officerIds.map(id=>OFFICER_BY_ID[id].name).join('、')}：${timed?'按计划于第'+q.notBeforeDay+'日安排':'完成当前事务后'}${strategicOrderLabel(s,order)}。`);
 }
 return {queued:true};
}
export function resolveStrategicOrders(s,{timedOnly=false}={}){
 reconcileStaffingExecution(s);
 for(const q of [...s.campaign.domestic.orders]){
  if((timedOnly&&q.notBeforeDay===undefined)||q.notBeforeDay>s.campaign.day)continue;
  let failed=false,waiting=false;
  for(const w of q.waits){
   if(assignmentFor(s,w.officerId)?.action?.id===w.actionId){waiting=true;continue;}
   const result=s.campaign.domestic.workHistory[w.officerId]?.find(x=>x.actionId===w.actionId);
   if(!result||result.status==='interrupted'){removeDomesticOrder(s,q.id,'原事务被中止或岗位已变化');failed=true;break;}
  }
  if(failed)continue;
  if(orderInBattle(s,q))continue;
  const error=check(s,q);if(error){removeDomesticOrder(s,q.id,error);continue;}
  if(waiting)continue;
  if(q.kind==='expedition'&&isAIControlled(s,q.faction)){
   const safety=strategicDepartureError(s,q);if(safety){removeDomesticOrder(s,q.id,safety);continue;}
  }
  s.campaign.domestic.orders=s.campaign.domestic.orders.filter(x=>x.id!==q.id);
  const carry=q.kind==='expedition'?requestedCarry(s,q):0,failure=apply(s,q,true);
  if(!failure&&q.notBeforeDay!==undefined){
   // Update execution receipts only. The roster, route, appointments and date
   // were all chosen at the turn boundary, with no daily strategic selection.
   const p=s.campaign.ai?.plans.find(p=>p.faction===q.faction&&!['complete','cancelled','consolidate'].includes(p.phase)&&p.target===q.target
    &&p.columns?.some(c=>c.cityId===q.cityId&&c.officerIds.length===q.officerIds.length&&c.officerIds.every(id=>q.officerIds.includes(id))));
   if(p){const c=town(s,q.cityId),remaining=c.units.filter(u=>p.officerIds.includes(u.id));if(remaining.length)p.reserves[c.id]=armySupplyCapacity(remaining);else delete p.reserves[c.id];
    const r=p.requirements.find(r=>r.cityId===c.id);if(r)r.grain=Math.max(0,r.grain-carry);
    if(p.officerIds.every(id=>s.armies.some(a=>!a.disbanded&&a.faction===p.faction&&a.units.some(u=>u.id===id)))){p.phase='attack';p.updatedDay=s.campaign.day;p.reason='各军团已按计划出发';}
   }
  }
  recordDomesticOrder(s,q,failure?'order-cancel':'order-done',failure?`后续命令取消：${failure}。`:`当前事务已结束，执行：${strategicOrderLabel(s,q)}。`);
 }
}
export function validateStrategicOrders(s){
 const d=s.campaign.domestic,fail=ok=>{if(!ok)throw new Error('后续命令存档无效');},ids=new Set(),officers=new Set(),int=n=>Number.isSafeInteger(n)&&n>0;
 for(const q of d.orders){
  const faction=q.faction;fail(typeof faction==='string'&&s.cities.some(c=>c.owner===faction));
  fail(q&&int(q.id)&&q.id<d.nextId&&!ids.has(q.id)&&int(q.requestedDay)&&q.requestedDay<=s.campaign.day&&town(s,q.cityId)&&['assign','march','expedition','transfer','dismiss','scout'].includes(q.kind));ids.add(q.id);
  fail(Array.isArray(q.officerIds)&&q.officerIds.length>0&&q.officerIds.length<=Object.keys(OFFICER_BY_ID).length);
  for(const id of q.officerIds){fail(OFFICER_BY_ID[id]&&!officers.has(id));officers.add(id);const o=residentOfficer(s,id)||missionOfficer(s,id);fail(o&&o.location===q.cityId&&o.faction===faction);}
  if(q.adviceCode!==undefined)fail(q.kind==='assign'&&q.officerIds.length===1&&validAdviceCode(q.adviceCode));
  fail(q.notBeforeDay===undefined||q.kind==='expedition'&&int(q.notBeforeDay)&&q.notBeforeDay>=q.requestedDay);
  fail(Array.isArray(q.waits)&&(q.waits.length>0||q.notBeforeDay!==undefined)&&q.waits.length<=q.officerIds.length);const seen=new Set();
  for(const w of q.waits){fail(q.officerIds.includes(w.officerId)&&!seen.has(w.officerId)&&int(w.actionId)&&w.actionId<d.nextId);seen.add(w.officerId);const history=d.workHistory[w.officerId]?.find(x=>x.actionId===w.actionId);fail(assignmentFor(s,w.officerId)?.action?.id===w.actionId||history&&history.status!=='interrupted');}
  if(q.route!==undefined)fail(validMapRoute(s,q.cityId,q.target,q.route));
  if(q.kind==='scout')fail(q.officerIds.length===1&&(q.route?validScoutRoute(s,q.cityId,q.target,q.route):scoutRoute(s,q.cityId,q.target)?.length));
  if(q.kind==='expedition')fail(Number.isSafeInteger(q.minSupply)&&q.minSupply>=0&&q.minSupply<=requestedCarry(s,q)&&q.officerIds.length<=10&&q.officerIds.includes(q.leader)&&q.officerIds.includes(q.advisor)&&!Object.hasOwn(q,'deputy')&&town(s,q.target)&&(q.banditTarget?s.campaign.bandits.camps.some(c=>c.id===q.banditTarget&&c.nodeId===q.target):q.target!==q.cityId)&&['auto','main'].includes(q.policy));
  if(q.kind==='assign')fail(!!DIRECTIONS[q.direction]&&!domesticAssignmentError(s,q.cityId,q.direction,q.officerIds));
  if(q.kind==='march'){const a=queuedMarchArmy(s,q);fail(a&&a.units.filter(u=>u.troops>0).length<=10&&town(s,q.target)&&q.target!==q.cityId&&['auto','main'].includes(q.policy));}
  if(q.kind==='transfer'){fail(typeof q.safeOnly==='boolean'&&q.cargo&&['gold','grain','manpower'].every(k=>Number.isSafeInteger(q.cargo[k])&&q.cargo[k]>=0));} if(q.cycles!==undefined)fail(Number.isInteger(q.cycles)&&q.cycles>=0&&q.cycles<=5&&q.cycles!==1);
  if(q.relay)fail(q.kind==='transfer'&&town(s,q.relay)&&q.relay!==q.target&&q.relay!==q.cityId);
  if(q.kind==='transfer')fail(q.officerIds.length===1&&town(s,q.target)&&q.target!==q.cityId&&!(residentOfficer(s,q.officerIds[0])||missionOfficer(s,q.officerIds[0])).army);
 }
}
