import {assignDomestic,setDomesticPriority,cancelDomestic,prioritizeManualAppointment} from './domestic-appointments.mjs';
import {assignmentFor,besieged,pendingDomesticOrder,domesticPriority} from './domestic-state.mjs';
import {domesticWorkBudget} from './domestic-candidates.mjs';
import {cityPersonnel} from './city-personnel.mjs';
import {rankOfficerCandidates} from './officer-recommendation.mjs';
import {firstDomesticMatch} from './ai-policy/rule-match.mjs';
import {staffingOfficer} from './strategic-staffing.mjs';
import {plannedOfficer} from './strategic-intent.mjs';
import {diplomaticAssignment} from './diplomacy-relations.mjs';
import {playerFaction,isPlayerControlled,isAIControlled} from './player-faction.mjs';
import {CITY_FOCUS,cityFocus,cityPriority,focusDirections,manualDirection,domesticStaffing,domesticAssignmentError} from './domestic-staffing.mjs';
import {technologyStaffTarget} from './technology-research-staff.mjs';
import {cityNeedsAgriculture,cityNeedsCommerce} from './economy.mjs';
import {isAITurnStart} from './ai-turn.mjs';

export {domesticPriority,setDomesticPriority};

export function setCityFocus(s,cityId,mode,{faction=playerFaction(s),scheduled=false}={}){
 const c=s.cities.find(c=>c.id===cityId);
 if(!isAITurnStart(s)||!(scheduled?isAIControlled(s,faction):isPlayerControlled(s,faction))||c?.owner!==faction||c.domestic.owner!==faction)return '须在筹划阶段设置己方城市重心';
 if(typeof mode!=='string'||!Object.hasOwn(CITY_FOCUS,mode))return '内政重心无效';
 if(mode===cityFocus(c))return null;
 if(mode==='manual')delete c.domestic.focus;
 else c.domestic.focus={mode,excluded:c.domestic.focus?.excluded||[]};
 return null;
}
export function keepCityAppointment(s,officerId){
 const a=assignmentFor(s,officerId),c=a&&s.cities.find(c=>c.id===a.cityId);
 if(!isAITurnStart(s)||!c||!isPlayerControlled(s,c.owner)||!a.automatic||pendingDomesticOrder(s,officerId))return '当前无法改为手动委任';
 prioritizeManualAppointment(s,a);
 return null;
}
function availableForAppointment(s,u,reserved){
 return !reserved?.has(u.id)&&!u.mission&&!u.scouting&&!diplomaticAssignment(s,u.id)
  &&!pendingDomesticOrder(s,u.id)&&!plannedOfficer(s,u.id)&&!staffingOfficer(s,u.id);
}
// Only idle automatic posts may be reconsidered. An explicit appointment
// (including a queued one) takes precedence over the entire direction.
export function staffFocusedCity(s,c,reserved){
 if(!isAITurnStart(s)||!c.domestic.focus||c.domestic.owner!==c.owner||besieged(s,c.id))return 0;
 const faction=c.owner,d=s.campaign.domestic,focus=c.domestic.focus;
 const available=cityPersonnel(s,c.id).map(o=>o.unit).filter(u=>{
  const a=assignmentFor(s,u.id);
  return (!a||a.automatic&&!a.action&&!a.proposal)&&!focus.excluded.includes(u.id)&&availableForAppointment(s,u,reserved);
 });
 const order=cityPriority(c,domesticPriority(s,faction));
 const urgent=[cityNeedsAgriculture(s,c)&&'agriculture',cityNeedsCommerce(s,c)&&'commerce'].filter(Boolean);
 const preferred=focusDirections(focus.mode);
 const directions=[...new Set([...preferred,...urgent,...order])];
 const researchStaff=technologyStaffTarget(c,domesticWorkBudget(s,c).gold);
 const chosen=new Set(),idle=new Set(available.map(u=>u.id));
 let count=0;
 function fill(direction,target){
  if(manualDirection(s,c.id,direction))return;
  const current=d.assignments.filter(a=>a.cityId===c.id&&a.direction===direction);
  const occupied=current.filter(a=>!idle.has(a.officerId)||chosen.has(a.officerId)).length;
  const need=target-occupied;
  if(need<=0)return;
  const pool=available.filter(u=>!chosen.has(u.id));
  if(!pool.length)return;
  const ranked=rankOfficerCandidates(s,pool,{task:'domestic',city:c.id,direction,automatic:true});
  const team=direction==='technology'&&researchStaff===2;
  const candidates=ranked.filter(x=>x.recommendation.available||team&&!domesticAssignmentError(s,c.id,direction,[x.unit.id]));
  if(team&&candidates.length<need&&!candidates.some(x=>x.recommendation.available))return;
  for(const {unit} of candidates.slice(0,need)){
   const old=assignmentFor(s,unit.id);
   if(old?.direction!==direction){
    // Leave at least one real slot for a manual appointment, including
    // while the current auto appointee is finishing a paid assignment.
    if(domesticStaffing(s,c.id,direction).remaining<=1)continue;
    if(assignDomestic(s,c.id,direction,unit.id,{scheduled:true,faction,automatic:true}))continue;
    count++;
   }
   chosen.add(unit.id);
  }
 }
 for(const direction of directions)fill(direction,direction==='technology'?researchStaff:1);
 for(const direction of preferred)fill(direction,2);
 for(const u of available){
  const a=assignmentFor(s,u.id);
  if(!chosen.has(u.id)&&a?.automatic&&manualDirection(s,c.id,a.direction))cancelDomestic(s,u.id,'手动委任优先');
 }
 return count;
}
export function prepareCityAppointments(s){
 if(!isAITurnStart(s))return;
 // Computer cities have already made this pass with their courier reservations.
 for(const c of s.cities)if(c.domestic.focus&&isPlayerControlled(s,c.owner))fillCityAppointments(s,c);
}
// Focused cities may reallocate an unoccupied automatic post during a
// faction-wide appointment. Use the same selection and exclusions as execution.
export function factionAppointmentChanges(s){
 const focused=new Set(s.cities.filter(c=>c.owner===playerFaction(s)&&c.domestic.focus).map(c=>c.id));
 const previous=s.campaign.domestic.assignments.filter(a=>focused.has(a.cityId)&&a.automatic&&!a.action&&!a.proposal);
 if(!previous.length)return [];
 const preview=structuredClone(s);
 fillFactionAppointments(preview);
 return previous.flatMap(a=>{
  const next=assignmentFor(preview,a.officerId)?.direction;
  return next===a.direction?[]:[{officerId:a.officerId,cityId:a.cityId,from:a.direction,to:next}];
 });
}
// One local pass for the button and the computer's turn. Neither controller
// searches for pairs or duplicates ordinary posts just because staff are free.
export function fillCityAppointments(s,c,{scheduled=false,reserved}={}){
 if(!isAITurnStart(s)||c.domestic.owner!==c.owner||besieged(s,c.id))return 0;
 const faction=c.owner;
 if(!(scheduled?isAIControlled(s,faction):isPlayerControlled(s,faction)))return 0;
 if(c.domestic.focus)return staffFocusedCity(s,c,reserved);
 const units=cityPersonnel(s,c.id).map(o=>o.unit).filter(u=>!assignmentFor(s,u.id)&&availableForAppointment(s,u,reserved));
 let count=0;
 for(const direction of domesticPriority(s,faction)){
  if(!units.length)break;
  if(domesticStaffing(s,c.id,direction).used)continue;
  const best=firstDomesticMatch(s,units,c.id,direction,true);
  if(best&&!assignDomestic(s,c.id,direction,best.unit.id,{faction,scheduled,automatic:true})){
   units.splice(units.indexOf(best.unit),1);
   count++;
  }
 }
 return count;
}
export function fillFactionAppointments(s,{faction=playerFaction(s),scheduled=false}={}){
 if(!isAITurnStart(s)||!(scheduled?isAIControlled(s,faction):isPlayerControlled(s,faction)))return {error:'须在筹划阶段统一委任'};
 let count=0;
 for(const c of s.cities)if(c.owner===faction)count+=fillCityAppointments(s,c,{scheduled});
 return {count};
}
