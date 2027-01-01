import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceCampaignDay,beginExecution,newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {assignDomestic,cancelDomestic,reconcileDomestic,setDomesticAutoApprove,cityFoodReserve} from '../domestic.mjs';
import {setCityBudget} from '../city-budget.mjs';
import {cityDailyFood} from '../city-logistics.mjs';
import {grainCapacity,syncResourceTotals} from '../city-resources.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
import {cityFinanceMarkup,factionFinanceMarkup} from '../finance-view.mjs';
import {harvestStripMarkup,outcomeReportData} from '../reward-presentation.mjs';

function startTurn(seed,cityId,direction,reserve,value){
 const s=newCampaign(seed),city=s.cities.find(c=>c.id===cityId);
 // These purchase cases exercise the second convoy's partial refund. Preserve
 // the original 1,250 empty places before rations, including after expansion.
 if(direction==='agriculture'){
  city.grain=grainCapacity(city)-1250;
  syncResourceTotals(s);
 }
 assert.equal(setDomesticAutoApprove(s,true),null);
 assert.equal(setCityBudget(s,city.id,reserve,value),null);
 const people=cityPersonnel(s,city.id).filter(o=>!o.unit.mission&&o.unit.id!==city.governor).slice(0,3);
 for(const {unit} of people)assert.equal(assignDomestic(s,city.id,direction,unit.id),null);
 assert.equal(beginExecution(s),null);
 return {s,city};
}

function advanceTo(s,day){
 while(s.campaign.day<day)assert.ok(advanceCampaignDay(s).dayEnded);
}

function outcomes(s,city,key){
 return s.campaign.activity.nodes.filter(n=>n.cityId===city.id&&n.key===key&&['complete','failure'].includes(n.phase));
}

function checkFinanceRow(html,resource,recurring,immediate){
 const cells=[recurring,immediate,recurring+immediate].map(n=>'<td>'+n.toLocaleString('zh-CN')+'</td>').join('');
 assert.ok(html.replace(/<(?!\/?(?:tr|th|td)\b)[^>]*>/g,'').includes('<tr><th>'+resource+'</th>'+cells+'</tr>'),resource+' ledger row '+cells);
}

function checkLedger(s,city,resource,label,recurring,immediate){
 const receipt=s.campaign.activity.nodes.findLast(n=>n.phase==='harvest').result;
 const row=receipt.cities.find(c=>c.id===city.id);
 assert.equal(row.credited[resource],recurring);
 assert.equal(row.work[resource],immediate);
 assert.equal(receipt.work[resource],receipt.cities.reduce((sum,c)=>sum+c.work[resource],0));
 checkFinanceRow(cityFinanceMarkup(s,city),label,recurring,immediate);
 checkFinanceRow(factionFinanceMarkup(s,city.owner),label,receipt.recurring[resource],receipt.work[resource]);
 const strip=harvestStripMarkup(s),cityTotal=(recurring+immediate).toLocaleString('zh-CN');
 assert.ok(strip.split('<td>'+city.name+'</td>')[1].split('</tr>')[0].includes('<td>+'+cityTotal+'</td>'));
 const quantities=r=>r.gold+'金、'+r.grain+'粮、'+r.manpower+'预备兵';
 const cityReport=s.campaign.turnReports.find(r=>r.turn===receipt.turn).items.find(t=>t.startsWith(city.name+'：'));
 assert.ok(cityReport.includes('旬末入库'+quantities(row.credited)+'；即时入库'+quantities(row.work)),cityReport);
 return row;
}

test('seed 645 records both purchased grain deliveries, preserves the partial refund and credits no production or cash income for the purchase',()=>{
 const {s,city}=startTurn(645,'chenliu','agriculture','grainReserve',100000);
 advanceTo(s,10);
 const buys=s.campaign.domestic.assignments.filter(a=>a.cityId===city.id&&a.action?.key==='buy');
 assert.deepEqual(buys.map(a=>a.action.cost),[330,330]);
 const gold=city.gold,grain=city.grain,rations=cityDailyFood(s,city);
 advanceTo(s,11);
 const events=outcomes(s,city,'buy');
 assert.deepEqual(events.map(n=>[n.result.actual,n.result.spent]),[[1200,330],[1070,298]]);
 assert.equal(city.grain,grain-rations+2270);
 assert.equal(city.gold,gold+32+260-city.payroll.lastPaid);
 assert.equal(city.domestic.production.grain,0);
 const row=checkLedger(s,city,'grain','粮',0,2270);
 assert.equal(row.work.gold,0);
 assert.deepEqual(events.map(n=>[n.result.prepaid,n.result.refund,n.result.resourceCredit]),[
  [330,0,{gold:0,grain:1200,manpower:0}],[330,32,{gold:0,grain:1070,manpower:0}]
 ]);
 const facts=new Map(outcomeReportData(s,events[1]).facts.map(f=>[f.label,f.value]));
 assert.deepEqual(['预付费用','实际入库粮','本次净费用','退回费用'].map(label=>facts.get(label)),['330金','1,070','298金','32金']);
 const saved=serializeCampaign(s),restored=validateCampaign(JSON.parse(saved));
 checkLedger(restored,restored.cities.find(c=>c.id===city.id),'grain','粮',0,2270);
 assert.equal(serializeCampaign(restored),saved);
});

test('two sales credit their actual net cash alongside market work while grain sold and commission are spent once',()=>{
 const {s,city}=startTurn(98112,'xuchang','commerce','goldReserve',1000000);
 advanceTo(s,10);
 const gold=city.gold,grain=city.grain,rations=cityDailyFood(s,city);
 advanceTo(s,11);
 const sales=outcomes(s,city,'sell');
 assert.deepEqual(sales.map(n=>[n.result.actual,n.result.spent]),[[1200,30],[1200,30]]);
 assert.equal(outcomes(s,city,'fair')[0].result.actual,225);
 assert.equal(city.domestic.production.gold,225);
 assert.equal(city.gold,gold+225+186*2+615-city.payroll.lastPaid);
 assert.equal(city.grain,grain-rations-2400+2352);
 const row=checkLedger(s,city,'gold','金',615,225+186*2);
 assert.equal(row.work.grain,0);
 for(const {result} of sales){
  assert.equal(result.saleGross,216);
  assert.deepEqual(result.resourceCredit,{gold:186,grain:0,manpower:0});
 }
 const facts=new Map(outcomeReportData(s,sales[0]).facts.map(f=>[f.label,f.value]));
 assert.deepEqual(['售出粮食','货款','扣除手续费','实际入库金'].map(label=>facts.get(label)),['1,200粮','216金','30金','186']);
});

test('cancelled domestic trades return only actual unspent purchase funding and leave the harvest free of trade income',()=>{
 for(const key of ['buy','sell']){
  const {s,city}=key==='buy'?startTurn(645,'chenliu','agriculture','grainReserve',100000):startTurn(98112,'xuchang','commerce','goldReserve',1000000);
  advanceTo(s,10);
  const gold=city.gold,grain=city.grain;
  const active=s.campaign.domestic.assignments.filter(a=>a.cityId===city.id&&a.action?.key===key);
  assert.equal(active.length,2);
  for(const a of active)cancelDomestic(s,a.officerId);
  const cancellations=s.campaign.activity.nodes.filter(n=>n.phase==='cancel'&&n.key===key&&n.cityId===city.id);
  assert.deepEqual(cancellations.map(n=>[n.result.spent,n.result.refund]),key==='buy'?[[30,300],[30,300]]:[[0,0],[0,0]]);
  assert.equal(city.gold,gold+(key==='buy'?600:0));
  assert.equal(city.grain,grain);
  advanceTo(s,11);
  const row=s.campaign.activity.nodes.findLast(n=>n.phase==='harvest').result.cities.find(c=>c.id===city.id);
  assert.deepEqual(row.work,{gold:key==='sell'?225:0,grain:0,manpower:0});
 }
});

test('a partial and a failed purchase on the same day credit only delivered food and record both actual refunds',()=>{
 const {s,city}=startTurn(645,'chenliu','agriculture','grainReserve',100000);
 advanceTo(s,10);
 s.campaign.domestic.incidents.enabled=false;
 s.campaign.domestic.seed=28;
 const gold=city.gold,grain=city.grain,rations=cityDailyFood(s,city);
 advanceTo(s,11);
 const events=outcomes(s,city,'buy');
 assert.deepEqual(events.map(n=>[n.phase,n.result.actual,n.result.prepaid,n.result.refund,n.result.spent]),[
  ['failure',540,330,165,165],['failure',0,330,300,30]
 ]);
 assert.deepEqual(events[0].result.resourceCredit,{gold:0,grain:540,manpower:0});
 assert.equal(city.gold,gold+165+300+260-city.payroll.lastPaid);
 assert.equal(city.grain,grain-rations+540+1730);
 assert.equal(checkLedger(s,city,'grain','粮',1730,540).work.gold,0);
});

test('when only 310 grain is left for two promised sales, only the first 25 net gold enters the ledger',()=>{
 const {s,city}=startTurn(98112,'xuchang','commerce','goldReserve',1000000);
 advanceTo(s,10);
 const rations=cityDailyFood(s,city),grain=city.grain,gold=city.gold;
 const protection=cityFoodReserve(s,city,20);
 city.budget.grainReserve=grain-rations-protection-310;
 advanceTo(s,11);
 assert.deepEqual(outcomes(s,city,'sell').map(n=>[n.result.actual,n.result.saleGross,n.result.spent]),[[310,55,30],[0,0,0]]);
 const row=checkLedger(s,city,'gold','金',615,225+25);
 assert.equal(city.gold,gold+225+25+615-city.payroll.lastPaid);
 assert.equal(city.grain,grain-rations-310+row.credited.grain);
 assert.equal(city.grain-row.credited.grain,city.budget.grainReserve+protection);
});

test('losing a city cancels its purchases without reporting refunds to the previous owner',()=>{
 const {s,city}=startTurn(645,'chenliu','agriculture','grainReserve',100000);
 const gold=city.gold,grain=city.grain;
 city.owner='yuan';
 reconcileDomestic(s);
 const cancelled=s.campaign.activity.nodes.filter(n=>n.cityId===city.id&&n.key==='buy'&&n.phase==='cancel');
 assert.deepEqual(cancelled.map(n=>[n.result.prepaid,n.result.refund,n.result.spent]),[[330,0,330],[330,0,330]]);
 assert.ok(cancelled.every(n=>!n.text.includes('退回未使用费用300金')));
 assert.equal(city.gold,gold);
 assert.equal(city.grain,grain);
});

test('a missing settlement receipt fails validation even when the report text gives the price',()=>{
 const {s,city}=startTurn(98112,'xuchang','commerce','goldReserve',1000000);
 advanceTo(s,11);
 const saved=JSON.parse(serializeCampaign(s)),sale=outcomes(saved,city,'sell')[0];
 delete sale.result.saleGross;
 delete sale.result.resourceCredit;
 const before=JSON.stringify(saved);
 assert.throws(()=>validateCampaign(saved),/粮食交易/);
 assert.equal(JSON.stringify(saved),before);
});
