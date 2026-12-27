import './helpers/library-tactics.mjs';
import {syncFixtureLearning} from './helpers/learn-tactics.mjs';
import {learnFixtureTactics} from './helpers/learn-tactics.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from './helpers/scenarios.mjs';
import {stepBattle,lockDeployment,validateSave} from '../engine.mjs';
import {setStatus,shieldAmount,unitTactics} from '../tactics.mjs';
import {primeTactic} from './helpers/prime-tactic.mjs';
import {outcomeLines,snapshotTactic,tacticOutcome} from '../tactic-outcomes.mjs';
import {tacticHighlights} from '../battle-presentation.mjs';

function scene(type='crossbow',id='person-186'){
  const entry=(id,type)=>({id,type,troops:3000,level:1,retreatAt:null});
  const state=createScenario('custom-battle',71,20,null,{seed:71,terrain:'land',ownTeam:[entry(id,type)],enemyTeam:[entry('shao','spear')]});
  const b=state.battle;lockDeployment(b);const a=b.sides[0].units[0],d=b.sides[1].units[0];
  for(const u of [a,d]){u.cooldown=999;u.intent=0;u.skillReady=Object.fromEntries(unitTactics(u).map(t=>[t.id,999]));setStatus(b,u,'root',999);}
  Object.assign(a,{x:4,y:3});Object.assign(d,{x:type==='crossbow'?6:5,y:3});return {state,b,a,d};
}
test('multi-hit results equal actual casualties and shield absorption, with no double counting',()=>{
  const {b,a,d}=scene();setStatus(b,d,'shield',10,{amount:40,source:'test'});
  const hp=d.hp;primeTactic(a,'repeat');stepBattle(b);
  const events=b.effects.filter(e=>e.from===a.id&&!e.ongoing),rows=events.find(e=>e.outcome).outcome;
  const target=rows.find(t=>t.id===d.id);
  assert.equal(target.damage,hp-d.hp);assert.equal(target.absorbed,40);
  assert.equal(events.filter(e=>e.outcome).length,1);
  assert.match(outcomeLines(events).join(' '),/实际损兵 .*护盾吸收 40/);
});
test('remaining shield after a hit is not misreported as a newly granted shield',()=>{
  const {b,a,d}=scene();setStatus(b,d,'shield',10,{amount:2000,source:'test'});
  primeTactic(a,'repeat');stepBattle(b);
  const target=b.effects.find(e=>e.outcome).outcome.find(t=>t.id===d.id);
  assert.equal(target.damage,0);assert.ok(target.absorbed>0);assert.ok(shieldAmount(b,d)>0);
  assert.ok(!target.changes.some(s=>s.startsWith('护盾 ')));
});
test('mixed damage and control report actual duration; resisted control is not claimed',()=>{
  for(const protectedTarget of [false,true]){
    const {b,a,d}=scene('halberd','person-433');
    if(protectedTarget)setStatus(b,d,'resolve',20);
    primeTactic(a,'unique-person-433');const hp=d.hp;stepBattle(b);while(a.tacticAim)stepBattle(b);
    const target=b.effects.find(e=>e.outcome).outcome.find(t=>t.id===d.id);
    assert.equal(target.damage,hp-d.hp);
    const roll=b.effects.find(e=>e.resolution?.effect==='confuse').resolution;
    assert.equal(target.changes.some(t=>t.startsWith('混乱（')),roll.success);
    if(protectedTarget)assert.ok(target.changes.some(t=>t.startsWith('混乱免疫')));
    if(roll.success)assert.ok(target.changes.some(t=>t.includes(`（${d.statuses.confuse.until-b.tick-1}回合）`)));
    else if(!protectedTarget)assert.ok(target.changes.some(t=>t.startsWith('混乱未成功')));
  }
});
test('intent details stay per target and only pair a drain with a differing net change',()=>{
  const {b,a,d}=scene();
  for(const [net,drain,text] of [[-7,9,'战意净减 7（战法扣减 9）'],[1,2,'战意净增 1（战法扣减 2）'],[0,2,'战意不变（战法扣减 2）'],[-9,9,'扣减战意 9'],[2,0,'战意 +2']]){
    d.intent=40;const before=snapshotTactic(b);d.intent+=net;
    const events=[{from:a.id,to:d.id,intentDrained:drain}];
    events[0].outcome=tacticOutcome(b,a,before,events);
    assert.deepEqual(outcomeLines(events),[d.name+'：'+text]);
    assert.deepEqual(outcomeLines(events,true),outcomeLines(events));
    assert.equal(tacticHighlights(events)[0].detail,text.split('（')[0]);
  }
});
test('healing results use wounded budget and show actual shield separately',()=>{
  const {b,a}=scene('spear','person-636');a.hp-=400;a.battleDamage=400;
  primeTactic(a,'unique-person-636');const hp=a.hp;stepBattle(b);
  const target=b.effects.find(e=>e.outcome).outcome.find(t=>t.id===a.id);
  assert.equal(target.healing,a.hp-hp);assert.equal(target.healing,0);assert.ok(a.statuses.regrowth);
  assert.ok(target.changes.some(t=>t.startsWith(`护盾 ${shieldAmount(b,a)}`)));
  assert.equal(target.damage,0);
});
test('current save preserves result records and deterministic continuation; malformed results are rejected',()=>{
  const state=createScenario('field',19),b=state.battle;lockDeployment(b);
  while(!b.effects.some(e=>e.outcome)&&!b.result)stepBattle(b);
  assert.ok(b.effects.some(e=>e.outcome));
  const resumed=validateSave(structuredClone(syncFixtureLearning(state)));
  const bad=structuredClone(state);bad.battle.effects.find(e=>e.outcome).outcome[0].damage=-1;
  assert.throws(()=>validateSave(bad),/战法结算/);
  while(!b.result){stepBattle(b);stepBattle(resumed.battle);}
  assert.deepEqual(resumed.battle,b);
});
