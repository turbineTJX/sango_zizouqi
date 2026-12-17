import {terrainAt} from './battlefield.mjs';
import {hexDistance} from './hex-grid.mjs';
import {desiredForm} from './troop-equipment.mjs';
import {learnedTacticIds} from './tactic-learning.mjs';
import {TROOPS} from './unit-stats.mjs';

export function canAssemble(b,u,target){
 if(!u.equipment?.siege||u.formType||!['gate','building'].includes(target?.type))return false;
 return desiredForm(b,u,terrainAt(b,u.x,u.y),hexDistance(u,target),target)===u.equipment.siege;
}

// Movement changes boats and can end a deployment. Only a chosen equipment
// action may start a new deployment, even on the last step of a gate route.
export function maintainCombatForm(b,u,target=null){
 return syncCombatForm(b,u,TROOPS[u.formType]?.equipmentSlot==='siege'?target:null);
}

export function syncCombatForm(b,u,target=null){
 const ground=terrainAt(b,u.x,u.y),gate=target?.type==='building'?target:b.siege?.gate;
 const form=desiredForm(b,u,ground,gate?hexDistance(u,gate):Infinity,gate);
 const desired=ground==='water'?form:(['gate','building'].includes(target?.type)||TROOPS[u.formType]?.equipmentSlot==='siege')?form:null;
 if(u.formType!==desired){
  u.formType=desired;
  u.formReadyTick=desired&&TROOPS[desired].equipmentSlot==='siege'?b.tick+Math.ceil(TROOPS[u.type].interval):b.tick;
  u.tactics=learnedTacticIds(u);u.action=desired?'展开'+TROOPS[desired].name:'恢复'+TROOPS[u.type].name;
 }
 return u.formReadyTick>b.tick;
}
