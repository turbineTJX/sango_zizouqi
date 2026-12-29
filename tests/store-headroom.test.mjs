import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,settleCityEconomy,serializeCampaign,validateCampaign,cityIncome} from '../strategic-campaign.mjs';
import {cityBudget,cityBudgetMarkup} from '../city-budget.mjs';
import {grainCapacity,harvestGrain,harvestReserves,syncResourceTotals,unloadArmyGrain} from '../city-resources.mjs';
import {recoverCityWounded} from '../city-wounded.mjs';
import {NATIONAL_SCENARIOS} from '../national-scenarios.mjs';
import {HAN_OPENINGS} from '../data/design/han-openings.mjs';
import {equipmentCost} from '../troop-equipment.mjs';
import {ECONOMY_RULES as rules} from '../data/design/economy-rules.mjs';
import {DESIGN_TABLES,validateDesignTables} from '../design-catalog.mjs';
import {planningFront} from './helpers/strategic-planning.mjs';
import {ACTIONS,actionCandidates,assignmentFor,assignDomestic,domesticManagementEstimate} from '../domestic.mjs';
import {cityPersonnel} from '../city-personnel.mjs';

test('openings preserve supplies and receiving space except the fully stocked Changban fleet base',()=>{
 for(const id of [null,...NATIONAL_SCENARIOS.map(x=>x.id)]){
  const s=id?newCampaign(417,id,undefined,{allAI:true}):newCampaign(417);
  const allocations=new Map(id==='changban-208'?HAN_OPENINGS[id].cities.filter(c=>c.gold!==undefined||c.ships).map(c=>[c.id,c]):[]);
  for(const c of s.cities.filter(c=>c.owner!=='neutral')){
   const size=c.citySize==='small'?'small':'large',allocation=allocations.get(c.id);
   const ships=c.units.reduce((n,u)=>n+equipmentCost({ship:u.equipment.ship},null,u.troops,c),0);
   const jiangling=id==='changban-208'&&c.id==='town-31';
   assert.equal(ships,jiangling?10500:id==='changban-208'&&c.id==='town-27'?1575:0,c.name);
   assert.equal(c.gold+ships,allocation?.gold??rules.opening.gold[size],c.name);
   assert.equal(c.manpower,rules.opening.manpower[size]);
   assert.ok(!c.pendingArmyGrain,c.name);
   if(allocation)assert.equal(c.grain,allocation.grain,c.name);
   else assert.ok(c.grain>=rules.opening.grain[size]&&c.grain<=20000,c.name);
   if(jiangling)assert.deepEqual([grainCapacity(c),c.grain],[25000,25000]);
   else assert.ok(grainCapacity(c)-c.grain>=5000,c.name);
   assert.ok(rules.capacity.manpowerMax-c.manpower>=12000,c.name);
  }
  validateCampaign(JSON.parse(serializeCampaign(s)));
 }
});

test('routine intake slows near capacity without debiting stock or changing low-stock production',()=>{
 for(const [cap,space,income,intake] of [[25000,3000,1700,harvestGrain],[30000,1800,600,harvestReserves]]){
  assert.equal(intake(0,income,cap),income);
  assert.equal(intake(cap-space-201,income,cap),100);
  for(const n of [cap-space,cap,cap+40])assert.equal(intake(n,income,cap),0);
  let stock=0;
  for(let turn=0;turn<80;turn++)stock+=intake(stock,income,cap);
  assert.ok(stock<=cap-space&&stock>=cap-space-1);
  stock-=8000;
  assert.equal(intake(stock,income,cap),income);
 }
});

test('a quiet depot leaves room for a return and actual wounded even after many harvests',()=>{
 const s=newCampaign(417,'guandu-200'),c=s.cities.find(t=>t.id==='xuchang');
 c.grain=22000;c.manpower=28200;c.wounded=2000;
 syncResourceTotals(s);
 const production=cityIncome(s,c),result=settleCityEconomy(s,c);
 assert.ok(production.grain>0&&production.manpower>0);
 assert.deepEqual(result.income,production);
 assert.deepEqual([result.grain,result.manpower,c.grain,c.manpower],[0,0,22000,28200]);
 unloadArmyGrain(c,3300);
 assert.deepEqual([c.grain,c.pendingArmyGrain],[25000,300]);
 assert.equal(recoverCityWounded(c,2000),1800);
 assert.deepEqual([c.manpower,c.wounded],[30000,200]);
 c.manpower+=200;settleCityEconomy(s,c);
 assert.deepEqual([c.grain,c.pendingArmyGrain,c.manpower,c.wounded],[25000,300,30200,200]);
 syncResourceTotals(s);
 const saved=serializeCampaign(s);
 assert.equal(serializeCampaign(validateCampaign(JSON.parse(saved))),saved);
 const invalid=JSON.parse(saved);invalid.cities.find(t=>t.id===c.id).grain=25001;
 assert.throws(()=>validateCampaign(invalid));
});

test('a saved food goal can use the receiving space but cannot mint grain or exceed capacity',()=>{
 const s=newCampaign(417,'guandu-200'),c=s.cities.find(t=>t.id==='xuchang');
 s.campaign.day=10;s.campaign.dayPrepared=true;
 c.grain=24700;c.manpower=28000;c.budget.grainReserve=25000;
 syncResourceTotals(s);
 const before=serializeCampaign(s),b=cityBudget(s,c);
 assert.equal(b.income.grain,300);assert.equal(b.income.manpower,100);
 assert.match(cityBudgetMarkup(s,c),/预留兵额/);
 assert.equal(serializeCampaign(s),before);
 const r=settleCityEconomy(s,c);
 assert.deepEqual([r.grain,r.manpower,c.grain,c.manpower],[300,100,25000,28100]);
 assert.equal(harvestGrain(22000,100,25000,100000),100);
});

test('irrigation values only additional grain that can actually be collected',()=>{
 const s=newCampaign(417,'guandu-200'),c=s.cities.find(t=>t.id==='xuchang');
 const officer=cityPersonnel(s,c.id).at(-1).unit;
 const estimate=()=>domesticManagementEstimate(s,c,officer,ACTIONS.irrigate).gross;
 assert.equal(estimate(),0,'opening harvest already fills the normal intake allowance');
 c.grain=12000;syncResourceTotals(s);
 const limited=estimate();
 c.grain=0;syncResourceTotals(s);
 assert.ok(limited>0&&limited<estimate());
 assert.equal(c.grain,0);
});

test('store policy rejects invalid headroom and opening grants',()=>{
 for(const change of [{openingGrainLimit:26000},{manpowerHeadroom:30000},{grainHeadroom:15000},{grainHeadroom:.5}]){
  const design=structuredClone(DESIGN_TABLES);Object.assign(design.economy.capacity,change);
  assert.ok(validateDesignTables(design).some(x=>x.includes('economy.capacity')));
 }
});

test('mobilization can request automatic cultivation, but not when at least nine tenths of the depot is occupied',()=>{
 const {s,home:c}=planningFront();
 c.payroll.lastTurn=1;
 assert.equal(assignDomestic(s,c.id,'agriculture','ju',{faction:'yuan',automatic:true}),null);
 const canFarm=()=>actionCandidates(s,assignmentFor(s,'ju')).some(p=>p.key==='cultivate');
 c.grain=grainCapacity(c)*.8;
 assert.equal(canFarm(),false,'routine work leaves receiving space without a mobilization order');
 s.campaign.ai.factions.yuan.strategy.goal={kind:'capture',staging:c.id,status:'preparing',
  requirements:[{cityId:c.id,gold:800,grain:2500,manpower:0}]};
 for(const stock of [grainCapacity(c),grainCapacity(c)*.9]){
  c.grain=stock;
  assert.equal(canFarm(),false);
 }
 c.grain=grainCapacity(c)*.9-1;
 assert.equal(canFarm(),true,'mobilization can still use the last unit of space below the threshold');
 c.grain=grainCapacity(c)*.8;
 assert.equal(canFarm(),true);
 assert.equal(assignDomestic(s,c.id,'agriculture','ju',{faction:'yuan'}),null);
 assert.equal(canFarm(),false,'a manual appointment does not follow the AI mobilization order');
});
