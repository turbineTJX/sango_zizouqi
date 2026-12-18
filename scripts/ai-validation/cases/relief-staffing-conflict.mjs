import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

// The previous transfer has arrived, but its first technology job is still waiting.
// A city relief proposal used to claim the same unladen officer on this turn.
export async function exercise({source,save}){
 const {advanceCampaignDay,serializeCampaign,validateCampaign}=await import(pathToFileURL(join(source,'strategic-campaign.mjs')));
 const s=validateCampaign(JSON.parse(await readFile(save,'utf8')));
 const id='person-492';
 assert.equal(s.campaign.day,171);
 assert.equal(s.campaign.scenarioId,'guandu-200');
 const promise=()=>s.campaign.ai.staffing.find(p=>p.officerId===id);
 const assignment=()=>s.campaign.domestic.assignments.find(p=>p.officerId===id);
 assert.equal(promise().phase,'work');
 assert.equal(assignment().cityId,'luoyang');
 assert.equal(assignment().direction,'technology');
 assert.equal(assignment().action,null);
 try{
  advanceCampaignDay(s);
 }catch(error){
  assert.match(error.message,/resource-conflict:officer:person-492$/);
  assert.ok(error.taskEvidence.some(t=>t.kind==='support'&&t.target==='xuchang'));
  assert.ok(error.taskEvidence.some(t=>t.kind==='staffing'&&t.cityId==='luoyang'));
  return {exclusiveAssignment:false};
 }
 assert.equal(s.campaign.day,172);
 assert.ok(!s.campaign.ai.supports.some(q=>q.officerIds.includes(id)));
 assert.ok(s.campaign.idle.some(o=>o.unit.id===id&&o.location==='luoyang'&&!o.destination));
 const bytes=serializeCampaign(s);
 assert.equal(serializeCampaign(validateCampaign(JSON.parse(bytes))),bytes);
 return {exclusiveAssignment:true};
}
