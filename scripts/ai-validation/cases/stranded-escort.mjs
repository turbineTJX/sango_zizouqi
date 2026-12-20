import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gunzipSync} from 'node:zlib';

// Public, unscripted positions. The second save predates the recall fix,
// so even a campaign that has already sent its escort must be recoverable.
export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file+'.mjs')));
 const api={...await load('national-scenarios'),...await load('road-network'),...await load('officer-catalog')};
 const {buildLocalCampaignInput}=await load('scripts/ai-validation/local-campaign-cases');
 const {validateCampaign,serializeCampaign,advanceCampaignDay}=await load('strategic-campaign');
 const {planStrategicAI}=await load('strategic-ai');
 const {knownBanditCamps}=await load('bandit-state');
 const checks={};
 if(save){
  const s=validateCampaign(JSON.parse(await readFile(save,'utf8'))),copy=validateCampaign(JSON.parse(serializeCampaign(s)));
  advanceCampaignDay(s);advanceCampaignDay(copy);
  checks.naturalResume=serializeCampaign(s)===serializeCampaign(copy);
 }
 for(const [size,name] of [['four','standoff-four-cities-417-day901'],['six','returning-six-cities-643-day1011']]){
  const input=buildLocalCampaignInput(api,size+'-cities');
  if(!api.nationalScenario(input.spec.id))api.registerCampaignAuditScenario(input);
  const s=validateCampaign(JSON.parse(gunzipSync(await readFile(join(source,'tests/fixtures/'+name+'.json.gz')))));
  api.withOfficerLibrary(s.officerLibrary,()=>{
   const army=id=>s.armies.find(a=>a.id===id);
   if(size==='four'){
    for(let i=0;i<10;i++)advanceCampaignDay(s);
    const lead=army('a17'),point=lead?.target;
    checks.observedCamp=!!point&&knownBanditCamps(s,'cao').some(c=>c.nodeId===point&&c.clearedDay===null);
    planStrategicAI(s);
    checks.keepsVanguard=!!point&&lead.target===point;
    checks.noAbandonedEscort=!!point&&!s.armies.some(a=>a!==lead&&a.faction==='cao'&&a.target===point);
   }else{
    const lead=army('a48'),escort=army('a49'),enemy=army('a50');
    checks.realCounterattack=lead.task==='携获返城'&&escort.travel.to===enemy.travel.to;
    const before=escort.travel.progress;
    planStrategicAI(s);
    checks.recallsIsolatedEscort=escort.task==='回城补给'&&escort.target===escort.homeCity&&escort.travel?.to===escort.homeCity;
    checks.keepsLootRoute=lead.target===lead.homeCity&&lead.task==='携获返城';
    checks.followsRoad=before>0&&escort.travel?.progress>0&&escort.travel.from!==escort.travel.to;
    const bytes=serializeCampaign(s);
    planStrategicAI(s);
    checks.singleDecision=bytes===serializeCampaign(s);
    const copy=validateCampaign(JSON.parse(bytes));
    for(let i=0;i<10;i++){advanceCampaignDay(s);advanceCampaignDay(copy);}
    checks.deterministic=serializeCampaign(s)===serializeCampaign(copy);
    checks.noIsolatedDefeat=!s.campaign.battles.some(b=>b.startedDay>=1011&&b.armyIds.includes(escort.id));
   }
  });
 }
 return checks;
}
