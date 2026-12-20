import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {exercise} from '../scripts/ai-validation/cases/late-reinforcement.mjs';

test('a funded front can receive, refill and deploy without relaxing shared rules',async()=>{
 const checks=await exercise({source:fileURLToPath(new URL('../',import.meta.url))});
 assert.deepEqual(Object.entries(checks).filter(([,pass])=>!pass).map(([key])=>key),[]);
});
