import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {exercise} from '../scripts/ai-validation/cases/blocked-construction.mjs';

test('an inherited project in enemy territory cannot indefinitely hold up a different assault',async()=>{
 const checks=await exercise({source:fileURLToPath(new URL('../',import.meta.url))});
 assert.deepEqual(Object.keys(checks).filter(k=>!checks[k]),[]);
});
