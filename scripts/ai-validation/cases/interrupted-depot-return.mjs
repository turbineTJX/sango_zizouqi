import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {brotliDecompressSync} from 'node:zlib';

export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file)));
 const game=await load('strategic-campaign.mjs'),{planStrategicAI}=await load('strategic-ai.mjs');
 const {officerCommitments}=await load('ai-policy/faction-coordination.mjs');
 const {intelligenceWorld}=await load('strategic-vision.mjs');
 const origin=JSON.parse(await readFile(save,'utf8'));
 const bytes=brotliDecompressSync(await readFile(new URL('./fixtures/redcliffs-regroup-day2431.json.br',import.meta.url)));
 const fresh=()=>game.validateCampaign(JSON.parse(bytes)),s=fresh();
 assert.equal(s.seed,origin.seed);assert.equal(s.campaign.scenarioId,origin.campaign.scenarioId);assert.equal(s.campaign.day,2431);
 const id='a610',home='town-26',port='town-74',army=w=>w.armies.find(a=>a.id===id),city=w=>w.cities.find(c=>c.id===home);
 const before=army(s),ids=before.units.map(u=>u.id),men=before.units.reduce((n,u)=>n+u.troops,0);
 const battle=w=>w.campaign.battles.find(b=>b.id==='campaign-battle-632'),original=w=>battle(w).armies.find(a=>a.id===id);
 assert.equal(men,40085);assert.equal(before.location,port);assert.equal(before.task,'整队');assert.equal(before.target,null);
 assert.equal(battle(s).endedDay,2352);assert.equal(battle(s).report.winner,1);assert.equal(original(s).task,'回城补给');
 assert.equal(original(s).target,home);assert.ok(ids.every(id=>!officerCommitments(s,id).length));
 assert.deepEqual(game.findCampaignRoute(intelligenceWorld(s,before.faction),port,home,before.faction),['town-73',home]);
 assert.ok(city(s).grain>110000);
 const dispatched=w=>army(w)?.task==='回城补给'&&army(w).target===home;
 const checks={},copy=fresh();
 game.advanceCampaignDay(s);game.advanceCampaignDay(copy);
 checks.nextReviewRestoresInterruptedReturn=dispatched(s)&&army(s).travel?.from===port;
 checks.actualRoadAndPersonnel=checks.nextReviewRestoresInterruptedReturn&&army(s).travel.to==='town-73'
  &&army(s).travel.progress>0&&JSON.stringify(army(s).units.map(u=>u.id))===JSON.stringify(ids);
 checks.saveContinuation=game.serializeCampaign(s)===game.serializeCampaign(copy);
 // Continue through real movement and arrival. The incumbent is still at the
 // port on day 2461 and only then recalls the army for low forecast supplies.
 while(s.campaign.day<2461&&army(s)?.location!==home&&army(s))game.advanceCampaignDay(s);
 const residents=city(s).units.filter(u=>ids.includes(u.id));
 checks.troopsReachOwnDepot=army(s)?.location===home||
  residents.length===ids.length&&residents.reduce((n,u)=>n+u.troops,0)>=men;
 function retained(edit){
  const w=fresh(),a=army(w);edit(w,a,original(w));planStrategicAI(w);
  return !dispatched(w);
 }
 checks.newHoldHasPriority=retained((w,a)=>{a.task='驻守';a.stationary=true;});
 checks.newMarchHasPriority=retained((w,a)=>{
  const view=intelligenceWorld(w,a.faction),to=w.cities.find(c=>c.owner===a.faction&&c.id!==home&&game.findCampaignRoute(view,port,c.id,a.faction));
  assert.ok(to);assert.equal(game.orderCampaignArmy(w,a.id,to.id,'auto',{scheduled:true,faction:a.faction}),null);
 });
 checks.otherBattleOrderDoesNotRecall=retained((w,a,prior)=>{prior.task='增援';});
 checks.supersededBattleRecordIsInert=retained((w,a)=>{a.cooldownDay+=2;});
 checks.lostDestinationDoesNotAuthorizeAnAttack=retained((w,a,prior)=>{prior.target='town-28';prior.route=['town-78','town-28'];assert.notEqual(w.cities.find(c=>c.id===prior.target).owner,a.faction);});
 checks.depotMustHaveSupply=retained(w=>{city(w).grain=0;});
 return checks;
}
