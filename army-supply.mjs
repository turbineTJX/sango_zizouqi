import {BATTLE_EVENT_DESIGNS} from './data/design/battle-events.mjs';
import {ECONOMY_RULES} from './data/design/economy-rules.mjs';
import {workTraitIds} from './work-traits.mjs';
import {TRAIT_DESIGNS} from './data/design/traits.mjs';
import {productiveBuildingLevel} from './metropolitan-areas.mjs';
// The existing strategic hunger thresholds, shared by campaign supply and
// standalone abstractions. This does not advance food or invent a supply route.
export const hungerPenalty=army=>army.hunger>=3?.35:army.hunger>=1?.2:army.hunger>0?.1:0;
export function eventSupplyPenalty(b,u){
 if(!b?.battleEvents?.length||u.arrivalConfirmed===false||(u.arrivalTick||0)>b.tick)return 0;
 return b.battleEvents.some(e=>e.kind==='supply-cut'&&e.side===u.side&&e.triggeredAt===e.tick&&b.tick>=e.tick&&b.tick<e.tick+e.duration+1)?hungerPenalty(BATTLE_EVENT_DESIGNS['supply-cut']):0;
}
// Actual settlement and read-only forecasts share dispatch and road limits.
export const citySupplyCapacity=(c,s)=>240+productiveBuildingLevel(s,c,'granary')*120;
export const depotDeliveryRate=(capacity,distance)=>Math.max(30,Math.floor(capacity/(1+distance/90)));
// Grain is a whole-unit resource; round the combined daily ration up once.
export const foodConsumption=(troops,wounded=0)=>Math.ceil(troops/100+wounded/200);
// A wounded soldier consumes half of an active soldier's ration.
export const rationStrength=units=>units.reduce((total,u)=>total+u.troops+(u.wounded||0)/2,0);
// Round the whole army's daily ration exactly as dailyConsumption does.
export const armySupplyCapacity=units=>foodConsumption(rationStrength(units))*ECONOMY_RULES.capacity.armyFoodDays;
// Reorganization divides the baggage already present. Light-march groups must
// also retain enough full-load capacity to restore their original equipment.
export function baggagePortion(army,weight,totalWeight){
 let supplyCapacity=Math.floor(army.supplyCapacity*weight/totalWeight),fullSupplyCapacity;
 if(army.fullSupplyCapacity!==undefined){
  const rate=TRAIT_DESIGNS.lightMarch.strategic.capacity;
  fullSupplyCapacity=Math.floor(army.fullSupplyCapacity*weight/totalWeight);
  // Each quarter-load boundary permits an exact split of both integer totals.
  while(fullSupplyCapacity>0&&Math.floor(fullSupplyCapacity*rate)+Math.floor((army.fullSupplyCapacity-fullSupplyCapacity)*rate)<army.supplyCapacity)fullSupplyCapacity--;
  supplyCapacity=Math.floor(fullSupplyCapacity*rate);
 }
 const desired=Math.floor(army.supply*weight/totalWeight);
 const supply=Math.min(supplyCapacity,Math.max(desired,army.supply-(army.supplyCapacity-supplyCapacity)));
 return {supply,supplyCapacity,...(fullSupplyCapacity===undefined?{}:{fullSupplyCapacity})};
}
// The qualified column can use the extra room. All columns debit the same
// road ledger, even in opposite directions or with several escorts.
export function supplyRoadCapacity(army){
 const escort=army.units?.some(u=>u.troops>0&&workTraitIds(u).some(id=>id==='provision'||id==='receiveGrain'||id==='relayCargo'));
 return escort?ECONOMY_RULES.capacity.escortRoadGrain:ECONOMY_RULES.capacity.roadGrain;
}
export function supplyRoadKeys(a,link){
 const legs=link.path.slice(1).map((id,i)=>[link.path[i],id].sort().join(':')+':'+link.roads[i]);
 if(a.travel)legs.push([a.travel.from,a.travel.to].sort().join(':')+':'+(a.travel.road||'main'));
 return [...new Set(legs)];
}
export function allocateSupply(a,link,grain,budgets,edges){
 if(!link)return 0;
 return allocateSupplyOnRoads(link,supplyRoadKeys(a,link),a.supplyCapacity-a.supply,grain,budgets,edges,supplyRoadCapacity(a));
}
// Fixed-position forecasts traverse the same legs every day. Only the
// remaining room, warehouse and shared daily road budgets change.
export function allocateSupplyOnRoads(link,legs,room,grain,budgets,edges,roadCapacity=ECONOMY_RULES.capacity.roadGrain){
 let limit=Math.min(room,grain,budgets.get(link.source)||0,link.rate);
 for(const k of legs)limit=Math.min(limit,roadCapacity-(edges.get(k)||0));
 const amount=Math.max(0,Math.floor(limit));
 budgets.set(link.source,(budgets.get(link.source)||0)-amount);for(const key of legs)edges.set(key,(edges.get(key)||0)+amount);
 return amount;
}
