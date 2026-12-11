import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {brotliDecompressSync} from 'node:zlib';

export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file)));
 const game=await load('strategic-campaign.mjs'),{projectFactionTasks}=await load('ai-policy/task-ledger.mjs');
 const {chronicleError}=await load('ai-policy/chronicle.mjs'),{servingPeople}=await load('talent-core.mjs');
 const {prepareDiplomaticAssignment}=await load('diplomacy.mjs');
 const origin=game.validateCampaign(JSON.parse(await readFile(save,'utf8')));
 const bytes=brotliDecompressSync(await readFile(new URL('./fixtures/redcliffs-contract-day1701.json.br',import.meta.url)));
 const s=game.validateCampaign(JSON.parse(bytes));
 let id='person-547';
 assert.equal(s.campaign.day,1701);assert.equal(s.campaign.scenarioId,origin.campaign.scenarioId);assert.equal(s.seed,origin.seed);
 const officer=world=>servingPeople(world).get(id).unit;
 const appointment=world=>world.campaign.diplomacy.assignments.find(a=>a.officerId===id);
 const contract=world=>world.campaign.diplomacy.contracts.find(p=>p.id===301);
 const prisonerClause=world=>contract(world).clauses.find(c=>c.id===1);
 const owners=ledger=>ledger.tasks.filter(t=>t.claims.some(c=>c.resource==='officer:'+id));
 function duty(world){
  const m=officer(world).mission,ledger=projectFactionTasks(world),rows=owners(ledger);
  const posted=ledger.steps.find(t=>t.kind==='suspended-diplomat'&&t.officerIds.includes(id));
  return rows.length===1&&rows[0].kind==='diplomatic-delivery'&&rows[0].projectId===301&&rows[0].clauseId===1
   &&rows[0].purpose===m.purpose&&rows[0].phase===m.phase&&rows[0].target===(m.phase==='return'?m.route.at(-1):m.targetCity)
   &&posted?.parents.includes(rows[0].id)===true;
 }
 const starting=projectFactionTasks(s);
 assert.equal(appointment(s).projectId,300);
 const normal=owners(starting);
 const checks={originalEnvoyOwnsOnlyItsNegotiation:normal.length===1&&normal[0].kind==='diplomat'&&normal[0].projectId===300};
 while(s.campaign.day<1711){
  game.advanceCampaignDay(s);
  const p=contract(s),c=p?.clauses.find(c=>c.id===1);
  if(!c?.carrierId)continue;
  id=c.carrierId;
  const m=officer(s).mission;
  if(m.purpose==='collect-prisoner')checks.realCollectionIsSingleDuty=duty(s);
  if(m.purpose==='prisoner'&&m.phase==='outbound')checks.actualEscortIsSingleDuty=duty(s);
 }
 assert.ok('realCollectionIsSingleDuty' in checks&&'actualEscortIsSingleDuty' in checks);
 const position=game.serializeCampaign(s);
 const fresh=()=>game.validateCampaign(JSON.parse(position));
 const conflict='resource-conflict:officer:'+id;
 const a=appointment(s),m=officer(s).mission,p=contract(s),c=prisonerClause(s);
 assert.equal(a.projectId,null);assert.equal(p.officerId,'person-167');
 assert.equal(c.carrierId,id);assert.equal(c.officerId,'person-187');assert.equal(c.delivered,1);assert.equal(c.status,'done');
 assert.equal(m.phase,'return');assert.equal(m.route.at(-1),a.homeCity);
 // The frozen original took Wen Pin from Xiangyang. When a stranded envoy can
 // physically return to Runan, she becomes eligible for the same contract.
 if(id==='person-547'){assert.equal(a.id,3);assert.equal(m.location,'town-40');assert.equal(a.homeCity,'town-30');}
 checks.returnTripIsSingleDuty=duty(s);
 prepareDiplomaticAssignment(s,a);
 checks.noSecondMissionOrFee=game.serializeCampaign(s)===position;
 const mismatch=fresh();
 prisonerClause(mismatch).carrierId=p.officerId;
 let ledger=projectFactionTasks(mismatch);
 checks.wrongCarrierStillConflicts=chronicleError(ledger.tasks,ledger.capacities)===conflict;
 const unmatched=fresh();appointment(unmatched).projectId=300;
 ledger=projectFactionTasks(unmatched);
 checks.independentLiveReservationStillConflicts=chronicleError(ledger.tasks,ledger.capacities)===conflict;
 // An unformed officer keeps the same real mission on the resident personnel
 // list. The opening also includes other ordinary idle and prepared diplomats.
 const idle=fresh(),home=idle.cities.find(c=>c.units.some(u=>u.id===id)),u=officer(idle);
 if(home){
  home.units=home.units.filter(x=>x!==u);
  idle.campaign.idle.push({faction:m.faction,unit:u,location:m.homeCity,destination:null,remainingDays:0});
 }else assert.ok(idle.campaign.idle.some(o=>o.unit===u));
 checks.unformedOfficerKeepsSameDuty=duty(idle);
 // Exercise other signed-clause executors with the same physical trip.
 // City handover records the receiving officer separately from the grantor.
 const variant=(kind,purpose)=>{
  const world=fresh(),p=contract(world),c=prisonerClause(world),m=officer(world).mission;
  m.purpose=purpose;c.kind=kind;
  if(kind==='city'){
   delete c.carrierId;
   if(purpose.endsWith('handover')){[c.from,c.to]=[c.to,c.from];p.receivers[c.id]=id;}
   else {m.evacuationId=c.officerId;c.cityId=m.sourceCity;}
  }
  return world;
 };
 checks.contractCargoAndCityReceivers=['cargo','collect-cargo','handover','collect-handover','evacuation','collect-evacuation']
  .every(purpose=>duty(variant(purpose.endsWith('cargo')?'grain':'city',purpose)));
 const badReceiver=variant('city','handover');contract(badReceiver).receivers[1]=p.officerId;
 const badEvacuation=variant('city','evacuation');delete officer(badEvacuation).mission.evacuationId;
 const badGoods=variant('prisoner','cargo');
 checks.unrelatedContractRoleStillConflicts=[badReceiver,badEvacuation,badGoods].every(world=>{
  const ledger=projectFactionTasks(world);return chronicleError(ledger.tasks,ledger.capacities)===conflict;
 });
 function review(world){
  try{game.advanceCampaignDay(world);return true;}
  catch(e){if(e.message==='势力任务不相容：'+conflict)return false;throw e;}
 }
 const copy=fresh(),first=review(s),second=review(copy);
 checks.nationalReviewAndReload=first&&second&&s.campaign.day===1712&&game.serializeCampaign(s)===game.serializeCampaign(copy);
 if(first){
  while(officer(s).mission?.projectId===301&&s.campaign.day<1731)game.advanceCampaignDay(s);
  const after=appointment(s),physical=officer(s),p=contract(s),clause=prisonerClause(s);
  checks.originalPostingResumesOnce=after?.id===a.id&&after.version===a.version&&after.direction===a.direction
   &&after.projectId===null&&!physical.mission&&after.homeCity===physical.homeCity&&physical.homeCity===m.homeCity
   &&p.officerId==='person-167'&&clause.carrierId===id&&clause.delivered===1
   &&p.clauses.find(c=>c.kind==='gold').delivered===contract(copy).clauses.find(c=>c.kind==='gold').delivered;
 }else checks.originalPostingResumesOnce=false;
 return checks;
}
