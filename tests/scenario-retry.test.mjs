import './helpers/library-statuses.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateBattle} from '../battle-generator.mjs';
import {historicalBattleDraft} from '../historical-battle-library.mjs';
import {deployUnit,lockDeployment,stepBattle,settleBattle,validateSave} from '../engine.mjs';
import {syncCouncilDeployment} from '../battle-council.mjs';
import {appointBattleRoles} from '../battle-appointments.mjs';
import {captureScenarioDeployment,restoreScenarioDeployment} from '../scenario-deployment.mjs';
import {configureReserveEntry} from '../reserve-entry.mjs';
import {setStatus} from '../tactics.mjs';
import {swapCustomBattle} from '../custom-battle.mjs';
import {validateGameSave} from '../game-save-validation.mjs';

function retry(state){
 const next=generateBattle(state.testScenario.customBattle);
 restoreScenarioDeployment(next.battle,state.testScenario.openingDeployment);
 return next;
}
test('a historical same-seed retry preserves a player swap, reserve order and arrival conditions through the result',()=>{
 const s=generateBattle(historicalBattleDraft('chibi')),b=s.battle,own=b.sides[0].units;
 const [first,second]=own.filter(u=>u.status==='active'),reserve=own.find(u=>u.status==='reserve'&&!u.arrivalTick&&u.arrivalConfirmed!==false);
 assert.equal(deployUnit(b,first.id,second.x,second.y),null);
 assert.equal(deployUnit(b,reserve.id,first.x,first.y),null);
 assert.equal(configureReserveEntry(b,first.id,{x:0,y:3}),null);
 syncCouncilDeployment(s);assert.equal(lockDeployment(b),null);
 s.testScenario.openingDeployment=captureScenarioDeployment(b);
 const copy=validateSave(JSON.parse(JSON.stringify(s))),next=retry(copy),c=next.battle;
 assert.equal(c.deploymentLocked,false);assert.equal(c.mapId,b.mapId);assert.equal(c.seed,b.seed);
 assert.equal(lockDeployment(c),null);assert.deepEqual(captureScenarioDeployment(c),s.testScenario.openingDeployment);
 while(!b.result){
  stepBattle(b,{pauseForReinforcements:false});stepBattle(c,{pauseForReinforcements:false});
  assert.deepEqual(c.effects,b.effects,'turn '+b.tick);
 }
 assert.equal(c.tick,b.tick);assert.deepEqual(c.result,b.result);
 const journal=structuredClone(b.logs);settleBattle(s);validateSave(s);
 assert.ok(journal.length>0&&journal.length<=300);assert.deepEqual(s.report.logs,journal);
 const fromReport=retry(validateSave(JSON.parse(JSON.stringify(s))));assert.equal(lockDeployment(fromReport.battle),null);
 assert.deepEqual(captureScenarioDeployment(fromReport.battle),s.testScenario.openingDeployment);
 const old=structuredClone(s);delete old.report.logs;assert.throws(()=>validateSave(old),/战后日志/);
 const invalid=structuredClone(s);invalid.testScenario.openingDeployment[0].units[1].id=invalid.testScenario.openingDeployment[0].units[0].id;
 assert.throws(()=>validateSave(invalid),/布阵记录/);invalid.testScenario.openingDeployment=s.testScenario.openingDeployment;
 invalid.report.logs[0].tick=s.report.tick+1;assert.throws(()=>validateSave(invalid),/战后日志/);
});
test('a retry keeps seven legal starters under the actual battlefield appointment',()=>{
 const unit=id=>({id,type:'spear',troops:3000,level:5});
 const own=['liao','jia','dun','chu','yu','cao','he'],s=generateBattle({seed:6101,terrain:'land',ownTeam:own.map(unit),enemyTeam:[unit('shao')],ownTeamRoles:{leader:'liao',advisor:'jia'}}),b=s.battle;
 assert.equal(appointBattleRoles(b,'a1',{leader:'cao',advisor:'jia'}),null);
 assert.equal(deployUnit(b,'he',0,0),null);
 syncCouncilDeployment(s);assert.equal(lockDeployment(b),null);s.testScenario.openingDeployment=captureScenarioDeployment(b);
 const copy=retry(validateSave(JSON.parse(JSON.stringify(s))));
 assert.equal(copy.battle.sides[0].units.filter(u=>u.status==='active').length,7);
 assert.deepEqual(copy.battle.sides[0].commanders,b.sides[0].commanders);assert.equal(lockDeployment(copy.battle),null);
});
test('the postbattle journal retains visible status changes and withholds an undetected enemy receipt',()=>{
 const entry=id=>({id,type:'spear',level:1,troops:3000});
 const s=generateBattle({seed:321,limit:2,terrain:'land',ownTeam:[entry('dun')],enemyTeam:[entry('shao')]}),b=s.battle;
 lockDeployment(b);const [own,enemy]=b.sides.map(side=>side.units[0]);
 for(const u of [own,enemy]){u.intent=30;setStatus(b,u,'despair',5,{amount:3});}
 setStatus(b,enemy,'stealth',5);
 while(!b.result)stepBattle(b,{aiSides:[]});settleBattle(s);
 assert.ok(enemy.intent<30);const notices=s.report.logs.filter(l=>l.text.includes('丧志 · 战意'));
 assert.ok(notices.some(l=>l.text.includes(own.name)));assert.ok(!notices.some(l=>l.text.includes(enemy.name)));
});

test('a saved reserve entry overlapping the Hefei gate is rejected',()=>{
 const s=generateBattle(swapCustomBattle(historicalBattleDraft('hefei'))),b=s.battle;
 assert.equal(lockDeployment(b),null);
 const unit=b.sides[1].units.find(u=>u.id==='person-610'),entry={x:b.siege.gate.x,y:b.siege.gate.y};
 assert.equal(unit.formation,'back');unit.reserveEntry=entry;s.testScenario.openingDeployment=captureScenarioDeployment(b);
 unit.reserveEntry=null; // Only the saved opening still points at the gate.
 const bytes=JSON.stringify(s);
 assert.throws(()=>validateGameSave(s),/布阵记录/);
 assert.equal(JSON.stringify(s),bytes);
});
