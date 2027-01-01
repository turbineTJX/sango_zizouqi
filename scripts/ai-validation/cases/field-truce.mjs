import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {payrollFixture} from './payroll-fixture.mjs';

// The same terms meet two different military situations. Both are real
// planning checkpoints. The new economy changes when peace is proposed.
export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file+'.mjs')));
 const api={...await load('national-scenarios'),...await load('road-network'),...await load('officer-catalog')};
 const {buildLocalCampaignInput}=await load('scripts/ai-validation/local-campaign-cases');

 const {planStrategicAI}=await load('strategic-ai');
 const {factionsHostile}=await load('diplomacy-relations');
 const {clauseError,evaluateDiplomaticProposal}=await load('diplomatic-proposals');
 const {BALANCE_TERMS}=await load('data/design/diplomacy-rules');
 const checks={};
 const input=buildLocalCampaignInput(api,'four-cities');
 if(!api.nationalScenario(input.spec.id))api.registerCampaignAuditScenario(input);
 const {newCampaign,advanceCampaignDay,beginExecution,serializeCampaign,validateCampaign}=await load('strategic-campaign');
 let s=newCampaign(643,input.spec.id,'cao',{allAI:true});
 function advanceTo(day){
  while(s.campaign.day<day&&!s.finished)advanceCampaignDay(s);
  assert.equal(s.campaign.day,day);
 }
 const offer=w=>w.campaign.diplomacy.proposals.find(p=>p.goal==='peace'&&p.status==='pending');
 const signed=(w,id)=>w.campaign.diplomacy.contracts.some(p=>p.id===id&&p.signedDay);
 // The historical offers predate two-power armistices. Keep the original
 // parties, price and field positions. Apply the same current term and
 // payment-first dependency to both pending offers, never to a signed pact.
 async function armisticeCheckpoint(day){
  const w=validateCampaign(JSON.parse(await payrollFixture(source,'truce-four-cities-643-day'+day)));
  const p=offer(w);
  assert.deepEqual(p.factions,['yuan','cao']);
  assert.deepEqual(p.approvals,{});assert.deepEqual(p.escrow,[]);
  assert.deepEqual(p.clauses,[
   {id:1,kind:'peace',from:'yuan',to:'cao',duration:60},
   {id:2,kind:'nonaggression',from:'yuan',to:'cao',duration:60},
   {id:3,kind:'nonaggression',from:'cao',to:'yuan',duration:60},
   {id:4,kind:'gold',from:'yuan',to:'cao',amount:300}
  ]);
  const payment={...p.clauses[3],id:1};
  assert.equal(payment.amount,BALANCE_TERMS.indemnity);
  p.clauses=[payment,...p.clauses.slice(0,3).map((c,i)=>({
   ...c,id:i+2,duration:BALANCE_TERMS.armisticeDays,after:[payment.id]
  }))];
  assert.equal(clauseError(w,p),null);
  return serializeCampaign(w);
 }
 advanceTo(121);
 // Record the new timeline independently of the decision test. On the
 // original v74 four-city seed 643 run, a 300-gold proposal was pending
 // after 120 days. Preserve its timing and the actual military situation.
 const today=offer(s);
 if(!today){
  assert.equal(s.campaign.day,121);
  s=validateCampaign(JSON.parse(await armisticeCheckpoint(121)));
  assert.equal(s.campaign.day,121);
  assert.equal(s.campaign.scenarioId,input.spec.id);
 }
 const first=offer(s);
 assert.ok(first&&first.clauses.some(c=>c.kind==='gold'&&c.amount===300));
 advanceTo(122);
 checks.reliefCanMakePeaceWorthwhile=signed(s,first.id)&&s.campaign.ai.plans.some(p=>p.faction==='cao'&&p.phase==='cancelled');
 // Exact planning checkpoint from a06e1d0d, four-cities, seed 643, day 341.
 // In the expanded economy the army is already in combat by this date and
 // there is no second offer. Replay the actual pending offer under live rules.
 const checkpoint=await armisticeCheckpoint(341);
 s=validateCampaign(JSON.parse(checkpoint));
 assert.equal(s.campaign.day,341);
 assert.equal(s.campaign.scenarioId,input.spec.id);
 assert.equal(s.campaign.allAI,true);
 const second=offer(s),plan=s.campaign.ai.plans.find(p=>p.faction==='cao'&&p.phase==='attack');
 assert.ok(second&&plan&&second.clauses.some(c=>c.kind==='gold'&&c.amount===300));
 assert.ok(s.armies.some(a=>a.faction==='cao'&&a.target===plan.target&&a.travel));
 const state=serializeCampaign(s),clone=()=>validateCampaign(JSON.parse(state));
 const generous=clone(),terms=offer(generous);
 terms.clauses.find(c=>c.kind==='gold').amount=1800;
 assert.ok(evaluateDiplomaticProposal(generous,terms,'cao').approve);
 planStrategicAI(generous);
 checks.betterTermsReachNormalReview=terms.status==='pending';
 const later=clone();later.campaign.phase='executing';planStrategicAI(later);
 checks.noDailyVeto=!!offer(later);
 const copy=clone();
 assert.equal(beginExecution(s),null);assert.equal(beginExecution(copy),null);
 checks.deterministicReview=serializeCampaign(s)===serializeCampaign(copy);
 checks.declinesCheapInterruption=second.status==='rejected'&&plan.phase==='attack';
 advanceTo(352);
 checks.keepsOffensive=!signed(s,second.id)&&factionsHostile(s,'cao','yuan')&&plan.phase!=='cancelled';
 // An army authorized to march against Cao cannot start a second war
 // just because ownership changed beyond the faction's vision.
 const {planningFront}=await load('tests/helpers/strategic-planning');
 const {launchExpedition,activeBattles,chooseEncounter}=await load('strategic-campaign');
 const {cityIntelligence}=await load('strategic-vision');
 {
  const {s,home,target}=planningFront(),third=s.cities.find(c=>c.id==='xuchang');
  third.owner=third.domestic.owner='sunce';
  Object.assign(home,{grain:50000,gold:30000,manpower:30000});target.manpower=0;
  assert.equal(launchExpedition(s,{cityId:target.id,officerIds:['cao'],leader:'cao',advisor:'cao',target:home.id,policy:'auto'},{faction:'cao'}),null);
  assert.equal(beginExecution(s),null);
  // Delay contact until day nine, so the original objective is up for review
  // at the turn boundary before the winner can reach the city.
  for(const a of s.armies)a.cooldownDay=9;
  for(let i=0;i<20&&s.campaign.phase==='executing';i++){
   for(const b of activeBattles(s))if(b.awaiting)assert.equal(chooseEncounter(s,b.id,false),null);
   advanceCampaignDay(s);
  }
  assert.equal(s.campaign.day,11);
  const victim=s.armies.find(a=>a.faction==='yuan'&&a.target===target.id&&a.travel);
  assert.ok(victim);
  assert.ok(s.campaign.battles.some(b=>b.kind==='field'&&b.endedDay===9&&b.armyIds.includes(victim.id)));
  target.x=1000;target.y=970;
  s.campaign.vision.factions.yuan.cities[target.id].day=5;
  delete s.campaign.diplomacy.wars['sunce:yuan'];
  const copy=JSON.parse(serializeCampaign(s)),changed=copy.cities.find(c=>c.id===target.id);
  changed.owner=changed.domestic.owner='sunce';
  const old=cityIntelligence(s,target.id,'yuan');
  assert.ok(!old.visible&&old.owner==='cao');
  assert.deepEqual(cityIntelligence(copy,target.id,'yuan'),old);
  assert.equal(beginExecution(s),null);assert.equal(beginExecution(copy),null);
  checks.originalEnemyStillValid=victim.target===target.id;
  checks.noNewWarOnResumption=!factionsHostile(copy,'yuan','sunce');
 }
 if(save){
  const original=validateCampaign(JSON.parse(await readFile(save,'utf8')));
  checks.originalCampaign=original.campaign.allAI&&original.campaign.domestic.incidents.enabled;
 }
 return checks;
}
