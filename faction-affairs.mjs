import {reliefPosts} from './war-recovery.mjs';
import {assignDomestic,setDomesticPriority,cancelDomestic,prioritizeManualAppointment} from './domestic-appointments.mjs';
import {assignmentFor,besieged,pendingDomesticOrder,domesticPriority} from './domestic-state.mjs';
import {domesticWorkBudget} from './domestic-candidates.mjs';
import {isMainCity} from './city-classification.mjs';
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
 if(!isMainCity(c))return '府不设内政委任';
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
// An extra team is useful only if there is a real second task. The common
// picker still checks work, funding and the city's manual choices.
function staffDemand(s,c){
 const war=c.domestic.war,needs=Object.keys(reliefPosts).filter(d=>war[reliefPosts[d]]>0);
 const capacity=c.farm+c.commerce;
 const demand={commerce:1,agriculture:1,military:1,martial:1,talent:1,technology:1};
 if(capacity>=6){
  if(cityNeedsCommerce(s,c)||c.commerce>=4)demand.commerce++;
  if(cityNeedsAgriculture(s,c)||c.farm>=4)demand.agriculture++;
 }
 if(c.wounded>0||c.units.some(u=>u.wounded>0))demand.military++;
 if(c.buildings.walls[c.id]?.hp<c.buildings.walls[c.id]?.maxHp)demand.military++;
 for(const key of needs)demand[key]++;
 return {needs,demand};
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
 const {needs,demand}=staffDemand(s,c);
 const directions=[...new Set([...preferred,...urgent,...needs,...order])];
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
 for(const direction of directions)if(demand[direction]>1)fill(direction,demand[direction]);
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
export function factionAppointmentChanges(s,preview=null){
 const focused=new Set(s.cities.filter(c=>c.owner===playerFaction(s)&&c.domestic.focus).map(c=>c.id));
 const previous=s.campaign.domestic.assignments.filter(a=>focused.has(a.cityId)&&a.automatic&&!a.action&&!a.proposal);
 if(!previous.length)return [];
 if(!preview){preview=structuredClone(s);fillFactionAppointments(preview);}
 return previous.flatMap(a=>{
  const next=assignmentFor(preview,a.officerId)?.direction;
  return next===a.direction?[]:[{officerId:a.officerId,cityId:a.cityId,from:a.direction,to:next}];
 });
}
// The council's unapproved assignments are separate from real, active orders.
export function appointmentReview(s,hall){
 if(!hall?.proposal||hall.manual)return {changes:factionAppointmentChanges(s)};
 const next=structuredClone(s);
 const result=fillFactionAppointments(next),changes=factionAppointmentChanges(s,next);
 if(!result.count&&!changes.length)return {changes};
 const own=new Set(s.cities.filter(c=>c.owner===playerFaction(s)).map(c=>c.id));
 const assignments=world=>new Map(world.campaign.domestic.assignments.filter(a=>own.has(a.cityId)).map(a=>[a.officerId,a]));
 const before=assignments(hall.proposal.draft),after=assignments(next);
 const scouts=hall.rows.scout.filter(row=>row.change);
 const differences=[];
 for(const officerId of new Set([...before.keys(),...after.keys()])){
  const a=before.get(officerId),b=after.get(officerId);
  if(a?.cityId!==b?.cityId||a?.direction!==b?.direction)differences.push({officerId,from:a,to:b});
 }
 return {changes,draft:{original:before.size,appointed:after.size,scouts,differences}};
}
// Fill missing directions before a second shift. Never displace hand-picked staff.
export function fillCityAppointments(s,c,{scheduled=false,reserved}={}){
 if(!isMainCity(c)||!isAITurnStart(s)||c.domestic.owner!==c.owner||besieged(s,c.id))return 0;
 const faction=c.owner;
 if(!(scheduled?isAIControlled(s,faction):isPlayerControlled(s,faction)))return 0;
 if(c.domestic.focus)return staffFocusedCity(s,c,reserved);
 const units=cityPersonnel(s,c.id).map(o=>o.unit).filter(u=>!assignmentFor(s,u.id)&&availableForAppointment(s,u,reserved));
 let count=0;
 if(!units.length)return 0;
 const {needs,demand}=staffDemand(s,c),priorities=domesticPriority(s,faction);
 const order=[...new Set([...needs,...priorities])];
 for(let shift=1;shift<=Math.max(...Object.values(demand));shift++)for(const direction of order){
  if(!units.length)break;
  const slots=domesticStaffing(s,c.id,direction);
  if(slots.used>=shift||shift>demand[direction]||!slots.remaining||shift>1&&(slots.remaining<=1||manualDirection(s,c.id,direction)))continue;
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
