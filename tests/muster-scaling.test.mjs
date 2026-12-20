import test from 'node:test';
import assert from 'node:assert/strict';
import {troopCapacity} from '../troop-capacity.mjs';
import {MIN_UNIT_TROOPS} from '../troop-allocation.mjs';
import {foodConsumption} from '../army-supply.mjs';
import {ECONOMY_RULES} from '../data/design/economy-rules.mjs';
import {readyStrength,fedRecruits} from '../ai-policy/unit-readiness.mjs';

test('readiness tracks the capacity rule across command and level, independently of field strength',()=>{
 for(let leadership=0;leadership<=100;leadership++){
  let previous=0;
  for(let level=1;level<=10;level++){
   const u={leadership,level,troops:0,wounded:0},cap=troopCapacity(u);
   const ready=readyStrength(u);
   assert.ok(ready>=previous&&ready<=cap);
   assert.ok(ready>=cap/2&&ready<=Math.max(MIN_UNIT_TROOPS,Math.ceil((cap+MIN_UNIT_TROOPS)/2)));
   assert.equal(readyStrength({...u,troops:cap}),ready);
   assert.equal(readyStrength(u,{rear:true}),Math.min(cap,MIN_UNIT_TROOPS));
   assert.equal(readyStrength(u,{rear:true,assigned:true}),cap);
   previous=ready;
  }
 }
});
test('the food allowance pays for whole days under the current rounding rule',()=>{
 const days=ECONOMY_RULES.ai.recruitReserveDays;
 for(const limit of [0,1,MIN_UNIT_TROOPS,troopCapacity({leadership:90,level:10})]){
  const all=foodConsumption(limit)*days;
  for(const grain of [0,days-1,days,Math.floor(all/2),Math.max(0,all-1),all,all+days]){
   const n=fedRecruits(grain,limit);
   assert.ok(n>=0&&n<=limit&&Number.isInteger(n));
   assert.ok(foodConsumption(n)*days<=grain);
   if(n<limit)assert.ok(foodConsumption(n+1)*days>grain);
  }
 }
});
