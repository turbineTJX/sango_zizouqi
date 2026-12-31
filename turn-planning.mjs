import {adviceStory} from './domestic-incidents.mjs';
import {playerFaction} from './player-faction.mjs';
import {isPlanning,activeBattles} from './campaign-state.mjs';
import {pendingArmyAppointments} from './postbattle-appointments.mjs';
import {cityPersonnel} from './city-personnel.mjs';
import {cityStaffStatus} from './city-staff-status.mjs';
import {assignmentFor,besieged,pendingDomesticOrder} from './domestic-state.mjs';
import {domesticStaffing,cityFocus,focusDirections} from './domestic-staffing.mjs';
import {diplomaticAssignment} from './diplomacy-relations.mjs';
import {plannedOfficer} from './strategic-intent.mjs';
import {cityNeedsAgriculture,cityNeedsCommerce} from './economy.mjs';
import {ACTIONS,DIRECTIONS} from './domestic-designs.mjs';
import {rankOfficerCandidates} from './officer-recommendation.mjs';
import {withPlanningQueries} from './planning-queries.mjs';
import {intelligenceWorld} from './strategic-vision.mjs';

// A vacant seat is actionable only if it can be filled without breaking
// another order. A governor may also do domestic work, and vice versa.
function cityPlan(s,c){
 const staff=cityStaffStatus(s,c);
 const available=cityPersonnel(s,c.id).filter(({unit:u,army})=>!army&&!u.scouting&&!diplomaticAssignment(s,u.id)
  &&!pendingDomesticOrder(s,u.id)&&!plannedOfficer(s,u.id)&&!s.campaign.diplomacy.orders.some(q=>q.officerIds.includes(u.id)));
 const free=available.filter(o=>!assignmentFor(s,o.unit.id));
 const needsGovernor=!c.governor&&available.length>0;
 const directed=c.domestic.focus||s.campaign.domestic.assignments.some(a=>a.cityId===c.id)
  ||s.campaign.domestic.orders.some(q=>q.cityId===c.id&&q.kind==='assign');
 const needsStaff=!directed&&free.length>0&&!besieged(s,c.id);
 return {city:c,staff,available,free,needsGovernor,needsStaff,pending:needsGovernor||needsStaff};
}

// Only propose a change for a real local need. Keep new instructions, queued
// orders and sole essential producers out of the pool. Re-evaluate on opening
// the picker, never reserve the job or draw a random outcome during browsing.
function officerProposal(s,{city:c,available,free}){
 if(free.length||!available.length||besieged(s,c.id))return null;
 const jobs=s.campaign.domestic.assignments.filter(a=>a.cityId===c.id);
 const candidates=available.filter(o=>{
  const a=assignmentFor(s,o.unit.id);
  return a?.lastTurn>0&&!a.proposal;
 });
 if(!candidates.length)return null;
 const needs=new Map();
 const suspended=ACTIONS[c.domestic.suspended?.key];
 if(suspended)needs.set(suspended.direction,'工事未竟');
 if(cityNeedsAgriculture(s,c))needs.set('agriculture',c.hunger?'已缺粮':'须多备军粮');
 if(cityNeedsCommerce(s,c))needs.set('commerce','军资吃紧');
 for(const d of focusDirections(cityFocus(c)))if(!needs.has(d))needs.set(d,'尚缺主事之人');
 for(const [direction,reason] of needs){
  if(domesticStaffing(s,c.id,direction).used)continue;
  const pool=candidates.map(o=>o.unit).filter(u=>{
   const old=assignmentFor(s,u.id).direction;
   return !needs.has(old)||jobs.some(a=>a.direction===old&&a.officerId!==u.id);
  });
  const ranked=rankOfficerCandidates(s,pool,{task:'domestic',city:c.id,direction}).filter(x=>x.recommendation.available);
  const choice=ranked.find(x=>!assignmentFor(s,x.unit.id).action)||ranked[0];
  if(!choice)continue;
  const unit=choice.unit,from=assignmentFor(s,unit.id);
  return {adviceCode:adviceStory(s,c,unit,direction),key:[s.campaign.day,c.id,from.id,direction].join('/'),city:c,unit,from,direction,reason};
 }
 return null;
}

function battlePlans(s,faction){
 const rows=activeBattles(s).filter(r=>r.battle.sides.some(side=>side.faction===faction)).map(r=>{
  const pending=r.awaiting?'待应战':r.battle.reinforcementCouncil?'进行后军议':r.control==='manual'&&!r.battle.deploymentLocked?'进行后布阵':'';
  return {id:r.id,name:r.name,pending:!!pending,status:pending||(r.control==='manual'?'亲自指挥':'委托作战'),awaiting:r.awaiting};
 });
 for(const p of pendingArmyAppointments(s)){
  const a=s.armies.find(a=>a.id===p.armyId&&a.faction===faction);
  if(a)rows.push({id:p.battleId,name:a.name,pending:true,status:'战后待补任',appointment:true});
 }
 return rows.sort((a,b)=>Number(b.pending)-Number(a.pending));
}

export function turnPlan(state,ui={}){
 if(!isPlanning(state)||state.campaign.allAI)return null;
 const s=intelligenceWorld(state),faction=playerFaction(s);
 const cities=s.cities.filter(c=>c.owner===faction&&c.citySize!=='small').map(c=>cityPlan(s,c)).sort((a,b)=>Number(b.pending)-Number(a.pending));
 const idle=cities.flatMap(({city,staff})=>staff.idle.map(o=>({unit:o.unit,city})));
 const battles=battlePlans(s,faction);
 const proposals=s.campaign.day>(s.campaign.startDay??1)?withPlanningQueries(s,()=>cities.map(row=>officerProposal(s,row))
  .filter(p=>p&&!ui.keptProposals?.has(p.key))):[];
 const counts={officers:idle.length,cities:cities.filter(x=>x.pending).length,battles:battles.filter(x=>x.pending).length,proposals:proposals.length};
 return {cities,idle,battles,proposals,counts,ready:!(counts.officers||counts.cities||counts.battles)};
}

export function officerOpenings(s,cityId){
 return Object.keys(DIRECTIONS).filter(d=>domesticStaffing(s,cityId,d).remaining);
}
