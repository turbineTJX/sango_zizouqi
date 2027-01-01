import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign, transferOfficer, appointGovernor, serializeCampaign, validateCampaign} from './helpers/auto-domestic-campaign.mjs';
import {fieldFromCity} from './helpers/field-campaign.mjs';
import {fundCities} from './resource-fixtures.mjs';
import {diplomaticPassage} from '../diplomacy-relations.mjs';
import {advancePersonnel, personnelSpeed, isTransport} from '../personnel-movement.mjs';
import {roadCost, roadDistance} from '../strategic-movement.mjs';
import {grainCapacity, syncResourceTotals} from '../city-resources.mjs';
import {reconcileDomestic} from '../domestic.mjs';
import {servingPeople} from '../talent-core.mjs';
import {campaignInfoDetail} from '../campaign-info.mjs';
import {campaignOfficers} from '../strategic-roster.mjs';

const xiapi = 'town-9', pengcheng = 'atlas-pengcheng', zhongli = 'atlas-zhongli';
const commander = 'person-347', cargo = {gold:0, grain:500, manpower:239};
const city = (s,id) => s.cities.find(c=>c.id===id);
const carrier = (s,id=commander) => s.campaign.idle.find(o=>o.unit.id===id);
const stock = c => ({gold:c.gold, grain:c.grain, manpower:c.manpower});
const restore = s => validateCampaign(JSON.parse(serializeCampaign(s)));

function world(){
  const s = newCampaign(281,'guandu-200');
  // This convoy leaves after Cao has retaken Xiapi. Move Zang Ba and
  // the displaced defenders explicitly so both ends start on friendly soil.
  const beihai=city(s,'town-8'),from=city(s,xiapi),refuge=city(s,'town-10');
  for(const u of from.units.splice(0))refuge.units.push({...u,homeCity:refuge.id});
  for(const o of s.campaign.idle.filter(o=>o.location===xiapi)){
    o.location=refuge.id;o.unit.homeCity=refuge.id;
  }
  from.governor=null;
  const index=beihai.units.findIndex(u=>u.id===commander);
  assert.ok(index>=0);
  const [unit]=beihai.units.splice(index,1);
  from.units.push({...unit,homeCity:xiapi});
  owner(s,xiapi,'cao');
  s.campaign.diplomacy.wars['cao:sunce'].active = false;
  return s;
}
test('向府运粮和预备兵可预演，带金须送主城，预演不出发也不扣库',()=>{
  const s=world(),prior=serializeCampaign(s);
  const check=(to,gold)=>transferOfficer(s,commander,to,{checkOnly:true,cargo:{...cargo,gold}});
  assert.equal(check(zhongli,0),null);
  assert.equal(check(zhongli,1),'府只接收粮草与兵员');
  assert.equal(check(pengcheng,1),null);
  assert.equal(serializeCampaign(s),prior);
});
function dispatch(){
  const s = world();
  assert.equal(transferOfficer(s,commander,zhongli,{cargo}),null);
  assert.deepEqual(carrier(s).journey.route,[pengcheng,zhongli]);
  return s;
}
// Change only the controlled city's allegiance. The full Guandu playtest
// exercises the treaty itself, while these fixtures isolate road settlement.
function owner(s,id,faction){
  city(s,id).owner = faction;
  reconcileDomestic(s);
  syncResourceTotals(s);
}
function finish(s,id=commander){
  const o = carrier(s,id);
  for(let day=0; o.destination && day<120; day++)advancePersonnel(s,o);
  assert.equal(o.destination,null,'convoy must complete the actual journey');
  return o;
}
function assertDelivery(s,id,destination,before,amount){
  const c = city(s,destination), person = servingPeople(s).get(id);
  assert.equal(person.faction,'cao');
  assert.equal(person.location,c.id);
  assert.equal(c.owner,'cao');
  for(const key of Object.keys(amount))assert.equal(c[key],before[key]+amount[key],key);
  assert.ok(!s.campaign.personnelEvents.some(e=>e.officerId===id && e.type==='TRANSPORT_LOST'));
  if(id===commander){
    assert.equal(person.unit.troops,2000);
    assert.equal(s.cities.flatMap(c=>c.units).filter(u=>u.id===id).length,1);
    assert.ok(!carrier(s,id));
  }
}
// Measure the same physical point in costs from Xiapi regardless of which
// endpoint the rerouted journey records first.
function distanceFromXiapi(s,o){
  const forward = o.location===xiapi;
  assert.equal(o.location,forward?xiapi:pengcheng);
  assert.equal(o.journey.route[0],forward?pengcheng:xiapi);
  return forward?o.journey.progress:roadCost(s,pengcheng,xiapi)-o.journey.progress;
}

test('peaceful loss of a domestic convoy destination keeps its road position and cargo through a second redirection and save',()=>{
  const s = dispatch(), o = carrier(s);
  advancePersonnel(s,o);
  advancePersonnel(s,o);
  owner(s,zhongli,'sunce');
  const originalDistance = distanceFromXiapi(s,o), targetStock = stock(city(s,zhongli));
  const copy = restore(s);
  for(const state of [s,copy]){
    const moving = carrier(state);
    advancePersonnel(state,moving,[],1/24);
    assert.equal(moving.destination,xiapi);
    assert.ok(isTransport(moving));
    assert.deepEqual(moving.cargo,cargo);
    const distance = distanceFromXiapi(state,moving);
    assert.ok(distance<=originalDistance+1e-8 && originalDistance-distance<=personnelSpeed(moving)/24+1e-8);
    owner(state,xiapi,'sunce');
    const fallbackStock = stock(city(state,pengcheng)), sourceStock = stock(city(state,xiapi));
    advancePersonnel(state,moving,[],1/24);
    assert.equal(moving.destination,pengcheng);
    const updatedDistance = distanceFromXiapi(state,moving);
    assert.ok(updatedDistance>=distance-1e-8 && updatedDistance-distance<=personnelSpeed(moving)/24+1e-8);
    finish(state);
    assert.deepEqual(stock(city(state,zhongli)),targetStock);
    assert.deepEqual(stock(city(state,xiapi)),sourceStock);
    assertDelivery(state,commander,pengcheng,fallbackStock,cargo);
  }
  assert.ok(serializeCampaign(s)===serializeCampaign(copy),'uninterrupted and restored campaigns must match');
  restore(s);
});

test('regaining the original destination leaves an underway return intact, with a single refund and no delivery merit',()=>{
  const s = dispatch(), o = carrier(s), sourceStock = stock(city(s,xiapi)), targetStock = stock(city(s,zhongli));
  for(let day=0;day<3;day++)advancePersonnel(s,o);
  owner(s,zhongli,'sunce');
  advancePersonnel(s,o);
  assert.equal(o.destination,xiapi);
  const copy = restore(s);
  for(const state of [s,copy]){
    owner(state,zhongli,'cao');
    finish(state);
    assertDelivery(state,commander,xiapi,sourceStock,cargo);
    assert.deepEqual(stock(city(state,zhongli)),targetStock);
    assert.ok(!state.campaign.activity.nodes.some(n=>n.officerId===commander && n.result?.transport));
  }
  assert.ok(serializeCampaign(s)===serializeCampaign(copy));
});

test('a blocked convoy waits on the actual edge, survives a save, and resumes when an endpoint becomes friendly',()=>{
  const s = dispatch(), o = carrier(s);
  advancePersonnel(s,o);
  const before = distanceFromXiapi(s,o);
  for(const id of [zhongli,xiapi,pengcheng])owner(s,id,'sunce');
  advancePersonnel(s,o);
  assert.ok(o.journey.blocked);
  assert.equal(distanceFromXiapi(s,o),before);
  assert.deepEqual(o.cargo,cargo);
  const copy = restore(s);
  for(const state of [s,copy]){
    const moving=carrier(state);
    const road=[moving.location,moving.journey.route[0]].map(id=>city(state,id).name).join(' → ');
    const status=campaignInfoDetail(state,'officer',commander).sections.find(x=>x.id==='status').html;
    assert.ok(status.includes(road));assert.match(status,/原地等候/);
    assert.doesNotMatch(status,/预计抵达|返城剩余/);
    assert.equal(campaignOfficers(state).find(r=>r.unit.id===commander).place,road);
    owner(state,pengcheng,'cao');
    const stockBefore = stock(city(state,pengcheng));
    finish(state);
    assertDelivery(state,commander,pengcheng,stockBefore,cargo);
  }
  assert.ok(serializeCampaign(s)===serializeCampaign(copy));
});

test('only treaty permission for trade opens a foreign road endpoint to a stranded domestic convoy',()=>{
  const s=world(),load={...cargo,grain:0};
  fundCities(s,9000);
  // Exercise passage on the same edge without depending on envoy travel times.
  const treaty={status:'signed',factions:['sunce','cao'],clauses:[]};
  s.campaign.diplomacy.contracts.push(treaty);
  assert.equal(transferOfficer(s,commander,zhongli,{cargo:load}),null);
  const o = carrier(s);
  advancePersonnel(s,o);
  const before = distanceFromXiapi(s,o);
  for(const id of [zhongli,xiapi,pengcheng])owner(s,id,'sunce');
  for(const permit of [null,'military','trade']){
    if(permit)treaty.clauses=[{kind:permit+'Pass',from:'sunce',to:'cao',cityId:pengcheng,status:'active',effectiveDay:s.campaign.day,untilDay:null}];
    assert.equal(diplomaticPassage(s,'cao',pengcheng,'military'),permit==='military');
    assert.equal(diplomaticPassage(s,'cao',pengcheng,'trade'),permit==='trade');
    assert.equal(diplomaticPassage(s,'cao',xiapi,'trade'),false);
    advancePersonnel(s,o,[],1/24);
    if(permit!=='trade'){
      assert.ok(o.journey.blocked);
      assert.equal(distanceFromXiapi(s,o),before);
      assert.deepEqual(o.cargo,load);
    }
  }
  assert.equal(o.journey.blocked,'');
  assert.equal(o.journey.route[0],pengcheng);
  const receiver = city(s,o.destination), receiverStock = stock(receiver);
  const waypoints = [xiapi,pengcheng,zhongli].map(id=>stock(city(s,id)));
  finish(s);
  assertDelivery(s,commander,receiver.id,receiverStock,load);
  assert.deepEqual([xiapi,pengcheng,zhongli].map(id=>stock(city(s,id))),waypoints);
});

test('a stranded convoy at a foreign node still meets a hostile army arriving by another real road',()=>{
  const s = dispatch(), o = carrier(s);
  for(let day=0; o.location!==pengcheng && day<40; day++)advancePersonnel(s,o);
  assert.equal(o.location,pengcheng);
  assert.equal(o.journey.progress,0);
  assert.equal(o.journey.route[0],zhongli);
  const otherBranch = 'post-atlas-pengcheng-atlas-qiao';
  assert.ok(Number.isFinite(roadCost(s,otherBranch,pengcheng)));
  for(const id of [xiapi,zhongli,pengcheng,otherBranch,'junction:atlas-pengcheng:town-10','town-10'])owner(s,id,'sunce');
  advancePersonnel(s,o);
  assert.ok(o.journey.blocked);
  const stores = s.cities.map(stock);
  advancePersonnel(s,o,[{faction:'yuan',edge:{from:otherBranch,to:pengcheng,p0:0.8,p1:1,until:0.4}}]);
  assert.equal(s.campaign.personnelEvents.filter(e=>e.officerId===commander && e.type==='TRANSPORT_LOST').length,1);
  assert.equal(o.unit.troops,0);
  assert.deepEqual(s.cities.map(stock),stores);
});

test('a real enemy army crossing a blocked convoy on its road still causes transport loss',()=>{
  const s = dispatch(), o = carrier(s), enemy = fieldFromCity(s,'ye');
  advancePersonnel(s,o);
  const fraction = distanceFromXiapi(s,o)/roadCost(s,xiapi,pengcheng);
  for(const id of [zhongli,xiapi,pengcheng])owner(s,id,'sunce');
  advancePersonnel(s,o);
  assert.ok(o.journey.blocked);
  // Bring an actual hostile army onto this edge and use its daily sweep.
  enemy.location = xiapi;
  enemy.travel = {from:xiapi,to:pengcheng,road:'main',progress:roadDistance(s,xiapi,pengcheng)*fraction};
  const stores = s.cities.map(stock);
  advancePersonnel(s,o);
  assert.equal(s.campaign.personnelEvents.filter(e=>e.officerId===commander && e.type==='TRANSPORT_LOST').length,1);
  assert.equal(o.unit.troops,0);
  assert.equal(o.unit.wounded,0);
  assert.ok(!s.campaign.idle.some(p=>p.unit.id===commander && isTransport(p)));
  assert.deepEqual(s.cities.map(stock),stores);
});

test('after a partial domestic unload only the grain still on the convoy leaves a peacefully transferred warehouse',()=>{
  const s = dispatch(), o = carrier(s), target = city(s,zhongli);
  target.grain = grainCapacity(target)-95;
  syncResourceTotals(s);
  const before = stock(target);
  for(let day=0; o.journey.route.length && day<80; day++)advancePersonnel(s,o);
  const remaining = {gold:0,grain:405,manpower:0};
  assert.equal(o.location,zhongli);
  assert.deepEqual(o.cargo,remaining);
  assert.deepEqual(stock(target),{gold:before.gold,grain:before.grain+95,manpower:before.manpower+239});
  owner(s,zhongli,'sunce');
  // Give the foreign warehouse space to accept the entire remainder if the
  // arrival branch mistakenly runs after the handover.
  target.grain -= 500;
  syncResourceTotals(s);
  const targetStock = stock(target), stores = new Map(s.cities.map(c=>[c.id,stock(c)]));
  const copy = restore(s);
  for(const state of [s,copy]){
    const arrival = finish(state);
    assert.deepEqual(stock(city(state,zhongli)),targetStock);
    assertDelivery(state,commander,arrival.location,stores.get(arrival.location),remaining);
  }
  assert.ok(serializeCampaign(s)===serializeCampaign(copy));
});

test('an unchanged domestic destination receives the real formation and full load once',()=>{
  const s = dispatch(), before = stock(city(s,zhongli));
  finish(s);
  assertDelivery(s,commander,zhongli,before,cargo);
  restore(s);
});

test('loss of a relay, final warehouse or cycle destination ends the old plan without duplicate delivery or reloading',()=>{
  const relay = 'atlas-qiao', batch = {gold:0,grain:500,manpower:0};
  for(const [options,lost] of [[{relay},relay],[{relay},zhongli],[{cycles:2},zhongli]]){
    const s = world(), source = city(s,'xuchang'), target = city(s,zhongli);
    assert.equal(city(s,relay).governor,null);
    const id=options.relay?'person-13':'person-195';
    if(options.cycles){assert.equal(transferOfficer(s,id,source.id),null);finish(s,id);}
    assert.equal(transferOfficer(s,id,target.id,{cargo:batch,...options}),null);
    const o = carrier(s,id), sourceStock = stock(source), targetStock = stock(target);
    for(let day=0;day<3;day++)advancePersonnel(s,o);
    owner(s,lost,'sunce');
    advancePersonnel(s,o);
    assert.equal(o.destination,source.id);
    assert.equal(o.relayDestination,undefined);
    assert.equal(o.convoyCycle,undefined);
    finish(s,id);
    assertDelivery(s,id,source.id,sourceStock,batch);
    assert.deepEqual(stock(target),targetStock);
    restore(s);
  }
});

test('an empty return leg remains a convoy after losing its loading city and never debits a second batch',()=>{
  const s = world(), id = 'person-195', batch = {gold:0,grain:500,manpower:0};
  assert.equal(appointGovernor(s,carrier(s,id).location,null),null);
  assert.equal(carrier(s,id).location,pengcheng);
  const startStock = stock(city(s,pengcheng)), targetStock = stock(city(s,zhongli));
  assert.equal(transferOfficer(s,id,zhongli,{cargo:batch,cycles:2}),null);
  const o = carrier(s,id);
  for(let day=0; o.convoyCycle.leg==='out' && day<80; day++)advancePersonnel(s,o);
  assert.equal(o.convoyCycle.leg,'return');
  assert.equal(o.cargo.grain,0);
  assert.equal(city(s,zhongli).grain,targetStock.grain+500);
  advancePersonnel(s,o);
  owner(s,pengcheng,'sunce');
  const copy = restore(s);
  for(const state of [s,copy]){
    const moving = carrier(state,id);
    advancePersonnel(state,moving,[],1/24);
    assert.equal(moving.destination,zhongli);
    assert.equal(moving.transferOrigin,pengcheng);
    assert.equal(moving.convoyCycle,undefined);
    assert.ok(isTransport(moving));
    finish(state,id);
    assertDelivery(state,id,zhongli,targetStock,batch);
    assert.deepEqual(stock(city(state,pengcheng)),{...startStock,grain:startStock.grain-500});
    restore(state);
  }
  assert.ok(serializeCampaign(s)===serializeCampaign(copy));
});
