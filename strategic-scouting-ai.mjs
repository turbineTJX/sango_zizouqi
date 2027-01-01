import {runCoordinatedAction,runDecisionModule} from './ai-policy/action-runtime.mjs';
import {cityRoads} from './road-network.mjs';
import {isAITurnStart} from './ai-turn.mjs';
import {mapNode} from './map-node-data.mjs';
import {roadCost} from './road-metrics.mjs';
import {withIntelligenceQueries,receivedDispatch,cityIntelligence,cityVisible,directPointVisible,visionEnabled} from './strategic-vision.mjs';
import {dispatchScout,recallScout,scoutCandidates,scoutRoute,scoutAssignments,scoutJourney} from './scouting.mjs';
import {offensivePlans,plannedOfficer} from './strategic-intent.mjs';
import {factionsHostile,diplomaticAssignment,diplomaticProtection} from './diplomacy-relations.mjs';
import {cityPersonnel} from './city-personnel.mjs';
import {assignmentFor} from './domestic-state.mjs';
import {cancelDomestic} from './domestic-appointments.mjs';
import {STRATEGIC_SCOUTING_RULES as RULES} from './data/design/strategic-scouting-rules.mjs';
import {staffingOfficer} from './strategic-staffing.mjs';
import {cityGoldCommitment} from './city-budget.mjs';
import {scoutNeedsGarrison} from './ai-policy/frontline-garrison.mjs';
import {formingCommand} from './ai-policy/han-fronts.mjs';

const adjacent=(s,id)=>cityRoads(s).flatMap(([a,b])=>a===id?[b]:b===id?[a]:[]);
const besieged=(s,id)=>s.campaign.battles.some(b=>!b.settled&&b.kind==='siege'&&b.cityId===id);
const localWorkers=(s,c)=>cityPersonnel(s,c.id).filter(o=>!o.army&&!o.unit.mission&&!o.unit.scouting&&!diplomaticAssignment(s,o.unit.id)&&!plannedOfficer(s,o.unit.id)&&!s.campaign.domestic.orders.some(q=>q.officerIds.includes(o.unit.id))).length;
function availableScout(s,c,faction,advice=false){
 const staff=localWorkers(s,c);
 if(staff<=RULES.minimumLocalWorkers)return null;
 // Leave a second clerk for local appointments at a newly formed seat.
 if(staff===RULES.minimumLocalWorkers+1&&s.campaign.revolts?.foundings?.some(r=>
  r.kind==='mandate'&&r.id===faction&&r.city===c.id&&s.campaign.day-r.day<=120))return null;
 const available=o=>!advice?.protectedIds?.has(o.unit.id)&&!formingCommand(s,c,o.unit.id)&&!scoutNeedsGarrison(s,c,o.unit.id);
 const free=scoutCandidates(s,c.id,faction).find(available);if(free||advice)return free;
 const d=s.campaign.domestic,waiting=new Set(d.assignments.filter(a=>a.cityId===c.id&&!a.action&&!staffingOfficer(s,a.officerId)&&!['agriculture','commerce'].includes(a.direction)).map(a=>a.officerId));
 if(!waiting.size)return null;
 // Assess shared eligibility after releasing an unstarted optional appointment.
 const candidateWorld={...s,campaign:{...s.campaign,domestic:{...d,assignments:d.assignments.filter(a=>!waiting.has(a.officerId))}}};
 return scoutCandidates(candidateWorld,c.id,faction).find(available);
}
function priority(s,faction,target,frontier,planned){
 const i=cityIntelligence(s,target,faction);
 if(directPointVisible(s,mapNode(s,target),faction)||i.owner===faction||!factionsHostile(s,faction,i.owner)&&(!planned||diplomaticProtection(s,faction,i.owner)||diplomaticProtection(s,i.owner,faction)))return 0;
 if(!frontier&&!planned)return 0;
 const dispatch=receivedDispatch(s,target,faction);
 if(dispatch&&!planned&&s.campaign.day-dispatch.day<=30)return 0;
 if(i.data&&!planned)return 0; // Exploration ends once a useful report exists; known borders do not demand permanent staff.
 const age=i.day===null?RULES.unknownPriority:Math.min(RULES.maximumAgePriority,(s.campaign.day-i.day)*RULES.agePriorityPerDay);
 // Verify a warning before committing. A partner's dated troop count
 // cannot replace direct observation of leaders, roads or fortifications.
 const verify=planned&&dispatch&&dispatch.troops>0?RULES.maximumAgePriority:0;
 return (planned?RULES.planPriority:RULES.frontierPriority)+age+verify;
}

// Choose at the turn boundary from the same lawful observations as the player.
function policy_planStrategicScouting(s,faction,{prospectiveTarget=null,prospectiveTargets=[],frontierValue=null,advice=false}={}){
 if(!isAITurnStart(s))return;
 if(!visionEnabled(s)||!s.campaign.scouting)return;
 const homes=s.cities.filter(c=>c.owner===faction),frontier=new Set(homes.flatMap(c=>adjacent(s,c.id)));
 const approved=new Set(offensivePlans(s).filter(p=>p.faction===faction).map(p=>p.target));
 const planned=new Set(approved);
 if(prospectiveTarget)planned.add(prospectiveTarget);
 for(const target of prospectiveTargets)planned.add(target);
 const goal=s.campaign.ai?.factions[faction]?.strategy?.goal;if(goal?.kind==='capture'&&!['complete','cancelled'].includes(goal.status))planned.add(goal.targetCity);
 const score=id=>priority(s,faction,id,frontier.has(id),planned.has(id));
 if(!advice)for(const t of [...scoutAssignments(s)].filter(t=>t.faction===faction)){
  const target=mapNode(s,t.targetCity),direct=directPointVisible(s,target,faction);
  if(mapNode(s,t.homeCity)?.owner!==faction||direct)recallScout(s,t.officerId,{faction});
 }
 if(!advice)for(const c of homes){
  const tasks=scoutAssignments(s).filter(t=>t.faction===faction&&t.homeCity===c.id).sort((a,b)=>score(a.targetCity)-score(b.targetCity)||b.id.localeCompare(a.id));
  for(const t of tasks){if(localWorkers(s,c)>=RULES.minimumLocalWorkers)break;recallScout(s,t.officerId,{faction});}
 }
 if(scoutAssignments(s).filter(t=>t.faction===faction).length>=RULES.maxAssignments)return;
 const choices=[];
 // Recall and dispatch both change vision. Share sources only while ranking.
 withIntelligenceQueries(s,()=>{
  let preferred=null;
  for(const c of homes.filter(c=>!besieged(s,c.id))){
   const officer=availableScout(s,c,faction,advice);
   if(!officer)continue;
   for(const target of new Set([...adjacent(s,c.id),...planned])){
    if(advice?.specific&&advice.specific!==target)continue;
    const value=score(target);
    const explore=frontierValue&&!planned.size&&!cityIntelligence(s,target,faction).data&&priority(s,faction,target,true,true);
    if(!value&&!explore||cityVisible(s,target,faction))continue;
    const path=scoutRoute(s,c.id,target);if(!path?.length)continue;
    const trip=scoutJourney(s,c.id,path);if(c.gold-cityGoldCommitment(s,c).total<trip.gold)continue;
    let from=c.id,distance=0;for(const to of path){distance+=roadCost(s,from,to);from=to;}
    const rank=approved.has(target)?3:planned.has(target)&&goal?.targetCity===target?2:planned.has(target)?1:0;
    const choice={c,target,officer,value,distance,rank};
    if(value)choices.push(choice);
    if(explore){
     const interest=frontierValue(c.id,target,trip.days);
     if(!preferred||interest>preferred.interest||interest===preferred.interest&&distance<preferred.distance)
      preferred={...choice,value:explore,rank:1,interest};
    }
   }
  }
  if(preferred)choices.push(preferred);
 });
 // One slot for an accessible front, the rest for ordinary exploration.
 choices.sort((a,b)=>b.rank-a.rank||b.value-a.value||a.distance-b.distance||(b.officer?.unit.intellect||0)-(a.officer?.unit.intellect||0)||a.target.localeCompare(b.target)||a.c.id.localeCompare(b.c.id));
 for(const x of choices){
  const tasks=scoutAssignments(s).filter(t=>t.faction===faction);
  if(tasks.some(t=>t.targetCity===x.target))continue;
  if(tasks.length>=RULES.maxAssignments)break;
  const trip=scoutJourney(s,x.c.id,scoutRoute(s,x.c.id,x.target));if(x.c.gold-cityGoldCommitment(s,x.c).total<trip.gold)continue;
  // Earlier assignments may have consumed this city's best officer.
  const officer=availableScout(s,x.c,faction,advice);if(!officer)continue;
  if(assignmentFor(s,officer.unit.id))cancelDomestic(s,officer.unit.id,'优先取得边境侦察情报，调整尚未开始的事务');
  dispatchScout(s,x.c.id,officer.unit.id,x.target,{faction,scheduled:true});
 }
}

// A feasible scouting assignment gets its first/fresh report before committing
// an offensive. With no available scout, the normal conservative estimate applies.
export function waitingForStrategicScout(s,faction,target){
 if(!visionEnabled(s)||cityVisible(s,target,faction))return false;
 const i=cityIntelligence(s,target,faction);
 if(i.data)return false;
 if(scoutAssignments(s).some(t=>t.faction===faction&&t.targetCity===target&&!t.paused))return true;
 // A full scout queue is not permission to attack a different unknown city.
 // Wait only where a real local observer, lawful route and fee are available;
 // the next boundary can dispatch it when an existing observation finishes.
 return s.cities.some(c=>c.owner===faction&&!besieged(s,c.id)&&availableScout(s,c,faction)&&(()=>{
  const path=scoutRoute(s,c.id,target);return path?.length&&c.gold-cityGoldCommitment(s,c).total>=scoutJourney(s,c.id,path).gold;
 })());
}

export function planStrategicScouting(...args){return runDecisionModule('planStrategicScouting',args,()=>policy_planStrategicScouting(...args));}
