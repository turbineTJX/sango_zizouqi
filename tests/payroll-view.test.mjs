import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign} from '../strategic-campaign.mjs';
import {cityBudget} from '../city-budget.mjs';
import {cityIncomeBreakdown,cityMaintenance} from '../economy.mjs';
import {cityFinanceMarkup,factionFinanceMarkup} from '../finance-view.mjs';
import {factionDirectoryMarkup} from '../faction-directory.mjs';
import {campaignInfoMarkup} from '../campaign-info.mjs';
import {cityPayroll,gradeSalary,changeOfficerGrade,setHireGrade,settleStipends,repayPayroll} from '../officer-salaries.mjs';
import {gradeLabel,payrollConfirmation,arrearsAlert} from '../payroll-view.mjs';
import {localTalentLink,proposedPay,talentPanel} from '../talent-view.mjs';
import {expectedGrade} from '../talent-core.mjs';
import {readyTalent} from './helpers/talent.mjs';

const ledger=(s,query='')=>factionDirectoryMarkup(s,'officer',{tab:'payroll',query});
const officer=(s,id)=>campaignInfoMarkup(s,{type:'officer',id,page:'基本'}).body;
const fmt=n=>n.toLocaleString('zh-CN');

test('薪册和官阶仅展示己方。筹划期的升降预览包含违诺扣减，浏览不改存档',()=>{
 const s=newCampaign(41),id='jia',c=s.cities.find(c=>c.id==='xuchang');
 setHireGrade(s,id,'cao',4);
 const before=serializeCampaign(s),list=ledger(s,'郭嘉');
 assert.equal(list.match(/data-payroll-officer=/g).length,1);
 assert.match(list,/data-payroll-grade="jia"/);
 assert.match(ledger(s,'许昌'),/data-payroll-officer="jia"/);
 assert.doesNotMatch(ledger(s),/data-payroll-grade="cao"|data-payroll-officer="shao"/);
 assert.match(officer(s,id),/月俸 90 金/);
 assert.doesNotMatch(officer(s,'shao'),/官阶与月俸|data-payroll-grade/);
 assert.match(payrollConfirmation(s,'payroll-grade',{id,grade:5}).consequence,/升阶不直接增加忠诚/);
 assert.match(payrollConfirmation(s,'payroll-grade',{id,grade:3}).consequence,/忠诚 忠心 → 动摇.*违诺/);
 assert.equal(serializeCampaign(s),before);
 assert.equal(changeOfficerGrade(s,id,3),null);
 assert.match(officer(s,id),/月俸 45 金/);
 assert.match(payrollConfirmation(s,'payroll-grade',{id,grade:2}).consequence,/忠诚 下降（仍为动摇）/);
 s.campaign.allAI=true;
 assert.doesNotMatch(ledger(s)+officer(s,id)+cityFinanceMarkup(s,c),/data-payroll-grade|payroll-repay/);
 assert.ok(payrollConfirmation(s,'payroll-grade',{id,grade:2}).error);
});

test('薪册、各项预算和实际欠薪使用同一份记录，预留与本期应发分别展示',()=>{
 const s=newCampaign(41),c=s.cities.find(c=>c.id==='xuchang');
 const income=cityIncomeBreakdown(s,c);
 assert.ok(income.seatGold>0);
 for(const day of [1,11,21]){
  s.campaign.day=day;
  const b=cityBudget(s,c),p=cityPayroll(s,c),html=cityFinanceMarkup(s,c);
  assert.ok(html.includes('含治所收入 '+fmt(income.seatGold)+' 金'));
  assert.ok(html.includes('月俸 '+fmt(p.gold)+' 金'));
  assert.ok(html.includes(day===21?'本旬应发 '+fmt(p.gold)+' 金':'本旬累计预留 '+fmt(p.reserved)+' 金'));
  assert.ok(html.includes('<dt>驻军维持费</dt><dd>'+fmt(cityMaintenance(s,c).troopsGold)+'</dd>'));
  assert.equal(Object.values(b.byKind).reduce((a,n)=>a+n,0),b.work);
  for(const [k,label] of Object.entries({development:'建设与科研',civil:'日常内政',military:'军务与武备',talent:'人才事务'}))
   assert.ok(html.includes('<dt>'+label+'</dt><dd>'+fmt(b.byKind[k])+'</dd>'));
  assert.equal(b.costs.gold,Math.ceil(b.work+b.training+b.fees+b.debt+b.cargo+cityMaintenance(s,c).troopsGold+p.due));
 }
 s.campaign.day=30;
 const {salaryArrears}=settleStipends(s,c,0);
 assert.ok(salaryArrears>0);
 s.campaign.day=31;
 assert.match(cityFinanceMarkup(s,c),/欠薪会降低忠诚/);
 assert.match(factionFinanceMarkup(s,'cao'),/欠薪会降低忠诚/);
 assert.match(arrearsAlert(s),/data-page="收支预算">许昌欠薪/);
 const action=payrollConfirmation(s,'payroll-repay',{city:c.id});
 assert.equal(action.data.amount,salaryArrears);
 const gold=c.gold;
 assert.equal(repayPayroll(s,c.id),null);
 assert.equal(c.gold,gold-salaryArrears);
 assert.doesNotMatch(cityFinanceMarkup(s,c),/payroll-repay/);
 assert.equal(arrearsAlert(s),'');
});

test('人才线索展示自动议定的官阶与月俸，线索失效后不再报价',()=>{
 const s=newCampaign(41),c=s.cities.find(c=>c.id==='xuchang'),p=readyTalent(s,c.id);
 const grade=expectedGrade(s,p.id,c.owner),pick={key:'hire',targetId:p.id};
 const before=serializeCampaign(s);
 assert.deepEqual(proposedPay(s,pick),[gradeLabel(grade),gradeSalary(grade)+' 金']);
 assert.match(localTalentLink(s,c),/拟授官阶/);
 assert.ok(talentPanel(s).includes('<td>'+gradeLabel(grade)+'</td><td>'+gradeSalary(grade)+'</td>'));
 assert.equal(serializeCampaign(s),before);
 s.campaign.talent.knowledge[c.owner][p.id].locationConfirmed=false;
 assert.equal(proposedPay(s,pick),null);
 assert.doesNotMatch(localTalentLink(s,c),/拟授官阶/);
});
