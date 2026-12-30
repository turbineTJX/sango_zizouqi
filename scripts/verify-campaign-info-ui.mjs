import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {newCampaign,serializeCampaign} from '../strategic-campaign.mjs';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({channel:'msedge',headless:true}),page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));
const action=name=>page.locator((name.startsWith('campaign-info-')?'#overlay-root ':'')+`[data-action="${name}"]`),out='outputs/campaign-info-ui';await mkdir(out,{recursive:true});
try{
 await addSaveFixture(page,(raw,seed)=>{
  localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
  seed('sango-sovereign-v2',raw);
 },serializeCampaign(newCampaign(203,'guandu-200')));
 await page.goto((process.env.GAME_URL||'http://127.0.0.1:4173')+'/#strategy');
 await page.locator('.national-world').waitFor();
 const before=await page.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
 await action('campaign-info').click();await page.locator('[data-action="info-menu-list"][data-kind="city"]').click();
 for(const type of ['city','army','unit','officer','faction']){await page.locator(`[data-action="campaign-info-tab"][data-kind="${type}"]`).click();if(await action('campaign-info-detail').count()){await action('campaign-info-detail').first().click();assert.ok(await page.locator('[data-info-section="overview"]').count());assert.equal(await page.locator('[data-info-section="status"]').count(),type==='faction'?0:1);await action('campaign-info-back').click();}}
 await page.locator('[data-action="campaign-info-tab"][data-kind="city"]').click();await page.locator('#campaign-info-query').fill('许昌');
 await page.locator('.info-directory tbody tr:only-child [data-id="xuchang"]').click();
 await page.screenshot({path:out+'/city-desktop.png',fullPage:false,animations:'disabled'});
 await page.locator('.info-tabs [data-page="驻军"]').click();
 await page.locator('[data-info-section="units"] button').first().click();await page.locator('[data-info-section="overview"] [data-kind="officer"]').click();
 await page.screenshot({path:out+'/officer-desktop.png',fullPage:false,animations:'disabled'});
 await action('campaign-info-back').click();await action('campaign-info-back').click();await action('campaign-info-back').click();assert.equal(await page.locator('#campaign-info-query').inputValue(),'许昌');
 await page.setViewportSize({width:390,height:844});await action('campaign-info-detail').click();await page.screenshot({path:out+'/city-mobile.png',fullPage:false,animations:'disabled'});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.equal(await page.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),before);assert.deepEqual(errors,[]);
 await writeFile(out+'/result.json',JSON.stringify({passed:true,errors},null,2));console.log('Information panels: desktop, mobile, navigation, search and read-only checks passed');
}finally{await browser.close();}
