import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {exercise} from '../scripts/ai-validation/cases/personnel-retention-appointments.mjs';

test('loyalty staffing preserves standing appointments and saved departure orders',async t=>{
 const checks=await exercise({source:fileURLToPath(new URL('..',import.meta.url))});
 for(const [name,pass] of Object.entries(checks))await t.test(name,()=>assert.equal(pass,true));
});
