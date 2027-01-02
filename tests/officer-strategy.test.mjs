import test from 'node:test';
import assert from 'node:assert/strict';
import {OFFICER_CATALOG,OFFICER_BY_ID} from '../officer-catalog.mjs';
import {strategyTraits,acceptsCommand,personalTies,serviceAffinity} from '../officer-strategy.mjs';
import {strategyRows} from '../officer-bands.mjs';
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

test('刚胆与急躁分开，默认志向不受性情牵动，人物设定优先',()=>{
 const auto=personality=>strategyTraits({personality,leadership:70});
 assert.equal(auto(3).temperament,50);
 assert.equal(auto(2).initiative,auto(4).initiative);
 for(const [name,expected] of Object.entries({
  许褚:'沉稳守成至情',于禁:'沉稳进取平常',周瑜:'冷静雄心至情',鲁肃:'冷静雄心重情',张郃:'冷静进取平常',马超:'莽撞雄心平常'
 })){
  const u=OFFICER_CATALOG.find(o=>o.name===name);
  assert.equal(strategyRows(strategyTraits(u)).map(([,v])=>v).join(''),expected,name);
 }
});
