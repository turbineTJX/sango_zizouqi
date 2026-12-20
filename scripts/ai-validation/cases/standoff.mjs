import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {exercise as columns} from './compact-contact.mjs';
import {exercise as growth} from './force-budget.mjs';

// The original 901st day has two blocked approaches and no field armies.
// A guarded road is observable here without guessing how the defender reacts.
export async function screen({source}){
 const load=file=>import(pathToFileURL(join(source,file+'.mjs')));
 const api={...await load('national-scenarios'),...await load('road-network'),...await load('officer-catalog')};
 const {buildLocalCampaignInput}=await load('scripts/ai-validation/local-campaign-cases');
 const input=buildLocalCampaignInput(api,'four-cities');
 if(!api.nationalScenario(input.spec.id))api.registerCampaignAuditScenario(input);
 const {validateCampaign,serializeCampaign,advanceCampaignDay,beginExecution}=await load('strategic-campaign');
 const {planStrategicAI}=await load('strategic-ai');
 const {armySupplyCapacity}=await load('army-supply');
 const {factionsHostile}=await load('diplomacy-relations');
 const bytes=gunzipSync(await readFile(join(source,'tests/fixtures/standoff-four-cities-417-day901.json.gz')));
 const restore=()=>validateCampaign(JSON.parse(bytes));
 const probes=s=>s.armies.filter(a=>a.faction==='cao'&&!a.disbanded&&api.isJunction(s,a.target));
 const w=restore(),prior=restore(),peace=restore(),poor=restore(),fresh=restore();
 return api.withOfficerLibrary(w.officerLibrary,()=>{
 const soldiers=u=>u.reduce((n,v)=>n+v.troops,0);
 const own=(s,id)=>s.cities.find(c=>c.id===id);
 delete peace.campaign.diplomacy.wars['cao:yuan'];
 for(const c of poor.cities)if(c.owner==='cao')c.grain=0;
 fresh.campaign.ai.factions.cao.strategy.trace=[];
 for(const s of [peace,poor,fresh])planStrategicAI(s);
 if(beginExecution(w))throw Error('Planning did not finish');
 const checks={},[v]=probes(w);
 checks.breaksStandoff=probes(w).length===1&&w.campaign.ai.supports.some(q=>q.faction==='cao'&&q.kind==='guard'&&q.target===v.target&&v.units.every(u=>q.officerIds.includes(u.id)));
 checks.paidScreen=!!v&&v.supply===armySupplyCapacity(v.units)&&own(w,v.homeCity).grain<=own(prior,v.homeCity).grain-v.supply;
 checks.retainsMainBody=!!v&&soldiers(own(w,v.homeCity).units)>=soldiers(v.units)&&v.units.length>=2;
 checks.noBlindSiege=!w.armies.some(a=>a.faction==='cao'&&a.target==='town-10');
 checks.noPeacetimeIncursion=!factionsHostile(peace,'cao','yuan')&&!probes(peace).length;
 checks.noStarvingDeparture=!probes(poor).length;
 checks.requiresRepeatedBlock=!probes(fresh).length;
 const state=serializeCampaign(w);
 planStrategicAI(w);
 checks.noRepeatedOrders=state===serializeCampaign(w);
 const copy=validateCampaign(JSON.parse(state));
 for(const s of [w,copy])for(let i=0;i<11;i++)advanceCampaignDay(s);
 checks.resumes=serializeCampaign(copy)===serializeCampaign(w);
 checks.staysFunded=w.armies.every(a=>!a.hunger)&&w.cities.every(c=>!c.hunger);
 return checks;
 });
}

export async function exercise(args){
 const checks={};
 if(args.save){
  const game=await import(pathToFileURL(join(args.source,'strategic-campaign.mjs')));
  const s=game.validateCampaign(JSON.parse(await readFile(args.save,'utf8')));
  const copy=game.validateCampaign(JSON.parse(game.serializeCampaign(s)));
  game.advanceCampaignDay(s);game.advanceCampaignDay(copy);
  checks.naturalResume=game.serializeCampaign(s)===game.serializeCampaign(copy);
 }
 for(const run of [columns,growth,screen])Object.assign(checks,await run(args));
 return checks;
}
