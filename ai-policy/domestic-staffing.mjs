import {runDecisionModule} from './action-runtime.mjs';
import {fillCityAppointments,setCityFocus} from '../faction-affairs.mjs';
import {isAITurnStart} from '../ai-turn.mjs';
import {cityNeedsAgriculture,cityNeedsCommerce} from '../economy.mjs';
import {plannedOfficer} from '../strategic-intent.mjs';
import {diplomaticAssignment} from '../diplomacy-relations.mjs';
import {manualDirection} from '../domestic-staffing.mjs';
import {assignDomestic,dismissDomestic,setDomesticPriority} from '../domestic-appointments.mjs';
import {assignmentFor} from '../domestic-state.mjs';
import {domesticWorkBudget} from '../domestic-candidates.mjs';
import {diplomaticOfficerCandidates} from '../diplomatic-proposals.mjs';
import {necessaryEnvoyDefender} from './envoy-city-defense.mjs';
import {considerOffices} from '../office-decisions.mjs';
import {appointGovernor} from '../campaign-personnel.mjs';
import {DIRECTIONS} from '../domestic-designs.mjs';
import {isAIControlled} from '../player-faction.mjs';
import {rankOfficerCandidates} from '../officer-recommendation.mjs';
import {withCitySupplyQueries} from '../city-logistics.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
import {staffingOfficer} from '../strategic-staffing.mjs';
import {appendActivityNode} from '../activity-nodes.mjs';
import {cityFoodRelief} from './food-relief.mjs';
import {technologyStaffTarget,technologyResearchStaff} from '../technology-research-staff.mjs';
import {firstDomesticMatch} from './rule-match.mjs';
import {preparePersonnelRetention} from './personnel-retention.mjs';

// Contract settlement selects real couriers and receivers after appointments.
function deliveryNeeds(s){
 const d=s.campaign.diplomacy,needs=new Map();
 for(const p of [...d.proposals,...d.contracts]){
  if(!['approved','signed'].includes(p.status)||p.failure)continue;
  for(const clause of p.clauses){
   if(!['grain','manpower','prisoner','city'].includes(clause.kind))continue;
   if(p.status==='signed'&&clause.status!=='waiting')continue;
   const handover=clause.kind==='city';
   if(handover?p.receivers?.[clause.id]:clause.carrierId)continue;
   const faction=handover?clause.to:clause.from,id=p.sites[faction];
   if(!isAIControlled(s,faction)||!s.cities.some(c=>c.id===id&&c.owner===faction))continue;
   needs.set(id,(needs.get(id)||0)+1);
  }
 }
 return needs;
}
function freeCarriers(s,c,count){
 const reserved=new Set(),defenses=new Map();
 if(!count)return reserved;
 const eligible=diplomaticOfficerCandidates(s,c.owner,'commerce').filter(o=>o.location===c.id&&
  !o.work?.action&&!o.work?.proposal&&!diplomaticAssignment(s,o.unit.id)&&!necessaryEnvoyDefender(s,c,o.unit.id,defenses));
 // Prefer unassigned officers, then idle posts. Never interrupt paid work.
 for(const {unit,work} of eligible.sort((a,b)=>Number(!!a.work)-Number(!!b.work)||a.score-b.score)){
  if(work&&dismissDomestic(s,unit.id,{scheduled:true,faction:c.owner}))continue;
  reserved.add(unit.id);
  if(reserved.size===count)break;
 }
 return reserved;
}
function policy_prepareEnemyDomestic(s){
 if(!isAITurnStart(s))return;
 if(!s.campaign.scenarioId)return;
 for(const faction of [...new Set(s.cities.filter(c=>isAIControlled(s,c.owner)).map(c=>c.owner))]){
  const cities=s.cities.filter(c=>c.owner===faction),first=withCitySupplyQueries(s,()=>[cities.some(c=>cityNeedsAgriculture(s,c))?'agriculture':null,cities.some(c=>cityNeedsCommerce(s,c))?'commerce':null].filter(Boolean));
  setDomesticPriority(s,[...first,...Object.keys(DIRECTIONS).filter(d=>!first.includes(d))],{faction,scheduled:true});
 }
 const deliveries=deliveryNeeds(s);
 for(const c of s.cities.filter(c=>isAIControlled(s,c.owner))){
  if(s.campaign.battles.some(b=>!b.settled&&b.kind==='siege'&&b.cityId===c.id))continue;
  preparePersonnelRetention(s,c);
  const candidates=cityPersonnel(s,c.id).map(o=>o.unit).filter(u=>!u.mission&&!u.scouting&&!diplomaticAssignment(s,u.id)&&!plannedOfficer(s,u.id)&&!staffingOfficer(s,u.id)&&!s.campaign.domestic.orders.some(q=>q.officerIds.includes(u.id)));
  if(!c.governor){const best=rankOfficerCandidates(s,candidates,{task:'governor',city:c.id}).find(x=>x.recommendation.available);if(best)appointGovernor(s,c.id,best.unit.id,{scheduled:true,faction:c.owner});}
  considerOffices(s,c,candidates);
  const reserved=freeCarriers(s,c,deliveries.get(c.id));
  if(!c.domestic.focus)reviewLocalNeeds(s,c,reserved);
  fillCityAppointments(s,c,{scheduled:true,reserved});
 }
}

// Decide whether a force needs to release an idle worker or change its focus.
// Ordinary openings, including in a rich capital, belong to the shared picker.
function reviewLocalNeeds(s,c,reserved){
 const faction=c.owner,options={scheduled:true,faction};
 const priorities=withCitySupplyQueries(s,()=>[cityNeedsAgriculture(s,c)&&'agriculture',cityNeedsCommerce(s,c)&&'commerce'].filter(Boolean));
 const team=technologyStaffTarget(c,domesticWorkBudget(s,c).gold)>1&&technologyResearchStaff(s,c)<2;
 if(!priorities.length&&!team)return;
 const residents=cityPersonnel(s,c.id).map(o=>o.unit).filter(u=>!reserved.has(u.id)&&!u.mission&&!u.scouting
  &&!diplomaticAssignment(s,u.id)&&!plannedOfficer(s,u.id)&&!s.campaign.domestic.orders.some(q=>q.officerIds.includes(u.id)));
 const free=residents.some(u=>!assignmentFor(s,u.id)&&!staffingOfficer(s,u.id));
 const local=()=>s.campaign.domestic.assignments.filter(a=>a.cityId===c.id);
 const idle=residents.filter(u=>{
  const a=assignmentFor(s,u.id);
  return a&&!a.action&&!a.proposal;
 });
 const missing=priorities.filter(direction=>!local().some(a=>a.direction===direction));
 // The ordinary balanced focus can move unoccupied automatic staff and
 // form a research team. Never pin its choices as manual appointments.
 const canReassign=idle.some(u=>assignmentFor(s,u.id).automatic&&!staffingOfficer(s,u.id));
 if((team&&!manualDirection(s,c.id,'technology'))||(!free&&missing.length&&canReassign)){
  setCityFocus(s,c.id,'balanced',options);
  return;
 }
 if(free||!idle.length)return;
 // Only explicit orders remain. Relieve a local shortage by handing over
 // an unused post. A staffing promise needs an actual food emergency.
 for(const direction of missing){
  const food=direction==='agriculture'?cityFoodRelief(s,c):null;
  const pool=idle.filter(u=>!priorities.includes(assignmentFor(s,u.id)?.direction)&&(!staffingOfficer(s,u.id)||food?.urgent));
  const best=firstDomesticMatch(s,pool,c.id,direction);
  if(!best)continue;
  const promise=s.campaign.ai.staffing.find(p=>p.officerId===best.unit.id);
  if(assignDomestic(s,c.id,direction,best.unit.id,options))continue;
  if(promise&&direction!==promise.direction){
   s.campaign.ai.staffing=s.campaign.ai.staffing.filter(p=>p!==promise);
   appendActivityNode(s,{sourceId:`staffing-food-emergency:${best.unit.id}:${promise.createdDay}:${s.campaign.day}`,category:'personnel',phase:'staffing-released',faction,cityId:c.id,officerId:best.unit.id,
    text:`${c.name}实际口粮告急，${best.unit.name}解除调任${DIRECTIONS[promise.direction]}承诺，改任农业救急。`,
    result:{reason:'staffing-food-emergency',formerDirection:promise.direction,nextDirection:direction,grain:c.grain,dailyFood:food.use}});
  }
 }
 if(team&&technologyResearchStaff(s,c)===1){
  const surplus=idle.filter(u=>{
   const a=assignmentFor(s,u.id);
   return a&&!staffingOfficer(s,u.id)&&['commerce','agriculture','military'].includes(a.direction)
    &&local().some(other=>other.officerId!==u.id&&other.direction===a.direction);
  });
  const best=firstDomesticMatch(s,surplus,c.id,'technology');
  if(best)assignDomestic(s,c.id,'technology',best.unit.id,options);
 }
}
export function prepareEnemyDomestic(...args){return runDecisionModule('prepareEnemyDomestic',args,()=>policy_prepareEnemyDomestic(...args));}
