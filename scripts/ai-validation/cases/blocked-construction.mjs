import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

// Xiapi is now a main city, not a construction site belonging to Pengcheng.
// Recreate the decision on the current national map, without converting that
// archived campaign. Only domestic days are advanced before the AI review.
async function blockedProject(load){
 const {newCampaign,serializeCampaign}=await load('strategic-campaign');
 const {ACTIONS,assignDomestic,assignmentFor,cancelDomestic,beginDomesticTurn,setDomesticAutoApprove,finishDomesticDay}=await load('domestic');
 const {localBuildingLimit}=await load('metropolitan-areas');
 const {setBuildingLevel}=await load('tests/building-fixtures');
 const {recruitLocalUnits}=await load('campaign-muster');
 const {updateVision}=await load('strategic-vision');
 const {initializeStrategicAI,evaluateOffensive,factionStrategicProfile}=await load('strategic-ai');
 const {drawFactionTemperament}=await load('strategic-temperament');
 const {captureTasks}=await load('strategic-planner');
 const {declareDiplomaticWar}=await load('diplomatic-operations');
 const faction='cao',s=newCampaign(417,'all-heroes-251',faction),c=s.campaign;
 const home=s.cities.find(t=>t.id==='xuchang'),target=s.cities.find(t=>t.id==='junction:chenliu:xuchang');
 const [builder,colleague]=home.units.slice(1),officerIds=[builder.id,colleague.id];
 Object.assign(home,{manpower:40000,gold:40000,grain:20000});
 assert.equal(recruitLocalUnits(s,home,home.units.map(u=>u.id)),null);
 setBuildingLevel(home,'commerce',localBuildingLimit(s,home,'commerce'));
 setDomesticAutoApprove(s,true);
 for(const [key,d] of Object.entries(ACTIONS))if(d.direction==='commerce'&&key!=='build_commerce')home.domestic.cooldowns[key]=1000;
 assert.equal(assignDomestic(s,home.id,'commerce',colleague.id),null);
 beginDomesticTurn(s);
 let job=assignmentFor(s,colleague.id);
 const {id,siteId}=job.action,site=s.cities.find(t=>t.id===siteId);
 assert.notEqual(site.id,home.id);
 while(c.day<31){
  if(c.day===11){
   cancelDomestic(s,colleague.id);
   assert.equal(assignDomestic(s,home.id,'commerce',builder.id),null);
   beginDomesticTurn(s);
   job=assignmentFor(s,builder.id);
   assert.equal(job.action.id,id);
  }
  if(job.action.remaining<=2&&site.owner===faction){site.owner=target.owner;updateVision(s);}
  finishDomesticDay(s);c.day++;s.turn=Math.ceil(c.day/10);
 }
 assert.equal(assignDomestic(s,home.id,'military',colleague.id),null);
 c.allAI=true;initializeStrategicAI(s);updateVision(s);
 assert.equal(declareDiplomaticWar(s,faction,target.owner,{approved:true}),null);
 // Seed an overdue reservation, using the actual formation's current
 // assessment so a weak force or diplomatic protection cannot explain it.
 const temperament=drawFactionTemperament(structuredClone(c.ai),faction,s.turn,factionStrategicProfile(s,faction),0);
 const {military,reason,accepted}=evaluateOffensive(s,{faction,staging:home,target,groups:[{c:home,units:[builder,colleague],days:0}],assaultDays:1,siegeDays:2,temperament});
 assert.ok(accepted,reason);
 c.ai.plans.push({id:c.ai.nextPlanId++,faction,phase:'prepare',target:target.id,staging:home.id,officerIds,
  origins:[{cityId:home.id,grain:0,officerIds}],reserves:{},requirements:[],columnUnits:10,columns:null,repairSince:null,
  military,createdDay:21,updatedDay:31,deadline:30,reason,tasks:captureTasks(21),intelligence:{day:31,visible:true}});
 return serializeCampaign(s);
}

export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file+'.mjs')));
 const {advanceCampaignDay,serializeCampaign,validateCampaign}=await load('strategic-campaign');
 const {expeditionTiming}=await load('strategic-ai');
 const {withOfficerLibrary}=await load('officer-catalog');
 const {cityObservation}=await load('strategic-vision');
 const raw=save?await readFile(save):await blockedProject(load);
 const state=validateCampaign(JSON.parse(raw));
 const plan=state.campaign.ai.plans.find(p=>p.faction==='cao'&&p.target===(save?'atlas-zhongli':'junction:chenliu:xuchang')&&p.phase==='prepare');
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
  checks.otherObjective=timing(state)==='now'&&expeditionTiming(state,town.id,plan.officerIds,{assaultTarget:plan.target}).reform===true;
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
