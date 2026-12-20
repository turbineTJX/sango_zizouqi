import './helpers/library-orders.mjs';
import './helpers/library-tactics.mjs';
import {tacticHolder} from './helpers/current-battle.mjs';
import {createScenario} from '../scenarios.mjs';
import {syncFixtureLearning} from './helpers/learn-tactics.mjs';
import {learnFixtureTactics} from './helpers/learn-tactics.mjs';
import {primeTactic} from './helpers/prime-tactic.mjs';
import {relationshipKey} from '../relationships.mjs';
import {unitAttributes,disciplineDuration} from '../unit-stats.mjs';
import {powerFactor} from '../tactic-power.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,orderArmy,advanceTurn,startBattle,lockDeployment,stepBattle,validateSave,COMBO} from '../engine.mjs';
import {availableTactics,unitTactics,TACTICS_BOOK} from '../tactics.mjs';
function campaign(seed){const s=newGame(seed);orderArmy(s,'a1','guandu');advanceTurn(s);startBattle(s);lockDeployment(s.battle);return s;}
function scene(score=100,kits=Array.from({length:4},()=>['repeat','crossbow'])){
 const ids=[],ownTeam=kits.map(([skill,type])=>{const id=tacticHolder(skill,type,ids,false);ids.push(id);return{id,type,troops:3000,level:1,retreatAt:null};});
 const enemyIds=['jin','yuanxia','person-1','person-2','person-3','person-4'].filter(id=>!ids.includes(id)).slice(0,2);assert.equal(enemyIds.length,2);
 const state=createScenario('custom-battle',19,20,null,{seed:19,terrain:'land',ownTeam,enemyTeam:enemyIds.map(id=>({id,type:'spear',troops:3000,level:1,retreatAt:null}))}),b=state.battle;lockDeployment(b);
 const coords=[[3,2],[3,3],[3,4],[4,5]];b.sides[0].units.forEach((u,i)=>{[u.x,u.y]=coords[i];});
 Object.assign(b.sides[1].units[0],{x:6,y:3});Object.assign(b.sides[1].units[1],{x:13,y:7});
 for(const u of b.sides.flatMap(s=>s.units)){u.intent=0;u.cooldown=999;u.statuses.phalanx={until:999};u.skillReady=Object.fromEntries(unitTactics(u).map(s=>[s.id,999]));}
 for(const a of b.sides[0].units)for(const c of b.sides[0].units)if(a.id!==c.id){const key=relationshipKey(a.id,c.id);state.relationshipScores[key]=score;state.relationshipTypes[key]=score===100?'sworn':score===0?'disliked':'ordinary';}
 b.relationshipTypes=structuredClone(state.relationshipTypes);b.relationshipScores=structuredClone(state.relationshipScores);
 return{state,b,own:b.sides[0].units,target:b.sides[1].units[0]};
}
function cast(x,u,id){primeTactic(u,id);stepBattle(x.b);return x.b.effects.filter(e=>e.combo);}
function damage(b,from){return b.effects.filter(e=>e.from===from&&e.skill).reduce((n,e)=>n+e.damage,0);}
test('a confused unit and a current self buff do not prime a combo',()=>{
 const x=scene(100,[['repeat','crossbow'],['gallop','cavalry'],['repeat','crossbow'],['repeat','crossbow']]);primeTactic(x.own[0],'repeat');x.own[0].statuses.confuse={until:99};stepBattle(x.b);assert.equal(x.b.comboWindows.length,0);
 x.own[1].x=5;x.own[1].y=3;assert.equal(cast(x,x.own[1],'gallop').length,0);assert.equal(x.own[1].tacticCasts.gallop,1);assert.equal(x.b.comboWindows.length,0);
});
test('consecutive rallies give the actual support amount without a relationship multiplier',()=>{
 const x=scene(100,[['rally','archer'],['rally','archer'],['repeat','crossbow'],['repeat','crossbow']]);const patient=x.own[2];Object.assign(patient,{x:4,y:3,intent:0});for(const u of x.own)if(u!==patient)u.intent=100;
 cast(x,x.own[0],'rally');assert.ok(patient.intent>0);const before=patient.intent;
 const y=structuredClone(x);y.b.comboWindows=[];y.own=y.b.sides[0].units;y.target=y.b.sides[1].units[0];
 assert.deepEqual(cast(x,x.own[1],'rally'),[]);cast(y,y.own[1],'rally');assert.equal(patient.intent,y.b.sides[0].units[2].intent);assert.ok(patient.intent>=before);
});

for(const score of [0,50,100])test('same target and repeated shots never draw a relationship roll at '+score,()=>{
 const x=scene(score),control=scene(100);
 for(const i of [0,1,2,3]){
  assert.deepEqual(cast(x,x.own[i],'repeat'),[]);
  cast(control,control.own[i],'repeat');
  assert.equal(x.b.seed,control.b.seed);
  assert.equal(x.target.hp,control.target.hp);
  assert.deepEqual(x.b.comboCounts,[0,0]);assert.deepEqual(x.b.comboWindows,[]);
 }
 assert.ok(x.target.hp<x.target.initial);
});
test('retired chains and multipliers cannot be inserted into a saved battle',()=>{
 const s=campaign(1701);stepBattle(s.battle);
 const restored=validateSave(structuredClone(s));
 assert.deepEqual(restored.battle,s.battle);
 for(const inject of [b=>b.comboCounts[0]++,b=>b.comboWindows.push({tick:b.tick,actors:[]})]){
  const forged=structuredClone(s);inject(forged.battle);
  assert.throws(()=>validateSave(forged),/连携/);
 }
});
