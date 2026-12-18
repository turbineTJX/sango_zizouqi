import {generateBattle} from '../battle-generator.mjs';
import {previewBattlePlacement} from '../battle-deployment.mjs';
import {deploymentSupportModel} from '../deployment-support.mjs';
import {deploymentBehaviorFor} from '../formation-behavior.mjs';
import {learnedTacticIds} from '../tactic-learning.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {stepBattle,deployUnit,lockDeployment,validateSave} from '../engine.mjs';
import {sideCell} from '../hex-grid.mjs';

function riverDeployment(){
 const entry=(id,type)=>({id,type,troops:3000,level:5,equipment:{ship:'ship',siege:null}});
 return generateBattle({terrain:'river',seed:1526,ownTeam:[entry('dun','spear'),entry('person-267','archer')],enemyTeam:[entry('yan','spear'),entry('ju','archer')]});
}

test('river swaps switch both fixed repertoires before the preview and formation lock on either side',()=>{
 for(const side of [0,1]){
  const state=riverDeployment(),b=state.battle,[guard,archer]=b.sides[side].units;
  const shore=sideCell({x:1,y:2},side),water=sideCell({x:1,y:3},side);
  assert.equal(deployUnit(b,archer.id,shore.x,shore.y,side),null);
  assert.equal(deployUnit(b,guard.id,water.x,water.y,side),null);
  assert.equal(guard.formType,'ship');assert.equal(archer.formType,null);
  const before=structuredClone(b);
  if(side===0){
   const draft=previewBattlePlacement(b,guard.id,shore.x,shore.y);
   assert.equal(draft.swapId,archer.id);
   const guardModel=deploymentSupportModel(b,guard.id,null,draft),archerModel=deploymentSupportModel(b,archer.id,null,draft);
   const view=guardModel.view,[previewGuard,previewArcher]=view.sides[side].units;
   assert.deepEqual(guardModel.rows,[]);assert.deepEqual(previewGuard.tactics,['spearThrust','warCry','phalanx']);
   assert.deepEqual(archerModel.rows.map(r=>r.skill.id),['rally']);assert.deepEqual(previewArcher.tactics,['rally','wildfire']);
   assert.deepEqual(deploymentSupportModel(b,archer.id).rows.map(r=>r.skill.id),['rally']);
   assert.equal(previewGuard.formType,null);assert.equal(previewArcher.formType,'ship');
   assert.deepEqual(previewGuard.tactics,learnedTacticIds(previewGuard));assert.deepEqual(previewArcher.tactics,learnedTacticIds(previewArcher));
   assert.equal(deploymentBehaviorFor(view,previewGuard).guardId,archer.id);
   assert.deepEqual(b,before);
  }
  assert.equal(deployUnit(b,guard.id,shore.x,shore.y,side),null);
  assert.equal(guard.formType,null);assert.equal(archer.formType,'ship');
  for(const [i,u] of [guard,archer].entries()){
   assert.deepEqual(u.tactics,learnedTacticIds(u));
   for(const key of ['intent','tacticCasts','skillReady','tacticLearning'])assert.deepEqual(u[key],before.sides[side].units[i][key]);
  }
  assert.equal(b.seed,before.seed);
  assert.equal(lockDeployment(b),null);
  assert.equal(guard.deploymentBehavior.troop,'spear');assert.equal(guard.deploymentBehavior.guardId,archer.id);
  assert.equal(archer.deploymentBehavior.troop,'ship');validateSave(state);
 }
});

test('locking an older prebattle river placement restores the shore repertoire before roles are recorded',()=>{
 const state=riverDeployment(),b=state.battle,[guard,archer]=b.sides[0].units;
 assert.equal(deployUnit(b,guard.id,1,3),null);
 assert.equal(deployUnit(b,archer.id,1,2),null);
 // A previously saved swap moved the two positions while keeping their former kits.
 [guard.y,archer.y]=[archer.y,guard.y];
 const resumed=validateSave(JSON.parse(JSON.stringify(state)));
 for(const battle of [b,resumed.battle]){
  assert.equal(lockDeployment(battle),null);
  const [land,ship]=battle.sides[0].units;
  assert.equal(land.deploymentBehavior.guardId,ship.id);
  assert.equal(land.formType,null);assert.equal(ship.formType,'ship');
  assert.deepEqual(land.tactics,learnedTacticIds(land));assert.deepEqual(ship.tactics,learnedTacticIds(ship));
  stepBattle(battle);
 }
 assert.deepEqual(b,resumed.battle);
});
