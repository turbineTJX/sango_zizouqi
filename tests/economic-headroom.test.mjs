import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {NATIONAL_SCENARIOS,scenarioCityOverrides} from '../national-scenarios.mjs';
import {ECONOMY_RULES} from '../data/design/economy-rules.mjs';
import {BUILDING_DESIGNS} from '../data/design/buildings.mjs';
import {trainingCost} from '../troop-training.mjs';
import {foodConsumption} from '../army-supply.mjs';
import {validateDesignTables,DESIGN_TABLES} from '../design-catalog.mjs';

// Stocks before seven Cao cities each sent 1,500 gold and 1,000 grain to Jiangling.
const changbanDonors={'town-3':19200,jinyang:18000,ye:19200,'town-12':19800,chenliu:18600,luoyang:19200,wan:18600};

test('original scenarios share player and AI headroom while neutral cities start with small local stocks',()=>{
 for(const spec of NATIONAL_SCENARIOS){
  const s=newCampaign(20261011,spec.id),observer=newCampaign(20261011,spec.id,spec.factions[0],{allAI:true});
  const changban=spec.id==='changban-208',stores=new Map(scenarioCityOverrides(spec).map(c=>[c.id,c]));
  for(const c of s.cities){
   const size=c.citySize==='small'?'small':'large',opening=c.owner==='neutral'?ECONOMY_RULES.neutralOpening:ECONOMY_RULES.opening;
   if(changban&&Object.hasOwn(changbanDonors,c.id)){
    assert.deepEqual([c.owner,c.gold,c.grain],['cao',10000-1500,changbanDonors[c.id]-1000],c.name);
   }else if(changban&&c.id==='town-31'){
    assert.deepEqual([c.owner,c.gold,c.grain],['cao',10000+7*1500-10500,18000+7*1000],c.name);
   }else if(changban&&c.id==='town-27'){
    assert.deepEqual([c.owner,c.gold,c.grain],['sunquan',10000-875-700,19000],c.name);
   }else{
    assert.equal(c.gold,opening.gold[size]);
    const grain=stores.get(c.id)?.grain;
    if(grain!==undefined)assert.equal(c.grain,grain);else assert.ok(c.grain>=opening.grain[size]&&c.grain<=20000,spec.id+' '+c.id+' '+c.grain);
   }
   assert.equal(c.manpower,opening.manpower[size]);
   if(c.owner==='neutral')assert.equal(c.grain,opening.grain[size]);
   const other=observer.cities.find(o=>o.id===c.id);assert.deepEqual([other.gold,other.grain,other.manpower],[c.gold,c.grain,c.manpower]);
  }
  if(changban){
   const cao=s.cities.filter(c=>c.owner==='cao'),total=key=>cao.reduce((n,c)=>n+c[key],0);
   assert.deepEqual([total('gold')+10500,total('grain'),total('manpower')],[220000,1214200,396000]);
  }
  assert.equal(s.gold,s.cities.filter(c=>c.owner===s.campaign.playerFaction).reduce((n,c)=>n+c.gold,0));
  const saved=serializeCampaign(s);assert.equal(serializeCampaign(validateCampaign(JSON.parse(saved))),saved);
 }
});
test('a large city can develop and retry while forming a normal army, but cannot finance every wish',()=>{
 const initial=ECONOMY_RULES.opening.gold.large;
 const development=['commerce','farm','barracks'].reduce((n,k)=>n+BUILDING_DESIGNS[k].cost,0);
 const army=3*trainingCost('cavalry',3000);
 const retry=development;assert.ok(initial-army-development-retry>=ECONOMY_RULES.budget.goldReserve);
 const sixTeams=6*trainingCost('cavalry',3000);
 assert.ok(sixTeams+development+ECONOMY_RULES.budget.goldReserve<=initial);
 assert.ok(sixTeams+development+retry+ECONOMY_RULES.budget.goldReserve>initial);
 assert.ok(ECONOMY_RULES.opening.manpower.large>=9000);
});
test('larger armies and advanced equipment retain real recurring money and ration demand',()=>{
 const ordinary={type:'spear',equipment:{siege:null,ship:null}},equipped={type:'cavalry',equipment:{siege:'tower',ship:'ship'}};
 assert.ok(trainingCost(equipped,3000)>3*trainingCost(ordinary,3000));
 assert.equal(foodConsumption(18000)*60,10800);assert.equal(foodConsumption(36000)*60,21600);
 assert.ok(foodConsumption(36000)*60>ECONOMY_RULES.opening.grain.large);
 assert.ok(trainingCost(equipped,9000)>ECONOMY_RULES.opening.gold.large);
});
test('opening resources reject fractional, missing or inverted city budgets',()=>{
 for(const mutate of [t=>t.economy.opening.gold.large=1.5,t=>delete t.economy.opening.grain.small,t=>t.economy.opening.manpower.small=30000]){
  const tables=structuredClone(DESIGN_TABLES);mutate(tables);assert.ok(validateDesignTables(tables).some(e=>e.includes('economy.opening')));
 }
});

test('neutral stocks and military occupation reject excess, fractional, missing or full retention designs',()=>{
 for(const mutate of [t=>t.economy.neutralOpening.gold.large=3000,t=>t.economy.neutralOpening.manpower.small=.5,t=>delete t.economy.neutralOpening.grain.small,t=>t.economy.occupation.goldRetention=1,t=>t.economy.occupation.grainRetention=-.1,t=>t.economy.occupation.manpowerRetention=NaN,t=>t.economy.occupation.unknown=.2]){
  const tables=structuredClone(DESIGN_TABLES);mutate(tables);assert.ok(validateDesignTables(tables).some(e=>e.includes('economy.neutralOpening')||e.includes('economy.occupation')));
 }
});
