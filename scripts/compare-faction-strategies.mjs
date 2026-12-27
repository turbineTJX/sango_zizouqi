// Rotate controllers, never armies. Every ruler plays every policy exactly
// once with the same opening. Read-only telemetry stays outside the game.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {writeFile,mkdir} from 'node:fs/promises';
import {dirname} from 'node:path';
import {parseArgs} from 'node:util';
import {isMainThread,Worker,parentPort,workerData} from 'node:worker_threads';
import {newCampaign,advanceCampaignDay,validateCampaign,serializeCampaign} from '../strategic-campaign.mjs';
import {nationalScenario,NATIONAL_FACTIONS} from '../national-scenarios.mjs';
import {setFactionStrategies} from '../strategic-ai.mjs';
import {FACTION_STRATEGIES} from '../ai-policy/faction-methods.mjs';

const ids=Object.keys(FACTION_STRATEGIES);
function simulate({scenario,seed,days,rotation}){
 const spec=nationalScenario(scenario);
 const s=newCampaign(seed,scenario,spec.factions[0],{allAI:true});
 const opening=createHash('sha256').update(serializeCampaign(s)).digest('hex');
 const choices=Object.fromEntries(spec.factions.map((f,i)=>[f,ids[(i+rotation)%ids.length]]));
 setFactionStrategies(s,choices);
 const {campaign:c}=s;
 assert.ok(c.allAI&&c.vision&&c.domestic.incidents.enabled);
 const rows=Object.fromEntries(spec.factions.map(f=>[f,{
  faction:f,name:NATIONAL_FACTIONS[f].name,strategy:choices[f],scouts:0,attacks:0,withdrawals:0,
  firstAttack:null,battles:0,neutral:0,conquests:0,lost:0,hungryDays:0
 }]));
 const owners=new Map(s.cities.map(t=>[t.id,t.owner]));
 const scouts=new Set(),attacks=new Set(),withdrawals=new Set(),battles=new Set();
 for(let i=0;i<days&&!s.finished;i++){
  const day=c.day;
  advanceCampaignDay(s);
  assert.equal(c.day,day+1,'观战没有推进到次日');
  for(const t of c.scouting.tasks)if(!scouts.has(t.id)){
   scouts.add(t.id);rows[t.faction].scouts++;
  }
  for(const p of c.ai.plans){
   const row=rows[p.faction];
   if(p.phase==='attack'&&!attacks.has(p.id)){
    attacks.add(p.id);row.attacks++;row.firstAttack??=day;
   }
   if(p.phase==='cancelled'&&attacks.has(p.id)&&!withdrawals.has(p.id)){
    withdrawals.add(p.id);row.withdrawals++;
   }
  }
  for(const b of c.battles)if(!battles.has(b.id)){
   battles.add(b.id);
   const sides=b.battle.sides.map(x=>x.faction);
   if(sides.every(f=>rows[f]))for(const f of sides)rows[f].battles++;
  }
  const hungry=new Set();
  for(const t of s.cities){
   if(t.hunger&&rows[t.owner])hungry.add(t.owner);
   const from=owners.get(t.id);
   if(from===t.owner)continue;
   if(rows[from])rows[from].lost++;
   if(rows[t.owner])rows[t.owner][from==='neutral'?'neutral':'conquests']++;
   owners.set(t.id,t.owner);
  }
  for(const a of s.armies)if(!a.disbanded&&a.hunger&&rows[a.faction])hungry.add(a.faction);
  for(const f of hungry)rows[f].hungryDays++;
 }
 const restored=validateCampaign(JSON.parse(serializeCampaign(s)));
 for(const [f,id] of Object.entries(choices))assert.equal(restored.campaign.ai.factions[f].approach,id);
 return {rotation,opening,day:c.day,rows:Object.values(rows)};
}

function match(options){
 const worker=new Worker(new URL(import.meta.url),{workerData:options});
 return new Promise((resolve,reject)=>{
  worker.once('message',resolve);
  worker.once('error',reject);
  worker.once('exit',code=>{if(code)reject(Error('轮换中断 '+code));});
 });
}
if(!isMainThread)parentPort.postMessage(simulate(workerData));
else{
 const {values}=parseArgs({options:{scenario:{type:'string',default:'guandu-200'},days:{type:'string',default:'120'},seed:{type:'string',default:'521200'},out:{type:'string'}}});
 const {scenario,out}=values,days=Number(values.days),seed=Number(values.seed);
 assert.ok(nationalScenario(scenario)?.factions.length>1,'剧本无效');
 assert.ok(Number.isSafeInteger(days)&&days>0&&Number.isSafeInteger(seed)&&seed>=0&&seed<=0xffffffff,'天数或种子无效');
 const matches=await Promise.all(ids.map((_,rotation)=>match({scenario,days,seed,rotation})));
 assert.equal(new Set(matches.map(m=>m.opening)).size,1,'同一种子开局不一致');
 const results=matches.flatMap(m=>m.rows);
 const totals=ids.map(id=>{
  const rows=results.filter(r=>r.strategy===id);
  assert.deepEqual(rows.map(r=>r.faction).sort(),[...nationalScenario(scenario).factions].sort());
  const sum=k=>rows.reduce((n,r)=>n+r[k],0);
  return {打法:FACTION_STRATEGIES[id].name,势力数:rows.length,侦察:sum('scouts'),出击:sum('attacks'),中止:sum('withdrawals'),
   参战:sum('battles'),取中立:sum('neutral'),夺敌据点:sum('conquests'),失守:sum('lost'),缺粮势力日:sum('hungryDays')};
 });
 console.log(nationalScenario(scenario).name,'种子',seed,'每局最多',days,'天，四局轮换');
 console.table(totals);
 if(out){
  await mkdir(dirname(out),{recursive:true});
  await writeFile(out,JSON.stringify({scenario,seed,days,totals,matches},null,2)+'\n');
 }
}
