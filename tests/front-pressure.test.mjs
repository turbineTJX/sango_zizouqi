import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {choices} from '../scripts/ai-validation/cases/front-pressure.mjs';
import {exercise as sortie} from '../scripts/ai-validation/cases/sortie-bait.mjs';
import {exercise as march} from '../scripts/ai-validation/cases/march-interception.mjs';

const source=fileURLToPath(new URL('../',import.meta.url));
for(const [name,exercise] of [
 ['a road decoy draws only sufficient defenders and cannot empty a helpless city',sortie],
 ['a field victor resumes after recovery and rechecks the assault at the next review',march],
 ['ready fronts survive pruning and ruler preferences only resolve close choices',choices],
])test(name,async()=>{
 const checks=await exercise({source});
 assert.deepEqual(Object.keys(checks).filter(key=>!checks[key]),[]);
});
