import './helpers/library-tactics.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {makeOfficer,stepBattle,validateSave,lockDeployment} from '../engine.mjs';
import {createScenario} from '../scenarios.mjs';
import {OFFICER_CATALOG,OFFICER_BY_ID,withOfficerLibrary} from '../officer-catalog.mjs';
import {officerEdit,emptyOfficerLibrary} from '../officer-library-data.mjs';
import {TROOP_DESIGNS} from '../data/design/troops.mjs';
import {TROOP_TACTIC_REPERTOIRES} from '../data/design/assignments.mjs';
import {emptyEquipment} from '../troop-equipment.mjs';
import {selectedTactics,learnedTacticIds,createTacticLearning,validTacticLearning} from '../tactic-learning.mjs';
import {TACTICS_BOOK,hasStatus,setStatus,statusPower,validLoadout,tacticTarget,supportPositionPreview,unitTactics} from '../tactics.mjs';
import {powerDuration,effectChance} from '../tactic-power.mjs';
import {unitAttributes} from '../unit-stats.mjs';
import {currentBattle,readyCurrent,resumeCurrent,tacticHolder} from './helpers/current-battle.mjs';

for(const side of [0,1])test('ordinary magic immunity cleanses real ailments, retains hunger and validates its source on side '+side,()=>{
 const x=currentBattle('antiMagic','rattan',{side});
 setStatus(x.b,x.u,'armorBreak',20);setStatus(x.b,x.u,'burn',20,{sourceId:x.target.id,amount:0});setStatus(x.b,x.u,'hunger',20,{fraction:.2});
 readyCurrent(x,'antiMagic');const power=statusPower(x.u,TACTICS_BOOK.antiMagic,x.b);stepBattle(x.b);
 assert.equal(x.u.tacticCasts.antiMagic,1);assert.ok(hasStatus(x.b,x.u,'magicImmune'));
 assert.equal(hasStatus(x.b,x.u,'armorBreak'),false);assert.equal(hasStatus(x.b,x.u,'burn'),false);assert.ok(hasStatus(x.b,x.u,'hunger'));
 assert.equal(x.u.statuses.magicImmune.duration,powerDuration(3,power));
 assert.equal(setStatus(x.b,x.u,'weaken',20),false);
 // Hunger above isolates immunity semantics; persistence requires the real
 // campaign/event provenance, which is outside this ability fixture.
 delete x.u.statuses.hunger;
 const invalid=structuredClone(x.state),live=invalid.battle.sides[side].units[0];live.statuses.magicImmune.sourceTactic='ward';assert.throws(()=>validateSave(invalid),/御术/);
 resumeCurrent(x);
});

for(const [id,type,key] of [['bind','greatHalberd','root'],['disarm','tigerCavalry','disarm']])test(id+' uses the real strategy probability and control protection',()=>{
 const x=currentBattle(id,type);readyCurrent(x,id);const power=statusPower(x.u,TACTICS_BOOK[id],x.b),resistance=unitAttributes(x.target,x.b).discipline;
 stepBattle(x.b);assert.equal(x.u.tacticCasts[id],1);
 const roll=x.b.effects.find(e=>e.from===x.u.id&&e.resolution?.effect===key);assert.ok(roll);
 assert.equal(roll.resolution.chance,effectChance(power,resistance));assert.equal(hasStatus(x.b,x.target,key),roll.resolution.success);
 if(roll.resolution.success)assert.ok(hasStatus(x.b,x.target,'resolve'));
 resumeCurrent(x);
});

test('a normal strategy large action uses intellect for damage and keeps its locked area and casting delay',()=>{
 function cast(force,intellect){const x=currentBattle('wildfire','archer');Object.assign(x.u,{force,intellect});x.target.x=6;x.rear.x=13;
  for(const target of [x.target,x.rear])setStatus(x.b,target,'root',20);
  readyCurrent(x,'wildfire');stepBattle(x.b);assert.ok(x.u.tacticAim);while(x.u.tacticAim)stepBattle(x.b);
  return x.b.effects.filter(e=>e.from===x.u.id&&!e.ongoing&&e.to===x.target.id).reduce((sum,e)=>sum+(e.damage||0),0);
 }
 assert.ok(cast(10,100)>cast(100,10));assert.equal(cast(10,100),cast(100,100));
});

test('new ordinary protection uses the same positional targets as its read-only preview',()=>{
 const id=tacticHolder('bodyguard','baier'),others=OFFICER_CATALOG.filter(o=>o.id!==id).slice(0,3).map(o=>o.id),entry=(id,type='spear')=>({id,type,troops:3000,level:1});
 const state=createScenario('custom-battle',14703,20,null,{seed:14703,terrain:'land',ownTeam:[entry(id,'baier'),entry(others[0]),entry(others[1])],enemyTeam:[entry(others[2])]});
 const b=state.battle;lockDeployment(b);const [u,column,other]=b.sides[0].units;
 Object.assign(u,{x:4,y:3});Object.assign(column,{x:4,y:4});Object.assign(other,{x:5,y:3,hp:1500,battleDamage:1500});Object.assign(b.sides[1].units[0],{x:10,y:3});
 for(const v of b.sides.flatMap(s=>s.units)){v.cooldown=999;v.intent=0;v.skillReady=Object.fromEntries(unitTactics(v).map(s=>[s.id,999]));}
 const before=JSON.stringify(state),preview=supportPositionPreview(b,u).find(p=>p.skill.id==='bodyguard');assert.ok(preview);assert.deepEqual(preview.eligible,[column]);assert.equal(tacticTarget(b,u,TACTICS_BOOK.bodyguard,1),column);assert.equal(JSON.stringify(state),before);
 const x={state,b,u};readyCurrent(x,'bodyguard');stepBattle(b);assert.ok(hasStatus(b,column,'guard'));assert.equal(hasStatus(b,other,'guard'),false);resumeCurrent(x);
});
