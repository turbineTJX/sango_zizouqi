import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign,settleCityEconomy,armyPosition} from '../strategic-campaign.mjs';
import {requestStrategicOrder} from '../strategic-orders.mjs';
import {advancePersonnel,isTransport,transportProxy} from '../personnel-movement.mjs';
import {cityBudget} from '../city-budget.mjs';
import {cityPayroll,officerSalary} from '../officer-salaries.mjs';
import {grainCapacity} from '../domestic.mjs';
import {syncResourceTotals} from '../city-resources.mjs';
import {releaseCaptive,updateCaptives} from '../officer-fates.mjs';
import {fieldFromCity} from './helpers/field-campaign.mjs';

const source='town-27',waypoint='town-23',target='town-24'; // 柴桑 → 建业 → 吴
const city=(s,id)=>s.cities.find(c=>c.id===id);
const traveler=(s,id)=>s.campaign.idle.find(o=>o.unit.id===id);
const cargo={gold:100,grain:500,manpower:100};
const empty={gold:0,grain:0,manpower:0};
const stock=(s,id)=>Object.fromEntries(Object.keys(cargo).map(k=>[k,city(s,id)[k]]));
const restore=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
function payers(s,id){
 return s.cities.filter(c=>cityPayroll(s,c).officers.some(o=>o.id===id)).map(c=>c.id);
}
function dispatch(s,id,load,destination=target){
 const order=requestStrategicOrder(s,{kind:'transfer',cityId:source,officerIds:[id],target:destination,cargo:load},'now');
 assert.equal(order.applied,true,JSON.stringify(order));
 return traveler(s,id);
}
function moveUntil(s,o,condition){
 const limit=o.remainingDays;
 for(let day=0;day<limit&&o.destination&&!condition();day++)advancePersonnel(s,o);
 assert.ok(condition(),'expected journey milestone');
}
function verifySettlement(s,expected){
 // Settle a copy so the movement and cargo checks can continue independently.
 const ledger=structuredClone(s);ledger.campaign.day=Math.ceil(ledger.campaign.day/30)*30;
 for(const [id,amount] of Object.entries(expected)){
  const c=city(ledger,id);
  assert.equal(cityBudget(ledger,c,{includeWork:false}).payroll.gold,amount,c.name);
  const before=c.gold,result=settleCityEconomy(ledger,c,{income:empty});
  assert.equal(c.payroll.lastPaid,amount,c.name);
  assert.equal(before-c.gold,amount+result.paidTroops,c.name);
 }
}

for(const [label,id,load] of [['loaded convoy','person-662',cargo],['unarmed transfer','person-470',empty]]){
 test(label+' bills the source on the road and the destination only after arrival, including reload',()=>{
  const s=newCampaign(57123,'red-cliffs-208','sunquan');
  const original=Object.fromEntries([source,waypoint,target].map(key=>[key,cityBudget(s,city(s,key),{includeWork:false}).payroll.gold]));
  const destinationStock=stock(s,target),sourceStock=stock(s,source);
  const o=dispatch(s,id,load),salary=officerSalary(s,o.unit.id);
  assert.ok(salary>0);
  assert.equal(isTransport(o),load===cargo);
  for(const key of Object.keys(load))assert.equal(stock(s,source)[key],sourceStock[key]-load[key]);
  moveUntil(s,o,()=>o.location!==source);
  if(isTransport(o)){
   assert.equal(city(s,o.location).citySize,'small');
   assert.deepEqual(payers(s,id),[source],'crossing a field post keeps the original treasury');
   moveUntil(s,o,()=>!city(s,o.location));
  }
  assert.ok(o.destination);
  assert.ok(!city(s,o.location),'an ordinary road node has no treasury');

  for(const world of [s,restore(s)]){
   const moving=traveler(world,id);
   assert.deepEqual(payers(world,id),[source]);
   verifySettlement(world,original);
   if(isTransport(moving)){
    moveUntil(world,moving,()=>moving.location===waypoint);
    assert.equal(moving.destination,target);
    assert.deepEqual(payers(world,id),[source],'a friendly stop is not an appointment');
    assert.deepEqual(moving.cargo,load);
    verifySettlement(world,original);
   }
   assert.deepEqual(stock(world,target),destinationStock);
   moveUntil(world,moving,()=>!moving.destination);
   assert.equal(moving.unit.homeCity,target);
   assert.deepEqual(payers(world,id),[target]);
   for(const key of Object.keys(load))assert.equal(stock(world,target)[key],destinationStock[key]+load[key]);
   verifySettlement(world,{...original,[source]:original[source]-salary,[target]:original[target]+salary});
  }
 });
}

test('after source ownership changes a single surviving friendly treasury pays the travelling officer',()=>{
 const s=newCampaign(57123,'red-cliffs-208','sunquan'),id='person-662',o=dispatch(s,id,cargo,'town-25');
 moveUntil(s,o,()=>o.location==='atlas-yuzhang'); // 柴桑出发，途中在豫章，目的地会稽
 city(s,source).owner='cao';
 const c=s.cities.find(t=>t.owner===o.faction);
 assert.deepEqual(payers(s,id),[c.id]);
 const control=structuredClone(s);
 control.campaign.idle=control.campaign.idle.filter(p=>p.unit.id!==id);
 const rest=cityPayroll(control,city(control,c.id)).gold;
 verifySettlement(s,{[c.id]:rest+officerSalary(s,o.unit.id)});
});

test('a saved convoy uses its dispatch city, including while waiting to unload at the destination',()=>{
 const s=newCampaign(57123,'red-cliffs-208','sunquan'),id='person-662',o=dispatch(s,id,cargo);
 const c=city(s,target);
 c.grain=grainCapacity(c)-100;
 syncResourceTotals(s);
 moveUntil(s,o,()=>o.location!==source);
 const saved=JSON.parse(serializeCampaign(s)),record=traveler(saved,id);
 record.unit.homeCity=target;
 assert.equal(record.meritTransport.source,source);
 const resume=validateCampaign(saved),waiting=traveler(resume,id),dest=city(resume,target);
 assert.deepEqual(payers(resume,id),[source]);
 moveUntil(resume,waiting,()=>waiting.location===target);
 assert.equal(waiting.destination,target);
 assert.equal(waiting.cargo.grain,400);
 assert.deepEqual(payers(restore(resume),id),[source]);
 assert.deepEqual(payers(resume,id),[source]);
 dest.grain-=400;
 assert.equal(advancePersonnel(resume,waiting),true);
 assert.equal(dest.grain,grainCapacity(dest));
 assert.deepEqual(payers(resume,id),[target]);
});

test('a light transfer redirected after the destination falls keeps its source payroll until the new arrival',()=>{
 const s=newCampaign(57123,'red-cliffs-208','sunquan'),id='person-470',lost='atlas-jingkou';
 const original=cityPayroll(s,city(s,source)).gold;
 const outbound=dispatch(s,id,empty,lost);
 advancePersonnel(s,outbound);
 assert.equal(outbound.journey.route.at(-1),lost);
 assert.ok(outbound.journey.progress>0);
 const position=armyPosition(s,transportProxy(s,outbound));
 city(s,lost).owner='cao';
 advancePersonnel(s,outbound);
 const returning=traveler(s,id);
 assert.notEqual(returning,outbound);
 assert.equal(returning.returningHome,true);
 assert.equal(returning.destination,target);
 assert.equal(returning.journey.route.at(-1),target);
 assert.deepEqual(armyPosition(s,transportProxy(s,returning)),position);
 assert.deepEqual(payers(s,id),[source]);
 verifySettlement(s,{[source]:original});
 moveUntil(s,returning,()=>!returning.destination);
 assert.deepEqual(payers(s,id),[target]);
});

test('saved transfer origins must identify a real city treasury',()=>{
 const s=newCampaign(57123,'red-cliffs-208','sunquan'),id='person-470';
 dispatch(s,id,empty);
 const saved=serializeCampaign(s);
 for(const invalid of [undefined,'absent-city',s.junctions[0].id]){
  const bad=JSON.parse(saved);
  traveler(bad,id).transferOrigin=invalid;
  assert.throws(()=>validateCampaign(bad),/人才移动或运输存档无效/);
 }
});

for(const [seed,outcome] of [[57123,'ESCAPED'],[57127,'CAPTIVE']]){
 test('intercepted convoy retains its payroll origin after '+outcome,()=>{
  const id='person-662';
  let s=newCampaign(seed,'red-cliffs-208','sunquan');
  const before=Object.fromEntries([source,target].map(key=>[key,cityPayroll(s,city(s,key)).gold]));
  const destinationStock=stock(s,target),o=dispatch(s,id,cargo),loadedStock=stock(s,source);
  const salary=officerSalary(s,o.unit.id);
  moveUntil(s,o,()=>o.location!==source);
  s=restore(s);

  // Place a real hostile column at the road node before the convoy starts its next leg.
  const depot=s.cities.find(c=>c.owner==='cao'&&c.units.some(u=>u.id!==c.governor&&!u.cityGuard));
  const guard=depot.units.find(u=>u.id!==depot.governor&&!u.cityGuard);
  const enemy=fieldFromCity(s,depot.id,{ids:[guard.id]});
  const convoy=traveler(s,id);
  enemy.location=convoy.location;
  syncResourceTotals(s);
  advancePersonnel(s,convoy);
  const events=s.campaign.personnelEvents.filter(e=>e.officerId===id).map(e=>e.type);
  assert.ok(events.includes('TRANSPORT_LOST'));
  assert.ok(events.includes(outcome));
  s=restore(s);
  if(outcome==='CAPTIVE'){
   assert.deepEqual(payers(s,id),[]);
   verifySettlement(s,{...before,[source]:before[source]-salary});
   const p=s.campaign.domestic.people.find(p=>p.id===id);
   assert.equal(p.status,'CAPTIVE');
   for(let day=0;p.custody&&day<100;day++)updateCaptives(s);
   assert.equal(p.custody,undefined);
   assert.equal(releaseCaptive(s,id,{faction:'cao'}),null);
  }
  const returning=traveler(s,id);
  assert.equal(returning.returningHome,true);
  assert.equal(returning.destination,target);
  assert.equal(returning.cargo,undefined);
  const returnSalary=officerSalary(s,returning.unit.id); // Transport losses do not demote the officer.
  assert.deepEqual(payers(s,id),[source]);
  verifySettlement(s,{...before,[source]:before[source]-salary+returnSalary});
  moveUntil(s,returning,()=>!returning.destination);
  assert.deepEqual(payers(s,id),[target]);
  verifySettlement(s,{[source]:before[source]-salary,[target]:before[target]+returnSalary});
  assert.deepEqual(stock(s,source),loadedStock);
  assert.deepEqual(stock(s,target),destinationStock);
 });
}
