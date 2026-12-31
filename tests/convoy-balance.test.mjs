import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {exercise} from '../scripts/ai-validation/cases/convoy-balance.mjs';

test('普通补粮计入押运部队抵达后口粮，保留有效运粮、救急和混合货运',async t=>{
 const checks=await exercise({source:fileURLToPath(new URL('../',import.meta.url))});
 for(const [name,passed] of Object.entries(checks))await t.test(name,()=>assert.equal(passed,true));
});
