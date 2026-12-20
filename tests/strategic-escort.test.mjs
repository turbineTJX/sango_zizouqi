import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {exercise} from '../scripts/ai-validation/cases/stranded-escort.mjs';

test('a patrol does not leave its smaller escort to face a counterattack after taking bandit loot',async()=>{
 const checks=await exercise({source:fileURLToPath(new URL('../',import.meta.url))});
 assert.deepEqual(Object.keys(checks).filter(k=>!checks[k]),[]);
});
