import {STRATEGIC_PLANNING_RULES as R} from './data/design/strategic-planning-rules.mjs';
import {runStrategicAlgorithm,strategicAlgorithmProfile} from './strategic-algorithms.mjs';
import {emptyVictory,planVictoryStrategy} from './strategic-victory.mjs';
import {isMainCity} from './city-classification.mjs';
import {offensivePlans} from './strategic-intent.mjs';
import {capturePreference,regionalPreference} from './ai-policy/faction-methods.mjs';
import {hanFront} from './ai-policy/han-fronts.mjs';
import {grainCapacity} from './city-resources.mjs';
import {localFoodUse} from './city-logistics.mjs';
import {ECONOMY_RULES} from './data/design/economy-rules.mjs';
import {CAMPAIGN_TIME} from './campaign-calendar.mjs';

export const newFactionStrategy=(totalCities=0,ownedCities=0)=>({version:R.version,revision:0,updatedDay:0,neighbors:{},goal:null,trace:[],militarySignature:'',critical:false,victory:emptyVictory(totalCities,ownedCities)});
const key=g=>g&&[g.kind,g.targetFaction,g.targetCity,g.staging].join(':');
// Once a front is selected, a close alternative can buy a margin against
// changes during a long march. Never start a second round of upsizing.
function longMarchAlternative(best,variants){
 const base=best.offensiveEvaluation;
 if(!best.localColumn||!best.canDepartNow||!(best.assaultDays>10&&base?.opposition?.field>0))return null;
 return variants.find(g=>{
  const e=g.offensiveEvaluation;
  return key(g)===key(best)&&g.localColumn&&g.ready&&g.retainsGarrison&&g.canDepartNow
   &&g.utility>=Math.max(0,best.utility-2)&&g.forces.unitCount===best.forces.unitCount+1
   &&g.assaultDays<=best.assaultDays&&e?.accepted&&e.supplyDays<=base.supplyDays
   &&e.consumedGrain<=base.consumedGrain*1.2&&e.advantage>base.advantage&&e.estimatedLosses<base.estimatedLosses;
 });
}
export function chooseFactionStrategy(context,profile,previous,candidates,{activePlan=null,force=false,algorithms=R.algorithms,admission=[],temperament=null,inspect=null}={}){
 const {victory}=planVictoryStrategy(context,previous.victory);
 const neighbors=Object.fromEntries(context.neighbors.map(f=>{const pressure=context.enemies.filter(a=>a.faction===f).reduce((n,a)=>n+a.power,0);
  return [f,{mode:context.hostile[f]?'defend':'peace',pressure,reason:context.hostile[f]?'保留边境守备':'维持现有和平关系'}];}));
 const ownPower=context.ownCities.reduce((n,c)=>n+(c.power??c.troops),0),pressure=context.enemies.reduce((n,a)=>n+a.power,0);
 let goals=candidates.map(c=>({...c}));
 const threatened=context.ownCities.filter(c=>c.besieged||(context.defenseShortfalls?.includes(c.id)??context.enemies.some(a=>(a.next||a.location)===c.id))).sort((a,b)=>Number(b.besieged)-Number(a.besieged)||a.id.localeCompare(b.id));
 const reserved=new Set(threatened.map(c=>c.id));
 goals=goals.filter(g=>g.kind!=='capture'||!reserved.has(g.staging)&&!g.requirements?.some(r=>reserved.has(r.cityId)));
 if(threatened.length)goals.push({kind:'defend',targetFaction:null,targetCity:threatened[0].id,staging:threatened[0].id,ready:true,
  score:R.defensePriority,reason:'实际来袭或围城，优先保境'});
 if(!activePlan&&pressure>ownPower*R.peacePressureRatio&&context.neighbors.some(f=>context.hostile[f])){
  const other=context.neighbors.filter(f=>context.hostile[f]).sort((a,b)=>(neighbors[b].pressure-neighbors[a].pressure)||a.localeCompare(b))[0];
  goals.push({kind:'peace',targetFaction:other,targetCity:null,staging:null,ready:true,score:R.defensePriority,reason:'已知军事压力过大，保留守备并争取减少战线'});
 }
 const recovery=context.ownCities.filter(c=>c.shortages.gold||c.shortages.grain||c.wounded).sort((a,b)=>(b.shortages.grain+ b.shortages.gold-a.shortages.grain-a.shortages.gold)||a.id.localeCompare(b.id));
 goals.push({kind:recovery.length?'recover':'develop',targetFaction:null,targetCity:recovery[0]?.id||null,staging:null,ready:true,score:0,reason:recovery.length?'恢复本城预算、伤兵与持续生产，为统一准备下一次行动':'发展可用产能，为统一全国积累真实兵粮'});
 const methods=algorithms.selector==='faction-methods-v1',regional=regionalPreference(context,profile);
 const seats=new Set(context.territory.cities.filter(isMainCity).map(c=>c.id));
 const front=hanFront(context,profile);
 const readyAttack=g=>g.kind==='capture'&&!!g.ready&&g.utility>=0;
 goals.forEach((g,i)=>{
  g.id=g.candidateId||key(g)+':'+i;
  g.utility=runStrategicAlgorithm('goalEvaluator',algorithms,{candidate:g,context,profile,rules:R}).score;
  if(methods&&g.kind==='capture'&&g.utility>=0){
   g.utility+=capturePreference(profile.approach,g);
   // The action-purpose evaluator gives a post and a seat the same expansion
   // value. Add the bounded victory component only for admitted expeditions.
   // Muster estimates already include it in their preparation score.
   if(g.ready&&algorithms.offensiveEvaluator==='action-purpose-v1'&&seats.has(g.targetCity))g.utility+=g.victoryValue?.territory||0;
  }
  const aim=methods&&readyAttack(g)&&front(g.staging,g.targetCity,g);
  if(aim?.preference){g.utility+=aim.preference;g.reason+='，'+aim.reason;}
  if(methods&&readyAttack(g)&&regional(g)){
   g.utility+=6;
   g.reason+='，顺势巩固根据地周边';
  }
 });
 if(new Set(goals.map(g=>g.id)).size!==goals.length)throw Error('战略候选编号重复');
 // Apply the default selector's readiness priority BEFORE pruning. Otherwise
 // an unfunded variant for one city can hide an army already able to march.
 goals.sort((a,b)=>(methods&&Number(readyAttack(b))-Number(readyAttack(a)))||b.utility-a.utility||key(a).localeCompare(key(b)));
 // Keep geographical choices rather than eight near-identical rosters for
 // the first city examined. All variants have passed the common admission
 // checks and the registered evaluator has scored them before this pruning.
 const incumbent=previous.goal&&!['complete','cancelled'].includes(previous.goal.status)&&goals.find(g=>key(g)===key(previous.goal)&&g.utility>=0);
 const targets=new Map();for(const g of goals.filter(g=>g.kind==='capture'))if(!targets.has(g.targetCity))targets.set(g.targetCity,g);
 const retained=incumbent?.kind==='capture'?[...targets.values()].filter(g=>g!==incumbent).slice(0,R.candidateLimit-1).concat(incumbent):[...targets.values()].slice(0,R.candidateLimit);
 const variants=goals;
 goals=goals.filter(g=>g.kind!=='capture'||retained.includes(g));
 const selectedId=runStrategicAlgorithm('selector',algorithms,{context,profile,candidates:goals,previousGoal:previous.goal,rules:R});
 let best=goals.find(g=>g.id===selectedId);
 // Continuity breaks ties within a method. It must not restore an abandoned
 // campaign, block an executable attack with a wish, or veto recovery.
 if(!force&&!context.critical&&!threatened.length&&incumbent?.kind==='capture'&&best.kind==='capture'
  &&incumbent.ready===best.ready&&best.utility<incumbent.utility+R.switchMargin)best=incumbent;
 // A nearby second depot can replace officers finishing a paid task.
 // Buy back the missed review interval only at the same objective and
 // only with a funded force at least as convincing as the delayed one.
 if(!activePlan&&readyAttack(best)&&best.canDepartNow===false&&best.assaultDays>CAMPAIGN_TIME.daysPerTurn){
  const alternative=variants.find(g=>readyAttack(g)&&g.targetCity===best.targetCity&&g.independentApproaches&&g.canDepartNow
   &&g.assaultDays<best.assaultDays+CAMPAIGN_TIME.daysPerTurn&&g.utility>=best.utility-R.switchMargin
   &&g.offensiveEvaluation?.advantage>=best.offensiveEvaluation?.advantage);
  if(alternative){
   alternative.reason+='，两城改派可即刻出发的部队，分路按期接敌';
   goals=[alternative,...goals.filter(g=>g!==best&&g!==alternative)];
   best=alternative;
  }
 }
 if(methods&&!activePlan&&readyAttack(best)){
  const extra=longMarchAlternative(best,variants);
  if(extra){
   extra.reason+='，远征增派一队以降低预计战损';
   goals=[extra,...goals.filter(g=>g!==best&&g!==extra)];
   best=extra;
  }
 }
 if(activePlan)best={id:previous.goal?.planId===activePlan.id?previous.goal.candidateId:'plan:'+activePlan.id,kind:'capture',targetFaction:context.territory.cities.find(c=>c.id===activePlan.target)?.owner||null,
  targetCity:activePlan.target,staging:activePlan.staging,ready:true,utility:previous.goal?.planId===activePlan.id?previous.goal.score:0,score:previous.goal?.planId===activePlan.id?previous.goal.score:0,reason:activePlan.reason,requirements:activePlan.requirements,forecast:previous.goal?.planId===activePlan.id?previous.goal.forecast:null,victoryValue:previous.goal?.planId===activePlan.id?previous.goal.victoryValue:null,military:activePlan.military};
 if(inspect)inspect(best,goals);
 if(best.kind==='capture'){
  const target=context.territory.cities.find(c=>c.id===best.targetCity);
  if(target&&victory.status==='active')victory.focus={province:target.province,targetCity:target.id,reason:'集中当前可行主攻，逐步占领全部主城取得胜利'};
 }
 if(best.kind==='capture'&&neighbors[best.targetFaction])neighbors[best.targetFaction]={...neighbors[best.targetFaction],mode:'attack',reason:'集中当前主攻方向，其他边境保留守备'};
 if(best.kind==='peace'&&neighbors[best.targetFaction])neighbors[best.targetFaction]={...neighbors[best.targetFaction],mode:'peace',reason:'争取签约，条约生效前继续守备'};
 const changed=key(best)!==key(previous.goal),goal={candidateId:best.id,kind:best.kind,targetFaction:best.targetFaction,targetCity:best.targetCity,staging:best.staging,
  status:activePlan?'running':best.ready?'ready':'preparing',score:best.utility,createdDay:changed?context.day:previous.goal.createdDay,reason:best.reason,
  planId:activePlan?.id||null,requirements:best.requirements||[],forecast:best.forecast||null,victoryValue:best.victoryValue||null,military:best.offensiveEvaluation?.military||best.military||null};
 const trace={day:context.day,reason:force?'军情或供给发生重大变化':'战略条件复核',temperament:structuredClone(temperament),selected:key(goal),victory:structuredClone(victory),algorithms:strategicAlgorithmProfile(algorithms),candidates:goals.slice(0,R.candidateLimit).map(g=>({candidateId:g.id,kind:g.kind,target:g.targetCity,score:g.utility,ready:g.ready,reason:g.reason,forecast:g.forecast||null,victoryValue:g.victoryValue||null,purpose:g.offensiveEvaluation?.purpose||null,military:g.offensiveEvaluation?.military||null})),admission:structuredClone(admission.slice(0,R.candidateLimit*(R.forceVariants+1)))};
 return {version:R.version,revision:previous.revision+1,updatedDay:context.day,neighbors,goal,
  trace:[...previous.trace,trace].slice(-R.traceLimit),militarySignature:context.militarySignature,critical:context.critical,victory};
}
export function strategicDemand(s,cityId){
 const c=s.cities.find(c=>c.id===cityId),g=s.campaign.ai?.factions[c?.owner]?.strategy?.goal;
 const plans=offensivePlans(s).filter(p=>p.faction===c?.owner&&p.requirements?.some(r=>r.cityId===cityId));
 if(plans.length){const rows=plans.flatMap(p=>p.requirements.filter(r=>r.cityId===cityId));return {kind:'capture',status:plans.some(p=>p.phase!=='attack')?'preparing':'running',requirements:[{cityId,...Object.fromEntries(['gold','grain','manpower'].map(k=>[k,Math.max(...rows.map(r=>r[k]))]))}]};}
 return g&&((g.staging===cityId)||g.requirements.some(r=>r.cityId===cityId)||(['recover','defend'].includes(g.kind)&&g.targetCity===cityId))?g:null;
}
export function constrainedFront(c,intent){
 const capacity=grainCapacity(c);
 return intent?.faction===c.owner&&intent.role==='front'&&intent.grainNeed>=capacity
  &&(intent.grainNeed>capacity||localFoodUse(c)*(ECONOMY_RULES.ai.foodReserveDays+CAMPAIGN_TIME.daysPerTurn)>capacity);
}
export function strategicDomesticPriority(s,cityId,def){
 // Use the last saved turn's military demand. Only a granary project that
 // already passed the normal site, food, cost and worker checks competes.
 if(def.kind==='build'&&def.value==='granary'){
  const c=s.cities.find(x=>x.id===cityId),intent=s.campaign.ai?.cities[cityId];
  if(c&&constrainedFront(c,intent))return 3;
 }
 const g=strategicDemand(s,cityId);if(!g)return 0;
 if(g.kind==='capture'&&g.status==='preparing')return ['cash','grain','recruit'].includes(def.kind)?R.resourcePriority:0;
 if(g.kind==='recover')return ['cash','grain','heal'].includes(def.kind)?R.resourcePriority:0;
 if(g.kind==='defend')return ['repair','heal','recruit','prepare'].includes(def.kind)?R.resourcePriority:0;
 return 0;
}
