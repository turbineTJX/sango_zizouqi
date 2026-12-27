import {STRATEGIC_SUPPORT_RULES as SUPPORT} from '../data/design/strategic-support-rules.mjs';
import {intelligenceWorld,withIntelligenceQueries} from '../strategic-vision.mjs';
import {adjacentCityPath,cityRoads} from '../road-network.mjs';
import {armySupplyCapacity} from '../army-supply.mjs';
import {CAMPAIGN_TIME} from '../campaign-calendar.mjs';
import {ECONOMY_RULES} from '../data/design/economy-rules.mjs';
import {STRATEGIC_PLANNING_RULES as PLANNING} from '../data/design/strategic-planning-rules.mjs';
import {forecastRouteSupply} from '../strategic-route-supply.mjs';
import {queuedSupplyCompatible} from './queued-supply.mjs';
import {cityForce} from '../city-units.mjs';
import {siegeDefensePlan} from '../siege-defense.mjs';
import {cityGoldCommitment} from '../city-budget.mjs';
import {prepareDepartureUnits} from '../campaign-muster.mjs';
import {findCampaignRoute} from '../campaign-routes.mjs';
import {strategicPower,strategicTravelDays} from './force-assessment.mjs';
import {plannedCombatForce,strategicCityBudget,occupationRoster} from './faction-assessment.mjs';
import {armyWaitingOrder} from '../campaign-state.mjs';
import {activePlans} from '../strategic-intent.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
import {frontlineMissions,handoffFrontlineToPlan,officerCommitments,withFactionTask} from './faction-coordination.mjs';
import {applyDefenseMuster,projectDefenseMuster} from './local-defense-muster.mjs';
import {assignCityRelief,committedAid,committedCityRelief,dispatchLightDefense,lightReliefOfficers} from './light-defense-relief.mjs';
import {requiredGarrisonPower,macroDefenseThreats} from './defense-threats.mjs';

export {requiredMacroDefensePower,requiredGarrisonPower,macroDefenseThreats,interceptedPower} from './defense-threats.mjs';

const battleAt=(s,id)=>s.campaign.battles.some(b=>!b.settled&&b.kind==='siege'&&b.cityId===id);
const fighting=(s,id)=>s.campaign.battles.some(b=>!b.settled&&b.armyIds.includes(id));
const SORTIE_RATIO=1.15;
const guardArmies=(s,q)=>s.armies.filter(a=>a.faction===q.faction&&!a.disbanded&&a.task!=='回城补给'&&a.units.some(u=>u.troops>0&&q.officerIds.includes(u.id))&&(a.target===q.target||!a.travel&&a.location===q.target));
const guardOrders=(s,q)=>s.campaign.domestic.orders.filter(o=>o.faction===q.faction&&o.kind==='expedition'&&o.target===q.target&&o.officerIds.some(id=>q.officerIds.includes(id)));

function committedGuardPower(s,q){
 let power=guardArmies(s,q).reduce((n,a)=>n+strategicPower(s,a),0);
 for(const o of guardOrders(s,q)){
  const c=s.cities.find(c=>c.id===o.cityId&&c.owner===q.faction),units=c?.units.filter(u=>o.officerIds.includes(u.id));
  if(units?.length)power+=strategicPower(s,plannedCombatForce(s,c,units));
 }
 return power;
}

// A committed road sortie also protects its actual home city. Retain that
// visible defense objective even when no convoy uses the road. Commitments
// alone never create a threat or keep a vanished enemy alive in the plan.
export function macroDefenseGuardObjectives(s,faction){
 const objectives=new Map();
 for(const q of s.campaign.ai.supports.filter(q=>q.faction===faction&&q.kind==='guard')){
  const armies=guardArmies(s,q),homes=new Set([...armies.map(a=>a.homeCity),...guardOrders(s,q).map(o=>o.cityId)]);
  for(const home of homes){
   const c=s.cities.find(c=>c.id===home&&c.owner===faction);if(!c)continue;
   const threats=macroDefenseThreats(s,c).filter(r=>r.point===q.target);if(!threats.length)continue;
   const stationed=armies.filter(a=>!a.travel&&a.location===q.target&&!fighting(s,a.id)).reduce((n,a)=>n+strategicPower(s,a),0);
   const power=Math.max(0,threats.reduce((n,r)=>n+r.power,0)*SORTIE_RATIO-stationed);
   if(!objectives.has(q.target)||power>objectives.get(q.target).power)objectives.set(q.target,{kind:'guard',target:q.target,battleId:null,power,days:SUPPORT.maxTravelDays,priority:100,reason:'可见敌军仍威胁原城，延续实际道路迎击任务'});
  }
 }
 return [...objectives.values()];
}
export function musterMacroDefense(s,faction){
 for(const c of s.cities.filter(c=>c.owner===faction&&!battleAt(s,c.id))){
  const threats=macroDefenseThreats(s,c);
  if(!threats.length)continue;
  if(localPower(s,c)+(c.garrison||0)>=requiredGarrisonPower(c,threats.reduce((sum,t)=>sum+t.power,0)))continue;
  const q=s.campaign.ai.supports.find(q=>q.kind==='city-relief'&&q.faction===faction&&q.target===c.id);
  if(q){
   const arrivals=cityPersonnel(s,c.id).filter(o=>!o.army&&q.officerIds.includes(o.unit.id)&&officerCommitments(s,o.unit.id).every(claim=>claim.owner===q));
   withFactionTask(s,q,()=>applyDefenseMuster(s,c,arrivals.map(o=>o.unit)));
  }
  const reserved=cityGoldCommitment(s,c).total;
  const cash=Math.max(0,c.gold-reserved),proxy={...s,cities:s.cities.map(x=>x===c?{...c,gold:cash}:x)};
  const plan=siegeDefensePlan(proxy,c.id);
  if(!plan.officerIds.length)continue;
  const men=c.units.reduce((n,u)=>n+u.troops+u.wounded/2,0)+plan.men;
  if(c.grain<Math.ceil(men/100*10)+c.budget.grainReserve)continue;
  const muster=()=>prepareDepartureUnits(s,c.id,plan.officerIds,plan.types,false,plan.troops,[],{},{scheduled:true,faction});
  if(q)withFactionTask(s,q,muster);else muster();
 }
}
function localPower(s,c,departing=null){
 const residents=occupationRoster(s,c).filter(u=>!u.scouting&&!departing?.has(u.id));
 const stationed=s.armies.filter(a=>a.faction===c.owner&&!a.disbanded&&a.location===c.id&&!a.travel&&!a.route.length&&!a.diplomaticTask&&!armyWaitingOrder(s,a.id));
 return strategicPower(s,cityForce(c,{units:residents}))+stationed.reduce((n,a)=>n+strategicPower(s,a),0);
}
// A decoy on a road can justify an interception, but cannot stand in for
// every defender of the city. Forecast only a muster the city can pay for
// with residents who will still be there after the sortie.
function sortieForce(s,c,candidates,gap){
 const units=[];
 for(const u of candidates.slice(0,10)){
  units.push(u);
  if(strategicPower(s,plannedCombatForce(s,c,units))<gap)continue;
  const leaving=new Set(units.map(unit=>unit.id));
  if(c.garrison>0||localPower(s,c,leaving)>0)return units;
  const idle=cityPersonnel(s,c.id).filter(o=>!o.army&&!o.cityUnit&&!leaving.has(o.unit.id)
   &&!officerCommitments(s,o.unit.id).length&&!s.campaign.domestic.orders.some(q=>q.officerIds.includes(o.unit.id)));
  return projectDefenseMuster(s,c,idle.map(o=>o.unit)).men>0?units:[];
 }
 return [];
}
// An occupied approach is part of its garrison's job. Only contest a real
// field force on the first junction of this particular front. Moving scouts,
// passing columns and small detachments get the ordinary response above.
function garrisonSortie(s,c,point,rows,enemy,availableUnits,expeditionTiming){
 const men=units=>units.reduce((sum,u)=>sum+u.troops,0);
 if(!expeditionTiming||rows.some(r=>r.army.travel||r.army.location!==point)
  ||rows.reduce((n,r)=>n+men(r.army.units),0)<PLANNING.tempo.columnUnits*ECONOMY_RULES.ai.cityTroopTarget)return [];
 const view=intelligenceWorld(s,c.owner),path=findCampaignRoute(view,c.id,point,c.owner);
 if(path?.length!==1)return [];
 const duties=frontlineMissions(s,c.owner).filter(m=>m.cityId===c.id&&m.purpose==='garrison'
  &&adjacentCityPath(view,c.id,m.target)?.[0]===point);
 if(!duties.length)return [];
 // Retain the full home reserve even if the interception fails. Remove only
 // the matched garrison claims, never active preparations or other duties.
 const ready=availableUnits(s,c,{ignoreConcentration:true,militaryRank:true}).filter(u=>
  u.wounded/(u.troops+u.wounded)<=ECONOMY_RULES.ai.offensive.maxWoundedShare
  &&officerCommitments(s,u.id).every(r=>r.kind==='frontline'&&duties.includes(r.owner))
  &&expeditionTiming(s,c.id,[u.id]).choice==='now');
 const units=sortieForce(s,c,ready,enemy*1.3);
 if(!units.length)return [];
 const remaining=occupationRoster(s,c).filter(u=>!u.scouting&&!units.includes(u));
 if(men(remaining)<men(units))return [];
 const army=plannedCombatForce(s,c,units),travel=strategicTravelDays(view,army,path);
 if(!Number.isFinite(travel)||travel>SUPPORT.missionDays)return [];
 const days=2*travel+CAMPAIGN_TIME.daysPerTurn,budget=strategicCityBudget(s,c);
 const supply=forecastRouteSupply(s,army,path,days,{attack:true});
 if(!supply.feasible||c.gold<budget.goldNeed||c.grain<budget.grainNeed+armySupplyCapacity(units)+supply.delivered
  ||!queuedSupplyCompatible(s,{army,path,days}))return [];
 return units;
}
// The shared order handler refuses officers still claimed by their post.
// Restore their original claims and history if the final order is rejected.
function dispatchGarrison(s,c,units,point,commandUnits){
 const officerIds=units.map(u=>u.id),coordination=s.campaign.ai.coordination;
 const saved=frontlineMissions(s,c.owner).filter(m=>m.officerIds.some(id=>officerIds.includes(id))).map(m=>[m,{...m}]);
 const events=[...coordination.events];
 let issued=false;
 try{
  handoffFrontlineToPlan(s,{faction:c.owner,officerIds});
  issued=commandUnits(s,c,units,point,'guard','留足本城守军与往返口粮，调前线驻军迎击据守路口的敌军');
  return issued;
 }finally{
  if(!issued){for(const [mission,previous] of saved)Object.assign(mission,previous);coordination.events=events;}
 }
}
function interruptiblePlans(s,c){
 const local=new Set(c.units.filter(u=>u.troops>0&&!u.mission&&!u.scouting).map(u=>u.id));
 return activePlans(s).filter(p=>p.faction===c.owner&&['prepare','assemble'].includes(p.phase)
  &&p.officerIds.some(id=>local.has(id))
  &&p.officerIds.every(id=>s.cities.some(from=>from.owner===c.owner&&from.units.some(u=>u.id===id&&!u.mission))));
}
export function waitingForCityRelief(s,c){
 const threats=macroDefenseThreats(s,c);
 if(!threats.length)return false;
 const field=localPower(s,c);
 if(field+(c.garrison||0)>=requiredGarrisonPower(c,threats.reduce((sum,t)=>sum+t.power,0)))return false;
 const {waves,committed}=committedCityRelief(s,c,threats,field);
 return committed>0&&waves.length===threats.length&&waves.every(w=>w.gap<=0);
}
export function reviewMacroDefense(s,faction,{availableUnits,commandUnits,cancelPlan,record,expeditionTiming},lightOfficers=lightReliefOfficers(s)){
 musterMacroDefense(s,faction);
 const shortfalls=[];
 const cities=withIntelligenceQueries(s,()=>s.cities.filter(c=>c.owner===faction).map(c=>({c,rows:macroDefenseThreats(s,c)}))).filter(x=>x.rows.length).sort((a,b)=>b.rows.reduce((n,r)=>n+r.power,0)-a.rows.reduce((n,r)=>n+r.power,0)||a.c.id.localeCompare(b.c.id));
 for(const {c,rows} of cities){
  const enemy=rows.reduce((n,r)=>n+r.power,0);
  let field=localPower(s,c);
  let need=Math.max(0,requiredGarrisonPower(c,enemy)-field-(c.garrison||0));
  const coverage=need>0?dispatchLightDefense(s,c,rows,field,record,lightOfficers):{waves:[],committed:0};
  need-=coverage.committed;
  const neighbors=new Set(cityRoads(s).flatMap(([a,b])=>a===c.id?[b]:b===c.id?[a]:[]));
  const donors=s.cities.filter(from=>from.owner===faction&&from.id!==c.id&&neighbors.has(from.id)&&!battleAt(s,from.id)).map(from=>({from,path:findCampaignRoute(intelligenceWorld(s,faction),from.id,c.id,faction)})).filter(x=>x.path).map(x=>({...x,units:availableUnits(s,x.from).slice(0,10)})).filter(x=>x.units.length).map(x=>({...x,days:strategicTravelDays(s,plannedCombatForce(s,x.from,x.units),x.path)})).sort((a,b)=>a.days-b.days||a.from.id.localeCompare(b.from.id));
  for(const {from,units:options,days} of donors){
   if(!Number.isFinite(days))continue;
   const shortage=Math.max(need,...coverage.waves.filter(w=>days<w.day).map(w=>w.gap));
   if(shortage<=0)continue;
   const units=[];for(const u of options){units.push(u);if(strategicPower(s,plannedCombatForce(s,from,units))>=shortage)break;}
   if(!units.length)continue;
   const budget=strategicCityBudget(s,from),food=Math.ceil(units.reduce((n,u)=>n+u.troops/100+u.wounded/200,0)*(days+4));
   if(from.grain<food+budget.grainNeed)continue;
   if(commandUnits(s,from,units,c.id,'reinforce','本旬按守备实力缺口调动邻城增援')){
    // Read the issued column or queued departure, including any wait for work.
    const arrival=committedAid(s,c,intelligenceWorld(s,faction)).find(a=>a.officerIds.includes(units[0].id));
    if(arrival&&Number.isFinite(arrival.days)){
     need-=arrival.power;
     for(const w of coverage.waves)if(arrival.days<w.day)w.gap-=arrival.power;
    }
    assignCityRelief(s,c,units.map(u=>u.id),days);
   }
  }
  // Keep the army's orders if those actually staying, plus relief in time for
  // each observed approach, suffice. Release only as many plans as necessary.
  for(const p of interruptiblePlans(s,c)){
   if(need<=0&&coverage.waves.every(w=>w.gap<=0))break;
   cancelPlan(s,p,`${c.name}留守和及时援军不足，动用本城备战部队`);
   const available=localPower(s,c),gain=available-field;
   need-=gain;
   for(const w of coverage.waves)w.gap-=gain;
   field=available;
  }
  const point=rows[0].point;
  const uncovered=need>0||coverage.waves.some(w=>w.gap>0);
  if(!battleAt(s,c.id)&&point&&rows.every(r=>r.point===point)&&field>=enemy*SORTIE_RATIO){
   const mission=s.campaign.ai.supports.find(q=>q.faction===faction&&q.kind==='guard'&&q.target===point);
   const gap=enemy*SORTIE_RATIO-(mission?committedGuardPower(s,mission):0);
   if(gap<=0)continue;
   const capacity=mission||s.campaign.ai.supports.filter(q=>q.faction===faction&&q.kind!=='city-relief').length<SUPPORT.maxMissions;
   const ordinary=sortieForce(s,c,availableUnits(s,c,{defenseTarget:point}),gap);
   const units=ordinary.length||mission||!capacity?ordinary:garrisonSortie(s,c,point,rows,enemy,availableUnits,expeditionTiming);
   if(capacity&&units.length&&(ordinary.length?commandUnits(s,c,units,point,'guard','保留城防，按道路上可见敌军的实力补足迎击兵力'):dispatchGarrison(s,c,units,point,commandUnits))){
    const ids=units.map(u=>u.id),army=s.armies.find(a=>a.faction===faction&&a.units.some(u=>ids.includes(u.id)));if(army)army.task='出击';
    if(mission)mission.officerIds.push(...ids);else s.campaign.ai.supports.push({id:s.campaign.ai.nextSupportId++,faction,kind:'guard',target:point,battleId:null,officerIds:ids,createdDay:s.campaign.day,lastNeededDay:s.campaign.day,deadline:s.campaign.day+SUPPORT.missionDays});
    continue;
   }
  }
  if(uncovered)shortfalls.push(c.id);
  record(s,`city-force:${c.id}`,'hold',c.id,uncovered?'本旬守城，周边可用援军未能及时补足守备':'本旬依城防守，按实力差距安排增援');
 }
 return shortfalls;
}
