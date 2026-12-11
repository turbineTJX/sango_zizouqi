import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {brotliDecompressSync} from 'node:zlib';
import {advanceCampaignDay,serializeCampaign,setObserverFaction,validateCampaign} from '../strategic-campaign.mjs';
import {advanceDiplomacy} from '../diplomacy.mjs';
import {diplomacyMarkup} from '../diplomacy-view.mjs';
import {roadCost} from '../road-metrics.mjs';
import {DIPLOMACY_RULES} from '../data/design/diplomacy-rules.mjs';

const bytes=brotliDecompressSync(readFileSync(new URL('../scripts/ai-validation/cases/fixtures/redcliffs-contract-day1701.json.br',import.meta.url)));
const load=()=>validateCampaign(JSON.parse(bytes));
function facts(s){
 const officer=s.campaign.idle.find(o=>o.unit.id==='person-523');
 const project=s.campaign.diplomacy.proposals.find(p=>p.id===215);
 const posting=s.campaign.diplomacy.assignments.find(a=>a.officerId===officer.unit.id);
 const city=id=>s.cities.find(c=>c.id===id);
 return {officer,project,posting,city,policy:s.campaign.diplomacy.policies[officer.faction]};
}
test('Fan Shi returns from the actual road after Wan falls and charges the new city once',()=>{
 const s=load(),{officer,project,posting,city}=facts(s),m=officer.unit.mission;
 assert.equal(m.phase,'return');assert.equal(m.homeCity,'wan');assert.notEqual(city('wan').owner,officer.faction);
 assert.equal(m.location,'junction:town-29:wan');assert.equal(project.status,'cancelled');
 const oldGold=city('wan').gold,newGold=city('runan').gold,paid=project.expenses[officer.faction],copy=load();
 advanceDiplomacy(s);advanceDiplomacy(copy);
 assert.equal(serializeCampaign(s),serializeCampaign(copy));
 assert.equal(officer.location,'runan');assert.equal(officer.unit.homeCity,officer.location);assert.equal(officer.unit.mission,undefined);
 assert.equal(city('wan').gold,oldGold);assert.equal(city('runan').gold,newGold-DIPLOMACY_RULES.dailyFare);
 assert.equal(project.expenses[officer.faction],paid+DIPLOMACY_RULES.dailyFare);
 assert.equal(posting.homeCity,officer.location);assert.equal(posting.projectId,null);assert.equal(project.status,'cancelled');
 const final=serializeCampaign(s);advanceDiplomacy(s);assert.equal(serializeCampaign(s),final);
 validateCampaign(JSON.parse(final));
 assert.equal(setObserverFaction(s,officer.faction),null);
 assert.match(diplomacyMarkup(s),/樊氏已返回汝南/);
});
test('closed roads retain the traveller and costs until a funded legal route reopens',()=>{
 const s=load(),{officer,project,policy}=facts(s),m=officer.unit.mission,start=m.location;
 const paid=project.expenses[officer.faction],roads=s.roads;
 s.roads=roads.filter(([from,to])=>from!==start&&to!==start);
 advanceDiplomacy(s);
 assert.equal(m.blocked,'无合法返城路线');assert.equal(m.location,start);
 assert.equal(project.expenses[officer.faction],paid);
 s.roads=roads;advanceCampaignDay(s);
 const budget=policy.feeBudget;policy.feeBudget=0;advanceDiplomacy(s);
 assert.equal(m.blocked,'外交行资不足，等待经费');assert.equal(m.homeCity,'runan');
 assert.equal(m.location,start);assert.deepEqual(m.route,['runan']);assert.equal(project.expenses[officer.faction],paid);
 const copy=validateCampaign(JSON.parse(serializeCampaign(s)));
 for(const world of [s,copy]){
  const row=facts(world);row.policy.feeBudget=budget;advanceCampaignDay(world);advanceDiplomacy(world);
  assert.equal(row.officer.location,'runan');assert.notEqual(row.officer.unit.mission?.projectId,row.project.id);
  assert.equal(row.posting.homeCity,'runan');assert.equal(row.posting.projectId,null);
  assert.equal(row.project.expenses[row.officer.faction],paid+DIPLOMACY_RULES.dailyFare);
 }
 assert.equal(serializeCampaign(copy),serializeCampaign(s));
});
test('a return destination lost mid-edge reverses at the actual position while the purse is empty',()=>{
 const s=load(),{officer,policy}=facts(s),m=officer.unit.mission;
 const from=m.location,to=m.route[0],distance=roadCost(s,from,to);
 const progress=distance/3;m.progress=progress;policy.feeBudget=0;
 advanceDiplomacy(s);
 assert.equal(m.homeCity,'runan');assert.equal(m.location,to);assert.deepEqual(m.route,[from,'runan']);
 assert.equal(m.progress,distance-progress);assert.equal(m.blocked,'外交行资不足，等待经费');
 validateCampaign(JSON.parse(serializeCampaign(s)));
});
