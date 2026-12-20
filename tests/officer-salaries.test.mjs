import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,settleCityEconomy,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {cityPayroll,officerSalary,changeOfficerGrade,setHireGrade,repayPayroll,gradeChangePenalty} from '../officer-salaries.mjs';
import {cityMaintenance} from '../economy.mjs';
import {cityBudget,cityBudgetMarkup,cityGoldCommitment,updateCityBudgetAlerts} from '../city-budget.mjs';
import {syncResourceTotals} from '../city-resources.mjs';
import {cityReserve} from '../talent-core.mjs';
import {actionCandidates} from '../domestic.mjs';
import {cityVisible,cityIntelligence,cityObservation,intelligenceWorld} from '../strategic-vision.mjs';
const zero={gold:0,grain:0,manpower:0};
function fixture(){
 const s=newCampaign(917),c=s.cities.find(c=>c.id==='xuchang'),units=c.units.slice(0,3);
 s.armies=[];s.campaign.idle=[];s.campaign.domestic.assignments=[];s.campaign.domestic.orders=[];
 for(const t of s.cities)t.units=[];
 units.forEach((u,i)=>{u.level=[1,3,10][i];u.homeCity=c.id;});c.units=units;
 return {s,c,units};
}
test('monthly salaries use officer grade independently of level for prepared, idle, marching and mission personnel once each',()=>{
 const {s,c,units}=fixture();assert.deepEqual(units.map(u=>officerSalary(s,u.id)),[45,45,45]);
 c.units=[units[0]];units[0].mission={type:'diplomacy',faction:c.owner,homeCity:c.id,location:'chenliu'};
 s.campaign.idle=[{unit:units[1],faction:c.owner,location:c.id}];units[1].troops=0;
 s.armies=[{id:'payroll-test',units:[units[2]],faction:c.owner,location:'chenliu',homeCity:c.id}];
 assert.equal(cityPayroll(s,c).gold,135);assert.equal(cityPayroll(s,c).officers.length,3);
 s.armies[0].homeCity='chenliu';assert.equal(cityPayroll(s,c).gold,135,'mixed-origin armies retain each officer home payroll');
 s.armies[0].returningOfficers=[s.campaign.idle[0]];assert.equal(cityPayroll(s,c).gold,135);
 assert.equal(s.cities.reduce((n,t)=>n+cityPayroll(s,t).gold,0),135);
 c.owner='yuan';assert.equal(s.cities.reduce((n,t)=>n+cityPayroll(s,t).gold,0),135,'away staff bill a surviving home treasury');
});
test('recurring income can fund salaries at settlement and unpaid wages carry forward without duplicate accrual',()=>{
 const {s,c}=fixture();c.gold=40;s.campaign.day=30;
 const first=settleCityEconomy(s,c,{income:zero});assert.equal(first.paidSalary,40);assert.equal(c.gold,0);assert.equal(c.payroll.arrears,95);
 assert.deepEqual(c.payroll,{arrears:95,lastTurn:3,lastDue:135,lastPaid:40});
 assert.equal(settleCityEconomy(s,c,{income:zero}).salaryDue,95);assert.equal(c.payroll.arrears,95);
 s.campaign.day=60;const second=settleCityEconomy(s,c,{income:{...zero,gold:300}});
 assert.equal(second.salaryDue,230);assert.equal(second.paidSalary,230);assert.equal(c.gold,70);assert.equal(c.payroll.arrears,0);
 assert.equal(cityMaintenance(s,c).gold,0);
});
test('budget, voluntary spending and player/AI proposals protect payroll and expose actual funding gaps',()=>{
 for(const allAI of [false,true]){
  const {s,c,units}=fixture();s.campaign.allAI=allAI;c.budget.goldReserve=0;c.gold=110;s.campaign.day=21;
  const b=cityBudget(s,c,{includeWork:false});assert.equal(b.payroll.gold,135);assert.equal(b.costs.gold,135);
  assert.equal(b.fundingShortages.gold,0,'settlement income covers wages without a false before-harvest warning');
  assert.equal(cityGoldCommitment(s,c).total,135);assert.equal(cityReserve(s,c),135);
  const a={officerId:units[0].id,cityId:c.id,direction:'construction',action:null,proposal:null};s.campaign.domestic.assignments=[a];
  assert.deepEqual(actionCandidates(s,a),[]);assert.match(cityBudgetMarkup(s,c),/月俸.*135 金/);
  c.units.forEach(u=>s.campaign.stipends[u.id].grade=5);c.gold=0;
  const shortfall=cityBudget(s,c,{includeWork:false}).fundingShortages.gold;assert.equal(shortfall,Math.max(0,540-b.income.gold));
  updateCityBudgetAlerts(s);assert.equal(c.budget.warning,shortfall?'gold':'');
 }
});
test('payroll persists with deterministic saves and rejects fractional or inconsistent debt',()=>{
 const s=newCampaign(917),c=s.cities.find(c=>c.id==='xuchang');c.gold=0;
 settleCityEconomy(s,c,{income:zero});syncResourceTotals(s);
 const saved=serializeCampaign(s);assert.equal(serializeCampaign(validateCampaign(JSON.parse(saved))),saved);
 for(const field of ['arrears','lastPaid','lastDue','lastTurn']){const bad=JSON.parse(saved);bad.cities.find(t=>t.id===c.id).payroll[field]+=.5;assert.throws(()=>validateCampaign(bad),/俸禄/);}
 const bad=JSON.parse(saved);bad.cities.find(t=>t.id===c.id).payroll.arrears++;assert.throws(()=>validateCampaign(bad),/俸禄/);
});
test('unobserved enemy payroll is absent from both city and world intelligence',()=>{
 const s=newCampaign(917,'guandu-200'),c=s.cities.find(t=>t.owner!=='cao'&&!cityVisible(s,t.id)&&!cityIntelligence(s,t.id).data);assert.ok(c);
 assert.equal(cityObservation(s,c.id).payroll,null);assert.equal(intelligenceWorld(s).cities.find(t=>t.id===c.id).payroll,null);
 c.payroll.arrears=9999;c.payroll.lastDue=9999;
 assert.equal(cityObservation(s,c.id).payroll,null);assert.equal(intelligenceWorld(s).cities.find(t=>t.id===c.id).payroll,null);
});

test('the first two harvests only reserve salary, the third charges it once even after relocation',()=>{
 const {s,c,units}=fixture();c.budget.goldReserve=0;c.gold=500;
 for(const [day,reserved,paid] of [[10,45,0],[20,90,0],[30,0,135]]){
  s.campaign.day=day;
  const b=cityBudget(s,c,{includeWork:false});
  assert.equal(b.payroll.reserved,reserved);assert.equal(b.payroll.due,paid);
  assert.equal(b.costs.gold,paid);assert.equal(b.reserve.gold,reserved);
  assert.equal(cityGoldCommitment(s,c).total,reserved+paid);
  assert.equal(settleCityEconomy(s,c,{income:zero}).paidSalary,paid);
 }
 const other=s.cities.find(t=>t.id!==c.id&&t.owner===c.owner);
 other.units=[c.units.pop()];other.gold=100;
 assert.equal(settleCityEconomy(s,other,{income:zero}).paidSalary,0);
 assert.equal(c.gold,365);assert.equal(units.length,2);
});
test('three full months in arrears cost 4, 6 and 8 loyalty, repayment only restores half once',()=>{
 const {s,c,units}=fixture(),id=units[1].id;c.gold=0;s.campaign.domestic.loyalty[id]=85;
 for(const [day,loyalty] of [[30,81],[60,75],[90,67]]){
  s.campaign.day=day;settleCityEconomy(s,c,{income:zero});
  assert.equal(s.campaign.domestic.loyalty[id],loyalty);
  assert.equal(s.campaign.stipends[id].arrears,45*day/30);
 }
 assert.equal(s.campaign.stipends.cao.loss,0);
 s.campaign.day=91;c.gold=404;assert.ok(repayPayroll(s,c.id));c.gold=405;
 assert.equal(repayPayroll(s,c.id),null);assert.equal(c.gold,0);assert.equal(cityPayroll(s,c).arrears,0);
 assert.equal(s.campaign.domestic.loyalty[id],76);assert.ok(repayPayroll(s,c.id));
 assert.equal(s.campaign.domestic.loyalty[id],76);
});
test('unpaid amounts follow the officer, only the shortfall affects loyalty and a new faction does not inherit debt',()=>{
 const {s,c,units}=fixture(),id=units[1].id;c.gold=69;s.campaign.day=30;
 s.campaign.domestic.loyalty[id]=85;settleCityEconomy(s,c,{income:zero});
 assert.equal(s.campaign.domestic.loyalty[id],83);assert.equal(s.campaign.stipends[id].arrears,22);
 const other=s.cities.find(t=>t.id!==c.id&&t.owner===c.owner);
 other.units=[c.units.splice(1,1)[0]];
 assert.equal(cityPayroll(s,other).arrears,22);assert.equal(cityPayroll(s,c).arrears,44);
 other.owner='yuan';assert.equal(cityPayroll(s,other).arrears,0);
});
test('a broken entry agreement costs an extra 15 once, promotion cannot farm loyalty',()=>{
 const {s,c,units}=fixture(),id=units[1].id;
 setHireGrade(s,id,c.owner,4);s.campaign.domestic.loyalty[id]=85;
 assert.equal(gradeChangePenalty(s,id,3),27);
 assert.ok(changeOfficerGrade(s,'cao',5));assert.ok(changeOfficerGrade(s,id,6));
 assert.equal(changeOfficerGrade(s,id,3),null);assert.equal(s.campaign.domestic.loyalty[id],58);
 assert.equal(changeOfficerGrade(s,id,4),null);assert.equal(s.campaign.domestic.loyalty[id],58);
 assert.equal(gradeChangePenalty(s,id,3),12);
 setHireGrade(s,id,c.owner,4);s.campaign.day+=90;assert.equal(gradeChangePenalty(s,id,3),12);
 s.campaign.phase='executing';assert.ok(changeOfficerGrade(s,id,2));
});
test('save and intelligence distinguish personal arrears from the last city receipt',()=>{
 const s=newCampaign(917,'guandu-200'),c=s.cities.find(c=>c.id==='xuchang'),id=c.units[0].id;
 s.campaign.day=30;s.campaign.phase="executing";s.campaign.domestic.lastFinishedDay=s.campaign.talent.lastDay=29;s.turn=3;c.gold=0;settleCityEconomy(s,c,{income:zero});syncResourceTotals(s);
 const raw=serializeCampaign(s),copy=validateCampaign(JSON.parse(raw));
 assert.deepEqual(cityPayroll(copy,c).arrears,cityPayroll(s,c).gold);
 assert.ok(!Object.hasOwn(intelligenceWorld(s,'yuan').campaign.stipends,id));
 for(const update of [{grade:6},{months:-1},{arrears:.5},{loss:-1},{since:31}]){
  const bad=JSON.parse(raw);Object.assign(bad.campaign.stipends[id],update);assert.throws(()=>validateCampaign(bad),/官阶|欠俸/);
 }
});