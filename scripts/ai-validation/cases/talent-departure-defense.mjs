import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {brotliDecompressSync} from 'node:zlib';

export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file)));
 const game=await load('strategic-campaign.mjs');
 const {continueDomesticWork,assignmentFor}=await load('domestic.mjs');
 const {siegeDefenseCandidates,siegeDefensePlan}=await load('siege-defense.mjs');
 const {macroDefenseThreats}=await load('ai-policy/macro-defense.mjs');
 const {necessaryEnvoyDefender}=await load('ai-policy/envoy-city-defense.mjs');
 const {requestFactionOrder}=await load('strategic-orders.mjs');
 const {dispatchScout}=await load('scouting.mjs');
 const {intelligenceWorld}=await load('strategic-vision.mjs');
 const {strategicArrivalDays}=await load('strategic-ai.mjs');
 const origin=game.validateCampaign(JSON.parse(await readFile(save,'utf8')));
 const fixture=brotliDecompressSync(await readFile(new URL('./fixtures/xunyang-talent-day2799.json.br',import.meta.url)));
 const fresh=()=>game.validateCampaign(JSON.parse(fixture));
 const cityId='atlas-xunyang',officer='person-51',targetId='person-411',faction='sunquan';
 const city=s=>s.cities.find(c=>c.id===cityId),unit=s=>city(s).units.find(u=>u.id===officer);
 const assignment=s=>assignmentFor(s,officer);
 const sent=s=>assignment(s)?.action?.targetId===targetId&&unit(s)?.mission?.targetCity==='town-27';
 const canDefend=s=>siegeDefenseCandidates(s,cityId).some(o=>o.unit.id===officer);
 const addReplacement=(s,arrived)=>{
  const donor=s.cities.find(c=>c.name==='江夏'),u=donor.units.find(u=>u.name==='大乔');
  assert.ok(u&&!u.mission&&!u.scouting);
  donor.units=donor.units.filter(x=>x!==u);
  donor.manpower+=u.troops;u.troops=0;
  s.campaign.idle.push({unit:u,faction,location:arrived?cityId:donor.id,destination:arrived?null:cityId,remainingDays:arrived?0:12});
  return u.id;
 };
 const quiet=s=>{s.armies=s.armies.filter(a=>a.id!=='a728');};
 const s=fresh(),c=city(s);
 assert.equal(origin.campaign.scenarioId,s.campaign.scenarioId);assert.equal(origin.seed,s.seed);
 assert.equal(s.campaign.day,2799);assert.equal(c.manpower,30000);assert.equal(unit(s).troops,6700);
 assert.equal(assignment(s).routineDay,2799);assert.equal(unit(s).mission,undefined);
 assert.deepEqual(siegeDefenseCandidates(s,cityId).map(o=>o.unit.id),[officer]);
 const threat=macroDefenseThreats(s,c).find(row=>row.army.id==='a728');
 assert.equal(strategicArrivalDays(intelligenceWorld(s,faction),threat.army,cityId),6);
 assert.ok(s.armies.some(a=>a.faction===faction&&a.target===cityId&&a.travel));
 const before=c.gold;
 continueDomesticWork(s);
 const checked=assignment(s);
 const firstDecision=game.serializeCampaign(s);
 continueDomesticWork(s);
 const checks={
  soleReadyGarrisonStaysForContact:canDefend(s)&&!unit(s).mission,
  blockedVisitCostsNothingAndIsExplained:!checked.action&&checked.routineDay===0&&c.gold===before&&/守|接防/.test(checked.waiting),
  noSecondTryDuringRoutine:game.serializeCampaign(s)===firstDecision,
 };
 const loaded=fresh();
 continueDomesticWork(loaded);
 checks.saveReplays=game.serializeCampaign(loaded)===firstDecision;

 // An incoming person cannot lead troops until their real arrival. Compare the
 // same unformed officer on the road and after reaching an adequately funded city.
 const transit=fresh();quiet(transit);const onRoad=addReplacement(transit,false);
 assert.ok(!siegeDefenseCandidates(transit,cityId).some(o=>o.unit.id===onRoad));
 continueDomesticWork(transit);
 checks.incomingOfficerCannotReplaceLastDefender=canDefend(transit)&&!unit(transit).mission;
 const resident=fresh();quiet(resident);const present=addReplacement(resident,true);
 assert.ok(siegeDefensePlan(resident,cityId).officerIds.includes(present));
 continueDomesticWork(resident);
 checks.actualResidentMayTakeOver=sent(resident)&&siegeDefensePlan(resident,cityId).officerIds.includes(present);

 const stationed=fresh();
 const relief=stationed.armies.find(a=>a.id==='a731');
 Object.assign(relief,{location:cityId,travel:null,route:[],target:null,task:'驻守'});
 assert.ok(relief.units.some(u=>u.troops>0));
 // Verify that active military protection already inside a quiet city also counts.
 quiet(stationed);continueDomesticWork(stationed);
 checks.stationedArmyMayCover=sent(stationed);

 const local=fresh(),target=local.campaign.domestic.people.find(p=>p.id===targetId);
 target.cityId=cityId;local.campaign.talent.knowledge[faction][targetId].lastKnownCityId=cityId;
 continueDomesticWork(local);
 checks.localHiringStillWorks=assignment(local)?.action?.targetId===targetId&&!unit(local).mission&&canDefend(local);
 const player=fresh();player.campaign.allAI=false;player.campaign.playerFaction=faction;
 continueDomesticWork(player);
 checks.playerKeepsControl=sent(player);
 const empty=fresh();city(empty).manpower=0;unit(empty).troops=0;
 continueDomesticWork(empty);checks.noFictitiousGuardWithoutSoldiers=sent(empty);
 // The real paid mission in this branch still belongs to its original worker.
 const paid=structuredClone(player);paid.campaign.allAI=true;
 const cost=city(paid).gold,ongoing=structuredClone(assignment(paid).action),itinerary=structuredClone(unit(paid).mission);
 continueDomesticWork(paid);
 checks.paidMissionKeepsItsItinerary=city(paid).gold===cost&&JSON.stringify(assignment(paid).action)===JSON.stringify(ongoing)
  &&JSON.stringify(unit(paid).mission)===JSON.stringify(itinerary);
 // A front-line reserve still needs a real resident to lead it. Removing the
 // governor appointment and prepared soldiers isolates that case from the old
 // "governor may not transfer" and armed-unit staffing protections.
 const reserveOfficer=()=>{
  const world=fresh();quiet(world);city(world).governor=null;unit(world).troops=0;
  world.campaign.domestic.assignments=world.campaign.domestic.assignments.filter(a=>a.officerId!==officer);
  assert.ok(siegeDefensePlan(world,cityId).officerIds.includes(officer));
  return world;
 };
 const send=(world,cargo)=>requestFactionOrder(world,faction,{kind:'transfer',cityId,officerIds:[officer],target:'atlas-wuchang',cargo},'now');
 const transfer=reserveOfficer(),err=send(transfer,{}).error;
 checks.transferCannotEmptyReserveGarrison=!!err&&canDefend(transfer);
 const convoy=reserveOfficer(),stock=city(convoy).grain;
 const transport=send(convoy,{grain:100});
 checks.transportCannotEmptyReserveGarrison=!!transport.error&&city(convoy).grain===stock&&canDefend(convoy);
 const covered=reserveOfficer();addReplacement(covered,true);
 checks.coveredTransferStillWorks=send(covered,{grain:100}).applied===true;
 const envoy=reserveOfficer();
 checks.frontlineEnvoyNeedsARealReplacement=necessaryEnvoyDefender(envoy,city(envoy),officer,new Map());
 addReplacement(envoy,true);
 checks.coveredFrontlineMaySendEnvoy=!necessaryEnvoyDefender(envoy,city(envoy),officer,new Map());
 const scout=reserveOfficer(),startGold=city(scout).gold;
 const scoutResult=dispatchScout(scout,cityId,officer,'town-27',{faction,scheduled:true});
 checks.scoutingCannotOccupyOnlyMusterOfficer=!!scoutResult&&city(scout).gold===startGold&&canDefend(scout);
 const armedScout=reserveOfficer();unit(armedScout).troops=6700;
 checks.preparedScoutOperatorStaysInCity=!dispatchScout(armedScout,cityId,officer,'town-27',{faction,scheduled:true})&&unit(armedScout).troops===6700&&!unit(armedScout).mission;
 return checks;
}
