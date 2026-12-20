import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gunzipSync} from 'node:zlib';

// Two real depots face the remaining enemy. No city, roster, treaty, supply,
// troop type or battle outcome is edited. Compare the same turn across a save.
import {exercise as ledger} from './assault-ledger.mjs';

export async function launch({source}){
 const load=f=>import(pathToFileURL(join(source,f+'.mjs')));
 const api={...await load('national-scenarios'),...await load('road-network'),...await load('officer-catalog')};
 const {buildLocalCampaignInput}=await load('scripts/ai-validation/local-campaign-cases');
 const input=buildLocalCampaignInput(api,'four-cities');
 if(!api.nationalScenario(input.spec.id))api.registerCampaignAuditScenario(input);
 const {validateCampaign,serializeCampaign,advanceCampaignDay}=await load('strategic-campaign');
 const {planStrategicAI}=await load('strategic-ai');
 const bytes=gunzipSync(await readFile(join(source,'tests/fixtures/assault-four-cities-643-day1801.json.gz')));
 const world=validateCampaign(JSON.parse(bytes)),t=world.campaign.day;
 return api.withOfficerLibrary(world.officerLibrary,()=>{
  const men=units=>units.reduce((n,u)=>n+u.troops,0);
  const originals=new Map(world.cities.map(c=>[c.id,c.units.map(u=>[u.id,u.troops])]));
  const total=()=>world.cities.reduce((n,c)=>n+c.grain,0)+world.armies.reduce((n,a)=>n+a.supply,0);
  const before=total();
  planStrategicAI(world);
  const p=world.campaign.ai.plans.find(p=>p.faction==='cao'&&p.target==='town-10'&&p.createdDay===t&&p.phase!=='cancelled');
  const columns=p?.columns||[],ids=columns.flatMap(c=>c.officerIds);
  const checks={
   fundedAssault:!!p&&p.origins.length>=2,
   massedColumns:new Set(columns.map(c=>c.cityId)).size>=2&&[...originals.values()].flat().reduce((n,[id,m])=>n+(ids.includes(id)?m:0),0)>=60000,
   uniqueCommitments:new Set(ids).size===ids.length&&columns.every(c=>c.officerIds.every(id=>originals.get(c.cityId).some(([key])=>key===id))),
   oneContact:columns.length>1&&columns.every(c=>c.departureDay>=t)&&new Set(columns.map(c=>c.days+c.departureDay)).size===1,
   leavesGarrisons:columns.every(o=>originals.get(o.cityId).some(([id,m])=>!ids.includes(id)&&m>0)),
   noFreeBaggage:total()<=before
  };
  const snapshot=serializeCampaign(world);
  planStrategicAI(world);
  checks.oneReview=snapshot===serializeCampaign(world);
  const copy=validateCampaign(JSON.parse(snapshot));
  advanceCampaignDay(world);advanceCampaignDay(copy);
  checks.resumeColumns=serializeCampaign(copy)===serializeCampaign(world);
  checks.realDeparture=world.armies.some(a=>a.faction==='cao'&&a.target==='town-10'&&men(a.units)>0&&a.supply>0&&a.units.every(u=>ids.includes(u.id)));
  return checks;
 });
}

export async function sortie({source}){
 const load=f=>import(pathToFileURL(join(source,f+'.mjs')));
 const api={...await load('national-scenarios'),...await load('road-network'),...await load('officer-catalog')};
 const {buildLocalCampaignInput}=await load('scripts/ai-validation/local-campaign-cases');
 const input=buildLocalCampaignInput(api,'six-cities');
 if(!api.nationalScenario(input.spec.id))api.registerCampaignAuditScenario(input);
 const {validateCampaign,serializeCampaign,advanceCampaignDay}=await load('strategic-campaign');
 const {planStrategicAI}=await load('strategic-ai');
 const {armySupplyCapacity}=await load('army-supply');
 const {macroDefenseThreats}=await load('ai-policy/defense-threats');
 const {officerCommitments}=await load('ai-policy/faction-coordination');
 const bytes=gunzipSync(await readFile(join(source,'tests/fixtures/decisive-six-cities-643-day2401.json.gz')));
 const s=validateCampaign(JSON.parse(bytes)),poor=validateCampaign(JSON.parse(bytes)),peace=validateCampaign(JSON.parse(bytes));
 return api.withOfficerLibrary(s.officerLibrary,()=>{
  const home=w=>w.cities.find(c=>c.id==='town-12'),f=home(s).owner,day=s.campaign.day;
  const point=api.adjacentCityPath(s,home(s).id,'town-10')[0],foe=s.armies.find(a=>a.location===point);
  const checks={observedOccupation:!!foe&&macroDefenseThreats(s,home(s)).some(t=>t.point===point)};
  const men=a=>a.units.reduce((n,u)=>n+u.troops,0);
  const deployed=w=>w.armies.filter(a=>a.faction===f&&a.homeCity===home(w).id&&a.target===point);
  for(const c of poor.cities)if(c.owner===f)c.grain=0;
  delete peace.campaign.diplomacy.wars[[f,foe.faction].sort().join(':')];
  planStrategicAI(poor);planStrategicAI(peace);
  checks.noUnfundedSortie=!deployed(poor).length;
  checks.respectsPeace=!deployed(peace).length;
  const stock=home(s).grain;
  planStrategicAI(s);
  const [a]=deployed(s);
  checks.contestsHeldRoad=!!a&&men(a)>men(foe)&&men(home(s))>=men(a);
  checks.paidFieldArmy=!!a&&a.supply===armySupplyCapacity(a.units)&&home(s).grain<=stock-a.supply;
  checks.transfersDuty=!!a&&a.units.every(u=>officerCommitments(s,u.id).every(q=>q.kind!=='frontline'));
  const copy=validateCampaign(JSON.parse(serializeCampaign(s)));
  for(let i=0;i<20&&!copy.finished;i++)advanceCampaignDay(copy);
  const b=copy.campaign.battles.find(b=>b.startedDay>=day&&b.cityId===point&&!b.banditCampId&&b.armyIds.includes(foe.id)&&b.armyIds.includes(a?.id));
  checks.majorFieldBattle=!!b&&b.battle.sides.flatMap(x=>x.units).reduce((n,u)=>n+u.initial,0)>=100000;
  checks.noFieldStarvation=copy.armies.every(a=>!a.hunger)&&copy.cities.every(c=>!c.hunger);
  validateCampaign(JSON.parse(serializeCampaign(copy)));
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
 for(const run of [ledger,launch,sortie])Object.assign(checks,await run(args));
 return checks;
}
