import './helpers/library-orders.mjs';
import './helpers/library-tactics.mjs';
import {currentBattle,readyCurrent,resumeCurrent} from './helpers/current-battle.mjs';
import {tacticPools,LEARNING_TROOPS} from '../tactic-learning.mjs';
import {TROOP_DESIGNS} from '../data/design/troops.mjs';
import {SPECIAL_TACTICS,setStatus} from '../tactics.mjs';
import {appointTestCommanders} from './helpers/commanders.mjs';
import {learnFixtureTactics,syncFixtureLearning} from './helpers/learn-tactics.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, orderArmy, advanceTurn, startBattle, lockDeployment, stepBattle, issueCommand, validateSave, configureUnitTactics, STRATAGEMS } from '../engine.mjs';
import { TACTICS_BOOK, unitTactics, availableTactics, defaultTacticIds, configureTactics, hasStatus, readyTactic } from '../tactics.mjs';
function encounter(leader='cao',advisor='jia') {const state=newGame();appointTestCommanders(state,leader,advisor);orderArmy(state,'a1','guandu');advanceTurn(state);startBattle(state);return state;}
function scenario(type,id) {const x=currentBattle(id,type);assert.equal(learnFixtureTactics(x.u,[id]),null);readyCurrent(x,id);return {state:x.state,b:x.b,a:x.u,d:x.target};}
function complete(x) {const count=x.a.skillCasts;for(let i=0;i<12&&x.a.skillCasts===count;i++)stepBattle(x.b);assert.equal(x.a.skillCasts,count+1);}
function ally(x) {const u={...structuredClone(x.a),id:'ally',x:3,y:3,intent:0,hp:1500,battleDamage:x.a.maxHp-1500,statuses:{}};u.skillReady=Object.fromEntries(unitTactics(u).map(s=>[s.id,999]));x.b.sides[0].units.push(u);return u;}

test('each troop has three small and three large choices except one siege large; only listed owners have exclusives',()=>{for(const type of LEARNING_TROOPS){const p=tacticPools(type);assert.equal(p.low.length,3);assert.equal(p.high.length,TROOP_DESIGNS[type].equipmentSlot==='siege'?1:3);}assert.equal(SPECIAL_TACTICS.jin,undefined);assert.ok(SPECIAL_TACTICS.cao);});
test('fixed branch persists, reordering and unlearned additions fail without mutation',()=>{
  const state=newGame(),u=state.armies[0].units[0],ids=unitTactics(u).map(s=>s.id),reversed=[...ids].reverse();
  assert.notDeepEqual(reversed,ids);assert.ok(configureUnitTactics(state,u.id,reversed));assert.deepEqual(u.tactics,ids);
  for(const bad of [[...ids,...ids],['fire'],['terror'],['not-a-tactic']])assert.ok(configureUnitTactics(state,u.id,bad));
  const resumed=validateSave(structuredClone(state));orderArmy(resumed,'a1','guandu');advanceTurn(resumed);startBattle(resumed);
  const a=resumed.battle.sides[0].units[0];assert.deepEqual(a.tactics,ids);
  lockDeployment(resumed.battle);assert.ok(configureUnitTactics(resumed,a.id,ids));
  const broken=structuredClone(resumed);broken.armies[0].units[0].tactics=['fire','doubt','ward'];assert.throws(()=>validateSave(broken));
  const x=scenario('spear','ward');x.d.x=5;assert.equal(readyTactic(x.b,x.a,1).skill.id,'ward');
});

test('force and intellect fixed actions use distinct authored power channels',()=>{for(const [id,type,attr]of [['repeat','crossbow','martialPower'],['wildfire','archer','strategyPower']]){const x=currentBattle(id,type);x.target.x=6;x.rear.x=13;x.rear.y=7;setStatus(x.b,x.target,'root',10);assert.equal(TACTICS_BOOK[id].power.attribute,attr);readyCurrent(x,id);stepBattle(x.b);assert.equal(x.u.tacticCasts[id],1);while(x.u.tacticAim)stepBattle(x.b);assert.ok(x.target.hp<x.target.maxHp);resumeCurrent(x);}});
test('confusion and seal block an actual fixed tactic while seal still permits basic attacks',()=>{for(const status of ['confuse','seal']){const x=currentBattle('thrust','spear');setStatus(x.b,x.u,status,10);readyCurrent(x,'thrust');x.u.cooldown=0;stepBattle(x.b);assert.equal(x.u.tacticCasts.thrust||0,0);assert.equal(x.b.effects.some(e=>e.from===x.u.id&&!e.skill&&e.damage>0),status==='seal');}});
test('current rally restores actual intent and ward taunts a legal nearby enemy',()=>{const r=currentBattle('rally','archer');readyCurrent(r,'rally');stepBattle(r.b);assert.ok(r.ally.intent>0);resumeCurrent(r);let applied=false;for(let seed=1;seed<=30&&!applied;seed++){const w=currentBattle('taunt','baier',{seed});readyCurrent(w,'taunt');stepBattle(w.b);assert.equal(w.u.tacticCasts.taunt,1);applied=w.b.sides[1].units.some(u=>u.statuses.taunt?.sourceId===w.u.id);resumeCurrent(w);}assert.ok(applied);});
test('current cavalry harassment suppresses the real target without also casting lure',()=>{const x=currentBattle('harass','cavalry');x.target.intent=80;readyCurrent(x,'harass');stepBattle(x.b);assert.ok(x.target.intent<80);assert.ok(hasStatus(x.b,x.target,'disrupted'));assert.equal(x.u.tacticCasts.lure,undefined);resumeCurrent(x);});
test('area dispel and speed preserve real tactic cooldowns and persist across current saves',()=>{
 const state=encounter('person-290','person-366'),b=state.battle;lockDeployment(b);const u=b.sides[0].units[0],skill=unitTactics(u)[0].id;
 setStatus(b,u,'confuse',20);setStatus(b,u,'burn',20,{amount:20,sourceId:b.sides[1].units[0].id});u.skillReady[skill]=20;
 b.commandProgress=12000;assert.equal(issueCommand(b,'cleanse',{x:u.x,y:u.y}),null);assert.equal(u.statuses.confuse,undefined);assert.equal(u.statuses.burn,undefined);assert.ok(hasStatus(b,u,'resolve'));assert.equal(u.skillReady[skill],20);
 b.commandProgress=12000;assert.equal(issueCommand(b,'swift',{x:u.x,y:u.y}),null);assert.equal(b.commandProgress,0);assert.ok(hasStatus(b,u,'rapidAdvance'));assert.equal(u.skillReady[skill],20);
 const copy=validateSave(structuredClone(syncFixtureLearning(state)));assert.deepEqual(copy.battle,b);
});
test('ordinary blockade delays replacement until its actual saved expiry',()=>{
 const state=encounter('person-264','jia'),b=state.battle;lockDeployment(b);
 const active=()=>b.sides[1].units.filter(u=>u.status==='active');
 const starters=active(),reserve=b.sides[1].units.find(u=>u.status==='reserve');
 assert.equal(starters.length,7);assert.ok(reserve);
 b.commandProgress=12000;assert.equal(issueCommand(b,'blockade'),null);
 const expiry=b.sides[1].blockadeUntil;
 const dead=starters[0];dead.hp=0;dead.battleDamage=dead.initial;dead.status='defeated';stepBattle(b);
 assert.ok(expiry>b.tick);assert.equal(active().length,starters.length-1);
 const copy=validateSave(structuredClone(syncFixtureLearning(state)));
 // Other starters can fall in combat. Track the replacement itself and
 // verify that no one else fills an open slot while the blockade is active.
 const survivors=new Set(starters.slice(1).map(u=>u.id));
 const replacements=()=>active().filter(u=>!survivors.has(u.id)).map(u=>u.id);
 while(b.tick<expiry){
  assert.deepEqual(replacements(),[]);assert.equal(reserve.status,'reserve');
  assert.ok(!b.result);stepBattle(b);stepBattle(copy.battle);
 }
 assert.deepEqual(copy.battle,b);
 assert.equal(b.tick,expiry);assert.deepEqual(replacements(),[reserve.id]);assert.equal(reserve.status,'active');
});
test('mixed-loadout simulation saves and resumes deterministically with all new status shapes',()=>{
  const state=encounter();
  for(const side of state.battle.sides)for(const u of side.units)learnFixtureTactics(u,defaultTacticIds(u,'intellect'));
  for(let i=0;i<35;i++)stepBattle(state.battle);
  const copy=validateSave(structuredClone(syncFixtureLearning(state)));
  for(let i=0;i<25;i++){stepBattle(state.battle);stepBattle(copy.battle);}
  assert.deepEqual(state.battle,copy.battle);
  while(!state.battle.result){stepBattle(state.battle);validateSave(structuredClone(syncFixtureLearning(state)));}
  assert.ok(state.battle.tick<=240);
});
