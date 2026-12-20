import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {baggage} from '../scripts/ai-validation/cases/tempo.mjs';
import {exercise as scouts} from '../scripts/ai-validation/cases/frontier-scouts.mjs';
import {exercise as muster} from '../scripts/ai-validation/cases/visible-muster.mjs';
import {exercise as columns} from '../scripts/ai-validation/cases/long-column.mjs';

const source=fileURLToPath(new URL('../',import.meta.url));
for(const [name,run] of [
 ['observed defenders can refill several paid units without exposing hidden officers',muster],
 ['one extra company can reduce distant losses without delaying or emptying home',columns],
 ['prepaid rations cover only the expedition and preserve other depot demand',baggage],
 ['scouts cover an approved or promising accessible front before routine exploration',scouts],
])test(name,async()=>{
 const checks=await run({source});
 assert.deepEqual(Object.keys(checks).filter(k=>!checks[k]),[]);
});
