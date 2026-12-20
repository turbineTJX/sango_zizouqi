import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';

// A controlled mixed garrison, separate from the unmodified campaign sample.
// The ship arrived from another city. Its crew cannot be trained at this depot.
export async function exercise({source,save}){
 const load=f=>import(pathToFileURL(join(source,f)));
 const {validateCampaign}=await load('strategic-campaign.mjs');
 if(save)assert.equal(validateCampaign(JSON.parse(await readFile(save,'utf8'))).campaign.allAI,true);
 const {planningFront}=await load('tests/helpers/strategic-planning.mjs');
 const {manageStrategicEconomy,strategicCityBudget}=await load('strategic-ai.mjs');
 const {canRefill,canTrain}=await load('domestic-state.mjs');
 const {trainingCost}=await load('troop-training.mjs');
 const {troopCapacity}=await load('troop-capacity.mjs');
 const {ECONOMY_RULES}=await load('data/design/economy-rules.mjs');
 const checks={};
 function trial({gold=12000,grain=23000,manpower=24000}={}){
  const {s,home:c}=planningFront();
  s.turn=37;s.campaign.day=361;
  Object.assign(c,{gold,grain,manpower});
  for(const u of c.units)u.troops=1000;
  const [visitor,...locals]=c.units;
  visitor.equipment.ship='mengchong';
  assert.ok(canTrain(c,visitor.type)&&!canRefill(c,visitor));
  assert.ok(locals.length===5&&locals.every(u=>canRefill(c,u)));
  const before=structuredClone(c),budget=strategicCityBudget(s,c);
  manageStrategicEconomy(s);
  return {s,c,before,budget,visitor,locals};
 }
 const {s,c,before,budget,visitor,locals}=trial();
 const added=c.units.reduce((n,u)=>n+u.troops,0)-before.units.reduce((n,u)=>n+u.troops,0);
 const paid=before.units.reduce((n,u)=>n+trainingCost(u,c.units.find(x=>x.id===u.id).troops-u.troops,before),0);
 checks.eligibleGarrisonRefilled=locals.every(u=>u.troops>=Math.min(troopCapacity(u),ECONOMY_RULES.ai.cityTroopTarget));
 checks.foreignEquipmentPreserved=visitor.troops===before.units[0].troops&&c.units.length===before.units.length
  &&before.units.every(u=>c.units.some(x=>x.id===u.id&&x.type===u.type&&isDeepStrictEqual(x.equipment,u.equipment)));
 checks.paidFromLocalReserves=added>0&&added===before.manpower-c.manpower&&added===c.drafted-before.drafted
  &&c.manpower>=0&&c.wounded===before.wounded&&c.units.every(u=>u.troops+u.wounded<=troopCapacity(u));
 checks.realTrainingCost=paid>0&&before.gold-c.gold===paid&&c.gold>=budget.goldNeed&&c.grain===before.grain;
 const after=structuredClone(c);
 manageStrategicEconomy(s);
 checks.sameTurnDoesNotChargeAgain=isDeepStrictEqual(c,after);
 for(const [key,limits] of Object.entries({goldProtected:{gold:500},foodProtected:{grain:300},emptyPoolProtected:{manpower:0}})){
  const {c,before}=trial(limits);
  checks[key]=c.gold===before.gold&&c.grain===before.grain&&c.manpower===before.manpower
   &&c.drafted===before.drafted&&isDeepStrictEqual(c.units,before.units);
 }
 return checks;
}
