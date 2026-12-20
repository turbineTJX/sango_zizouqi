import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {exercise} from '../scripts/ai-validation/cases/local-front.mjs';

test('independent local attack and use of replacement funds respect defense and explicit plans',async()=>{
 const checks=await exercise({source:fileURLToPath(new URL('../',import.meta.url))});
 for(const [name,pass]of Object.entries(checks))assert.ok(pass,name);
});
