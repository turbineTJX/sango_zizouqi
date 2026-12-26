// Resolving the current loadout must not depend on tactic selection or aiming.
import {MOVES,UPGRADES,PERSONAL_UPGRADES} from './data/design/battle-branches.mjs';
import {tacticBondText,RALLY_TEXT} from './data/design/field-bonds.mjs';
import {combatFamily} from './troop-equipment.mjs';
import {learnedTacticIds,learnedWeaponTactic} from './tactic-learning.mjs';
import {tacticPowerProfile,tacticPowerDescription} from './tactic-power.mjs';
import {TACTICS_BOOK} from './tactic-catalog.mjs';

const variants=new Map();
export function personalTactic(u,id){
 const personal=UPGRADES[u.id]===id&&PERSONAL_UPGRADES[u.id];
 const base=TACTICS_BOOK[id],move=personal||MOVES[id],up=UPGRADES[u.id]===id||!!(u.field?.heroine&&!['ram','siegeVolley','bombard'].includes(id));
 const siege=combatFamily(u)==='siege';
 if(!move||(!up&&!siege))return base;
 const key=id+':'+up+':'+siege+(personal?':'+u.id:'');
 if(!variants.has(key)){
  const s={...base};
  if(up)Object.assign(s,{name:move.advanced,baseName:base.name,upgrade:move.trait,
   ...(personal?{signature:u.id}:{}),
   description:base.description+' 【'+move.trait+'】'+move.enhancement+move.bonus+(personal?RALLY_TEXT:tacticBondText(id))});
  if(siege)s.powerSource='combined';
  s.power=tacticPowerProfile(s);s.powerDescription=tacticPowerDescription(s);
  variants.set(key,s);
 }
 return variants.get(key);
}
export function unitTactics(unit) {
  const ids=learnedTacticIds(unit),weapon=learnedWeaponTactic(unit);
  if(weapon&&!ids.includes(weapon))ids.push(weapon);
  return ids.map(id=>personalTactic(unit,id));
}
