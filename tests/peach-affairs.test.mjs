import assert from 'node:assert/strict';
import test from 'node:test';
import {once} from 'node:events';
import {Worker} from 'node:worker_threads';
import {createPeachAffairs} from '../peach-affairs.mjs';
import {CAMPAIGN_TIME} from '../campaign-calendar.mjs';
import {ACTIONS,DIRECTIONS} from '../domestic-designs.mjs';
import {RESOURCE_KEYS} from '../harvest-summary.mjs';
import {BUILTIN_SCENARIOS,FACTIONS} from '../national-scenarios.mjs';
import {currentOfficerLibrary} from '../officer-catalog.mjs';

test('all three priorities assign the brothers and settle one real turn without extra decisions',()=>{
 const plans=new Set();
 for(const key of ['commerce','agriculture','military']){
  const lesson=createPeachAffairs(),start=lesson.select(key);
  assert.equal(start.city,'平原');
  assert.equal(start.day,1);
  assert.equal(start.priority,key);
  assert.equal(start.priorityLabel,DIRECTIONS[key]);
  assert.equal(start.appointed,false);
  assert.deepEqual(start.people,[]);
  const plan=lesson.appoint();
  assert.equal(plan.appointed,true);
  assert.equal(plan.advanced,false);
  assert.equal(plan.people[0].direction,key);
  assert.deepEqual(plan.people.map(p=>p.name).sort(),['刘备','张飞','关羽'].sort());
  assert.equal(new Set(plan.people.map(p=>p.id)).size,3);
  assert.deepEqual(plan.stocks,start.stocks);
  plans.add(JSON.stringify(plan.people.map(p=>[p.id,p.direction]).sort()));
  const end=lesson.advance();
  assert.equal(end.day,start.day+CAMPAIGN_TIME.daysPerTurn);
  assert.notEqual(end.date,start.date);
  assert.equal(end.advanced,true);
  assert.equal(end.shortage,false);
  for(const p of end.people){
   assert.equal(p.direction,plan.people.find(u=>u.id===p.id).direction);
   assert.equal(p.label,DIRECTIONS[p.direction]);
   assert.ok(Object.values(ACTIONS).some(a=>a.direction===p.direction&&a.name===p.result));
   assert.ok(p.detail.includes(p.name));
  }
  for(const k of RESOURCE_KEYS){
   assert.ok(end.income[k]>0);
   assert.equal(end.net[k],end.stocks[k]-start.stocks[k]);
  }
  assert.equal(end.income.gold-end.people.reduce((n,p)=>n+p.spent,0),end.net.gold);
  if(key==='commerce'){
   assert.equal(end.net.gold,-210);
   assert.equal(end.people.find(p=>p.name==='张飞').reinforced,1400);
  }
  assert.notDeepEqual(end.income,end.net);
  assert.deepEqual(lesson.advance(),end);
  assert.deepEqual(lesson.appoint(),end);
 }
 assert.equal(plans.size,3);
});

test('changing the priority before appointment is reversible and snapshots are independent',()=>{
 const before=currentOfficerLibrary(),scenarios=structuredClone(BUILTIN_SCENARIOS);
 const a=createPeachAffairs(),b=createPeachAffairs(),start=a.snapshot();
 assert.throws(()=>a.select('unknown'));
 assert.throws(()=>a.advance());
 assert.deepEqual(a.snapshot(),start);
 a.select('military');a.select('agriculture');a.select(start.priority);
 assert.deepEqual(a.snapshot(),start);
 const plan=a.appoint();
 plan.people[0].name='';plan.stocks.grain=0;
 assert.throws(()=>a.select('military'));
 assert.deepEqual(b.snapshot(),start);
 assert.deepEqual(a.snapshot(),b.appoint());
 assert.deepEqual(currentOfficerLibrary(),before);
 assert.deepEqual(BUILTIN_SCENARIOS,scenarios);
});

test('a dedicated teaching worker accepts only lesson actions and never returns a save', {timeout:30000},async t=>{
 const url=new URL('../campaign-worker.mjs',import.meta.url).href;
 const factions=Object.keys(FACTIONS);
 const worker=new Worker(`const {parentPort}=require('node:worker_threads');
  globalThis.self={postMessage:data=>parentPort.postMessage(data)};
  import(${JSON.stringify(url)}).then(()=>parentPort.on('message',data=>self.onmessage({data}))); `,{eval:true});
 t.after(()=>worker.terminate());
 const send=async(action,key)=>{
  const reply=once(worker,'message');
  worker.postMessage({action,key});
  const [result]=await reply;
  assert.ok(!('state' in result||'saveRaw' in result||'campaign' in result));
  return result;
 };
 worker.postMessage({runtimeData:undefined});
 const start=await send('snapshot');
 assert.equal(start.day,1);
 assert.ok((await send('constructor')).error);
 assert.ok((await send('advance')).error);
 assert.deepEqual(await send('snapshot'),start);
 assert.equal((await send('select','agriculture')).priority,'agriculture');
 assert.equal((await send('appoint')).appointed,true);
 const end=await send('advance');
 assert.equal(end.advanced,true);
 assert.deepEqual(await send('snapshot'),end);
 assert.deepEqual(Object.keys(FACTIONS),factions);
});
