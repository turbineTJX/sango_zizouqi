import {runCoordinatedAction,runDecisionModule} from './ai-policy/action-runtime.mjs';
import {frontlineMissions,closeFrontlineMission,withFactionTask} from './ai-policy/faction-coordination.mjs';
import {isAITurnStart} from './ai-turn.mjs';
import {macroDefenseGuardObjectives} from './ai-policy/macro-defense.mjs';
import {holdApproach,coverApproach,outmatchedAtApproach} from './ai-policy/frontier-screen.mjs';
import {macroDefenseThreats} from './ai-policy/defense-threats.mjs';
import {STRATEGIC_SUPPORT_RULES as R} from './data/design/strategic-support-rules.mjs';
import {armySupplyCapacity} from './army-supply.mjs';
import {intelligenceWorld,cityObservation} from './strategic-vision.mjs';
import {isMainCity} from './city-classification.mjs';
import {isJunction} from './road-network.mjs';
import {findCampaignRoute,campaignRoutesFrom} from './campaign-routes.mjs';
import {supplyConnection} from './campaign-supply.mjs';
import {campaignBattleSide} from './campaign-battlefield.mjs';
import {strategicPower,strategicTravelDays,strategicArrivalDays} from './ai-policy/force-assessment.mjs';
import {strategicCityBudget,plannedCombatForce} from './ai-policy/faction-assessment.mjs';
import {cityForce} from './city-units.mjs';
import {factionsHostile} from './diplomacy-relations.mjs';
import {activePlans} from './strategic-intent.mjs';
import {removeDomesticOrder} from './domestic-appointments.mjs';
import {chosenRoad,roadCost} from './strategic-movement.mjs';
import {canEquip,equipmentTypes,equipmentCost} from './troop-equipment.mjs';
import {TROOP_DESIGNS} from './data/design/troops.mjs';
import {ECONOMY_RULES} from './data/design/economy-rules.mjs';
import {isTransport} from './personnel-journey.mjs';

const food=units=>units.reduce((n,u)=>n+u.troops/100+u.wounded/200,0);
const inBattle=(s,a)=>s.campaign.battles.some(r=>!r.settled&&r.armyIds.includes(a.id));
const key=q=>q.kind+':'+(q.battleId||q.target);
function supportUnits(s,c,path,view,availableUnits){
 const units=availableUnits(s,c,{defenseTarget:path.at(-1)}).filter(u=>!u.mission&&!u.scouting&&u.wounded/Math.max(1,u.troops+u.wounded)<=ECONOMY_RULES.ai.offensive.maxWoundedShare).slice(0,10);
 if(!path.some((id,i)=>chosenRoad(view,i?path[i-1]:c.id,id)?.terrain==='water'))return units;
 const ship=equipmentTypes('ship').filter(id=>canEquip(c,id)).sort((a,b)=>TROOP_DESIGNS[a].goldPerThousand-TROOP_DESIGNS[b].goldPerThousand||a.localeCompare(b))[0];
 return units.filter(u=>u.equipment.ship||ship).map(u=>u.equipment.ship?u:{...u,equipment:{...u.equipment,ship}});
}
// Only observed enemies threaten a corridor. Foreign orders and future routes
// are never inputs, including when restoring a recently blocked supply line.
export function strategicSupportObjectives(s,faction){
 const view=intelligenceWorld(s,faction),objectives=new Map(),add=q=>{const old=objectives.get(key(q));if(!old||q.power>old.power)objectives.set(key(q),q);};
 for(const r of view.campaign.battles.filter(r=>!r.settled&&r.kind!=='siege')){
  const a=s.armies.find(a=>a.faction===faction&&r.armyIds.includes(a.id));if(!a)continue;
  const side=campaignBattleSide(s,r,a),own=r.battle.sides[side];if(side<0||own.retreat)continue;
  const power=i=>r.battle.sides[i].units.filter(u=>u.hp>0&&['active','reserve'].includes(u.status)&&(u.arrivalTick||0)<=r.battle.tick&&u.arrivalConfirmed!==false).reduce((n,u)=>n+u.hp*(.7+u.leadership/200+u.force/500+u.intellect/800),0);
  const need=Math.max(0,power(1-side)*R.reinforceRatio-power(side));if(!need)continue;
  add({kind:'reinforce',target:a.travel?.to||a.location,battleId:r.id,power:need,days:R.maxTravelDays,priority:200,reason:'己方战场兵力不足，沿实际道路增援'});
 }
 const enemies=view.armies.filter(a=>!a.disbanded&&factionsHostile(s,a.faction,faction)&&a.units.some(u=>u.troops>0));
 if(!enemies.length)return [...objectives.values()].sort((a,b)=>b.priority-a.priority||b.power-a.power||key(a).localeCompare(key(b)));
 for(const q of macroDefenseGuardObjectives(s,faction))add(q);
 const corridors=[];
 // Remove only already observed hostile occupants to identify the corridor
 // whose connection needs protecting; city ownership and range remain known.
 const open={...view,armies:view.armies.filter(a=>!factionsHostile(s,a.faction,faction))};
 for(const a of view.armies.filter(a=>a.faction===faction&&!a.disbanded&&!(s.campaign.ai.supports||[]).some(q=>q.kind==='guard'&&q.officerIds.some(id=>a.units.some(u=>u.id===id))))){
  const link=supplyConnection(view,a)||supplyConnection(open,a);if(!link)continue;
  corridors.push(a.travel?[...link.path,a.travel.to]:link.path);
 }
 for(const o of s.campaign.idle.filter(o=>o.faction===faction&&o.destination&&o.journey&&(o.cargo?.gold||o.cargo?.grain||o.cargo?.manpower)))corridors.push([o.location,...o.journey.route]);
 for(const q of s.campaign.domestic.orders.filter(q=>q.faction===faction&&q.kind==='transfer'&&(q.cargo.gold||q.cargo.grain||q.cargo.manpower))){const path=q.route||findCampaignRoute(view,q.cityId,q.target,faction);if(path)corridors.push([q.cityId,...path]);}
 // A blocked road must be protected even before a safe truck can be dispatched.
 const cities=s.cities.filter(c=>c.owner===faction),budgets=new Map();
 const destinations=cities.map(c=>c.id),routes=new Map();
 const corridorFrom=(from,to)=>{
  if(!routes.has(from))routes.set(from,campaignRoutesFrom(view,from,destinations,faction));
  return routes.get(from).get(to);
 };
 for(const c of cities){const need=s.campaign.ai.cities[c.id];if(!need||c.grain>=need.grainNeed&&(!isMainCity(c)||c.gold>=500)&&c.manpower>=need.manpowerNeed)continue;
  const sources=cities.filter(x=>x.id!==c.id).map(x=>({c:x,path:corridorFrom(x.id,c.id)})).filter(x=>x.path)
   .map(x=>({...x,cost:x.path.reduce((n,id,i)=>n+roadCost(view,i?x.path[i-1]:x.c.id,id),0)}))
   .sort((a,b)=>a.cost-b.cost||a.c.id.localeCompare(b.c.id));
  for(const x of sources){if(!budgets.has(x.c.id))budgets.set(x.c.id,strategicCityBudget(s,x.c));const b=budgets.get(x.c.id);if(x.c.grain-b.grainNeed>=R.minimumCargo.grain||(isMainCity(c)&&x.c.gold-b.goldNeed>=1100)||x.c.manpower>5500){corridors.push([x.c.id,...x.path]);break;}}
 }
 for(const path of corridors)for(let i=0;i<path.length;i++){
  const target=path[i];if(!isJunction(view,target))continue;
  const adjacent=[path[i-1],path[i+1]].filter(Boolean),foes=enemies.filter(a=>!a.travel&&a.location===target||a.travel&&(a.travel.to===target||[target,...adjacent].includes(a.travel.from)&&[target,...adjacent].includes(a.travel.to)));
  if(!foes.length)continue;
  const stationed=view.armies.filter(a=>a.faction===faction&&!a.travel&&a.location===target&&!inBattle(view,a)).reduce((n,a)=>n+strategicPower(view,a),0);
  const need=Math.max(0,foes.reduce((n,a)=>n+strategicPower(view,a),0)*R.guardRatio-stationed);
  add({kind:'guard',target,battleId:null,power:need,days:R.maxTravelDays,priority:100,reason:'可见敌军威胁实际粮路或运输通道，派兵护路'});
 }
 return [...objectives.values()].sort((a,b)=>b.priority-a.priority||b.power-a.power||key(a).localeCompare(key(b)));
}

// The same read-only selection is used before and after releasing a commitment.
// A rescue must actually become feasible; an unrelated offensive is not a pool
// of imaginary reinforcements or a reason to discard its preparation.
function supportForcePlan(s,faction,q,availableUnits){
 let need=q.power;const groups=[],view=intelligenceWorld(s,faction);
 const incoming=s.armies.filter(a=>a.faction===faction&&a.target===q.target&&!inBattle(s,a)&&(a.travel||a.location!==q.target));for(const a of incoming)if(strategicArrivalDays(view,a,q.target)<=q.days)need-=strategicPower(s,a);
 for(const o of s.campaign.domestic.orders.filter(o=>o.faction===faction&&o.kind==='expedition'&&o.target===q.target)){
  const c=s.cities.find(c=>c.id===o.cityId),units=o.officerIds.map(id=>c?.units.find(u=>u.id===id));if(units.some(u=>!u))continue;
  const path=o.route||findCampaignRoute(view,c.id,q.target,faction);if(!path)continue;
  const wait=Math.max(0,...o.officerIds.map(id=>s.campaign.domestic.assignments.find(a=>a.officerId===id)?.action?.remaining||0));
  const force={...cityForce(c),units,leader:o.leader,advisor:o.advisor};
  if(wait+strategicTravelDays(s,force,path)<=q.days)need-=strategicPower(s,force);
 }
 if(need<=0)return {need,groups};
 const sources=s.cities.filter(c=>c.owner===faction&&c.id!==q.target&&!s.campaign.battles.some(r=>!r.settled&&r.kind==='siege'&&r.cityId===c.id)).map(c=>({c,path:findCampaignRoute(view,c.id,q.target,faction)})).filter(x=>x.path).map(x=>({...x,units:supportUnits(s,x.c,x.path,view,availableUnits)})).filter(x=>x.units.length).map(x=>({...x,days:strategicTravelDays(s,plannedCombatForce(s,x.c,x.units),x.path)})).sort((a,b)=>a.days-b.days||a.c.id.localeCompare(b.c.id));
 for(const x of sources){
  if(x.days>q.days||x.path.some((id,i)=>chosenRoad(view,i?x.path[i-1]:x.c.id,id)?.terrain==='water')&&x.units.some(u=>!u.equipment.ship))continue;
  const units=[];for(const u of x.units){units.push(u);if(strategicPower(s,plannedCombatForce(s,x.c,units))>=need)break;}
  const force=plannedCombatForce(s,x.c,units),days=strategicTravelDays(s,force,x.path);if(days>q.days)continue;
  const budget=strategicCityBudget(s,x.c),equipmentGold=units.reduce((n,u)=>n+equipmentCost(u.equipment,x.c.units.find(o=>o.id===u.id).equipment,u.troops+u.wounded,x.c),0);
  if(x.c.gold-equipmentGold<budget.goldNeed||x.c.grain<armySupplyCapacity(units)+budget.grainNeed||Math.ceil(food(units))*(days*2+R.guardFoodDays)>armySupplyCapacity(units))continue;
  groups.push({...x,units,days});need-=strategicPower(s,force);if(need<=0)break;
 }
 return {need,groups};
}
function releasableSupportPlan(s,faction,q,availableUnits){
 for(const p of activePlans(s).filter(p=>p.faction===faction&&['prepare','assemble'].includes(p.phase))){
  // Do not recall an already travelling column in order to release a few
  // remaining officers. Emergency city defense handles its own real threats.
  if(!p.officerIds.length||!p.officerIds.every(id=>s.cities.some(c=>c.owner===faction&&c.units.some(u=>u.id===id))))continue;
  const preview={...s,campaign:{...s.campaign,ai:{...s.campaign.ai,plans:s.campaign.ai.plans.filter(x=>x!==p)},domestic:{...s.campaign.domestic,
   orders:s.campaign.domestic.orders.filter(o=>!(o.faction===faction&&o.kind==='expedition'&&o.officerIds.some(id=>p.officerIds.includes(id))))}}};
  const result=supportForcePlan(preview,faction,q,availableUnits);
  if(result.need<=0&&result.groups.some(g=>g.units.some(u=>p.officerIds.includes(u.id))))return p;
 }
 return null;
}

// A light reinforcement travels on the personnel roster. On arrival an
// unformed officer stays there until a funded muster moves them into city.units.
function cityReliefPersonnel(s,q){
 const city=s.cities.find(c=>c.id===q.target&&c.owner===q.faction);
 if(!city)return [];
 const siege=s.campaign.battles.some(b=>b.kind==='siege'&&!b.settled&&b.cityId===city.id);
 if(!siege&&!macroDefenseThreats(s,city).length)return [];
 const residents=city.units.filter(u=>!u.mission&&!u.scouting).map(u=>u.id);
 const travelers=s.campaign.idle.filter(o=>o.faction===q.faction&&!o.retreating&&!o.returningHome&&!o.unit.mission&&!o.unit.scouting
  &&(o.destination===city.id&&o.journey&&!isTransport(o)||!o.destination&&o.location===city.id)).map(o=>o.unit.id);
 const eligible=new Set([...residents,...travelers]);
 return q.officerIds.filter(id=>eligible.has(id));
}

function policy_planStrategicSupport(s,faction,{availableUnits,commandUnits,retreatArmy,cancelPlan,expeditionTiming},released=false){
 if(!isAITurnStart(s))return;
 const ai=s.campaign.ai,day=s.campaign.day,objectives=strategicSupportObjectives(s,faction),byKey=new Map(objectives.map(q=>[key(q),q]));
 // Other reinforcement orders may also be aimed at a city. Observe their
 // destination before turning an original relief order into an attack.
 for(const a of s.armies.filter(a=>a.faction===faction&&!a.disbanded&&a.task==='增援'&&s.cities.some(c=>c.id===a.target)&&!inBattle(s,a)))
  if(cityObservation(s,a.target,faction)?.owner!==faction&&!ai.supports.some(q=>q.kind==='city-relief'&&q.officerIds.some(id=>a.units.some(u=>u.id===id))))retreatArmy(s,a,'增援目标已失守，本旬结束增援并沿道路撤回');
 for(const q of [...ai.supports].filter(q=>q.faction===faction)){
  let armies=s.armies.filter(a=>a.faction===faction&&a.units.some(u=>q.officerIds.includes(u.id)));
  const waiting=s.campaign.domestic.orders.filter(o=>o.kind==='expedition'&&o.faction===faction&&o.officerIds.some(id=>q.officerIds.includes(id)));
  const cityRelief=q.kind==='city-relief',lost=cityRelief&&cityObservation(s,q.target,faction)?.owner!==faction;
  const personnel=new Set(cityRelief&&!lost?cityReliefPersonnel(s,q):[]);
  const present=new Set([...personnel,...armies.flatMap(a=>a.units.map(u=>u.id)),...waiting.flatMap(o=>o.officerIds)]);q.officerIds=q.officerIds.filter(id=>present.has(id));
  // A camp may have become visible only after both columns set out.
  // Preserve the loot journey and any real defensive sortie. Recall an
  // exposed escort before handing this junction over to city defense.
  if(q.front&&armies.some(a=>a.task==='携获返城')){
   if(outmatchedAtApproach(s,q,armies)){
    for(const a of armies.filter(a=>a.task!=='携获返城'&&a.task!=='出击'&&!inBattle(s,a)))
     withFactionTask(s,q,()=>retreatArmy(s,a,'前锋携获返城，路口敌强援迟，接应部队沿原路撤回'));
   }
   const returning=new Set(armies.filter(a=>a.task==='携获返城'||a.task==='回城补给').flatMap(a=>a.units.map(u=>u.id)));
   q.officerIds=q.officerIds.filter(id=>!returning.has(id));
   armies=armies.filter(a=>!a.units.some(u=>returning.has(u.id)));
   if(!q.officerIds.length){ai.supports=ai.supports.filter(x=>x!==q);continue;}
  }
  // A real interception or escort now owns this road. Its reinforcements
  // must not be recalled when the earlier patrol's deadline is reached.
  if(q.front&&byKey.has(key(q)))delete q.front;
  if(byKey.has(key(q))||personnel.size)q.lastNeededDay=day;
  const ended=q.kind==='reinforce'&&!s.campaign.battles.some(r=>r.id===q.battleId&&!r.settled);
  const unneeded=q.kind==='guard'&&(q.front?!holdApproach(s,q,armies):!byKey.has(key(q)));
  if(q.front&&!unneeded&&expeditionTiming&&!waiting.length&&!released&&!armies.some(a=>inBattle(s,a)))
   coverApproach(s,q,armies,{availableUnits,commandUnits,expeditionTiming});
  if((!armies.length&&!waiting.length)||armies.length&&armies.every(a=>a.task==='回城补给'&&!inBattle(s,a))||lost||ended||unneeded){
   const reason=lost?'增援目标已失守，本旬结束增援并沿道路撤回':'增援或护路任务结束，沿真实道路回城';
   for(const o of waiting)removeDomesticOrder(s,o.id,reason);
   for(const a of armies.filter(a=>!inBattle(s,a)))withFactionTask(s,q,()=>retreatArmy(s,a,reason));
   // Fighting troops finish through shared battle rules. Failed return orders
   // retain their commitment so the next turn may try a real route again.
   const keep=(cityRelief&&lost||q.front)?armies.filter(a=>inBattle(s,a)||a.task!=='回城补给'):[];
   q.officerIds=q.officerIds.filter(id=>personnel.has(id)||keep.some(a=>a.units.some(u=>u.id===id)));
   if(!q.officerIds.length)ai.supports=ai.supports.filter(x=>x!==q);
  }
 }
 // A rescue may preempt preparation only after a real feasible method is
 // found. Releasing an unrelated mission is not counted as reinforcement.
 if(!released)for(const q of objectives){
  if(supportForcePlan(s,faction,q,availableUnits).need<=0)continue;
  for(const m of frontlineMissions(s,faction)){
   const preview={...s,campaign:{...s.campaign,ai:{...ai,coordination:{...ai.coordination,missions:ai.coordination.missions.filter(x=>x!==m)}}}};
   const result=supportForcePlan(preview,faction,q,availableUnits);
   if(result.need<=0&&result.groups.some(g=>g.units.some(u=>m.officerIds.includes(u.id)))){
    closeFrontlineMission(s,m,'cancelled','可及时组成真实增援或护路军团，生存与粮路需求接管前线准备');
    return planStrategicSupport(s,faction,{availableUnits,commandUnits,retreatArmy,cancelPlan},true);
   }
  }
 }
 for(const q of objectives){
  const existing=ai.supports.find(x=>x.faction===faction&&key(x)===key(q));
  if(!existing&&ai.supports.filter(x=>x.faction===faction&&x.kind!=='city-relief').length>=R.maxMissions)continue;
  const {need,groups}=supportForcePlan(s,faction,q,availableUnits);
  if(need>0){const optional=cancelPlan&&!released&&releasableSupportPlan(s,faction,q,availableUnits);if(optional){cancelPlan(s,optional,'释放尚未出发的进攻部队，可及时组成足够的增援或护路军团');return planStrategicSupport(s,faction,{availableUnits,commandUnits,retreatArmy,cancelPlan},true);}continue;}
  const ids=[];for(const x of groups)if(commandUnits(s,x.c,x.units,q.target,q.kind,q.reason,{arrivalDeadline:day+q.days}))ids.push(...x.units.map(u=>u.id));
  if(ids.length){if(existing)existing.officerIds.push(...ids);else ai.supports.push({id:ai.nextSupportId++,faction,kind:q.kind,target:q.target,battleId:q.battleId,officerIds:ids,createdDay:day,lastNeededDay:day,deadline:day+R.missionDays});}
 }
}

export function planStrategicSupport(...args){return runDecisionModule('planStrategicSupport',args,()=>policy_planStrategicSupport(...args));}
