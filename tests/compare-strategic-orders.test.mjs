import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {newCampaign,beginExecution,serializeCampaign} from '../strategic-campaign.mjs';
import {replayOrders,compareOrders} from '../scripts/compare-strategic-orders.mjs';
import {sha} from '../scripts/ai-validation/storage.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const opening=()=>newCampaign(417,'guandu-200','cao',{allAI:true});

test('同一份旬初存档只复演实际筹划，侦察付费和在筹备的主攻分开记录',async()=>{
 const s=opening(),input=serializeCampaign(s);
 const result=await replayOrders(root,input);
 assert.equal(result.input,sha(input));
 assert.equal(result.day,1);
 assert.equal(serializeCampaign(s),input);
 assert.equal(beginExecution(s),null);
 assert.equal(s.campaign.day,result.day);
 const tasks=s.campaign.scouting.tasks.filter(t=>t.faction==='cao');
 assert.ok(tasks.length);
 assert.deepEqual(result.orders.cao.scouting.map(t=>[t.from.id,t.to.id,t.days,t.paid]),
  tasks.map(t=>[t.homeCity,t.targetCity,t.plannedDays,t.paidGold]));
 for(const [faction,orders] of Object.entries(result.orders)){
  const goal=s.campaign.ai.factions[faction].strategy.goal;
  assert.equal(orders.goal?.to?.id,goal?.targetCity??undefined);
  assert.deepEqual(orders.plans.map(p=>p.to.id),s.campaign.ai.plans.filter(p=>p.faction===faction).map(p=>p.target));
 }
 await assert.rejects(replayOrders(root,serializeCampaign(s)),/旬初存档/);
});

test('拒绝玩家存档及混用不同的开局输入',async()=>{
 const player=serializeCampaign(newCampaign(417,'guandu-200','cao'));
 await assert.rejects(replayOrders(root,player),/旬初存档/);
 await assert.rejects(compareOrders({baseline:root,candidate:root,scenario:'guandu-200',save:'other'}),/--save/);
});
