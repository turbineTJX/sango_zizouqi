import {makeOfficer} from './battle-roster.mjs';
import {nationalScenario,scenarioCityOverrides} from './national-scenarios.mjs';
import {equipCityUnit} from './campaign-muster.mjs';
import {initializeBuildingDurability,completeTechnologyBuilding} from './building-durability.mjs';
import {scenarioDateDay,scenarioStartDay} from './scenario-date.mjs';
import {assignDomestic} from './domestic-appointments.mjs';

export function configuredScenarioOfficer(entry,troops,index,level,seed){
 const u=makeOfficer(entry.id,entry.troops??troops,index,entry.level??level,seed,entry.type);
 u.wounded=entry.wounded??0;u.merit=entry.merit??0;return u;
}
export function applyScenarioCities(s){
 const spec=nationalScenario(s.campaign.scenarioId),d=spec?.customDocument;if(!d)return;
 for(const entry of d.cities){const c=s.cities.find(c=>c.id===entry.id);
  if(c.citySize==='small')continue;
  if(entry.order!==undefined)c.order=entry.order;
  for(const [key,n]of Object.entries(entry.buildings||{}))c[key]=n;
  c.domestic.techs=[...(entry.techs||[])];initializeBuildingDurability(c);
  for(const id of c.domestic.techs)completeTechnologyBuilding(c,id,s);
  if(entry.wallIntegrity!==undefined){const gate=c.buildings.walls[c.id];gate.hp=Math.floor(gate.maxHp*entry.wallIntegrity/100);}
 }
}
export function applyScenarioAppointments(s){
 const spec=nationalScenario(s.campaign.scenarioId),d=spec?.customDocument;
 if(!spec)return;
 const ships=d?d.officers.filter(o=>o.ship):scenarioCityOverrides(spec).flatMap(c=>Object.entries(c.ships||{}).map(([id,ship])=>({id,ship,cityId:c.id})));
 for(const o of ships){
  const c=s.cities.find(c=>c.id===o.cityId),u=c?.units.find(u=>u.id===o.id);
  if(!u)throw Error('开局配船须有驻军');
  const error=equipCityUnit(s,c.id,o.id,{...u.equipment,ship:o.ship},{scheduled:true,faction:c.owner});
  if(error)throw Error(c.name+'为'+u.name+'配船失败，'+error);
 }
 if(!d)return;
 for(const o of d.officers.filter(o=>o.state==='serving'&&scenarioDateDay(d,o.debutDate)<=scenarioStartDay(d))){
  if(o.loyalty!==undefined)s.campaign.domestic.loyalty[o.id]=o.loyalty;
  if(o.role==='governor'){const c=s.cities.find(c=>c.id===o.cityId);if(c.citySize==='small')continue;c.governor=o.id;c.domestic.approvalGovernor=null;}
 }
 for(const o of d.officers.filter(o=>o.state==='serving'&&o.role&&o.role!=='governor'&&scenarioDateDay(d,o.debutDate)<=scenarioStartDay(d))){const error=assignDomestic(s,o.cityId,o.role,o.id,{scheduled:true,faction:spec.factionMap[o.faction]});if(error)throw Error('剧本任职：'+error);}
}
