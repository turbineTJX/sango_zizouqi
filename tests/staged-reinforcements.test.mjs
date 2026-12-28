import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {exercise} from '../scripts/ai-validation/cases/staged-reinforcements.mjs';

test('完整攻城粮道或整批驻粮不足时可分批集结，保留真实调兵、留守和出征复核',async()=>{
 const checks=await exercise({source:fileURLToPath(new URL('../',import.meta.url))});
 assert.deepEqual(Object.keys(checks).filter(k=>checks[k]!==true),[]);
});
