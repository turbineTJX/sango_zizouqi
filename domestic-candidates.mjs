import {actionStyle} from './officer-strategy.mjs';
import {recoverCityWounded,cityWoundedRecovery} from './city-wounded.mjs';
import {grainAtRisk,isGrainRisk} from './city-events.mjs';
import {buildingDurability,gateDurability,buildingWorkQuote,buildingWorkMode} from './building-durability.mjs';
import {committedCityGold as cityGoldCommitment} from './city-commitments.mjs';
import {grainCapacity,unloadArmyGrain,harvestGrain,harvestReserves,ordinaryGrainLimit} from './city-resources.mjs';
import {localOpportunities,opportunityReady,availableOpportunity} from './city-opportunities.mjs';
import {loyaltyAction} from './officer-reactions.mjs';
import {chooseTalentContact} from './appointment-methods.mjs';
import {cityFoodRequirement,cityDailyFood,citySupplyBudgets,forecastArmySupply,localFoodUse} from './city-logistics.mjs';
import {foodConsumption} from './army-supply.mjs';
import {TECHS,canResearch,localTechnologies,technologyIncomeBonus,technologyConstructionDiscount,technologyMilitaryMultiplier} from './city-technology.mjs';
import {linkedTechnology,linkedAmount} from './technology-opportunities.mjs';
import {technologyResearchStaff} from './technology-research-staff.mjs';
import {availableConstructionSites,constructionSiteAvailable,productiveBuildingLevel} from './metropolitan-areas.mjs';
import {workProfile,workTraitIds,workChance,workFactor,workQuantity,workValue,workDuration,MAX_WORK_CAPACITY} from './work-traits.mjs';
import {strategicTraits,hasStrategicTrait,assignedTrait} from './strategic-traits.mjs';
import {cityRoads,adjacentCityPath} from './road-network.mjs';
import {ECONOMY_RULES} from './data/design/economy-rules.mjs';
import {reserveWorkScale,economicWorkScale,reserveRecruitmentTarget,cityWorkLimit,cityWorkRemaining,sustainableRecruitment,cityRecurringIncome,cityManagementBaseIncome,cityNeedsAgriculture,localDevelopment,foodInvestment,needsSupplyDepot} from './economy.mjs';
import {cityPayroll,officerSalary} from './officer-salaries.mjs';
import {trainingRate} from './troop-training.mjs';
import {isAIControlled} from './player-faction.mjs';
import {observedHostileArmies} from './strategic-threats.mjs';
import {strategicDomesticPriority,strategicDemand} from './strategic-policy.mjs';
import {plannedOfficer,plannedCargo,committedCityGrain} from './strategic-intent.mjs';
import {taskTraits,taskTraitBonus,WORK_TRAITS} from './officer-traits.mjs';
import {residentOfficer} from './city-personnel.mjs';
import {TROOPS} from './unit-stats.mjs';
import {troopCapacity,armyReinforcementSlots} from './troop-capacity.mjs';
import {domesticEffects} from './passives.mjs';
import {relationshipInfo} from './relationships.mjs';
import {canFundHire} from './personnel-budget.mjs';
import {revoltWarning} from './revolt-state.mjs';
import {REVOLT_RULES} from './data/design/talent-loyalty.mjs';
import {TALENT_RULES,cityReserve,isLord,reassuranceCap,persuasionTargets,disaffectionCandidates} from './talent-core.mjs';
import {intelligenceWorld} from './strategic-vision.mjs';
import {unknownTalent,talentCandidates} from './talent-search.mjs';
import {domesticAbility,cooperationProfile} from './domestic-cooperation.mjs';
import {BUILDINGS,ACTIONS,DIRECTIONS} from './domestic-designs.mjs';
import {focusDirections,cityFocus} from './domestic-staffing.mjs';
import {DOMESTIC_OUTCOME_RULES as OUTCOMES,CITY_DEVELOPMENT_RULES as DEVELOPMENT} from './data/design/domestic-actions.mjs';
import {town,day,turn,besieged,localArmies,domesticOfficer,assignmentFor,cityFoodReserve,effect,canRefill,pendingDomesticOrder} from './domestic-state.mjs';
import {cachedCandidates} from './planning-queries.mjs';

// Food is a future-support constraint for autonomous replenishment, not a fee.
export const recruitGrainBudget=(s,c,reserved=0)=>Math.max(0,Math.floor(Math.min(sustainableRecruitment(s,c)-reserved,(c.grain-cityFoodReserve(s,c)-committedCityGrain(s,c.id)-reserved*ECONOMY_RULES.ai.recruitReserveDays/100)/(ECONOMY_RULES.ai.recruitReserveDays/100))));
const near=(s,c,id)=>id===c.id||cityRoads(s).some(([a,b])=>a===c.id&&b===id||b===c.id&&a===id);
const accessible=(s,c)=>!besieged(s,c.id)&&cityRoads(s).some(([a,b])=>{const n=a===c.id?b:b===c.id?a:null;return n&&town(s,n).owner===c.owner&&(()=>{let from=c.id;return adjacentCityPath(s,c.id,n).every(to=>{const clear=!s.armies.some(x=>x.faction!==c.owner&&x.units.some(u=>u.troops>0)&&(!x.travel&&x.location===to||x.travel&&[x.travel.from,x.travel.to].includes(from)&&[x.travel.from,x.travel.to].includes(to)));from=to;return clear;});})();});
export const tradeAccessible=(s,c,def)=>def.value==='sell'?!besieged(s,c.id):accessible(s,c);

export function grainReserve(s,c){
 const days=assignedTrait(s,c,'reserveGrain','agriculture')?Math.max(20,ECONOMY_RULES.ai.foodReserveDays):ECONOMY_RULES.ai.foodReserveDays;
 return Math.max(1500,c.budget.grainReserve+cityFoodReserve(s,c,days))+committedCityGrain(s,c.id);
}

export function stats(s,c){const units=[...c.units,...localArmies(s,c).flatMap(a=>a.units)];return {units,need:units.filter(u=>canRefill(c,u)).reduce((n,u)=>n+Math.max(0,troopCapacity(u)-u.troops-u.wounded),0),wounded:(c.wounded||0)+units.reduce((n,u)=>n+u.wounded,0)};}
function foreignTargets(s,c){return persuasionTargets(s,c.owner).filter(o=>near(s,c,o.location)&&!s.cities.some(t=>t.id===o.location&&t.governor===o.unit.id));}

export function ownTargets(s,c){return [...c.units,...s.campaign.idle.filter(o=>o.faction===c.owner&&o.location===c.id&&!o.destination&&!o.retreating).map(o=>o.unit),...localArmies(s,c).flatMap(a=>a.units)];}

export function actionChance(s,c,u,def,target=null,{traits=true}={}){
 const ability=domesticAbility(u,def),work=traits?workProfile(workTraitIds(u),def,typeof target==='string'?target:null):{};
 let p=OUTCOMES.baseChance+ability*OUTCOMES.abilityFactor+(traits?taskTraitBonus(u,def,'chance'):0)+workChance(work,def)-(def.risk||0)+(def.kind==='trial'?c.workshop*.035:0)+(['explore','hire'].includes(def.kind)?c.hall*.025:0);

 // Current sight and our own custody reveal loyalty. Missing sight uses a
 // common prior; browsing never reads or updates an old personnel report.
 const id=target?.unit?.id||target?.id;
 if(['persuade','disaffect'].includes(def.kind)){
  const loyalty=id?intelligenceWorld(s,c.owner).campaign.domestic.loyalty[id]:undefined;
  p-=(loyalty??85)/100*.25;
  if(def.kind==='disaffect'&&loyalty!==undefined&&target.faction)p+=loyaltyAction(s,id,target.faction,def.kind,def.value).chanceBonus;
 }
 if(def.kind==='reassure'&&id)p+=loyaltyAction(s,id,c.owner,def.kind,def.value).chanceBonus;
 if(['hire','persuade','disaffect','reassure'].includes(def.kind)&&id&&id!==u.id&&!(def.kind==='hire'&&isLord(s,u.id,c.owner)))p+=(relationshipInfo(u.id,id,s.relationshipScores,s.relationshipTypes).score-50)*.003;
 return Math.max(OUTCOMES.minChance,Math.min(OUTCOMES.maxChance,p));
}

export function buildCost(s,c,key,u){const g=residentOfficer(s,c.governor),discount=Math.max(domesticEffects(g?.location===c.id&&g?.faction===c.owner?g.unit:null).projectDiscount||0,domesticEffects(u).projectDiscount||0)+effect(c,'discount:'+BUILDINGS[key].direction,turn(s))+technologyConstructionDiscount(c);return Math.ceil(BUILDINGS[key].cost*(1-Math.min(.5,discount)));}
export const pendingActions=(s,except=null)=>s.campaign.domestic.assignments.filter(a=>a!==except&&(a.action||a.proposal)).map(a=>a.action?a:{...a,action:{...a.proposal.pick,siteId:a.proposal.siteId,recipients:[]}});
export const targetBusy=(s,id,faction)=>pendingActions(s).some(a=>town(s,a.cityId)?.owner===faction&&a.action.targetId===id&&['hire','persuade','disaffect','reassure'].includes(ACTIONS[a.action.key].kind));
// A local need can steer an unopened project. It never spends the lead,
// reserves a slot, or displaces a paid project or an acute supply shortage.
function researchDemand(s,c,actor,types,cash){
 if(!s.campaign.domestic.leads?.length)return;
 const leads=localOpportunities(s,c).filter(o=>o.people.at(-1)!==actor&&opportunityReady(o,day(s))&&
  types.includes(linkedTechnology(o.kind))&&TECHS[linkedTechnology(o.kind)].cost<=cash);
 if(!leads.length)return;
 if(types.includes('cultivation')&&c.grain<cityFoodReserve(s,c,20)||
    types.includes('militaryRegistry')&&c.manpower<reserveRecruitmentTarget(s,c)||
    types.includes('taxation')&&c.gold<3000)return;
 return leads.sort((a,b)=>a.day-b.day||a.kind.localeCompare(b.kind))[0];
}
function technologyPriority(s,c,id){const t=TECHS[id];let score=t.tier===1?60:45;if(t.income.gold)score+=c.gold<3000?25:10;if(t.income.grain)score+=c.grain<cityFoodReserve(s,c,20)?35:15;if(t.income.manpower)score+=c.manpower<reserveRecruitmentTarget(s,c)?25:10;if(t.troopId&&c.units.some(u=>TROOPS[u.type].family===TROOPS[t.troopId].family))score+=20;if(t.militaryDiscount)score+=c.units.length*3;if(Object.values(BUILDINGS).some(b=>b.technology===id)&&observedHostileArmies(s,c.owner).some(a=>near(s,c,a.travel?.to||a.location)))score+=20;return score;}

export function planDomesticReinforcements(s,c,limit){
 const armies=localArmies(s,c),allocate=armyReinforcementSlots(armies),reserved=new Map();
 const units=[...c.units,...armies.flatMap(a=>a.units)].filter(u=>canRefill(c,u)).sort((a,b)=>a.troops-b.troops||a.id.localeCompare(b.id));
 for(const a of s.campaign.domestic.assignments){
  if(a.cityId!==c.id||a.action?.recruitMode!=='replenish')continue;
  for(const r of a.action.recipients)reserved.set(r.id,(reserved.get(r.id)||0)+r.amount);
 }
 for(const u of units)if(reserved.has(u.id))allocate(u,reserved.get(u.id));
 const plan=[];
 for(const u of units){
  if(limit<=0)break;
  const need=Math.max(0,troopCapacity(u)-u.troops-u.wounded-(reserved.get(u.id)||0));
  const amount=allocate(u,Math.min(limit,need));
  if(amount>0){plan.push({u,amount});limit-=amount;}
 }
 return plan;
}

// The strategic reserve covers only basic work. Filter before evaluating
// unrelated construction, research and personnel, retaining design order.
const actionsByDirection=new Map();
const essentialsByDirection=new Map();
for(const direction of Object.keys(DIRECTIONS)){
 const actions=Object.entries(ACTIONS).filter(([,def])=>def.direction===direction);
 actionsByDirection.set(direction,actions);
 essentialsByDirection.set(direction,actions.filter(([,def])=>
  ['cash','grain','heal','rescue','recruit'].includes(def.kind)||def.kind==='trade'&&def.value==='buy'));
}
export function actionCandidates(s,assignment,options={}){
 const actions=(options.essentialOnly?essentialsByDirection:actionsByDirection).get(assignment.direction);
 if(!actions?.length)return [];
 return cachedCandidates(s,assignment,options,()=>domesticActionCandidates(s,assignment,options,actions));
}

export function domesticWorkBudget(s,c,assignment,{ignoreFunds=false,resourceConflicts=false}={}){
 if(ignoreFunds)return {gold:Infinity,grain:Infinity,manpower:Infinity};
 const committed=cityGoldCommitment(s,c),demand=isAIControlled(s,c.owner)?strategicDemand(s,c.id):null;
 const protectedGold=Math.max(cityReserve(s,c),committed.total),warGold=demand?.kind==='capture'?demand.requirements.find(r=>r.cityId===c.id)?.gold||0:0;
 const pending={gold:0,grain:0,manpower:0};
 for(const a of s.campaign.domestic.assignments.filter(a=>a!==assignment&&a.cityId===c.id&&a.proposal))for(const key of Object.keys(pending))pending[key]+=a.proposal.expenses[key];
 for(const a of s.campaign.domestic.assignments.filter(a=>a!==assignment&&a.cityId===c.id&&a.action?.key==='sell'))pending.grain+=a.action.amount;
 // A conflict may be presented only when the city physically holds the fee.
 // This preview does not release any reserve or permit an unfunded start.
 if(resourceConflicts)return {gold:Math.max(0,c.gold-pending.gold),grain:Math.max(0,c.grain-pending.grain),manpower:Math.max(0,c.manpower-c.domestic.reserved-pending.manpower)};
 return {
  gold:Math.max(0,Math.min(c.gold-warGold,c.gold-protectedGold-pending.gold)),
  grain:Math.max(0,c.grain-cityFoodRequirement(s,c)-committedCityGrain(s,c.id)-c.budget.grainReserve-pending.grain),
  manpower:Math.max(0,c.manpower-c.domestic.reserved-plannedCargo(s,c.id,'manpower')-pending.manpower)
 };
}
// Public normal-result estimates reserve scheduling capacity only. They never
// credit money, sample an outcome, or make unfinished work spendable.
function expectedCashWork(s,c,u,def,ids=taskTraits(u,def)){
 const p=workProfile(ids,def),quantity=ids.reduce((n,id)=>Math.max(n,WORK_TRAITS[id]?.quantity||0),0);
 const raw=Math.round(def.value*economicWorkScale(domesticAbility(u,def))*(1+technologyIncomeBonus(c,'gold')));
 return Math.min(cityWorkLimit(s,c,'gold',p.capacityMultiplier||1),Math.round(raw*(1+quantity)*workQuantity(1,p)));
}
function schedulableCashWork(s,c,assignment,def,capacity){
 const u=domesticOfficer(s,assignment.officerId).unit,days=workDuration(def.days,workProfile(taskTraits(u,def),def));
 const completionTurn=at=>Math.floor((day(s)+Math.ceil(at)-2)/10)+1,targetTurn=completionTurn(days);
 const used=c.domestic.production.turn===targetTurn?c.domestic.production.gold:0;
 const promised=pendingActions(s,assignment).filter(a=>a.cityId===c.id&&ACTIONS[a.action.key].kind==='cash'&&!a.action.paused&&completionTurn(a.proposal?.days||a.action.remaining)===targetTurn)
  .reduce((n,a)=>{const actor=domesticOfficer(s,a.officerId)?.unit;return n+(actor?expectedCashWork(s,c,actor,ACTIONS[a.action.key],a.action.traitIds||taskTraits(actor,ACTIONS[a.action.key])):0);},0);
 return Math.max(0,cityWorkLimit(s,c,'gold',capacity)-used-promised);
}
function untreatedByWorkday(s,c,wounded,duration){
 // Opportunity cost uses the city without this new medical order or its fee.
 const pool={wounded,manpower:c.manpower},untreated=Array(duration+1).fill(0);
 const room=()=>Math.max(0,Math.min(pool.wounded,ECONOMY_RULES.capacity.manpowerMax-pool.manpower));
 untreated[0]=room();if(!untreated[0])return untreated;
 const skipToday=s.campaign.phase==='executing'?1:0,days=duration-skipToday;
 const supplies=s.armies.some(a=>!a.disbanded&&a.faction===c.owner)?citySupplyBudgets(s):[];
 const shipments=supplies.some(x=>x.link?.source===c.id)?forecastArmySupply(s,{days,supplies}).cities[c.id].daily:[];
 const depot={grain:c.grain,granary:c.granary,pendingArmyGrain:c.pendingArmyGrain};
 const committed=committedCityGrain(s,c.id),rate=cityWoundedRecovery(c,s);
 let hunger=c.hunger,troops=c.units.map(u=>u.troops);
 for(let d=1;d<=duration;d++){
  if(d>skipToday){
   unloadArmyGrain(depot);
   const need=foodConsumption(troops.reduce((sum,n)=>sum+n,0),pool.wounded);
   const paid=Math.min(need,Math.max(0,depot.grain-committed));depot.grain-=paid;
   hunger=Math.round(1000*Math.min(5,Math.max(0,hunger+(paid<need?1-paid/need:-1))))/1000;
   if(hunger>=5)break;
   if(hunger>=3)troops=troops.map(n=>Math.floor(n*.9));
   if(!hunger)recoverCityWounded(pool,rate);
   // The garrison eats before the depot loads the day's outgoing armies.
   depot.grain-=Math.min(Math.max(0,depot.grain-committed),shipments[d-skipToday-1]||0);
  }
  untreated[d]=room();if(!untreated[d])break;
  if(d<duration&&(day(s)+d-1)%10===0){
   // Today's treatment completes before the harvest. Only later workdays
   // receive the recurring food and occupy the newly recruited reserve space.
   unloadArmyGrain(depot);
   const income=cityRecurringIncome(s,c);
   depot.grain+=harvestGrain(depot.grain,income.grain,grainCapacity(c),c.budget.grainReserve);
   pool.manpower+=harvestReserves(pool.manpower,income.manpower);
  }
 }
 return untreated;
}

export function canProvideTreatment(s,c,traits){
 return traits.some(id=>WORK_TRAITS[id].clinicIndependent)||productiveBuildingLevel(s,c,'clinic')>0;
}
function projectedTreatment(s,c,wounded,duration,pending){
 const untreated=untreatedByWorkday(s,c,wounded,duration),finalPool=untreated[duration];
 if(!finalPool)return 0;
 const due=a=>a.proposal?.days??a.action.remaining;
 const earlier=pending.filter(a=>ACTIONS[a.action.key].kind==='heal'&&!a.action.paused&&due(a)<=duration).sort((a,b)=>due(a)-due(b));
 let promised=0;
 for(const a of earlier){
  const x=a.action,def=ACTIONS[x.key];
  const actor=domesticOfficer(s,a.officerId)?.unit;if(!actor)continue;
  const ids=x.traitIds||taskTraits(actor,def);
  if(!canProvideTreatment(s,c,ids))continue;
  const profile=workProfile(ids,def);
  const quantity=def.value*economicWorkScale(domesticAbility(actor,def))*(1+taskTraitBonus(actor,def,'quantity'))*workQuantity(1,profile);
  const available=Math.max(0,untreated[Math.ceil(due(a))]-promised);
  const snapshot=hasStrategicTrait(actor,'healRemainder')?Infinity:x.poolWounded??wounded;
  // Reserve only the public chance of a normal outcome. The saved die roll
  // and potential critical, partial or cooperative gains never enter a quote.
  promised+=Math.min(quantity,available,snapshot)*(x.chance??actionChance(s,c,actor,def));
 }
 return Math.max(0,Math.floor(finalPool-promised));
}

export function rescueCovers(unit,def,event){
 return def.kind==='rescue'&&(event.kind===def.value||hasStrategicTrait(unit,'reserveGrain')&&['disaster','mold'].includes(event.kind));
}
function rescueValue(s,c,unit,def,profile,pending,income){
 const today=day(s),finish=today+workDuration(def.days,profile)-1;
 const hazards=c.domestic.opportunities.filter(e=>isGrainRisk(e)&&e.expires>=today&&e.saved<1&&e.amount>0);
 const covered=hazards.filter(e=>e.expires>=finish&&rescueCovers(unit,def,e)&&!pending.some(a=>{
  const other=ACTIONS[a.action.key];
  if(other.kind!=='rescue'||a.action.paused)return false;
  const days=a.proposal?.days??a.action.remaining;
  return today+Math.ceil(days)-1<=e.expires&&rescueCovers(domesticOfficer(s,a.officerId)?.unit,other,e);
 }));
 if(!covered.some(e=>e.kind===def.value))return 0;
 const last=Math.max(...covered.map(e=>e.expires)),firstSupply=today+(s.campaign.phase==='executing'?1:0);
 const supplies=s.armies.some(a=>!a.disbanded&&a.faction===c.owner)?citySupplyBudgets(s):[];
 const shipments=supplies.some(x=>x.link?.source===c.id)?forecastArmySupply(s,{days:last-firstSupply+1,supplies}).cities[c.id].daily:[];
 const garrison=localFoodUse(c),capacity=grainCapacity(c),reserve=grainReserve(s,c);
 const chance=actionChance(s,c,unit,def),partial=Math.min(OUTCOMES.partialChance,OUTCOMES.partialCeiling-chance);
 // Rations and reserves take priority. Surplus still has value for trade
 // and future expeditions, but ordinary harvests may replace part of it.
 // Compare with the same hazards left untreated, including their expiry and
 // the actual order of daily food use, loss and end-of-turn income.
 function foodAvailable(factor){
  const depot={grain:c.grain,granary:c.granary,pendingArmyGrain:c.pendingArmyGrain};let fed=0;
  for(let date=today;date<=last;date++){
   if(date>=firstSupply){
    unloadArmyGrain(depot);
    const paid=Math.min(garrison+(shipments[date-firstSupply]||0),depot.grain);depot.grain-=paid;fed+=paid;
   }
   const loss=(e,n)=>grainAtRisk(e,n,covered.includes(e)?Math.max(e.saved,factor):e.saved);
   for(const e of hazards)if(e.expires===date&&e.kind==='mold')depot.grain-=loss(e,depot.grain);
   if(date%10===0){
    unloadArmyGrain(depot);
    let crop=harvestGrain(depot.grain,income,capacity,c.budget.grainReserve);
    for(const e of hazards)if(e.expires===date&&e.kind==='disaster')crop-=loss(e,crop);
    depot.grain+=crop;
   }
  }
  return fed+Math.min(reserve,depot.grain)+Math.max(0,depot.grain-reserve)*.55;
 }
 const baseline=foodAvailable(0);
 const gain=factor=>foodAvailable(Math.min(1,workFactor(factor,profile)))-baseline;
 const grain=chance*gain(1)+partial*gain(OUTCOMES.partialFactor)+(1-chance-partial)*gain(0);
 return grain*ECONOMY_RULES.value.grain;
}
export const managementPower=(u,def)=>(def.kind==='discount'?ECONOMY_RULES.work.managementDiscountBase:def.power)*economicWorkScale(domesticAbility(u,def));
export const managementConstruction=(s,c,u,def)=>Object.entries(BUILDINGS).filter(([key,b])=>b.direction===def.value&&availableConstructionSites(s,c,key).some(x=>buildingWorkMode(c,key,x.node.id)==='build')).map(([key,b])=>({key,cost:b.cost,before:buildCost(s,c,key,u)})).sort((a,b)=>a.cost-b.cost)[0];
// Expected incremental value of one completed management task, excluding city
// base income. This uses public probabilities, never the saved random outcome.

export function domesticManagementEstimate(s,c,u,def){
 const ids=taskTraits(u,def),wp=workProfile(ids,def),quantity=taskTraitBonus(u,def,'quantity'),chance=actionChance(s,c,u,def),partial=Math.min(OUTCOMES.partialChance,Math.max(0,OUTCOMES.partialCeiling-chance));
 const outcomes=[[chance*OUTCOMES.criticalShare,OUTCOMES.criticalFactor],[chance*(1-OUTCOMES.criticalShare),1],[partial,OUTCOMES.partialFactor],[1-chance-partial,0]];
 const cycles=3+(wp.duration||0),basis=def.kind==='effect'?cityManagementBaseIncome(s,c)[def.value]:0;
 const construction=def.kind==='discount'?managementConstruction(s,c,u,def):null,before=construction?.before||0;
 // A paid irrigation bonus has value only when it can actually be collected.
 // Compare identical food demand and the same intake rule over its lifetime.
 const grain=def.value==='grain',yieldPerTurn=grain?cityRecurringIncome(s,c).grain:0,use=grain?cityDailyFood(s,c)*10:0;
 function collected(extra){
  let stock=c.grain,total=0;
  for(let i=0;i<cycles;i++){
   stock=Math.max(0,stock-use);
   const receipt=harvestGrain(stock,yieldPerTurn+extra,grainCapacity(c),c.budget.grainReserve);
   total+=receipt;stock+=receipt;
  }
  return total;
 }
 const standard=grain?collected(0):0;
 let gross=0;
 for(const [probability,result] of outcomes){const factor=workFactor(result,wp),amount=Math.min(def.kind==='discount'?.5:1,(managementPower(u,def)*factor+(def.kind==='discount'?(wp.discount||0):0))*(1+quantity)*workQuantity(factor,wp));
  const value=!factor||def.kind==='discount'&&!construction?0:construction?Math.max(0,before-Math.ceil(construction.cost*(1-Math.min(.5,1-before/construction.cost+amount)))):(grain?collected(basis*amount)-standard:basis*amount*cycles)*ECONOMY_RULES.value[def.value];
  gross+=probability*value;
 }
 const salary=Math.ceil(officerSalary(s,u.id)*workDuration(def.days,wp)/30);
 return {gross,cost:def.cost,salary,net:gross-def.cost,afterSalary:gross-def.cost-salary};
}
function domesticActionCandidates(s,assignment,{ignoreFunds=false,approving=false,resourceConflicts=false,preview=false,essentialOnly=false},actions){
 const c=town(s,assignment.cityId),o=domesticOfficer(s,assignment.officerId);if(!c||!o||o.unit.mission||o.location!==c.id||o.faction!==c.owner||besieged(s,c.id))return [];
 if(researchTeamLeader(s,c,assignment))return [];
 const available=domesticWorkBudget(s,c,assignment,{ignoreFunds,resourceConflicts});
 const d=s.campaign.domestic,st=stats(s,c),cash=available.gold,wealth=c.gold>4000,threat=observedHostileArmies(s,c.owner).some(a=>near(s,c,a.travel?.to||a.location));
 const committedGrain=committedCityGrain(s,c.id),foodShort=c.grain<committedGrain+cityFoodReserve(s,c,ECONOMY_RULES.ai.foodReserveDays);
 const income=cityRecurringIncome(s,c);
 // The receiving space is for real shipments and emergency work, not a
 // reason to start routine cultivation when the city is already well supplied.
 const wellStocked=c.grain>=(grainCapacity(c)-ECONOMY_RULES.capacity.grainHeadroom)*DEVELOPMENT.storageShare;
 // The opening stock includes returned marching provisions. Wait for an
 // actual payroll/harvest before treating a full store as recurring surplus.
 const automatic=c.payroll.lastTurn>0&&assignment.automatic&&!focusDirections(cityFocus(c)).includes(assignment.direction);
 const mobilizing=automatic&&isAIControlled(s,c.owner)&&strategicDemand(s,c.id)?.kind==='capture';
 const supply=automatic&&['commerce','agriculture'].includes(assignment.direction)
  ?foodInvestment(c,income.grain,cityFoodReserve(s,c,10),committedGrain):null;
 const investment=!essentialOnly&&automatic&&!foodShort&&!mobilizing&&!c.project?localDevelopment(s,c,threat):null;
 const payroll=!essentialOnly&&cityPayroll(s,c);
 const cashGrowth=payroll&&(payroll.gold+payroll.arrears>3*(income.gold+cityWorkLimit(s,c,'gold'))||c.gold<2*payroll.gold);
 const pending=pendingActions(s,assignment),local=pending.filter(a=>a.cityId===c.id),constructionClaims=!essentialOnly&&pending.filter(a=>['build','repair'].includes(ACTIONS[a.action.key].kind));
 const candidates=[];let study;
 for(const [key,def]of actions){
  if((c.domestic.cooldowns[key]||0)>day(s))continue;
  if(def.kind==='research'&&local.some(a=>ACTIONS[a.action.key].kind==='research'))continue;
  if(['effect','discount','prepare'].includes(def.kind)&&local.some(a=>ACTIONS[a.action.key].kind===def.kind&&ACTIONS[a.action.key].value===def.value))continue;
  if((def.opportunity||def.kind==='rescue')&&local.some(a=>{const other=ACTIONS[a.action.key];return (other.opportunity||other.kind==='rescue'&&other.value)===(def.opportunity||def.value);}))continue;
  const resourceProfile=workProfile(workTraitIds(o.unit),def),capacity=commandCapacity(s,c,o.unit,def,resourceProfile);
  let score=30,cost=def.cost,target=null,amount=0,recruitMode=null,cashShare=1;
  if(key==='sell')cost=0; // The actual commission is paid from sale proceeds.
  if(key==='buy')cost-=Math.floor(300*(resourceProfile.purchaseDiscount||0));
  if(def.opportunity&&!c.domestic.opportunities.some(e=>e.kind===def.opportunity&&e.expires>=day(s)))continue;
  // An expansion or rescue does not provide today's food. Keep enough actual
  // grain for its work and a normal partial-result extension before choosing it.
  if(def.direction==='agriculture'&&!['grain','trade'].includes(def.kind)&&c.grain<committedGrain+cityFoodReserve(s,c,Math.ceil(def.days*1.5)))continue;
  switch(def.kind){
   case 'restore':{
    const loss=c.domestic.war[def.value];
    if(!loss||local.some(a=>a.action.key===key))continue;
    score=95+Math.min(50,loss*2);break;
   }
   case 'build':{const field=def.value,claimed=constructionClaims,sites=availableConstructionSites(s,c,field).filter(x=>!claimed.some(a=>a.action.siteId===x.node.id)&&(!BUILDINGS[field].technology||c.domestic.techs.includes(BUILDINGS[field].technology)||buildingWorkMode(c,field,x.node.id)!=='build'));if(c.project||local.some(a=>['build','repair'].includes(ACTIONS[a.action.key].kind))||!sites.length)continue;const repairing=sites.find(x=>buildingWorkMode(c,field,x.node.id)!=='build');target=repairing?.node.id||null;cost=repairing?buildingWorkQuote(c,field,target,buildCost(s,c,field,o.unit),def.days).cost:buildCost(s,c,field,o.unit);score=repairing?95:(c[field]===0?62:wealth?46:12)-c[field]*3;
    // A long discretionary expansion must not monopolize the work site
    // while the city has a military officer to repair a breached gate.
    if(!repairing&&assignment.automatic&&!focusDirections(cityFocus(c)).includes(assignment.direction)&&
       gateDurability(c).hp*2<gateDurability(c).maxHp&&d.assignments.some(a=>a.cityId===c.id&&a.direction==='military'))continue;
    if(!repairing&&['commerce','farm'].includes(field))score=82-c[field]*4;
    if(!repairing&&field==='commerce'&&cashGrowth)score+=60;
    const required=investment?.fields.includes(field);
    if(!repairing&&!required&&field==='farm'){
     // Protect the city's last farmer until fields can support replenishment.
     if((supply?!supply.farm:wellStocked)&&!cityNeedsAgriculture(s,c))continue;
    }
    if(!repairing&&!required&&field==='granary'&&supply&&!supply.granary&&
       (c.grain<ordinaryGrainLimit(c)*DEVELOPMENT.storageShare||!needsSupplyDepot(s,c)))continue;
    if(!repairing&&automatic&&field==='barracks'&&c.barracks>0&&c.manpower>=reserveRecruitmentTarget(s,c)&&!threat)continue;
    if(!repairing&&investment&&field==='commerce'&&!required&&!cashGrowth&&cash>=investment.cost)continue;
    if(!repairing&&mobilizing&&['workshop','clinic','drill','hall'].includes(field))continue;
    if(!repairing&&field==='barracks')score=64-c[field]*4;
    if(field==='granary')score+=c.grain>ordinaryGrainLimit(c)*.8?35:0;if(field==='farm')score+=c.grain<grainReserve(s,c)?30:0;
    if(field==='clinic')score+=st.wounded>300?30:-15;if(field==='barracks')score+=c.manpower<reserveRecruitmentTarget(s,c)?18:0;
    if(['walls','drill'].includes(field))score+=threat?20:0;
    if(BUILDINGS[field].combat&&!repairing)score=(threat?82:38)-c[field]*5+(field==='aidCamp'&&st.wounded>300?15:0);
    if(!repairing&&field==='workshop'&&localTechnologies(c).every(t=>c.domestic.techs.includes(t)))continue;
    if(!repairing&&field==='hall'){
     if(cash<cost+360)continue;
     const firstHall=c.hall===0&&(preview||unknownTalent(s,c.id,c.owner).length>0);
     if(!firstHall&&!talentCandidates(s,c,'hire').length)continue;
     score=20+(c.hall===0?10:0)-5*c.hall;
    }
    if(!repairing&&required)score=DEVELOPMENT.prerequisiteScore;
    break;}
   case 'cash':{const left=schedulableCashWork(s,c,assignment,def,capacity);if(!left)continue;cashShare=Math.min(1,left/Math.max(1,expectedCashWork(s,c,o.unit,def)));score=wealth?28:60;break;}
   case 'effect':{if(def.value==='gold'&&!c.commerce||def.value==='grain'&&!c.farm||c.domestic.effects.some(e=>e.key===def.value&&e.untilTurn>=turn(s))||def.value==='grain'&&wellStocked&&!cityNeedsAgriculture(s,c))continue;const value=domesticManagementEstimate(s,c,o.unit,def);if(value.net<=0)continue;score=42+Math.max(-20,Math.min(20,value.afterSalary/10));break;}
   case 'discount':{if(c.domestic.effects.some(e=>e.key==='discount:'+def.value&&e.untilTurn>=turn(s)))continue;const value=domesticManagementEstimate(s,c,o.unit,def);if(value.net<=0)continue;score=(wealth?28:38)+Math.max(-20,Math.min(20,value.afterSalary/10));break;}
   case 'trade':if(!tradeAccessible(s,c,def))continue;if(def.value==='sell'){const promised=local.filter(a=>a.action.key==='sell').reduce((n,a)=>n+a.action.amount,0);amount=Math.min(1200,Math.floor(c.grain-grainReserve(s,c)-promised));if(amount<300)continue;score=wealth?20:55;}else {amount=Math.min(1200,Math.floor(grainCapacity(c)-c.grain));if(amount<300||c.grain>=grainReserve(s,c)&&!(hasStrategicTrait(o.unit,'provision')&&c.grain-committedGrain<cityFoodReserve(s,c)))continue;score=80;}break;
   case 'grain':
    // Even an army preparing to march cannot store a second harvest.
    if(c.grain>=grainCapacity(c)*.9||!cityWorkRemaining(s,c,'grain',capacity))continue;
    if(!foodShort&&!mobilizing&&(wellStocked||supply&&!supply.cultivate&&c.grain>=grainReserve(s,c)))continue;
    score=foodShort?120:c.grain<grainReserve(s,c)?75:26;break;
   case 'rescue':{
    const net=rescueValue(s,c,o.unit,def,resourceProfile,local,income.grain)-cost;
    if(net<=0)continue;
    score=30+net/workDuration(def.days,resourceProfile);break;}
   case 'research':{
    if(!study){
     const researchers=technologyResearchStaff(s,c,assignment.officerId);
     const types=localTechnologies(c).filter(t=>TECHS[t].cost<=cash&&canResearch(c,t,{researchers}));
     const demand=!c.domestic.research&&researchDemand(s,c,o.unit.id,types,cash);
     const priority=id=>technologyPriority(s,c,id)+(TECHS[id].tier===2?DEVELOPMENT.advancedPriority:0);
     const type=c.domestic.research?.type||(demand?linkedTechnology(demand.kind):types.sort((a,b)=>priority(b)-priority(a)||a.localeCompare(b))[0]);
     study={type,demand};
    }
    target=study.type;if(!target)continue;
    cost=c.domestic.research?0:TECHS[target].cost;
    score=(def.opportunity?75:key==='research'?58:50)+(study.demand?17:0);
    if(TECHS[target].tier===2||c.domestic.research)score+=DEVELOPMENT.advancedResearch-58;
    break;}
   case 'recruit':{
    const reserve=ECONOMY_RULES.recruitment,target=reserveRecruitmentTarget(s,c),pending=local.filter(a=>a.action.recruitMode==='reserve').reduce((n,a)=>n+a.action.amount,0);
    if(c.manpower<target){
     recruitMode='reserve';amount=Math.floor(Math.min(def.reserveValue*reserveWorkScale(domesticAbility(o.unit,def))*(1+technologyIncomeBonus(c,'manpower'))*workQuantity(1,resourceProfile),cityWorkRemaining(s,c,'manpower',capacity),ECONOMY_RULES.capacity.manpowerMax-c.manpower-pending));
     if(amount<=0)continue;cost=reserve.reserveCost+(key==='urgent'?def.cost:0);score=60+(threat?20:0)+Math.max(0,1-c.manpower/target)*25;
    }else{
     if(essentialOnly)continue; // Reserve recruitment is essential, field replenishment is discretionary.
     recruitMode='replenish';
     const limit=Math.floor(Math.min(def.value,c.manpower-c.domestic.reserved-plannedCargo(s,c.id,'manpower'),recruitGrainBudget(s,c,c.domestic.reserved)));
     const plan=planDomesticReinforcements(s,c,limit);amount=plan.reduce((sum,r)=>sum+r.amount,0);if(!amount)continue;
     const equipment=plan.reduce((sum,r)=>sum+r.amount*trainingRate(r.u,c),0);
     cost=Math.ceil(cost*technologyMilitaryMultiplier(c))+Math.ceil(equipment*(key==='urgent'?1.6:1)*(1-taskTraitBonus(o.unit,def,'recruitDiscount')));
     // A small remaining gap makes another routine refill less attractive.
     // It never disqualifies the officer or suppresses other military jobs.
     const serving=st.units.reduce((n,u)=>n+u.troops,0);
     score=threat?80:mobilizing?60:30+30*st.need/Math.max(1,serving+st.need);
    }
    // The surcharge makes a rush order less likely in peacetime.
    if(key==='urgent')score+=threat?10:-25;
    break;}
   case 'heal':{
    if(!st.wounded||c.grain<200||!canProvideTreatment(s,c,taskTraits(o.unit,def)))continue;
    const ration=availableOpportunity(s,c,o.unit.id,'heal');
    const duration=workDuration(def.days,resourceProfile);
    const remaining=projectedTreatment(s,c,st.wounded,Math.max(1,duration-(ration?linkedAmount(ration):0)),local);
    if(remaining<=0)continue;
    score=65+Math.min(20,remaining/100);break;}
   case 'repair':{
    if(c.project||local.some(a=>['build','repair'].includes(ACTIONS[a.action.key].kind))||constructionClaims.some(a=>a.action.siteId===c.id))continue;
    const gate=gateDurability(c),tower=buildingDurability(c,'watchtower');
    target=gate.hp<gate.maxHp?'walls':tower.hp<tower.maxHp?'watchtower':null;
    if(!target||!constructionSiteAvailable(s,c,c.id,{busy:true}))continue;
    score=100+(threat?20:0);break;
   }
   case 'prepare':if(!canPrepareDefense(s,c,def)||c.domestic.preparation[def.value]?.until>=day(s))continue;score=threat?78:22;break;
   case 'explore':if(!preview&&!unknownTalent(s,c.id,c.owner).length)continue;score=40;break;
   case 'hire':case 'persuade':{
    const fee=p=>def.kind==='hire'&&p.check.interest&&s.campaign.talent.knowledge[c.owner][p.id].lastKnownCityId===c.id?TALENT_RULES.localApplicantCost:def.cost;
    // Resident field commanders may hold a city post, but they cannot
    // travel independently while responsible for a unit in that army.
    const availableContacts=talentCandidates(s,c,def.kind).filter(p=>
     (!o.army||def.kind==='hire'&&s.campaign.talent.knowledge[c.owner][p.id].lastKnownCityId===c.id)&&fee(p)<=cash&&
     (ignoreFunds||resourceConflicts||canFundHire(s,c,p.grade,fee(p))));
    const candidate=chooseTalentContact(availableContacts,id=>relationshipInfo(o.unit.id,id,s.relationshipScores,s.relationshipTypes).score);
    if(!candidate)continue;
    target=def.kind==='hire'?d.people.find(p=>p.id===candidate.id):foreignTargets(s,c).find(o=>o.unit.id===candidate.id);
    if(!target)continue;
    cost=fee(candidate);
    score=candidate.score;break;}
   case 'disaffect':{if(o.army)continue;target=disaffectionCandidates(s,c)[0];if(!target)continue;score=target.score;break;}
   case 'reassure':{
    const warning=id=>revoltWarning(s,c,id);
    target=ownTargets(s,c).filter(u=>(d.loyalty[u.id]??85)<(warning(u.id)?REVOLT_RULES.secureLoyalty:85)&&!targetBusy(s,u.id,c.owner))
     .sort((a,b)=>Number(warning(b.id))-Number(warning(a.id))||(d.loyalty[a.id]??85)-(d.loyalty[b.id]??85)||a.id.localeCompare(b.id))[0];
    if(!target)continue;
    score=(warning(target.id)?135:60)+Math.max(0,85-(d.loyalty[target.id]??85));break;
   }
  }
  if(cost>Math.max(0,cash))continue;
  if(key==='sell'&&supply?.sell&&!mobilizing&&!threat&&!cashGrowth&&cash>=BUILDINGS.commerce.cost&&
     !local.some(a=>a.action.key==='sell'))score=DEVELOPMENT.surplusSale;
  if(key==='irrigate'&&supply&&!supply.farm&&!foodShort)continue;
  const expenses=proposalExpenses({key,cost,amount,recruitMode});
  if(expenses.grain>available.grain||expenses.manpower>available.manpower)continue;
  const style=actionStyle(o.unit);
  if(style===2)score+=(def.kind==='build'?10:0)-(def.risk||0)*30;
  if(style===4)score+=(def.risk||0)*30+(def.kind==='cash'?8:0);
  score+=taskTraitBonus(o.unit,def,'quantity')*30+taskTraitBonus(o.unit,def,'chance')*100+taskTraitBonus(o.unit,def,'recruitDiscount')*30;
  if(def.kind==='grain'){const rule=strategicTraits(o.unit,'farmTroops')[0]?.strategic;if(rule)score*=1+rule.bonus*Math.min(1,farmTroops(s,c,o.unit).reduce((n,v)=>n+v.troops,0)/rule.requiredTroops);}
  if(['explore','hire','persuade'].includes(def.kind)){const rule=strategicTraits(o.unit,'referral')[0]?.strategic;if(rule){const n=d.people.filter(p=>p.status==='FREE'&&!p.travel&&!s.campaign.talent.knowledge[c.owner]?.[p.id]?.locationConfirmed&&p.id!==o.unit.id&&relationshipInfo(o.unit.id,p.id,s.relationshipScores,s.relationshipTypes).score>=rule.relation).length;score+=Math.min(n,rule.count)*8;}}
  const wp=workProfile(workTraitIds(o.unit),def,typeof target==='string'?target:null);
  const collaborators=d.assignments.filter(a=>a.cityId===c.id&&a.direction===def.direction&&a.officerId!==o.unit.id&&!pendingDomesticOrder(s,a.officerId)&&!plannedOfficer(s,a.officerId)).map(a=>domesticOfficer(s,a.officerId)?.unit).filter(u=>u&&!u.mission);
  const cooperation=Math.max(0,...collaborators.map(u=>{const p=cooperationProfile(s,o.unit,u,def);return p.chance*p.gain;}));
  const secondary=def.kind==='reassure'?ownTargets(s,c).filter(u=>u.id!==target?.id&&!targetBusy(s,u.id,c.owner)&&(d.loyalty[u.id]??85)<Math.min(85,reassuranceCap(s,u.id))).length:0;
  score*=workValue(wp,{chance:actionChance(s,c,o.unit,def,target),baseChance:actionChance(s,c,o.unit,def,target,{traits:false}),cooperation,secondary,team:!!researchTeamHelper(s,c,assignment)});
  // A short-lived market draws merchants. Other opportunities help with the
  // city's normal priorities without displacing urgent work.
  if(def.kind==='cash'&&availableOpportunity(s,c,o.unit.id,'cash'))score+=60;
  if(assignment.lastKey===key)score-=assignment.failures*12;
  if(!approving&&isAIControlled(s,c.owner))score*=Math.max(1,strategicDomesticPriority(s,c.id,def));
  const urgent=foodShort&&(def.kind==='grain'||key==='buy')
   ||c.payroll.arrears>0&&(def.kind==='cash'||key==='sell')
   ||def.kind==='rescue'&&!foodShort
   ||def.kind==='restore'&&!(def.direction==='agriculture'&&foodShort||def.direction==='commerce'&&c.payroll.arrears)
   ||def.kind==='repair'&&gateDurability(c).hp*2<gateDurability(c).maxHp
   ||def.kind==='build'&&target&&buildingWorkMode(c,def.value,target)==='repair'
   ||threat&&['recruit','repair','prepare'].includes(def.kind);
  candidates.push({key,cost,amount,recruitMode,...(urgent?{urgent:true}:{}),...(def.kind==='research'&&study.demand?{demand:study.demand.kind}:{}),targetId:typeof target==='string'?target:target?.unit?.id||target?.id||null,score:score*cashShare,chance:actionChance(s,c,o.unit,def,target)});
 }
 return candidates.sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key));
}
export const proposalExpenses=pick=>({gold:pick.cost,grain:ACTIONS[pick.key].kind==='heal'?200:ACTIONS[pick.key].kind==='trade'&&ACTIONS[pick.key].value==='sell'?pick.amount:0,manpower:pick.recruitMode==='replenish'?pick.amount:0});
export const drillOpeningIntent=(c,s,access)=>Math.min(15,productiveBuildingLevel(s,c,'drill',access)*3);

export function canPrepareDefense(s,c,def){return c.walls>0&&(def.value!=='intent'||drillOpeningIntent(c,s)>0);}
function commandCapacity(s,c,u,def,work){
 const rule=def.kind==='grain'?strategicTraits(u,'farmTroops')[0]?.strategic:null;
 const contribution=rule?Math.min(1,farmTroops(s,c,u).reduce((n,v)=>n+v.troops,0)/rule.requiredTroops)*rule.bonus:0;
 return Math.min(MAX_WORK_CAPACITY,(work.capacityMultiplier||1)*(1+contribution));
}

export function researchTeamHelper(s,c,a){
 if(a.direction!=='technology'||a.action?.siteId&&a.action.siteId!==c.id||besieged(s,c.id))return null;
 return s.campaign.domestic.assignments.filter(h=>h!==a&&h.officerId!==a.officerId&&h.cityId===c.id&&h.direction==='technology'&&!h.action&&!h.proposal&&!pendingDomesticOrder(s,h.officerId)&&!plannedOfficer(s,h.officerId)).sort((a,b)=>a.officerId.localeCompare(b.officerId)).find(h=>{const o=domesticOfficer(s,h.officerId);return o?.location===c.id&&o.faction===c.owner&&!o.unit.mission&&!o.unit.scouting;})||null;
}

export function researchTeamLeader(s,c,helper){
 if(helper.direction!=='technology')return null;
 return s.campaign.domestic.assignments.find(a=>{
  const x=a.action||a.proposal?.pick,def=ACTIONS[x?.key];
  if(a.cityId!==c.id||def?.kind!=='research'||!a.action&&(pendingDomesticOrder(s,a.officerId)||plannedOfficer(s,a.officerId)))return false;
  const u=domesticOfficer(s,a.officerId)?.unit;
  return u&&!u.mission&&workProfile(taskTraits(u,def),def,x.targetId).teamMultiplier>1&&researchTeamHelper(s,c,a)?.officerId===helper.officerId;
 })||null;
}

export function farmTroops(s,c,u){
 const busy=id=>id!==u.id&&(assignmentFor(s,id)?.action||assignmentFor(s,id)?.proposal||pendingDomesticOrder(s,id)||plannedOfficer(s,id));
 if(besieged(s,c.id))return [];
 return c.units.filter(v=>v.troops>0&&!v.mission&&!v.scouting&&!busy(v.id)&&(strategicTraits(u,'farmTroops').some(t=>t.strategic.garrison)||v.id===u.id));
}
