import test from 'node:test';
import assert from 'node:assert/strict';
import {ECONOMY_RULES} from '../data/design/economy-rules.mjs';
import {directWorkTrial} from '../scripts/economy-balance-lib.mjs';
import {VALIDATION_SEEDS,collectWorkSamples,scanValues,summarizeWork,impliedValues,tradeQuoteRange,formationProbes,reserveHoldingProbe,workValue} from '../scripts/economy-valuation-lib.mjs';

test('resource price fitting measures the deliberate military production premium',()=>{
 const samples=collectWorkSamples(VALIDATION_SEEDS.slice(0,8),['fair','cultivate','recruit']),ranked=scanValues(samples);
 assert.equal(ranked.length,17738);
 for(const row of summarizeWork(samples,ECONOMY_RULES.value)){const value=key=>row.commands.find(c=>c.key===key).perCalendarDay;assert.ok(Math.abs(value('fair')/value('cultivate')-1)<.1);assert.ok(value('recruit')>value('fair'));}
 for(const row of impliedValues(samples)){assert.ok(Math.abs(row.grain-ECONOMY_RULES.value.grain)<.01);assert.ok(row.manpower<ECONOMY_RULES.value.manpower);}
 assert.ok(summarizeWork(samples,{gold:1,grain:.25,manpower:.8}).some(r=>r.coreSpread>.15));
});
test('short medical work has an early result, but no second ordinary action before the next turn',()=>{
 const r=directWorkTrial(9001,60,'heal');assert.equal(r.activeDays,5);assert.equal(r.cycleDays,10);
 assert.equal(r.sameTurnRestarted,false);
 const summary=summarizeWork([r],ECONOMY_RULES.value)[1].commands[0];
 assert.equal(summary.perActiveDay,summary.perCalendarDay*2);
});
test('medical valuation counts recovered reserves once regardless of their original equipment',()=>{
 const spear=directWorkTrial(9001,60,'heal'),cavalry=directWorkTrial(9001,60,'heal',{patientType:'cavalry'});
 assert.equal(spear.healed,cavalry.healed);assert.ok(spear.healed>0);
 assert.equal(spear.delta.manpower,spear.healed);
 assert.deepEqual(cavalry.delta,spear.delta);
 assert.equal(workValue(spear,ECONOMY_RULES.value),spear.healed*ECONOMY_RULES.value.manpower-30-200*ECONOMY_RULES.value.grain);
});
test('actual grain buying and selling retain a cash spread independently of demand valuation',()=>{
 const samples=collectWorkSamples(VALIDATION_SEEDS.slice(0,8),['buy','sell']),quotes=tradeQuoteRange(samples);
 assert.ok(quotes.buy.length>0&&quotes.sell.length>0);
 assert.ok(Math.max(...quotes.sell.map(r=>r.effectivePrice))<Math.min(...quotes.buy.map(r=>r.effectivePrice)));
});
test('equal-value gifts only improve real formation when they address the limiting resource',()=>{
 const rows=formationProbes(ECONOMY_RULES.value);
 for(const r of rows){
  assert.equal(r.error,null);
  const base=rows.find(b=>b.type===r.type&&b.missing===r.missing&&b.grant==='none');
  if(r.missing==='none'||r.missing==='grain'||r.grant!==r.missing)assert.equal(r.formed,base.formed);
  else assert.ok(r.formed>base.formed);
  assert.equal(r.spent.manpower,r.formed);assert.equal(r.spent.grain,0);
 }
});
test('unformed reserve holding never consumes food, money or reserve manpower',()=>{
 const rows=reserveHoldingProbe();assert.ok(rows.every(r=>r.remaining===1000&&r.paidGold===0&&r.grain===0));
});
