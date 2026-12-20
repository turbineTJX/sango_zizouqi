import {CAMPAIGN_TIME} from '../combat-rules.mjs';
import {STRATEGIC_SUPPORT_RULES as SUPPORT} from '../data/design/strategic-support-rules.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
import {cityForce} from '../city-units.mjs';
import {assignmentFor,besieged,pendingDomesticOrder} from '../domestic.mjs';
import {economicStaffingError} from '../economy.mjs';
import {diplomaticAssignment} from '../diplomacy-relations.mjs';
import {personnelRouteDays,remainingPersonnelDays,isTransport} from '../personnel-movement.mjs';
import {requestFactionOrder} from '../strategic-orders.mjs';
import {plannedOfficer} from '../strategic-intent.mjs';
import {staffingOfficer} from '../strategic-staffing.mjs';
import {officerCommitments} from './faction-coordination.mjs';
import {intelligenceWorld} from '../strategic-vision.mjs';
import {strategicArrivalDays,strategicPower,strategicTravelDays} from './force-assessment.mjs';
import {safeStrategicTransportRoute} from './transport-route.mjs';
import {strategicDepartureError} from './departure.mjs';
import {findCampaignRoute} from '../campaign-routes.mjs';
import {roadDistance,roadCost,remainingMarchDays,threatenedTransportRoute} from '../strategic-movement.mjs';
import {siegeDefensePlan} from '../siege-defense.mjs';
import {basicRearStaff} from './faction-demand.mjs';
import {friendlyArrivals} from './envoy-city-defense.mjs';
import {projectDefenseMuster} from './local-defense-muster.mjs';
import {macroDefenseThreats,requiredGarrisonPower} from './defense-threats.mjs';

// Only officers already unladen when this planning call began qualify. City
// consolidation during this review can hand a unit's wounded to the city pool.
export function lightReliefOfficers(s){
 const people=s.cities.flatMap(c=>c.units).concat(s.campaign.idle.map(o=>o.unit));
 return new Set(people.filter(u=>!u.troops&&!u.wounded).map(u=>u.id));
}

export function assignCityRelief(s,c,ids,days){
 const ai=s.campaign.ai,day=s.campaign.day,deadline=day+Math.max(SUPPORT.missionDays,days+CAMPAIGN_TIME.daysPerTurn);
 const q=ai.supports.find(q=>q.faction===c.owner&&q.kind==='city-relief'&&q.target===c.id);
 if(q){
  q.officerIds=[...new Set([...q.officerIds,...ids])];q.lastNeededDay=day;q.deadline=Math.max(q.deadline,deadline);
 }else ai.supports.push({id:ai.nextSupportId++,faction:c.owner,kind:'city-relief',target:c.id,battleId:null,officerIds:ids,createdDay:day,lastNeededDay:day,deadline});
}

export function committedAid(s,c,view){
 const arrivals=friendlyArrivals(s,c).filter(a=>a.days>0);
 for(const q of s.campaign.domestic.orders.filter(q=>q.faction===c.owner&&['march','expedition'].includes(q.kind)&&q.target===c.id)){
  const wait=Math.max(0,(q.notBeforeDay||0)-s.campaign.day,...(q.waits||[]).map(w=>assignmentFor(s,w.officerId)?.action?.remaining||0));
  if(q.kind==='march'){
   const a=s.armies.find(a=>a.id===q.armyId&&a.faction===q.faction&&!a.disbanded);
   if(!a||s.campaign.battles.some(b=>!b.settled&&b.armyIds.includes(a.id)))continue;
   const t=a.travel,leg=q.reverse&&t?{...t,from:t.to,to:t.from,progress:roadDistance(view,t.from,t.to)-t.progress}:t;
   const from=leg?.to||a.location,force={...a,travel:leg,roadPolicy:q.policy};
   const route=q.route||findCampaignRoute(view,from,c.id,c.owner,q.policy);
   if(route)arrivals.push({days:wait+remainingMarchDays(view,force)+strategicTravelDays(view,force,route,from),power:strategicPower(s,a),officerIds:a.units.map(u=>u.id)});
   continue;
  }
  const from=s.cities.find(x=>x.id===q.cityId&&x.owner===c.owner);
  const units=from?.units.filter(u=>q.officerIds.includes(u.id)&&!u.mission);
  if(!units?.length||units.length!==q.officerIds.length)continue;
  const route=q.route||findCampaignRoute(view,from.id,c.id,c.owner,q.policy);
  if(!route?.length)continue;
  const force={...cityForce(from,{units,leader:q.leader,advisor:q.advisor}),roadPolicy:q.policy},days=wait+strategicTravelDays(view,force,route);
  arrivals.push({days,power:strategicPower(s,force),officerIds:q.officerIds});
 }
 return arrivals;
}

// A compatible arrival can use the common siege event during the turn.
// Refitting unsupported equipment requires another strategic planning date.
function musterDay(s,c,selected,u,days,plan){
 const turn=CAMPAIGN_TIME.daysPerTurn,nextReview=Math.ceil(days/turn)*turn;
 if(nextReview===days)return days;
 const e=plan.equipment[u.id];
 if(e.siege!==u.equipment?.siege||e.ship!==u.equipment?.ship)return nextReview;
 const ids=new Set(selected.map(o=>o.id));
 const current={...s,cities:s.cities.map(x=>x.units.some(u=>ids.has(u.id))?{...x,units:x.units.filter(u=>!ids.has(u.id))}:x),
  campaign:{...s.campaign,domestic:{...s.campaign.domestic,assignments:s.campaign.domestic.assignments.filter(a=>!ids.has(a.officerId))},
   idle:[...s.campaign.idle.filter(o=>!ids.has(o.unit.id)),...selected.map(unit=>({unit,location:c.id,destination:null,faction:c.owner}))]}};
 return siegeDefensePlan(current,c.id).troops[u.id]>=plan.troops[u.id]?days:nextReview;
}

function lightRoute(s,view,from,c){
 const strict=safeStrategicTransportRoute(s,from,c.id,c.owner);if(strict)return strict;
 // An enemy approaching the destination from a different road forbids the
 // convoy planner's last leg. An unladen officer can enter by a clear road
 // before that enemy arrives. All earlier legs retain normal safe routing.
 let best=null,bestCost=Infinity;
 for(const [a,b] of view.roads){
  const near=a===c.id?b:b===c.id?a:null;if(!near)continue;
  const last={...view,armies:view.armies.filter(e=>!e.travel||e.travel.to!==c.id||e.travel.from===near||e.location===c.id)};
  if(threatenedTransportRoute(last,near,[c.id],c.owner))continue;
  const prefix=near===from?[]:safeStrategicTransportRoute(s,from,near,c.owner);
  if(!prefix||prefix.includes(c.id))continue;
  const route=[...prefix,c.id],cost=route.reduce((n,id,i)=>n+roadCost(view,i?route[i-1]:from,id),0);
  if(cost<bestCost){best=route;bestCost=cost;}
 }
 return best;
}

function lightCandidates(s,c,view,eligible){
 const rows=[];
 for(const from of s.cities.filter(x=>x.owner===c.owner&&x.id!==c.id&&!besieged(s,x.id))){
  const reserves=basicRearStaff(s,from);
  const people=cityPersonnel(s,from.id).filter(({unit:u,army})=>!army&&eligible.has(u.id)&&!u.troops&&!u.wounded&&!u.scouting&&!u.mission&&
   u.id!==from.governor&&!reserves.has(u.id)&&!assignmentFor(s,u.id)?.action&&!assignmentFor(s,u.id)?.proposal&&
   // An arrived transferee can be waiting for their first job with no
   // active work yet. The staffing promise still owns that officer.
   !staffingOfficer(s,u.id)&&!plannedOfficer(s,u.id)&&!pendingDomesticOrder(s,u.id)&&!diplomaticAssignment(s,u.id)&&!economicStaffingError(s,from,[u.id]));
  if(!people.length||macroDefenseThreats(s,from).length)continue;
  const route=lightRoute(s,view,from.id,c);
  if(!route?.length)continue;
  for(const {unit} of people){
   const command={kind:'transfer',cityId:from.id,target:c.id,officerIds:[unit.id],cargo:{gold:0,grain:0,manpower:0},route,safeOnly:true};
   if(strategicDepartureError(s,{...command,faction:c.owner}))continue;
   const days=personnelRouteDays(s,{unit,location:from.id,destination:c.id,cargo:command.cargo},route);
   rows.push({unit,command,days});
  }
 }
 return rows.sort((a,b)=>a.days-b.days||b.unit.leadership-a.unit.leadership||a.unit.id.localeCompare(b.unit.id));
}

// Without a dispatch request this is a read-only estimate of relief already
// moving or under orders. Never spend against a projected reinforcement.
function cityReliefCoverage(s,c,threats,field,dispatch){
 const view=intelligenceWorld(s,c.owner);
 const waves=threats.map(t=>({day:strategicArrivalDays(view,t.army,c.id),power:t.power})).filter(t=>Number.isFinite(t.day)).sort((a,b)=>a.day-b.day);
 const aid=committedAid(s,c,view),coverage={waves,committed:aid.filter(a=>Number.isFinite(a.days)).reduce((n,a)=>n+a.power,0)};
 let enemy=0;
 for(const w of waves){
  enemy+=w.power;
  const timely=aid.filter(a=>a.days<w.day).reduce((n,a)=>n+a.power,0);
  w.gap=Math.max(0,requiredGarrisonPower(c,enemy)-field-(c.garrison||0)-timely);
 }
 if(!c.manpower||!c.gold||besieged(s,c.id)||!waves.some(w=>w.gap>0))return coverage;
 const selected=[];
 function consider(u,days,send=null){
  if(!waves.some(w=>w.gap>0&&days<w.day))return;
  const roster=[...selected,u],plan=projectDefenseMuster(s,c,roster);
  if(!plan.troops[u.id])return;
  const ready=musterDay(s,c,roster,u,days,plan);
  if(!waves.some(w=>w.gap>0&&ready<w.day)||send&&!send())return;
  const formed={...u,troops:plan.troops[u.id],type:plan.types[u.id],equipment:plan.equipment[u.id]};
  const power=strategicPower(s,cityForce(c,{units:[formed]}));
  for(const w of waves)if(ready<w.day)w.gap-=power;
  selected.push(u);coverage.committed+=power;
 }
 const inFlight=s.campaign.idle.filter(o=>o.faction===c.owner&&o.destination===c.id&&!o.retreating&&!o.returningHome&&
  !o.journey?.blocked&&!isTransport(o)&&!o.unit.mission&&!o.unit.scouting);
 for(const o of inFlight){
  const claims=officerCommitments(s,o.unit.id);
  if(diplomaticAssignment(s,o.unit.id)||pendingDomesticOrder(s,o.unit.id)||claims.some(r=>r.kind!=='support'||r.owner.kind!=='city-relief'||r.target!==c.id))continue;
  const days=remainingPersonnelDays(s,o);
  consider(o.unit,days,()=>{
   if(dispatch&&!claims.length)assignCityRelief(s,c,[o.unit.id],days);
   return true;
  });
 }
 if(!dispatch||!waves.some(w=>w.gap>0))return coverage;
 for(const {unit,days,command} of lightCandidates(s,c,view,dispatch.eligible)){
  if(!waves.some(w=>w.gap>0))break;
  consider(unit,days,()=>{
   const result=requestFactionOrder(s,c.owner,command,'now');
   if(!result.applied)return false;
   assignCityRelief(s,c,[unit.id],days);
   dispatch.record(s,'city-force:'+command.cityId,'transfer',c.id,`调${unit.name}轻装赴${c.name}，到城后使用当地预备兵守城`);
   return true;
  });
 }
 return coverage;
}
export function committedCityRelief(s,c,threats,field){
 return cityReliefCoverage(s,c,threats,field,null);
}
export function dispatchLightDefense(s,c,threats,field,record,eligible){
 return cityReliefCoverage(s,c,threats,field,{record,eligible});
}
