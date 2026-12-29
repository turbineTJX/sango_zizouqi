import {supplyRoutingWorld,withIntelligenceQueries,isIntelligenceView} from './strategic-vision.mjs';
import {withRoadQueries} from './road-network.mjs';
import {inheritMetropolitanTopology} from './metropolitan-areas.mjs';
import {cityRecurringIncome} from './city-income.mjs';
import {dailyConsumption,supplyConnection} from './campaign-supply.mjs';
import {citySupplyCapacity,allocateSupplyOnRoads,supplyRoadCapacity,supplyRoadKeys,foodConsumption} from './army-supply.mjs';
import {grainCapacity,unloadArmyGrain,harvestGrain} from './city-resources.mjs';
import {ECONOMY_RULES} from './data/design/economy-rules.mjs';
import {withDiplomaticQueries} from './diplomacy-relations.mjs';
import {withReadQueries} from './read-query-scope.mjs';

export const localFoodUse=c=>foodConsumption(c.units.reduce((n,u)=>n+u.troops,0),(c.wounded||0)+c.units.reduce((n,u)=>n+u.wounded,0));
const supplyQueryScopes=new WeakMap();
// Appointments and issuing work orders leave roads, operational depots,
// field forces, sight and treaties in place. Share just the selected links,
// never costs, wounded counts, stocks, forecasts or hypothetical unloads.
const fixedLinks=new WeakMap();
export function withFixedArmyRoutes(s,evaluate){
 if(fixedLinks.has(s))return evaluate();
 fixedLinks.set(s,new Map());
 try{return evaluate();}finally{fixedLinks.delete(s);}
}
let queryFamily=null;
function supplyScope(s){
 let scope=supplyQueryScopes.get(s)||queryFamily?.get(s);
 if(!scope&&queryFamily){scope={supplies:new Map(),fundedSupplies:new Map(),forecasts:new WeakMap()};queryFamily.set(s,scope);}
 return scope;
}
// A personnel preview moves one resident to the idle roster. It changes
// local food use but no field army, depot, sight source or passage rule.
// Keep the forecast and possible grain unloads specific to the preview.
export function sharePersonnelSupplyRoutes(s,preview){
 if(!queryFamily)return;
 supplyScope(preview).supplies=supplyScope(s).supplies;
}
// Only synchronous read-only candidate evaluation may share a supply query.
// Closing the scope always drops it, before appointments, payments or movement.
export function withCitySupplyQueries(s,evaluate){
 if(supplyQueryScopes.has(s))return evaluate();
 const owner=!queryFamily;if(owner)queryFamily=new WeakMap();
 try{const scope=supplyScope(s);supplyQueryScopes.set(s,scope);return withReadQueries(()=>withDiplomaticQueries(()=>withIntelligenceQueries(s,()=>withRoadQueries(s,evaluate))));}finally{supplyQueryScopes.delete(s);if(owner)queryFamily=null;}
}
export function citySupplyBudgets(s,{funded=false,faction=null}={}){
 const includeUnloads=funded&&s.cities.some(c=>c.grain===0&&c.pendingArmyGrain>0);
 return withCitySupplyQueries(s,()=>readCitySupplyBudgets(s,includeUnloads,faction));
}
function readCitySupplyBudgets(s,includeUnloads,faction=null){
 const scope=supplyScope(s),cache=includeUnloads?scope.fundedSupplies:scope.supplies;
 if(cache.has(faction))return cache.get(faction);
 if(faction!==null&&cache.has(null)){
  const matching=cache.get(null).filter(row=>row.army.faction===faction);
  cache.set(faction,matching);return matching;
 }
 const views=new Map(),links=!includeUnloads&&fixedLinks.get(s);
 const result=s.armies.filter(a=>!a.disbanded&&(faction===null||a.faction===faction)).map(a=>{
  if(links&&links.has(a))return {army:a,link:links.get(a),need:dailyConsumption(s,a)};
  if(!views.has(a.faction)){
   let view=supplyRoutingWorld(s,a.faction,{blockadesOnly:true});
   if(includeUnloads)view=inheritMetropolitanTopology(view,{...view,cities:view.cities.map(c=>{
    if(c.owner!==a.faction||c.grain!==0||!c.pendingArmyGrain)return c;
    const depot={...c};unloadArmyGrain(depot);depot.grain=Math.max(0,depot.grain-localFoodUse(c));return depot;
   })});
   views.set(a.faction,{view,empty:null});
  }
  const entry=views.get(a.faction),link=supplyConnection(entry.view,a);
  if(!link)entry.empty??=inheritMetropolitanTopology(entry.view,{...entry.view,cities:entry.view.cities.map(c=>c.grain>0?c:{...c,grain:1})});
  const selected=link||supplyConnection(entry.empty,a);
  if(links)links.set(a,selected);
  return {army:a,link:selected,need:dailyConsumption(s,a)};
 });
 cache.set(faction,result);return result;
}
// Current positions and troop counts stay fixed. Warehouses are unconstrained
// here: this measures required withdrawals, while city budgets check real stock.
// Dispatch competition, fill-before-eating and carried food follow settlement.
export function forecastArmySupply(s,{days=ECONOMY_RULES.budget.days,funded=false,supplies=citySupplyBudgets(s,{funded})}={}){
 const scope=supplyScope(s),key=days+':'+funded,cached=scope?.forecasts.get(supplies);if(cached?.has(key))return cached.get(key);
 const cities=Object.fromEntries(s.cities.map(c=>[c.id,{grain:0,daily:Array(days).fill(0),stock:c.grain,income:0} ]));
 const rows=supplies.map(x=>({...x,stock:x.army.supply,delivered:0,unfed:0,firstShortDay:null,daily:[],stocks:[]}));
 const sources=s.cities.filter(c=>rows.some(x=>x.link?.source===c.id));
 const waiting=[];
 if(funded)for(const c of sources){
  const budget=cities[c.id];
  budget.income=s.campaign.battles.some(b=>!b.settled&&b.kind==='siege'&&b.cityId===c.id)?0:cityRecurringIncome(s,c).grain;
  if(c.pendingArmyGrain>0&&days>0){
   const depot={grain:c.grain,granary:c.granary,pendingArmyGrain:c.pendingArmyGrain};
   unloadArmyGrain(depot);budget.stock=depot.grain;
   if(depot.pendingArmyGrain)waiting.push({depot,budget});
  }
 }
 const dispatchBudgets=sources.map(c=>[c.id,citySupplyCapacity(c,s)]);
 const priority=rows.map((row,index)=>({row,index,cap:supplyRoadCapacity(row.army),legs:row.link?supplyRoadKeys(row.army,row.link):null}));
 for(let day=1;day<=days&&rows.length;day++){
  if(funded)for(const c of sources)cities[c.id].stock=Math.max(0,cities[c.id].stock-localFoodUse(c));
  const budgets=new Map(dispatchBudgets),edges=new Map(),withdrawals=new Map();
  priority.sort(({row:a,index:i},{row:b,index:j})=>a.stock/Math.max(1,a.need)-b.stock/Math.max(1,b.need)||a.army.id.localeCompare(b.army.id)||i-j);
  for(const {row:x,legs,cap} of priority){
   const amount=x.link?allocateSupplyOnRoads(x.link,legs,x.army.supplyCapacity-x.stock,funded?cities[x.link.source].stock:Infinity,budgets,edges,cap):0;
   x.stock+=amount;const paid=Math.min(x.need,x.stock);x.stock-=paid;x.delivered+=amount;x.unfed+=x.need-paid;
   if(paid<x.need-.001)x.firstShortDay??=day;
   x.daily.push(amount);x.stocks.push(x.stock);if(funded&&x.link)cities[x.link.source].stock-=amount;if(x.link)withdrawals.set(x.link.source,(withdrawals.get(x.link.source)||0)+amount);
  }
  // Returned baggage takes newly freed space before the end-of-turn harvest.
  for(const {depot,budget} of waiting){
   depot.grain=budget.stock;unloadArmyGrain(depot);budget.stock=depot.grain;
  }
  for(const source of sources){const id=source.id,c=cities[id],n=withdrawals.get(id)||0;c.daily[day-1]=n;c.grain+=n;if(funded&&(s.campaign.day+day-1)%10===0)c.stock+=harvestGrain(c.stock,c.income,grainCapacity(source),source.budget.grainReserve);}
 }
 const result={cities,armies:rows};if(scope){if(!scope.forecasts.has(supplies))scope.forecasts.set(supplies,new Map());scope.forecasts.get(supplies).set(key,result);}return result;
}
export function cityFoodRequirement(s,c,days=ECONOMY_RULES.budget.days,{supplies}={}){
 if(supplies===undefined){
  // A depot only supplies armies of its own faction. No such army means this
  // city pays garrison food alone; unrelated factions need no route forecast.
  if(!s.armies.some(a=>!a.disbanded&&a.faction===c.owner))return Math.ceil(localFoodUse(c)*days);
  return withCitySupplyQueries(s,()=>{
   // Most domestic candidates are not supplying a field army. Only an
   // actual depot's own side can draw here. A dated report may have a
   // different owner, so never apply this shortcut to projected cities.
   if(!isIntelligenceView(s)&&s.cities.includes(c)){
    const own=readCitySupplyBudgets(s,false,c.owner);
    if(!own.some(x=>x.link?.source===c.id))return Math.ceil(localFoodUse(c)*days);
   }
   // Once there is a withdrawal, all traffic competes for road capacity.
   return foodFromDepot(s,c,days,citySupplyBudgets(s));
  });
 }
 return foodFromDepot(s,c,days,supplies);
}
function foodFromDepot(s,c,days,supplies){
 if(!supplies.some(x=>x.link?.source===c.id))return Math.ceil(localFoodUse(c)*days);
 return Math.ceil(localFoodUse(c)*days+forecastArmySupply(s,{days,supplies}).cities[c.id].grain);
}
// Long-term demand is consumption, even if a narrow grain road cannot carry it.
export function cityDailyFood(s,c,{supplies}={}){
 if(supplies===undefined){
  if(!s.armies.some(a=>!a.disbanded&&a.faction===c.owner))return localFoodUse(c);
  // Consumption has no shared-road allocation. Only this city's own armies can draw here.
  supplies=withCitySupplyQueries(s,()=>readCitySupplyBudgets(s,false,c.owner));
 }
 return localFoodUse(c)+supplies.filter(x=>x.army.faction===c.owner&&x.link?.source===c.id).reduce((n,x)=>n+x.need,0);
}
