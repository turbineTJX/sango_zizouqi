import {runCoordinatedAction} from './ai-policy/action-runtime.mjs';
import {mapNode,mapNodes,nodeKindName} from './map-node-data.mjs';
import {observeBanditCamps,knownBanditCamps,banditCamp} from './bandit-state.mjs';
import {roadCost} from './road-metrics.mjs';
import {roadCurve} from './road-geometry.mjs';
import {MOVEMENT_RULES} from './data/design/movement-rules.mjs';
import {CAMPAIGN_TIME} from './combat-rules.mjs';
import {isCampaignPlanning} from './ai-turn.mjs';
import {playerFaction} from './player-faction.mjs';
import {NATIONAL_FACTIONS as FACTIONS} from './national-scenarios.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {createOpportunity,scoutOpportunities,scoutVisits,freshScoutSite,opportunityName,opportunityUse} from './city-opportunities.mjs';
import {scoutMethod,specialistSight,scoutMethodName} from './appointment-methods.mjs';
import {seekIntroductions} from './talent-search.mjs';
import {finishScoutLesson} from './opening-scout-lesson.mjs';
import {personnelEvent} from './officer-fates.mjs';
import {recordOfficerActivities} from './officer-activity.mjs';
import {PROGRESSION} from './progression.mjs';
import {settleOfficerMerit} from './campaign-merit.mjs';
import {scoutSight,sourceContains,updateVision,visionPosition,armyObservation,directPointVisible,armyReportLimit,excessArmyReports,validArmyReport,validObservedArmyId,validCityArmyReport} from './strategic-vision.mjs';
import {cityReportData,reportedCityMilitary} from './city-military.mjs';
import {cityPersonnel,residentOfficer} from './city-personnel.mjs';
import {plannedOfficer} from './strategic-intent.mjs';
import {scoutAssignments,scoutAssignment,scoutOperator,scoutVisionProxy,scoutRoute,scoutingNeighborhood,validScoutRoute,scoutJourney,scoutFee} from './scouting-state.mjs';
import {activitySinceDay} from './activity-query-index.mjs';
import {addCityGold} from './city-resources.mjs';

export {scoutAssignments,scoutAssignment,scoutRoute,scoutTargets,scoutJourney} from './scouting-state.mjs';

const copy=x=>structuredClone(x);
export function initializeScouting(s){s.campaign.scouting={version:2,seed:(s.seed^0x731ca4b9)>>>0,nextId:1,tasks:[]};}
export function scoutingDurationRange(intellect){
 const r=MOVEMENT_RULES.scouting,days=CAMPAIGN_TIME.daysPerTurn,max=Math.max(r.minimumDays,Math.round((r.baseMaximumDays+Math.max(0,Math.min(100,intellect||0))/100*r.intellectExtension)/days)*days);
 return {min:Math.max(r.minimumDays,max-r.randomSpread),max};
}
export function scoutSightRange(u){
 if(scoutMethod(u)==='both'){
  const {max}=scoutingDurationRange(100);
  return {min:max,max};
 }
 return scoutingDurationRange(u?.intellect);
}
function randomDuration(s,intellect){const state=s.campaign.scouting,range=scoutingDurationRange(intellect);state.seed=(Math.imul(state.seed,1664525)+1013904223)>>>0;return range.min+Math.floor(state.seed/4294967296*(range.max-range.min+1));}
export function scoutOfficerReason(s,cityId,officerId,faction=playerFaction(s),{reassign=false}={}){
 const o=residentOfficer(s,officerId);
 if(!o||o.faction!==faction||o.location!==cityId)return '不在本城';
 if(o.army)return '已在军团中';
 if(!reassign&&o.unit.scouting)return '正在负责侦察';
 if(!reassign&&s.cities.some(c=>c.governor===officerId))return '须先解除太守';
 if(s.campaign.diplomacy.assignments.some(a=>a.officerId===officerId&&(!reassign||a.projectId)))return '须先结束外交事务';
 if(plannedOfficer(s,officerId))return '已有军事计划';
 if(!reassign&&s.campaign.domestic.assignments.some(a=>a.officerId===officerId))return '已有内政任职';
 if(!reassign&&s.campaign.domestic.orders.some(q=>q.officerIds.includes(officerId)))return '已有待执行命令';
 return '';
}
export function scoutCandidates(s,cityId,faction=playerFaction(s),options={}){
 return cityPersonnel(s,cityId).filter(o=>!scoutOfficerReason(s,cityId,o.unit.id,faction,options)).sort((a,b)=>Number(a.unit.troops>0)-Number(b.unit.troops>0)||b.unit.intellect-a.unit.intellect||a.unit.id.localeCompare(b.unit.id));
}
export function scoutDispatchError(s,cityId,officerId,target,{faction=playerFaction(s),scheduled=false,route:requestedRoute,reassign=false}={}){
 if(s.finished||!scheduled&&s.campaign.phase!=='planning'||!s.cities.some(c=>c.id===cityId&&c.owner===faction))return '请在筹划阶段从己方城市指派侦察负责人';
 if(s.campaign.battles.some(r=>!r.settled&&r.kind==='siege'&&r.cityId===cityId))return '围城期间不能指派侦察';
 const reason=scoutOfficerReason(s,cityId,officerId,faction,{reassign});if(reason)return reason;
 const route=mapNode(s,target)&&(requestedRoute?(validScoutRoute(s,cityId,target,requestedRoute)?requestedRoute:null):scoutRoute(s,cityId,target));
 if(!route?.length)return '请选择本城周边据点或相邻城市，斥候不能穿过其它城市继续侦察';
 const trip=scoutJourney(s,cityId,route);
 return mapNode(s,cityId).gold<trip.gold?`本城金不足，侦察需${trip.gold}金`:null;
}
function illuminate(s,t,{x,y,object:proxy,siteId}){
 const p={x,y};
 const record=s.campaign.vision.factions[t.faction],radius=MOVEMENT_RULES.vision.scoutTrail;
 // Trail sight stays at the actual place where it was established. Nearby
 // samples may share its coverage, but must never drag or renew that ward.
 let spot=record.scouted.find(v=>Math.hypot(v.x-p.x,v.y-p.y)<.000001);
 if(!spot&&!siteId&&record.scouted.some(v=>Math.hypot(v.x-p.x,v.y-p.y)<=radius/2))return;
 if(spot?.seenDay===s.campaign.day)return;
 // One draw per new observation, even on a specialist's preferred ground.
 const u=scoutOperator(s,t).unit,rolled=randomDuration(s,u.intellect);
 const duration=specialistSight(u,siteId)?scoutSightRange(u).max:rolled;
 if(!spot){spot={id:record.nextSightId++,...p,...proxy,officerId:t.officerId,seenDay:s.campaign.day,expiresDay:s.campaign.day+duration};record.scouted.push(spot);}
 else Object.assign(spot,{officerId:t.officerId,seenDay:s.campaign.day,expiresDay:Math.max(spot.expiresDay,s.campaign.day+duration)});
}
function trimArmyContacts(t){
 const excess=new Set(excessArmyReports(t.contacts.filter(c=>c.kind==='army').map(c=>c.report)));
 if(!excess.size)return;
 // A live assignment needs only the first sighting date to avoid announcing
 // an evicted army a second time. These receipts leave with the assignment.
 t.forgottenArmyDays??={};
 t.contacts=t.contacts.filter(c=>{
  if(!excess.has(c.report))return true;
  t.forgottenArmyDays[c.id]=c.firstDay;
  return false;
 });
}
function storeContact(s,t,kind,id,data){
 const key=kind+':'+id,firstDay=kind==='army'?t.forgottenArmyDays?.[id]:undefined;
 let contact=t.contacts.find(c=>c.key===key);
 const first=!contact&&firstDay===undefined;
 if(!contact){
  contact={key,kind,id,name:data.name,firstDay:firstDay??s.campaign.day,report:null};t.contacts.push(contact);
  if(firstDay!==undefined)delete t.forgottenArmyDays[id];
 }
 contact.report={day:s.campaign.day,receivedDay:s.campaign.day,data};
 if(kind==='army')s.campaign.vision.factions[t.faction].armies[id]=contact.report;
 if(kind==='city')s.campaign.vision.factions[t.faction].cities[id]={day:s.campaign.day,owner:data.owner,data};
 if(kind!=='node'&&!directPointVisible(s,kind==='army'?visionPosition(s,data):mapNode(s,kind==='bandit'?data.nodeId:id),t.faction)){
  const day=s.campaign.day,r=PROGRESSION.scouting,turn=Math.floor((day-1)/10),nodes=s.campaign.activity.nodes;
  const previous=activitySinceDay(nodes,day-r.freshDays+1).filter(n=>n.result.scouting?.faction===t.faction&&n.result.scouting.key===key);
  if(!previous.some(n=>day-n.day<r.freshDays)){
   const used=activitySinceDay(nodes,turn*10+1).filter(n=>n.result.scouting?.faction===t.faction&&n.officerId===t.officerId&&n.result.scouting.turn===turn).reduce((n,x)=>n+x.result.growth.gained,0),amount=Math.min(r.information,Math.max(0,r.maximumPerTurn-used));
   if(amount){settleOfficerMerit(s,scoutOperator(s,t).unit,{sourceId:`scout-information:${t.faction}:${key}:${day}`,amount,faction:t.faction,cityId:t.homeCity,reason:`取得${data.name}有效情报`});nodes.at(-1).result.scouting={faction:t.faction,key,turn};}
  }
 }
 if(first){
  const u=scoutOperator(s,t).unit;
  let message;
  if(kind==='node')message=`${u.name}所派斥候已查勘${contact.name}（${nodeKindName(data)}）。`;
  else if(kind==='city')message=`${u.name}收到${contact.name}${data.citySize==='small'?'（府）':''}的侦察情报：主将在城兵力${reportedCityMilitary(data).troops}人，存粮${Math.floor(data.grain)}。`;
  else{
   const troops=data.units.reduce((sum,unit)=>sum+unit.troops,0);
   message=kind==='bandit'?`${u.name}所派斥候发现${contact.name}，守兵${troops}人。`:`${u.name}收到${contact.name}${data.citySize==='small'?'（府）':''}的侦察情报：兵力${troops}人。`;
  }
  personnelEvent(s,`scout:${t.id}:${key}:intel`,'SCOUT_INTEL',u,message);
 }
}
function scan(s,t){
 const sight=scoutSight(s,scoutVisionProxy(s,t)),near=v=>sourceContains(sight,v);
 illuminate(s,t,sight);
 const c=sight.siteId&&mapNode(s,sight.siteId);
 if(c&&c.owner!==t.faction)storeContact(s,t,c.units?'city':'node',c.id,copy(c.units?cityReportData(s,c):c));
 for(const a of s.armies)if(!a.disbanded&&a.faction!==t.faction&&near(visionPosition(s,a)))storeContact(s,t,'army',a.id,armyObservation(s,a));
 observeBanditCamps(s,t.faction,near);
 for(const c of knownBanditCamps(s,t.faction))if(c.clearedDay===null&&near(mapNode(s,c.nodeId)))storeContact(s,t,'bandit',c.id,copy(c));
}
function shared_dispatchScout(s,cityId,officerId,target,{faction=playerFaction(s),scheduled=false,route:requestedRoute}={}){
 const error=scoutDispatchError(s,cityId,officerId,target,{faction,scheduled,route:requestedRoute});if(error)return error;
 const o=residentOfficer(s,officerId),route=requestedRoute?[...requestedRoute]:scoutRoute(s,cityId,target),trip=scoutJourney(s,cityId,route);
 // Zero means the order has not executed yet, including orders made after day 1.
 const t={id:'scout-'+s.campaign.scouting.nextId++,officerId,faction,homeCity:cityId,targetCity:target,location:cityId,route,plannedDays:trip.days,daysPerFee:MOVEMENT_RULES.scouting.daysPerFee,paidGold:trip.gold,progress:0,phase:'outbound',paused:false,lastDay:0,contacts:[]};
 addCityGold(s,mapNode(s,cityId),-trip.gold);
 o.unit.scouting=t.id;s.campaign.scouting.tasks.push(t);
 personnelEvent(s,`scout:${t.id}:out`,'SCOUT_OUT',o.unit,`${o.unit.name}留在${mapNode(s,cityId).name}负责侦察，派出斥候沿路前往${mapNode(s,target).name}，预计${trip.days}天，已付${trip.gold}金。`);
 recordOfficerActivities(s);updateVision(s);return null;
}
function shared_recallScout(s,officerId,{faction=playerFaction(s),scheduled=false}={}){
 if(!scheduled&&!isCampaignPlanning(s))return '请在旬初筹划时停止侦察';
 const t=scoutAssignment(s,officerId);if(!t||t.faction!==faction)return '该武将没有负责的侦察工作';
 const o=scoutOperator(s,t),lost=s.campaign.domestic.people.find(p=>p.id===officerId)?.unit;if(o)delete o.unit.scouting;if(lost)delete lost.scouting;
 s.campaign.scouting.tasks=s.campaign.scouting.tasks.filter(x=>x!==t);
 if(o)personnelEvent(s,`scout:${t.id}:stop`,'SCOUT_RECALL',o.unit,`${o.unit.name}停止负责${mapNode(s,t.homeCity).name}派出的侦察任务。`);
 recordOfficerActivities(s);updateVision(s);return null;
}
export function reconcileScouting(s){
 for(const t of [...scoutAssignments(s)]){
  const o=scoutOperator(s,t);
  if(!o||o.faction!==t.faction||o.location!==t.homeCity||o.destination||o.retreating||o.unit.mission||mapNode(s,t.homeCity).owner!==t.faction){recallScout(s,t.officerId,{faction:t.faction,scheduled:true});continue;}
  t.paused=s.campaign.battles.some(r=>!r.settled&&r.kind==='siege'&&r.cityId===t.homeCity);
 }
}
export function advanceScouting(s){
 reconcileScouting(s);
 for(const t of [...scoutAssignments(s)]){
  if(t.lastDay===s.campaign.day)continue;
  const o=scoutOperator(s,t);
  if(!o||o.faction!==t.faction||o.location!==t.homeCity||o.destination||o.retreating||o.unit.mission||mapNode(s,t.homeCity).owner!==t.faction){recallScout(s,t.officerId,{faction:t.faction,scheduled:true});continue;}
  t.paused=s.campaign.battles.some(r=>!r.settled&&r.kind==='siege'&&r.cityId===t.homeCity);if(t.paused)continue;
  t.lastDay=s.campaign.day;
  scan(s,t);let budget=MOVEMENT_RULES.scouting.speed,newSurvey=false;
  while(t.route.length&&budget>0){
   const to=t.route[0],a=mapNode(s,t.location),b=mapNode(s,to),cost=roadCost(s,t.location,to);
   const mapLength=roadCurve(a,b)?.length??Math.hypot(a.x-b.x,a.y-b.y);
   const sample=cost*MOVEMENT_RULES.vision.scoutTrail/2/Math.max(1,mapLength);
   // Subdivide only the observations, not the travel budget or arrival date.
   const used=Math.min(budget,cost-t.progress),end=t.progress+used;
   for(t.progress+=sample;t.progress<end;t.progress+=sample)scan(s,t);
   t.progress=end;budget-=used;
   if(t.progress>=cost){
    t.location=to;t.route.shift();t.progress=0;
    if(!t.route.length)newSurvey=freshScoutSite(s,t.faction,to,s.campaign.day);
   }
   scan(s,t);
  }
  if(t.route.length)trimArmyContacts(t);
  else{
   delete o.unit.scouting;s.campaign.scouting.tasks=s.campaign.scouting.tasks.filter(x=>x!==t);
   finishScoutLesson(s,t);
   const target=mapNode(s,t.targetCity),spots=s.campaign.vision.factions[t.faction].scouted;
   const mark=spots.find(v=>v.location===t.targetCity&&!v.travel?.progress&&v.seenDay===s.campaign.day);
   const sight=mark&&mark.officerId===t.officerId?`。当地视野还可维持${mark.expiresDay-s.campaign.day}天`:'';
   const home=mapNode(s,t.homeCity);
   const leads=newSurvey?scoutOpportunities(o.unit,target).map(({kind})=>createOpportunity(s,home,kind,t.officerId,{siteId:target.id})).filter(Boolean):[];
   const people=newSurvey&&target.units&&scoutVisits(o.unit)?
    seekIntroductions(s,s.campaign.domestic.people.filter(p=>p.cityId===target.id),o.unit,t.faction):[];
   const referral=people.length?'。'+(scoutVisits(o.unit)>1?'识才':'')+'访得在野的'+people.map(p=>OFFICER_BY_ID[p.id].name).join('、'):'';
   const finding=leads.length?'。为'+home.name+'带回'+leads.map(opportunityName).join('、')+'，下旬起可用于'+leads.map(opportunityUse).join('、'):'';
   personnelEvent(s,`scout:${t.id}:complete`,'SCOUT_COMPLETE',o.unit,`${o.unit.name}派出的斥候已抵达${target.name}，${scoutMethodName(o.unit)}${sight}${finding}${referral}。负责人恢复待命。`,{faction:t.faction,siteId:t.homeCity});
   recordOfficerActivities(s);
  }
 }
 updateVision(s);
}
export function validateScouting(s){
 const v=s.campaign.scouting,fail=x=>{if(!x)throw Error('侦察工作存档无效');},integer=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
 if(v?.version!==2)throw Error('侦察工作存档版本不兼容，请重新开始');
 fail(integer(v.seed,0,0xffffffff)&&integer(v.nextId,1)&&Array.isArray(v.tasks)&&v.tasks.length<=Object.keys(OFFICER_BY_ID).length);
 const ids=new Set(),officers=new Set();
 for(const t of v.tasks){const o=scoutOperator(s,t);fail(typeof t.id==='string'&&/^scout-\d+$/.test(t.id)&&Number(t.id.slice(6))<v.nextId&&!ids.has(t.id)&&!officers.has(t.officerId)&&Object.hasOwn(FACTIONS,t.faction)&&mapNode(s,t.homeCity)?.units&&mapNode(s,t.targetCity)&&mapNode(s,t.location)&&t.phase==='outbound'&&typeof t.paused==='boolean'&&integer(t.lastDay,0,s.campaign.day)&&Array.isArray(t.route)&&t.route.length<=mapNodes(s).length&&Number.isFinite(t.progress)&&t.progress>=0&&o?.unit.scouting===t.id&&o.faction===t.faction&&o.location===t.homeCity&&!o.destination&&!o.retreating&&!o.unit.mission);
  const nearby=scoutingNeighborhood(s,t.homeCity);fail(nearby.has(t.location)&&scoutRoute(s,t.homeCity,t.targetCity)?.length&&(t.location===t.homeCity||scoutRoute(s,t.homeCity,t.location)?.length));
  ids.add(t.id);officers.add(t.officerId);
  // Existing orders were prepaid at the former daily rate. Never bill them again.
  fail(t.daysPerFee===undefined||t.daysPerFee===MOVEMENT_RULES.scouting.daysPerFee);
  fail(integer(t.plannedDays,1)&&integer(t.paidGold,1)&&t.paidGold===scoutFee(t.plannedDays,t.daysPerFee??1));
  fail(t.route.length>0&&validScoutRoute(s,t.homeCity,t.targetCity,t.route,t.location)&&t.phase==='outbound'&&t.progress<roadCost(s,t.location,t.route[0]));
  fail(!s.campaign.domestic.assignments.some(a=>a.officerId===t.officerId)&&!s.campaign.domestic.orders.some(q=>q.officerIds.includes(t.officerId))&&!s.campaign.diplomacy.assignments.some(a=>a.officerId===t.officerId)&&!s.cities.some(c=>c.governor===t.officerId));
  fail(Array.isArray(t.contacts)&&t.contacts.filter(c=>c?.kind==='army').length<=armyReportLimit);const keys=new Set();
  for(const c of t.contacts){
   fail(c&&['city','node','army','bandit'].includes(c.kind)&&typeof c.id==='string'&&c.key===c.kind+':'+c.id&&!keys.has(c.key)&&typeof c.name==='string'&&integer(c.firstDay,1,t.lastDay));keys.add(c.key);
   const r=c.report;
   fail(r&&integer(r.day,c.firstDay,t.lastDay)&&integer(r.receivedDay,r.day,s.campaign.day)&&r.data?.id===c.id&&typeof r.data.name==='string');
   if(c.kind==='army')fail(validArmyReport(s,t.faction,c.id,r));
   else if(c.kind==='bandit')fail(!!banditCamp(s,c.id));
   else if(c.kind==='city')fail(s.cities.some(city=>city.id===c.id)&&Array.isArray(r.data.units)&&Number.isFinite(r.data.grain)&&validCityArmyReport(s,r.data));
   else fail(s.junctions?.some(node=>node.id===c.id));
  }
  if(t.forgottenArmyDays!==undefined){
   fail(t.forgottenArmyDays&&typeof t.forgottenArmyDays==='object'&&!Array.isArray(t.forgottenArmyDays));
   for(const [id,day]of Object.entries(t.forgottenArmyDays)){
    fail(validObservedArmyId(s,id)&&integer(day,1,t.lastDay)&&!keys.has('army:'+id));
   }
  }
 }
 for(const u of [...s.cities.flatMap(c=>c.units),...s.armies.flatMap(a=>a.units),...s.campaign.idle.map(o=>o.unit)])fail(!u.scouting||ids.has(u.scouting)&&officers.has(u.id));
}
export function dispatchScout(...args){return runCoordinatedAction('dispatchScout',args,()=>shared_dispatchScout(...args));}
export function recallScout(...args){return runCoordinatedAction('recallScout',args,()=>shared_recallScout(...args));}
