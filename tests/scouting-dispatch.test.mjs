import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign} from './helpers/auto-domestic-campaign.mjs';
import {dispatchScout,scoutCandidates,scoutRoute,scoutJourney,advanceScouting,reconcileScouting,recallScout,scoutAssignment} from '../scouting.mjs';
import {scoutingMarkup,scoutingReportMarkup,scoutSelection,scoutPointPlan,changeScoutRoute,undoScoutRoute} from '../scouting-view.mjs';
import {assignmentCandidates} from '../assignment-picker.mjs';
import {mapTargetSummary} from '../map-target-picker.mjs';
import {cityVisible,cityIntelligence,updateVision} from '../strategic-vision.mjs';
import {armyMapMarkers} from '../strategic-army-markers.mjs';
import {requestStrategicOrder} from '../strategic-orders.mjs';
import {assignDomestic,finishDomesticDay,cancelDomestic} from '../domestic.mjs';
import {finishTalentDay} from '../talent-lifecycle.mjs';
import {syncResourceTotals} from '../city-resources.mjs';
import {MOVEMENT_RULES} from '../data/design/movement-rules.mjs';

function fixture(){const s=newCampaign(203,'guandu-200'),home=s.cities.find(c=>c.id==='xuchang'),target=s.cities.find(c=>c.id==='chenliu'),officer=scoutCandidates(s,home.id)[0];return {s,home,target,officer};}
const step=s=>{advanceScouting(s);finishDomesticDay(s);s.campaign.day++;s.turn=Math.floor((s.campaign.day-1)/10)+1;s.campaign.phase='executing';};

test('route days and fees are shared by the endpoint table, map summary and always visible dispatch summary',()=>{
 const {s,home,target,officer}=fixture(),selection={city:home.id,officer:officer.unit.id,target:target.id},route=scoutRoute(s,home.id,target.id),trip=scoutJourney(s,home.id,route),before=serializeCampaign(s);
 assert.equal(trip.days,15);assert.equal(trip.gold,40);
 const row=assignmentCandidates(s,{kind:'scout-target',city:home.id,officer:officer.unit.id}).find(r=>r.id===target.id);assert.equal(row.days,trip.days);assert.equal(row.gold,trip.gold);
 const markup=scoutingMarkup(s,selection);assert.match(markup,/预计用时/);assert.match(markup,/class="scout-cost">40 金/);assert.match(markup.match(/<footer[\s\S]*$/)[0],/scout-route">15 天[\s\S]*scout-cost">40 金/);assert.equal(markup.match(/class="scout-cost"/g).length,1);
 assert.match(mapTargetSummary(s,{kind:'scout-target'},target,{scout:selection}),/预计用时 15 天 · 费用 40 金/);
 const detour=scoutRoute(s,home.id,target.id,['junction:atlas-qiao:xuchang']);assert.ok(detour);const longer=scoutJourney(s,home.id,detour);assert.ok(longer.days>trip.days);assert.equal(longer.gold,Math.ceil(longer.days/MOVEMENT_RULES.scouting.daysPerFee)*MOVEMENT_RULES.scouting.goldPerFee);
 const preview=scoutingMarkup(s,{...selection,route:detour});assert.ok(preview.includes(`scout-route">${longer.days} 天`)&&preview.includes(`scout-cost">${longer.gold} 金`));assert.equal(serializeCampaign(s),before);
});

test('ordered scouting stops and a detour to an existing city quote the same trip without losing a draft',()=>{
 const s=newCampaign(203,'coalition-190'),before=serializeCampaign(s),city='chenliu',officer='person-447';
 const w='junction:chenliu:xuchang',y='junction:atlas-qiao:xuchang',end='xuchang';
 const pick=(draft,id)=>scoutPointPlan(s,draft,scoutSelection(s,draft),id);
 for(const points of [[w,y,end],[end,y]]){
  const draft={city,officer};
  for(const id of points){
   const next=pick(draft,id);assert.ok(next);changeScoutRoute(draft,next);
  }
  assert.deepEqual(draft.route,[w,y,end]);
  const original=structuredClone(draft);
  for(const id of [end,city,w,y,'missing','junction:chenliu:town-12'])assert.equal(pick(draft,id),null);
  assert.deepEqual(draft,original);
  const target=s.cities.find(c=>c.id===end);
  const preview=mapTargetSummary(s,{kind:'scout-target'},target,{scout:draft});
  assert.match(preview,/>3 段<.*23 天.*60 金/);
  assert.deepEqual(JSON.parse(preview.match(/data-list-detail="([^"]+)"/)[1].replaceAll('&quot;','"')).rows,[[1,'陈留','尉氏'],[2,'尉氏','鄢陵'],[3,'鄢陵','许昌']]);
  const row=assignmentCandidates(s,{kind:'scout-target',city,officer,draft}).find(n=>n.id===end);
  assert.deepEqual([row.days,row.gold],[23,60]);
  const picker={...draft};undoScoutRoute(picker);
  assert.equal(picker.target,points.at(-2));assert.deepEqual(draft,original);
 }
 assert.equal(serializeCampaign(s),before);
});

test('dispatch deducts the quoted fee once from the actual source city and save/load or daily travel never charges again',()=>{
 const {s,home,target,officer}=fixture(),other=s.cities.find(c=>c.owner===home.owner&&c!==home),gold=home.gold,total=s.gold,otherGold=other.gold;
 assert.equal(dispatchScout(s,home.id,officer.unit.id,target.id),null);const task=scoutAssignment(s,officer.unit.id);assert.equal(task.plannedDays,15);assert.equal(task.paidGold,40);assert.equal(home.gold,gold-40);assert.equal(s.gold,total-40);assert.equal(other.gold,otherGold);
 const copy=validateCampaign(JSON.parse(serializeCampaign(s)));for(const state of [s,copy]){advanceScouting(state);advanceScouting(state);assert.equal(state.cities.find(c=>c.id===home.id).gold,gold-40);}
 assert.equal(serializeCampaign(s),serializeCampaign(copy));
});

test('scout alerts identify surveyed prefectures and show the observed bandit garrison',()=>{
 const s=newCampaign(203,'coalition-190'),home=s.cities.find(c=>c.id==='chenliu'),officer=scoutCandidates(s,home.id)[0];
 const targets=assignmentCandidates(s,{kind:'scout-target',city:home.id,officer:officer.unit.id});
 assert.equal(targets.find(n=>n.name==='鄢陵').kind,'府');
 const via='junction:atlas-qiao:xuchang',route=scoutRoute(s,home.id,'xuchang',[via]);
 assert.equal(dispatchScout(s,home.id,officer.unit.id,'xuchang',{route}),null);
 const task=scoutAssignment(s,officer.unit.id);
 for(let i=0;i<19;i++)step(s);
 assert.equal(task.location,via);
 const prefecture=task.contacts.find(c=>c.id===via),camp=task.contacts.find(c=>c.kind==='bandit'&&c.report.data.nodeId===via);
 const alert=c=>s.campaign.personnelEvents.find(e=>e.id===`scout:${task.id}:${c.key}:intel`).text;
 const detail=c=>scoutingReportMarkup(s,{task:task.id,key:c.key}).body;
 assert.ok(alert(prefecture).includes('鄢陵（府）'));
 assert.match(detail(prefecture),/<dt>类型<\/dt><dd>府<\/dd>/);
 assert.match(detail(prefecture),/存粮.*主将在城兵力/);
 assert.doesNotMatch(detail(prefecture),/城门耐久|本城金|预备兵/);
 const troops=camp.report.data.units.reduce((sum,u)=>sum+u.troops,0);
 assert.ok(alert(camp).includes(`${camp.name}，守兵${troops}人`));
 assert.match(detail(camp),/<h3>贼寨守军<\/h3>/);
});

test('insufficient source funds reject before interrupting old work or spending another city treasury',()=>{
 const {s,home,target,officer}=fixture();assert.equal(assignDomestic(s,home.id,'commerce',officer.unit.id),null);home.gold=39;syncResourceTotals(s);const before=serializeCampaign(s);
 const result=requestStrategicOrder(s,{kind:'scout',cityId:home.id,officerIds:[officer.unit.id],target:target.id},'now');assert.match(result.error,/金不足/);assert.equal(serializeCampaign(s),before);
 const html=scoutingMarkup(s,{city:home.id,officer:officer.unit.id,target:target.id});assert.match(html,/本城金不足/);assert.match(html.match(/<button[^>]*data-action="scout-dispatch"[^>]*>/)[0],/disabled/);
});

test('returning from a conflict confirmation spends nothing and accepting pays the actual route fee once',()=>{
 const {s,home,target,officer}=fixture();assert.equal(assignDomestic(s,home.id,'commerce',officer.unit.id),null);const before=serializeCampaign(s),gold=home.gold,command={kind:'scout',cityId:home.id,officerIds:[officer.unit.id],target:target.id};
 assert.ok(requestStrategicOrder(s,command,null).confirmation);assert.equal(serializeCampaign(s),before);assert.ok(requestStrategicOrder(s,command,'now').applied);assert.equal(s.cities.find(c=>c.id===home.id).gold,gold-40);assert.equal(s.campaign.domestic.assignments.some(a=>a.officerId===officer.unit.id),false);
});

test('arrival scans the destination then removes the scout and releases the officer while timed vision and reports remain',()=>{
 const {s,home,officer}=fixture(),target=s.cities.find(c=>c.id==='runan'),trip=scoutJourney(s,home.id,scoutRoute(s,home.id,target.id));assert.equal(cityVisible(s,target.id),false);assert.equal(dispatchScout(s,home.id,officer.unit.id,target.id),null);const task=scoutAssignment(s,officer.unit.id),paid=home.gold;
 assert.match(armyMapMarkers(s,{}),new RegExp(`data-scout-task="${task.id}"`));
 for(let day=1;day<=trip.days;day++){step(s);assert.equal(!!scoutAssignment(s,officer.unit.id),day<trip.days);assert.equal(home.gold,paid);}
 assert.equal(officer.unit.scouting,undefined);assert.equal(task.location,target.id);assert.equal(cityVisible(s,target.id),true);assert.ok(cityIntelligence(s,target.id).data);assert.ok(s.campaign.personnelEvents.some(e=>e.type==='SCOUT_COMPLETE'&&e.officerId===officer.unit.id));
 assert.doesNotMatch(armyMapMarkers(s,{}),new RegExp(`data-scout-task="${task.id}"`));assert.doesNotMatch(scoutingMarkup(s),/data-action="scout-recall"/);
 const wards=structuredClone(s.campaign.vision.factions.cao.scouted),lastReport=structuredClone(cityIntelligence(s,target.id));assert.ok(wards.length);step(s);assert.deepEqual(s.campaign.vision.factions.cao.scouted,wards,'completed scouts cannot renew wards');
 const copy=validateCampaign(JSON.parse(serializeCampaign(s)));assert.equal(scoutAssignment(copy,officer.unit.id),undefined);assert.deepEqual(copy.campaign.vision.factions.cao.scouted,wards);
 while(s.campaign.day<=Math.max(...wards.map(v=>v.expiresDay)))step(s);updateVision(s);assert.equal(cityVisible(s,target.id),false);assert.ok(cityIntelligence(s,target.id).day>=lastReport.day);assert.ok(cityIntelligence(s,target.id).data);
});

test('stopping a dispatched scout releases the officer without refunding its paid expense or creating vision',()=>{
 const {s,home,target,officer}=fixture(),gold=home.gold;assert.equal(dispatchScout(s,home.id,officer.unit.id,target.id),null);assert.equal(recallScout(s,officer.unit.id),null);assert.equal(home.gold,gold-40);assert.equal(officer.unit.scouting,undefined);assert.equal(s.campaign.vision.factions.cao.scouted.length,0);
});

test('an executing scout keeps its paid order unless its dispatch city is actually lost',()=>{
 const {s,home,target,officer}=fixture(),id=officer.unit.id;
 assert.equal(dispatchScout(s,home.id,id,target.id),null);
 s.campaign.phase='executing';advanceScouting(s);
 const before=serializeCampaign(s),wards=structuredClone(s.campaign.vision.factions.cao.scouted);
 assert.ok(wards.length);
 assert.match(scoutingMarkup(s),/data-action="scout-recall"[^>]*disabled/);
 assert.match(recallScout(s,id),/旬初/);assert.equal(serializeCampaign(s),before);
 home.owner='yuan';reconcileScouting(s);
 assert.equal(scoutAssignment(s,id),undefined);assert.equal(officer.unit.scouting,undefined);
 assert.deepEqual(s.campaign.vision.factions.cao.scouted,wards);
});

test('the actual arrival day counts as work after the scouting post is released and the next idle day stays idle',()=>{
 const {s,home,target,officer}=fixture(),trip=scoutJourney(s,home.id,scoutRoute(s,home.id,target.id)),record=s.campaign.talent.records[officer.unit.id];
 assert.equal(dispatchScout(s,home.id,officer.unit.id,target.id),null);const before=record.workedDays;
 for(let i=0;i<trip.days;i++){advanceScouting(s);finishTalentDay(s,cancelDomestic);finishDomesticDay(s);s.campaign.day++;s.turn=Math.floor((s.campaign.day-1)/10)+1;}
 assert.equal(officer.unit.scouting,undefined);assert.equal(record.workedDays,before+trip.days);finishTalentDay(s,cancelDomestic);assert.equal(record.workedDays,0);
});

test('old scouting saves require a new campaign rather than inventing a missing paid fee',()=>{
 const {s,home,target,officer}=fixture();assert.equal(dispatchScout(s,home.id,officer.unit.id,target.id),null);const old=JSON.parse(serializeCampaign(s));old.campaign.scouting.version=1;delete old.campaign.scouting.tasks[0].plannedDays;delete old.campaign.scouting.tasks[0].paidGold;assert.throws(()=>validateCampaign(old),/侦察工作存档版本不兼容，请重新开始/);
});
