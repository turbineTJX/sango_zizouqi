import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gunzipSync} from 'node:zlib';

// Unmodified nationwide save. The paid project in Pengcheng was inherited
// during a capture. Its site in Xiapi is still held by another faction.
export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file+'.mjs')));
 const {advanceCampaignDay,serializeCampaign,validateCampaign}=await load('strategic-campaign');
 const {expeditionTiming}=await load('strategic-ai');
 const {withOfficerLibrary}=await load('officer-catalog');
 const {cityObservation}=await load('strategic-vision');
 const raw=save?await readFile(save):gunzipSync(await readFile(join(source,'tests/fixtures/heroes-417-day241.json.gz')));
 const state=validateCampaign(JSON.parse(raw));
 const plan=state.campaign.ai.plans.find(p=>p.faction==='cao'&&p.target==='atlas-zhongli'&&p.phase==='prepare');
 const town=state.cities.find(c=>c.id===plan.staging);
 const project=town.project;
 const job=state.campaign.domestic.assignments.find(a=>a.cityId===town.id&&a.action?.id===project.actionId);
 const {id,remaining,siteId,cost}=job.action;
 const checks={};
 withOfficerLibrary(state.officerLibrary,()=>{
  const before=serializeCampaign(state);
  const timing=(s,assaultTarget=plan.target)=>expeditionTiming(s,town.id,plan.officerIds,{assaultTarget}).choice;
  const site=cityObservation(state,siteId,town.owner);
  checks.realStall=state.campaign.allAI&&state.campaign.day>plan.deadline&&site.owner!==town.owner
   &&siteId!==plan.target&&project.domestic&&job.action.paused&&plan.officerIds.includes(job.officerId);
  checks.recoverSite=timing(state,siteId)==='now';
  checks.otherObjective=timing(state)==='now';
  checks.noAssault=timing(state,null)==='after';
  checks.readOnly=serializeCampaign(state)===before;
  // Only these two guards use directed variants. Productive work and
  // a second officer's short job must still influence the departure time.
  const working=JSON.parse(before);
  working.campaign.domestic.assignments.find(a=>a.id===job.id).action.paused=false;
  checks.productiveWork=timing(working)==='after';
  const other=JSON.parse(before);
  const colleague=other.campaign.domestic.assignments.find(a=>a.officerId!==job.officerId&&plan.officerIds.includes(a.officerId)&&!a.action);
  colleague.action={key:'build_commerce',remaining:1,cost:0,paused:false,startedDay:other.campaign.day};
  checks.otherOfficer=timing(other)==='after';
 });
 advanceCampaignDay(state);
 const current=state.campaign.ai.plans.find(p=>p.id===plan.id);
 checks.reassessed=!!current&&(current.phase!=='prepare'||current.repairSince!==null);
 const city=state.cities.find(c=>c.id===town.id);
 const paid=city.domestic.suspended||state.campaign.domestic.assignments.find(a=>a.cityId===city.id&&a.action?.id===id)?.action;
 checks.keptProgress=city.project?.actionId===id&&paid?.id===id&&paid.siteId===siteId&&paid.cost===cost&&paid.remaining===remaining;
 const saved=serializeCampaign(state);
 checks.roundTrip=serializeCampaign(validateCampaign(JSON.parse(saved)))===saved;
 return checks;
}
