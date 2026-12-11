import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {exercise} from '../scripts/ai-validation/cases/captured-city-defense.mjs';

test('occupation assigns enough actual defense and completes after the city is secured',async t=>{
 const checks=await exercise({source:fileURLToPath(new URL('..',import.meta.url))});
 for(const [name,passed] of Object.entries(checks))await t.test(name,()=>assert.equal(passed,true));
});
