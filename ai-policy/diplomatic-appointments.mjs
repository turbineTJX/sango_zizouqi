import {assignDiplomat,diplomaticCandidates,diplomaticOfficerCandidates,diplomaticOpening,prepareDiplomaticProposal} from '../diplomatic-proposals.mjs';
import {dismissDiplomat} from '../diplomatic-operations.mjs';
import {withDiplomaticRouteQueries} from '../diplomatic-travel.mjs';
import {diplomaticPriorities} from './diplomatic-purpose.mjs';
import {assignmentFor} from '../domestic-state.mjs';
import {diplomaticAssignment} from '../diplomacy-relations.mjs';
import {diplomaticRate,envoyMethod} from '../diplomatic-traits.mjs';
import {DIPLOMACY_RULES as R,DIPLOMACY_AI as AI,DIPLOMACY_DIRECTIONS as DIRECTIONS} from '../data/design/diplomacy-rules.mjs';
import {necessaryEnvoyDefender} from './envoy-city-defense.mjs';
import {economicStaffingError} from '../economy.mjs';
import {cityBudget} from '../city-budget.mjs';
import {withPlanningQueries} from '../planning-queries.mjs';
import {factionStrategicProfile} from './faction-assessment.mjs';
import {mapNode as town} from '../road-network.mjs';
import {isAIControlled} from '../player-faction.mjs';

const shortageGoals=new Set(['buyGrain','sellGrain','funding','peace','prisoners','withdraw']);

function rankedOpenings(s,faction,eligible,preview,advisor){
 const d=s.campaign.diplomacy,rows=[],bySite=new Map(),defenses=new Map();
 const profile=factionStrategicProfile(s,faction);
 const automatic=(advisor||isAIControlled(s,faction))&&d.policies[faction].goal==='auto';
 const priority=automatic?diplomaticPriorities(s,faction):c=>c;
 for(const direction of Object.keys(DIRECTIONS))for(const o of diplomaticOfficerCandidates(s,faction,direction)){
  const officerId=o.unit.id,current=diplomaticAssignment(s,officerId);
  if(!eligible(officerId,direction)||o.work?.action||current?.projectId||current?.dismissed||current?.waitAction)continue;
  if(d.orders.some(order=>order.officerIds.includes(officerId))||current&&current.homeCity!==o.location)continue;
  const home=town(s,o.location);
  if(home?.owner!==faction||!current&&economicStaffingError(s,home,[officerId])||necessaryEnvoyDefender(s,home,officerId,defenses))continue;

  // Share proposals only between envoys drafting the same terms.
  const appointment={faction,direction,officerId,homeCity:o.location},key=direction+':'+o.location+':'+JSON.stringify(envoyMethod(o.unit,direction));
  if(!bySite.has(key)){
   const options=diplomaticCandidates(s,appointment).map(candidate=>{
    const aim=priority(candidate);
    if(!aim)return {...candidate,score:0,reason:'暂无需要办理的外交事务',defer:true};
    // Replace the generic priority, retaining the actual route cost.
    return {...candidate,score:candidate.score-candidate.priority+aim.priority,reason:aim.reason};
   }).sort((a,b)=>Number(!!a.defer)-Number(!!b.defer)||b.score-a.score);
   bySite.set(key,options);
  }
  const budget=cityBudget(s,home,{includeWork:false});
  for(const candidate of bySite.get(key)){
   // Feasibility previews retain priced alternatives with zero strategic value.
   if(candidate.defer&&!preview)continue;
   if(budget.shortages.gold>0&&!shortageGoals.has(candidate.goal))continue;
   const {proposal,error,fee}=diplomaticOpening(s,appointment,candidate);
   if(!proposal||error)continue;
   const rate=diplomaticRate(o.unit,direction),waitingDays=Math.ceil(proposal.workDays/rate);
   const opportunity=o.work?AI.occupationCost*profile.developmentWeight:0;
   const score=candidate.defer?0:candidate.score+rate*50*AI.abilityPerPoint-opportunity-fee*AI.feePerPoint-waitingDays*AI.workPerDay;
   rows.push({officerId,direction,goal:candidate.goal,target:candidate.other,score,reason:candidate.reason,waitingDays,candidate});
   break;
  }
 }
 return rows.sort((a,b)=>b.score-a.score||a.officerId.localeCompare(b.officerId)||a.direction.localeCompare(b.direction));
}
function planOpenings(s,faction,eligible,preview=false,advisor=false){
 return withDiplomaticRouteQueries(s,()=>withPlanningQueries(s,()=>rankedOpenings(s,faction,eligible,preview,advisor)));
}
export function recommendedEnvoy(s,faction,eligible,accept){
 return planOpenings(s,faction,eligible,false,true).find(row=>row.score>=R.aiAssignmentScore&&accept(row));
}
export function diplomaticAIPlan(s,faction){
 return planOpenings(s,faction,()=>true,true).map(({candidate,...row})=>row);
}

function appointAndDepart(s,faction,incumbent){
 const existing=s.campaign.diplomacy.assignments.filter(a=>a.faction===faction&&!a.dismissed);
 if(!incumbent&&existing.length>=R.aiMaxDiplomats)return false;
 const occupied=new Set(existing.filter(a=>a!==incumbent).map(a=>a.direction));
 const [best]=planOpenings(s,faction,(id,direction)=>!occupied.has(direction)&&
  (incumbent?id===incumbent.officerId:!diplomaticAssignment(s,id)));
 if(!best||best.score<R.aiAssignmentScore)return false;
 const result=assignDiplomat(s,best.officerId,best.direction,{faction,choice:'after',scheduled:true});
 if(!result.applied)return false;
 const appointment=diplomaticAssignment(s,best.officerId);
 return !!prepareDiplomaticProposal(s,appointment,best.candidate);
}

export function reviewDiplomaticAppointments(s,factions,canStaff){
 // Keep the existing departure order. Each appointment sees all earlier payments and proposals.
 const toReview=new Set(factions.filter(canStaff));
 for(const a of [...s.campaign.diplomacy.assignments]){
  if(!isAIControlled(s,a.faction)||a.dismissed||a.projectId)continue;
  if(a.waitAction){
   if(assignmentFor(s,a.officerId)?.action?.id===a.waitAction){a.waiting='等待内政结束';continue;}
   a.waitAction=null;
  }
  if(necessaryEnvoyDefender(s,town(s,a.homeCity),a.officerId,new Map())){
   a.waiting='本旬留城守备';
   continue;
  }
  if(toReview.has(a.faction)&&appointAndDepart(s,a.faction,a)){
   toReview.delete(a.faction);
  }else{
   // Reusing an existing appointment must not bypass the same purpose,
   // staffing and minimum score checks as a new departure.
   if(a.waiting==='已返城'&&!s.campaign.diplomacy.orders.some(q=>q.officerIds.includes(a.officerId))){
    dismissDiplomat(s,a.officerId,{faction:a.faction,scheduled:true});
   }else a.waiting='本旬暂无合适的外交任务';
  }
 }
 for(const faction of toReview)appointAndDepart(s,faction,null);
}
