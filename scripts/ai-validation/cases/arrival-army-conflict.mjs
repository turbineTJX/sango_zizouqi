import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

// A military appointee has just reached the receiving city. His troops
// are still in the garrison when the next set of orders is drawn up.
export async function exercise({source,save}){
 const {advanceCampaignDay,serializeCampaign,validateCampaign}=await import(pathToFileURL(join(source,'strategic-campaign.mjs')));
 const s=validateCampaign(JSON.parse(await readFile(save,'utf8')));
 assert.equal(s.campaign.scenarioId,'wan-197');
 assert.equal(s.campaign.day,81);
 const id='person-338';
 const promise=()=>s.campaign.ai.staffing.find(q=>q.officerId===id);
 assert.equal(promise().direction,'military');
 assert.equal(promise().cityId,'xuchang');
 assert.equal(promise().phase,'travel');
 assert.ok(s.cities.find(c=>c.id==='xuchang').units.some(u=>u.id===id&&u.troops>0));
 try{advanceCampaignDay(s);}catch(error){
  assert.match(error.message,/resource-conflict:officer:person-338$/);
  for(const kind of ['staffing','army'])assert.ok(error.taskEvidence.some(t=>t.kind===kind&&t.cityId==='xuchang'));
  return {oneDuty:false};
 }
 assert.equal(s.campaign.day,82);
 const army=s.armies.some(a=>a.units.some(u=>u.id===id));
 assert.ok(!army||!promise());
 const bytes=serializeCampaign(s);
 assert.equal(serializeCampaign(validateCampaign(JSON.parse(bytes))),bytes);
 return {oneDuty:true};
}
