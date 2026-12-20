import {observedArmies} from './strategic-vision.mjs';
import {factionsHostile} from './diplomacy-relations.mjs';


export function observedHostileArmies(s,faction){
 // Army-only assessments need the same visibility and sanitized observation,
 // without reconstructing every city, officer and historical record.
 return observedArmies(s,faction).filter(a=>!a.disbanded&&factionsHostile(s,faction,a.faction));
}
