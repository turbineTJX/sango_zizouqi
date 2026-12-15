import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

// Compare the natural first review against a recorded opening. Then isolate
// one returning envoy and the difference between a shortage and a full store.
export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file)));
 const {newCampaign,advanceCampaignDay,serializeCampaign,validateCampaign}=await load('strategic-campaign.mjs');
 const {lordCity,assignDiplomat,diplomaticAIPlan,planDiplomaticAI,setDiplomaticGoal,diplomaticCandidates}=await load('diplomacy.mjs');
 const {diplomaticPair}=await load('diplomacy-relations.mjs');
 const recorded=validateCampaign(JSON.parse(await readFile(save,'utf8')));
 assert.equal(recorded.campaign.scenarioId,'coalition-190');
 assert.equal(recorded.campaign.day,11);
 const gifts=s=>s.campaign.diplomacy.proposals.filter(p=>p.goal==='friendship'&&p.createdDay===1);
 assert.ok(gifts(recorded).length>1);
 const fresh=()=>newCampaign(281,'coalition-190','cao',{allAI:true});
 const s=fresh();advanceCampaignDay(s);
 const player=newCampaign(281,'coalition-190','cao');
 assert.equal(setDiplomaticGoal(player,'friendship','force-18'),null);
 const manual=diplomaticAIPlan(player,'cao').find(row=>row.direction==='friendship');
 assert.ok(manual);
 assert.ok(assignDiplomat(player,manual.officerId,'friendship',{choice:'now'}).applied);
 const assignment=player.campaign.diplomacy.assignments.find(a=>a.faction==='cao');
 const incumbent=fresh(),f='force-18';
 assert.ok(assignDiplomat(incumbent,'person-556','friendship',{faction:f,scheduled:true}).applied);
 planDiplomaticAI(incumbent);
 const need=fresh(),seat=lordCity(need,f),d=need.campaign.diplomacy;
 const pair=diplomaticPair(f,'cao');
 d.wars[pair].active=false;
 d.relations[pair]=25;
 seat.grain=1250;
 const before=serializeCampaign(need),top=diplomaticAIPlan(need,f)[0];
 const readOnly=serializeCampaign(need)===before;
 d.relations[pair]=35;
 const ready=diplomaticAIPlan(need,f)[0];
 return {
  noOpeningGiveaway:gifts(s).length===0,
  noFundingOffensiveTarget:gifts(s).every(p=>s.campaign.ai.factions[p.factions[0]].strategy.goal?.targetFaction!==p.factions[1]),
  noIdleEnvoyFallback:!gifts(incumbent).some(p=>p.factions[0]===f),
  deliberateGiftRemainsAvailable:diplomaticCandidates(player,assignment).some(c=>c.goal==='friendship'&&c.other==='force-18'),
  preparePurchase:top?.goal==='friendship'&&top.target==='cao'&&top.reason.includes('粮'),
  buyOnceUnlocked:ready?.goal==='buyGrain'&&ready.target==='cao',
  readOnly,roundTrip:serializeCampaign(validateCampaign(JSON.parse(serializeCampaign(s))))===serializeCampaign(s)
 };
}
