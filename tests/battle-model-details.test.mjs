import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Vector3} from '../vendor/three/three.module.js';
import {createTroopModel,animateTroopModel} from '../art-troop-models.mjs';
import {createSiegeModel} from '../art-siege-models.mjs';
import {createShipModel} from '../art-ship-models.mjs';
import {siegeFigureMarkup,unitModelKey} from '../unit-appearance.mjs';
import {TROOP_DESIGNS} from '../data/design/troops.mjs';

test('every native type has valid indexed surfaces and shares geometry between identical followers',()=>{
 const geometries=new Set();
 for(const [type,{family}] of Object.entries(TROOP_DESIGNS)){
  const model=family==='ship'?createShipModel(type):family==='siege'?createSiegeModel(type):createTroopModel(type);
  if(model.userData.nativeTroop){
   const obj={model};
   animateTroopModel(obj,{moving:true,moveProgress:.4,time:.1});
   const torso=i=>model.getObjectByName('member-'+i).getObjectByName('torso-mesh');
   assert.equal(torso(1).geometry,torso(2).geometry);
   assert.notEqual(torso(1).parent,torso(2).parent);
  }
  model.traverse(n=>{
   if(!n.isMesh||!n.material.vertexColors||geometries.has(n.geometry))return;
   const g=n.geometry,{position,normal,color}=g.attributes;
   geometries.add(g);
   assert.equal(position.count,normal.count,type);assert.equal(position.count,color.count,type);
   for(const a of [position,normal,color])assert.ok(a.array.every(Number.isFinite),type);
   assert.ok(g.index.count%3===0&&g.index.array.every(i=>i<position.count),type);
  });
 }
});

test('heavy ram keeps its own armour and fallback, with a separate moving striker',()=>{
 const u={type:'spear',formType:'heavyRam'},m=createSiegeModel(u.formType);
 assert.equal(unitModelKey({models:{}},u),'builtin:heavyRam');
 assert.match(siegeFigureMarkup(u),/data-model-type="heavyRam"/);
 assert.doesNotMatch(siegeFigureMarkup(u),/undefined/);
 assert.ok(m.getObjectByName('ram-striker'));
 assert.equal(m.children.filter(n=>n.name==='wheel').length,4);
 assert.ok(m.getObjectByName('covered-roof').geometry.index.count>createSiegeModel('ram').getObjectByName('covered-roof').geometry.index.count);
});

test('ships use their own silhouettes without replacing exact model overrides',()=>{
 const heights={},pack={models:{ship:{}}};
 for(const type of ['ship','mengchong','fightingShip','louShip']){
  const u={type:'archer',formType:type};
  assert.equal(unitModelKey(pack,u),type==='ship'?'ship':'builtin:'+type);
  assert.equal(unitModelKey({models:{[type]:{}}},u),type);
  assert.equal(unitModelKey({models:{}},u),'builtin:'+type);
  const model=createShipModel(type);
  assert.ok(model.getObjectByName('vehicle-banner'));
  heights[type]=new Box3().setFromObject(model).getSize(new Vector3()).y;
 }
 assert.ok(heights.ship<heights.mengchong&&heights.mengchong<heights.fightingShip&&heights.fightingShip<heights.louShip);
});
