import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

// These are controlled fronts. Keep the archived campaign receipt untouched.
export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file)));
 const {validateCampaign,serializeCampaign}=await load('strategic-campaign.mjs');
 if(save)assert.equal(validateCampaign(JSON.parse(await readFile(save,'utf8'))).campaign.allAI,true);
 const {concentratedFront}=await load('tests/helpers/strategic-concentration.mjs');
 const {planStrategicAI,validateStrategicAI,plannedCombatForce,strategicTravelDays}=await load('strategic-ai.mjs');
 const {activeConcentration}=await load('strategic-concentration.mjs');
 const {plannedOfficer}=await load('strategic-intent.mjs');
 const {updateVision}=await load('strategic-vision.mjs');
 const {grainCapacity}=await load('city-resources.mjs');
 const {gateDurability}=await load('building-durability.mjs');
 const {dailyGateDamage,foodUse}=await load('ai-policy/force-assessment.mjs');
 const {armySupplyCapacity}=await load('army-supply.mjs');
 const {forecastRouteSupply}=await load('strategic-route-supply.mjs');
 const {STRATEGIC_PLANNING_RULES:rules}=await load('data/design/strategic-planning-rules.mjs');
 const limit=rules.concentration.partialUnits,checks={};
 function fixture({road=1,rear=40,small=false,enemy=6600}={}){
  const f=concentratedFront({rearDistance:rear}),{s,home,target}=f;
  // Scale both sides by 6/5. The supplied column includes a relay officer,
  // so the long road must exhaust baggage even at the escorted rate.
  for(const c of f.sources)for(const u of c.units)u.troops=3600;
  target.units.forEach(u=>u.troops=enemy);
  s.roadSegments[[home.id,target.id].sort().join(':')]={distance:road};
  if(small)Object.assign(home,{granary:0,grain:14500});
  updateVision(s);
  return f;
 }
 const roster=s=>[...s.cities.flatMap(c=>c.units),...s.campaign.idle.map(o=>o.unit),...s.armies.flatMap(a=>a.units)]
  .map(u=>[u.id,u.troops,u.wounded]).sort((a,b)=>a[0].localeCompare(b[0]));
 function plan({s,home,target,sources}){
  const before=roster(s),relations=structuredClone(s.campaign.diplomacy.relations);
  const local=home.units.map(u=>u.id),stock=home.grain,cash=home.gold;
  planStrategicAI(s);
  validateStrategicAI(s);
  const p=activeConcentration(s,'yuan');
  assert.deepEqual(roster(s),before);
  assert.deepEqual(s.campaign.diplomacy.relations,relations);
  assert.deepEqual(home.units.map(u=>u.id),local);
  assert.equal(s.armies.some(a=>a.faction==='yuan'&&a.target===target.id),false);
  assert.equal(s.campaign.ai.plans.some(a=>a.faction==='yuan'&&a.target===target.id),false);
  assert.equal(s.campaign.domestic.orders.some(q=>q.faction==='yuan'&&q.kind==='expedition'),false);
  if(p?.officerIds.length){
   assert.equal(p.staging,home.id);
   assert.equal(p.target,target.id);
   assert.equal(p.arrivedIds.length,0);
   assert.ok(p.officerIds.length<=limit&&sources.slice(1).every(c=>c.units.length>0));
   const [r]=p.requirements;
   assert.ok(r.grain<=Math.min(stock,grainCapacity(home))&&r.gold<=cash);
   const journeys=p.officerIds.map(id=>s.campaign.idle.find(o=>o.unit.id===id&&o.destination===home.id));
   assert.ok(journeys.every(o=>o?.journey?.route.length&&!o.journey.blocked&&plannedOfficer(s,o.unit.id)));
   const batch=journeys.map(o=>o.unit),wait=Math.max(rules.preparationTurns*10,...journeys.map(o=>o.remainingDays));
   assert.ok(r.grain>=foodUse(batch)*wait+armySupplyCapacity([...home.units,...batch]));
  }
  return p;
 }
 const partial=p=>!!p&&!p.full&&p.officerIds.length>0&&p.intendedIds.length<=limit;
 const full=plan(fixture());
 assert.ok(full?.full&&full.intendedIds.length>limit);
 const far=fixture({road:70}),small=fixture({small:true}),narrow=fixture({small:true,rear:75});
 // The ordinary assault would overrun this road's supply. The depot trial
 // changes only the granary and stock, leaving the short approach intact.
 const units=[...far.home.units,...full.intendedIds.map(id=>far.sources.flatMap(c=>c.units).find(u=>u.id===id))];
 const force=plannedCombatForce(far.s,far.home,units),path=[far.target.id];
 const days=strategicTravelDays(far.s,force,path);
 const siege=Math.max(2,Math.ceil(gateDurability(far.target).hp/Math.max(1,dailyGateDamage(units))));
 const supply=forecastRouteSupply(far.s,force,path,2*days+siege+2,{attack:true});
 assert.ok(Number.isFinite(days)&&supply.delivered>0&&!supply.feasible);
 assert.ok(full.requirements[0].grain>grainCapacity(small.home));
 const copy=JSON.parse(serializeCampaign(far.s));
 checks.blockedAssaultStillStages=partial(plan(far));
 planStrategicAI(copy);
 checks.deterministic=serializeCampaign(copy)===serializeCampaign(far.s);
 checks.smallDepotStillStages=partial(plan(small));
 const reduced=plan(narrow);
 checks.batchFitsActualStores=partial(reduced)&&reduced.intendedIds.length<limit;
 checks.ordinaryPartialPreserved=partial(plan(fixture({enemy:9600})));
 for(const missing of ['grain','gold','road']){
  const f=fixture({road:70});
  if(missing==='road'){
   f.s.roads=[[f.home.id,f.target.id]];
   updateVision(f.s);
  // Existing defenders can eat until harvest. A completely empty granary
  // separately activates emergency demobilization.
  }else f.home[missing]=missing==='grain'?500:0;
  checks[missing+'Required']=!plan(f)?.officerIds.length;
 }
 return checks;
}
