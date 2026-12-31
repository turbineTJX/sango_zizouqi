import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign} from '../strategic-campaign.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const port='4378',out='outputs/field-posts';
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:port,SANGO_ART:'off'},stdio:'pipe',windowsHide:true});
let browser,page;
const errors=[],fixture=newCampaign(81,'guandu-200');
try{
 await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);server.once('exit',code=>reject(Error('server '+code)));});
 await mkdir(out,{recursive:true});
 browser=await chromium.launch({channel:'msedge',headless:true});
 page=await browser.newPage({viewport:{width:1440,height:1000},serviceWorkers:'block'});
 page.setDefaultTimeout(10000);
 page.on('pageerror',e=>errors.push(e.message));
 await addSaveFixture(page, (save, seedSave)=>{if(!localStorage.getItem('city-command-fixture')){seedSave('sango-sovereign-v2',save);localStorage.setItem('city-command-fixture','1');}},serializeCampaign(fixture));
 await page.goto(`http://127.0.0.1:${port}/#strategy`);
 await page.locator('.national-world').waitFor();
 const saved=()=>page.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
 const before=await saved(),menu=page.locator('.city-command-menu');
 const select=async(id='xuchang')=>{if(!await page.locator('#national-city-search').isVisible())await page.locator('.map-search>summary').click();await page.locator('#national-city-search').selectOption(id);await menu.waitFor({state:'visible'});};
 const command=label=>menu.getByRole('button',{name:label,exact:true});
 const close=()=>page.locator('.modal-header [data-action="close"],.scouting-screen>header [data-action="close"]').click();
 for(const [width,height] of [[1280,720],[1920,1080]]){
  await page.setViewportSize({width,height});
  await select('atlas-linshi');
  await page.evaluate(()=>document.fonts.ready);
  assert.deepEqual(await menu.locator('nav button').allTextContents(),['军事','人事','详情']);
  assert.doesNotMatch(await menu.innerText(),/城防|太守|委任/);
  const rect=await menu.boundingBox();
  assert.ok(rect.x>=0&&rect.y>=0&&rect.x+rect.width<=width&&rect.y+rect.height<=height);
  console.log(width,height,rect);
  await page.screenshot({path:out+'/'+width+'.png',animations:'disabled'});
  await command('人事').click();
  await command('调任运输').click();
  await close();
  await select('atlas-linshi');
  await command('军事').click();
  await command('编制').click();
  await page.locator('.modal:visible').waitFor();
  await page.screenshot({path:out+'/'+width+'-draft.png',animations:'disabled'});
  await close();
  assert.equal(await saved(),before);
 }
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server.kill();}
