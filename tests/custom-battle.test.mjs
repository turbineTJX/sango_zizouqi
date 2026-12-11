import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultCustomBattle,validateCustomBattle} from '../custom-battle.mjs';
import {createScenario} from '../scenarios.mjs';
import {deployUnit,lockDeployment,stepBattle,settleBattle,validateSave} from '../engine.mjs';
import {scenarioDraft} from './helpers/scenarios.mjs';
import {canOccupy} from '../battlefield.mjs';
import {TROOPS} from '../unit-stats.mjs';
import {troopTypes} from '../troop-equipment.mjs';

test('自由对战：所有兵种、双方配置、实际战斗及确定性存档重试',()=>{
  for(const type of troopTypes()){
    const draft=defaultCustomBattle();draft.terrain=type==='ship'?'river':'land';
    draft.ownTeam=[{id:'jia',type,troops:2000,level:8},{id:'cao',type:'spear',troops:2800,level:4}];
    draft.enemyTeam=[{id:'yu',type,troops:1900,level:6}];
    const state=createScenario('custom-battle',123,20,null,draft),b=state.battle;
    for(const [side,key] of [[0,'ownTeam'],[1,'enemyTeam']]){
      assert.equal(b.sides[side].units.length,draft[key].length);
      for(const [i,u] of b.sides[side].units.entries()){
        const entry=draft[key][i];assert.equal(u.id,entry.id);assert.equal(u.type,entry.type);assert.equal(u.initial,entry.troops);assert.equal(u.level,entry.level);assert.ok(canOccupy(b,u,u.x,u.y));
      }
    }
    assert.equal(state.armies[0].advisor,'cao','军师补充主将郭嘉尚未提供的军略');
    assert.deepEqual(createScenario('custom-battle',state.testScenario.seed,20,null,state.testScenario.customBattle).battle,b);
    lockDeployment(b);for(let i=0;i<12;i++)stepBattle(b);
    const resumed=validateSave(JSON.parse(JSON.stringify(state)));
    while(!b.result){stepBattle(b);stepBattle(resumed.battle);}
    assert.deepEqual(resumed.battle,b);
  }
});
test('赵云对沮授的冲阵自然中断后可直接读档并完成相同结算',()=>{
  const draft=scenarioDraft('officer-lab',521207);
  const state=createScenario('custom-battle',draft.seed,null,null,draft);
  const rider=state.battle.sides[0].units.find(u=>u.name==='赵云');
  assert.equal(deployUnit(state.battle,rider.id,4,4),null);
  while(!state.battle.result&&!rider.movementAim)stepBattle(state.battle);
  assert.equal(rider.movementAim.skillId,'rush');
  assert.equal(rider.movementAim.targetId,'ju');
  validateSave(structuredClone(state));

  while(!state.battle.result&&rider.movementAim)stepBattle(state.battle);
  const miss=state.battle.effects.find(e=>e.from===rider.id&&e.missed);
  assert.equal(miss.to,'ju');
  assert.equal(miss.label,'冲阵');
  assert.equal(miss.text,'突进中断');
  assert.equal(miss.damage,0);
  assert.equal(miss.tacticGeometry,undefined);
  const resumed=validateSave(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(resumed,state);

  for(const patch of [{damage:1},{healing:1},{shieldAbsorbed:1},{outcome:[]},{phase:'cast'},
    {to:rider.id},{label:'虎豹突击'},{text:'落空'},{skill:false},{ongoing:true},
    {tacticGeometry:{kind:'line',cells:[{x:miss.x,y:miss.y}]}}]){
    const forged=structuredClone(state);
    Object.assign(forged.battle.effects.find(e=>e.from===rider.id&&e.missed),patch);
    assert.throws(()=>validateSave(forged),/战法落空记录无效/);
  }
  const unspent=structuredClone(state);
  delete unspent.battle.sides[0].units.find(u=>u.id===rider.id).tacticCasts.rush;
  assert.throws(()=>validateSave(unspent),/战法落空记录无效/);
  while(!state.battle.result){stepBattle(state.battle);stepBattle(resumed.battle);}
  assert.deepEqual(resumed.battle,state.battle);
  assert.deepEqual(settleBattle(resumed),settleBattle(state));
});
test('自由对战：无效配置被拒绝',()=>{
  for(const mutate of [d=>d.ownTeam=[],d=>d.enemyTeam=Array(7).fill(d.enemyTeam[0]),d=>d.ownTeam.push({...d.ownTeam[0]}),d=>d.enemyTeam[0].id='unknown',d=>d.ownTeam[0].type='unknown',d=>d.ownTeam[0].troops=99999,d=>d.ownTeam[0].level=0,d=>d.seed=-1,d=>d.ownTeam[0].type='ship']){
    const draft=defaultCustomBattle();mutate(draft);assert.throws(()=>validateCustomBattle(draft));
  }
  const state=createScenario('custom-battle');delete state.testScenario.customBattle;assert.throws(()=>validateSave(state));
});
