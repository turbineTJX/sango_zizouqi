import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import {newCampaign,serializeCampaign,validateCampaign,beginExecution,advanceCampaignDay} from '../strategic-campaign.mjs';
import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {mapResourcesReady} from './map-camera-ui-helpers.mjs';

const port='4393',server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:port,SANGO_ART:'off'},windowsHide:true,stdio:'pipe'});
const raw=serializeCampaign(newCampaign(81,'guandu-200','cao',{allAI:true}));
let browser;
try{
 await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);});
 browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
 const errors=[];
 for(const fail of [false,true]){
  const page=await browser.newPage({viewport:{width:1440,height:960},serviceWorkers:'block'});
  page.on('pageerror',e=>errors.push(e.message));
  await addSaveFixture(page,(text,seed)=>{
   seed('sango-sovereign-v2',text);
   localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
  },raw);
  await page.goto('http://127.0.0.1:'+port+'/#strategy');await page.waitForFunction(mapResourcesReady);
  const saved=()=>page.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
  const play=page.locator('.turn-seal');
  // Only the map clock and acknowledgment timing are controlled. Use the
  // real worker, database transaction and pause control for both cases.
  await page.evaluate(async fail=>{
   const {MAP_DAY_MS}=await import('/strategic-page.mjs');
   const p=window.probe={now:performance.now(),interval:MAP_DAY_MS,days:0,seen:false,fail};
   const svg=document.querySelector('.national-world'),post=Worker.prototype.postMessage;
   performance.now=()=>p.now;
   Worker.prototype.postMessage=function(data,...rest){
    if(data.operation==='begin')p.now+=MAP_DAY_MS-1;
    if(data.operation==='day'){
     p.days++;p.startedAfterSave=!!p.released;p.startedAfterPaint=p.seen;
    }
    return post.call(this,data,...rest);
   };
   const tx=IDBTransaction.prototype,complete=Object.getOwnPropertyDescriptor(tx,'oncomplete');
   Object.defineProperty(tx,'oncomplete',{...complete,set(fn){
    if(this.mode!=='readwrite'||p.intercepted)return complete.set.call(this,fn);
    p.intercepted=true;
    if(fail){queueMicrotask(()=>this.abort());return complete.set.call(this,fn);}
    return complete.set.call(this,event=>{
     p.release=()=>{p.released=true;fn.call(this,event);};
     requestAnimationFrame(()=>{p.seen=document.querySelector('.world-turn')?.getAttribute('aria-busy')==='false';p.retained=svg===document.querySelector('.national-world');});
    });
   }});
  },fail);
  await play.click();
  if(fail){
   await page.getByText(/本机存档写入失败/).first().waitFor({timeout:90000});
   assert.equal((await play.innerText()).trim(),'进行');
   await page.evaluate(()=>{probe.now+=probe.interval*2;});await page.waitForTimeout(180);
   assert.equal(await saved(),raw);assert.equal(await page.evaluate(()=>probe.days),0);
  }else{
   await page.waitForFunction(()=>probe.release&&probe.seen,undefined,{timeout:90000});
   assert.equal(await page.evaluate(()=>probe.retained),true);
   await page.evaluate(()=>{probe.now+=1;});await page.waitForTimeout(180);
   assert.equal(await page.evaluate(()=>probe.days),0,'still waiting for write confirmation');
   // No more clock changes. Time already spent on the opening counts.
   await page.evaluate(()=>probe.release());
   await page.waitForFunction(()=>probe.days===1&&document.querySelector('.world-turn')?.getAttribute('aria-busy')==='false',undefined,{timeout:15000});
   assert.ok(await page.evaluate(()=>probe.startedAfterSave&&probe.startedAfterPaint));
   const expected=validateCampaign(JSON.parse(raw));beginExecution(expected);advanceCampaignDay(expected);
   assert.equal(await saved(),serializeCampaign(expected));
   await play.click();await page.evaluate(()=>{probe.now+=probe.interval*3;});await play.click();
   await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));
    probe.now+=probe.interval*3;
    delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));
   });
   await page.waitForTimeout(180);assert.equal(await page.evaluate(()=>probe.days),1,'no catch-up after a pause or backgrounding');
  }
  await page.close();
 }
 assert.deepEqual(errors,[]);
 console.log('Passed: first map interval overlaps planning, committed save and paint required, no catch-up, failed write preserves original.');
}finally{await browser?.close();server.kill();}
