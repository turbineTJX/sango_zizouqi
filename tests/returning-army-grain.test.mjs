import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newCampaign,launchExpedition,consolidateCityArmies,dailySupply,advanceCampaignDay,
  advanceCampaignStep,activeBattles,prepareAutoSiegeDefense,prepareSiegeUnits,
  serializeCampaign,validateCampaign,disbandCityUnits,transferOfficer,
} from '../strategic-campaign.mjs';
import {grainCapacity} from '../domestic.mjs';
import {syncResourceTotals,settleCityCaptureResources} from '../city-resources.mjs';
import {localFoodUse} from '../city-logistics.mjs';
import {cityBudget} from '../city-budget.mjs';
import {approachDestination,fieldFromCity} from './helpers/field-campaign.mjs';
import {siegeMobilizationFixture} from './helpers/siege-mobilization.mjs';

const city=(s,id)=>s.cities.find(c=>c.id===id);
const reload=s=>validateCampaign(JSON.parse(serializeCampaign(s)));

for(const room of [5000,400,0])test(`returning troops consolidate with ${room} grain spaces available`,()=>{
  const s=newCampaign(17),c=city(s,'chenliu'),a=fieldFromCity(s,'xuchang',{ids:['cao']});
  a.location=c.id;
  const carried=a.supply,stored=grainCapacity(c)-room;
  c.grain=stored;
  const expectedDelivery=Math.min(room,carried);
  consolidateCityArmies(s);
  assert.equal(c.grain,stored+expectedDelivery);
  assert.equal(c.pendingArmyGrain??0,carried-expectedDelivery);
  assert.equal(s.armies.includes(a),false);
  assert.equal(c.units.filter(u=>u.id==='cao').length,1);
  consolidateCityArmies(s);
  assert.equal(c.grain,stored+expectedDelivery);
  assert.equal(c.pendingArmyGrain??0,carried-expectedDelivery);
});

test('successive armies share the same grain backlog and a full warehouse holds it across idle days',()=>{
  const s=newCampaign(17),c=city(s,'chenliu'),cap=grainCapacity(c);
  c.grain=cap-400;
  let carried=0;
  for(const id of ['dun','liao']){
    const a=fieldFromCity(s,'xuchang',{ids:[id]});
    a.location=c.id;
    carried+=a.supply;
    consolidateCityArmies(s);
    assert.equal(c.grain,cap);
    assert.equal(c.pendingArmyGrain,carried-400);
    assert.equal(c.units.filter(u=>u.id===id).length,1);
  }
  assert.equal(disbandCityUnits(s,c.id,c.units.map(u=>u.id)),null);
  assert.equal(localFoodUse(c),0);
  s.campaign.phase='executing';
  for(let day=0;day<3;day++){
    assert.equal(advanceCampaignDay(s).dayEnded,true);
    assert.equal(c.grain,cap);
    assert.equal(c.pendingArmyGrain,carried-400);
  }
});

test('planning budgets, transports and expeditions spend only the grain already unloaded',()=>{
  const s=newCampaign(17),c=city(s,'chenliu'),cap=grainCapacity(c);
  const a=fieldFromCity(s,'xuchang',{ids:['dun']}),waiting=a.supply;
  a.location=c.id;
  c.grain=cap;
  consolidateCityArmies(s);
  const courier=c.units.find(u=>u.id!=='dun'&&u.id!==c.governor);
  assert.equal(transferOfficer(s,courier.id,'xuchang',{cargo:{grain:cap-15,manpower:0}}),null);
  assert.equal(cityBudget(s,c).stocks.grain,15);
  assert.equal(s.grain,15+city(s,'xuchang').grain);
  assert.match(transferOfficer(s,'dun','xuchang',{cargo:{grain:16,manpower:0}}),/不足/);
  assert.equal(launchExpedition(s,{cityId:c.id,officerIds:['dun'],leader:'dun',advisor:'dun',target:'xuchang',policy:'auto'}),null);
  assert.equal(s.armies.at(-1).supply,15);
  assert.equal(c.grain,0);
  assert.equal(c.pendingArmyGrain,waiting);
});

test('a real arrival unloads after rations and saved grain fills the space made by later garrison meals',()=>{
  const s=newCampaign(17),c=city(s,'chenliu'),cap=grainCapacity(c);
  assert.equal(launchExpedition(s,{cityId:'xuchang',officerIds:['cao'],leader:'cao',advisor:'cao',target:c.id,policy:'auto'}),null);
  const a=s.armies.at(-1);
  approachDestination(s,a);
  c.grain=cap;
  s.campaign.phase='executing';
  syncResourceTotals(s);
  const rationOnly=reload(s);
  dailySupply(rationOnly);
  const beforeReturn=city(rationOnly,c.id).grain+rationOnly.armies.find(x=>x.id===a.id).supply;
  assert.ok(beforeReturn>cap);
  assert.equal(advanceCampaignDay(s).dayEnded,true);
  assert.equal(s.armies.some(x=>x.id===a.id),false);
  assert.equal(c.grain,cap);
  assert.equal(c.pendingArmyGrain,beforeReturn-cap);
  const resumed=reload(s),ration=localFoodUse(c);
  const expected=beforeReturn-ration;
  for(const state of [s,resumed]){
    assert.equal(advanceCampaignDay(state).dayEnded,true);
    const destination=city(state,c.id);
    assert.equal(destination.grain,Math.min(cap,expected));
    assert.equal(destination.grain+(destination.pendingArmyGrain??0),expected);
  }
  assert.ok(serializeCampaign(resumed)===serializeCampaign(s));
  for(const invalid of [-1,1.5]){
    const bad=JSON.parse(serializeCampaign(s));
    city(bad,c.id).pendingArmyGrain=invalid;
    assert.throws(()=>validateCampaign(bad));
  }
});

test('return supplies and bandit spoils share warehouse space without sharing loot receipts',()=>{
  const s=newCampaign(17),c=city(s,'chenliu'),cap=grainCapacity(c);
  const a=fieldFromCity(s,'xuchang',{ids:['cao']}),u=a.units[0],carried=a.supply;
  a.location=c.id;
  c.grain=cap;
  u.spoilsGold=31;
  u.spoilsGrain=47;
  const gold=c.gold;
  consolidateCityArmies(s);
  assert.equal(c.pendingArmyGrain,carried);
  assert.equal(c.gold,gold+31);
  assert.equal(u.spoilsGrain,47);
  c.grain-=carried+20;
  consolidateCityArmies(s);
  assert.equal(c.grain,cap);
  assert.equal(c.pendingArmyGrain,undefined);
  assert.equal(u.spoilsGrain,27);
  c.grain-=27;
  consolidateCityArmies(s);
  consolidateCityArmies(s);
  assert.equal(c.grain,cap);
  assert.equal(u.spoilsGrain,0);
  assert.equal(c.gold,gold+31);
  const receipts=s.campaign.activity.nodes.filter(n=>n.phase==='bandit-delivery');
  assert.equal(receipts.reduce((n,v)=>n+v.result.gold,0),31);
  assert.equal(receipts.reduce((n,v)=>n+v.result.grain,0),47);
});

test('national opening grain uses the configured cap without a backlog from initial garrisons',()=>{
  const s=newCampaign(11929,'hanzhong-219','cao');
  assert.ok(s.cities.every(c=>!c.pendingArmyGrain&&c.grain<=grainCapacity(c)));
  const c=city(s,'xuchang');
  assert.equal(c.grain,20000);
  assert.equal(grainCapacity(c)-c.grain,5000);
});

test('disbanding a temporary siege guard preserves its baggage when the council warehouse is full',()=>{
  const {s,c}=siegeMobilizationFixture({allAI:false});
  assert.equal(advanceCampaignStep(s).encounter,true);
  const r=activeBattles(s)[0],muster=prepareAutoSiegeDefense(s,r.id);
  assert.equal(muster.error,undefined);
  const preview=muster.state,defender=preview.armies.find(a=>a.defense);
  const warehouse=city(preview,c.id),cap=grainCapacity(warehouse);
  warehouse.grain=cap;
  syncResourceTotals(preview);
  const saved=serializeCampaign(preview);
  const result=prepareSiegeUnits(preview,r.id,[],{},false,{},defender.units.map(u=>u.id));
  assert.equal(result.error,undefined);
  assert.equal(result.grain,-defender.supply);
  assert.ok(serializeCampaign(preview)===saved);
  const remustered=city(reload(result.state),c.id);
  assert.equal(remustered.grain,cap);
  assert.equal(remustered.pendingArmyGrain,defender.supply);
});

for(const waiting of [4850,30001])test(`military capture accounts for ${waiting} grain held in city baggage`,()=>{
  const c={owner:'yuan',gold:0,manpower:0,grain:20000,pendingArmyGrain:waiting,wounded:0,granary:1};
  const total=c.grain+waiting,kept=Math.floor(total/2),receipt=settleCityCaptureResources(c);
  assert.equal(receipt.before.grain,total);
  assert.equal(receipt.retained.grain,kept);
  assert.equal(receipt.lost.grain,total-kept);
  assert.equal(c.grain,Math.min(kept,grainCapacity(c)));
  assert.equal(c.pendingArmyGrain??0,kept-c.grain);
});
