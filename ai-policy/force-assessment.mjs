import {marchItinerary,roadCost,movementPoints,remainingMarchDays} from '../strategic-movement.mjs';
import {adjacentCityPath} from '../road-network.mjs';
import {COMBAT} from '../combat-rules.mjs';
import {CAMPAIGN_TIME} from '../campaign-calendar.mjs';
import {unitAttributes} from '../unit-stats.mjs';
import {findCampaignRoute} from '../campaign-routes.mjs';
import {foodConsumption} from '../army-supply.mjs';
import {assessCombatForce} from '../strategic-combat-assessment.mjs';
import {armyBattle as fighting} from '../campaign-state.mjs';

// Assess actual or projected forces without running a battle or issuing orders.
export const foodUse=units=>foodConsumption(units.reduce((n,u)=>n+u.troops,0),units.reduce((n,u)=>n+u.wounded,0));
export function strategicPower(s,a,options={}){
 const b=fighting(s,a.id),units=b?b.battle.sides.flatMap(x=>x.units).filter(u=>u.armyId===a.id):a.units;
 return assessCombatForce({...a,units},{...options,tick:b?.battle.tick||0}).power;
}
export function dailyGateDamage(units,cache=null){
 // At most six units attack at once. Use basic gate damage per calendar day;
 // learned bursts and temporary buffs are not guaranteed sustained production.
 return units.slice(0,6).reduce((n,u)=>{
  if(cache?.has(u))return n+cache.get(u);
  const p=unitAttributes(u,null,{ignoreBonds:true}),damage=p.siege*COMBAT.damageScale*CAMPAIGN_TIME.stepsPerDay/p.attackInterval;
  cache?.set(u,damage);return n+damage;
 },0);
}
// Estimates affect choices only, never battle stats or learned tactics.
export function strategicCapabilities(s,a,options={}){
 const assessment=assessCombatForce(a,options);
 return {field:assessment.power,siege:dailyGateDamage(a.units),assessment,foodPerDay:foodUse(a.units),speed:movementPoints(a)};
}
export function strategicTravelDays(s,a,path,from=a.location){
 const speed=movementPoints(a);if(!speed)return Infinity;
 const expanded=[];let at=from;
 for(const next of path){const leg=Number.isFinite(roadCost(s,at,next))?[next]:adjacentCityPath(s,at,next);if(!leg)return Infinity;expanded.push(...leg);at=next;}
 return marchItinerary(s,from,expanded,a,a.roadPolicy||'auto').days;
}
export function strategicArrivalDays(s,a,target){
 const from=a.travel?.to||a.location,path=findCampaignRoute(s,from,target,a.faction);
 if(!path)return Infinity;
 const remaining=remainingMarchDays(s,a);
 return remaining+strategicTravelDays(s,a,path,from);
}
