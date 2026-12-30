import test from 'node:test';
import assert from 'node:assert/strict';
import {OFFICER_BANDS,bandLabel,bandOptions,loyaltyLoss,relationChange,strategyRows,valueForBand} from '../officer-bands.mjs';
import {OFFICER_BY_ID} from '../officer-catalog.mjs';
import {officerEdit,validateOfficerDocument} from '../officer-library-data.mjs';
import {acceptsCommand} from '../officer-strategy.mjs';
import {relationshipKey} from '../relationships.mjs';
import {relationshipMatrix} from '../combat-comparison.mjs';
import {relationshipEditorMarkup} from '../officer-roster.mjs';

test('性情、志向、情义和两种人心各有五个两字档，临界值进入新档',()=>{
 const bounds={temperament:[0,20,40,60,80],initiative:[0,20,40,60,80],attachment:[0,20,40,60,80],loyalty:[0,40,60,80,95],relationship:[0,21,40,60,70]};
 for(const [key,starts] of Object.entries(bounds)){
  const {labels}=OFFICER_BANDS[key];
  assert.equal(new Set(labels).size,5);
  for(const [i,low] of starts.entries()){
   const high=(starts[i+1]??101)-1;
   assert.match(labels[i],/^\p{Script=Han}{2}$/u);
   assert.equal(bandLabel(key,low),labels[i]);
   assert.equal(bandLabel(key,high),labels[i]);
   assert.equal(bandOptions(key,low),bandOptions(key,high));
   assert.doesNotMatch(bandOptions(key,low),/\d/);
   assert.equal(valueForBand(key,labels[i],low),low);
   assert.equal(valueForBand(key,labels[i],high),high);
   assert.equal(bandLabel(key,valueForBand(key,labels[i])),labels[i]);
  }
  assert.equal(bandLabel(key,undefined),'—');
  assert.ok(Number.isNaN(valueForBand(key,'未知')));
 }
 assert.deepEqual(strategyRows({temperament:0,initiative:50,attachment:100}),[['性情','冷静'],['志向','随势'],['情义','至情']]);
 assert.equal(bandLabel('temperament',100),'莽撞');
});

test('交情表和关系编辑器隐藏档内差异，同档和跨档反馈只说明方向或档位',()=>{
 const units=[OFFICER_BY_ID.cao,OFFICER_BY_ID.liao],key=relationshipKey('cao','liao');
 const render=value=>{
  const s={relationshipTypes:{[key]:'liked'},relationshipScores:{[key]:value}};
  return [relationshipMatrix(s,units),relationshipEditorMarkup('cao','liao',s.relationshipScores,false,s.relationshipTypes)];
 };
 const first=render(70);
 for(const html of first)assert.match(html,/亲密/);
 assert.deepEqual(first,render(79));
 assert.equal(relationChange({before:50,after:36}),'泛泛 → 疏远');
 assert.equal(loyaltyLoss(85,3),'忠诚 下降（仍为忠心）');
 assert.equal(loyaltyLoss(85,6),'忠诚 忠心 → 安分');
});

test('受命直接考虑志向和情义，性情独立，手动档案不再接受汉室维度',()=>{
 const traits={initiative:40,attachment:0,temperament:0};
 assert.equal(acceptsCommand(traits,80),false);
 assert.equal(acceptsCommand({...traits,temperament:100},80),false);
 assert.equal(acceptsCommand({...traits,attachment:100},80),true);
 assert.equal(acceptsCommand({...traits,initiative:100},80),true);
 assert.throws(()=>validateOfficerDocument({...officerEdit(OFFICER_BY_ID.cao),strategyTraits:{initiative:40,attachment:0,han:50}}));
});
