import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {exercise} from '../scripts/ai-validation/cases/daily-priorities.mjs';

test('陈留定策时，编年方向不能压过明显更好的战机、守备、救粮和在途军令',async t=>{
 const checks=await exercise({source:fileURLToPath(new URL('..',import.meta.url))});
 assert.deepEqual(Object.keys(checks).sort(),['betterOpportunity','committedMarch','defendHome','readyBeforeUnfunded','recoverFood']);
 for(const [name,ok] of Object.entries(checks))await t.test(name,()=>assert.equal(ok,true));
});
