import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker as Thread} from 'node:worker_threads';
import {CampaignRunner} from '../campaign-runner.mjs';
import {newCampaign,beginExecution,advanceCampaignDay,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {updateCityBudgetAlerts} from '../city-budget.mjs';
import {recordOfficerActivities} from '../officer-activity.mjs';

class FakeWorker {
 messages=[];terminated=false;
 postMessage(data){this.messages.push(structuredClone(data));}
 terminate(){this.terminated=true;}
 reply(data){this.onmessage({data});}
}
test('preloading the campaign engine never starts a turn or prevents a retry',async()=>{
 const workers=[],runner=new CampaignRunner({createWorker:()=>{const w=new FakeWorker();workers.push(w);return w;}});
 runner.preload();runner.preload();
 assert.equal(runner.busy,false);assert.equal(workers.length,1);
 assert.ok(workers[0].messages.every(message=>!message.state&&!message.operation));
 workers[0].onerror({message:'cold load failed'});
 const p=runner.run({day:1},'begin'),id=workers[1].messages.at(-1).id;
 workers[1].reply({id,state:{day:1,phase:'executing'}});
 assert.equal((await p).state.phase,'executing');runner.destroy();
});
test('cancellation discards late results and permits a fresh calculation without mutating the input',async()=>{
 const workers=[],runner=new CampaignRunner({createWorker:()=>{const w=new FakeWorker();workers.push(w);return w;}}),state={day:1};
 const old=runner.run(state);assert.equal(runner.busy,true);assert.throws(()=>runner.run(state),/already running/);
 runner.cancel();assert.equal(await old,null);assert.equal(workers[0].terminated,true);
 const fresh=runner.run(state),id=workers[1].messages.at(-1).id;
 workers[0].reply({id:id-1,state:{day:999}});workers[0].onerror({message:'late failure'});assert.equal(runner.busy,true);
 workers[1].reply({id,state:{day:2},result:{dayEnded:true}});assert.equal((await fresh).state.day,2);
 assert.deepEqual(state,{day:1});runner.destroy();assert.equal(workers[1].terminated,true);
});
test('worker failures reject without a partial world and the next request can retry',async()=>{
 const workers=[],runner=new CampaignRunner({createWorker:()=>{const w=new FakeWorker();workers.push(w);return w;}});
 const attempt=runner.run({day:1});workers[0].onerror({message:'failed',preventDefault(){}});await assert.rejects(attempt,/failed/);
 assert.equal(runner.busy,false);assert.ok(workers[0].terminated);
 const retry=runner.run({day:1}),id=workers[1].messages.at(-1).id;workers[1].reply({id,error:'engine failure'});await assert.rejects(retry,/engine failure/);runner.destroy();
});
test('pausing after receiving a daily snapshot still cancels the pending paint',async t=>{
 const previous=globalThis.requestAnimationFrame,workers=[];
 let paint;
 globalThis.requestAnimationFrame=callback=>{paint=callback;};
 const runner=new CampaignRunner({createWorker:()=>{const w=new FakeWorker();workers.push(w);return w;}});
 t.after(()=>{runner.destroy();if(previous)globalThis.requestAnimationFrame=previous;else delete globalThis.requestAnimationFrame;});
 const pending=runner.run({day:1});
 workers[0].reply({id:workers[0].messages.at(-1).id,state:{day:2},saveRaw:'{"day":2}'});
 assert.ok(runner.busy);runner.cancel();assert.equal(await pending,null);
 const next=runner.run({day:1});
 paint();await new Promise(resolve=>setTimeout(resolve,5));
 assert.ok(runner.busy);
 workers[1].reply({id:workers[1].messages.at(-1).id,state:{day:2}});
 assert.equal((await next).state.day,2);
});
function threadedRunner(t){
 const url=new URL('../campaign-worker.mjs',import.meta.url).href;
 const createWorker=()=>{
  const w=new Thread(`const {parentPort}=require('node:worker_threads');globalThis.self={postMessage:data=>parentPort.postMessage(data)};import(${JSON.stringify(url)}).then(()=>parentPort.on('message',data=>self.onmessage({data})));`,{eval:true});
  w.on('message',data=>w.onmessage?.({data}));w.on('error',error=>w.onerror?.({message:error.message}));return w;
 };
 const runner=new CampaignRunner({createWorker});t.after(()=>runner.destroy());
 return runner;
}
test('a preloaded worker prepares the same opening and first day saves as the foreground',async t=>{
 const runner=threadedRunner(t);runner.preload();
 const direct=newCampaign(81,'guandu-200','cao',{allAI:true});
 let start=structuredClone(direct);
 for(const operation of ['begin','day']){
  const before=serializeCampaign(start);
  const pending=runner.request({state:start,operation,prepareSave:true});
  const expected=operation==='begin'?beginExecution(direct):advanceCampaignDay(direct);
  updateCityBudgetAlerts(direct);recordOfficerActivities(direct);
  const {state,result,saveRaw}=await pending;
  assert.deepEqual(result,expected);assert.equal(serializeCampaign(start),before);
  assert.equal(saveRaw,serializeCampaign(direct));assert.equal(saveRaw,serializeCampaign(state));
  start=validateCampaign(JSON.parse(saveRaw));
 }
 const rejected=await runner.request({state:start,operation:'begin',prepareSave:true});
 assert.ok(rejected.result);assert.equal(rejected.saveRaw,undefined);
});
test('background natural all-AI days and saved continuations match the common engine byte for byte',async t=>{
 const runner=threadedRunner(t);
 let direct=newCampaign(81,'guandu-200','cao',{allAI:true}),background=structuredClone(direct);
 for(let i=0;i<12;i++){
  const before=serializeCampaign(background),result=await runner.run(background);
  assert.equal(serializeCampaign(background),before,'only a completed result can replace the caller world');
  const expected=advanceCampaignDay(direct);assert.deepEqual(result.result,expected);
  background=result.state;assert.equal(serializeCampaign(background),serializeCampaign(direct));
  if(i===1||i===9){background=validateCampaign(JSON.parse(serializeCampaign(background)));direct=validateCampaign(JSON.parse(serializeCampaign(direct)));}
 }
 assert.equal(background.campaign.day,13);assert.ok(background.campaign.ai.decisions.length);
});
