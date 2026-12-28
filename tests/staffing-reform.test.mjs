import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {exercise} from '../scripts/ai-validation/cases/staffing-reform.mjs';

test('出征前自动农官缺替手时重编，明确委任和在途粮运仍保留原计划',async()=>{
 const checks=await exercise({source:fileURLToPath(new URL('../',import.meta.url))});
 assert.deepEqual(Object.keys(checks).filter(k=>checks[k]!==true),[]);
});
