import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from './helpers/scenarios.mjs';
import {lockDeployment,stepBattle,validateSave} from '../engine.mjs';
import {TACTICS_BOOK} from '../tactics.mjs';

test('自然接战时小乔在后排振旅，周瑜在前方放火，吕布先冲阵再用专属',()=>{
 for(const other of ['dun','yu']){
  const state=createScenario('officer-lab',17,20,['person-661','person-246','person-267','person-99',other,'shao']),b=state.battle;
  const [lu,zhou,qiao]=b.sides[0].units;
  assert.equal(lockDeployment(b),null);
  assert.equal(qiao.deploymentBehavior.intentId,zhou.id);
  assert.deepEqual(qiao.tactics,['rally']);assert.deepEqual(zhou.tactics,['wildfire']);
  assert.ok(b.sides.flatMap(s=>s.units).every(u=>u.intent===(u.bondEntry?.intent||0)));
  let support,hit,charge,finisher,copy;
  while(!b.result){
   stepBattle(b);
   if(copy)stepBattle(copy.battle);
   if(!support&&b.effects.some(e=>e.from===qiao.id&&e.to===zhou.id&&e.label===TACTICS_BOOK.rally.name&&e.intentRestored>0)){
    support=b.tick;copy=validateSave(structuredClone(state));
   }
   if(b.effects.some(e=>e.from===zhou.id&&e.label===TACTICS_BOOK.wildfire.name&&e.damage>0))hit??=b.tick;
   if(lu.tacticCasts.rush)charge??=b.tick;
   if(lu.tacticCasts['unique-person-661'])finisher??=b.tick;
  }
  assert.ok(support<hit);assert.ok(charge<finisher);
  assert.equal(zhou.tacticCasts.wildfire,1);
  assert.deepEqual(copy.battle,b);
 }
});
