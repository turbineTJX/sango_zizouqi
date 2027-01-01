import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,cityIncome,settleCityEconomy,serializeCampaign,validateCampaign,launchExpedition} from '../strategic-campaign.mjs';
import {grainCapacity,ordinaryGrainLimit,unloadArmyGrain,syncResourceTotals} from '../city-resources.mjs';
import {cityBudget} from '../city-budget.mjs';
import {citySupplyCapacity} from '../army-supply.mjs';
import {availableConstructionSites} from '../metropolitan-areas.mjs';
import {citySceneState} from '../city-scene.mjs';
import {strategicContext} from '../strategic-context.mjs';
import {setBuildingLevel} from './building-fixtures.mjs';
import {planningFront} from './helpers/strategic-planning.mjs';
import {cityForce} from '../city-units.mjs';
import {makeOfficer} from '../engine.mjs';
import {OFFICER_BY_ID} from '../officer-catalog.mjs';
import {forecastCoordinatedSupply} from '../strategic-route-supply.mjs';
import {initializeVision} from '../strategic-vision.mjs';

function depot(){
 const s=newCampaign(417,'guandu-200');
 return {s,c:s.cities.find(t=>t.id==='xuchang')};
}

test('granary capacity scales through all metropolitan levels without changing grain production or dispatch per level',()=>{
 const caps=[15000,25000,35000,55000,85000,125000,135000,145000,155000,165000,175000,185000,195000];
 assert.deepEqual(caps.map((_,granary)=>grainCapacity({granary})),caps);
 const {s,c}=depot(),stock=c.grain,production=cityIncome(s,c).grain;
 for(let level=1;level<=5;level++){
  setBuildingLevel(c,'granary',level);
  assert.equal(c.grain,stock);
  assert.equal(cityIncome(s,c).grain,production);
  assert.equal(citySupplyCapacity(c,s),240+level*120);
 }
});

test('a granary in a prefecture expands its parent depot in the strategic forecast while the post keeps independent stocks',()=>{
 const {s,c}=depot();
 setBuildingLevel(c,'granary',5);
 const site=availableConstructionSites(s,c,'granary').find(x=>x.node.citySize==='small').node;
 setBuildingLevel(c,'granary',1,site.id);
 c.grain=130000;syncResourceTotals(s);
 assert.equal(citySupplyCapacity(c,s),960);
 for(const place of [c,site]){
  const view=citySceneState(s,place);
  assert.equal(view.levels.granary,place===c?5:site.granary+1);
  assert.deepEqual([view.grain,view.capacity],place===c?[130000,135000]:[site.grain,grainCapacity(site)]);
 }
 const forecast=strategicContext(s,c.owner).ownCities.find(t=>t.id===c.id);
 assert.equal(forecast.grainCapacity,135000);
 const saved=serializeCampaign(s);
 assert.equal(serializeCampaign(validateCampaign(JSON.parse(saved))),saved);
});

test('a built-up depot can load two 60,000-man columns but cannot bypass shared road throughput',()=>{
 const {s,home,target}=planningFront();
 setBuildingLevel(home,'granary',5);
 const ids=Object.keys(OFFICER_BY_ID).filter(id=>!target.units.some(u=>u.id===id));
 home.units=ids.slice(0,22).map((id,i)=>({...makeOfficer(id,10000,i,10),homeCity:home.id}));
 home.grain=65000;
 initializeVision(s);
 const columns=[home.units.slice(0,6),home.units.slice(6,12)];
 const supply=days=>forecastCoordinatedSupply(s,columns.map(units=>({
  army:cityForce(home,{units}),path:[target.id],days,delay:0
 })));
 // 36,000 baggage and 32,000 for the 100,000 left behind, before road deliveries.
 assert.equal(supply(30).feasible,false);
 unloadArmyGrain(home,60000);
 assert.equal(home.grain,125000);
 assert.equal(supply(30).feasible,true);
 assert.equal(supply(60).feasible,false);
 assert.equal(home.grain,125000);
 for(const units of columns){
  const {leader,advisor}=cityForce(home,{units});
  assert.equal(launchExpedition(s,{cityId:home.id,officerIds:units.map(u=>u.id),leader,advisor,target:target.id,policy:'auto'},{faction:home.owner}),null);
 }
 assert.deepEqual(s.armies.map(a=>a.supply),[18000,18000]);
 assert.equal(home.grain,89000);
 assert.equal(home.units.length,10);
});

test('harvest and budget leave space for returning supplies and preserve overflow exactly once across saving',()=>{
 const {s,c}=depot();
 setBuildingLevel(c,'granary',5);
 c.grain=121799;syncResourceTotals(s);
 assert.equal(ordinaryGrainLimit(c),122000);
 // Quote the same harvest after the last daily ration, with no intervening use.
 const atHarvest={...s,campaign:{...s.campaign,day:10,dayPrepared:true,phase:'executing'}};
 assert.equal(cityBudget(atHarvest,c).income.grain,100);
 assert.equal(settleCityEconomy(s,c).grain,100);
 unloadArmyGrain(c,3500);
 assert.deepEqual([c.grain,c.pendingArmyGrain],[125000,399]);
 syncResourceTotals(s);
 const saved=serializeCampaign(s),loaded=validateCampaign(JSON.parse(saved));
 assert.equal(serializeCampaign(loaded),saved);
 const restored=loaded.cities.find(t=>t.id===c.id);
 restored.grain-=500;unloadArmyGrain(restored);unloadArmyGrain(restored);
 assert.deepEqual([restored.grain,restored.pendingArmyGrain],[124899,undefined]);
 const invalid=JSON.parse(saved);
 invalid.cities.find(t=>t.id===c.id).grain++;syncResourceTotals(invalid);
 assert.throws(()=>validateCampaign(invalid));
});
