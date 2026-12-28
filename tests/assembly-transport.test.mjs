import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {exercise} from '../scripts/ai-validation/cases/assembly-transport.mjs';

test('集结时常规运输保留计入战力的本城驻军，允许空身送粮和饥荒救急',async()=>{
 const checks=await exercise({source:fileURLToPath(new URL('../',import.meta.url))});
 assert.deepEqual(Object.keys(checks).filter(k=>checks[k]!==true),[]);
});
