import {completeDaysText} from './number-rules.mjs';
import {cityRecurringIncome} from './economy.mjs';
import {grainAtRisk} from './city-events.mjs';
import {actionCandidates} from './domestic-candidates.mjs';
import {ACTIONS} from './domestic-designs.mjs';
import {pendingDomesticOrder} from './domestic-state.mjs';
import {cityInformation,hungerNotice} from './information-display.mjs';
import {grainCapacity,harvestGrain,harvestReserves} from './city-resources.mjs';
import {citySupplyBudgets,forecastArmySupply,localFoodUse} from './city-logistics.mjs';
import {committedCityGrain,plannedOfficer} from './strategic-intent.mjs';
import {ECONOMY_RULES} from './data/design/economy-rules.mjs';
import {appendActivityNode} from './activity-nodes.mjs';
import {playerFaction} from './player-faction.mjs';
import {withPlanningQueries,cachedBudget,cachedCityBudget} from './planning-queries.mjs';
import {readCityGoldCommitment,committedCityGold} from './city-commitments.mjs';

export {citySupplyBudgets} from './city-logistics.mjs';
export {withCityBudgetQueries} from './planning-queries.mjs';

const fmt=n=>Math.ceil(n).toLocaleString('zh-CN');
// A read-only forecast. Paid work is excluded, and speculative work rewards
// or cargo still on the road are never treated as spendable city stocks.
// Estimate one executable round of work, rather than a separate construction
// project for every waiting officer. Proposals remain their exact commitments.
function nextWorkCost(s,c,assignments,workPolicy){
 const slots=new Set(),slot=pick=>{const d=ACTIONS[pick.key];return ['build','repair'].includes(d.kind)?'construction':d.kind==='research'?'research':['effect','discount','prepare'].includes(d.kind)?d.kind+':'+d.value:null;};
 let cost=0;
 const byKind={development:0,civil:0,military:0,talent:0};
 const add=(pick,amount)=>{
  const d=ACTIONS[pick.key];
  const group=['build','repair','research'].includes(d.kind)?'development':
   ['military','martial'].includes(d.direction)?'military':d.direction==='talent'?'talent':'civil';
  byKind[group]+=amount;cost+=amount;
 };
 for(const a of assignments.filter(a=>!a.action&&a.proposal)){add(a.proposal.pick,a.proposal.expenses.gold);const key=slot(a.proposal.pick);if(key)slots.add(key);}
 let cash=Math.max(0,c.gold-cityGoldCommitment(s,c).total-cost);
 for(const a of assignments.filter(a=>!a.action&&!a.proposal&&!pendingDomesticOrder(s,a.officerId)&&!plannedOfficer(s,a.officerId))){
  const pick=actionCandidates(s,a,workPolicy==='essential'?{essentialOnly:true}:{}).find(p=>{
   const key=slot(p);
   return p.cost<=cash&&(!key||!slots.has(key));
  });
  if(!pick)continue;add(pick,pick.cost);cash-=pick.cost;const key=slot(pick);if(key)slots.add(key);
 }
 return {cost,byKind};
}
export function cityGoldCommitment(s,c,{includeWork=false,workPolicy='all'}={}){
 if(!includeWork)return committedCityGold(s,c,workPolicy);
 return cachedBudget(s,c,'gold',JSON.stringify([true,workPolicy]),()=>{
  const assignments=s.campaign.domestic.assignments.filter(a=>a.cityId===c.id);
  const {cost,byKind}=nextWorkCost(s,c,assignments,workPolicy);
  return {...readCityGoldCommitment(s,c,cost),byKind};
 });
}
export function cityBudget(s,c,{supplies=citySupplyBudgets(s),supplyForecast=forecastArmySupply(s,{supplies}),includeWork=true,workPolicy='all'}={}){
 const options={supplies,supplyForecast,includeWork,workPolicy};
 return cachedCityBudget(s,c,options,()=>readCityBudget(s,c,options));
}
function readCityBudget(s,c,{supplies,supplyForecast,includeWork,workPolicy}){
 const days=ECONOMY_RULES.budget.days,toHarvest=10-(s.campaign.day-1)%10;
 const besieged=s.campaign.battles.some(r=>!r.settled&&r.kind==='siege'&&r.cityId===c.id);
 const production=besieged?{gold:0,grain:0,manpower:0}:cityRecurringIncome(s,c);
 const {work,byKind,fees,training,cargo,debt,contactFees,farePerDay,debtBefore,maintenance,payroll,goldBuffer,goldReserved}=cityGoldCommitment(s,c,{includeWork,workPolicy});
 const localDaily=localFoodUse(c),supply=supplyForecast.cities[c.id];
 const remainingRations=toHarvest-(s.campaign.dayPrepared?1:0);
 const grainBeforeHarvest=localDaily*remainingRations+supply.daily.slice(0,remainingRations).reduce((n,x)=>n+x,0);
 // Returned baggage fills space before the harvest, but is spendable only after unloading.
 const waiting=remainingRations>0?(c.pendingArmyGrain||0):0;
 const harvestDay=s.campaign.day+toHarvest-1;
 const mold=c.domestic.opportunities.find(e=>e.kind==='mold'&&e.expires>=s.campaign.day&&e.expires<s.campaign.day+days);
 const field=c.domestic.opportunities.find(e=>e.kind==='disaster'&&e.expires===harvestDay);
 function warehouseLoss(receipts){
  const n=mold.expires-s.campaign.day+(s.campaign.dayPrepared?0:1);
  const consumed=localDaily*n+supply.daily.slice(0,n).reduce((a,b)=>a+b,0);
  return grainAtRisk(mold,c.grain+waiting+receipts-consumed);
 }
 const earlyLoss=mold&&mold.expires<=harvestDay?warehouseLoss(0):0;
 const grainAtHarvest=Math.max(0,c.grain+waiting-grainBeforeHarvest-earlyLoss);
 const crop=harvestGrain(grainAtHarvest,production.grain,grainCapacity(c),c.budget.grainReserve);
 const income={...production,grain:crop-(field?grainAtRisk(field,crop):0),
  manpower:harvestReserves(c.manpower,production.manpower)};
 const storageLoss=mold&&mold.expires>harvestDay?warehouseLoss(income.grain):earlyLoss;
 const grainReserved=committedCityGrain(s,c.id)+c.budget.grainReserve;
 const costs={gold:Math.ceil(work+fees+training+cargo+debt+maintenance),grain:Math.ceil(localDaily*days+supply.grain+storageLoss)};
 const reserve={gold:goldReserved,grain:grainReserved};
 const projected={gold:c.gold+income.gold-costs.gold-reserve.gold,grain:c.grain+income.grain-costs.grain-reserve.grain};
 // Upkeep is paid at the same settlement as recurring income, not before it.
 const beforeHarvest={gold:c.gold-Math.ceil(work+contactFees+farePerDay*toHarvest+training+cargo+debtBefore)-reserve.gold,grain:c.grain-grainBeforeHarvest-earlyLoss-reserve.grain};
 const shortages={gold:Math.ceil(Math.max(0,-projected.gold,-beforeHarvest.gold)),grain:Math.ceil(Math.max(0,-projected.grain,-beforeHarvest.grain))};
 // A savings target is not a bill. Keep it in planning budgets, but report only
 // uncovered use and commitments; promised cargo and assets remain reserved.
 const buffer={gold:goldBuffer+payroll.reserved,grain:c.budget.grainReserve};
 const fundingShortages=Object.fromEntries(['gold','grain'].map(k=>[k,Math.max(0,shortages[k]-buffer[k])]));
 const reserveGaps=Object.fromEntries(['gold','grain'].map(k=>[k,shortages[k]-fundingShortages[k]]));
 const fundingDaysSupply=costs.grain?Math.max(0,c.grain-reserve.grain+buffer.grain)/(costs.grain/days):null;
 return {days,toHarvest,stocks:{gold:c.gold,grain:c.grain},income,fieldLoss:crop-income.grain,storageLoss,grainProduction:production.grain,manpowerProduction:production.manpower,costs,reserve,projected,beforeHarvest,shortages,fundingShortages,reserveGaps,fundingDaysSupply,dailyGrain:costs.grain/days,daysSupply:costs.grain?Math.max(0,c.grain-reserve.grain)/(costs.grain/days):null,work,byKind,fees,training,cargo,debt,payroll};
}
export function setCityBudget(s,cityId,key,value,{faction=playerFaction(s),scheduled=false}={}){
 const c=s.cities.find(c=>c.id===cityId);
 const pending=s.campaign.domestic.assignments.some(a=>a.cityId===cityId&&a.proposal);
 if(s.finished||!scheduled&&(s.campaign.allAI||s.campaign.phase!=='planning'&&!pending)||c?.owner!==faction||!['goldReserve','grainReserve'].includes(key)||!Number.isSafeInteger(value)||value<0||value>ECONOMY_RULES.budget.maxReserve)return '预算设置无效';
 c.budget[key]=value;return null;
}
export function updateCityBudgetAlerts(s){
 // Compare all budgets against one unchanged world, then publish warnings only
 // after the read scope closes. Notices never change stock or appointments.
 const budgets=withPlanningQueries(s,()=>{
  const supplies=citySupplyBudgets(s),supplyForecast=forecastArmySupply(s,{supplies});
  return new Map(s.cities.filter(c=>c.owner===playerFaction(s)).map(c=>[c,cityBudget(s,c,{supplies,supplyForecast})]));
 });
 for(const c of s.cities){
  if(!budgets.has(c)){c.budget.warning='';continue;}
  const b=budgets.get(c),warning=['gold','grain'].filter(k=>b.fundingShortages[k]>0).map(k=>k==='grain'&&b.fundingDaysSupply!==null&&b.fundingDaysSupply<=ECONOMY_RULES.budget.criticalFoodDays?'grain-critical':k).join(',');
  if(!warning){c.budget.warning='';continue;}
  if(warning===c.budget.warning)continue;
  c.budget.warning=warning;c.budget.warningSequence++;
  const text=`${c.name}钱粮预算不足：${b.fundingShortages.gold?'金缺口约'+fmt(b.fundingShortages.gold)+'；':''}${b.fundingShortages.grain?'粮缺口约'+fmt(b.fundingShortages.grain)+'，现粮约可维持'+completeDaysText(b.fundingDaysSupply??0)+'天；':''}请调整本城事务、兵力或安排运输。`;
  appendActivityNode(s,{sourceId:`city-budget:${c.id}:${c.budget.warningSequence}`,category:'domestic',phase:'budget-warning',faction:c.owner,cityId:c.id,text,result:{budget:b}});
 }
}
export function validateCityBudget(c,fail){
 const b=c.budget;fail(b&&['goldReserve','grainReserve','warningSequence'].every(k=>Number.isSafeInteger(b[k])&&b[k]>=0)&&b.goldReserve<=ECONOMY_RULES.budget.maxReserve&&b.grainReserve<=ECONOMY_RULES.budget.maxReserve&&['','gold','grain','gold,grain','grain-critical','gold,grain-critical'].includes(b.warning),'城市预算无效');
}
export function cityBudgetMarkup(s,c,{editable=false,budget=cityBudget(s,c)}={}){
 const b=budget,short=b.shortages.gold||b.shortages.grain;
 const funding=b.fundingShortages.gold||b.fundingShortages.grain;
 const hunger=hungerNotice(c,{city:true});
 const overflow=b.grainProduction-b.income.grain-(b.fieldLoss||0);
 const fundingStatus=funding?[['gold','金'],['grain','粮']].filter(([k])=>b.fundingShortages[k]).map(([k,label])=>label+'不足约 '+fmt(b.fundingShortages[k])).join(' · '):c.hunger?'本旬预算可支应':'钱粮充足';
 const status=fundingStatus+(b.fieldLoss?` · 田灾预计少收 ${fmt(b.fieldLoss)} 粮`:'')+
  (b.storageLoss?` · 霉变预计损失 ${fmt(b.storageLoss)} 粮`:'')+(overflow>0?` · 预留仓位，预计少征 ${fmt(overflow)} 粮`:'')+
  (b.manpowerProduction>b.income.manpower?` · 预留兵额，预计少征 ${fmt(b.manpowerProduction-b.income.manpower)} 人`:'');
 const bufferStatus=[['gold','金'],['grain','粮']].filter(([k])=>b.reserveGaps[k]).map(([k,label])=>` · 预留${label}尚差 ${fmt(b.reserveGaps[k])}`).join('');
 const payrollStatus=`在仕 ${b.payroll.count} 人 · 月俸 ${fmt(b.payroll.gold)} 金 · ${b.payroll.due?'本旬应发 '+fmt(b.payroll.due)+' 金':'本旬累计预留 '+fmt(b.payroll.reserved)+' 金'}${b.payroll.arrears?' · 欠薪 '+fmt(b.payroll.arrears)+' 金':''}`;
 return `<section class="city-budget ${short?'budget-shortage':''}" data-city-budget="${c.id}"><h3>钱粮预算（未来一旬）</h3><div class="personnel-table-wrap"><table class="personnel-table"><thead><tr><th>资源</th><th>现存</th><th>收入</th><th>支出</th><th>预留</th><th>结余</th></tr></thead><tbody>${[['gold','金'],['grain','粮']].map(([k,label])=>`<tr><th>${label}</th><td data-label="现存">${fmt(b.stocks[k])}</td><td data-label="收入">${fmt(b.income[k])}</td><td data-label="支出">${fmt(b.costs[k])}</td><td data-label="预留">${fmt(b.reserve[k])}</td><td data-label="结余">${fmt(b.projected[k])}</td></tr>`).join('')}</tbody></table></div><p class="budget-status" role="status">${status}${bufferStatus}${b.fundingDaysSupply===null?'':` · 口粮约 ${completeDaysText(b.fundingDaysSupply)} 天`}</p>${hunger?`<p role="alert">${hunger}</p>`:''}<p class="budget-payroll">${payrollStatus}</p>${editable?`<div class="city-budget-settings">${[['goldReserve','保留金'],['grainReserve','保留粮']].map(([key,label])=>`<label class="strategy-field">${label}<input type="number" min="0" max="1000000" step="1" inputmode="numeric" data-city-budget-key="${key}" data-city-budget-id="${c.id}" value="${c.budget[key]}"></label>`).join('')}<button class="button secondary" data-action="city-budget-save" data-city="${c.id}">保存预算</button><button class="text-button" data-action="city-budget-reset" data-city="${c.id}">重置</button><span data-budget-draft-status="${c.id}" role="status"></span></div>`:''}</section>`;
}
export function citySoldierCounts(s,c){
 const intel=cityInformation(s,c.id);
 if(!intel.data)return {troops:null,total:null};
 const troops=Math.floor(intel.military.troops);
 return {troops,total:troops+intel.data.manpower};
}
export function citySoldierLabel(s,c,y=-25){
 if(c.manpower===null||c.intelligenceHidden)return '';
 const n=citySoldierCounts(s,c);
 if(n.troops===null)return '';
 return `<g class="map-city-soldiers" aria-label="士兵 ${fmt(n.troops)} / 总兵源 ${fmt(n.total)}"><rect x="-45" y="${y-10}" width="90" height="15" rx="3"/><text class="map-city-strength" y="${y}">${fmt(n.troops)} / ${fmt(n.total)}</text></g>`;
}
