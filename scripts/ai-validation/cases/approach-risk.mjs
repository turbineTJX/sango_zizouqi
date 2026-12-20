import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gunzipSync} from 'node:zlib';

export async function exercise({source,save}){
 const load=f=>import(pathToFileURL(join(source,f+'.mjs')));
 const api={...await load('national-scenarios'),...await load('road-network'),...await load('officer-catalog')};
 const {buildLocalCampaignInput}=await load('scripts/ai-validation/local-campaign-cases');
 const input=buildLocalCampaignInput(api,'four-cities');
 if(!api.nationalScenario(input.spec.id))api.registerCampaignAuditScenario(input);
 const {validateCampaign,serializeCampaign,advanceCampaignDay}=await load('strategic-campaign');
 const {planStrategicAI}=await load('strategic-ai');
 const {plannedCombatForce}=await load('ai-policy/faction-assessment');
 const {findCampaignRoute}=await load('campaign-routes');
 const {intelligenceWorld}=await load('strategic-vision');
 const {forecastRouteSupply}=await load('ai-policy/occupation-route-supply');
 const {factionsHostile,diplomaticProtection}=await load('diplomacy-relations');
 const {marchDays}=await load('ai-policy/march-days');
 const fixture=async name=>validateCampaign(JSON.parse(gunzipSync(await readFile(join(source,'tests/fixtures/'+name+'.json.gz')))));
 const checks={};
 if(save){
  const s=validateCampaign(JSON.parse(await readFile(save,'utf8'))),copy=validateCampaign(JSON.parse(serializeCampaign(s)));
  advanceCampaignDay(s);advanceCampaignDay(copy);
  checks.naturalResume=serializeCampaign(s)===serializeCampaign(copy);
 }
 const base=await fixture('assault-four-cities-643-day1801');
 api.withOfficerLibrary(base.officerLibrary,()=>{
  const faction='cao',target='town-10',from='chenliu';
  const order=s=>{
   const c=s.cities.find(c=>c.id===from),ids=['cao','person-337','person-291','chu','person-347','person-58'];
   const force=plannedCombatForce(s,c,ids.map(id=>c.units.find(u=>u.id===id)));
   const view=intelligenceWorld(s,faction),path=findCampaignRoute(view,from,target,faction);
   return {force,view,path};
  };
  const {force,path}=order(base);
  const war=forecastRouteSupply(base,force,path,64,{attack:true});
  const atPeace=structuredClone(base);
  atPeace.campaign.diplomacy.wars['cao:yuan'].active=false;
  const before=serializeCampaign(atPeace);
  const {view}=order(atPeace);
  const prospect=forecastRouteSupply(atPeace,force,path,64,{attack:true});
  checks.prospectiveRoute=war.feasible&&prospect.feasible&&prospect.delivered===war.delivered;
  checks.noImplicitWar=before===serializeCampaign(atPeace)&&!factionsHostile(atPeace,faction,'yuan');
  checks.noActualEntry=!marchDays(view,{...force,route:path},atPeace.campaign.day,target).arrived;
  const protectedCity=structuredClone(atPeace);
  protectedCity.campaign.diplomacy.contracts.push({status:'signed',factions:['yuan','cao'],
   clauses:[{kind:'peace',from:'yuan',to:'cao',status:'active',effectiveDay:1,untilDay:null}]});
  checks.truceVeto=!!diplomaticProtection(protectedCity,'cao','yuan')&&!forecastRouteSupply(protectedCity,force,path,64,{attack:true}).feasible;
  planStrategicAI(atPeace);
  checks.planThenDeclare=factionsHostile(atPeace,faction,'yuan')&&atPeace.campaign.ai.plans.some(p=>p.createdDay===1801&&p.target===target&&p.faction===faction&&p.phase!=='cancelled');
 });
 // The last expedition turned back when the same defender received relief.
 // A second stronghold is closer. A legal choice may also be to regroup.
 const s=await fixture('relief-four-cities-417-day1241');
 api.withOfficerLibrary(s.officerLibrary,()=>{
  const previous=s.campaign.ai.plans.at(-1);
  checks.recentFailedAttack=previous.phase==='cancelled'&&previous.updatedDay===1231&&previous.military.reinforcementPower>0;
  planStrategicAI(s);
  checks.noRepeatExposure=!s.campaign.ai.plans.some(p=>p.faction===previous.faction&&p.target===previous.target&&p.createdDay===1241
   &&p.phase!=='cancelled'&&p.military.attackPower<previous.military.defensePower);
  const bytes=serializeCampaign(s);
  checks.operationResumes=serializeCampaign(validateCampaign(JSON.parse(bytes)))===bytes;
 });
 return checks;
}
