import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {exercise} from '../scripts/ai-validation/cases/allied-relief.mjs';
import {newCampaign,advanceCampaignDay,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {diplomaticAccessError,mutualPortDefense} from '../diplomatic-access.mjs';
import {assignDiplomat,diplomaticCandidates,prepareDiplomaticProposal} from '../diplomatic-proposals.mjs';
import {diplomaticClauseText} from '../diplomacy-view.mjs';
import {pendingAidDeployments} from '../ai-policy/resource-commitments.mjs';

test('共同强敌压境时，折冲可凭己方兵粮和公开边界联防，仍保留普通结盟和求援门槛',async()=>{
 const checks=await exercise({source:fileURLToPath(new URL('../',import.meta.url))});
 assert.deepEqual(Object.keys(checks).filter(k=>checks[k]!==true),[]);
});

test('协防双方协商守港，接洽前只预留提议方，双方批准后各带实兵出发',()=>{
 const s=newCampaign(643,'changban-208',undefined,{allAI:true});
 const advance=day=>{while(s.campaign.day<day)advanceCampaignDay(s);};
 const d=s.campaign.diplomacy;
 // Fix the envoy before ordinary AI reassignments can change the eligible
 // fleet. Let the common appointment and negotiation rules pick both armies.
 const envoy='person-114';
 assert.ok(assignDiplomat(s,envoy,'negotiation',{faction:'sunquan',choice:'now',scheduled:true}).applied);
 const assignment=d.assignments.find(a=>a.officerId===envoy);
 const offer=diplomaticCandidates(s,assignment).find(x=>x.goal==='alliance'&&x.other==='force-2'&&x.clauses.some(c=>c.kind==='deploy'));
 assert.ok(offer);
 const p=prepareDiplomaticProposal(s,assignment,offer);
 assert.ok(p,assignment.waiting);
 advance(272);
 const deployments=()=>p.clauses.filter(c=>c.kind==='deploy');
 assert.equal(deployments().length,1);
 assert.deepEqual([...pendingAidDeployments(s)].map(x=>x.clause.from),['sunquan']);
 advance(281);
 assert.equal(p.status,'pending');
 assert.ok(mutualPortDefense(s,p));
 assert.equal(diplomaticAccessError(s,p),null);
 const [donor,host]=deployments();
 assert.equal(host.cityId,'atlas-wuchang');
 assert.equal(donor.targetId,'town-75');
 assert.match(diplomaticClauseText(s,donor),/柴桑派周瑜、吕蒙协防陆口港/);
 assert.match(diplomaticClauseText(s,host),/武昌派.*协防陆口港/);
 assert.deepEqual([...pendingAidDeployments(s)].map(x=>x.clause.from),['sunquan']);
 const forged=structuredClone(p);
 forged.clauses.at(-1).targetId='town-81';
 assert.ok(diplomaticAccessError(s,forged));
 validateCampaign(JSON.parse(serializeCampaign(s)));
 advance(285);
 const signed=d.contracts.find(x=>x.id===p.id);
 assert.equal(signed.status,'signed');
 for(const c of signed.clauses.filter(c=>c.kind==='deploy')){
  const a=s.armies.find(x=>x.id===c.armyId);
  assert.equal(a.faction,c.from);
  assert.equal(a.target,c.targetId);
  assert.equal(a.diplomaticTask.contractId,p.id);
  assert.ok(a.supply>0);
  assert.ok(c.officerIds.every(id=>a.units.some(u=>u.id===id&&u.troops>0)));
  assert.ok(s.cities.find(t=>t.id===c.cityId).units.some(u=>u.troops>0));
 }
 assert.equal([...pendingAidDeployments(s)].filter(x=>x.contract.id===p.id).length,0);
 validateCampaign(JSON.parse(serializeCampaign(s)));
});
