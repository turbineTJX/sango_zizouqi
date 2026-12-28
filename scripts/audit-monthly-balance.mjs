// node scripts/audit-monthly-balance.mjs [--seed=417] [--play] [--cities]
// Fixed-price opening stress cases. --play also runs one unmodified AI month.
import assert from 'node:assert/strict';
import {newCampaign,advanceCampaignDay} from '../strategic-campaign.mjs';
import {NATIONAL_SCENARIOS,FACTIONS} from '../national-scenarios.mjs';
import {cityIncomeBreakdown} from '../city-income.mjs';
import {cityPayroll} from '../officer-salaries.mjs';
import {residentOfficer} from '../city-personnel.mjs';
import {domesticEffects} from '../passives.mjs';
import {ACTIONS} from '../domestic-designs.mjs';
import {TECHS,technologyIncomeBonus,technologyMilitaryMultiplier} from '../city-technology.mjs';
import {productiveBuildingLevel} from '../metropolitan-areas.mjs';
import {localFoodUse} from '../city-logistics.mjs';
import {trainingCost} from '../troop-training.mjs';
import {armySupplyCapacity} from '../army-supply.mjs';
import {scoutFee} from '../scouting-state.mjs';
import {TALENT_RULES} from '../talent-core.mjs';
import {STRATEGIC_SUPPORT_RULES} from '../data/design/strategic-support-rules.mjs';
import {ECONOMY_RULES} from '../data/design/economy-rules.mjs';

const args=process.argv.slice(2),seed=Number(args.find(x=>x.startsWith('--seed='))?.slice(7)??417);
assert.ok(Number.isSafeInteger(seed));
const sum=(rows,fn)=>rows.reduce((n,r)=>n+fn(r),0);
const legacyPay=[5,10,15,22,30,40,52,66,82,100];
const cargo=STRATEGIC_SUPPORT_RULES.minimumCargo;
const routine={tax:ACTIONS.tax.cost,irrigate:ACTIONS.irrigate.cost,patrol:ACTIONS.patrol.cost,
 scout15Days:scoutFee(15),localApplication:TALENT_RULES.localApplicantCost};
const minimum=sum(Object.values(routine),x=>x);
const development=ACTIONS.build_commerce.cost+TECHS.taxation.cost;
const column=Array.from({length:3},()=>({troops:ECONOMY_RULES.ai.cityTroopTarget}));
const baggage=armySupplyCapacity(column);

// Same city, governor, roster and levels. No active work at the opening.
function opening(s,c){
 const payroll=cityPayroll(s,c),{recurring,seatGold}=cityIncomeBreakdown(s,c);
 const u=residentOfficer(s,c.governor)?.unit;
 assert.equal(c.domestic.effects.length,0);
 const legacyRaw=(100+100*productiveBuildingLevel(s,c,'commerce'))*(1+technologyIncomeBonus(c,'gold'));
 const oldIncome=3*Math.floor(legacyRaw*(1+(u?.politics||0)/250)*(1+(domesticEffects(u).gold||0)));
 const oldPayroll=3*sum(payroll.officers,o=>legacyPay[o.level-1]);
 const income=3*recurring.gold,afterPay=income-payroll.gold;
 // One ordinary replenishment visit. No emergency surcharge or trait discount.
 const reinforce1000=trainingCost('spear',1000,c)+Math.ceil(ACTIONS.recruit.cost*technologyMilitaryMultiplier(c));
 const replacement3000=sum(['spear','halberd','cavalry'],type=>trainingCost(type,1000,c));
 const food=30*localFoodUse(c);
 return {id:c.id,city:c.name,faction:FACTIONS[c.owner].name,seat:!!seatGold,officers:payroll.officers.length,
  oldIncome,oldPayroll,oldAfterPay:oldIncome-oldPayroll,oldIncomeNewPay:oldIncome-payroll.gold,
  income,payroll:payroll.gold,afterPay,afterRoutine:afterPay-minimum,
  afterDevelopment:afterPay-development,afterReinforcement:afterPay-minimum-reinforce1000,
  afterReplacement:afterPay-replacement3000,
  afterDispatch:afterPay-minimum-cargo.gold,
  garrisonFood:food,potentialGrain:3*recurring.grain,openingGrainAfterDispatch:c.grain-food-baggage-cargo.grain-c.budget.grainReserve,
  openingGold:c.gold,openingReserve:c.manpower};
}
function summarize(rows){
 const covers=key=>rows.filter(r=>r[key]>=0).length;
 const worst=key=>rows.reduce((a,b)=>a[key]<b[key]?a:b);
 return {cities:rows.length,seats:rows.filter(r=>r.seat).length,officers:sum(rows,r=>r.officers),
  oldIncome:sum(rows,r=>r.oldIncome),oldPayroll:sum(rows,r=>r.oldPayroll),income:sum(rows,r=>r.income),payroll:sum(rows,r=>r.payroll),
  oldRoutineCovered:rows.filter(r=>r.oldAfterPay>=minimum).length,oldIncomeNewPayRoutineCovered:rows.filter(r=>r.oldIncomeNewPay>=minimum).length,
  routineCovered:covers('afterRoutine'),developmentCovered:covers('afterDevelopment'),routineAndReinforcementCovered:covers('afterReinforcement'),
  replacementCovered:covers('afterReplacement'),senderCovered:covers('afterDispatch'),foodCovered:covers('openingGrainAfterDispatch'),
  leastRoom:worst('afterPay')};
}

function firstMonth(s,rows){
 const byCity=new Map(rows.map(r=>[r.id,{...r,starts:{},fairs:0}]));
 for(let day=1;day<=30;day++){
  const seq=s.campaign.activity.nextSequence;
  advanceCampaignDay(s);
  assert.equal(s.campaign.day,day+1);
  for(const n of s.campaign.activity.nodes){
   if(n.sequence<seq||n.category!=='domestic'||!byCity.has(n.cityId))continue;
   const r=byCity.get(n.cityId);
   if(n.phase==='start'){
    const k=ACTIONS[n.key]?.kind||n.key||'other';
    r.starts[k]=(r.starts[k]||0)+(n.result.cost||0);
   }
   if(n.phase==='complete'&&n.key==='fair')r.fairs+=n.result.actual;
  }
 }
 for(const c of s.cities){
  const r=byCity.get(c.id);
  if(r)Object.assign(r,{endGold:c.gold,endOwner:FACTIONS[c.owner]?.name,arrears:c.payroll.arrears});
 }
 const towns=[...byCity.values()];
 return {opening:sum(towns,r=>r.openingGold),closing:sum(towns,r=>r.endGold),
  growing:towns.filter(r=>r.endGold>r.openingGold).length,below1000:towns.filter(r=>r.endGold<1000).length,
  unpaid:towns.filter(r=>r.arrears>0).length,lost:towns.filter(r=>r.faction!==r.endOwner).length,
  starts:towns.reduce((a,r)=>{for(const [k,v] of Object.entries(r.starts))a[k]=(a[k]||0)+v;return a;},{}),
  ...(args.includes('--cities')?{towns}:{})};
}
const scenarios=[],all=[];
for(const spec of NATIONAL_SCENARIOS.filter(x=>x.kind==='historical').sort((a,b)=>a.year-b.year)){
 const s=newCampaign(seed,spec.id,undefined,{allAI:true});
 const rows=s.cities.filter(c=>c.owner!=='neutral').map(c=>opening(s,c));
 assert.equal(rows.filter(r=>r.seat).length,new Set(rows.map(r=>r.faction)).size);
 all.push(...rows);
 scenarios.push({scenario:spec.id,...summarize(rows),...(args.includes('--cities')?{rows}:{}),
  ...(args.includes('--play')?{actual:firstMonth(s,rows)}:{})});
}
console.log(JSON.stringify({seed,scope:[
 'Opening snapshot. Compare old monthly totals with three unchanged collections and one current monthly salary. No starting cash or predicted work income in recurring coverage.',
 'Independent price tests, not concurrent orders. Development is a market and taxation research. Replenishment is routine plus 1,000 spearmen. Replacement trains 1,000 each of spear, halberd and cavalry from reserves.',
 'Cargo reduces sender liquidity only. Food test takes one additional full column load and minimum cargo from opening stores after 30 days of garrison rations. No future harvest credited.',
 'Optional actual results follow the opening cities through 30 real all-AI days. Starts are gross domestic charges before refunds. Closing includes military expenses, trade and transfers, not just listed charges.'
],routine,minimum,development,cargo,columnTroops:sum(column,u=>u.troops),baggage,scenarios,combined:summarize(all)},null,2));
