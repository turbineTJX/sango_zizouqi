import {tacticRecovery,TACTIC_RECOVERY_STEPS,reduceCooldowns,clearSlotCooldown,tacticReadyAt} from '../tactic-tempo.mjs';
import {refreshDays} from '../skill-time.mjs';
import {COMMAND_RESOURCE} from '../engine.mjs';
import test from 'node:test';
import {unitFormationCell} from '../battle-formations.mjs';
import assert from 'node:assert/strict';
import {createScenario} from './helpers/scenarios.mjs';
import {lockDeployment,stepBattle,validateSave} from '../engine.mjs';
import {TACTICS_BOOK,unitTactics} from '../tactics.mjs';
import {tacticPools,LEARNING_TROOPS} from '../tactic-learning.mjs';
import {RULES_VERSION} from '../combat-rules.mjs';

test('ordinary learning pools retain low/high slots and exclusive roles have distinct costs',()=>{
  for(const type of LEARNING_TROOPS){
    const p=tacticPools(type);
    
    for(const id of p.low){assert.equal(TACTICS_BOOK[id].learningTier,'low');assert.ok(TACTICS_BOOK[id].intentCost<=5);}
    for(const id of p.high){assert.equal(TACTICS_BOOK[id].learningTier,'high');assert.ok(TACTICS_BOOK[id].threshold>=TACTICS_BOOK[id].intentCost&&TACTICS_BOOK[id].threshold<=36);}
  }
  assert.equal(TACTICS_BOOK.protect,undefined);
  assert.equal(TACTICS_BOOK.undermine.tempoRole,'持续专属');
  assert.equal(TACTICS_BOOK['unique-person-661'].intentCost,70);
  assert.equal(TACTICS_BOOK.passage,undefined);
});

test('earned casts pay fixed intent, recover between spells, still attack and resume during recovery',()=>{
  const state=createScenario('officer-lab',17,20,['person-661','person-246','person-603','person-404','yu','shao']);
  const b=state.battle;lockDeployment(b);
  const last=new Map(),roles=new Set();let resumed,paid=0,attacksDuringRecovery=0;
  assert.ok(b.sides.flatMap(s=>s.units).every(u=>u.intent===(u.bondEntry?.intent||0)+(unitFormationCell(b,u)?.intent||0)));
  while(!b.result){
    const recovery=new Set(b.sides.flatMap(s=>s.units).filter(u=>u.tacticRecoveryUntil>b.tick+1).map(u=>u.id));
    const oldCounts=new Map(b.sides.flatMap(s=>s.units).map(u=>[u.id,{...u.tacticCasts}]));
    stepBattle(b);if(resumed)stepBattle(resumed.battle);
    for(const u of b.sides.flatMap(s=>s.units))for(const [id,count] of Object.entries(u.tacticCasts))if(count>(oldCounts.get(u.id)?.[id]||0)){
      assert.ok(b.tick>=(last.get(u.id)||0));
      const ready=b.tick+tacticRecovery(TACTICS_BOOK[id]);
      last.set(u.id,ready);
      assert.equal(u.tacticRecoveryUntil,ready,id);
    }
    for(const e of b.effects){
      if(e.intentPayment){const p=e.intentPayment;assert.equal(p.after,p.before-p.cost);paid++;}
      if(recovery.has(e.from)&&e.damage>0&&!e.skill&&!e.ongoing)attacksDuringRecovery++;
    }
    for(const u of b.sides.flatMap(s=>s.units))for(const s of unitTactics(u))if(u.tacticCasts[s.id])roles.add(s.tempoRole);
    if(!resumed&&b.sides[0].units.some(u=>u.tacticRecoveryUntil>b.tick))resumed=validateSave(structuredClone(state));
  }
  assert.ok(paid>0);assert.ok(attacksDuringRecovery>0);
  assert.ok(roles.has('基础铺垫'));assert.ok(roles.has('进阶交锋'));assert.ok(roles.has('交锋战法'));assert.ok(!roles.has('决胜专属'));
  assert.deepEqual(resumed.battle,b);
  const old=structuredClone(state);old.rulesVersion=RULES_VERSION-1;assert.throws(()=>validateSave(old),/重新开始/);
  const invalid=structuredClone(state);invalid.battle.sides[0].units[0].tacticRecoveryUntil=-1;assert.throws(()=>validateSave(invalid),/调息/);
});

test('调息与独立冷却并行，整日减冷却不改写过期时间或调息',()=>{
 assert.equal(COMMAND_RESOURCE.capacity,500*24);
 assert.equal(TACTIC_RECOVERY_STEPS,24);
 for(const id of ['phalanx','regroupRanks','raiseShield','rampart','assist','rally']){
  const s=TACTICS_BOOK[id];assert.equal(tacticRecovery(s),0);assert.equal(s.cooldown,48);assert.match(s.tempoDescription,/免调息/);
 }
 for(const id of ['rush','scatter','silencePlan','wildfire'])assert.equal(tacticRecovery(TACTICS_BOOK[id]),24);
 for(const id of ['phalanx','rally'])assert.equal(TACTICS_BOOK[id].cooldown,48,id);
 for(const id of ['silencePlan','breakout'])assert.equal(TACTICS_BOOK[id].cooldown,72,id);
 const u={skillReady:{phalanx:71,rush:60,rally:10,breakout:95},tacticRecoveryUntil:47};
 reduceCooldowns(u,23,refreshDays(.59));assert.deepEqual(u.skillReady,{phalanx:47,rush:36,rally:10,breakout:71});
 clearSlotCooldown(u,TACTICS_BOOK.phalanx);assert.equal(tacticReadyAt(u,TACTICS_BOOK.phalanx),0);
 reduceCooldowns(u,23,refreshDays(.6));assert.equal(u.skillReady.breakout,23);assert.equal(u.tacticRecoveryUntil,47);
});
