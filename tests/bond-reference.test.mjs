import {BOND_IDS} from '../data/design/bond-assignments.mjs';
import {FIELD_PARTNERS,TACTIC_BONDS} from '../data/design/field-bonds.mjs';
import {bondMoments,momentText} from '../data/design/officer-moments.mjs';
import {OFFICER_DESIGNS} from '../data/design/officers.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {BOND_DESIGNS} from '../data/design/bonds.mjs';
import {bondOverview,bondReference,bondTierText,bondRecipients} from '../bond-reference.mjs';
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
  const rally=Object.values(TACTIC_BONDS).some(rule=>rule.bonds.includes(id));
  assert.equal(rows.length,d.thresholds.length+Number(!!partners)+Number(rally)+bondMoments(id).length);
  for(const m of bondMoments(id))assert.ok(rows.some(r=>r[2]===momentText(m)));
  if(id==='bondCharm')assert.ok(rows.some(r=>r[0]==='军略重整'&&r[2].includes('一次')));
  if(partners)for(const [lead,others] of Object.entries(partners)){
   const text=rows.find(r=>r[0]==='同阵')[2];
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
