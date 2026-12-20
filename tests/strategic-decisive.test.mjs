import assert from 'node:assert/strict';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {exercise as ledger} from '../scripts/ai-validation/cases/assault-ledger.mjs';
import {launch,sortie} from '../scripts/ai-validation/cases/decisive.mjs';

const source=fileURLToPath(new URL('../',import.meta.url));
for(const [name,run] of [
 ['an occupation can draw on two real roads without borrowing committed grain',ledger],
 ['two funded columns set a common contact day against the remaining city',launch],
 ['local garrison duty can engage a visible field army on its own approach',sortie],
])test(name,async()=>{
 const checks=await run({source});
 assert.deepEqual(Object.keys(checks).filter(k=>!checks[k]),[]);
});
