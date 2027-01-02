import {BOND_IDS} from '../data/design/bond-assignments.mjs';
import {FIELD_PARTNERS} from '../data/design/field-bonds.mjs';
import {OFFICER_DESIGNS} from '../data/design/officers.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {BOND_DESIGNS} from '../data/design/bonds.mjs';
import {bondOverview,bondReference,bondTierText,bondRecipients,bondHolders} from '../bond-reference.mjs';
import {detailTable} from '../ui-detail-table.mjs';
test('overview and details track every design and variable threshold count',()=>{
 const before=JSON.stringify(BOND_DESIGNS),overview=bondOverview();
 assert.equal(overview.groups.reduce((n,g)=>n+g.rows.length,0),BOND_IDS.length);
 for(const [id,d] of Object.entries(BOND_DESIGNS)){
  if(!BOND_IDS.includes(id)){assert.equal(bondReference(id),null);continue;}
  const detail=bondReference(id),rows=detail.groups[0].rows;
  assert.equal(rows.filter(r=>/ 点$/.test(r[0])).length,d.thresholds.length);
  for(const [i,n] of d.thresholds.entries())assert.equal(rows.find(r=>r[0]===`${n} 点`)[2],bondTierText(d,i));
  const partners=FIELD_PARTNERS[id];
  assert.equal(rows.length,d.thresholds.length);
  const text=overview.groups.flatMap(g=>g.rows).find(r=>r[0]===d.name)[3];
  if(id==='bondCharm')assert.match(text,/策反兵力最多的一队1天.*跳过.*本场已倒戈者/);
  if(partners)for(const [lead,others] of Object.entries(partners)){
   for(const person of [lead,...others])assert.ok(text.includes(OFFICER_DESIGNS[person].name));
  }
  assert.ok(detailTable(detail).includes(bondTierText(d,0)));
  assert.doesNotMatch(detailTable(detail),/定位|稀缺性|持有武将|组阵取舍|受益部队|完整效果|成长/);
 }
 assert.equal(JSON.stringify(BOND_DESIGNS),before);assert.equal(bondReference('missing'),null);
});

test('fixed points show the basic effect and only the current special rule',()=>{
 const d=BOND_DESIGNS.bondSpear;
 assert.deepEqual(d.thresholds,[2,3,4,5,6]);assert.match(bondTierText(d,4),/20%.*齐刺/);
 assert.match(bondTierText(d,2),/第三级/);assert.doesNotMatch(bondTierText(d,2),/齐刺/);
 assert.equal(bondReference('bondSong'),null);
});

test('张飞的斗将详情只列档位，颜良与袁绍同场也不补斗将',async()=>{
 const {bondSummary,bondDetail}=await import('../bond-display.mjs');
 const detail=ids=>{
  const units=ids.map(id=>({id,name:OFFICER_DESIGNS[id].name,troops:1000}));
  return bondDetail(bondSummary(units).find(d=>d.id==='bondDuel'),units).groups[0].rows;
 };
 const rows=detail(['person-433']);
 assert.deepEqual(rows.map(r=>r[0]),['2 点','3 点 · 当前','4 点']);
 assert.doesNotMatch(JSON.stringify(rows),/颜良|袁绍/);
 assert.doesNotMatch(JSON.stringify(detail(['person-433','shao'])),/袁绍/);
 assert.deepEqual(detail(['yan','shao']),detail(['yan']));
});

test('三国本篇的羁绊持有人合并地方人物，稀有核心保留独立名单',()=>{
 const all=new Set();
 for(const id of BOND_IDS){
  const holders=bondHolders(id);
  assert.ok(holders.length<=28,id);
  assert.equal(new Set(holders.map(h=>h.id)).size,holders.length);
  for(const h of holders)all.add(h.id);
 }
 assert.equal(all.size,798);
 for(const [id,name] of [['bondEscape','向宠'],['bondFortress','刘馥'],['bondTiger','史涣'],['bondStrategist','沮授']]){
  assert.equal(bondHolders(id).find(h=>h.name===name)?.cap,1,name);
 }
 assert.deepEqual(bondHolders('bondCharm').map(h=>h.name).sort(),['貂蝉','大乔','小乔','甄氏'].sort());
});
