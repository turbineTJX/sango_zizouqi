import {terrainAt} from './battlefield.mjs';
import {learnedTacticIds} from './tactic-learning.mjs';
import {TROOPS} from './unit-stats.mjs';

// Only boarding a ship changes the unit. Siege weapons belong to a cast.
export function syncCombatForm(b,u){
 const desired=terrainAt(b,u.x,u.y)==='water'?u.equipment?.ship||null:null;
 if(u.formType===desired)return;
 u.formType=desired;
 u.tactics=learnedTacticIds(u);
 u.action=desired?'登上'+TROOPS[desired].name:'恢复'+TROOPS[u.type].name;
}
