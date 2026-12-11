import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from './helpers/scenarios.mjs';
import {lockDeployment,stepBattle,validateSave} from '../engine.mjs';
import {deployBattleUnit} from '../battle-deployment.mjs';
import {TACTICS_BOOK,SPECIAL_TACTICS} from '../tactics.mjs';

test('natural cheap setups precede 100-intent finishers, with the forward archer receiving rally on either deployment',()=>{
 const luBu='person-661',zhouYu='person-246',luXun='person-603',guanYu='person-99';
 for(const front of [zhouYu,luXun]){
  const state=createScenario('officer-lab',17,20,[luBu,zhouYu,luXun,guanYu,'yu','shao']),b=state.battle;
  const unit=id=>b.sides[0].units.find(u=>u.id===id);
  const back=front===zhouYu?luXun:zhouYu;
  if(front===luXun)assert.equal(deployBattleUnit(b,luXun,unit(zhouYu).x,unit(zhouYu).y),null);
  assert.equal(lockDeployment(b),null);
  assert.equal(unit(back).deploymentBehavior.intentId,front);
  assert.ok(b.sides.flatMap(s=>s.units).every(u=>u.intent===(u.bondEntry?.intent||0)));

  const firstCast=new Map();
  let firstSupport=null,saved=null;
  while(!b.result){
   stepBattle(b);
   if(saved)stepBattle(saved.battle);
   for(const u of b.sides[0].units)for(const [skill,uses] of Object.entries(u.tacticCasts)){
    const key=u.id+':'+skill;
    if(uses&&!firstCast.has(key))firstCast.set(key,b.tick);
   }
   if(firstSupport===null&&b.effects.some(e=>e.from===back&&e.to===front&&e.intentRestored>0)){
    firstSupport=b.tick;saved=validateSave(structuredClone(state));
   }
  }
  for(const id of [luBu,front,guanYu]){
   const finisher=SPECIAL_TACTICS[id],tick=firstCast.get(id+':'+finisher);
   assert.equal(TACTICS_BOOK[finisher].threshold,100);
   assert.ok(tick,`${unit(id).name} used its 100-intent tactic`);
   assert.ok(unit(id).tactics.some(s=>TACTICS_BOOK[s].threshold<=35&&firstCast.get(id+':'+s)<tick));
  }
  assert.ok(firstSupport!==null&&firstSupport<firstCast.get(front+':'+SPECIAL_TACTICS[front]));
  assert.deepEqual(saved.battle,b);
 }
});
