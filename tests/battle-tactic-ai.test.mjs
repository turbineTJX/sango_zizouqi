import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {BOND_ASSIGNMENTS} from '../data/design/bond-assignments.mjs';
import {BUILDING_DESIGNS} from '../data/design/buildings.mjs';
import {buildingCombatState} from '../building-rules.mjs';
import {currentBattle} from './helpers/current-battle.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {deployBattleUnit} from '../battle-deployment.mjs';
import {chooseBattleFormation,prefersGate} from '../battle-formations.mjs';
import {battleReadyTactic,planBattleCouncilsAI,lockDeployment,stepBattle,validateSave} from '../engine.mjs';
import {betterTactic} from '../battle-tactic-ai.mjs';
import {battleUnitSummary,battleTacticAvailability} from '../battle-info.mjs';
import {battleInspectionTacticsMarkup} from '../battle-inspection-view.mjs';
import {TACTICS_BOOK,unitTactics,setStatus,tacticGrid,shieldAmount} from '../tactics.mjs';
import {TACTIC_RECOVERY_STEPS,tacticUsesLeft} from '../tactic-tempo.mjs';
import {TROOPS,unitAttributes} from '../unit-stats.mjs';
import {carriedWeaponTactic} from '../troop-equipment.mjs';
import {hexDistance} from '../hex-grid.mjs';

// The test process has its own catalogue. Remove bonds before creating units.
const bonds={...BOND_ASSIGNMENTS};
before(()=>{for(const key of Object.keys(bonds))BOND_ASSIGNMENTS[key]={};});
after(()=>Object.assign(BOND_ASSIGNMENTS,bonds));
const step=b=>stepBattle(b,{aiSides:[]});
const choose=({b,u})=>battleReadyTactic(b,u);
const wound=(u,hp)=>Object.assign(u,{hp,battleDamage:u.initial-hp});

for(const side of [0,1]){
 test('赵云换局面改用突围、追斩或驰援，同一战法树调换记录次序不影响选择，阵营 '+side,()=>{
  const v=currentBattle('rush','cavalry',{holder:'person-396',side,enemyTypes:['spear','spear']});
  const {b,u,target,rear,ally,state}=v;
  u.skillReady={};u.intent=100;
  Object.assign(rear,{x:5,y:4});
  const expect=id=>{
   const before=JSON.stringify(state);
   assert.equal(choose(v).skill.id,id);
   assert.equal(JSON.stringify(state),before);
   const copy=structuredClone(b),other=copy.sides[side].units[0];
   other.tacticLearning.byTroop.cavalry.order.reverse();other.tactics.reverse();
   assert.equal(battleReadyTactic(copy,other).skill.id,id);
  };
  assert.equal(tacticGrid(u).filter(r=>r.known).length,4);
  expect('breakout');
  wound(target,600);expect('pursuitCut');
  wound(ally,750);Object.assign(ally,{x:6,y:3});expect('assist');
  assert.equal(choose(v).target,ally);
  u.skillReady.assist=20;expect('pursuitCut');u.skillReady.assist=0;
  step(b);assert.deepEqual(u.tacticCasts,{assist:1});assert.ok(shieldAmount(b,ally)>0);
  assert.equal(u.tacticRecoveryUntil,b.tick);assert.equal(choose(v)?.skill.id,'pursuitCut');validateSave(structuredClone(state));
 });
}

test('张辽破阵沿用冲阵的通路规则，无次数时扰后压制战意高的射手',()=>{
 const v=currentBattle('rush','cavalry',{holder:'liao',enemyTypes:['archer','archer']});
 const {u,rear,target,b}=v;
 u.skillReady={};u.intent=100;Object.assign(target,{x:6,y:3});rear.intent=70;
 assert.equal(choose(v).skill.name,'破阵');
 u.tacticCasts.rush=1;
 assert.equal(choose(v).skill.id,'raid');assert.equal(choose(v).target,rear);
 // The normal campaign can put an ambusher on a hidden hex.
 rear.statuses.stealth={until:b.tick+10};
 const hidden=choose(v);assert.equal(hidden.target,target);
 assert.ok(hidden.score<79);
 rear.status='reserve';delete rear.statuses.stealth;
 assert.equal(choose(v).skill.id,hidden.skill.id);assert.equal(choose(v).score,hidden.score);
});

test('周瑜在同一锁区按战意和火势选招，已有蓄势不被下一次判断替换',()=>{
 const v=currentBattle('wildfire','archer',{holder:'person-246',enemyTypes:['archer','archer']});
 const {b,u,ally,target}=v;
 u.skillReady={};u.intent=100;ally.intent=100;Object.assign(target,{x:6,y:3});
 setStatus(b,target,'burn',10,{amount:5,sourceId:u.id});
 assert.equal(choose(v).skill.name,'燎原');
 target.intent=45;assert.equal(choose(v).skill.id,'silencePlan');
 step(b);assert.equal(u.tacticAim.skillId,'silencePlan');assert.equal(choose(v),null);
 assert.deepEqual(u.tacticCasts,{silencePlan:1});
});

test('同分只按门槛和基础编号裁决，支援走位不抢占本次可用战法',()=>{
 const a={skill:TACTICS_BOOK.snipe,score:50},c={skill:TACTICS_BOOK.spearThrust,score:50};
 assert.equal(betterTactic(a,c),a);assert.equal(betterTactic(c,a),a);
 const d={skill:TACTICS_BOOK.scatter,score:50};
 assert.equal(betterTactic(c,d),d);assert.equal(betterTactic(d,c),d);
 assert.equal(betterTactic(a,{...c,approach:true,score:100}),a);
});

function siegeScene({side=0,siege='siege',field=false,enemy='spear',id='person-396',type='cavalry'}={}){
 const entry=(id,type,siege=null)=>({id,type,troops:4000,level:1,retreatAt:null,equipment:{siege,ship:null}});
 const attackers=[entry(id,type,siege),entry('dun','spear')],defenders=[entry('shao',enemy)];
 const state=generateBattle({seed:124,terrain:'land',mapId:'plain-open',shieldPercent:0,gateHp:12000,limit:240,
   battleKind:field?'field':side?'defense':'siege',ownTeam:side?defenders:attackers,enemyTeam:side?attackers:defenders});
 const b=state.battle;
 planBattleCouncilsAI(b,[0,1]);
 const gate=b.siege?.gate,[u,ally]=b.sides[side].units,[e]=b.sides[1-side].units;
 const x=n=>(gate?.x??12)+(side?1:-1)*n;
 // Keep the carrier in the middle without a formation bonus to starting intent.
 if(!field)assert.equal(chooseBattleFormation(b,u.armyId,'line',side),null);
 assert.equal(deployBattleUnit(b,u.id,side?10:3,4,side),null);
 assert.equal(lockDeployment(b),null);
 assert.equal(prefersGate(b,u),!field);
 Object.assign(u,{x:x(5),y:4});Object.assign(ally,{x:x(5),y:0});Object.assign(e,{x:x(1),y:0});
 return {b,u,gate,e,ally,x,state};
}

for(const side of [0,1])test('攻方 '+side+' 进入投石射程不换兵，战意足够才锁门并消耗一次，读档后按原兵种普攻',()=>{
 const v=siegeScene({side,id:'yu',type:'crossbow'}),{b,u,gate,x,state}=v;
 u.x=x(6);
 for(let i=0;i<12&&u.x===x(6);i++)step(b);
 assert.equal(hexDistance(u,gate),5);assert.equal(u.formType,null);assert.equal(u.skillCasts,0);
 assert.equal(u.intent,0);assert.equal(choose(v),null);
 const troop=unitAttributes(u,b),land=[...u.tactics];
 assert.equal(troop.range,4);assert.equal(troop.attackInterval,TROOPS.crossbow.interval);
 u.intent=30;
 const before=JSON.stringify(state);
 assert.equal(choose(v).skill.id,'bombard');assert.equal(choose(v).target,gate);
 assert.match(Object.fromEntries(battleUnitSummary(b,u)).战法,/投石/);
 const panel=battleInspectionTacticsMarkup(b,u);
 assert.match(panel,/兵器 · 投石/);assert.doesNotMatch(panel,/组装/);
 assert.equal(JSON.stringify(state),before);
 step(b);assert.equal(u.formType,null);assert.equal(u.skillCasts,1);
 assert.equal(u.tacticRecoveryUntil,b.tick+TACTIC_RECOVERY_STEPS);
 assert.deepEqual(u.tacticCasts,{bombard:1});assert.equal(u.skillReady.bombard,b.tick+TACTICS_BOOK.bombard.cooldown);
 assert.equal(gate.hp,gate.maxHp);assert.equal(choose(v),null);
 assert.equal(u.tacticAim.targetId,gate.id);assert.deepEqual(u.tactics,land);
 assert.equal(b.effects.find(e=>e.from===u.id).troop,'siege');
 const copy=validateSave(structuredClone(state));
 while(u.tacticAim){
  assert.equal(gate.hp,gate.maxHp);step(b);step(copy.battle);
 }
 assert.ok(b.effects.some(e=>e.from===u.id&&e.troop==='siege'&&e.to===gate.id&&e.damage>0));
 assert.ok(gate.hp<gate.maxHp);assert.equal(u.skillCasts,1);
 let basic;
 for(let i=0;i<16&&!basic;i++){
  step(b);step(copy.battle);
  basic=b.effects.find(e=>e.from===u.id&&!e.skill&&!e.ongoing&&e.damageKind!=='dot'&&e.damage>0);
 }
 assert.equal(basic?.troop,'crossbow');assert.equal(basic.to,gate.id);
 assert.equal(hexDistance(u,gate),troop.range);assert.equal(u.tacticCasts.bombard,1);
 assert.deepEqual(copy.battle,b);validateSave(structuredClone(state));
});

test('冲车一击破门，结算时仍保留本次战法的次数、冷却与公共调息',()=>{
 const v=siegeScene({siege:'ram'}),{b,u,gate,x,state}=v;
 u.x=x(2);u.intent=30;gate.hp=1;
 assert.equal(choose(v)?.skill.id,'ram');
 step(b);
 assert.equal(gate.hp,0);assert.equal(b.result.winner,u.side);
 assert.deepEqual(u.tacticCasts,{ram:1});
 assert.equal(u.skillReady.ram,b.tick+TACTICS_BOOK.ram.cooldown);
 assert.equal(u.tacticRecoveryUntil,b.tick+TACTIC_RECOVERY_STEPS);
 assert.equal(u.formType,null);
 validateSave(structuredClone(state));
});

test('同一攻门位置，投石胜过普通护卫，危急时先驰援。陆战与兵器的次数各自保留',()=>{
 for(const hp of [4000,1000]){
  const v=siegeScene(),{b,u,ally,e,x,state}=v;
  Object.assign(ally,{x:x(4),y:4});wound(ally,hp);Object.assign(e,{x:x(3),y:4});
  u.intent=100;
  const skill=unitTactics(u).find(s=>s.id==='assist');
  if(hp===4000){
   assert.equal(choose(v).skill.id,'bombard');
   assert.match(battleTacticAvailability(b,u,skill).state,/投石/);
   step(b);assert.equal(u.tacticAim.skillId,'bombard');assert.equal(u.tacticCasts.assist,undefined);
   assert.equal(tacticUsesLeft(u,TACTICS_BOOK.rush),1);
  }else{
   assert.equal(choose(v).skill.id,'assist');
   step(b);assert.equal(u.tacticCasts.assist,1);
   assert.equal(tacticUsesLeft(u,skill),0);
   assert.equal(u.tacticRecoveryUntil,b.tick);assert.equal(u.tacticCasts.bombard,undefined);
   step(b);
   assert.equal(u.skillCasts,2);
   assert.deepEqual(u.tacticCasts,{assist:1,bombard:1});
  }
  assert.equal(u.formType,null);validateSave(structuredClone(state));
 }
});

test('四种装备只附加一招，按战法射程检查，普攻仍按原兵种。封技、拦截、撤离均有效',()=>{
 for(const siege of ['siege','tower','ram','heavyRam']){
  const v=siegeScene({siege}),{b,u,x,e}=v;
  const id=carriedWeaponTactic(u),s=TACTICS_BOOK[id];
  assert.deepEqual(unitTactics(u).map(t=>t.id),[...u.tactics,id]);
  for(const t of unitTactics(u))if(t.id!==id)u.tacticCasts[t.id]=t.maxUses;
  u.intent=s.threshold;
  Object.assign(e,{x:x(0),y:0});
  for(const n of [1,2,4,5,6]){
   u.x=x(n);
   const inRange=n>=(s.minRange||1)&&n<=s.range;
   assert.equal(choose(v)?.target===v.gate,inRange,siege+' '+n);
   assert.equal(unitAttributes(u,b).range,1);
  }
  u.x=x(s.range);
  u.intent--;assert.equal(choose(v),null);u.intent++;
  assert.match(Object.fromEntries(battleUnitSummary(b,u)).战法,new RegExp(s.name));
  u.withdrawing=true;assert.equal(choose(v),null);u.withdrawing=false;
  b.sides[0].focus=e.id;b.sides[0].focusUntil=5;assert.notEqual(choose(v)?.target,v.gate);b.sides[0].focusUntil=0;
  Object.assign(e,{x:u.x-1,y:4});assert.notEqual(choose(v)?.target,v.gate);
  Object.assign(e,{x:x(0),y:0});assert.equal(choose(v).skill.id,id);
  setStatus(b,u,'seal',4);assert.equal(choose(v),null);
  step(b);assert.equal(u.formType,null);assert.equal(u.skillCasts,0);
 }
});

test('野战投石锁定真实箭塔，目标在蓄势期间被毁会落空，读档不重新施放',()=>{
 for(const destroyed of [false,true]){
  const v=siegeScene({field:true,id:'yu',type:'crossbow'}),{b,u,e,state}=v;
  Object.assign(e,{x:13,y:0});u.intent=30;
  assert.notEqual(choose(v)?.skill.id,'bombard');
  const tower={id:'facility-arrowTower',name:BUILDING_DESIGNS.arrowTower.name,type:'building',kind:'arrowTower',
   side:1,x:10,y:4,hp:2000,maxHp:2000,...buildingCombatState('arrowTower',2)};
  b.buildings=[tower];assert.equal(choose(v).target,tower);
  step(b);assert.equal(u.formType,null);assert.equal(u.skillCasts,1);
  if(destroyed)tower.hp=0;
  const copy=validateSave(structuredClone(state));
  for(let i=0;i<2;i++){step(b);step(copy.battle);}
  const effect=b.effects.find(e=>e.from===u.id&&e.to===tower.id);
  assert.equal(!!effect?.missed,destroyed);
  assert.equal(effect.damage>0,!destroyed);assert.equal(u.skillCasts,1);
  assert.deepEqual(copy.battle,b);validateSave(structuredClone(state));
 }
});
