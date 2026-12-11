import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file)));
 const game=await load('strategic-campaign.mjs'),{assignmentFor}=await load('domestic.mjs');
 const {expeditionTiming}=await load('strategic-ai.mjs'),{requestFactionOrder}=await load('strategic-orders.mjs');
 const {cityObservation}=await load('strategic-vision.mjs'),{constructionSiteAvailable}=await load('metropolitan-areas.mjs');
 const bytes=await readFile(save,'utf8'),fresh=()=>game.validateCampaign(JSON.parse(bytes));
 const officer='person-507',staging='town-37',site='town-19',faction='force-4';
 const home=s=>s.cities.find(c=>c.id===staging),plan=s=>s.campaign.ai.plans.find(p=>p.id===48);
 const work=s=>assignmentFor(s,officer)?.action,army=s=>s.armies.find(a=>a.units.some(u=>u.id===officer));
 const s=fresh(),p=plan(s),original=structuredClone(work(s)),project=structuredClone(home(s).project);
 assert.equal(s.campaign.day,361);assert.equal(s.campaign.scenarioId,'coalition-190');assert.equal(s.seed,1901202);
 assert.equal(p.target,site);assert.equal(p.staging,staging);assert.equal(p.faction,faction);
 assert.equal(original.siteId,site);assert.equal(original.paused,true);assert.equal(original.remaining,3);
 assert.equal(project.actionId,original.id);assert.equal(project.merit.progress,700);
 assert.notEqual(cityObservation(s,site,faction).owner,faction);assert.equal(constructionSiteAvailable(s,home(s),site),false);
 const timing=(world,target)=>expeditionTiming(world,staging,p.officerIds,{assaultTarget:target});
 const originalBytes=game.serializeCampaign(s),actual=timing(s,site),other=timing(s,'town-21');
 assert.equal(game.serializeCampaign(s),originalBytes);

 const reopened=fresh(),reopenedSite=reopened.cities.find(c=>c.id===site);
 reopenedSite.owner=reopenedSite.domestic.owner=faction;
 assert.equal(constructionSiteAvailable(reopened,home(reopened),site),true);
 // Yesterday's pause flag may still be set when the site is recovered.
 const owned=timing(reopened,site);
 work(reopened).paused=false;
 const progressing=timing(reopened,site);
 const paidCityProject=world=>{
  const c=home(world);
  return c.project?.key===project.key&&c.project.siteId===site&&c.project.merit.progress===project.merit.progress
   &&c.project.actionId===null&&c.domestic.suspended?.id===original.id&&c.domestic.suspended.cost===original.cost
   &&c.domestic.suspended.remaining===original.remaining;
 };
 const redirected=fresh(),members=p.officerIds;
 assert.equal(requestFactionOrder(redirected,faction,{kind:'expedition',cityId:staging,officerIds:members,
  leader:members[0],advisor:members[1],target:site},'now',true).applied,true);
 const detachment=army(redirected);
 assert.equal(game.holdCampaignArmy(redirected,detachment.id,{faction,scheduled:true}),null);
 assert.equal(game.orderCampaignArmy(redirected,detachment.id,'town-21','auto',{faction,scheduled:true}),null);
 const retainedOnRedirect=paidCityProject(redirected)&&!work(redirected)&&detachment.target==='town-21';

 const copy=fresh(),firstSequence=s.campaign.activity.nextSequence;
 for(const world of [s,copy])game.advanceCampaignDay(world);
 const force=army(s),cancel=s.campaign.activity.nodes.find(n=>n.sequence>=firstSequence&&n.officerId===officer&&n.phase==='cancel');
 return {
  pausedSiteDoesNotBlockItsOwnAssault:actual.choice==='now',
  actualPaidWorkStillWaits:owned.choice==='after'&&progressing.choice==='after'&&other.choice==='after',
  normalReviewDispatchesFullArmy:plan(s).phase==='attack'&&force?.target===site
   &&members.every(id=>force.units.some(u=>u.id===id)),
  progressAndPaymentStayWithCity:paidCityProject(s)&&!work(s)&&cancel?.result.refund===0&&cancel.result.spent===original.cost,
  cancelledOrRedirectedOrderDoesNotCarryConstruction:retainedOnRedirect,
  saveReplays:game.serializeCampaign(s)===game.serializeCampaign(copy),
 };
}
