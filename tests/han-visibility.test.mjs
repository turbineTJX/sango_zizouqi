import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {exercise} from '../scripts/ai-validation/cases/han-visibility.mjs';

test('黄巾时的任命只看已知主家，选敌尊重本局公开的尊汉数值',async()=>{
 const checks=await exercise({source:fileURLToPath(new URL('../',import.meta.url))});
 assert.deepEqual(Object.entries(checks).filter(([,ok])=>!ok),[]);
});
