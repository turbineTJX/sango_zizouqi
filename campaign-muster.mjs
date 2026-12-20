import {runCoordinatedAction} from './ai-policy/action-runtime.mjs';
import {canEquip,validEquipment,equipmentCost} from './troop-equipment.mjs';
import {initializeTacticLearning} from './tactic-learning.mjs';
import {ECONOMY_RULES} from './data/design/economy-rules.mjs';
import {sustainableRecruitment} from './economy.mjs';
import {trainingCost,affordableTraining} from './troop-training.mjs';
import {allocateUnitTroops} from './troop-allocation.mjs';
import {siegeDefenseCandidates} from './siege-defense.mjs';
import {playerFaction} from './player-faction.mjs';
import {admitCityWounded} from './city-wounded.mjs';
import {residentOfficer} from './city-personnel.mjs';
import {troopCapacity,armyReinforcementSlots} from './troop-capacity.mjs';
import {canTrain,canRefill,reservedMen} from './domestic-state.mjs';
import {refreshTalentDemand,addCityGold} from './talent-core.mjs';
import {activeBattles,isPlanning,syncResources} from './campaign-state.mjs';
import {mapNode as city} from './road-network.mjs';

// City preparation is shared by direct orders, queued orders and siege deployment.
function shared_prepareCityUnits(s,cityId,ids,{scheduled=false,faction=playerFaction(s)}={}){
 const c=city(s,cityId);if(!scheduled&&!isPlanning(s)||s.finished||c?.owner!==faction||activeBattles(s).some(r=>r.kind==='siege'&&r.cityId===cityId))return '只能在筹划阶段于未被围城的己方据点编制';
 const chosen=ids.map(id=>s.campaign.idle.find(o=>o.unit.id===id&&o.location===cityId&&!o.destination&&!o.retreating&&!o.unit.mission&&!o.unit.scouting&&o.faction===c.owner));
 if(!chosen.length||new Set(ids).size!==ids.length||chosen.some(o=>!o||!canTrain(c,o.unit.type)))return '请选择本城未编制且兵种已解锁的武将';
 const cost=chosen.reduce((n,o)=>n+trainingCost(o.unit,o.unit.troops,c),0);if(c.gold<cost)return '编制费用不足';addCityGold(s,c,-cost);
 c.units.push(...chosen.map(o=>o.unit));s.campaign.idle=s.campaign.idle.filter(o=>!chosen.includes(o));return null;
}
function shared_changeCityTroop(s,cityId,id,type,{scheduled=false,faction=playerFaction(s)}={}){const c=city(s,cityId),u=c?.units.find(u=>u.id===id);if(!u||u.mission||!scheduled&&!isPlanning(s)||c.owner!==faction||activeBattles(s).some(r=>r.kind==='siege'&&r.cityId===cityId))return '当前不能改编';if(u.type===type)return null;if(!canTrain(c,type))return '本城未掌握该兵种';const cost=trainingCost(type,u.troops+u.wounded,c);if(c.gold<cost)return '改编费用不足';addCityGold(s,c,-cost);u.type=type;initializeTacticLearning(u,s.seed);return null;}
function shared_equipCityUnit(s,cityId,id,e,{scheduled=false,faction=playerFaction(s)}={}){
 const c=city(s,cityId),u=c?.units.find(u=>u.id===id);
 if(!u||u.mission||!scheduled&&!isPlanning(s)||c.owner!==faction||activeBattles(s).some(r=>r.kind==='siege'&&r.cityId===cityId))return '只能在本方驻城更换装备';
 if(!validEquipment(e)||['siege','ship'].some(slot=>e[slot]&&e[slot]!==u.equipment[slot]&&!canEquip(c,e[slot])))return '本城未掌握装备技术或不具备水域';
 const cost=equipmentCost(e,u.equipment,u.troops+u.wounded,c);if(c.gold<cost)return '装备费用不足';addCityGold(s,c,-cost);u.equipment=structuredClone(e);return null;
}
export function recruitCityUnits(s,cityId,ids){
 const c=city(s,cityId);if(!isPlanning(s)||c?.owner!==playerFaction(s)||activeBattles(s).some(r=>r.kind==='siege'&&r.cityId===cityId))return '当前不能整补城内部队';
 return recruitLocalUnits(s,c,ids);
}
// Both controllers use the same reserve, treasury, residency and wounded checks.
function shared_recruitLocalUnits(s,c,ids,{faction=playerFaction(s),grainReserve=0,manpowerReserve=0,goldReserve=0,cap=Infinity}={}){
 if(s.finished||!c||c.owner!==faction||activeBattles(s).some(r=>r.kind==='siege'&&r.cityId===c.id))return '当前不能整补';
 const units=ids.map(id=>residentOfficer(s,id)).filter(o=>o?.location===c.id&&o.faction===faction&&!o.unit.mission&&canRefill(c,o.unit)).map(o=>o.unit);
 if(new Set(ids).size!==ids.length||units.length!==ids.length)return '整补部队已不在本城或兵种未解锁';
 const need=u=>Math.max(0,Math.min(troopCapacity(u),cap)-u.troops-u.wounded);
 const supportLimit=grainReserve>0?Math.min(sustainableRecruitment(s,c),Math.floor(Math.max(0,c.grain-grainReserve)/(ECONOMY_RULES.ai.recruitReserveDays/100))):Infinity;
 const amount=Math.floor(Math.min(units.reduce((n,u)=>n+need(u),0),c.manpower-reservedMen(c)-manpowerReserve,supportLimit));
 if(amount<=0)return '兵员已足，或资金、兵源及补给安排不足';
 const allocate=armyReinforcementSlots(s.armies.filter(a=>a.location===c.id&&!a.disbanded)),plan=[];
 let left=amount,cash=Math.max(0,c.gold-goldReserve),spent=0,armyFull=false;
 for(const u of [...units].sort((a,b)=>a.troops-b.troops||a.id.localeCompare(b.id))){
  const requested=Math.min(left,need(u),affordableTraining(u,cash,c)),n=allocate(u,requested),cost=trainingCost(u,n,c);
  if(n<requested)armyFull=true;
  plan.push({u,n});left-=n;cash-=cost;spent+=cost;
 }
 const actual=amount-left;if(!actual)return armyFull?'军团现役部队已满十队':'编制费用不足';for(const {u,n} of plan)u.troops+=n;
 c.manpower-=actual;c.drafted+=actual;addCityGold(s,c,-spent);refreshTalentDemand(s,true);syncResources(s);return null;
}
function shared_disbandCityUnits(s,cityId,ids,{scheduled=false,faction=playerFaction(s)}={}){
 const c=city(s,cityId);
 if(!scheduled&&!isPlanning(s)||s.finished||c?.owner!==faction||activeBattles(s).some(r=>r.kind==='siege'&&r.cityId===cityId))return '当前不能解散驻城部队';
 const units=ids.map(id=>c.units.find(u=>u.id===id));
 if(new Set(ids).size!==ids.length||units.some(u=>!u||u.mission))return '只能解散驻城部队';
 if(s.campaign.domestic.orders.some(q=>q.kind==='expedition'&&q.officerIds.some(id=>ids.includes(id))))return '部队已编入等待出征命令，请先取消该命令';
 admitCityWounded(c,units);
 for(const u of units){c.manpower+=u.troops;u.troops=0;s.campaign.idle.push({unit:u,faction:c.owner,location:c.id,destination:null,remainingDays:0});}
 c.units=c.units.filter(u=>!ids.includes(u.id));syncResources(s);return null;
}
function shared_prepareDepartureUnits(s,cityId,ids,types={},reinforce=false,troops={},disbandIds=[],equipment={},options={}){
 const next=structuredClone(s),error=prepareDepartureUnitsInPlace(next,cityId,ids,types,reinforce,troops,disbandIds,equipment,options);if(error)return error;return prepareDepartureUnitsInPlace(s,cityId,ids,types,reinforce,troops,disbandIds,equipment,options);
}
export function prepareDepartureUnitsInPlace(s,cityId,ids,types={},reinforce=false,troops={},disbandIds=[],equipment={},options={}){
 const c=city(s,cityId);if(!c)return '据点不存在';
 const eligible=new Set(siegeDefenseCandidates(s,cityId).map(o=>o.unit.id));
 if(new Set(ids).size!==ids.length||ids.some(id=>!eligible.has(id)))return '请选择未外出、未负责侦察的驻城武将';
 if(disbandIds.some(id=>ids.includes(id)))return '解散部队不能同时编制或出征';
 if(disbandIds.length){const error=disbandCityUnits(s,cityId,disbandIds,options);if(error)return error;}
 if(!ids.length&&disbandIds.length)return null;
 const fresh=ids.filter(id=>!c.units.some(u=>u.id===id));
 for(const id of fresh){const o=s.campaign.idle.find(o=>o.unit.id===id&&o.location===cityId&&!o.destination&&!o.retreating&&o.faction===c.owner);if(o&&types[id]&&canTrain(c,types[id])){o.unit.type=types[id];initializeTacticLearning(o.unit,s.seed);}}
 let error=fresh.length?prepareCityUnits(s,cityId,fresh,options):null;if(error)return error;
 for(const id of ids){if(types[id]){error=changeCityTroop(s,cityId,id,types[id],options);if(error)return error;}}
 for(const id of ids)if(equipment[id]){const error=equipCityUnit(s,c.id,id,equipment[id],options);if(error)return error;}
 error=allocateUnitTroops(s,c,ids,troops);if(error)return error;
 if(reinforce){error=options.scheduled?recruitLocalUnits(s,c,ids,options):recruitCityUnits(s,cityId,ids);if(error)return error;}
 return ids.every(id=>c.units.some(u=>u.id===id&&u.troops>0))?null:'所选部队尚无兵员，请整补或调整选择';
}
export const createCampaignArmy=prepareCityUnits;
export function prepareCityUnits(...args){return runCoordinatedAction('prepareCityUnits',args,()=>shared_prepareCityUnits(...args));}
export function changeCityTroop(...args){return runCoordinatedAction('changeCityTroop',args,()=>shared_changeCityTroop(...args));}
export function equipCityUnit(...args){return runCoordinatedAction('equipCityUnit',args,()=>shared_equipCityUnit(...args));}
export function recruitLocalUnits(...args){return runCoordinatedAction('recruitLocalUnits',args,()=>shared_recruitLocalUnits(...args));}
export function disbandCityUnits(...args){return runCoordinatedAction('disbandCityUnits',args,()=>shared_disbandCityUnits(...args));}
export function prepareDepartureUnits(...args){return runCoordinatedAction('prepareDepartureUnits',args,()=>shared_prepareDepartureUnits(...args));}
