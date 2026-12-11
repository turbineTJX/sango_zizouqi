import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {brotliDecompressSync} from 'node:zlib';

const target='atlas-xunyang',faction='sunquan',invader='a728';
const knownDonors=['person-565','person-320'];
const city=(s,id=target)=>s.cities.find(c=>c.id===id);
const attackers=s=>s.armies.find(a=>a.id===invader);
const transfers=s=>s.campaign.idle.filter(o=>o.faction===faction&&o.destination===target&&knownDonors.includes(o.unit.id));
const relief=s=>s.campaign.ai.supports.find(p=>p.faction===faction&&p.target===target&&p.kind==='city-relief');
const reliefTransfers=s=>transfers(s).filter(o=>relief(s)?.officerIds.includes(o.unit.id));

export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file)));
 const game=await load('strategic-campaign.mjs');
 const {macroDefenseThreats}=await load('ai-policy/macro-defense.mjs');
 const {siegeDefenseCandidates}=await load('siege-defense.mjs');
 const {planStrategicAI,strategicArrivalDays}=await load('strategic-ai.mjs');
 const {intelligenceWorld}=await load('strategic-vision.mjs');
 const {chosenRoad,roadDistance}=await load('strategic-movement.mjs');
 const {cityPersonnel,residentOfficer}=await load('city-personnel.mjs');
 const {trainingCost}=await load('troop-training.mjs');
 const data=brotliDecompressSync(await readFile(new URL('./fixtures/redcliffs-xunyang-day2781.json.br',import.meta.url)));
 const fresh=()=>game.validateCampaign(JSON.parse(data)),origin=JSON.parse(await readFile(save,'utf8'));
 const w=fresh(),c=city(w),checks={};assert.equal(w.seed,origin.seed);assert.equal(w.campaign.scenarioId,origin.campaign.scenarioId);
 assert.equal(w.campaign.day,2781);assert.equal(c.manpower,30000);assert.equal(c.drafted,0);
 assert.deepEqual(siegeDefenseCandidates(w,target),[]);
 const enemy=macroDefenseThreats(w,c).find(t=>t.army.id===invader).army;
 assert.equal(strategicArrivalDays(intelligenceWorld(w,faction),enemy,target),24);
 const external=w.campaign.idle.find(o=>o.unit.id==='person-467');assert.ok(external.destination&&external.journey.progress>0);
 const initialEquipment=new Map(knownDonors.map(id=>[id,structuredClone(residentOfficer(w,id).unit.equipment)]));
 assert.ok(knownDonors.every(id=>initialEquipment.get(id).siege==='siege'&&residentOfficer(w,id).unit.troops===0));
 game.advanceCampaignDay(w);
 const moved=transfers(w),ids=moved.map(o=>o.unit.id),cargoFree=o=>!o.unit.troops&&!o.unit.wounded&&Object.values(o.cargo||{}).every(n=>n===0);
 checks.sendsTimelyLightOfficerForLocalReserves=moved.length>0&&moved.every(o=>cargoFree(o)&&o.remainingDays<24&&o.journey?.route.at(-1)===target);
 checks.oneCommanderSentForLocalMuster=moved.length===1;
 checks.inboundGuardHasDefensiveAssignment=ids.length>0&&ids.every(id=>relief(w)?.officerIds.includes(id));
 while(w.campaign.day<2791)game.advanceCampaignDay(w);
 const present=cityPersonnel(w,target);
 checks.arrivesBeforeEnemyWithoutInventedSoldiers=ids.length>0&&ids.every(id=>present.some(o=>o.unit.id===id&&!o.unit.troops&&!o.unit.wounded));
 const resumed=game.validateCampaign(JSON.parse(game.serializeCampaign(w)));
 game.advanceCampaignDay(w);game.advanceCampaignDay(resumed);
 checks.reloadedDefenseHasSameState=game.serializeCampaign(w)===game.serializeCampaign(resumed);
 const resident=city(w).units.find(u=>ids.includes(u.id)&&!u.mission&&u.troops>0);
 const receipt=w.campaign.ai.coordination.turnPlan?.actions.find(a=>a.name==='prepareDepartureUnits'&&a.cityId===target&&resident&&a.officerIds.includes(resident.id));
 const paid=key=>-(receipt?.changes.find(row=>row.cityId===target&&row.key===key)?.delta||0);
 checks.mustersFromLocalGoldAndReserves=!!resident&&paid('manpower')===resident.troops&&paid('gold')===trainingCost(resident,resident.troops,city(w))&&city(w).drafted>=resident.troops;
 checks.reformsUnsupportedEquipmentAtDestination=!!resident&&initialEquipment.get(resident.id).siege==='siege'&&resident.equipment.siege===null;
 checks.remainsAssignedAfterLocalMuster=!!resident&&relief(w)?.officerIds.includes(resident.id)===true;

 const branch=edit=>{const s=fresh();edit(s);planStrategicAI(s);return s;};
 const noThreat=branch(s=>{
  const a=attackers(s);Object.assign(a,{location:a.homeCity,travel:null,route:[],target:null,stationary:true,task:'驻守'});
  assert.equal(macroDefenseThreats(s,city(s)).length,0);
 });
 checks.visibleThreatRequiredForEmergencyTransfer=!reliefTransfers(noThreat).length;
 const noReserves=branch(s=>{city(s).manpower=0;});
 const noCash=branch(s=>{city(s).gold=0;});
 checks.needsActualLocalReservesAndMoney=!reliefTransfers(noReserves).length&&!reliefTransfers(noCash).length;
 const occupied=branch(s=>{
  for(const id of knownDonors){
   const o=residentOfficer(s,id),from=city(s,o.location);assert.ok(from.units.includes(o.unit)||s.campaign.idle.includes(o));
   from.governor=id;
  }
 });
 checks.protectsSourceGovernors=!reliefTransfers(occupied).length;
 const sufficient=branch(s=>{
  // Put real, fit units in the threatened city. Fielding the city's own
  // garrison and the loss of a remote donor use no new soldiers or funds.
  for(const from of [city(s,'town-28'),city(s,'atlas-baling')]){
   const sent=from.units.filter(u=>!u.mission&&u.id!==from.governor&&u.troops>0);
   from.units=from.units.filter(u=>!sent.includes(u));city(s).units.push(...sent);
  }
  assert.ok(cityPersonnel(s,target).reduce((n,o)=>n+o.unit.troops,0)>70000);
 });
 checks.adequateRealGarrisonNeedsNoLightDispatch=!reliefTransfers(sufficient).length;
 const unfit=branch(s=>{
  const wounded=residentOfficer(s,knownDonors[0]).unit,armed=residentOfficer(s,knownDonors[1]).unit;
  wounded.wounded=200;armed.troops=1500;
 });
 const unavailable=knownDonors.map(id=>residentOfficer(unfit,id)?.unit||unfit.campaign.idle.find(o=>o.unit.id===id)?.unit||
  unfit.armies.flatMap(a=>a.units).find(u=>u.id===id));
 checks.preservesArmedAndWoundedEquipment=unavailable.every((u,i)=>u?.equipment.siege===initialEquipment.get(knownDonors[i]).siege)&&
  !reliefTransfers(unfit).some(cargoFree);
 function sixDaysToContact(s){
  const a=attackers(s),road=chosenRoad(s,a.location,target);
  a.travel={from:a.location,to:target,progress:roadDistance(s,a.location,target)*.75,road:road.id,terrain:road.terrain};
  assert.equal(strategicArrivalDays(intelligenceWorld(s,faction),a,target),6);
 }
 const tooLate=branch(sixDaysToContact);
 checks.doesNotCountLateEquipmentRefit=!reliefTransfers(tooLate).length;
 const ready=branch(s=>{
  sixDaysToContact(s);
  // With locally supported equipment the common siege event can levy the
  // arrived officer even when the next strategic review would be too late.
  residentOfficer(s,knownDonors[0]).unit.equipment.siege=null;
 });
 checks.immediateMusterCanStillBeatNextReview=reliefTransfers(ready).some(o=>o.unit.id===knownDonors[0]&&o.remainingDays<6);
 return checks;
}
