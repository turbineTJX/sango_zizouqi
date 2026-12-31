import {metricLabel,capacityLine,trend} from './visual-metrics.mjs';
import {columnHeaders} from './column-help.mjs';
import {campaignDate} from './national-scenarios.mjs';
import {cityBudget,cityBudgetMarkup} from './city-budget.mjs';
import {citySupplyBudgets,forecastArmySupply} from './city-logistics.mjs';
import {cityIncomeBreakdown,cityMaintenance,cityWorkLimit,cityWorkRemaining} from './economy.mjs';
import {cityPayrollMarkup} from './payroll-view.mjs';
import {playerFaction,isPlayerControlled} from './player-faction.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Math.round(n).toLocaleString('zh-CN');
const signed=n=>(n>0?'+':'')+fmt(n);
const resources=[['gold','金'],['grain','粮'],['manpower','预备兵']];
const sum=(rows,key)=>rows.reduce((n,row)=>n+row[key],0);
const editable=(s,c)=>!s.finished&&!s.campaign.allAI&&(s.campaign.phase==='planning'||s.campaign.domestic.assignments.some(a=>a.cityId===c?.id&&a.proposal));
const cityLink=c=>`<button class="personnel-name" data-action="campaign-info-detail" data-kind="city" data-id="${esc(c.id)}" data-page="收支预算">${esc(c.name)}</button>`;

function actualFinanceMarkup(s,city=null){
 const receipt=s.campaign.activity.nodes.findLast(n=>n.phase==='harvest'&&n.faction===playerFaction(s));
 if(!receipt)return '<section class="finance-actual"><h3>旬末结算</h3><p class="muted">尚无已结算旬记录。</p></section>';
 const r=receipt.result,row=city?r.cities.find(c=>c.id===city.id):null;
 if(city&&!row)return `<section class="finance-actual"><h3>${campaignDate(s,{turn:r.turn,period:true})}结算</h3><p class="muted">暂无本城结算记录。</p></section>`;
 const credited=city?row.credited:r.recurring,work=city?row.work:r.work;
 const table=`<div class="personnel-table-wrap"><table class="personnel-table"><thead><tr><th>资源</th><th>旬末入库</th><th title="经营、粮食交易与纪事实际入库">即时入库</th><th>合计</th></tr></thead><tbody>${resources.map(([key,name])=>`<tr><th>${metricLabel(name)}</th><td>${fmt(credited[key])}</td><td>${fmt(work[key])}</td><td>${fmt(credited[key]+work[key])}</td></tr>`).join('')}</tbody></table></div>`;
 const payroll=city&&city.payroll.lastTurn===r.turn?`<p>薪金本旬实发 ${fmt(city.payroll.lastPaid)} 金 · 结算时欠薪 ${fmt(city.payroll.arrears)} 金</p>`:'';
 const change=r.turnNet??r.net;
 const net=!city&&change?`<p class="finance-net">${r.turnNet?"全旬":"执行期"}城仓净变化　${resources.map(([key,name])=>`${metricLabel(name)}<span class="flow-change ${change[key]<0?"loss":change[key]>0?"gain":""}">${trend(change[key])}${signed(change[key])}</span>`).join(' · ')}</p>`:'';
 const report=!city?s.campaign.turnReports.find(report=>report.turn===r.turn):null;
 const details=report?`<details><summary>旬末收支明细</summary>${report.items.map(text=>`<p>${esc(text)}</p>`).join('')}</details>`:'';
 return `<section class="finance-actual"><h3>${campaignDate(s,{turn:r.turn,period:true})}结算</h3>${table}${payroll}${net}${details}</section>`;
}

export function cityProductionMarkup(s,c){
 const income=cityIncomeBreakdown(s,c);
 const columns=resources.map(([key,name])=>`<th scope="col">${metricLabel(name)}</th>`).join('');
 const row=(name,cell)=>`<tr><th scope="row">${name}</th>${resources.map(([key])=>`<td class="numeric">${cell(key)}</td>`).join('')}</tr>`;
 const remaining=key=>{
  const left=cityWorkRemaining(s,c,key),limit=cityWorkLimit(s,c,key);
  return fmt(left)+' / '+fmt(limit)+capacityLine(Math.round(left),Math.round(limit));
 };
 return `<details class="finance-production"><summary>产出明细</summary>
 <div class="personnel-table-wrap"><table class="personnel-table production-grid"><thead><tr><th>项目</th>${columns}</tr></thead><tbody>
 ${row('建设收入／旬',k=>fmt(income.base[k]))}
 ${row('经营加成／旬',k=>fmt(income.governor[k]+income.management[k]))}
 ${row('本旬运营入库',k=>fmt(income.work[k]))}
 ${row('本旬剩余产能',remaining)}
 </tbody></table></div><p>运营入库占用产能。${income.seatGold?'建设收入含治所收入 '+fmt(income.seatGold)+' 金。':''}</p></details>`;

}

function spendingMarkup(s,rows){
 const amounts=read=>fmt(rows.reduce((n,{budget,city})=>n+read(budget,city),0));
 const items=[
  ['建设与科研',b=>b.byKind.development],['日常内政',b=>b.byKind.civil],
  ['军务与武备',b=>b.byKind.military],['人才事务',b=>b.byKind.talent],
  ['驻军维持费',(_,c)=>cityMaintenance(s,c).troopsGold],['出征补兵',b=>b.training],
  ['本旬应发月俸',b=>b.payroll.due],['补发欠薪',b=>b.payroll.arrears],
  ['外交与履约',b=>b.fees+b.debt],['调运金',b=>b.cargo]
 ];
 return `<section class="finance-spending"><h3>未来一旬支出（金）</h3>
 <dl class="info-fields">${items.map(([label,read])=>`<div><dt>${label}</dt><dd>${amounts(read)}</dd></div>`).join('')}</dl>
 <p>内政与军务按下一轮可办事务估算，已付费用不重复扣。驻军和在外军团的口粮另看粮食预算。月俸月底发放。${rows.some(({budget})=>budget.payroll.reserved)?`本旬已计入预留的月俸共 ${amounts(b=>b.payroll.reserved)} 金。`:''}</p></section>`;
}

export function cityFinanceMarkup(s,c){
 if(c.owner!==playerFaction(s))return '';
 const budget=cityBudget(s,c);
 return `<section class="finance-detail" data-finance-city="${esc(c.id)}">${actualFinanceMarkup(s,c)}${cityBudgetMarkup(s,c,{budget,resourceLabel:metricLabel,editable:editable(s,c)&&isPlayerControlled(s,c.owner)})}${cityPayrollMarkup(s,c)}${spendingMarkup(s,[{city:c,budget}])}${cityProductionMarkup(s,c)}</section>`;
}

export function factionFinance(s){
 const cities=s.cities.filter(c=>c.owner===playerFaction(s)),supplies=citySupplyBudgets(s),supplyForecast=forecastArmySupply(s,{supplies});
 const rows=cities.map(city=>({city,budget:cityBudget(s,city,{supplies,supplyForecast})}));
 const totals=Object.fromEntries(['stocks','income','costs','reserve','projected','fundingShortages'].map(field=>[field,Object.fromEntries(['gold','grain'].map(key=>[key,sum(rows.map(row=>row.budget[field]),key)]))]));
 return {rows,totals};
}

export function factionFinanceMarkup(s,id){
 if(id!==playerFaction(s))return '';
 const {rows,totals}=factionFinance(s);
 const columns=[['stocks','现存'],['income','收入'],['costs','支出'],['reserve','预留'],['projected','结余']];
 const table=`<div class="personnel-table-wrap"><table class="personnel-table"><thead><tr><th>资源</th>${columns.map(([,name])=>`<th>${name}</th>`).join('')}</tr></thead><tbody>${resources.slice(0,2).map(([key,name])=>`<tr><th>${name}</th>${columns.map(([field,label])=>`<td data-label="${label}">${fmt(totals[field][key])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
 const payroll=rows.map(({budget})=>budget.payroll),arrears=sum(payroll,'arrears');
 const cities=`<div class="personnel-table-wrap finance-cities"><table class="personnel-table"><thead><tr>${columnHeaders([['城市','点城市名称查看当地预算和薪册。各城独立核算，别处的盈余不会自动补足本城缺口。'],['月俸','由本城承担的每月俸禄合计，单位为金。'],['欠薪','本城尚欠武将的俸禄总额，单位为金。拖欠会降低忠诚。'],['金结余','按未来一旬的预算推算，本城预计还剩多少金。'],['粮结余','按未来一旬的预算推算，本城预计还剩多少粮草。'],['金缺口','本城预计不足的金，安排开支前先检查预算和欠薪。'],['粮缺口','本城预计不足的粮草，出征前先核对驻军和补给需求。']])}</tr></thead><tbody>${rows.map(({city,budget:b})=>`<tr><td>${cityLink(city)}</td><td>${fmt(b.payroll.gold)}</td><td>${fmt(b.payroll.arrears)}</td><td>${fmt(b.projected.gold)}</td><td>${fmt(b.projected.grain)}</td><td>${fmt(b.fundingShortages.gold)}</td><td>${fmt(b.fundingShortages.grain)}</td></tr>`).join('')}</tbody></table></div>`;
 return `<section class="finance-detail" data-finance-faction="${esc(id)}">${actualFinanceMarkup(s)}<section class="finance-budget city-budget"><h3>各城预算合计 · 未来一旬</h3>${table}<p>各城独立核算 · 缺口合计：金 ${fmt(totals.fundingShortages.gold)} · 粮 ${fmt(totals.fundingShortages.grain)}</p><p>在仕 ${sum(payroll,'count')} 人 · 月俸 ${fmt(sum(payroll,'gold'))} 金 · 欠薪 ${fmt(arrears)} 金</p></section>${spendingMarkup(s,rows)}<h3>各城预算</h3>${arrears?'<p class="payroll-warning">欠薪会降低忠诚。点城市名称可查薪册，筹划时可补清。</p>':''}${cities}</section>`;
}
