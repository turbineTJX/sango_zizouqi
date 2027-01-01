import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from './helpers/scenarios.mjs';
import {lockDeployment,stepBattle,validateSave} from '../engine.mjs';
import {deployBattleUnit} from '../battle-deployment.mjs';
import {TACTICS_BOOK,readyTactic} from '../tactics.mjs';
import {tacticUsesLeft} from '../tactic-tempo.mjs';
import {currentBattle} from './helpers/current-battle.mjs';
import {TROOP_INTENT} from '../combat-rules.mjs';

test('一次骑兵普攻攒够冲阵战意，启动只用次数，不扣战意',()=>{
 for(const side of [0,1]){
  const {b,u,rear}=currentBattle('rush','cavalry',{side,enemyTypes:['archer','archer']});
  const gain=TROOP_INTENT.cavalry.attack;
  assert.equal(TACTICS_BOOK.rush.threshold,gain);
  u.skillReady.rush=0;
  u.intent=gain-1;
  assert.equal(readyTactic(b,u,1),null);
  u.intent=0;u.cooldown=0;
  stepBattle(b,{aiSides:[]});
  assert.equal(u.intent,gain);
  assert.equal(u.tacticCasts.rush,undefined);
  stepBattle(b,{aiSides:[]});
  assert.equal(u.movementAim?.targetId,rear.id);
  assert.equal(u.intent,gain);
  assert.equal(tacticUsesLeft(u,TACTICS_BOOK.rush),0);
  while(u.movementAim&&b.tick<15)stepBattle(b,{aiSides:[]});
  assert.ok(b.effects.some(e=>e.from===u.id&&e.to===rear.id&&(e.baseName||e.label)===TACTICS_BOOK.rush.name&&e.damage>0));
  assert.equal(u.tacticCasts.rush,1);
 }
});

test('横扫按设计表倍率逐目标结算，蓄势时不提前造成伤害',()=>{
 const skill=TACTICS_BOOK.cleave,scale=skill.scale;
 function damage(factor){
  const {b,u,target,rear}=currentBattle('cleave','halberd',{enemyTypes:['spear','spear']});
  Object.assign(rear,{x:5,y:4});
  skill.scale=factor;
  u.skillReady.cleave=0;u.intent=skill.threshold;
  stepBattle(b,{aiSides:[]});
  assert.ok(u.tacticAim);
  assert.equal(target.hp,target.initial);
  assert.equal(rear.hp,rear.initial);
  stepBattle(b,{aiSides:[]});
  return [target,rear].map(t=>t.initial-t.hp);
 }
 try{
  const normal=damage(scale),half=damage(scale/2);
  for(const [i,n] of normal.entries()){
   assert.ok(n>0);
   assert.ok(Math.abs(n-2*half[i])<=1);
  }
 }finally{skill.scale=scale;}
});

function play(other,x,y){
  const state=createScenario('officer-lab',17,20,['person-661','person-246','person-267','person-99',other,'shao']),b=state.battle;
  const [lu,zhou,qiao]=b.sides[0].units;
  assert.equal(deployBattleUnit(b,lu.id,x,y),null);
  assert.equal(lockDeployment(b),null);
  assert.equal(qiao.deploymentBehavior.intentId,zhou.id);
  assert.ok(qiao.tactics.includes('rally'));assert.ok(zhou.tactics.includes('wildfire'));
  assert.ok(b.sides[0].units.every(u=>u.intent===3));
  let support,fire,hit,charge,chargeHit,chargeMiss,finisher,copy;
  while(!b.result){
   stepBattle(b);
   if(copy)stepBattle(copy.battle);
   if(!support&&b.effects.some(e=>e.from===qiao.id&&e.to===zhou.id&&(e.baseName||e.label)===TACTICS_BOOK.rally.name&&e.intentRestored>0)){
    support=b.tick;
   }
   if(zhou.tacticCasts.wildfire)fire??=b.tick;
   if(!copy&&(support||fire))copy=validateSave(structuredClone(state));
   if(b.effects.some(e=>e.from===zhou.id&&(e.baseName||e.label)===TACTICS_BOOK.wildfire.name&&e.damage>0))hit??=b.tick;
   if(lu.tacticCasts.rush)charge??=b.tick;
   if(b.effects.some(e=>e.from===lu.id&&(e.baseName||e.label)===TACTICS_BOOK.rush.name&&e.damage>0))chargeHit??=b.tick;
   if(b.effects.some(e=>e.from===lu.id&&(e.baseName||e.label)===TACTICS_BOOK.rush.name&&e.missed))chargeMiss??=b.tick;
   if(lu.tacticCasts.breakout)finisher??=b.tick;
  }
  assert.ok(fire);if(hit)assert.ok(fire<hit);
  assert.equal(zhou.tacticCasts.wildfire,1);
  assert.deepEqual(copy.battle,b);
  return {support,fire,hit,charge,chargeHit,chargeMiss,finisher};
}

test('音律入场后小乔振军接周瑜燎原，吕布先冲阵后横冲',()=>{
 const line=play('dun',2,1);
 assert.ok(line.support<line.fire);
 assert.ok(line.fire<line.hit&&line.charge<line.chargeHit&&line.chargeHit<line.finisher);
});
test('荀攸同队时只挪吕布，区分冲阵命中、未发动与落空',()=>{
 const rear=play('yu',3,7),flank=play('yu',1,7),forward=play('yu',3,2),wing=play('yu',2,6);
 assert.equal(rear.support,undefined);
 assert.ok(rear.charge<rear.chargeHit&&rear.fire<rear.hit);
 assert.ok(flank.charge<flank.chargeMiss&&flank.chargeMiss<flank.fire);
 assert.equal(flank.hit,undefined);
 assert.ok(wing.fire<wing.hit);
 assert.equal(flank.chargeHit,undefined);
 assert.ok(forward.fire<forward.support&&wing.support<wing.fire);
 assert.equal(forward.charge,undefined);
 assert.ok(forward.finisher<wing.finisher&&wing.finisher<wing.charge);
 assert.ok(wing.charge<wing.chargeMiss);assert.equal(wing.chargeHit,undefined);
});
