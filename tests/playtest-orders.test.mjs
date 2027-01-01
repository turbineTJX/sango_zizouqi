import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign,beginExecution,advanceCampaignDay,advanceCampaignStep} from '../strategic-campaign.mjs';
import {launchExpedition,holdCampaignArmy,orderCampaignArmy} from '../campaign-armies.mjs';
import {requestStrategicOrder} from '../strategic-orders.mjs';
import {knownBanditCamps} from '../bandit-state.mjs';
import {openCouncil,conveneCouncil,adoptCouncil,answerCouncil} from '../council-plan.mjs';
import {harvestStocks} from '../harvest-summary.mjs';
import {marchSummary} from '../campaign-info-status.mjs';

const restore=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
function advance(s,days){
 for(let i=0;i<days;i++){
  if(s.campaign.phase==='planning')assert.equal(beginExecution(s),null);
  const before=s.campaign.day;
  advanceCampaignDay(s);
  assert.equal(s.campaign.day,before+1);
 }
}
function firstTurn(){
 const s=newCampaign(521200,'guandu-200','force-2'),start=harvestStocks(s);
 const h=conveneCouncil(s,openCouncil(s));
 adoptCouncil(s,answerCouncil(s,h,'all'));
 const approved=harvestStocks(s);
 advance(s,10);
 const receipt=s.campaign.activity.nodes.find(n=>n.phase==='harvest'&&n.faction==='force-2').result;
 assert.deepEqual(receipt.opening,start);
 assert.equal(receipt.turnNet.gold,harvestStocks(s).gold-start.gold);
 assert.equal(receipt.net.gold,harvestStocks(s).gold-approved.gold);
 // 府不再因缺金要求调运。核对开会前、批准后与旬末三笔账，避免漏计议事时的支出。
 assert.equal(approved.gold-start.gold,-50);
 assert.equal(receipt.turnNet.gold-receipt.net.gold,-50);
 assert.equal(receipt.recurring.gold,1544);
 assert.equal(receipt.turnNet.gold,1544-2375);
 return serializeCampaign(s);
}
let day11;
function raid(name){
 day11??=firstTurn();
 const s=validateCampaign(JSON.parse(day11)),city=s.cities.find(c=>c.name==='任城');
 const camp=knownBanditCamps(s).find(c=>c.name===name+'贼寨'),ids=city.units.map(u=>u.id);
 const q={kind:'expedition',cityId:city.id,officerIds:ids,leader:ids[0],advisor:ids[1],target:camp.nodeId,banditTarget:camp.id,policy:'auto'};
 return {s,q,camp};
}
test('任城守军从本府出击，读档后不会被自动并回城中',()=>{
 const {s,q,camp}=raid('任城');
 assert.equal(q.cityId,q.target);
 assert.equal(launchExpedition(s,q),null);
 const next=restore(s);
 assert.equal(beginExecution(next),null);
 advanceCampaignStep(next);
 assert.ok(next.campaign.battles.some(b=>b.banditCampId===camp.id));
 restore(next);
});
test('任城经小沛讨伐夏丘，只攻原寨，城主与驻军不变',()=>{
 const {s,q,camp}=raid('夏丘'),owner=s.cities.find(c=>c.id===q.target).owner;
 assert.equal(launchExpedition(s,{...q,banditTarget:'invalid'}),'请选择已探明的贼寨');
 requestStrategicOrder(s,q,'now');
 const a=s.armies.find(a=>a.banditTarget===camp.id);
 assert.ok(a);
 advance(s,10);
 assert.match(marchSummary(s,a),/讨伐夏丘贼寨.*途经小沛.*19 天/);
 const next=restore(s);
 advance(next,18);
 const town=next.cities.find(c=>c.id===q.target),units=town.units.map(u=>u.id);
 advanceCampaignDay(next);
 assert.equal(next.campaign.day,39);
 assert.equal(town.owner,owner);
 assert.deepEqual(town.units.map(u=>u.id),units);
 assert.ok(next.campaign.battles.some(r=>r.banditCampId===camp.id));
 restore(next);
});
test('驻守或改令取消原寨目标，错误的目标不能读取',()=>{
 const {s,q}=raid('夏丘');
 assert.equal(launchExpedition(s,q),null);
 const a=s.armies.at(-1);
 const invalid=JSON.parse(serializeCampaign(s));
 invalid.armies.at(-1).banditTarget='missing';
 assert.throws(()=>validateCampaign(invalid),/讨伐/);
 const second=restore(s);
 assert.equal(holdCampaignArmy(s,a.id),null);
 assert.equal(a.banditTarget,undefined);
 const destination=second.cities.find(c=>c.name==='小沛');
 assert.equal(orderCampaignArmy(second,a.id,destination.id),null);
 assert.equal(second.armies.at(-1).banditTarget,undefined);
});
test('军令锁定原寨，执行前寨已消失时不改攻新寨或据点',()=>{
 const {s,q,camp}=raid('任城');
 assert.equal(launchExpedition(s,q),null);
 const old=s.campaign.bandits.camps.find(c=>c.id===camp.id);
 // Simulate the camp changing hands between publication and execution.
 assert.equal(beginExecution(s),null);
 old.engaged=true;
 old.clearedDay=s.campaign.day;
 s.campaign.bandits.camps.push({...old,id:'another',clearedDay:null});
 advanceCampaignStep(s);
 assert.ok(!s.campaign.battles.some(r=>r.cityId===q.target));
 assert.ok(!s.armies.some(a=>a.banditTarget===camp.id));
 assert.equal(s.cities.find(c=>c.id===q.cityId).owner,'force-2');
});
test('普通调兵不主动攻打同地的贼寨',()=>{
 const {s,camp}=raid('任城'),from=s.cities.find(c=>c.name==='小沛'),city=s.cities.find(c=>c.id===camp.nodeId);
 const officer=from.units.find(u=>!u.mission&&!u.scouting&&u.troops>0).id;
 const q={kind:'expedition',cityId:from.id,officerIds:[officer],leader:officer,advisor:officer,target:city.id,policy:'auto'};
 assert.ok(requestStrategicOrder(s,q,'now').applied);
 const id=s.armies.at(-1).id;
 advance(s,18);
 assert.ok(!s.campaign.battles.some(r=>r.banditCampId===camp.id&&r.armyIds.includes(id)));
 assert.ok(s.cities.find(c=>c.id===city.id).units.some(u=>u.id===officer)||s.armies.find(a=>a.id===id)?.location===city.id);
});

test('合肥金城汤池分列自身吸收和替友贡献，战报与中途读档一致',async()=>{
 const {generateBattle}=await import('../battle-generator.mjs');
 const {historicalBattleDraft}=await import('../historical-battle-library.mjs');
 const {deployUnit,lockDeployment,stepBattle,issueCommand,settleBattle,validateSave}=await import('../engine.mjs');
 const {battleReportMarkup}=await import('../battle-report-view.mjs');
 const s=generateBattle(historicalBattleDraft('hefei')),b=s.battle;
 assert.equal(deployUnit(b,'person-70',2,3),null);
 lockDeployment(b);
 while(b.tick<50)stepBattle(b);
 assert.equal(issueCommand(b,'fortify',{x:3,y:5}),null);
 while(b.tick<57)stepBattle(b);
 const resumed=validateSave(structuredClone(s));
 while(!resumed.battle.result)stepBattle(resumed.battle);
 const r=settleBattle(resumed);
 assert.deepEqual(r.shieldReceipts.map(x=>[x.name,x.granted,x.absorbed]),[['张辽',3953,77],['李典',3514,702],['乐进',3514,36]]);
 assert.equal(r.growth.find(x=>x.name==='李典').contribution.protection,113);
 assert.match(battleReportMarkup(r),/815 \/ 10,981[\s\S]*10,166/);
 validateSave(structuredClone(resumed));
 r.shieldReceipts[0].absorbed=9999;
 assert.throws(()=>validateSave(resumed),/护盾/);
});
