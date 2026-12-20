import {activeConcentration} from '../strategic-concentration.mjs';
import {gateDurability} from '../building-durability.mjs';
import {economicStaffingError} from '../economy.mjs';
import {staffingDepartureError} from '../strategic-personnel.mjs';
import {cityIntelligence,cityObservation,visionEnabled,intelligenceWorld} from '../strategic-vision.mjs';
import {MOVEMENT_RULES} from '../data/design/movement-rules.mjs';
import {cityForce} from '../city-units.mjs';
import {armyWaitingOrder} from '../campaign-state.mjs';
import {offensivePlans} from '../strategic-intent.mjs';
import {staffingOfficer} from '../strategic-staffing.mjs';
import {observedCityDefense} from '../strategic-opposition.mjs';
import {strategicPower} from './force-assessment.mjs';
import {safeStrategicTransportRoute} from './transport-route.mjs';
import {observeStrategicThreat,defenseObjective,stationedArmies,reserveNeed} from './defense-threats.mjs';
import {mapNode as town} from '../road-network.mjs';

export const besieged=(s,id)=>s.campaign.battles.some(b=>!b.settled&&b.kind==='siege'&&b.cityId===id);
export function cityDefense(s,c,faction=c.owner){
 if(visionEnabled(s)&&c.owner!==faction){const i=cityIntelligence(s,c.id,faction);if(!i.data)return MOVEMENT_RULES.vision.unknownDefense;c=i.data;}
 const view=intelligenceWorld(s,faction);return observedCityDefense(view,c,strategicPower,{emergency:c.owner!==faction}).total;
}
export function occupationGuardReady(s,c,units){
 const required=defenseObjective(s,c,observeStrategicThreat(s,c));
 if(required===0)return true;
 const stationed=stationedArmies(s,c).filter(a=>!a.diplomaticTask&&!armyWaitingOrder(s,a.id));
 const field=strategicPower(s,cityForce({...c,units}))+(c.garrison||0)+stationed.reduce((n,a)=>n+strategicPower(s,a),0);
 return field>0&&field+gateDurability(c).hp/6>=required;
}
// Recheck the actual departure, including a previously queued order. A past
// planning snapshot must not authorize stripping a newly threatened city.
export const insufficientDepartureGuard='敌情变化后出兵城守备不足，保留部队并重新评估';
export function strategicDepartureError(s,q){
 const c=town(s,q.cityId);if(!c||!s.campaign.ai?.factions[q.faction])return null;
 const p=q.kind==='transfer'&&activeConcentration(s,q.faction);
 if(p&&q.target===p.staging&&q.officerIds.some(id=>p.intendedIds.includes(id))){
  const depot=town(s,p.staging),r=p.requirements[0],view=intelligenceWorld(s,q.faction),path=safeStrategicTransportRoute(view,c.id,p.staging,q.faction);
  if(!depot||depot.owner!==q.faction||besieged(s,depot.id)||observeStrategicThreat(s,depot).power>cityDefense(s,depot)||!path)return '前沿集结地点或安全道路已失效';
  if(depot.grain<r.grain||depot.gold<r.gold)return '前沿集结地点的实际钱粮尚未备齐';
  if(q.officerIds.some(id=>!c.units.some(u=>u.id===id)))return '集结人员已离开来源城';
 }
 if(q.kind==='transfer'&&q.officerIds.some(id=>staffingOfficer(s,id))){const error=staffingDepartureError(s,c,q.officerIds);if(error)return error;}
 const target=q.target&&cityObservation(s,q.target,q.faction);
 if(target?.owner!==q.faction||observeStrategicThreat(s,target).power===0){const staffing=economicStaffingError(s,c,q.officerIds);if(staffing)return staffing;}
 // Committed attackers cannot also defend the source after their departure.
 // Include all saved departures when checking a later staffing transfer.
 const leaving=new Set([...q.officerIds,...offensivePlans(s).filter(p=>p.faction===q.faction).flatMap(p=>p.officerIds)]);
 const remaining=cityForce({...c,units:c.units.filter(u=>!leaving.has(u.id))});
 return strategicPower(s,remaining)<Math.max(0,reserveNeed(s,c,observeStrategicThreat(s,c),q.kind==='expedition'?q.target:null))?insufficientDepartureGuard:null;
}
