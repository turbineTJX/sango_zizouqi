import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {newCampaign,serializeCampaign} from '../strategic-campaign.mjs';
import {assetFile} from '../asset-workspace.mjs';

const out='outputs/gate-art-review',port='4388',errors=[];
const catalog=JSON.parse(await readFile(assetFile('./assets/manifest.json'),'utf8'));
const metadata=await sharp(assetFile(catalog.town.foundations.gate)).metadata();assert.equal(metadata.hasAlpha,true);
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:port,SANGO_ART:'off'},stdio:'pipe',windowsHide:true});let browser;
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);});
 browser=await chromium.launch({channel:'msedge',headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce',serviceWorkers:'block'});
 page.on('pageerror',e=>errors.push(e.message));
 await addSaveFixture(page, (raw, seedSave)=>{seedSave('sango-sovereign-v2',raw);localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));},serializeCampaign(newCampaign(81,'guandu-200')));
 await page.goto(`http://127.0.0.1:${port}/#strategy`);
 const gates=await (await page.waitForFunction(expected=>{
  const nodes=[...document.querySelectorAll('.national-world .town-foundation[data-town-space="gate"]')];
  return nodes.length&&nodes.every(node=>{
   const href=node.getAttribute('href');
   const source=href?.startsWith('#')?document.getElementById(href.slice(1))?.getAttribute('href'):href;
   return source===expected;
  })&&nodes.length;
 },catalog.town.foundations.gate)).jsonValue();
 const saved=await page.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
 await page.locator('.map-search>summary').click();await page.locator('#national-city-search').selectOption('town-46');
 await page.keyboard.press('Escape');await page.mouse.move(2,2);
 const main=page.locator('.national-world');
 const clip=await main.locator('[data-junction="town-46"]').evaluate(el=>{
  const p=new DOMPoint(0,0).matrixTransform(el.getScreenCTM());
  return {x:Math.max(0,Math.min(innerWidth-480,p.x-240)),y:Math.max(0,Math.min(innerHeight-320,p.y-160)),width:480,height:320};
 });
 await page.screenshot({path:`${out}/after-context.png`,clip});
 await page.screenshot({path:`${out}/after-map.png`});
 await main.focus();for(let i=0;i<7;i++)await page.keyboard.press('+');
 await page.screenshot({path:`${out}/after-close.png`});
 await page.locator('[data-map-view="national"]').click();
 assert.equal(await main.getAttribute('data-distant-blend'),'1');
 assert.equal(await main.locator('.map-city-model').evaluateAll(nodes=>nodes.filter(n=>getComputedStyle(n).display!=='none').length),0);
 const gate=main.locator('[data-junction="town-46"] [data-map-overview-glyph="gate"]');
 await gate.locator('.overview-site-hit').click();
 const menu=page.locator('.map-object-menu[data-map-object-id="town-46"]');
 await menu.waitFor();assert.match(await menu.locator('h3').innerText(),/函谷关/);
 assert.equal(await page.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),saved);
 assert.deepEqual(errors,[]);await writeFile(out+'/result.json',JSON.stringify({passed:true,gates,alpha:true,checks:['current gate in actual terrain','national icon opens the real pass','viewing preserves the save'],errors},null,2));
 console.log(`PASS: ${gates} transparent gate foundations, national pass icon click and read-only zoom.`);
}finally{await browser?.close();server.kill();}
