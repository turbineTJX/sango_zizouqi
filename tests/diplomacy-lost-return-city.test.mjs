import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {finishDomesticDay} from '../domestic.mjs';
import {advanceDiplomacy} from '../diplomacy.mjs';
import {roadCost} from '../road-metrics.mjs';
import {DIPLOMACY_RULES} from '../data/design/diplomacy-rules.mjs';
import {proposeDiplomatic} from './helpers/diplomacy-campaign.mjs';

// A friendly post has no gold. Even while standing in it, the envoy must
// find a real treasury and pay the fare before moving on to Pengcheng.
const junction='junction:atlas-pengcheng:town-10',lost='town-10',home='atlas-pengcheng';
function load(){
 const s=newCampaign(281,'guandu-200'),{p,o}=proposeDiplomatic(s);
 const posting=s.campaign.diplomacy.assignments.find(a=>a.officerId===o.unit.id);
 // Isolate a cancelled envoy returning along an existing edge to a lost home.
 // Allow one fare and no immediate second assignment.
 const policy=s.campaign.diplomacy.policies.cao;
 policy.feeBudget=policy.fees+DIPLOMACY_RULES.dailyFare;
 const original=s.cities.find(c=>c.id===o.location);
 original.units=original.units.filter(u=>u!==o.unit);
 s.campaign.idle=s.campaign.idle.filter(a=>a.unit.id!==o.unit.id);
 s.campaign.idle.push({unit:o.unit,faction:'cao',location:junction,destination:null,remainingDays:0});
 p.status='cancelled';posting.homeCity=lost;
 Object.assign(o.unit.mission,{homeCity:lost,location:junction,route:[lost],phase:'return',cancelled:true,workDone:true,lastDay:0});
 return s;
}
function facts(s){
 const officer=s.campaign.idle.find(o=>o.unit.mission?.type==='diplomacy');
 const project=s.campaign.diplomacy.proposals.find(p=>p.id===officer.unit.mission.projectId);
 const posting=s.campaign.diplomacy.assignments.find(a=>a.officerId===officer.unit.id);
 const city=id=>s.cities.find(c=>c.id===id);
 return {officer,project,posting,city,policy:s.campaign.diplomacy.policies[officer.faction]};
}

test('an envoy whose home fell reaches a friendly city and pays there only once',()=>{
 const s=load(),{officer,project,posting,city}=facts(s);
 assert.notEqual(city(lost).owner,officer.faction);
 assert.equal(city(junction).owner,officer.faction);
 assert.equal(city(junction).citySize,'small');
 assert.equal(city(junction).gold,0);
 const oldGold=city(lost).gold,newGold=city(home).gold,paid=project.expenses.cao;
 const copy=validateCampaign(JSON.parse(serializeCampaign(s)));
 advanceDiplomacy(s);advanceDiplomacy(copy);
 assert.equal(serializeCampaign(s),serializeCampaign(copy));
 assert.equal(officer.location,home);assert.equal(officer.unit.homeCity,home);
 assert.equal(officer.unit.mission,undefined);
 assert.equal(city(lost).gold,oldGold);assert.equal(city(home).gold,newGold-DIPLOMACY_RULES.dailyFare);
 assert.equal(project.expenses.cao,paid+DIPLOMACY_RULES.dailyFare);
 assert.equal(posting.homeCity,home);assert.equal(posting.projectId,null);assert.equal(project.status,'cancelled');
 const final=serializeCampaign(s);advanceDiplomacy(s);assert.equal(serializeCampaign(s),final);
 validateCampaign(JSON.parse(final));
});
test('closed roads and missing funds defer the return without charging the envoy',()=>{
 const s=load(),{officer,project,policy}=facts(s),m=officer.unit.mission;
 const paid=project.expenses.cao,roads=s.roads,budget=policy.feeBudget;
 s.roads=roads.filter(edge=>!edge.includes(junction));
 advanceDiplomacy(s);
 assert.ok(m.blocked);assert.equal(m.location,junction);assert.equal(project.expenses.cao,paid);
 s.roads=roads;finishDomesticDay(s);s.campaign.phase='executing';s.campaign.day++;policy.feeBudget=0;
 advanceDiplomacy(s);
 assert.ok(m.blocked);assert.equal(m.homeCity,home);
 assert.equal(m.location,junction);assert.deepEqual(m.route,[home]);assert.equal(project.expenses.cao,paid);
 const copy=validateCampaign(JSON.parse(serializeCampaign(s)));
 for(const world of [s,copy]){
  const row=facts(world);row.policy.feeBudget=budget;finishDomesticDay(world);world.campaign.day++;advanceDiplomacy(world);
  assert.equal(row.officer.location,home);assert.equal(row.posting.homeCity,home);
  assert.equal(row.project.expenses.cao,paid+DIPLOMACY_RULES.dailyFare);
 }
 assert.equal(serializeCampaign(copy),serializeCampaign(s));
});
test('loss of the return city mid-edge preserves the physical position without funds',()=>{
 const s=load(),{officer,policy}=facts(s),m=officer.unit.mission;
 const distance=roadCost(s,junction,lost),progress=distance/3;m.progress=progress;policy.feeBudget=0;
 advanceDiplomacy(s);
 assert.equal(m.homeCity,home);assert.equal(m.location,lost);assert.deepEqual(m.route,[junction,home]);
 assert.equal(m.progress,distance-progress);assert.ok(m.blocked);
 validateCampaign(JSON.parse(serializeCampaign(s)));
});
