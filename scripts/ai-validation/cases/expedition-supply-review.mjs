import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {brotliDecompressSync} from 'node:zlib';

const objective='atlas-xunyang',depot='town-27',armyId='a728';
const army=s=>s.armies.find(a=>a.id===armyId);
const plan=s=>s.campaign.ai.plans.find(p=>p.id===112);
const city=(s,id)=>s.cities.find(c=>c.id===id);
const men=units=>units.reduce((sum,u)=>sum+u.troops,0);
const advances=s=>plan(s)?.phase==='attack'&&army(s)?.target===objective&&army(s)?.travel?.to===objective;
const withdraws=s=>army(s)?.task==='回城补给'&&army(s)?.target===depot&&army(s)?.travel?.to==='town-74';

export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file)));
 const game=await load('strategic-campaign.mjs');
 const {planStrategicAI,strategicArrivalDays}=await load('strategic-ai.mjs');
 const {cityIntelligence,intelligenceWorld}=await load('strategic-vision.mjs');
 const {forecastArmySupply}=await load('city-logistics.mjs');
 const origin=JSON.parse(await readFile(save,'utf8'));
 const bytes=await readFile(new URL('./fixtures/redcliffs-xunyang-reviews.json.br',import.meta.url));
 const snapshots=JSON.parse(brotliDecompressSync(bytes));
 const fresh=day=>game.validateCampaign(structuredClone(snapshots[day]));
 const early=fresh(2791),late=fresh(2801),checks={};
 const ids=army(early).units.map(u=>u.id);
 for(const [s,days,stock,firstShort] of [[early,14,8210,37],[late,4,5980,27]]){
  const a=army(s),p=plan(s),intel=cityIntelligence(s,objective,a.faction);
  assert.equal(s.seed,origin.seed);assert.equal(s.campaign.scenarioId,origin.campaign.scenarioId);
  assert.ok(advances(s));assert.equal(a.supply,stock);assert.equal(a.supplyIn,360);
  assert.equal(men(a.units),58300);assert.equal(ids.length,7);assert.deepEqual(p.officerIds,ids);
  assert.ok(p.tasks.find(t=>t.kind==='assault').refs.includes('army:'+armyId));
  assert.equal(intel.visible,true);assert.equal(intel.day,s.campaign.day);
  assert.equal(strategicArrivalDays(intelligenceWorld(s,a.faction),a,objective),days);
  assert.equal(forecastArmySupply(s,{days:45,funded:true}).armies.find(row=>row.army.id===armyId).firstShortDay,firstShort);
 }
 planStrategicAI(early);
 checks.approvedApproachStillFunded=advances(early);
 const progress=army(late).travel.progress;
 game.advanceCampaignDay(late);
 checks.nearObjectiveRetainsApprovedAssault=advances(late);
 checks.marchesWithActualRoster=advances(late)&&army(late).travel.progress>progress&&
  men(army(late).units)===58300&&JSON.stringify(army(late).units.map(u=>u.id))===JSON.stringify(ids);
 const loaded=game.validateCampaign(JSON.parse(game.serializeCampaign(late)));
 game.advanceCampaignDay(late);game.advanceCampaignDay(loaded);
 checks.normalSaveContinuation=game.serializeCampaign(late)===game.serializeCampaign(loaded);

 // The alternative histories change only the named facts before the review.
 // No branch assumes that a city will be undefended or promises a conquest.
 const review=(day,edit)=>{const s=fresh(day);edit(s,army(s),plan(s));planStrategicAI(s);return s;};
 const guarded=review(2801,s=>{
  const governor=city(s,objective).units.find(u=>u.id===city(s,objective).governor);
  assert.equal(governor.troops,6700);
  const duty=s.campaign.domestic.assignments.find(q=>q.action?.id===governor.mission.actionId);
  assert.equal(duty.officerId,governor.id);
  duty.action=null;delete governor.mission;
 });
 checks.attainableDefendedObjectiveRetainsOrder=advances(guarded);
 const defended=review(2791,s=>{
  const garrison=city(s,objective),donor=city(s,'town-28');
  assert.equal(garrison.owner,donor.owner);
  const reinforcement=donor.units.filter(u=>!u.mission&&u.id!==donor.governor);
  assert.ok(men(reinforcement)>65000);
  donor.units=donor.units.filter(u=>!reinforcement.includes(u));
  garrison.units.push(...reinforcement);
  assert.equal(cityIntelligence(s,objective,army(s).faction).visible,true);
 });
 checks.visibleReinforcementsEndAttack=plan(defended)?.phase==='cancelled'&&withdraws(defended);
 const emptyStores=review(2791,s=>{city(s,objective).grain=0;});
 checks.lossOfOccupationSupplyUsesLastReturnWindow=plan(emptyStores)?.phase==='cancelled'&&withdraws(emptyStores);
 const critical=review(2801,(s,a)=>{a.supply=0;a.hunger=1;});
 checks.enemyStoresCannotFeedHungryColumn=plan(critical)?.phase==='cancelled'&&withdraws(critical);
 const shortApproach=review(2791,(s,a)=>{
  // Still fed and above the emergency threshold. The actually observed road
  // carries 360 per day, insufficient to bridge 14 days at 583 with this load.
  a.supply=3*583;
  assert.ok(a.supply+14*360<14*583);assert.equal(city(s,objective).grain,60000);
 });
 checks.enemyStocksCannotFundUnfinishedApproach=plan(shortApproach)?.phase==='cancelled'&&withdraws(shortApproach);
 const unmatched=review(2801,(s,a,p)=>{p.phase='cancelled';p.reserves={};});
 checks.armyWithoutApprovedAttackStillReturns=withdraws(unmatched);
 const unseen=review(2791,(s,a)=>{
  const enemyDepot=city(s,'town-28'),report=cityIntelligence(s,enemyDepot.id,a.faction);
  assert.equal(report.visible,false);assert.ok(enemyDepot.grain>0);
  const old=JSON.stringify(report.data);
  enemyDepot.grain=0;
  assert.equal(JSON.stringify(cityIntelligence(s,enemyDepot.id,a.faction).data),old);
 });
 const decision=s=>[plan(s)?.phase,army(s)?.task,army(s)?.target,army(s)?.route,army(s)?.travel];
 checks.hiddenEnemyStocksDoNotChangeOrder=JSON.stringify(decision(unseen))===JSON.stringify(decision(early));
 return checks;
}
