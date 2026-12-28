import {cityPersonnel} from '../city-personnel.mjs';
import {isAIControlled} from '../player-faction.mjs';
import {personnelCityRole} from '../strategic-personnel.mjs';
import {siegeDefensePlan} from '../siege-defense.mjs';
import {disaffectionTargets,persuasionTargets} from '../talent-core.mjs';
import {talentVisitNeedsDefender} from './defender-absence.mjs';

// Exclude already ordered departures, including a stationed army due to march.
// Each query is local and read-only. The common muster accounts for training,
// treasury, wounded and available reserve infantry.
export function lastFrontlineDefender(s,c,id,{gold=0,manpower=0}={}){
 if(!s.campaign?.scenarioId||!c||c.kind!=='city'||!isAIControlled(s,c.owner)||c.garrison>0)return false;
 const residents=cityPersonnel(s,c.id),actor=residents.find(o=>o.unit.id===id);
 if(!actor||actor.unit.mission)return false;
 const leaving=new Set(s.campaign.domestic.orders.filter(q=>q.faction===c.owner&&q.cityId===c.id&&q.target!==c.id
  &&['transfer','expedition','march'].includes(q.kind)).flatMap(q=>q.officerIds));
 leaving.delete(id); // A saved order is now rechecking its own executor.
 const armed=o=>(o.cityUnit||o.army)&&o.unit.troops>0;
 if(residents.some(o=>o.unit.id!==id&&!leaving.has(o.unit.id)&&armed(o)))return false;
 if(personnelCityRole(s,c)!=='front')return false;
 const pendingScouts=new Set(s.campaign.domestic.orders.filter(q=>q.faction===c.owner&&q.cityId===c.id&&q.kind==='scout').flatMap(q=>q.officerIds));
 const ready=residents.filter(o=>!o.army&&!leaving.has(o.unit.id)&&!o.unit.scouting&&!pendingScouts.has(o.unit.id));
 function muster(ids,cost,carried){
  if(!ids.size||c.manpower-carried<=0||c.gold-cost<=0)return [];
  const home={...c,units:c.units.filter(u=>ids.has(u.id)),gold:c.gold-cost,manpower:c.manpower-carried};
  const view={...s,cities:s.cities.map(x=>x===c?home:x),campaign:{...s.campaign,
   idle:s.campaign.idle.filter(o=>o.location!==c.id||ids.has(o.unit.id))}};
  return siegeDefensePlan(view,c.id).officerIds;
 }
 const substitutes=new Set(ready.filter(o=>o.unit.id!==id).map(o=>o.unit.id));
 if(muster(substitutes,gold,manpower).length)return false;
 return armed(actor)||!actor.unit.scouting&&muster(new Set([id]),0,0).includes(id);
}

export function scoutNeedsGarrison(s,c,id){
 // The officer sends a scout while staying at home. Their prepared unit
 // can still fight. Only an unformed operator loses the ability to muster.
 return !c.units.some(u=>u.id===id&&u.troops>0)&&lastFrontlineDefender(s,c,id);
}

const wait='前线尚无其他可接防的守军，留城待命';
export function personnelDepartureError(name,args){
 const [s,a,b,pick]=args;
 if(name==='startDomesticAction'){
  const c=b;
  if(!isAIControlled(s,c.owner)||!['hire','persuade','disaffect'].includes(pick.key))return null;
  // These are the same lawful contacts that qualified the selected action.
  // Subversion always visits a foreign city. A local recruitment needs no trip.
  const target=pick.key==='hire'?s.campaign.talent.knowledge[c.owner]?.[pick.targetId]?.lastKnownCityId
   :(pick.key==='persuade'?persuasionTargets(s,c.owner):disaffectionTargets(s,c.owner)).find(o=>o.unit.id===pick.targetId)?.location;
  if(!target||target===c.id)return null;
  const notices=s.campaign.revolts?.warnings;
  if(notices&&Object.values(notices).some(w=>w.kind==='mandate'&&w.parent===c.owner&&w.city===c.id)){
   a.waiting='下旬交接军政，暂缓外出接洽';
  }else if(lastFrontlineDefender(s,c,a.officerId,{gold:pick.cost}))a.waiting=wait;
  else if(talentVisitNeedsDefender(s,c,a.officerId,target,pick))a.waiting='敌军可能在返城前抵达，留守本城';
  else return null;
  return a.waiting;
 }
 if(name==='dispatchScout'){
  const c=s.cities.find(x=>x.id===a);
  return c&&args[4]?.faction===c.owner&&scoutNeedsGarrison(s,c,b)?wait:null;
 }
 return null;
}
