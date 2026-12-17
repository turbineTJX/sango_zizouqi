import test from 'node:test';
import assert from 'node:assert/strict';
import {generateBattle} from '../battle-generator.mjs';
import {lockDeployment,stepBattle,validateSave,openReinforcementCouncil,confirmReinforcementCouncil,fillSlots} from '../engine.mjs';
import {configureReserveEntry,reserveEntryCells} from '../reserve-entry.mjs';
import {sideCell,hexDistance} from '../hex-grid.mjs';

const entry=(id,type)=>({id,type,level:10,troops:3000,retreatAt:null});
const sp=entry('person-610','spear'),bow=entry('person-343','archer');
function setup(team){
 const state=generateBattle({seed:910223,mapId:'plain-open',terrain:'land',ownTeam:[entry('person-547','halberd')],
  enemyTeam:[entry('person-416','cavalry'),entry('person-117','archer')],
  reinforcements:[{side:0,name:'接应',tick:2,team}]});
 const b=state.battle;
 assert.match(configureReserveEntry(b,team[0].id,{x:1,y:2}),/尚未抵达/);
 assert.equal(lockDeployment(b),null);
 for(let n=0;n<3;n++)stepBattle(b,{aiSides:[]});
 assert.equal(b.tick,2);
 assert.equal(openReinforcementCouncil(b),null);
 return {state,b,unit:id=>b.sides[0].units.find(u=>u.id===id)};
}

test('同批援军按实际入场格相互掩护，先落位的一队也能认出后落位的友军',()=>{
 for(const team of [[sp,bow],[bow,sp]])for(const guard of [true,false]){
  const {state,b,unit}=setup(team),original=structuredClone(b.sides[0].units[0].deploymentBehavior);
  const p={x:1,y:1},q=guard?{x:1,y:2}:{x:0,y:1};
  assert.equal(configureReserveEntry(b,sp.id,p),null);
  assert.equal(configureReserveEntry(b,bow.id,q),null);
  const copy=validateSave(JSON.parse(JSON.stringify(state)));
  for(const board of [b,copy.battle]){
   assert.equal(confirmReinforcementCouncil(board),null);
   stepBattle(board,{aiSides:[],pauseForReinforcements:false});
  }
  const line=unit(sp.id).deploymentBehavior,archer=unit(bow.id).deploymentBehavior;
  assert.deepEqual(line.origin,p);
  assert.deepEqual(archer.origin,q);
  assert.equal(line.guardId,guard?bow.id:null);
  assert.equal(archer.screenId,guard?null:sp.id);
  assert.deepEqual(b.sides[0].units[0].deploymentBehavior,original);
  assert.deepEqual(copy.battle,b);
  validateSave(state);
 }
});

// Isolate the situation after arrival, before the column gets its free slot.
function relief(type,side=0){
 const {b}=setup([entry('person-610',type)]);
 const [ally,reserve]=b.sides[0].units,[rider,enemy]=b.sides[1].units;
 if(side){
  b.sides.reverse();
  for(const [i,army] of b.sides.entries())for(const u of army.units)u.side=i;
 }
 const cell=(x,y)=>sideCell({x,y},side);
 Object.assign(ally,cell(4,3));
 Object.assign(rider,cell(9,5));
 Object.assign(enemy,cell(10,3));
 return {b,reserve,ally,rider,enemy,cell};
}

for(const side of [0,1]){
 test('自动补位在安全时补线，遇骑兵切入时接应后排，手选入口优先 '+side,()=>{
  const {b,reserve,ally,rider,cell}=relief('spear',side);
  ally.type='archer';
  const first=()=>reserveEntryCells(b,reserve)[0];
  const before=structuredClone(b);
  const point=first();
  assert.equal(sideCell(point,side).x,4);
  assert.ok(hexDistance(point,ally)>1);
  assert.deepEqual(b,before);
  Object.assign(rider,cell(3,2));
  const rescue=first();
  assert.equal(hexDistance(rescue,rider),1);
  assert.equal(hexDistance(rescue,ally),1);
  const manual=cell(0,7);
  assert.equal(configureReserveEntry(b,reserve.id,manual,side),null);
  assert.deepEqual(first(),manual);
  Object.assign(rider,manual);
  assert.equal(hexDistance(first(),manual),1);
  const seed=b.seed;
  fillSlots(b,side,{ai:false});
  assert.equal(hexDistance(reserve,manual),1);
  assert.equal(b.seed,seed);
 });

 test('射手补在近战友军身后并避开贴身敌军，骑兵避开受枪兵封堵的翼侧 '+side,()=>{
  const {b,ally,rider,reserve,cell}=relief('archer',side);
  Object.assign(rider,cell(1,3));
  const landing=reserveEntryCells(b,reserve)[0];
  assert.ok(hexDistance(landing,rider)>1);
  assert.ok(sideCell(landing,side).x<sideCell(ally,side).x&&hexDistance(landing,ally)<=2);
  const c=relief('cavalry',side);
  Object.assign(c.rider,c.cell(4,1),{type:'spear'});
  const wing=()=>sideCell(reserveEntryCells(c.b,c.reserve)[0],side).y;
  assert.ok(wing()>3);
  Object.assign(c.rider,{statuses:{stealth:{until:30}}});
  assert.equal(wing(),1);
  c.rider.status='reserve';c.rider.x=-1;c.rider.y=-1;
  assert.equal(wing(),1);
  Object.assign(c.ally,c.cell(4,1));
  assert.equal(wing(),0);
 });
}
