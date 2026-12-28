import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {exercise} from '../scripts/ai-validation/cases/overextended-front.mjs';

test('孤城已有敌手时复核友邻旧报，保留现视野、既有战争和无牵制的出兵机会',async()=>{
 const checks=await exercise({source:fileURLToPath(new URL('../',import.meta.url))});
 assert.deepEqual(Object.keys(checks).filter(k=>checks[k]!==true),[]);
});
