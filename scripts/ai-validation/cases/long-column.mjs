import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

// Selector-level replay of the two funded Xuchang alternatives from the
// six-city development case (seed 417, day 251). Only the measurements are
// replayed. This does not issue orders or assume that Chenliu will fall.
export async function exercise({source}){
 const load=file=>import(pathToFileURL(join(source,file)));
 const {chooseFactionStrategy,newFactionStrategy}=await load('strategic-policy.mjs');
 const {strategicContext}=await load('strategic-context.mjs');
 const {factionStrategicProfile}=await load('strategic-ai.mjs');
 const {newCampaign}=await load('strategic-campaign.mjs');
 const api={...await load('national-scenarios.mjs'),...await load('road-network.mjs'),...await load('officer-catalog.mjs')};
 const {buildLocalCampaignInput}=await load('scripts/ai-validation/local-campaign-cases.mjs');
 const input=buildLocalCampaignInput(api,'six-cities');
 if(!api.nationalScenario(input.spec.id))api.registerCampaignAuditScenario(input);
 const s=newCampaign(417,input.spec.id,'cao',{allAI:true});
 const context=strategicContext(s,'cao'),profile=factionStrategicProfile(s,'cao'),algorithms=s.campaign.ai.algorithms;
 function candidate(unitCount,troops,score,attackPower,defensePower,estimatedLosses,consumedGrain,grain){
  const military={attackPower,defensePower,estimatedLosses,requiredAdvantage:1.2};
  return {kind:'capture',candidateId:'column-'+unitCount,staging:'xuchang',targetCity:'chenliu',targetFaction:'yuan',
   ready:true,score,reason:'远征陈留',forces:{unitCount,troops},assaultDays:33,localColumn:true,
   canDepartNow:true,retainsGarrison:true,requirements:[{cityId:'xuchang',gold:739,grain,manpower:0}],
   offensiveEvaluation:{accepted:true,opposition:{field:19890},advantage:attackPower/defensePower,
    estimatedLosses,consumedGrain,supplyDays:45,military}};
 }
 const first=candidate(7,41420,92.43224,46252,29227,9318,18675,26472);
 const extra=candidate(8,47320,91.32413,49661,29234,9069,21330,29245);
 const choose=rows=>chooseFactionStrategy(context,profile,newFactionStrategy(),rows,{algorithms});
 const result=choose([first,extra]);
 const keepsFirst=change=>{
  const rows=structuredClone([first,extra]);
  change(rows[1],rows[0]);
  return choose(rows).goal.candidateId===first.candidateId;
 };
 return {
  closeLongMarchPrefersOneMore:result.goal.candidateId===extra.candidateId,
  chosenRosterMatchesEvidence:result.goal.military?.estimatedLosses===extra.offensiveEvaluation.estimatedLosses&&
   result.goal.requirements[0]?.grain===extra.requirements[0].grain&&
   result.trace.at(-1).candidates.some(c=>c.candidateId===extra.candidateId&&c.score===result.goal.score),
  preservesLastDefenders:keepsFirst(g=>g.retainsGarrison=false),
  avoidsWaitingForWork:keepsFirst(g=>g.canDepartNow=false),
  avoidsExcessFood:keepsFirst(g=>g.offensiveEvaluation.consumedGrain=24000),
  requiresReadyAlternative:keepsFirst(g=>g.ready=false),
  requiresLowerLosses:keepsFirst((g,b)=>{
   g.offensiveEvaluation.estimatedLosses=b.offensiveEvaluation.estimatedLosses;
   g.offensiveEvaluation.military.estimatedLosses=b.offensiveEvaluation.estimatedLosses;
  }),
  noExtraUnitForShortMarch:keepsFirst((g,b)=>{g.assaultDays=b.assaultDays=5;g.offensiveEvaluation.supplyDays=b.offensiveEvaluation.supplyDays=14;}),
  noExtraUnitForEmptyCity:keepsFirst((g,b)=>g.offensiveEvaluation.opposition.field=b.offensiveEvaluation.opposition.field=0),
  preservesClearScoreLead:keepsFirst(g=>g.score-=5),
  noJointColumnSubstitution:keepsFirst(g=>g.localColumn=false),
  noBorrowingAnotherStagingCity:keepsFirst(g=>g.staging=g.requirements[0].cityId='runan')
 };
}
