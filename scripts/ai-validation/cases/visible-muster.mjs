import assert from 'node:assert/strict';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

export async function exercise({source}){
 const load=file=>import(pathToFileURL(join(source,file)));
 const {planningFront}=await load('tests/helpers/strategic-planning.mjs');
 const {makeOfficer}=await load('engine.mjs');
 const {gateDurability}=await load('building-durability.mjs');
 const {troopCapacity}=await load('troop-capacity.mjs');
 const {siegeDefensePlan}=await load('siege-defense.mjs');
 const {estimatedEmergencyDefense}=await load('strategic-opposition.mjs');
 const {offensiveFacts}=await load('strategic-ai.mjs');
 const {initializeVision,cityVisible}=await load('strategic-vision.mjs');
 const {beginExecution,advanceCampaignDay,activeBattles,prepareAutoSiegeDefense,chooseEncounter,serializeCampaign}=await load('strategic-campaign.mjs');

 function front(){
  const {s,home,target}=planningFront();
  target.units=['cao','dun','chu','liao','jin'].map((id,i)=>({...makeOfficer(id,1000,i,3),homeCity:target.id}));
  Object.assign(home,{grain:50000,gold:15000,manpower:30000});
  Object.assign(target,{gold:10000,manpower:18000});
  gateDurability(target).hp=12000;
  initializeVision(s);
  return {s,home,target};
 }
 const checks={};
 const {s,home,target}=front(),snapshot=serializeCampaign(s);
 const forecast=()=>offensiveFacts(s,{faction:home.owner,staging:home,target,groups:[{c:home,units:home.units.slice(0,5),days:0}],assaultDays:1,siegeDays:2}).facts.opposition;
 const defense=siegeDefensePlan(s,target.id);
 assert.equal(defense.men,17500);
 checks.countsVisibleRefills=forecast().emergencyMen===defense.men;
 checks.readOnly=serializeCampaign(s)===snapshot;

 // The last sighting stays identical while the unseen roster and budget change.
 target.x=500;
 assert.equal(cityVisible(s,target.id,home.owner),false);
 const remembered=forecast();
 target.units=[];target.gold=target.manpower=0;
 s.campaign.idle.push({faction:target.owner,location:target.id,unit:makeOfficer('person-72',0,0,3)});
 assert.deepEqual(forecast(),remembered);
 checks.usesDatedReport=remembered.emergencyMen===defense.men;

 function estimate(edit){
  const {s,target}=front();
  edit(target);
  const actual=siegeDefensePlan(s,target.id).men;
  return {actual,estimated:estimatedEmergencyDefense(target).men};
 }
 // Compare against real paid muster. Homogeneous prices remove any
 // dependence on how the attacker ranks unfamiliar defenders.
 const horses=estimate(c=>{c.gold=2000;for(const u of c.units)u.type='cavalry';});
 const wounded=estimate(c=>{for(const u of c.units)u.wounded=troopCapacity(u)-u.troops-1300;});
 const reserved=estimate(c=>{c.domestic.reserved=12000;});
 checks.paysCavalryPrice=horses.actual>4500&&horses.estimated===horses.actual;
 checks.respectsWoundedSlots=wounded.actual===6500&&wounded.estimated===wounded.actual;
 checks.respectsReservedMen=reserved.actual===6000&&reserved.estimated===reserved.actual;
 checks.keepsSingleUnitPrior=estimate(c=>{c.units=[];}).estimated===4500;
 checks.noFreeMuster=estimate(c=>{c.gold=0;}).estimated===0&&estimate(c=>{c.manpower=0;}).estimated===0;

 // The attack is a real AI decision. Only the defender's reserve changes.
 // When the attack launches, the player uses automatic formation and combat.
 function fight(reserve){
  const {s,home,target}=front();
  target.manpower=reserve;
  assert.equal(beginExecution(s),null);
  const army=s.armies.find(a=>a.faction===home.owner&&a.target===target.id);
  if(!army)return null;
  advanceCampaignDay(s);
  const battle=activeBattles(s).find(b=>b.kind==='siege'&&b.armyIds.includes(army.id));
  assert.equal(battle?.cityId,target.id);
  const world=reserve?prepareAutoSiegeDefense(s,battle.id).state:s;
  assert.equal(chooseEncounter(world,battle.id,false),null);
  for(let i=0;i<10&&activeBattles(world).length;i++)advanceCampaignDay(world);
  const report=world.campaign.battles.find(b=>b.id===battle.id).report;
  assert.ok(report);
  return report.stats[report.winner]?.faction===home.owner;
 }
 checks.avoidsMusterTrap=fight(18000)!==false;
 checks.takesUnfundedCity=fight(0)===true;
 return checks;
}
