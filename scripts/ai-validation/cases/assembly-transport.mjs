import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

// Check the original receipt separately. Change only controlled contact maps.
export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file)));
 const {validateCampaign,serializeCampaign}=await load('strategic-campaign.mjs');
 if(save)assert.equal(validateCampaign(JSON.parse(await readFile(save,'utf8'))).campaign.allAI,true);
 const {concentratedFront}=await load('tests/helpers/strategic-concentration.mjs');
 const {planStrategicAI,validateStrategicAI,strategicPower}=await load('strategic-ai.mjs');
 const {activeConcentration}=await load('strategic-concentration.mjs');
 const {cityForce}=await load('city-units.mjs');
 const {cityBudget}=await load('city-budget.mjs');
 const {ECONOMY_RULES}=await load('data/design/economy-rules.mjs');
 const {makeOfficer}=await load('engine.mjs');
 const {updateVision}=await load('strategic-vision.mjs');
 const checks={};
 function trial(kind){
  const {s,home,target,sources}=concentratedFront({rearDistance:40});
  const [,other,donor,spare]=sources,recipient=kind==='different'?other:donor;
  // Two local units count toward the projected assembly. The nearest
  // supplier to a second exposed depot is the assembly site itself.
  for(const c of [home,donor,donor]){
   const u=spare.units.shift();u.homeCity=c.id;c.units.push(u);
  }
  s.roads.push([recipient.id,target.id]);
  s.roadSegments[[recipient.id,target.id].sort().join(':')]={distance:110};
  if(kind==='gold')recipient.gold=200;
  else recipient.grain=13000;
  if(kind==='emergency')recipient.hunger=1;
  if(kind==='idle')for(const id of ['person-109','person-110']){
   const unit={...makeOfficer(id,0,0,3),homeCity:home.id};
   s.campaign.idle.push({unit,faction:home.owner,location:home.id,destination:null,remainingDays:0});
   s.campaign.domestic.people=s.campaign.domestic.people.filter(p=>p.id!==id);
  }
  updateVision(s);
  const before=[...home.units],units=new Map(sources.flatMap(c=>c.units).map(u=>[u.id,u]));
  const stock=recipient.grain,copy=kind==='grain'?JSON.parse(serializeCampaign(s)):null;
  planStrategicAI(s);
  validateStrategicAI(s);
  if(copy){
   planStrategicAI(copy);
   checks.deterministic=serializeCampaign(copy)===serializeCampaign(s);
  }
  const p=activeConcentration(s,home.owner);
  assert.ok(p?.full&&p.staging===home.id&&p.target===target.id&&p.officerIds.length,kind);
  const moving=s.campaign.idle.filter(o=>o.faction===home.owner&&o.destination);
  const incoming=moving.filter(o=>p.officerIds.includes(o.unit.id));
  assert.equal(incoming.length,p.officerIds.length);
  assert.ok(incoming.every(o=>o.unit.troops&&o.destination===home.id&&o.journey?.route.length&&!o.journey.blocked));
  assert.equal(incoming.some(o=>o.transferOrigin===recipient.id),kind!=='different');
  const power=local=>Math.ceil(strategicPower(s,cityForce(home,{units:[...local,...p.intendedIds.map(id=>units.get(id))]})));
  assert.equal(power(before),p.requirements[0].defensePower);
  assert.equal(recipient.grain,stock);
  assert.equal(s.campaign.ai.cities[recipient.id].defenseNeed,0);
  if(kind!=='emergency'){
   const {daysSupply}=cityBudget(s,recipient,{includeWork:false});
   assert.ok(!recipient.hunger&&(daysSupply===null||daysSupply>=ECONOMY_RULES.budget.criticalFoodDays));
  }
  const outgoing=moving.filter(o=>o.transferOrigin===home.id&&o.destination===recipient.id);
  const queued=s.campaign.domestic.orders.filter(q=>q.kind==='transfer'&&q.cityId===home.id&&q.target===recipient.id);
  const kept=before.every(u=>home.units.some(v=>v.id===u.id&&!v.mission)&&!queued.some(q=>q.officerIds.includes(u.id)));
  return {kept:kept&&power(home.units)>=p.requirements[0].defensePower,
   deliveredByIdle:outgoing.some(o=>!o.unit.troops&&o.cargo?.grain>0),
   rescue:moving.some(o=>o.destination===recipient.id&&o.cargo?.grain>0)};
 }
 checks.noReverseGrainEscort=trial('grain').kept;
 checks.noReverseGoldEscort=trial('gold').kept;
 checks.keepLocalForceForOtherDepot=trial('different').kept;
 const idle=trial('idle');
 checks.idleCanCarryWhileAssembling=idle.kept&&idle.deliveredByIdle;
 checks.emergencyFoodStillMoves=trial('emergency').rescue;
 return checks;
}
