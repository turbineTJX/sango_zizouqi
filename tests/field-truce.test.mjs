import assert from 'node:assert/strict';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {exercise} from '../scripts/ai-validation/cases/field-truce.mjs';

test('an active offensive weighs the truce offer and never authorizes war on a hidden successor',async()=>{
 const checks=await exercise({source:fileURLToPath(new URL('../',import.meta.url))});
 assert.deepEqual(Object.keys(checks).filter(k=>!checks[k]),[]);
});
