import {completeDaysText,percentText} from './number-rules.mjs';
import {hungerPenalty} from './army-supply.mjs';
import {cityIntelligence,intelligenceLabel,visionEnabled} from './strategic-vision.mjs';
import {cityMilitary,reportedCityMilitary} from './city-military.mjs';
import {playerFaction} from './player-faction.mjs';
import {residentArmy} from './city-personnel.mjs';
import {armyTroops} from './troop-capacity.mjs';
import {isPlanning,armyBattle} from './campaign-state.mjs';

// Presentation queries only: missing private information is never a confirmed zero.
export const administrationKnown=(s,faction)=>!visionEnabled(s)||faction===playerFaction(s);
export function cityInformation(s,id){
 const intel=cityIntelligence(s,id);
 return {...intel,state:intel.visible?'current':intel.data?'stale':'unknown',get label(){return intelligenceLabel(s,id);},
  get military(){return intel.visible?cityMilitary(s,intel.data):intel.data?reportedCityMilitary(intel.data):null;}};
}
export function planningRestriction(s,{army=null}={}){
 if(s.finished)return '已结束';
 if(army&&armyBattle(s,army.id))return '交战中';
 return isPlanning(s)?'':'执行中';
}
export const supplyDuration=(supply,consumption)=>consumption>0?`${completeDaysText(supply/consumption)} 天`:'—';
// Partial rations add a fraction of a day, so rounding can hide an active
// penalty or wrongly report the disbandment threshold.
export function hungerNotice(force,{city=false}={}){
 if(!(force?.hunger>0))return '';
 const days=force.hunger<1?'不足 1 天':'已满 '+completeDaysText(force.hunger)+' 天';
 const impact=city?'新编和出征部队继承缺粮程度':'攻击和武技、谋略、营务威力降低 '+percentText(hungerPenalty(force));
 return `缺粮${days}，${impact}。每日供足口粮可恢复 1 天，结算时满 3 天减员，满 5 天解散。`;
}

export function departureGuardTroops(s,city,selected){
 const leaving=new Set(selected),marching=new Set();
 const {domestic,diplomacy}=s.campaign;
 const localUnits=new Set(city.units.filter(u=>!leaving.has(u.id)).map(u=>u.id));
 // A deferred muster also needs the guards whose troops it will reallocate.
 // Unformed local recruits can participate, but disbanding requires a unit.
 function canAssemble(ids,formation){
  if(formation?.disbandIds?.some(id=>!localUnits.has(id)))return false;
  const required=formation?.garrisonIds?ids.concat(formation.garrisonIds):ids;
  return required.every(id=>localUnits.has(id)||formation&&!leaving.has(id)&&s.campaign.idle.some(o=>
   o.unit.id===id&&o.location===city.id&&o.faction===city.owner&&!o.destination&&!o.retreating));
 }
 for(const order of [...domestic.orders,...diplomacy.orders]){
  const command=order.command??order; // Diplomatic follow-ups retain the original command.
  if(order.faction!==city.owner||command.target===city.id)continue;
  // A new expedition taking a member supersedes the old departure as a whole.
  if(order.officerIds.some(id=>selected.includes(id)))continue;
  if(command.kind==='march')marching.add(command.armyId);
  if(command.cityId===city.id&&['expedition','transfer'].includes(command.kind)){
   if(command.kind==='expedition'&&!canAssemble(order.officerIds,command.formation))continue;
   for(const id of order.officerIds)leaving.add(id);
   for(const id of command.formation?.disbandIds||[])leaving.add(id);
  }
 }
 for(const contract of diplomacy.contracts){
  if(contract.status!=='signed')continue;
  for(const clause of contract.clauses){
   if(clause.from!==city.owner||clause.status!=='waiting'||clause.targetId===city.id)continue;
   if(clause.kind==='withdraw')marching.add(clause.armyId);
   if(clause.kind==='deploy'&&clause.cityId===city.id&&!clause.armyId&&canAssemble(clause.officerIds)){
    for(const id of clause.officerIds)leaving.add(id);
   }
  }
 }
 const local=city.units.filter(u=>!u.mission&&!leaving.has(u.id)).reduce((n,u)=>n+u.troops,0);
 const stationed=s.armies.filter(a=>a.location===city.id&&residentArmy(s,a)&&!armyBattle(s,a.id)&&!marching.has(a.id));
 return local+stationed.reduce((n,a)=>n+armyTroops(a),0);
}
