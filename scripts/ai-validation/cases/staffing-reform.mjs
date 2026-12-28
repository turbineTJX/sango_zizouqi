import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {isDeepStrictEqual} from 'node:util';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

// The natural receipt is independent of the controlled waiting fronts.
export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file)));
 const {validateCampaign,serializeCampaign}=await load('strategic-campaign.mjs');
 if(save)assert.equal(validateCampaign(JSON.parse(await readFile(save,'utf8'))).campaign.allAI,true);
 const {planningFront}=await load('tests/helpers/strategic-planning.mjs');
 const {makeOfficer}=await load('engine.mjs');
 const {planStrategicAI,validateStrategicAI}=await load('strategic-ai.mjs');
 const {requestFactionOrder}=await load('strategic-orders.mjs');
 const {assignDomestic,dismissDomestic,assignmentFor}=await load('domestic.mjs');
 const {advancePersonnel}=await load('personnel-movement.mjs');
 const {updateVision}=await load('strategic-vision.mjs');
 const checks={},options={scheduled:true,faction:'yuan'};
 function waitingFront(kind){
  const {s,home,rear}=planningFront();
  home.grain=2500;
  const courier={...makeOfficer('gao',0,0,3),homeCity:rear.id};
  s.campaign.domestic.people=s.campaign.domestic.people.filter(o=>o.id!==courier.id);
  s.campaign.idle.push({unit:courier,faction:'yuan',location:rear.id,destination:null,remainingDays:0});
  assert.ok(requestFactionOrder(s,'yuan',{kind:'transfer',cityId:rear.id,officerIds:[courier.id],
   target:home.id,cargo:{gold:0,grain:6000,manpower:0},route:[home.id],safeOnly:true},'now').applied);
  // Automatic appointments must precede a military claim. Remove the real
  // stand-in afterwards to reproduce a staffing change while awaiting cargo.
  if(kind==='automatic')for(const id of ['he','tian'])
   assert.equal(assignDomestic(s,home.id,'agriculture',id,{...options,automatic:true}),null);
  planStrategicAI(s);
  const p=s.campaign.ai.plans.find(x=>x.faction==='yuan');
  assert.equal(p?.phase,'prepare');
  const ids=[...p.officerIds],deadline=p.deadline;
  assert.ok(ids.includes('he')&&!ids.includes('tian'));
  if(kind==='manual')assert.equal(assignDomestic(s,home.id,'agriculture','he',options),null);
  if(kind==='automatic')assert.equal(dismissDomestic(s,'tian',options),null);
  const moving=s.campaign.idle.find(o=>o.unit.id===courier.id);
  review(s,11);
  assert.equal(home.grain,2500);
  assert.equal(moving.destination,home.id);
  assert.equal(moving.cargo.grain,6000);
  assert.ok(!s.armies.some(a=>a.faction==='yuan'&&!a.disbanded));
  return {s,home,p,ids,moving,deadline};
 }
 function review(s,day){
  s.campaign.day=day;s.turn=(day-1)/10+1;s.campaign.phase='planning';
  updateVision(s);planStrategicAI(s);validateStrategicAI(s);
 }
 function deliver({s,home,moving}){
  for(let i=0;i<10&&moving.destination;i++)advancePersonnel(s,moving);
  assert.equal(home.grain,8500);
  review(s,21);
 }
 {
  const f=waitingFront('manual'),{s,home,p,ids,deadline}=f;
  const since=p.repairSince;
  checks.manualPlanSurvives=p.phase==='prepare'&&since===s.campaign.day&&isDeepStrictEqual(p.officerIds,ids)
   &&assignmentFor(s,'he')?.direction==='agriculture'&&!assignmentFor(s,'he').automatic;
  const late=structuredClone(s),copy=JSON.parse(serializeCampaign(s));
  const day=(Math.floor(deadline/10)+3)*10+1;
  review(late,day);review(copy,day);
  const old=late.campaign.ai.plans.find(x=>x.id===p.id);
  checks.manualWaitKeepsEstimate=old?.phase==='prepare'&&old.repairSince===since&&old.deadline===deadline
   &&isDeepStrictEqual(old.officerIds,ids)&&serializeCampaign(late)===serializeCampaign(copy);
  assert.equal(assignDomestic(s,home.id,'agriculture','tian',options),null);
  deliver(f);
  checks.manualPlanResumes=p.phase==='attack'&&p.repairSince===null&&isDeepStrictEqual(p.officerIds,ids);
 }
 {
  const f=waitingFront('automatic'),{s,home,p}=f;
  const replacement=s.campaign.ai.plans.find(q=>q.faction===p.faction&&q.phase==='prepare'&&q.target===p.target);
  checks.automaticPlanReforms=p.phase==='cancelled'&&!!replacement&&!replacement.officerIds.includes('he');
  deliver(f);
  checks.automaticWorkerStays=replacement?.phase==='attack'&&home.units.some(u=>u.id==='he')
   &&assignmentFor(s,'he')?.automatic===true&&assignmentFor(s,'he').direction==='agriculture';
 }
 {
  const f=waitingFront('supply'),{p,ids}=f;
  const waiting=p.phase==='prepare'&&isDeepStrictEqual(p.officerIds,ids);
  deliver(f);
  checks.supplyAloneKeepsPlan=waiting&&p.phase==='attack'&&isDeepStrictEqual(p.officerIds,ids);
 }
 return checks;
}
