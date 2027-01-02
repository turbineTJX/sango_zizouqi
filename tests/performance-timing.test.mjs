import test from 'node:test';
import assert from 'node:assert/strict';
import {checkTiming} from '../scripts/performance-budgets.mjs';

test('性能回归保留慢样本，不按耗时决定成败',()=>{
 for(const ms of [0,16.7,497.2,120000])assert.doesNotThrow(()=>checkTiming('sample',ms));
});

test('漏测和无效耗时不能当作有效性能记录',()=>{
 for(const ms of [undefined,null,'20',NaN,Infinity,-1])assert.throws(()=>checkTiming('sample',ms),/sample missing or invalid/);
});
