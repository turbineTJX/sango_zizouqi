import {assignDiplomat,diplomaticCandidates,diplomaticOfficerCandidates,diplomaticOpening,
 prepareDiplomaticAssignment,prepareDiplomaticProposal,withDiplomaticRouteQueries} from '../diplomacy.mjs';
import {diplomaticAssignment} from '../diplomacy-relations.mjs';
import {diplomaticRate} from '../diplomatic-traits.mjs';
import {DIPLOMACY_RULES as R,DIPLOMACY_AI as AI,DIPLOMACY_DIRECTIONS as DIRECTIONS} from '../data/design/diplomacy-rules.mjs';
import {necessaryEnvoyDefender} from './envoy-city-defense.mjs';
import {economicStaffingError} from '../economy.mjs';
import {cityBudget} from '../city-budget.mjs';
import {withPlanningQueries} from '../planning-queries.mjs';
import {factionStrategicProfile} from '../strategic-ai.mjs';
import {mapNode as town} from '../road-network.mjs';
import {isAIControlled} from '../player-faction.mjs';

const shortageGoals=new Set(['buyGrain','sellGrain','funding','peace','prisoners','withdraw']);

function rankedOpenings(s,faction,eligible){
 const d=s.campaign.diplomacy,rows=[],bySite=new Map(),defenses=new Map();
 const profile=factionStrategicProfile(s,faction);
 for(const direction of Object.keys(DIRECTIONS))for(const o of diplomaticOfficerCandidates(s,faction,direction)){
  const officerId=o.unit.id,current=diplomaticAssignment(s,officerId);
  if(!eligible(officerId,direction)||o.work?.action||current?.projectId||current?.dismissed||current?.waitAction)continue;
  if(d.orders.some(order=>order.officerIds.includes(officerId))||current&&current.homeCity!==o.location)continue;
  const home=town(s,o.location);
  if(home?.owner!==faction||!current&&economicStaffingError(s,home,[officerId])||necessaryEnvoyDefender(s,home,officerId,defenses))continue;

  // A city's routes and terms are shared. Admission and scoring use this officer's fee and rate.
  const appointment={faction,direction,officerId,homeCity:o.location},key=direction+':'+o.location;
  if(!bySite.has(key))bySite.set(key,diplomaticCandidates(s,appointment));
  const budget=cityBudget(s,home,{includeWork:false});
  for(const candidate of bySite.get(key)){
   if(budget.shortages.gold>0&&!shortageGoals.has(candidate.goal))continue;
   const {proposal,error,fee}=diplomaticOpening(s,appointment,candidate);
   if(!proposal||error)continue;
   const rate=diplomaticRate(o.unit,direction),waitingDays=Math.ceil(proposal.workDays/rate);
   const opportunity=o.work?AI.occupationCost*profile.developmentWeight:0;
   const score=candidate.score+rate*50*AI.abilityPerPoint-opportunity-fee*AI.feePerPoint-waitingDays*AI.workPerDay;
   rows.push({officerId,direction,goal:candidate.goal,target:candidate.other,score,reason:candidate.reason,waitingDays,candidate});
   break;
  }
 }
 return rows.sort((a,b)=>b.score-a.score||a.officerId.localeCompare(b.officerId)||a.direction.localeCompare(b.direction));
}
function planOpenings(s,faction,eligible){
 return withDiplomaticRouteQueries(s,()=>withPlanningQueries(s,()=>rankedOpenings(s,faction,eligible)));
}
export function diplomaticAIPlan(s,faction){
 return planOpenings(s,faction,()=>true).map(({candidate,...row})=>row);
}

function appointAndDepart(s,faction,incumbent){
 const existing=s.campaign.diplomacy.assignments.filter(a=>a.faction===faction&&!a.dismissed);
 if(!incumbent&&existing.length>=R.aiMaxDiplomats)return false;
 const occupied=new Set(existing.map(a=>a.direction));
 const [best]=planOpenings(s,faction,(id,direction)=>!occupied.has(direction)&&
  (incumbent?id===incumbent.officerId:!diplomaticAssignment(s,id)));
 if(!best||best.score<R.aiAssignmentScore)return false;
 const result=assignDiplomat(s,best.officerId,best.direction,{faction,choice:'after',scheduled:true});
 if(!result.applied)return false;
 const appointment=diplomaticAssignment(s,best.officerId);
 prepareDiplomaticProposal(s,appointment,best.candidate);
 return true;
}

export function reviewDiplomaticAppointments(s,factions,canStaff){
 // Keep the existing departure order. Each appointment sees all earlier payments and proposals.
 const toReview=new Set(factions.filter(canStaff));
 for(const a of [...s.campaign.diplomacy.assignments]){
  if(!isAIControlled(s,a.faction))continue;
  if(!a.dismissed&&!a.projectId&&necessaryEnvoyDefender(s,town(s,a.homeCity),a.officerId,new Map())){
   if(!a.waitAction)a.waiting='本旬留城守备';
   continue;
  }
  if(toReview.has(a.faction)&&!a.projectId&&!a.dismissed&&!a.waitAction&&appointAndDepart(s,a.faction,a)){
   toReview.delete(a.faction);
  }else{
   prepareDiplomaticAssignment(s,a);
  }
 }
 for(const faction of toReview)appointAndDepart(s,faction,null);
}