import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

export async function exercise({source,save}){
 const load=f=>import(pathToFileURL(join(source,f)));
 const {validateCampaign,advanceCampaignDay,serializeCampaign}=await load('strategic-campaign.mjs');
 const {planStrategicAI}=await load('strategic-ai.mjs');
 const {planningFront}=await load('tests/helpers/strategic-planning.mjs');
 const {updateVision}=await load('strategic-vision.mjs');
 const s=validateCampaign(JSON.parse(await readFile(save,'utf8')));
 const p=s.campaign.ai.plans.find(p=>p.faction==='sunquan'&&p.phase==='attack'&&p.target==='town-11');
 assert.ok(p);
 const army=s.armies.find(a=>a.faction===p.faction&&a.target===p.target&&!a.disbanded);
 assert.ok(army?.travel&&army.supply>0&&!army.hunger);
 const {requiredAdvantage,reinforcementPower}=p.military;
 advanceCampaignDay(s);
 const q=s.campaign.ai.plans.find(a=>a.id===p.id),m=q.military;
 const checks={
  continuesMarginalAssault:q.phase==='attack'&&s.armies.some(a=>a.id===army.id&&!a.disbanded&&a.target===p.target&&a.supply>0),
  realShortfall:m.attackPower<m.defensePower*requiredAdvantage&&m.attackPower>m.defensePower*(requiredAdvantage-.03),
  noCompounding:m.requiredAdvantage===requiredAdvantage&&m.reinforcementPower===reinforcementPower&&m.recovery.feasible,
  savedStateValid:!!validateCampaign(JSON.parse(serializeCampaign(s)))
 };
 const {s:front,target}=planningFront();
 planStrategicAI(front);
 const attack=front.campaign.ai.plans.find(p=>p.faction==='yuan');
 assert.equal(attack.phase,'attack');
 target.units.forEach(u=>u.troops=100000);
 front.campaign.day=11;front.turn=2;updateVision(front);planStrategicAI(front);
 checks.realThreatCancels=attack.phase==='cancelled'&&/优势/.test(attack.reason);
 return checks;
}
