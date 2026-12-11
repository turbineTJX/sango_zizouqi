import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {exercise} from '../scripts/ai-validation/cases/defense-interruption.mjs';

test('local defense preserves the main offensive unless the remaining defenders and timely relief fall short',async()=>{
 const source=fileURLToPath(new URL('../',import.meta.url));
 for(const [name,passed] of Object.entries(await exercise({source})))assert.equal(passed,true,name);
});
