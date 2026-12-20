import {readyStrength,fedRecruits} from './unit-readiness.mjs';
import {cityGoldCommitment} from '../city-budget.mjs';
import {besieged,canTrain,cityFoodReserve,reservedMen} from '../domestic-state.mjs';
import {sustainableRecruitment} from '../economy.mjs';
import {cityReserve} from '../talent-core.mjs';
import {committedCityGrain,plannedCargo} from '../strategic-intent.mjs';
import {siegeDefenseCandidates} from '../siege-defense.mjs';
import {prepareDepartureUnits} from '../campaign-muster.mjs';
import {troopTypes,canEquip,emptyEquipment} from '../troop-equipment.mjs';
import {highestAptitudeTroop} from '../troop-choice.mjs';
import {MIN_UNIT_TROOPS,troopAllocationLimit} from '../troop-allocation.mjs';
import {trainingCost} from '../troop-training.mjs';
import {ECONOMY_RULES} from '../data/design/economy-rules.mjs';

function emptyPlan(){
 return {officerIds:[],types:{},equipment:{},troops:{},gold:0,men:0};
}
// Officers may still be in other towns at proposal time. Only the receiving
// city's current stocks and technology fund this projection.
export function projectDefenseMuster(s,c,officers){
 const plan=emptyPlan();
 const candidates=officers.filter(u=>u&&u.troops===0&&!u.wounded&&!u.scouting&&!u.mission);
 if(!c||c.owner==='neutral'||s.finished||!candidates.length||besieged(s,c.id))return plan;
 const legal=troopTypes().filter(type=>canTrain(c,type)).sort((a,b)=>trainingCost(a,MIN_UNIT_TROOPS,c)-trainingCost(b,MIN_UNIT_TROOPS,c)||a.localeCompare(b));
 if(!legal.length)return plan;
 const committedGold=Math.max(cityGoldCommitment(s,c).total,cityReserve(s,c));
 const budget={...c,gold:Math.max(0,c.gold-committedGold),manpower:Math.max(0,c.manpower-plannedCargo(s,c.id,'manpower'))};
 // Existing residents, wounded, field deliveries, local reserves and promised
 // cargo keep their rations before another garrison is formed.
 const days=ECONOMY_RULES.ai.recruitReserveDays;
 const availableGrain=c.grain-cityFoodReserve(s,c,days)-c.budget.grainReserve-committedCityGrain(s,c.id);
 const supported=Math.max(0,fedRecruits(availableGrain,sustainableRecruitment(s,c))-reservedMen(c));
 const chosen=[];
 for(const u of candidates){
  if(plan.troops[u.id]!==undefined)continue;
  const equipment={...emptyEquipment(),...u.equipment};
  for(const slot of ['ship','siege'])if(equipment[slot]&&!canEquip(c,equipment[slot]))equipment[slot]=null;
  const cash=budget.gold-plan.gold;
  const affordable=legal.filter(type=>trainingCost({type,equipment},MIN_UNIT_TROOPS,c)<=cash);
  if(!affordable.length)continue;
  const type=affordable.includes(u.type)?u.type:highestAptitudeTroop(u,affordable);
  const unit={...u,type,equipment};
  const limit=troopAllocationLimit(s,budget,unit,plan.troops,chosen);
  const men=Math.min(limit,supported-plan.men,readyStrength(unit));
  if(men<MIN_UNIT_TROOPS)continue;
  chosen.push(unit);plan.officerIds.push(u.id);plan.types[u.id]=type;
  plan.equipment[u.id]=equipment;plan.troops[u.id]=men;
  plan.gold+=trainingCost(unit,men,c);plan.men+=men;
 }
 return plan;
}
export function applyDefenseMuster(s,c,officers){
 const city=s.cities.find(t=>t.id===c?.id&&t.owner===c.owner);
 if(!city)return {plan:emptyPlan(),error:null};
 const residents=siegeDefenseCandidates(s,city.id).filter(o=>!o.army);
 const byId=new Map(residents.map(o=>[o.unit.id,o.unit]));
 const plan=projectDefenseMuster(s,city,officers.map(u=>byId.get(u?.id)).filter(Boolean));
 if(!plan.men)return {plan,error:null};
 const error=prepareDepartureUnits(s,city.id,plan.officerIds,plan.types,false,plan.troops,[],plan.equipment,{scheduled:true,faction:city.owner});
 return {plan,error};
}
