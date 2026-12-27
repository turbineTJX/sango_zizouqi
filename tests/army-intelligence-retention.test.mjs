import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign} from './helpers/auto-domestic-campaign.mjs';
import {fieldFromCity} from './helpers/field-campaign.mjs';
import {finishDomesticDay} from '../domestic.mjs';
import {observeFixtureCity} from './helpers/observed-city.mjs';
import {advanceDiplomacy} from '../diplomacy.mjs';
import {advanceScouting,dispatchScout,scoutAssignment} from '../scouting.mjs';
import {scoutVisionProxy} from '../scouting-state.mjs';
import {armyIntelligence,armyObservation,armyVisible,updateVision} from '../strategic-vision.mjs';

const observer='yuan';
const records=s=>s.campaign.vision.factions[observer].armies;

function nextDate(s){
  finishDomesticDay(s);
  s.campaign.day++;s.turn=Math.ceil(s.campaign.day/10);
  s.campaign.phase='executing';
}

function historicalReports(s){
  // The IDs represent successive disbanded columns, each seen with the same officer.
  const start=s.nextId;
  s.nextId+=200;
  const army=fieldFromCity(s,'town-12',{ids:['person-342']});
  const data=armyObservation(s,army), reports={};
  for(let n=start+199;n>=start;n--){
    const id='a'+n;
    const day=n===99||n===100?1:2;
    reports[id]={day,receivedDay:n===99||n===101?s.campaign.day:day,data:{...data,id}};
  }
  return {army,reports};
}

function directFixture(){
  const s=newCampaign(682791,'guandu-200');
  nextDate(s);
  nextDate(s);
  const {army,reports}=historicalReports(s);
  s.campaign.vision.factions[observer].armies=reports;
  army.location='ye';
  return {s,army};
}

test('direct army sight keeps the latest 200 observations and refreshes an existing ID in place',()=>{
  const {s,army}=directFixture();
  const snapshot=structuredClone(records(s).a100);
  updateVision(s);
  const kept=records(s);
  assert.equal(Object.keys(kept).length,200);
  assert.equal(kept.a99,undefined,'the late delivery of an old observation does not make it new');
  assert.deepEqual(kept.a100,snapshot,'same-day ties use numeric army IDs');
  assert.equal(kept[army.id].day,3);
  nextDate(s);
  army.units[0].troops--;
  updateVision(s);
  const last=structuredClone(records(s)[army.id]);
  assert.equal(Object.keys(records(s)).length,200);
  assert.equal(last.day,4);
  assert.equal(last.data.units[0].troops,army.units[0].troops);
  nextDate(s);
  army.disbanded=true;
  army.units[0].troops=0;
  assert.deepEqual(armyIntelligence(s,army.id,observer),last);
});

test('army memory rejects over-limit and invalid records, and valid disbanded IDs survive reload',()=>{
  const {s,army}=directFixture();
  records(s)[army.id]={day:3,receivedDay:3,data:armyObservation(s,army)};
  assert.throws(()=>validateCampaign(JSON.parse(serializeCampaign(s))),/战争迷雾情报/);
  updateVision(s);
  const original=serializeCampaign(s);
  const loaded=validateCampaign(JSON.parse(original));
  assert.equal(Object.keys(records(loaded)).length,200);
  assert.equal(records(loaded).a99,undefined);
  assert.deepEqual(records(loaded).a100,records(s).a100);
  assert.equal(records(loaded).a101.day,2);
  assert.equal(records(loaded).a101.receivedDay,3);
  assert.deepEqual(records(loaded)[army.id],records(s)[army.id]);
  const saved=serializeCampaign(loaded);
  assert.equal(serializeCampaign(validateCampaign(JSON.parse(saved))),saved);

  const hiddenOrders=JSON.parse(original);
  records(hiddenOrders).a100.data.target='ye';
  assert.throws(()=>validateCampaign(hiddenOrders),/战争迷雾情报/);

  const unissued=JSON.parse(original), reports=records(unissued);
  const id='a'+unissued.nextId;
  reports[id]={...reports.a100,data:{...reports.a100.data,id}};
  delete reports.a100;
  assert.throws(()=>validateCampaign(unissued),/战争迷雾情报/);
});

test('diplomatic delivery conveys the original event date without creating or refreshing army observations',()=>{
  const s=newCampaign(682791,'guandu-200');
  const known=fieldFromCity(s,'town-12',{ids:['person-342']});
  const hidden=fieldFromCity(s,'town-12',{ids:['person-399']});
  known.location='ye';
  updateVision(s);
  known.location=hidden.location;
  assert.equal(armyVisible(s,known,observer),false);
  assert.equal(armyVisible(s,hidden,observer),false);
  const before=structuredClone(records(s));
  assert.equal(before[known.id].day,1);
  assert.equal(before[hidden.id],undefined);
  observeFixtureCity(s,'town-23','cao',1);
  observeFixtureCity(s,'town-27',observer,1);
  nextDate(s);
  nextDate(s);
  const clause={id:1,kind:'intelligence',from:'cao',to:observer,enemy:'sunce',effectiveDay:3,status:'waiting'};
  const exchange={...clause,id:2,from:observer,to:'cao'};
  const diplomacy=s.campaign.diplomacy;
  // Begin at the delivery step of an already signed intelligence clause.
  diplomacy.contracts.push({id:diplomacy.nextId++,version:1,goal:'intelligence',status:'signed',
    factions:['cao',observer],sites:{cao:'xuchang',yuan:'ye'},clauses:[clause,exchange],escrow:[]});
  advanceDiplomacy(s);
  assert.equal(clause.status,'done');
  const dispatch=s.campaign.vision.factions[observer].dispatches['town-23'];
  assert.equal(dispatch.day,1);
  assert.equal(dispatch.receivedDay,3);
  assert.equal(dispatch.from,'cao');
  assert.equal(exchange.status,'done');
  assert.deepEqual(records(s),before);
  nextDate(s);
  advanceDiplomacy(s);
  assert.equal(s.campaign.vision.factions[observer].dispatches['town-23'].receivedDay,3);
  assert.deepEqual(records(s),before);
});

test('a passing scout keeps a dated army sighting after losing sight and bounds its own contact reports',()=>{
  const s=newCampaign(682791,'guandu-200');
  assert.equal(dispatchScout(s,'ye','ju','town-12',{faction:observer,scheduled:true}),null);
  const task=scoutAssignment(s,'ju');
  for(let day=1;day<14;day++){
    advanceScouting(s);
    nextDate(s);
  }
  const {army,reports}=historicalReports(s);
  army.units.forEach(u=>u.equipment.ship='ship');
  const contacts=Object.entries(reports).map(([id,report])=>({
    key:'army:'+id,kind:'army',id,name:report.data.name,firstDay:1,report
  }));
  const evicted=structuredClone(contacts.find(c=>c.id==='a99'));
  task.contacts.push(...contacts);
  s.campaign.vision.factions[observer].armies=reports;
  // Meet on the road past Baima, then move the column outside the trail.
  Object.assign(army,scoutVisionProxy(s,task),{target:task.targetCity,route:[...task.route]});
  assert.ok(armyVisible(s,army,observer));
  advanceScouting(s);
  Object.assign(army,{location:'town-12',travel:null,target:null,route:[]});
  assert.equal(armyVisible(s,army,observer),false);
  const recent=task.contacts.find(c=>c.kind==='army'&&c.id===army.id);
  assert.ok(recent);
  assert.equal(recent.report.day,14);
  assert.equal(recent.report.receivedDay,14);
  assert.equal(recent.report.data.target,null);
  assert.deepEqual(recent.report.data.route,[]);
  assert.deepEqual(armyIntelligence(s,army.id,observer),recent.report);
  assert.equal(Object.keys(records(s)).length,200);
  assert.equal(task.contacts.filter(c=>c.kind==='army').length,200);
  assert.ok(!task.contacts.some(c=>c.key===evicted.key));
  assert.equal(records(s).a99,undefined);

  const otherContacts=task.contacts.filter(c=>c.kind!=='army');
  assert.ok(otherContacts.length>0);
  const old=JSON.parse(serializeCampaign(s));
  delete scoutAssignment(old,'ju').forgottenArmyDays;
  scoutAssignment(old,'ju').contacts.push(evicted);
  const invalid=structuredClone(old);
  scoutAssignment(invalid,'ju').contacts.at(-1).report.receivedDay=0;
  assert.throws(()=>validateCampaign(invalid),/侦察工作/);
  assert.throws(()=>validateCampaign(old),/侦察工作/);
  const loaded=validateCampaign(JSON.parse(serializeCampaign(s))), loadedContacts=scoutAssignment(loaded,'ju').contacts;
  assert.equal(loadedContacts.filter(c=>c.kind==='army').length,200);
  assert.ok(!loadedContacts.some(c=>c.key===evicted.key));
  assert.deepEqual(loadedContacts.filter(c=>c.kind!=='army'),otherContacts);
  assert.deepEqual(loadedContacts.find(c=>c.key===recent.key),recent);

  const loadedTask=scoutAssignment(loaded,'ju');
  const returning=fieldFromCity(loaded,'town-12',{id:'a99',ids:['person-399']});
  returning.units.forEach(u=>u.equipment.ship='ship');
  Object.assign(returning,scoutVisionProxy(loaded,loadedTask),{target:loadedTask.targetCity,route:[...loadedTask.route]});
  nextDate(loaded);
  advanceScouting(loaded);
  const again=loadedTask.contacts.find(c=>c.key===evicted.key);
  assert.equal(again.firstDay,evicted.firstDay);
  assert.equal(again.report.day,15);
  assert.ok(!loaded.campaign.personnelEvents.some(e=>e.id===`scout:${task.id}:${again.key}:intel`));
});
