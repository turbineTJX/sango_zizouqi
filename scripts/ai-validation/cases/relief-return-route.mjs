import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

export async function exercise({source,save}){
 const load=f=>import(pathToFileURL(join(source,f)));
 const {validateCampaign,serializeCampaign,advanceCampaignDay}=await load('strategic-campaign.mjs');
 const {intelligenceWorld,cityObservation}=await load('strategic-vision.mjs');
 const {canRallyAt}=await load('army-rally.mjs');
 const {remainingMarchDays}=await load('strategic-movement.mjs');
 const {cityFoodRequirement,citySupplyBudgets}=await load('city-logistics.mjs');
 const {ECONOMY_RULES}=await load('data/design/economy-rules.mjs');
 const bytes=await readFile(save,'utf8'),fresh=()=>validateCampaign(JSON.parse(bytes));
 const army=(s,id)=>s.armies.find(a=>a.id===id);
 const city=(s,id)=>s.cities.find(c=>c.id===id);
 const s=fresh(),copy=fresh(),relief=army(s,'a71');
 assert.equal(s.campaign.scenarioId,'guandu-200');
 assert.equal(s.campaign.day,341);
 assert.equal(relief.target,'atlas-wuchang');
 assert.equal(cityObservation(s,relief.target,relief.faction).owner,'sunce');
 assert.deepEqual(relief.units.map(u=>u.troops),[5700,6000]);
 const forward=city(s,'town-32'),faction=relief.faction,view=intelligenceWorld(s,faction);
 assert.equal(relief.travel.to,forward.id);
 assert.equal(remainingMarchDays(s,relief),13);
 assert.ok(canRallyAt(view,forward.id,faction));
 const days=ECONOMY_RULES.budget.criticalFoodDays;
 assert.ok(forward.grain>=cityFoodRequirement(s,forward,days,{supplies:citySupplyBudgets(s).filter(x=>x.army.id!==relief.id)})+117*days);
 const shape=structuredClone(relief.travel);
 const follow=s=>{advanceCampaignDay(s);return s;};
 follow(s);follow(copy);
 const returning=army(s,'a71'),junction=army(s,'a69'),enemyAhead=army(s,'a70'),nearOrigin=army(s,'a75');
 const empty=fresh();city(empty,'town-32').grain=0;follow(empty);
 return {
  nearingStockedCityContinues:returning?.target==='town-32'&&returning.travel?.from===shape.from
   &&returning.travel.to===shape.to&&returning.travel.progress>shape.progress,
  nearerCityThroughSafeJunction:junction?.target==='town-31'&&junction.travel?.to==='town-82',
  retreatOrderStaysWithdrawal:returning?.task==='回城补给'&&junction?.task==='回城补给',
  formerTargetDoesNotRemainAnOrder:!s.armies.some(a=>a.faction===faction&&a.target==='atlas-wuchang'&&a.task==='增援'),
  lostForwardCityStillReverses:enemyAhead?.target==='atlas-baling'&&enemyAhead.travel?.to==='atlas-baling',
  shorterReversePreserved:nearOrigin?.target==='town-36'&&nearOrigin.travel?.to==='town-36',
  underfundedForwardCitySkipped:army(empty,'a71')?.target!=='town-32',
  deterministicNextDay:serializeCampaign(s)===serializeCampaign(copy),
 };
}
