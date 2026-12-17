import './helpers/library-orders.mjs';
import {frontlineCapacity,validFrontline} from '../army-trait-rules.mjs';
import {appointTestCommanders} from './helpers/commanders.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIOS, createScenario, scenarioDraft } from './helpers/scenarios.mjs';
import { generateBattle } from '../battle-generator.mjs';
import { startBattle, activeUnits, stepBattle, settleBattle, validateSave, issueCommand, deployUnit, resetDeployment, lockDeployment } from '../engine.mjs';
import { shieldAmount, absorbShield, openCell, routeTo } from '../tactics.mjs';
import { blockedTerrain } from '../battlefield.mjs';

for (const config of SCENARIOS) {
  test(`${config.id}: complete battle, reserves, save recovery and settlement`, () => {
    const state = createScenario(config.id);
    assert.equal(state.battle.sides[0].units.length, config.own??state.testScenario.customBattle.ownTeam.length);
    assert.equal(state.battle.sides[1].units.length, config.enemy??state.testScenario.customBattle.enemyTeam.length);
    validateSave(structuredClone(state));
    for (let i=0;i<20;i++) stepBattle(state.battle);
    const resumed = validateSave(structuredClone(state));
    while (!state.battle.result) {
      stepBattle(state.battle); stepBattle(resumed.battle);
      for (const side of [0,1]) assert.ok(validFrontline(state.battle,side));
      const live = state.battle.sides.flatMap(s=>s.units).filter(u=>u.status==='active');
      assert.equal(new Set(live.map(u=>`${u.x},${u.y}`)).size, live.length);
      for (const u of live) assert.ok((u.arrivalTick || 0) <= state.battle.tick);
      for (const u of live) assert.ok(!blockedTerrain(state.battle,u.x,u.y));
      validateSave(structuredClone(state));
    }
    assert.deepEqual(state.battle,resumed.battle);
    assert.ok(state.battle.tick <= config.limit);
    const report = settleBattle(state);
    for (const s of report.stats) assert.equal(s.initial,s.remaining+s.wounded+s.killed);
    validateSave(structuredClone(state));
    assert.equal(settleBattle(state),null);
  });
}

test('unarrived waves prevent early victory, arrive on schedule and obey blockade', () => {
  const state = createScenario('reinforcements'),original=state.battle;
  appointTestCommanders(state,'person-264','jia');state.pending={...original.context};state.battle=null;startBattle(state);
  const b=state.battle;b.maxTicks=original.maxTicks;
  for(const u of b.sides[1].units){const prior=original.sides[1].units.find(x=>x.id===u.id);u.wave=prior.wave;u.arrivalTick=prior.arrivalTick;u.status=prior.status;u.x=prior.x;u.y=prior.y;}
  lockDeployment(b);
  for (const u of activeUnits(b,1)) { u.hp=0; u.battleDamage=u.initial; u.status='defeated'; }
  for (let i=0;i<24;i++) stepBattle(b);
  assert.equal(b.result,null); assert.equal(activeUnits(b,1).length,0);
  b.commandProgress=12000;
  assert.equal(issueCommand(b,'blockade'),null);
  stepBattle(b);
  assert.equal(activeUnits(b,1).length,0);
  while (b.tick < b.sides[1].blockadeUntil) stepBattle(b);
  assert.equal(b.sides[1].units.filter(u=>u.wave===1&&u.status!=='reserve').length,2);
  assert.ok(activeUnits(b,1).every(u=>u.wave===1));
  assert.equal(b.sides[1].units.filter(u=>u.wave===2&&u.status==='reserve').length,1);
});

test('sieges add an independent gate and shields only to defending starters', () => {
  for (const id of ['siege','defense']) {
    const state=createScenario(id,1,30), b=state.battle, gate=b.siege.gate;
    assert.equal(activeUnits(b,gate.side).length,Math.min(frontlineCapacity(b,gate.side),b.sides[gate.side].units.length));
    assert.equal(gate.side===0 ? gate.x<7 : gate.x>=7,true);
    assert.equal(openCell(b,gate.x,gate.y),false);
    for (const side of [0,1]) for (const u of b.sides[side].units)
      assert.equal(shieldAmount(b,u),side===gate.side&&u.status==='active'?Math.round(u.initial*.3):0);
    const reserves=b.sides[gate.side].units.filter(u=>u.status==='reserve');
    const starter=activeUnits(b,gate.side)[0];
    absorbShield(b,starter,starter.initial*.3);
    assert.equal(shieldAmount(b,starter),0);
    lockDeployment(b);
    starter.hp=0;starter.battleDamage=starter.initial;starter.status='defeated';
    b.tick=Math.max(b.tick,Math.min(...reserves.map(u=>u.arrivalTick||0)));
    stepBattle(b);
    const entered=reserves.filter(u=>u.status==='active');
    assert.ok(entered.length>0);for(const reserve of entered)assert.equal(shieldAmount(b,reserve),0);
    validateSave(structuredClone(state));
  }
});

test('gate takes ordinary attacks and its destruction ends battle immediately with defenders remaining', () => {
  const state = generateBattle({...scenarioDraft('siege'), gateHp: 1, waves: [{tick: 210, count: 4}]});
  const b = state.battle, gate = b.siege.gate;
  assert.equal(lockDeployment(b), null);
  validateSave(structuredClone(state));
  assert.equal(gate.hp, 1);
  for (let i = 0; i < b.maxTicks && gate.hp > 0 && !b.result; i++) stepBattle(b);

  assert.equal(gate.hp, 0);
  assert.ok(b.effects.some(e => e.side === 0 && e.to === gate.id && e.skill === false && e.damage === 1));
  assert.deepEqual(b.result, {winner: 0, reason: '城门失守'});
  assert.equal(b.sides[1].units.filter(u => u.hp > 0).length, 4);
  validateSave(structuredClone(state));
  const before = JSON.stringify(b);
  stepBattle(b);
  assert.equal(JSON.stringify(b), before);

  const report = settleBattle(state), defenders = report.stats[1];
  assert.equal(report.gate.remaining, 0);
  assert.equal(defenders.initial, 10 * 1800);
  assert.equal(defenders.remaining + defenders.wounded + defenders.killed, defenders.initial);
  validateSave(structuredClone(state));
});

test('last defender falling ends the siege even with an intact gate; no manual focus or gate deployment', () => {
  const state=createScenario('siege'),b=state.battle;
  lockDeployment(b);
  b.commandProgress=12000;assert.match(issueCommand(b,'focus','siege-gate'),/仅保留全军撤退/);
  for (const u of b.sides[1].units) {u.hp=0;u.battleDamage=u.initial;u.status='defeated';}
  stepBattle(b);assert.deepEqual(b.result,{winner:0,reason:'击溃'});
  assert.equal(b.siege.gate.hp,b.siege.gate.maxHp);
  const defense=createScenario('defense').battle,g=defense.siege.gate;
  assert.ok(deployUnit(defense,defense.sides[0].units[0].id,g.x,g.y));
  assert.equal(resetDeployment(defense),null);
  assert.ok(activeUnits(defense,0).every(u=>u.x!==g.x||u.y!==g.y));
  assert.equal(blockedTerrain(defense,g.x,g.y-1),false);
  const probe={x:g.x-1,y:g.y};
  assert.ok(routeTo(defense,probe,{x:g.x+2,y:g.y},8)?.every(p=>p.x!==g.x||p.y!==g.y));
});

test('siege retreat loses, the deadline favors defenders, malformed gates are rejected', () => {
  const state=createScenario('defense'),b=state.battle;
  lockDeployment(b);assert.equal(issueCommand(b,'retreat'),null);
  while(!b.result)stepBattle(b);
  assert.equal(b.result.winner,1);assert.equal(b.result.reason,'撤退');
  const daylight=createScenario('siege').battle;daylight.tick=daylight.maxTicks-1;
  for(const u of daylight.sides.flatMap(s=>s.units)){u.cooldown=999;u.intent=0;}
  stepBattle(daylight);assert.deepEqual(daylight.result,{winner:1,reason:'坚守成功'});
  for(const mutate of [s=>s.battle.siege.gate.hp=-1,s=>s.battle.siege.gate.x=7,s=>s.testScenario.shieldPercent=101]){
    const s=createScenario('siege');mutate(s);assert.throws(()=>validateSave(s));
  }
});

test('fixture and seed validation rejects malformed test state', () => {
  assert.throws(()=>createScenario('missing'));
  for (const seed of [-1,1.5,NaN,2**32]) assert.throws(()=>createScenario('field',seed));
  for (const mutate of [
    s=>{s.testScenario.id='missing';},
    s=>{s.battle.maxTicks=99999;},
    s=>{s.battle.sides[1].units[6].arrivalTick=-1;},
    s=>{delete s.testScenario;},
  ]) {
    const s=createScenario('reinforcements'); mutate(s); assert.throws(()=>validateSave(s));
  }
});
