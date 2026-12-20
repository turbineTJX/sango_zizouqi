import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFile} from 'node:fs/promises';
import {isDeepStrictEqual} from 'node:util';
import {exercise as sortie} from './sortie-bait.mjs';
import {exercise as interception} from './march-interception.mjs';

// Fixed choice sets isolate selection AFTER admission. Neither this comparison
// nor the small contact scenes below constitute a natural campaign outcome.
export async function choices({source,save}){
 const load=file=>import(pathToFileURL(join(source,file+'.mjs')));
 const {newCampaign,validateCampaign,advanceCampaignDay}=await load('strategic-campaign');
 const {newFactionStrategy,chooseFactionStrategy}=await load('strategic-policy');
 const {strategicContext}=await load('strategic-context');
 const {evaluateOffensive,factionStrategicProfile}=await load('strategic-ai');
 const {planningFront}=await load('tests/helpers/strategic-planning');
 const {coordinationPairs}=await load('ai-policy/faction-coordination');
 const checks={};
 function decisions(s,faction,staging){
  const context=strategicContext(s,faction),profile=factionStrategicProfile(s,faction);
  const candidate=(targetCity,score,ready=true)=>({kind:'capture',targetCity,staging,score,ready,reason:'候选方向',
   targetFaction:context.territory.cities.find(c=>c.id===targetCity).owner,requirements:[]});
  const decide=(options,prior=newFactionStrategy(),lord=profile)=>chooseFactionStrategy(context,lord,prior,options,{algorithms:s.campaign.ai.algorithms});
  return {candidate,decide,context,profile};
 }
 if(save){
  const s=validateCampaign(JSON.parse(await readFile(save,'utf8')));
  const {planId,targetCity}=s.campaign.ai.factions.cao.strategy.goal;
  advanceCampaignDay(s);
  const next=s.campaign.ai.factions.cao.strategy.goal;
  checks.keepsRealCommitment=!!planId&&next.planId===planId&&next.targetCity===targetCity;
 }
 const {s,home,target}=planningFront(),{candidate,decide,context}=decisions(s,home.owner,home.id);
 const ready=candidate(target.id,40),pending=candidate('town-12',57,false);
 const prior=decide([pending]);
 checks.readyOverSameTargetPreparation=decide([ready,{...ready,score:70,ready:false}]).goal.status==='ready';
 checks.oldPreparationCannotBlockOpening=decide([pending,ready],prior).goal.targetCity===target.id;
 checks.negativePreparationCannotBlockRecovery=decide([{...pending,score:8}],prior).goal.kind==='develop';
 const crowded=context.territory.cities.filter(c=>c.owner!==home.owner&&c.id!==target.id).slice(0,10).map(c=>candidate(c.id,80,false));
 checks.readySurvivesShortlist=decide([...crowded,ready]).goal.targetCity===target.id;
 checks.adequateTimeToPrepare=prior.goal.status==='preparing';
 const alternative=candidate('town-12',45);
 checks.stableFeasibleFront=decide([ready,alternative],decide([ready])).goal.targetCity===target.id;
 checks.cannotResurrectNegativeGoal=decide([{...ready,score:-1}],decide([ready])).goal.kind==='develop';
 const assess=()=>evaluateOffensive(s,{faction:home.owner,staging:home,target,groups:[{c:home,units:home.units.slice(0,3),days:0}],assaultDays:1,siegeDays:2});
 const player=assess();s.campaign.allAI=true;
 checks.sameTargetUnderAIControl=isDeepStrictEqual(player,assess());
 // More than one batch, same geography. A visible gap opens behind the
 // current cursor. All other pairs must still get their turn.
 const pairs=s.cities.filter(c=>c!==home).slice(0,60).map(c=>({staging:home,target:c,empty:false,distance:10}));
 const gap=pairs.find(p=>p.target===target);
 const batch=()=>coordinationPairs(s,home.owner,pairs,32);
 const first=batch(),cursor=structuredClone(s.campaign.ai.coordination.search);
 gap.empty=true;gap.distance=1;gap.visible=false;
 checks.oldReportWaitsForRotation=!batch().includes(gap);
 s.campaign.ai.coordination.search=cursor;gap.visible=true;
 const second=batch(),third=batch();
 checks.visibleGapReviewed=first.includes(gap)&&second.includes(gap);
 checks.boundedRotation=second.length===32&&new Set(second).size===32&&new Set([...second,...third]).size===pairs.length;
 for(const [spec,faction,staging,regional,other] of [
  ['coalition-190','cao','chenliu','town-12','town-5'],
  ['warlords-194','yuan','ye','town-5','town-12'],
  ['red-cliffs-208','sunquan','town-23','atlas-hefei','town-37'],
  ['red-cliffs-208','force-2','town-29','town-32','runan'],
 ]){
  const {decide,candidate,profile}=decisions(newCampaign(119,spec,'cao',{allAI:true}),faction,staging);
  const local=candidate(regional,50),distant=candidate(other,54);
  checks['local-'+faction]=decide([distant,local]).goal.targetCity===regional;
  checks['stronger-'+faction]=decide([{...distant,score:80},local]).goal.targetCity===other;
  checks['custom-'+faction]=decide([local,distant],undefined,{...profile,lordId:'custom'}).goal.targetCity===other;
  checks['unready-'+faction]=decide([distant,{...local,ready:false,score:88}]).goal.targetCity===other;
 }
 return checks;
}

export async function exercise(input){
 return {...await choices(input),...await sortie(input),...await interception(input)};
}
