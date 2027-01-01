import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {openCouncil} from '../council-plan.mjs';
import {appointmentReview,fillFactionAppointments} from '../faction-affairs.mjs';
import {openGrainRelief,selectGrainSource,reliefCommand,grainReliefView} from '../grain-relief.mjs';
import {requestStrategicOrder} from '../strategic-orders.mjs';
import {advancePersonnel} from '../personnel-movement.mjs';
import {reconcileDomestic} from '../domestic.mjs';
import {syncResourceTotals} from '../city-resources.mjs';
import {updateCityBudgetAlerts} from '../city-budget.mjs';

const campaign=()=>newCampaign(31,'guandu-200','force-2');

test('统一委任核对拟案差异与未派出的侦察，预览不改现令或拟案',()=>{
 const s=campaign(),hall=openCouncil(s),old=serializeCampaign(s),proposal=structuredClone(hall.proposal.draft);
 const {draft}=appointmentReview(s,hall);
 assert.equal(serializeCampaign(s),old);
 assert.deepEqual(hall.proposal.draft,proposal);
 assert.equal(draft.original,hall.rows.domestic.length);
 assert.equal(draft.scouts.length,2);
 assert.ok(draft.differences.length);
 assert.ok(!appointmentReview(s,openCouncil(s,{manual:true})).draft);
 fillFactionAppointments(s);
 const actual=openCouncil(s,{manual:true});
 assert.equal(actual.rows.domestic.length,draft.appointed);
 assert.equal(actual.rows.scout.length,0);
 for(const change of draft.differences){
  const assignment=s.campaign.domestic.assignments.find(a=>a.officerId===change.officerId);
  assert.equal(assignment?.direction,change.to?.direction);
 }
});

function shortage(){
 const s=campaign(),source=s.cities.find(c=>c.name==='小沛'),post=s.cities.find(c=>c.name==='任城');
 const u=source.units.pop();u.homeCity=post.id;post.units.push(u);post.grain=0;
 reconcileDomestic(s);syncResourceTotals(s);updateCityBudgetAlerts(s);
 assert.match(post.budget.warning,/grain/);
 return {s,source,post};
}

test('缺粮府只作收粮方，复核不扣粮，押运到府后才入库',()=>{
 const {s,source,post}=shortage(),before=serializeCampaign(s);
 const p=openGrainRelief(s,post.id);
 assert.ok(p.sources.every(c=>c.id!==post.id));
 selectGrainSource(s,p,source.id);
 const from=p.sources.find(c=>c.id===p.city);
 assert.ok(p.amount>0);
 p.officer=from.people.find(u=>!u.troops&&!u.wounded).id;
 assert.match(grainReliefView(s,p).body,/小沛 → 任城/);
 const stock=source.grain,{command}=reliefCommand(s,p);
 assert.equal(serializeCampaign(s),before);
 assert.equal(requestStrategicOrder(s,command).applied,true);
 assert.equal(source.grain,stock-p.amount);
 assert.equal(post.grain,0);
 const copy=validateCampaign(JSON.parse(serializeCampaign(s)));
 const convoy=copy.campaign.idle.find(o=>o.unit.id===p.officer);
 assert.equal(convoy.destination,post.id);
 assert.equal(convoy.remainingDays,from.days);
 for(let i=0;i<from.days&&convoy.destination;i++)advancePersonnel(copy,convoy);
 assert.equal(convoy.location,post.id);
 assert.equal(copy.cities.find(c=>c.id===post.id).grain,p.amount);
});

test('运粮换来源清除旧押运人，无粮、超额、失去收粮地或不在筹划时不可发令',()=>{
 const {s,source,post}=shortage(),p=openGrainRelief(s,post.id);
 selectGrainSource(s,p,source.id);
 const from=p.sources.find(c=>c.id===p.city);
 p.officer=from.people[0].id;
 for(const n of [0,NaN,1.2,source.grain+1]){
  p.amount=n;assert.ok(reliefCommand(s,p).error);
 }
 selectGrainSource(s,p,'town-9');
 assert.equal(p.officer,null);
 selectGrainSource(s,p,source.id);p.officer=from.people[0].id;
 s.campaign.phase='executing';assert.ok(reliefCommand(s,p).error);
 s.campaign.phase='planning';post.owner='force-1';assert.ok(reliefCommand(s,p).error);
 post.owner=source.owner;
 for(const c of s.cities.filter(c=>c.owner===source.owner))c.grain=0;
 assert.ok(reliefCommand(s,p).error);
 const empty=openGrainRelief(s,post.id);
 assert.match(grainReliefView(s,empty).body,/暂无可用粮源/);
});
