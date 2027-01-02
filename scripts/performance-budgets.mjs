import assert from 'node:assert/strict';

// Timings are observations for comparisons on the same device. Only invalid
// or missing samples fail verification, regardless of how slow the run was.
export function checkTiming(metric,ms){
 assert.ok(Number.isFinite(ms)&&ms>=0,metric+' missing or invalid: '+ms);
}

export const PERFORMANCE_BUDGETS=Object.freeze({
 growth:{averageBytesPerDay:250*1024,maxSaveBytes:256*1024*1024}
});
