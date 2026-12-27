import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

// Natural Guandu observer turn. A foreign request names a commander who is
// currently away hiring an officer. Keep the request and the actual work.
export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file)));
 const {beginExecution,validateCampaign,serializeCampaign}=await load('strategic-campaign.mjs');
 const {activateOfficerLibrary}=await load('officer-catalog.mjs');
 const {projectFactionTasks}=await load('ai-policy/task-ledger.mjs');
 const s=validateCampaign(JSON.parse(await readFile(save,'utf8')));
 activateOfficerLibrary(s.officerLibrary);
 const id='person-481',job=()=>s.campaign.domestic.assignments.find(a=>a.officerId===id)?.action;
 assert.equal(s.campaign.scenarioId,'guandu-200');
 assert.equal(s.campaign.day,1411);
 assert.equal(job().key,'hire');
 const before=structuredClone(job());
 try{beginExecution(s);}
 catch(error){
  assert.match(error.message,/resource-conflict:officer:person-481$/);
  assert.ok(error.taskEvidence.some(t=>t.kind==='diplomatic-deploy'&&t.target==='atlas-pengcheng'));
  assert.ok(error.taskEvidence.some(t=>t.kind==='envoy'&&t.target==='xuchang'));
  return {aidRequestAndHireCoexist:false};
 }
 assert.equal(s.campaign.phase,'executing');
 const request=s.campaign.diplomacy.proposals.find(p=>p.clauses.some(c=>c.kind==='deploy'&&c.officerIds.includes(id)));
 assert.ok(request&&['outbound','negotiating'].includes(request.status));
 assert.deepEqual(job(),before);
 const claims=projectFactionTasks(s).tasks.filter(t=>t.claims.some(c=>c.resource==='officer:'+id));
 assert.deepEqual(claims.map(t=>t.kind).sort(),['envoy','paid-work']);
 const raw=serializeCampaign(s);
 assert.equal(serializeCampaign(validateCampaign(JSON.parse(raw)))===raw,true);
 return {aidRequestAndHireCoexist:true};
}
