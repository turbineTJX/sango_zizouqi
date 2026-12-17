import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {newCampaign,serializeCampaign} from '../strategic-campaign.mjs';

const out='.local/first-abilities/ui',errors=[];
await mkdir(out,{recursive:true});
const port=process.env.SANGO_VERIFY_PORT||'4989';
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:port,SANGO_ART:'off'},stdio:'pipe',windowsHide:true});
let browser;
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',()=>no(Error('server failed')));});
 browser=await chromium.launch({channel:'msedge',headless:true});
 const save=serializeCampaign(newCampaign(203,'guandu-200'));
 for(const [width,height] of [[1280,720],[844,390]]){
  const page=await browser.newPage({viewport:{width,height},serviceWorkers:'block',hasTouch:width===844});
  page.on('pageerror',e=>errors.push(e.message));
  await addSaveFixture(page,(raw,seedSave)=>{
   localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
   seedSave('sango-sovereign-v2',raw);
  },save);
  await page.goto('http://127.0.0.1:'+port+'/#strategy');
  await page.locator('.national-world').waitFor();
  const saved=()=>page.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
  const before=await saved();
  await page.locator('[data-action="campaign-info"]').click();
  await page.locator('[data-action="info-menu-scope"][data-scope="other"]').click();
  for(const [kind,counts] of Object.entries({tactic:[6,6,6,6,6],bond:[5],trait:[5,7,6],stratagem:[10]})){
   await page.locator('[data-action="info-reference"][data-kind="'+kind+'"]').click();
   const view=page.locator('.text-detail-view'),tabs=view.locator('nav button');
   if(kind==='trait')assert.deepEqual(await tabs.allTextContents(),['侦察与用人','治城','统军与转运']);
   if(kind==='tactic')assert.deepEqual(await tabs.allTextContents(),['枪兵','戟兵','骑兵','弓兵','攻城与水战']);
   for(const [i,count] of counts.entries()){
    if(i)await tabs.nth(i).click();
    const rows=view.locator('tbody tr');
    assert.equal(await rows.count(),count);
    const names=await rows.locator('th').allTextContents();
    if(kind==='tactic'&&!i)assert.deepEqual(names,['列阵','突刺','震喝','整队','进军','识破']);
    if(kind==='tactic'&&i===4)assert.equal(names.at(-1),'组装');
    assert.equal(new Set(names).size,count);
    assert.ok((await rows.locator('td').allTextContents()).every(text=>text.trim()&&(kind!=='bond'||text.includes('点'))));
    assert.ok(await view.evaluate(el=>document.documentElement.scrollWidth<=innerWidth+1&&el.scrollWidth<=el.clientWidth+1));
    await page.screenshot({path:out+'/'+width+'-'+kind+'-'+i+'.png'});
    await rows.first().locator('summary').click();
    assert.ok(await rows.first().locator('details[open] p').isVisible());
    await rows.first().locator('summary').click();
    await rows.last().evaluate(el=>el.scrollIntoView({block:'end',behavior:'instant'}));
    assert.ok(await rows.last().evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight+1));
    console.log(width,kind,names.join('、'));
   }
   await page.locator('.modal-footer [data-action="close"]').click();
  }
  assert.deepEqual(await saved(),before);
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server.kill();}
