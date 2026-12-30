import test from 'node:test';
import assert from 'node:assert/strict';
import {OFFICER_CATALOG,OFFICER_BY_ID} from '../officer-catalog.mjs';
import {strategyTraits,acceptsCommand,personalTies,serviceAffinity} from '../officer-strategy.mjs';
import {officerProfileMarkup} from '../officer-roster.mjs';

test('全名册统一三项战略倾向，缺省值、手动零值及人物资料一致',()=>{
 for(const u of OFFICER_CATALOG){
  const values=strategyTraits(u);
  assert.deepEqual(Object.keys(values),['temperament','initiative','attachment']);
  assert.ok(Object.values(values).every(n=>Number.isInteger(n)&&n>=0&&n<=100),u.id);
 }
 const edited={strategyTraits:{initiative:0,temperament:0,attachment:0}};
 assert.deepEqual(strategyTraits(edited),edited.strategyTraits);
 const html=officerProfileMarkup(OFFICER_BY_ID.cao);
 for(const label of ['性情','志向','情义'])assert.ok(html.includes(label));
});

test('同一人只改一个维度，分别影响受命意愿、共事意愿和故交权重',()=>{
 const n={initiative:50,temperament:50,attachment:50};
 assert.ok(!acceptsCommand({...n,initiative:0},80)&&acceptsCommand({...n,initiative:100},80));
 assert.ok(!acceptsCommand({...n,initiative:100},40));
 assert.ok(serviceAffinity({...n,attachment:90},{...n,attachment:90},50)>serviceAffinity({...n,attachment:90},{...n,attachment:10},50));
 assert.equal(serviceAffinity(n,{...n,initiative:0},50),0);
 assert.equal(serviceAffinity(n,n,50),serviceAffinity({...n,temperament:100},n,50));
 assert.ok(personalTies({...n,attachment:90},80)>personalTies({...n,attachment:20},80));
 assert.equal(personalTies({...n,attachment:90},50),0);
});
