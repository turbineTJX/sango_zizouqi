import assert from 'node:assert/strict';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {exercise} from '../scripts/ai-validation/cases/staging-work-orders.mjs';

test('staging orders let the Xiapi farmer finish his paid work before transfer',async()=>{
 const checks=await exercise({source:fileURLToPath(new URL('..',import.meta.url))});
 for(const [name,passed] of Object.entries(checks))assert.equal(passed,true,name);
});
