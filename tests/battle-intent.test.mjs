import test from 'node:test';
import assert from 'node:assert/strict';
import {lockDeployment,stepBattle,validateSave,issueCommand,planBattleCouncilsAI} from '../engine.mjs';
import {captureScenarioDeployment,restoreScenarioDeployment} from '../scenario-deployment.mjs';
import {deployedAtGate} from '../formation-behavior.mjs';
import {generateBattle} from '../battle-generator.mjs';

for(const kind of ['siege','defense'])test(kind+' 军议和原局重试按器械位置开战，续战不依赖全军意图',()=>{
  const entry=(id,type,siege=null)=>({id,type,troops:4000,level:8,equipment:{siege,ship:null}});
  const attackers=[entry('yu','crossbow','siege'),entry('dun','halberd')],defenders=[entry('shao','archer')];
  const side=kind==='siege'?0:1;
  const draft={battleKind:kind,seed:124,mapId:'plain-open',terrain:'land',gateHp:12000,ownTeam:side?defenders:attackers,enemyTeam:side?attackers:defenders};
  const state=generateBattle(draft),b=state.battle;
  planBattleCouncilsAI(b,[0,1]);
  const plan=captureScenarioDeployment(b);
  assert.ok(plan.every(s=>!Object.hasOwn(s,'intent')));
  const replay=generateBattle(draft).battle;
  restoreScenarioDeployment(replay,plan);
  for(const battle of [b,replay]){
    assert.equal(lockDeployment(battle),null);
    assert.ok(battle.sides.every(s=>!Object.hasOwn(s,'battleIntent')));
    assert.ok(deployedAtGate(battle,battle.sides[side].units.find(u=>u.id==='yu')));
    assert.ok(deployedAtGate(battle,battle.sides[1-side].units[0]));
  }
  const copy=validateSave(structuredClone(state));
  stepBattle(b);stepBattle(copy.battle);
  assert.deepEqual(copy.battle,b);
  assert.equal(issueCommand(b,'retreat'),null);
});
