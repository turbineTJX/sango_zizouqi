import test from 'node:test';import assert from 'node:assert/strict';
import {OFFICER_CATALOG} from '../officer-catalog.mjs';import {makeOfficer} from '../engine.mjs';import {configureTactics,unitTactics,TACTIC_ROLES} from '../tactics.mjs';import {advanceTacticLearning,LEARNING_TROOPS,tacticPools} from '../tactic-learning.mjs';
import {emptyEquipment,equipmentTypes} from '../troop-equipment.mjs';
import {MOVES} from '../data/design/battle-branches.mjs';
test('role suggestions never grant a tactic outside a real fixed kit or mutate rejected kits',()=>{let rejected=0;for(const type of LEARNING_TROOPS){for(const id of ['cao','jia','person-1']){const u=makeOfficer(id,3000,0,1);u.type=type;advanceTacticLearning(u);for(const role of TACTIC_ROLES[type]||[]){const before=structuredClone(u);const result=configureTactics(u,role.ids);if(result){rejected++;assert.deepEqual(u,before);}else assert.deepEqual(new Set(u.tactics),new Set(before.tactics));}}}assert.ok(rejected>0);});
test('all ordinary fixed actions retain their authored role and tradeoff descriptions',()=>{
 const land=new Set(),all=new Set();
 function check(u){
  for(const s of unitTactics(u).filter(s=>!s.special)){
   if(!u.formType&&!u.equipment.siege)land.add(s.id);
   all.add(s.id);
   assert.ok(s.role&&s.tradeoff,s.id);
  }
 }
 for(const o of OFFICER_CATALOG){
  const u=makeOfficer(o.id,1000);
  // A carried siege engine grants its own move outside the land branch.
  u.equipment=emptyEquipment();
  for(const type of LEARNING_TROOPS){u.type=type;advanceTacticLearning(u);check(u);}
  for(const siege of equipmentTypes('siege'))check({...u,equipment:{siege,ship:null}});
  for(const ship of equipmentTypes('ship'))check({...u,equipment:{siege:null,ship},formType:ship});
 }
 assert.deepEqual(land,new Set(LEARNING_TROOPS.flatMap(type=>{const p=tacticPools(type);return [...p.low,...p.high];})));
 assert.deepEqual(all,new Set(Object.keys(MOVES)));
});
