import './helpers/library-traits.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign} from '../strategic-campaign.mjs';
import {
 assignDiplomat,diplomaticAIPlan,diplomaticCandidates,lordCity,
 planDiplomaticAI,prepareDiplomaticProposal,
} from '../diplomacy.mjs';
import {diplomaticAssignment} from '../diplomacy-relations.mjs';
import {fundCities} from './resource-fixtures.mjs';
import {prepareGrainBuyer} from './helpers/diplomacy-campaign.mjs';

for(const [cityReserve,diplomaticReserve] of [[1500,1000],[1000,1500]]){
 test(`envoy planning and player departure both use the paying city's reserve (${cityReserve}/${diplomaticReserve})`,()=>{
  const faction='yuan',id='person-16',s=newCampaign(281,'guandu-200',faction);
  fundCities(s,9000);
  const city=s.cities.find(c=>c.id==='town-3'),policy=s.campaign.diplomacy.policies[faction];
  assert.notEqual(lordCity(s,faction).id,city.id);
  city.budget.goldReserve=cityReserve;
  policy.goldReserve=diplomaticReserve;
  city.gold=1599;
  const row=()=>diplomaticAIPlan(s,faction).find(q=>q.officerId===id&&q.direction==='friendship');
  const before=serializeCampaign(s);
  assert.equal(row(),undefined);
  assert.equal(serializeCampaign(s),before);

  ++city.gold;
  const available=row();
  assert.ok(available);
  --city.gold;
  assert.ok(assignDiplomat(s,id,'friendship').applied,'the player may keep a waiting appointment');
  const assignment=diplomaticAssignment(s,id);
  assert.equal(assignment.homeCity,city.id);
  const candidate=diplomaticCandidates(s,assignment).find(c=>c.other===available.target&&c.goal===available.goal);
  assert.ok(candidate);
  assert.equal(prepareDiplomaticProposal(s,assignment,candidate),null);
  assert.equal(assignment.waiting,'办事经费不足');
  assert.equal(city.gold,1599);
  assert.equal(policy.fees,0);
  ++city.gold;
  const proposal=prepareDiplomaticProposal(s,assignment,candidate);
  assert.equal(proposal.expenses[faction],100);
  assert.equal(city.gold,1500);
  assert.equal(policy.fees,100);
 });
}

test('an incumbent cannot borrow a colleague’s fee discount to change jobs',()=>{
 const faction='force-2',incumbent='person-99',discounted='person-123';
 const s=newCampaign(281,'warlords-194','cao',{allAI:true}),d=s.campaign.diplomacy;
 fundCities(s,9000);
 prepareGrainBuyer(s,faction);
 for(const policy of Object.values(d.policies))policy.feeBudget=0;
 const policy=d.policies[faction];
 Object.assign(policy,{feeTurn:0,feeBudget:600,fees:550});
 assert.ok(assignDiplomat(s,incumbent,'negotiation',{faction,scheduled:true}).applied);
 const seat=lordCity(s,faction),cash=seat.gold;
 const incumbentRole=structuredClone(diplomaticAssignment(s,incumbent));
 const rows=diplomaticAIPlan(s,faction).filter(q=>q.direction==='friendship');
 assert.ok(rows.some(q=>q.officerId===discounted));
 assert.ok(!rows.some(q=>q.officerId===incumbent));
 planDiplomaticAI(s);
 const retained=diplomaticAssignment(s,incumbent);
 assert.equal(retained.direction,incumbentRole.direction);
 assert.equal(retained.version,incumbentRole.version);
 const mission=d.proposals.find(p=>p.officerId===discounted);
 assert.equal(mission?.goal,'friendship');
 assert.equal(mission.expenses[faction],50);
 assert.equal(cash-seat.gold,50);
 assert.equal(policy.fees,600);
});

test('planning at the next turn sees the renewed fee budget without rewriting its ledger',()=>{
 const faction='force-13',id='person-179',s=newCampaign(290166,'warlords-194',faction);
 fundCities(s,9000);
 const policy=s.campaign.diplomacy.policies[faction];
 Object.assign(policy,{feeTurn:0,feeBudget:100,fees:100});
 const row=()=>diplomaticAIPlan(s,faction).find(q=>q.officerId===id&&q.direction==='friendship');
 assert.equal(row(),undefined);
 s.campaign.day=11;
 s.turn=2;
 const before=serializeCampaign(s),available=row();
 assert.ok(available);
 assert.equal(serializeCampaign(s),before);
 assert.ok(assignDiplomat(s,id,'friendship').applied);
 const a=diplomaticAssignment(s,id);
 const candidate=diplomaticCandidates(s,a).find(c=>c.other===available.target&&c.goal===available.goal);
 assert.ok(candidate);
 assert.equal(prepareDiplomaticProposal(s,a,candidate).expenses[faction],100);
 assert.deepEqual([policy.feeTurn,policy.fees],[1,100]);
});
