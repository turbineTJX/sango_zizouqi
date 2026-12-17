import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {BOND_ASSIGNMENTS} from '../data/design/bond-assignments.mjs';
import {BUILDING_DESIGNS} from '../data/design/buildings.mjs';
import {buildingCombatState} from '../building-rules.mjs';
import {currentBattle} from './helpers/current-battle.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {deployBattleUnit} from '../battle-deployment.mjs';
import {battleReadyTactic,planBattleCouncilsAI,lockDeployment,stepBattle,validateSave} from '../engine.mjs';
import {ASSEMBLY,betterTactic} from '../battle-tactic-ai.mjs';
import {battleUnitSummary,battleTacticAvailability} from '../battle-info.mjs';
import {battleInspectionTacticsMarkup} from '../battle-inspection-view.mjs';
import {TACTICS_BOOK,unitTactics,setStatus,tacticGrid,shieldAmount} from '../tactics.mjs';
import {TACTIC_RECOVERY_STEPS,tacticUsesLeft} from '../tactic-tempo.mjs';
import {TROOPS} from '../unit-stats.mjs';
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
  assert.equal(choose(v),null);validateSave(structuredClone(state));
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
 assert.equal(deployBattleUnit(b,u.id,side?10:3,4,side),null);
 assert.equal(lockDeployment(b),null);
 Object.assign(u,{x:x(5),y:4});Object.assign(ally,{x:x(5),y:0});Object.assign(e,{x:x(1),y:0});
 return {b,u,gate,e,ally,x,state};
}

for(const side of [0,1])test('攻方 '+side+' 走到射程内，下次行动才组装，战报、调息与读档一致',()=>{
 const v=siegeScene({side}),{b,u,gate,x,state}=v;
 u.x=x(6);
 for(let i=0;i<10&&u.x===x(6);i++)step(b);
 assert.equal(hexDistance(u,gate),5);assert.equal(u.formType,null);assert.equal(u.skillCasts,0);
 assert.equal(u.intent,0);
 const before=JSON.stringify(state);
 assert.equal(choose(v).skill,ASSEMBLY);
 assert.match(Object.fromEntries(battleUnitSummary(b,u)).战法,/组装/);
 assert.match(battleInspectionTacticsMarkup(b,u),/待组装/);
 assert.equal(JSON.stringify(state),before);
 step(b);assert.equal(u.formType,'siege');assert.equal(u.skillCasts,1);
 assert.equal(u.formReadyTick,b.tick+Math.ceil(TROOPS[u.type].interval));
 assert.equal(u.tacticRecoveryUntil,b.tick+TACTIC_RECOVERY_STEPS);
 assert.deepEqual(u.tacticCasts,{});assert.deepEqual(u.skillReady,{});
 assert.equal(gate.hp,gate.maxHp);assert.equal(choose(v),null);
 const actions=b.effects.filter(e=>e.from===u.id);
 assert.equal(actions.length,1);assert.equal(actions[0].label,'组装');
 assert.deepEqual(actions[0].intentPayment,{before:0,cost:0,after:0});
 assert.equal(b.comboWindows.length,0);
 const copy=validateSave(structuredClone(state));
 while(b.tick<u.formReadyTick){
  assert.equal(gate.hp,gate.maxHp);step(b);step(copy.battle);
 }
 assert.ok(gate.hp<gate.maxHp);assert.equal(u.skillCasts,1);
 assert.equal(b.logs.filter(e=>e.kind==='tactic'&&e.text.includes('组装投石车')).length,1);
 assert.deepEqual(copy.battle,b);validateSave(structuredClone(state));
});

test('同一攻门位置，组装胜过一般护卫，危急时先驰援，换形后同格次数不刷新',()=>{
 for(const hp of [4000,1000]){
  const v=siegeScene(),{b,u,ally,e,x,state}=v;
  Object.assign(ally,{x:x(4),y:4});wound(ally,hp);Object.assign(e,{x:x(3),y:4});
  u.intent=100;
  const skill=unitTactics(u).find(s=>s.id==='assist');
  if(hp===4000){
   assert.equal(choose(v).skill,ASSEMBLY);
   assert.match(battleTacticAvailability(b,u,skill).state,/组装/);
   step(b);assert.equal(u.formType,'siege');assert.equal(u.tacticCasts.assist,undefined);
  }else{
   assert.equal(choose(v).skill.id,'assist');
   step(b);assert.equal(u.formType,null);assert.equal(u.tacticCasts.assist,1);
   assert.equal(tacticUsesLeft(u,skill),0);
   const until=u.tacticRecoveryUntil;
   while(b.tick<until){assert.equal(u.formType,null);step(b);}
   assert.equal(u.formType,'siege');assert.equal(u.skillCasts,2);
   assert.equal(tacticUsesLeft(u,TACTICS_BOOK.rampart),0);
   assert.deepEqual(u.tacticCasts,{assist:1});
  }
  validateSave(structuredClone(state));
 }
});

test('组装遵守器械基础射程，战法用尽仍可组装，封技、拦截、集火、撤离均不能绕开',()=>{
 for(const siege of ['siege','tower','ram','heavyRam']){
  const v=siegeScene({siege}),{b,u,x,e}=v;
  for(const s of unitTactics(u))u.tacticCasts[s.id]=s.maxUses;
  for(const n of [1,2,4,5,6]){
   u.x=x(n);
   const inRange=n>=Math.max(1,TROOPS[siege].minRange)&&n<=TROOPS[siege].range;
   assert.equal(choose(v)?.skill===ASSEMBLY,inRange,siege+' '+n);
  }
  u.x=x(TROOPS[siege].range);
  assert.match(Object.fromEntries(battleUnitSummary(b,u)).战法,/组装/);
  u.withdrawing=true;assert.equal(choose(v),null);u.withdrawing=false;
  b.sides[0].focus=e.id;b.sides[0].focusUntil=5;assert.equal(choose(v),null);b.sides[0].focusUntil=0;
  Object.assign(e,{x:u.x-1,y:4});assert.equal(choose(v),null);
  Object.assign(e,{x:x(1),y:0});assert.equal(choose(v).skill,ASSEMBLY);
  setStatus(b,u,'seal',4);assert.equal(choose(v),null);
  step(b);assert.equal(u.formType,null);assert.equal(u.skillCasts,0);
 }
});

test('野战能针对真实箭塔组装，不能凭空组装或在准备中重复发动',()=>{
 const v=siegeScene({field:true,id:'yu',type:'crossbow'}),{b,u,state}=v;
 assert.equal(choose(v),null);
 const tower={id:'facility-arrowTower',name:BUILDING_DESIGNS.arrowTower.name,type:'building',kind:'arrowTower',
  side:1,x:10,y:4,hp:2000,maxHp:2000,...buildingCombatState('arrowTower',2)};
 b.buildings=[tower];assert.equal(choose(v).target,tower);
 step(b);assert.equal(u.formType,'siege');assert.equal(u.skillCasts,1);
 const ready=u.formReadyTick;
 step(b);assert.equal(u.formReadyTick,ready);assert.equal(u.skillCasts,1);
 step(b);assert.ok(tower.hp<tower.maxHp);assert.equal(u.skillCasts,1);
 validateSave(structuredClone(state));
});
