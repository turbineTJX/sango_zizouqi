import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign} from '../strategic-campaign.mjs';
import {ACTIONS,assignmentFor,beginDomesticTurn,finishDomesticDay,setDomesticAutoApprove} from '../domestic.mjs';
import {assignDiplomat,diplomaticCandidates,diplomaticOfficerCandidates,dismissDiplomat,prepareDiplomaticProposal} from '../diplomacy.mjs';
import {diplomaticAssignment} from '../diplomacy-relations.mjs';
import {progressStrategicStaffing} from '../strategic-staffing.mjs';
import {fundCities} from './resource-fixtures.mjs';

const faction='yuan',officerId='person-16',direction='friendship';
function scene(allAI){
 const s=newCampaign(281,'guandu-200',faction,{allAI}),city=s.cities.find(c=>c.id==='town-3');
 fundCities(s,9000);
 setDomesticAutoApprove(s,true);
 for(const [key,action] of Object.entries(ACTIONS)){
  if(action.direction==='commerce'&&key!=='merchants')city.domestic.cooldowns[key]=1000;
 }
 return {s,city,options:{faction,scheduled:allAI,choice:'now'}};
}
function arrivedPromise(s,city){
 // The officer has physically arrived. The opening review still needs to appoint them.
 const promise={officerId,faction,cityId:city.id,direction:'commerce',phase:'travel',createdDay:1,arrivedDay:null};
 s.campaign.ai.staffing.push(promise);
 return promise;
}
const selectable=s=>diplomaticOfficerCandidates(s,faction,direction).some(o=>o.unit.id===officerId);

for(const allAI of [false,true]){
 test(`${allAI?'AI':'player'} envoy appointments respect the journey and first real staffing job`,()=>{
  const {s,city,options}=scene(allAI);
  assert.ok(selectable(s));
  const promise=arrivedPromise(s,city);
  for(const phase of ['travel','work']){
   if(phase==='work')progressStrategicStaffing(s);
   assert.equal(promise.phase,phase);
   const before=serializeCampaign(s);
   assert.equal(selectable(s),false);
   assert.ok(assignDiplomat(s,officerId,direction,options).error);
   assert.equal(serializeCampaign(s)===before,true,'refusal preserves work, gold, orders and receipts');
  }
  const assignment=assignmentFor(s,officerId);
  assert.equal(assignment.direction,promise.direction);
  beginDomesticTurn(s);
  const job=assignment.action;
  assert.equal(job.key,'merchants');
  assert.equal(selectable(s),false,'the envoy cannot leave while the first job is in progress');
  for(let day=1;day<=10;day++){s.campaign.day=day;finishDomesticDay(s);}
  // The promise covers a full attempt. Even a partial result is recorded as failed.
  const receipt=s.campaign.domestic.workHistory[officerId].find(h=>h.actionId===job.id);
  assert.ok(receipt&&['completed','failed'].includes(receipt.status));
  assert.equal(receipt.cityId,city.id);
  assert.equal(receipt.key,job.key);
  assert.equal(job.remaining,0);
  assert.equal(assignment.action,null);
  assert.equal(selectable(s),false,'the next planning review has not released the promise yet');
  s.campaign.day=11;s.turn=2;
  progressStrategicStaffing(s);
  assert.ok(!s.campaign.ai.staffing.includes(promise));
  assert.ok(selectable(s));
  assert.ok(assignDiplomat(s,officerId,direction,options).applied);
 });
}

test('a saved envoy choice rechecks staffing before spending, and an admitted departure pays once',()=>{
 const {s,city,options}=scene(false);
 assert.ok(assignDiplomat(s,officerId,direction,options).applied);
 const appointment=diplomaticAssignment(s,officerId),candidate=diplomaticCandidates(s,appointment)[0];
 assert.ok(candidate);
 const ready=structuredClone(s);
 assert.equal(dismissDiplomat(s,officerId,{faction}),null);
 arrivedPromise(s,city);
 progressStrategicStaffing(s);
 beginDomesticTurn(s);
 assert.ok(assignmentFor(s,officerId).action);
 const before=serializeCampaign(s);
 assert.equal(prepareDiplomaticProposal(s,appointment,candidate),null);
 assert.equal(serializeCampaign(s)===before,true,'the stale choice cannot change paid work, gold or proposal IDs');

 const current=diplomaticAssignment(ready,officerId),d=ready.campaign.diplomacy;
 const home=ready.cities.find(c=>c.id===city.id),gold=home.gold,nextId=d.nextId;
 const proposal=prepareDiplomaticProposal(ready,current,candidate);
 assert.equal(proposal.id,nextId);
 assert.equal(current.projectId,proposal.id);
 assert.ok(proposal.expenses[faction]>0);
 assert.equal(gold-home.gold,proposal.expenses[faction]);
 assert.equal(d.policies[faction].fees,proposal.expenses[faction]);
 assert.equal(d.nextId,nextId+1);
 const dispatched=serializeCampaign(ready);
 assert.equal(prepareDiplomaticProposal(ready,current,candidate),null);
 assert.equal(serializeCampaign(ready)===dispatched,true,'retry cannot create a second mission or debit');
});
