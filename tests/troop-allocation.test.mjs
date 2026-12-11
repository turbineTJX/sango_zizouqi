import test from 'node:test';
import assert from 'node:assert/strict';
import {troopAllocationLimit,allocateUnitTroops} from '../troop-allocation.mjs';
import {trainingCost} from '../troop-training.mjs';
import {makeOfficer} from '../engine.mjs';
test('troop slider budget reserves other drafts and rejects shortages without mutation',()=>{
 const u=makeOfficer('cao',1000,0,5),v=makeOfficer('liao',1000,1,5),c={owner:'cao',gold:10000,units:[u,v],manpower:3000,domestic:{reserved:500},barracks:10,drafted:0,grain:20000},s={cities:[c],gold:10000};
 c.id='xuchang';c.buildings={barracks:{xuchang:{hp:10000,maxHp:10000}}};
 assert.equal(troopAllocationLimit(s,c,u,{},c.units),3500);
 assert.equal(troopAllocationLimit(s,c,u,{liao:2000},c.units),2500);
 const before=JSON.stringify([s,c]);assert.ok(allocateUnitTroops(s,c,['cao','liao'],{cao:3000,liao:2000}));assert.equal(JSON.stringify([s,c]),before);
 assert.ok(allocateUnitTroops(s,c,['cao'],{cao:999}));
 const training=trainingCost(u,1500,c)+trainingCost(v,1000,c);
 assert.equal(allocateUnitTroops(s,c,['cao','liao'],{cao:2500,liao:2000}),null);assert.equal(c.manpower,500);assert.equal(c.grain,20000);assert.equal(c.gold,10000-training);assert.equal(s.gold,c.gold);
 assert.equal(allocateUnitTroops(s,c,['cao'],{cao:1000}),null);assert.equal(c.manpower,2000);
});

test('a 750-gold city can equip exactly 1666 ordinary cavalry from its reserves',()=>{
 const unit=makeOfficer('liao',0,1,5);
 const city={owner:'cao',gold:750,units:[unit],manpower:3000,domestic:{reserved:0},barracks:1,drafted:0,grain:2000};
 const state={cities:[city],gold:city.gold};
 assert.equal(unit.type,'cavalry');
 assert.equal(trainingCost(unit,1000,city),450);
 assert.equal(troopAllocationLimit(state,city,unit),1666);
 assert.equal(trainingCost(unit,1667,city),751);

 assert.ok(allocateUnitTroops(state,city,[unit.id],{[unit.id]:1667}));
 assert.deepEqual([unit.troops,city.gold,city.manpower,city.drafted],[0,750,3000,0]);
 assert.equal(allocateUnitTroops(state,city,[unit.id],{[unit.id]:1666}),null);
 assert.deepEqual([unit.troops,city.gold,city.manpower,city.drafted,city.grain],[1666,0,1334,1666,2000]);
});
