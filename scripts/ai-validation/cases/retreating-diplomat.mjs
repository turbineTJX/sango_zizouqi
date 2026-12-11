import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {brotliDecompressSync} from 'node:zlib';

export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file)));
 const game=await load('strategic-campaign.mjs');
 const {assignDiplomat}=await load('diplomacy.mjs');
 const {diplomaticAssignment}=await load('diplomacy-relations.mjs');
 const {reconcileDiplomaticOrigins}=await load('ai-policy/diplomatic-handoff.mjs');
 const {projectFactionTasks}=await load('ai-policy/task-ledger.mjs');
 const origin=game.validateCampaign(JSON.parse(await readFile(save,'utf8')));
 // Exact pre-review checkpoint from the nationwide unification run of this seed.
 // The registered short opening independently verifies the scenario and seed.
 const bytes=brotliDecompressSync(await readFile(new URL('./fixtures/jingkou-day1081.json.br',import.meta.url)));
 const fresh=()=>game.validateCampaign(JSON.parse(bytes));
 const id='person-226',armyId='a256',world=fresh(),army=s=>s.armies.find(a=>a.id===armyId);
 assert.equal(world.seed,origin.seed);
 assert.equal(world.campaign.scenarioId,origin.campaign.scenarioId);
 assert.equal(world.campaign.day,1081);
 assert.equal(world.cities.find(c=>c.id==='atlas-jingkou').owner,'sunquan');
 assert.equal(diplomaticAssignment(world,id).homeCity,army(world).location);
 assert.deepEqual(army(world).units.map(u=>u.id),[id]);
 assert.ok(army(world).travel.progress>0);
 const armyBefore=structuredClone(army(world)),funds=world.cities.map(c=>c.gold);
 reconcileDiplomaticOrigins(world);
 const samePerson=t=>t.claims.some(r=>r.resource==='officer:'+id);
 const claims=projectFactionTasks(world).tasks.filter(samePerson);
 const player=fresh();player.campaign.allAI=false;player.campaign.playerFaction='cao';
 reconcileDiplomaticOrigins(player);

 // Mobilisation alone is reversible. Keep the actual defender's waiting
 // appointment through a live home siege and a resident's before mobilisation.
 const {siegeMobilizationFixture}=await load('tests/helpers/siege-mobilization.mjs');
 const {siegeDefensePlan}=await load('siege-defense.mjs');
 const {s,c}=siegeMobilizationFixture(),[guard]=siegeDefensePlan(s,c.id).officerIds;
 assert.ok(assignDiplomat(s,guard,'friendship',{scheduled:true,faction:c.owner}).applied);
 const appointment=structuredClone(diplomaticAssignment(s,guard));
 reconcileDiplomaticOrigins(s);
 assert.deepEqual(diplomaticAssignment(s,guard),appointment);
 game.advanceCampaignStep(s);
 const defender=s.armies.find(a=>a.defense&&a.units.some(u=>u.id===guard));
 assert.ok(defender&&game.armyBattle(s,defender.id));
 reconcileDiplomaticOrigins(s);
 const suspension=projectFactionTasks(s).steps.find(t=>t.kind==='suspended-diplomat'&&t.officerIds.includes(guard));

 const first=fresh(),second=fresh();
 function advance(s){
  try {game.advanceCampaignDay(s);}
  catch(error){if(error.message==='势力任务不相容：resource-conflict:officer:'+id)return false;throw error;}
  return s.campaign.day===1082;
 }
 const passed=advance(first),replayed=advance(second);
 return {
  obsoleteEmbassyClosed:!diplomaticAssignment(world,id),
  retreatIsExclusive:claims.length===1&&claims[0].id==='army:'+armyId,
  playerRetreatAlsoReleased:!diplomaticAssignment(player,id),
  retreatAndGoldPreserved:JSON.stringify(army(world))===JSON.stringify(armyBefore)&&world.cities.every((c,i)=>c.gold===funds[i]),
  liveHomeDefenseKeepsAppointment:!!suspension&&JSON.stringify(diplomaticAssignment(s,guard))===JSON.stringify(appointment),
  nationalReviewContinues:passed&&replayed&&!diplomaticAssignment(first,id)
   &&first.campaign.ai.coordination.turnPlan.day===1081&&game.serializeCampaign(first)===game.serializeCampaign(second),
 };
}
