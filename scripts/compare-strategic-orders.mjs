// Development diagnostic only. Use the same pre-order save on both sides,
// stop at the real planning boundary, and never advance battles or write saves.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {isDeepStrictEqual,parseArgs} from 'node:util';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {assertPolicyChanges,fingerprint,sha,verifySnapshot} from './ai-validation/storage.mjs';

async function planner(root){
 const load=file=>import(pathToFileURL(join(root,file)));
 const {newCampaign,beginExecution,validateCampaign,serializeCampaign}=await load('strategic-campaign.mjs');
 const {withOfficerLibrary}=await load('officer-catalog.mjs');
 const {isAITurnStart}=await load('ai-turn.mjs');
 return {opening:(scenario,seed)=>serializeCampaign(newCampaign(seed,scenario,undefined,{allAI:true})),
  replay:input=>{
   const s=validateCampaign(JSON.parse(input)),{campaign:c}=s;
   assert.ok(c.allAI&&isAITurnStart(s)&&c.ai.lastPlanDay!==c.day,'需要尚未下令的全 AI 旬初存档');
   const before=serializeCampaign(s),day=c.day;
   const city=new Map(s.cities.map(t=>[t.id,t.name]));
   const scouts=new Set(c.scouting.tasks.map(t=>t.id)),plans=new Map(c.ai.plans.map(p=>[p.id,p.phase]));
   const result=withOfficerLibrary(s.officerLibrary,()=>beginExecution(s));
   assert.equal(result,null);
   assert.ok(c.day===day&&c.phase==='executing'&&c.ai.lastPlanDay===day,'未完成本旬筹划');
   const place=id=>id?{id,name:city.get(id)}:null;
   const orders={};
   for(const [faction,policy] of Object.entries(c.ai.factions)){
    const {goal,critical}=policy.strategy;
    orders[faction]={
     critical,goal:goal&&{kind:goal.kind,status:goal.status,from:place(goal.staging),to:place(goal.targetCity)},
     scouting:c.scouting.tasks.filter(t=>t.faction===faction&&!scouts.has(t.id))
      .map(t=>({from:place(t.homeCity),to:place(t.targetCity),days:t.plannedDays,paid:t.paidGold})),
     plans:c.ai.plans.filter(p=>p.faction===faction&&plans.get(p.id)!==p.phase)
      .map(p=>({previous:plans.get(p.id)??null,phase:p.phase,from:place(p.staging),to:place(p.target)}))
    };
   }
   return {input:sha(before),day,scenario:c.scenarioId,orders};
  }};
}

export async function replayOrders(root,input){
 return (await planner(root)).replay(input);
}

export async function compareOrders({baseline,candidate,save,scenario,seed,all=false}){
 assert.ok(baseline&&candidate,'传入 --baseline 和 --candidate 两个源码目录');
 assert.ok(save?!scenario&&seed===undefined:!!scenario,'传入 --save 或 --scenario，可为新局指定 --seed');
 const a=await fingerprint(baseline),b=await fingerprint(candidate);
 const files=assertPolicyChanges(a,b);
 const left=await planner(baseline);
 let input;
 if(save)input=await readFile(save,'utf8');
 else{
  const n=Number(seed??417);
  assert.ok(Number.isSafeInteger(n)&&n>=0&&n<=0xffffffff,'种子须为无符号 32 位整数');
  input=left.opening(scenario,n);
 }
 const x=left.replay(input),y=await replayOrders(candidate,input);
 assert.equal(x.input,y.input,'两版读档后局面不同，不能配对');
 await verifySnapshot({...a,root:baseline});
 await verifySnapshot({...b,root:candidate});
 const factions=[...new Set([...Object.keys(x.orders),...Object.keys(y.orders)])];
 const changes=factions.filter(f=>!isDeepStrictEqual(x.orders[f],y.orders[f]));
 return {scenario:x.scenario,day:x.day,input:x.input,baseline:a.hash,candidate:b.hash,files,
  factions:factions.length,changes,orders:Object.fromEntries((all?factions:changes).map(f=>
   [f,{baseline:x.orders[f],candidate:y.orders[f]}]))};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const options=Object.fromEntries(['baseline','candidate','save','scenario','seed'].map(key=>[key,{type:'string'}]));
 const {values}=parseArgs({options:{...options,all:{type:'boolean'}}});
 console.log(JSON.stringify(await compareOrders(values),null,2));
}
