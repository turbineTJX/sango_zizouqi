import {cityGoldCommitment} from './city-budget.mjs';
import {cityTroopUnlocked,technologyIncomeBonus,TECHS,localTechnologies,requiredTechnologyBuildingLevel,cityHasWater} from './city-technology.mjs';
import {BUILDINGS} from './domestic-designs.mjs';
import {grainCapacity} from './city-resources.mjs';
import {citySupplyCapacity,depotDeliveryRate,foodConsumption} from './army-supply.mjs';
import {cityRoads,adjacentCityPath} from './road-network.mjs';
import {roadCost} from './road-metrics.mjs';
import {CAMPAIGN} from './campaign-state.mjs';
import {cachedRead} from './read-query-scope.mjs';
import {cityDailyFood} from './city-logistics.mjs';
import {plannedOfficer} from './strategic-intent.mjs';
import {ECONOMY_RULES} from './data/design/economy-rules.mjs';
import {battleWounded} from './combat-rules.mjs';
import {cityPersonnel} from './city-personnel.mjs';
import {troopCapacity} from './troop-capacity.mjs';
import {productiveBuildingLevel,availableConstructionSites} from './metropolitan-areas.mjs';
import {DOMESTIC_ACTION_DESIGNS,CITY_DEVELOPMENT_RULES as INVESTMENT} from './data/design/domestic-actions.mjs';
import {workProfile,workTraitIds,workChance,workQuantity,MAX_WORK_CAPACITY} from './work-traits.mjs';
import {cityPayroll} from './officer-salaries.mjs';
import {resourceBuilding,cityRecurringIncome} from './city-income.mjs';
import {campaignTurn} from './campaign-calendar.mjs';

export {resourceBuilding,cityManagementBaseIncome,cityBaseIncome,cityIncomeBreakdown,cityRecurringIncome} from './city-income.mjs';

export const resourceValue=resources=>Object.entries(resources).reduce((n,[key,value])=>n+value*(ECONOMY_RULES.value[key]||0),0);
export const economicWorkScale=ability=>ECONOMY_RULES.work.base+ability/ECONOMY_RULES.work.abilityDivisor;
export const reserveWorkScale=ability=>ECONOMY_RULES.work.base+ability/ECONOMY_RULES.recruitment.workAbilityDivisor;
// Shared physical work throughput. Extra officers, cooperation and traits can
// fill this allowance sooner, but cannot mint unlimited local resources.
export function cityWorkLimit(s,c,key,multiplier=1){const p=ECONOMY_RULES.development;return Math.floor((p.workValueBase+productiveBuildingLevel(s,c,resourceBuilding[key])*p.workValuePerLevel)*(1+technologyIncomeBonus(c,key))/ECONOMY_RULES.value[key]*(key==='manpower'?ECONOMY_RULES.recruitment.workCapacityMultiplier:1)*Math.max(1,Math.min(MAX_WORK_CAPACITY,multiplier)));}
export const cityWorkRemaining=(s,c,key,multiplier=1)=>Math.max(0,cityWorkLimit(s,c,key,multiplier)-(c.domestic.production.turn===campaignTurn(s.campaign.day)?c.domestic.production[key]:0));
export function creditCityWork(s,c,key,amount,multiplier=1){
 const actual=Math.max(0,Math.floor(Math.min(amount,cityWorkRemaining(s,c,key,multiplier))));
 if(c.domestic.production.turn!==campaignTurn(s.campaign.day))c.domestic.production={turn:campaignTurn(s.campaign.day),gold:0,grain:0,manpower:0};
 c.domestic.production[key]+=actual;return actual;
}
export function sustainableRecruitment(s,c){
 const def=DOMESTIC_ACTION_DESIGNS.cultivate,people=cityPersonnel(s,c.id),workers=s.campaign.domestic.assignments.filter(a=>a.cityId===c.id&&a.direction==='agriculture').map(a=>people.find(o=>o.unit.id===a.officerId)?.unit).filter(u=>u&&!u.mission);
 const profiles=workers.map(u=>{const w=workProfile(workTraitIds(u),def),p=Math.max(.12,Math.min(.94,.48+u[def.stat]*.004+workChance(w,def)-(def.risk||0))),partial=Math.max(0,Math.min(.98,p+.15)-p),factor=p*1.03+partial*Math.max(.45,w.partialFloor||0)+(1-p-partial)*(w.failureFloor||0);return {expected:def.value*economicWorkScale(u[def.stat])*factor*workQuantity(1,w),capacity:w.capacityMultiplier||1};});
 // Troop participation is measured by actual workdays at settlement, so the
 // forecast deliberately excludes this conditional contribution.
 const expected=profiles.reduce((n,w)=>n+w.expected,0),capacity=Math.max(1,...profiles.map(w=>w.capacity));
 const income=cityRecurringIncome(s,c).grain+Math.min(cityWorkLimit(s,c,'grain',capacity),expected*(1+technologyIncomeBonus(c,'grain')))*ECONOMY_RULES.development.foodForecastSafety,use=cityDailyFood(s,c);
 // A real stockpile may fund a campaign above recurring income. Keep a food
 // reserve and amortize only existing stocks; no arbitrary mobilization timer.
 const stock=Math.max(0,c.grain-use*ECONOMY_RULES.ai.foodReserveDays);
 return Math.max(0,Math.floor(income*10+stock/ECONOMY_RULES.development.stockSupportDays*100-use*100));
}

// Read live battle soldiers, and attribute an away unit to one surviving home city.
// Temporary siege armies replace city units; they must never be billed twice.
export function supportedSoldiers(s,c){
 const rows=[{troops:0,wounded:c.wounded||0},...c.units.map(u=>({troops:u.troops,wounded:u.wounded}))];
 for(const a of s.armies.filter(a=>!a.disbanded&&a.faction===c.owner)){
  const battle=s.campaign.battles.find(r=>!r.settled&&r.armyIds.includes(a.id));
  for(const u of a.units){
   const home=s.cities.find(t=>t.id===(u.homeCity||a.homeCity)&&t.owner===a.faction)||s.cities.find(t=>t.owner===a.faction);
   if(home?.id!==c.id)continue;
   const live=battle?.battle.sides.flatMap(side=>side.units).find(v=>v.id===u.id&&v.armyId===a.id&&!v.retreatDispatched);
   if(battle&&!live)continue;
   rows.push({troops:live?.hp??u.troops,wounded:live?u.wounded+battleWounded(live):u.wounded});
  }
 }
 for(const o of s.campaign.idle.filter(o=>o.faction===c.owner)){
  const home=s.cities.find(t=>t.id===(o.unit.homeCity||o.location)&&t.owner===o.faction)||s.cities.find(t=>t.owner===o.faction);
  if(home?.id===c.id)rows.push({troops:o.unit.troops,wounded:o.unit.wounded});
 }
 return rows.reduce((sum,u)=>({troops:sum.troops+u.troops,wounded:sum.wounded+u.wounded}),{troops:0,wounded:0});
}
export function cityMaintenance(s,c){
 const p=ECONOMY_RULES.maintenance,men=supportedSoldiers(s,c),payroll=cityPayroll(s,c);
 const troopsGold=Math.ceil((men.troops+men.wounded*p.woundedGoldFactor)*p.goldPerThousandTroops/1000);
 return {gold:troopsGold+payroll.gold+payroll.arrears,troopsGold,salary:payroll.gold,arrears:payroll.arrears,officers:payroll.officers};
}
export const reserveRecruitmentTarget=(s,c)=>Math.min(ECONOMY_RULES.capacity.manpowerMax,Math.max(ECONOMY_RULES.recruitment.reserveTargetBase,Math.ceil(supportedSoldiers(s,c).troops*ECONOMY_RULES.recruitment.reserveTargetTroopShare)));

// Plan civil staffing against the garrison real military work can replenish,
// rather than assuming opening stocks or temporarily unfilled units last forever.
// Temporary income effects cannot replace a resident food producer.
export function cityNeedsAgriculture(s,c){
 if(c.hunger>0)return true;
 const people=cityPersonnel(s,c.id);
 // Strategic recruiting initially aims at 4500, but domestic replenishment
 // legally fills the officer's true capacity. Forecast both actual paths.
 const gap=u=>Math.max(0,troopCapacity(u)-u.troops-u.wounded);
 const idle=people.filter(o=>!o.cityUnit&&!o.army&&cityTroopUnlocked(c,o.unit.type)).slice(0,Math.max(0,6-c.units.length));
 const prepared=people.filter(o=>o.cityUnit||o.army).map(o=>o.unit);
 const added=prepared.reduce((n,u)=>n+gap(u),0)+idle.reduce((n,o)=>n+gap(o.unit),0);
 const grain=cityRecurringIncome(s,c).grain,daily=cityDailyFood(s,c);
 return (daily+added/100)*10>grain||c.grain<daily*ECONOMY_RULES.ai.foodReserveDays;
}

// Pick a reachable local use for the single construction slot. No project is
// reserved here. Re-evaluate when the city, workforce or security changes.
export function localDevelopment(s,c,threat){
 if(c.domestic.techs.length<INVESTMENT.foundationTechs||c.commerce<INVESTMENT.commercialBase)return null;
 return cachedRead(s,'domestic-development',c.id+':'+threat,()=>{
  const staff=s.campaign.domestic.assignments.filter(a=>a.cityId===c.id);
  if(!staff.some(a=>a.direction==='technology'))return null;
  const staffed=new Set(staff.filter(a=>!a.action&&!a.proposal&&!plannedOfficer(s,a.officerId)).map(a=>a.direction));
  const usable=key=>staffed.has(BUILDINGS[key].direction)&&availableConstructionSites(s,c,key).length>0;
  const projects=[];
  for(const id of localTechnologies(c)){
   const t=TECHS[id];
   if(t.tier!==2||c.domestic.techs.includes(id)||t.order>c.order||t.waterRequired&&!cityHasWater(c))continue;
   if(!t.prerequisites.every(p=>c.domestic.techs.includes(p)))continue;
   const missing=Object.entries(t.buildings).map(([key,n])=>[key,requiredTechnologyBuildingLevel(c,key,n)-c[key]]).filter(([,levels])=>levels>0);
   const ready=missing.filter(([key])=>usable(key));
   if(!ready.length)continue;
   const days=missing.reduce((total,[k,n])=>total+n*BUILDINGS[k].days,0);
   // Prefer the nearest useful unlock. Threats favor defenses. Local troop
   // lines and discounted equipment can justify a longer investment.
   const benefit=threat&&t.branch==='defense'?INVESTMENT.defenses:t.troopId?INVESTMENT.troops:t.militaryDiscount?INVESTMENT.equipment:t.branch==='craft'?INVESTMENT.craft:0;
   const cost=Math.min(...ready.map(([key])=>BUILDINGS[key].cost));
   projects.push({id,fields:ready.map(([key])=>key),cost,score:benefit-days});
  }
  return projects.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id))[0]||null;
 });
}

// A granary also increases daily dispatch. Estimate one column on the public
// road to the border, without inspecting any enemy garrison or choosing a target.
export function needsSupplyDepot(s,c){
 return cachedRead(s,'border-depot',c.id,()=>{
  const capacity=citySupplyCapacity(c,s);
  const column=foodConsumption(ECONOMY_RULES.ai.cityTroopTarget*INVESTMENT.columnUnits);
  if(depotDeliveryRate(capacity,CAMPAIGN.supplyRange)>=column)return false;
  return cityRoads(s).some(([a,b])=>{
   const id=a===c.id?b:b===c.id?a:null;
   if(!id||s.cities.find(t=>t.id===id)?.owner===c.owner)return false;
   const path=adjacentCityPath(s,c.id,id);
   if(!path)return false;
   const distance=path.reduce((n,to,i)=>n+roadCost(s,i?path[i-1]:c.id,to,'main'),0);
   return depotDeliveryRate(capacity,Math.min(distance,CAMPAIGN.supplyRange))<column;
  });
 });
}

// All quantities refer to this warehouse. A full warehouse by itself is not
// a reason to enlarge it. Include actual army supply and committed shipments.
export function foodInvestment(c,income,turnUse,committed){
 const capacity=grainCapacity(c),protectedStock=c.budget.grainReserve+committed;
 const usable=Math.max(0,c.grain-protectedStock);
 const short=turnUse*INVESTMENT.foodMargin>income;
 const spare=capacity-c.grain+committed+INVESTMENT.forecastTurns*(turnUse-income);
 return {
  farm:short||!c.farm,
  granary:(c.grain>=capacity*INVESTMENT.storageShare&&capacity<protectedStock+turnUse*INVESTMENT.supplyDays/10)||!!c.pendingArmyGrain,
  sell:!short&&usable>turnUse*INVESTMENT.supplyDays/10&&c.grain-committed+income-turnUse>capacity,
  cultivate:short||spare>0&&usable<turnUse*INVESTMENT.supplyDays/10
 };
}

export function cityNeedsCommerce(s,c){
 const b=cityGoldCommitment(s,c);
 return c.gold<b.total+cityRecurringIncome(s,c).gold;
}
// Voluntary military, diplomacy and transport choices must not take the final
// actually resident economic worker out of a city whose budget needs them.
export function economicStaffingError(s,c,leavingIds){
 const leaving=new Set(leavingIds),jobs=s.campaign.domestic.assignments.filter(a=>a.cityId===c.id);
 if(!jobs.some(a=>leaving.has(a.officerId)&&['agriculture','commerce'].includes(a.direction)))return null;
 const people=cityPersonnel(s,c.id).filter(o=>!o.unit.mission&&!o.unit.scouting);
 for(const [direction,needsWorker,label] of [['agriculture',cityNeedsAgriculture,'农业'],['commerce',cityNeedsCommerce,'商业']]){
  if(!jobs.some(a=>a.direction===direction&&leaving.has(a.officerId))||!needsWorker(s,c))continue;
  const staying=jobs.some(a=>a.direction===direction&&!leaving.has(a.officerId)&&!plannedOfficer(s,a.officerId)&&!s.campaign.domestic.orders.some(q=>q.officerIds.includes(a.officerId))&&!s.campaign.diplomacy?.assignments.some(q=>q.officerId===a.officerId&&!q.dismissed)&&people.some(o=>o.unit.id===a.officerId));
  if(!staying)return '钱粮预算紧张，保留本城最后一名'+label+'负责人';
 }
 return null;
}
