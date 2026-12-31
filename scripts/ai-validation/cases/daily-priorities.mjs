import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

// Inject the tested source explicitly. The judge's imports never choose for a candidate.
export async function chenliuChoices(source){
 const load=file=>import(pathToFileURL(join(source,file+'.mjs')));
 const {newCampaign}=await load('strategic-campaign');
 const {strategicContext}=await load('strategic-context');
 const {factionStrategicProfile}=await load('strategic-ai');
 const {chooseFactionStrategy,newFactionStrategy}=await load('strategic-policy');
 const s=newCampaign(417,'coalition-190','cao',{allAI:true}),ctx=strategicContext(s,'cao'),algorithms=s.campaign.ai.algorithms;
 // 固定君主性格和候选，单独比较编年方向对选策的影响。
 const profile={...factionStrategicProfile(s,'cao'),traits:{initiative:50,temperament:50,attachment:50}};
 const offer=(targetCity,score,ready=true)=>({kind:'capture',staging:'chenliu',targetCity,
  targetFaction:ctx.territory.cities.find(c=>c.id===targetCity).owner,score,assaultDays:10,ready,reason:'比较前线'});
 function choose({context=ctx,scenarioId=profile.scenarioId,score=48,ready=true,activePlan=null}={}){
  const candidates=[offer('xuchang',score,ready),offer('town-12',50)];
  return chooseFactionStrategy(context,{...profile,scenarioId},newFactionStrategy(),candidates,{algorithms,activePlan}).goal;
 }
 return {ctx,choose};
}

export async function exercise({source}){
 const {ctx,choose}=await chenliuChoices(source);
 const running=choose({activePlan:{id:1,target:'town-12',staging:'chenliu',reason:'在途'}});
 const defense=choose({context:{...ctx,defenseShortfalls:['chenliu']}});
 const ownCities=ctx.ownCities.map(c=>c.id==='chenliu'?{...c,shortages:{...c.shortages,grain:500}}:c);
 const relief=choose({context:{...ctx,ownCities,critical:true}});
 return {
  betterOpportunity:choose({score:30}).targetCity==='town-12',
  readyBeforeUnfunded:choose({score:60,ready:false}).targetCity==='town-12',
  committedMarch:running.targetCity==='town-12'&&running.planId===1,
  defendHome:defense.kind==='defend'&&defense.targetCity==='chenliu',
  recoverFood:relief.kind==='recover'&&relief.targetCity==='chenliu',
 };
}
