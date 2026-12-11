import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {brotliDecompressSync} from 'node:zlib';

export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file)));
 const {validateCampaign,serializeCampaign,advanceCampaignDay}=await load('strategic-campaign.mjs');
 if(save)assert.equal(validateCampaign(JSON.parse(await readFile(save,'utf8'))).campaign.allAI,true);
 const scenarios=await load('national-scenarios.mjs');
 const {buildLocalCampaignInput}=await load('scripts/ai-validation/local-campaign-cases.mjs');
 const api={...scenarios,...await load('road-network.mjs'),...await load('officer-catalog.mjs')};
 const input=buildLocalCampaignInput(api,'six-cities');
 if(!scenarios.nationalScenario(input.spec.id))scenarios.registerCampaignAuditScenario(input);
 // Recorded from the six-city local scenario. This input is separate from
 // the registered national checkpoint and the two national protection windows.
 const bytes=brotliDecompressSync(await readFile(new URL('./fixtures/xiaopei-day291.json.br',import.meta.url)));
 const fresh=()=>validateCampaign(JSON.parse(bytes));
 const {planDiplomaticAI}=await load('diplomacy.mjs');
 const {siegeDefenseCandidates}=await load('siege-defense.mjs');
 const {observeStrategicThreat}=await load('strategic-ai.mjs');
 const {roadDistance}=await load('strategic-movement.mjs');
 const cityId='town-10',officer='yu';
 const town=s=>s.cities.find(c=>c.id===cityId);
 const troop=s=>town(s).units.find(u=>u.id===officer);
 const mission=s=>s.campaign.diplomacy.proposals.find(p=>p.officerId===officer&&p.createdDay===291);
 const enemy=s=>s.armies.find(a=>a.id==='a26');
 const aid=s=>s.armies.find(a=>a.id==='a27');
 const branch=(edit)=>{const s=fresh();edit(s);planDiplomaticAI(s);return s;};
 const initial=fresh(),copy=fresh();
 assert.equal(initial.campaign.day,291);
 assert.equal(troop(initial).troops,6155);
 assert.equal(observeStrategicThreat(initial,town(initial)).eta,8);
 assert.ok(siegeDefenseCandidates(initial,cityId).some(o=>o.unit.id===officer));
 advanceCampaignDay(initial);advanceCampaignDay(copy);
 const vacant=branch(s=>{s.campaign.diplomacy.assignments=s.campaign.diplomacy.assignments.filter(a=>a.officerId!==officer);});
 const safe=branch(s=>{s.armies=s.armies.filter(a=>a!==enemy(s));});
 const surplus=branch(s=>{for(const u of enemy(s).units)u.troops=100;});
 const unarmed=branch(s=>{troop(s).troops=0;});
 // A real relief army is on the final leg, with ample strength and a
 // strictly earlier arrival than the attacker. Change no enemy orders.
 const timely=branch(s=>{
  const force=aid(s),leg=enemy(s).travel;
  Object.assign(force,{location:leg.from,route:[cityId],travel:{...leg,progress:roadDistance(s,leg.from,cityId)-.1}});
  for(const u of force.units)u.troops=16000;
 });
 return {
  threatenedIncumbentRemainsAvailable:!troop(initial).mission&&!mission(initial)&&siegeDefenseCandidates(initial,cityId).some(o=>o.unit.id===officer),
  vacantPostCannotTakeRequiredDefender:!mission(vacant)&&!troop(vacant).mission,
  safeCityMaySendSameOfficer:!!mission(safe),
  surplusDefenseAllowsDeparture:!!mission(surplus),
  unarmedOfficerMayDepart:!!mission(unarmed),
  reliefArrivingBeforeContactCounts:!!mission(timely),
  deterministicReview:serializeCampaign(initial)===serializeCampaign(copy),
 };
}
