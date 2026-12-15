import './helpers/library-tactics.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {makeOfficer,unitAttributes,lockDeployment,stepBattle,validateSave} from '../engine.mjs';
import {OFFICER_CATALOG} from '../officer-catalog.mjs';
import {emptyEquipment} from '../troop-equipment.mjs';
import {troopAptitude,allLearnedTacticIds} from '../tactic-learning.mjs';
import {setStatus} from '../tactics.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {defaultCustomBattle} from '../custom-battle.mjs';
import {sideCell} from '../hex-grid.mjs';
import {currentBattle,readyCurrent} from './helpers/current-battle.mjs';
const holder=type=>OFFICER_CATALOG.find(o=>troopAptitude(o,type)===3).id;
function battle(type,{equipment=emptyEquipment(),kind='field',terrain='land',seed=17}={}){
 const id=holder(type),enemy=OFFICER_CATALOG.find(o=>o.id!==id&&o.force<40).id;
 const s=generateBattle({...defaultCustomBattle(),seed,battleKind:kind,terrain,shieldPercent:0,gateHp:50000,ownTeam:[{id,type,equipment,troops:3000,level:1}],enemyTeam:[{id:enemy,type:'spear',troops:3000,level:1}]});
 const b=s.battle;lockDeployment(b);const u=b.sides[0].units[0],target=b.sides[1].units[0];
 for(const v of [u,target]){v.cooldown=999;v.intent=0;v.skillReady=Object.fromEntries(allLearnedTacticIds(v).map(id=>[id,999]));}
 return {s,b,u,target};
}
test('rattan defense and its major tactic provide actual protection',()=>{
 const x=battle('rattan');Object.assign(x.u,{x:3,y:2,intent:100});Object.assign(x.target,{x:4,y:2});x.u.skillReady['rattan-wall']=0;stepBattle(x.b);assert.equal(x.u.tacticCasts['rattan-wall'],1);assert.ok(unitAttributes(x.u,x.b).damageReduction>0);assert.ok(x.u.statuses.shield.amount>0);assert.ok(unitAttributes(x.u).defense>unitAttributes({...x.u,type:'halberd'}).defense);validateSave(x.s);
});
test('great halberd displacement is a real, bounded movement and preserves continuation',()=>{
 let moved=false;
 for(let seed=1;seed<=12&&!moved;seed++){const x=battle('greatHalberd',{seed});Object.assign(x.u,{x:3,y:2,intent:100});Object.assign(x.target,{x:4,y:2});x.u.skillReady['halberd-shift']=0;stepBattle(x.b);assert.equal(x.u.tacticCasts['halberd-shift'],1);assert.ok(x.target.hp<3000);moved=x.target.x!==4||x.target.y!==2;const copy=validateSave(structuredClone(x.s));for(let i=0;i<4;i++){stepBattle(x.b);stepBattle(copy.battle);}assert.deepEqual(x.s,copy);}
 assert.ok(moved,'a legal hit must sometimes push the enemy');
});
test('great halberd pushes through successive open hexes and stops before an occupied hex',()=>{
 for(const side of [0,1]){
  for(const [blockerX,expectedX] of [[null,7],[6,5],[7,6]]){
   const scene=currentBattle('halberd-shift','greatHalberd',{side,seed:41});
   const {b,u,ally,target,rear}=scene;
   const place=(unit,x,y)=>Object.assign(unit,sideCell({x,y},side));
   place(u,4,3);
   place(target,5,3);
   place(ally,3,3);
   place(rear,blockerX??6,blockerX===null?4:3);
   setStatus(b,rear,'root',20);
   readyCurrent(scene,'halberd-shift');
   stepBattle(b,{aiSides:[]});
   const effects=b.effects.filter(e=>e.from===u.id&&e.to===target.id);
   assert.ok(effects.some(e=>e.damage>0));
   assert.ok(effects.some(e=>e.resolution?.effect==='knockback'&&e.resolution.success));
   const push=effects.find(e=>e.text==='击退');
   if(expectedX===5)assert.equal(push,undefined);
   else assert.deepEqual(sideCell(push,side),{x:expectedX,y:3});
  }
 }
});
