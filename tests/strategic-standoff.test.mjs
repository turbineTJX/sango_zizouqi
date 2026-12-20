import assert from 'node:assert/strict';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {exercise as columns} from '../scripts/ai-validation/cases/compact-contact.mjs';
import {exercise as growth} from '../scripts/ai-validation/cases/force-budget.mjs';
import {screen} from '../scripts/ai-validation/cases/standoff.mjs';

const source=fileURLToPath(new URL('../',import.meta.url));
for(const [name,run] of [
 ['compact joint orders retain their actual formation and recheck changed opposition',columns],
 ['a mature front budgets real support for reinforcements without disbanding troops',growth],
 ['blocked fronts may secure a supplied approach without sacrificing the main garrison',screen],
])test(name,async()=>{
 const checks=await run({source});
 assert.deepEqual(Object.keys(checks).filter(k=>!checks[k]),[]);
});
