import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file)));
 const {newCampaign,validateCampaign,serializeCampaign}=await load('strategic-campaign.mjs');
 const {assignDiplomat}=await load('diplomacy.mjs');
 const {diplomaticAssignment}=await load('diplomacy-relations.mjs');
 const {assignDomestic,assignmentFor}=await load('domestic.mjs');
 const {prepareEnemyDomestic}=await load('ai-policy/domestic-staffing.mjs');
 const {preparePersonnelRetention}=await load('ai-policy/personnel-retention.mjs');
 const {runFactionPlanning}=await load('ai-policy/action-runtime.mjs');
 const {requestFactionOrder}=await load('strategic-orders.mjs');
 const {planningFront}=await load('tests/helpers/strategic-planning.mjs');
 if(save)assert.equal(validateCampaign(JSON.parse(await readFile(save,'utf8'))).campaign.allAI,true);

 // Controlled role conflicts at a real national opening, with another eligible local officer.
 const checks={},official='person-255',cityId='xuchang';
 for(const role of ['envoy','worker']){
  const s=newCampaign(202611291,'guandu-200','cao',{allAI:true});
  s.campaign.domestic.loyalty.dun=45;
  if(role==='envoy'){
   assert.ok(assignDiplomat(s,official,'friendship',{faction:'cao',choice:'now',scheduled:true}).applied);
  }else{
   assert.equal(assignDomestic(s,cityId,'military',official,{faction:'cao',scheduled:true}),null);
   s.campaign.ai.staffing.push({faction:'cao',officerId:official,cityId,direction:'military',phase:'work',createdDay:1,arrivedDay:1});
  }
  const copy=validateCampaign(JSON.parse(serializeCampaign(s)));
  for(const world of [s,copy])runFactionPlanning(world,prepareEnemyDomestic);
  if(role==='envoy'){
   checks.standingEnvoyKept=diplomaticAssignment(s,official)?.direction==='friendship'&&!assignmentFor(s,official);
  }else{
   checks.promisedFirstJobKept=assignmentFor(s,official)?.direction==='military'&&s.campaign.ai.staffing.some(p=>p.officerId===official&&p.direction==='military');
  }
  checks[role+'CityUsesAvailableOfficer']=s.campaign.ai.staffing.some(p=>p.cityId===cityId&&p.officerId!==official&&p.direction==='talent'&&assignmentFor(s,p.officerId)?.direction==='talent');
  checks[role+'SaveReplays']=serializeCampaign(s)===serializeCampaign(copy);
 }

 // All six officers are on a real dated order. An existing personnel officer
 // remains in post until departure but cannot promise to stay behind as well.
 for(const existing of [false,true]){
  const {s,home,target}=planningFront(),ids=home.units.map(u=>u.id);
  s.campaign.domestic.loyalty.ju=45;
  if(existing)assert.equal(assignDomestic(s,home.id,'talent','ju',{faction:home.owner,scheduled:true}),null);
  assert.ok(requestFactionOrder(s,home.owner,{kind:'expedition',cityId:home.id,officerIds:ids,leader:ids[0],advisor:ids[1],target:target.id,route:[target.id],notBeforeDay:4},'now').queued);
  let committed=true;
  try{
   runFactionPlanning(s,draft=>preparePersonnelRetention(draft,draft.cities.find(c=>c.id===home.id)));
  }catch(error){
   if(!error.taskEvidence?.some(task=>task.kind==='staffing')||!error.taskEvidence.some(task=>task.kind==='order'))throw error;
   committed=false;
  }
  const retained=s.campaign.ai.staffing.some(p=>ids.includes(p.officerId));
  checks[existing?'departingWorkerIsNotRetained':'reservedColumnGetsNoNewJob']=committed&&!retained&&s.campaign.domestic.orders.some(q=>q.officerIds.length===ids.length)
   &&s.campaign.domestic.assignments.filter(a=>a.direction==='talent'&&ids.includes(a.officerId)).length===Number(existing);
 }
 return checks;
}
