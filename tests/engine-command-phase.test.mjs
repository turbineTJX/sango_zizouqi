import './helpers/library-tactics.mjs';
import {syncFixtureLearning} from './helpers/learn-tactics.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario,SCENARIOS} from './helpers/scenarios.mjs';
import {lockDeployment,stepBattle,validateSave,COMMAND_RESOURCE} from '../engine.mjs';
import {recoverableWounded} from '../tactics.mjs';

test('电脑自然充能后的军略在部队行动结束后下达，与玩家操作处于相同边界',()=>{
 const state=createScenario('field',123),b=state.battle;lockDeployment(b);
 let resumed;
 while(!b.result&&!b.enemyCommand.commandSerial){
  stepBattle(b);if(resumed)stepBattle(resumed.battle);
  if(b.tick===20)resumed=validateSave(structuredClone(syncFixtureLearning(state)));
 }
 assert.ok(b.enemyCommand.commandSerial>0,'无需注入军略资源');
 assert.ok(b.logs.some(l=>l.tick===b.enemyCommand.lastCommand.tick&&l.text.includes('军略')),'军略记录在本步末产生');
 assert.equal(b.logs[0].tick,b.enemyCommand.lastCommand.tick);
 assert.deepEqual(resumed.battle,b);
 while(!b.result){stepBattle(b);stepBattle(resumed.battle);}
 assert.deepEqual(resumed.battle,b);
});

test('最后一队守军溃败后立即结算，不再发动义勇援军',()=>{
 const unit=id=>({id,type:'spear',troops:3000,level:5,retreatAt:null});
 const state=createScenario('custom-battle',2,0,null,{seed:2,terrain:'land',battleKind:'siege',gateHp:60000,
  ownTeam:[unit('person-636'),unit('yu')],enemyTeam:[unit('jin')]});
 const b=state.battle,[liu,ally]=b.sides[0].units,defender=b.sides[1].units[0];
 assert.equal(lockDeployment(b),null);
 Object.assign(defender,{hp:0,battleDamage:defender.initial,status:'defeated'});
 Object.assign(ally,{x:3,y:3,hp:2400,battleDamage:600});
 Object.assign(liu,{x:4,y:3,intent:100});
 assert.ok(recoverableWounded(ally)>0);
 const resumed=validateSave(structuredClone(state));
 stepBattle(b);stepBattle(resumed.battle);
 assert.deepEqual(b.result,{winner:0,reason:'击溃'});
 assert.ok(!liu.tacticCasts['unique-person-636']);
 assert.ok(!ally.statuses.regrowth);assert.equal(b.siege.gate.hp,60000);
 assert.deepEqual(resumed.battle,b);validateSave(state);
});

test('本步已结算战果时不再追加电脑军略，即使自然充能恰好蓄满',t=>{
  // A shorter authored deadline, with the same actual combat and gauge income.
 const probe=createScenario('field',123).battle;lockDeployment(probe);while(!probe.result&&!probe.enemyCommand.commandSerial)stepBattle(probe);assert.ok(probe.enemyCommand.commandSerial);const deadline=probe.tick;
 const fixture={...SCENARIOS.find(s=>s.id==='field'),id:'engine-order-deadline',limit:deadline};
 SCENARIOS.push(fixture);t.after(()=>SCENARIOS.splice(SCENARIOS.indexOf(fixture),1));
 const state=createScenario(fixture.id,123),b=state.battle;lockDeployment(b);
 while(b.tick<deadline-1){stepBattle(b);assert.equal(b.enemyCommand.commandSerial,0);}
 const resumed=validateSave(structuredClone(syncFixtureLearning(state)));
 stepBattle(b);stepBattle(resumed.battle);
 assert.ok(b.result);assert.equal(b.enemyCommand.commandProgress,COMMAND_RESOURCE.capacity);
 assert.equal(b.enemyCommand.commandSerial,0);assert.equal(b.enemyCommand.lastCommand,null);
 assert.deepEqual(resumed.battle,b);
 const settled=structuredClone(b);stepBattle(b);assert.deepEqual(b,settled);
});
