import assert from 'node:assert/strict';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {payrollFixture} from './payroll-fixture.mjs';

// Six-city development checkpoint, seed 643, before the review on day 571.
// All branches share a controlled depot split. The last two isolate scheduling
// and revalidation. Neither road lengths nor combat outcomes are overridden.
export async function exercise({source}){
 const load=f=>import(pathToFileURL(join(source,f+'.mjs')));
 const api={...await load('national-scenarios'),...await load('road-network'),...await load('officer-catalog')};
 const {buildLocalCampaignInput}=await load('scripts/ai-validation/local-campaign-cases');
 const input=buildLocalCampaignInput(api,'six-cities');
 if(!api.nationalScenario(input.spec.id))api.registerCampaignAuditScenario(input);
 const {planStrategicAI}=await load('strategic-ai');
 const {validateCampaign,serializeCampaign,advanceCampaignDay}=await load('strategic-campaign');
 const bytes=await payrollFixture(source,'compact-six-cities-643-day571');
 const resume=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
 function fresh(){
  const s=validateCampaign(JSON.parse(bytes));
  // Xun Yu's escort can now draw more grain en route. Fund that draw in
  // Chenliu while keeping total faction supplies and all formations intact.
  s.cities.find(c=>c.id==='xuchang').grain-=1000;
  s.cities.find(c=>c.id==='chenliu').grain+=1000;
  return resume(s);
 }
 const plan=s=>s.campaign.ai.plans.find(p=>p.faction==='cao'&&p.createdDay===571&&p.target==='town-10');
 const column=(p,id)=>p?.columns?.find(c=>c.cityId===id);
 const near='town-12',far='chenliu';
 const matches=(ids,c)=>!!c&&ids.length===c.officerIds.length&&ids.every(id=>c.officerIds.includes(id));
 const sent=(s,id)=>s.armies.find(a=>!a.disbanded&&a.faction==='cao'&&a.homeCity===id&&a.target==='town-10'
  &&matches(a.units.map(u=>u.id),column(plan(s),id)));
 const queued=s=>s.campaign.domestic.orders.find(q=>q.kind==='expedition'&&q.faction==='cao'&&q.cityId===near
  &&q.target==='town-10'&&matches(q.officerIds,column(plan(s),near)));
 const advanceTo=(s,day)=>{while(s.campaign.day<day&&!s.finished)advanceCampaignDay(s);assert.equal(s.campaign.day,day);};
 const s=fresh(),checks={};
 assert.equal(s.campaign.day,571);assert.equal(s.campaign.phase,'planning');
 assert.equal(s.campaign.scenarioId,input.spec.id);assert.equal(s.campaign.allAI,true);
 planStrategicAI(s);
 const p=plan(s);
 checks.admittedFiveAndSix=column(p,near)?.officerIds.length===5&&column(p,far)?.officerIds.length===6
  &&new Set(p.officerIds).size===11&&p.military.attackPower>p.military.defensePower*p.military.requiredAdvantage;
 checks.compactPackingSurvivesReview=p?.columnUnits===10&&p.phase==='prepare'&&!sent(s,far)&&!queued(s);
 checks.preparationRoundTrips=serializeCampaign(resume(s))===serializeCampaign(s);

 function schedule(wounded){
  const w=fresh();
  // A longer pending levy no longer triggers the short wait for nearly
  // finished work. The commander may still have to wait for a saved date.
  const job=w.campaign.domestic.assignments.find(o=>o.officerId==='person-291').action;
  assert.equal(job.key,'recruit');assert.equal(job.remaining,2);job.remaining=4;
  if(wounded){
   // Keep headcount constant but make the next review's margin sufficient.
   const defender=w.cities.find(c=>c.id==='town-10').units.find(u=>u.id==='person-279');
   defender.troops-=800;defender.wounded+=800;
  }
  planStrategicAI(w);return w;
 }
 const w=schedule(true),a=column(plan(w),far),b=column(plan(w),near);
 checks.sharedContactDate=a?.departureDay===571&&b?.departureDay===585&&a.departureDay+a.days===b.departureDay+b.days;
 checks.farArmyLeavesFirst=!!sent(w,far)&&!sent(w,near)&&queued(w)?.notBeforeDay===585;
 const copy=resume(w);
 advanceTo(w,585);advanceTo(copy,585);
 checks.waitsUntilScheduledDay=!!sent(w,far)&&!!queued(w)&&!sent(w,near);
 advanceCampaignDay(w);advanceCampaignDay(copy);
 checks.bothMarchToSameTarget=plan(w)?.phase==='attack'&&!!sent(w,far)&&!!sent(w,near)&&!queued(w);
 checks.deterministicContinuation=serializeCampaign(w)===serializeCampaign(copy);
 // Reinforce from the defender's own treasury and reserves only after
 // the far column has left. The next review must cancel the near one.
 const changed=schedule(false);
 const issued=!!queued(changed)&&!!sent(changed,far);
 const {recruitLocalUnits}=await load('campaign-muster');
 const town=changed.cities.find(t=>t.id==='town-10');
 assert.equal(recruitLocalUnits(changed,town,['person-279'],{faction:town.owner,cap:7300}),null);
 advanceTo(changed,582);
 const stopped=plan(changed);
 checks.blockedWhenOppositionGrows=issued&&stopped?.phase==='cancelled'&&!queued(changed)&&!sent(changed,near)
  &&stopped.military.attackPower<stopped.military.defensePower*stopped.military.requiredAdvantage;
 return checks;
}
