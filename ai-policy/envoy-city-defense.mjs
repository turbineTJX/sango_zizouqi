import {strategicPower} from './force-assessment.mjs';
import {cityForce} from '../city-units.mjs';
import {CAMPAIGN_TIME} from '../combat-rules.mjs';
import {lastFrontlineDefender} from './frontline-garrison.mjs';
import {defenseDuringAbsence} from './defender-absence.mjs';
export {friendlyArrivals} from './defender-absence.mjs';

// This cache lasts for one ranking pass. Every actual departure starts a new pass.
export function necessaryEnvoyDefender(s,c,id,cache){
 const key='front:'+id;
 if(!cache.has(key))cache.set(key,lastFrontlineDefender(s,c,id));
 if(cache.get(key))return true;
 if(!c?.units.some(u=>u.id===id&&u.troops>0&&!u.mission))return false;
 if(!cache.has(c.id)){
  const days=CAMPAIGN_TIME.daysPerTurn-(s.campaign.day-1)%CAMPAIGN_TIME.daysPerTurn;
  cache.set(c.id,defenseDuringAbsence(s,c,days));
 }
 const defense=cache.get(c.id);
 if(!defense||!defense.units.some(u=>u.id===id))return false;
 const remaining=defense.units.filter(u=>u.id!==id);
 return strategicPower(s,cityForce(c,{units:remaining}))<defense.required;
}
