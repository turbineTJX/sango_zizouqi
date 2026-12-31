import {runCoordinatedAction} from './ai-policy/action-runtime.mjs';
import {transferBuildingDurability} from './building-durability.mjs';
import {grainCapacity} from './city-resources.mjs';
import {purchaseReceipt,saleReceipt} from './grain-trade-receipts.mjs';
import {governorApprover} from './city-governance.mjs';
import {clearLostOpportunities} from './city-opportunities.mjs';
import {appendActivityNode,importantActivityNode} from './activity-nodes.mjs';
import {playerFaction} from './player-faction.mjs';
import {plannedOfficer} from './strategic-intent.mjs';
import {missionOfficer,residentOfficer} from './city-personnel.mjs';
import {recallOfficerMission} from './personnel-journey.mjs';
import {log} from './game-log.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {addCityGold,failPersuasion,talentKey} from './talent-core.mjs';
import {DIRECTIONS,BUILDINGS,ACTIONS} from './domestic-designs.mjs';
import {domesticAssignmentError,expandDomesticStaffing} from './domestic-staffing.mjs';
import {town,day,domesticOfficer,assignmentFor,pendingDomesticOrder} from './domestic-state.mjs';


export function setDomesticPriority(s,priority,{faction=playerFaction(s),scheduled=false}={}){
 if(s.finished||!scheduled&&(s.campaign.allAI||s.campaign.phase!=='planning')||!s.campaign.domestic.priorities[faction])return '须在筹划阶段设置内政优先级';
 if(!Array.isArray(priority)||priority.length!==Object.keys(DIRECTIONS).length||new Set(priority).size!==priority.length||priority.some(d=>!DIRECTIONS[d]))return '每个内政方向须出现一次';
 s.campaign.domestic.priorities[faction]=[...priority];return null;
}

export function emit(s,a,phase,text,result={}){
 const d=s.campaign.domestic,e={id:d.nextId++,actionId:a?.action?.id??null,assignmentId:a?.id??null,cityId:a?.cityId??null,officerId:a?.officerId??null,faction:town(s,a?.cityId)?.domestic.owner??null,day:day(s),phase,text,result};
 if(a?.action&&a.officerId&&['cancel','complete','failure'].includes(phase)&&!(phase==='failure'&&ACTIONS[a.action.key].kind==='build')){
  const x=a.action,entry={actionId:x.id,cityId:a.cityId,siteId:x.siteId,key:x.key,targetId:x.targetId,startedDay:x.startedDay,endedDay:day(s),cost:x.cost,status:phase==='cancel'?'interrupted':phase==='complete'?'completed':'failed',text};
  const history=d.workHistory[a.officerId]||[];d.workHistory[a.officerId]=[entry,...history.filter(r=>r.actionId!==x.id)].slice(0,12);
 }
 e.important=!!importantActivityNode({category:'domestic',phase,key:a?.action?.key,result});e.read=false;
 appendActivityNode(s,{sourceId:'domestic:'+e.id,category:'domestic',phase,faction:e.faction,officerId:e.officerId,officerIds:a?.officerIds||[],cityId:e.cityId,siteId:a?.action?.siteId||result.siteId||e.cityId,key:a?.action?.key||null,text,result});
 d.events.unshift(e);d.events=d.events.slice(0,240);if(e.faction===playerFaction(s))log(s,`第${day(s)}天：${text}`,phase==='failure'?'event':'good');
}

export function release(s,c,a){if(a.key&&ACTIONS[a.key].kind==='recruit'&&a.recruitMode==='replenish')c.domestic.reserved=Math.max(0,c.domestic.reserved-a.amount);}

export function removeDomesticOrder(s,id,reason){
 const d=s.campaign.domestic,q=d.orders.find(q=>q.id===id);if(!q||!reason)return false;
 d.orders=d.orders.filter(x=>x!==q);emit(s,{cityId:q.cityId,officerIds:q.officerIds},'order-cancel',`待执行命令已取消：${reason}。`,{orderId:id});
 return true;
}

export function cancelOrdersFor(s,officerIds,reason){for(const q of [...s.campaign.domestic.orders])if(q.officerIds.some(id=>officerIds.includes(id)))removeDomesticOrder(s,q.id,reason);}

export function recordDomesticOrder(s,q,phase,text){emit(s,{cityId:q.cityId,officerIds:q.officerIds},phase,text,{orderId:q.id});}

export function cancelDomestic(s,officerId,reason='接到新的命令'){
 const traveler=missionOfficer(s,officerId);if(traveler&&traveler.unit.mission.type!=='diplomacy')recallOfficerMission(s,traveler.unit);
 cancelOrdersFor(s,[officerId],reason);
 const d=s.campaign.domestic,a=d.assignments.find(a=>a.officerId===officerId);if(!a)return;
 settleInterruption(s,a,reason);
 d.assignments=d.assignments.filter(x=>x!==a);
}

// Stop the current job without revoking the appointment or its queued order.
export function interruptDomesticWork(s,a,reason){
 settleInterruption(s,a,reason);
 a.action=null;a.waiting='待命';
}

function settleInterruption(s,a,reason){
 const {officerId}=a,c=town(s,a.cityId),x=a.action;
 if(a.proposal){emit(s,a,'proposal-withdrawn',`${OFFICER_BY_ID[officerId].name}${reason}，提案已撤回，未扣钱粮。`,{proposalId:a.proposal.id,siteId:a.proposal.siteId});a.proposal=null;}
 if(x?.key==='persuade'){
  const project=s.campaign.talent.projects[talentKey(x.targetId,c.domestic.owner)];
  if(project?.state!=='CLOSED'&&project?.visitId===x.id&&!project.settledVisit)failPersuasion(s,project,'cooldown');
 }
 if(x){release(s,c,x);if(['build','repair'].includes(ACTIONS[x.key].kind)&&c.project?.actionId===x.id){c.domestic.suspended=structuredClone(x);c.project.actionId=null;}
  const unused=ACTIONS[x.key].kind==='recruit'&&x.recruitMode==='replenish'?x.cost-x.baseCost:x.key==='buy'?Math.max(0,x.cost-ACTIONS[x.key].cost+300):0;
  const refund=c.owner===c.domestic.owner?unused:0;
  if(c.owner===c.domestic.owner)addCityGold(s,c,refund);
  const trade=x.key==='buy'?purchaseReceipt(0,x.cost,refund):x.key==='sell'?saleReceipt(0,0,0):{};
  emit(s,a,'cancel',`${domesticOfficer(s,officerId)?.unit.name||'执行人'}${reason}，${ACTIONS[x.key].name}中止${['build','research'].includes(ACTIONS[x.key].kind)?'，保留已完成进度':''}${refund?'，退回未使用费用'+refund+'金':''}。`,{spent:x.cost-refund,refund,...trade});}
}
// A manual appointment takes over the direction without silently cancelling
// paid work, outstanding proposals, or an officer's next explicit order.
export function displacedAutomaticStaff(s,cityId,direction,ids){
 if(!town(s,cityId)?.domestic.focus)return [];
 return s.campaign.domestic.assignments.filter(old=>old.cityId===cityId&&old.direction===direction&&old.automatic
  &&!ids.includes(old.officerId)&&!old.action&&!old.proposal&&!pendingDomesticOrder(s,old.officerId)&&!plannedOfficer(s,old.officerId));
}

export function prioritizeManualAppointment(s,a){
 delete a.automatic;
 const c=town(s,a.cityId);
 if(!c.domestic.focus)return;
 c.domestic.focus.excluded=c.domestic.focus.excluded.filter(id=>id!==a.officerId);
 for(const old of displacedAutomaticStaff(s,a.cityId,a.direction,[a.officerId]))cancelDomestic(s,old.officerId,'手动委任优先');
}
function shared_assignDomestic(s,cityId,direction,officerId,{scheduled=false,automatic=false,faction=playerFaction(s)}={}){
 const c=town(s,cityId);if(!scheduled&&s.campaign.phase!=='planning'||s.finished||c?.owner!==faction||!DIRECTIONS[direction])return '须在筹划阶段委任己方城市';
 if(c.citySize==='small')return '府不设内政委任';
 if(!officerId)return '请选择要加入该方向的武将';
 const o=residentOfficer(s,officerId);if(!o||o.location!==cityId||o.faction!==c.owner)return '请选择仍在本城的武将';
 if(o.unit.scouting)return '该武将正在负责侦察，请先停止侦察';
 const existing=assignmentFor(s,officerId);if(existing?.cityId===cityId&&existing.direction===direction){
  if(!automatic)prioritizeManualAppointment(s,existing);
  return null;
 }
 if(automatic&&(existing&&(!existing.automatic||existing.action||existing.proposal)||pendingDomesticOrder(s,officerId)||plannedOfficer(s,officerId)))return '已有手动委任、事务或命令';
 const capacityError=domesticAssignmentError(s,cityId,direction,[officerId]);if(capacityError)return capacityError;
 expandDomesticStaffing(c);
 cancelDomestic(s,officerId);
 if(s.campaign.diplomacy)s.campaign.diplomacy.assignments=s.campaign.diplomacy.assignments.filter(a=>a.officerId!==officerId);
 const a={id:s.campaign.domestic.nextId++,cityId,direction,officerId,action:null,proposal:null,routineDay:0,lastTurn:0,lastKey:null,failures:0,waiting:'待命'};
 if(automatic)a.automatic=true;
 else prioritizeManualAppointment(s,a);
 s.campaign.domestic.assignments.push(a);emit(s,a,'assignment',`${o.unit.name}持续负责${c.name}${DIRECTIONS[direction]}，直到收到新的命令。`);return null;
}
function shared_dismissDomestic(s,officerId,{scheduled=false,manual=!scheduled,faction=playerFaction(s)}={}){
 const a=assignmentFor(s,officerId);if(!scheduled&&s.campaign.phase!=='planning'||s.finished||!a||town(s,a.cityId)?.owner!==faction)return '须在筹划阶段解除己方武将的委任';
 const focus=town(s,a.cityId).domestic.focus;
 if(manual&&focus&&!focus.excluded.includes(officerId))focus.excluded.push(officerId);
 cancelDomestic(s,officerId,'解除委任');return null;
}

export function reconcileDomestic(s){
 clearLostOpportunities(s);
 for(const c of s.cities)expandDomesticStaffing(c);
 // Completed facilities in a captured small city remain there and change administrator.
 for(const c of s.cities)for(const [key,sites] of Object.entries(c.domestic.buildingSites)){
  c.domestic.buildingSites[key]=sites.filter(id=>{const host=s.cities.find(n=>n.id===id);if(!host||host.owner===c.owner)return true;
   transferBuildingDurability(c,host,key,id);c[key]=Math.max(0,c[key]-1);host[key]++;expandDomesticStaffing(host);
   const lostGrain=Math.max(0,c.grain-grainCapacity(c));c.grain=Math.min(c.grain,grainCapacity(c));
   emit(s,{cityId:c.id},'event',`${host.name}的${BUILDINGS[key].name}随城池失守移交当地，${c.name}设施总等级减少1${lostGrain?'，仓储容量减少，损失'+lostGrain+'粮':''}。`,{siteId:id,building:key,lostGrain});return false;
  });
 }
 for(const c of s.cities)if(c.governor){const o=domesticOfficer(s,c.governor);if(!o||o.location!==c.id||o.faction!==c.owner)c.governor=null;}
 for(const c of s.cities)if(c.domestic.approvalGovernor&&!governorApprover(s,c))c.domestic.approvalGovernor=null;
 for(const c of s.cities)if(c.domestic.owner!==c.owner){
  for(const a of [...s.campaign.domestic.assignments].filter(a=>a.cityId===c.id))cancelDomestic(s,a.officerId,'因城池失守结束委任');
  if(c.domestic.suspended)delete c.domestic.suspended.assistance;
  c.domestic.opportunities=c.domestic.opportunities.filter(e=>e.kind==='disaster'||e.kind==='mold');
  delete c.domestic.focus;c.domestic.watch=[];c.domestic.owner=c.owner;c.domestic.approvalGovernor=null;c.domestic.preparation={intent:null,shield:null};c.domestic.reserved=0;c.domestic.effects=[];
 }
 for(const a of [...s.campaign.domestic.assignments]){const o=domesticOfficer(s,a.officerId),c=town(s,a.cityId);if(!o||o.location!==c.id||o.faction!==c.owner)cancelDomestic(s,a.officerId,'离开岗位');}
}

export function assignDomestic(...args){return runCoordinatedAction('assignDomestic',args,()=>shared_assignDomestic(...args));}

export function dismissDomestic(...args){return runCoordinatedAction('dismissDomestic',args,()=>shared_dismissDomestic(...args));}
