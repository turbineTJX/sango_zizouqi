import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {newCampaign,serializeCampaign} from '../strategic-campaign.mjs';
import {addSaveFixture} from './save-fixture-ui-helpers.mjs';

const out='work/command-polish/controls',port=4496,origin='http://127.0.0.1:'+port;
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)},windowsHide:true,stdio:'pipe'});
let browser,page;
const errors=[];
const shot=name=>page.screenshot({path:out+'/'+name+'.png',animations:'disabled'});
const active=()=>page.evaluate(()=>document.activeElement.dataset.action);
const press=key=>page.keyboard.press(key);
const targeted=selector=>page.locator(selector);
const enter=async(options={},url='')=>{
 page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block',...options});
 page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.stack));
 await addSaveFixture(page,(save,seed)=>{
  localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
  seed('sango-sovereign-v2',save);
 },serializeCampaign(newCampaign(203,'guandu-200')));
 await page.goto(origin+url);await page.evaluate(()=>document.fonts.ready);
};
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',c=>no(Error('server '+c)));});
 browser=await chromium.launch({channel:'msedge',headless:true});
 await enter();
 await targeted('.main-menu').waitFor();
 await press('ArrowDown');assert.equal(await active(),'strategy');
 await press('ArrowDown');assert.equal(await active(),'campaign-lobby');
 await press('End');assert.equal(await active(),'exit-game');
 await press('ArrowDown');assert.equal(await active(),'strategy');
 const settings=targeted('.mode-lobby [data-action=settings]');
 await settings.hover();await targeted('.command-caption').waitFor();
 assert.equal(await targeted('.command-caption').textContent(),'设置');
 await shot('lobby');
 await settings.click();
 await targeted('.audio-settings').waitFor();
 await targeted('.command-caption').waitFor({state:'hidden'});
 await targeted('.settings-actions [data-action=load]').focus();await press('ArrowLeft');
 assert.equal(await active(),'import','skip disabled save without executing import');
 const volume=targeted('[data-audio-volume=music]'),current=Number(await volume.inputValue());
 await volume.press('ArrowRight');assert.equal(Number(await volume.inputValue()),current+1);
 assert.equal(await volume.evaluate(el=>el.style.getPropertyValue('--slider-fill')),current+1+'%');
 await press('Escape');assert.equal(await active(),'settings');
 await page.close();

 await enter({reducedMotion:'reduce'},'/#strategy');
 await page.waitForFunction(()=>{
  const map=document.querySelector('.national-world');
  return map?.dataset.mapGPUReady==='true'&&map.dataset.mapSpritePending==='0'&&map.dataset.mapCameraMoving!=='true';
 },null,{timeout:40000});
 const saved=()=>page.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
 const before=await saved();
 await targeted('.world-commands button').first().focus();await press('ArrowDown');assert.equal(await active(),'council-open');
 assert.equal(await targeted('.modal').count(),0);
 await targeted('.world-toolbar [data-action=journal]').hover();await targeted('.command-caption').waitFor();await shot('map');
 const officer=targeted('[data-action=faction-directory][data-kind=officer]');
 await officer.click();
 const tabs=targeted('.directory-tabs button');
 await tabs.first().focus();await press('ArrowRight');
 assert.equal(await tabs.nth(1).getAttribute('aria-pressed'),'true');
 assert.ok(await tabs.nth(1).evaluate(el=>el===document.activeElement));
 await press('Escape');assert.equal(await active(),'faction-directory');
 await targeted('.map-search summary').click();await targeted('#national-city-search').selectOption('xuchang');
 const military=targeted('[data-action=map-city-commands][data-group=military]');
 await military.hover();await shot('city');
 await military.click();await targeted('.city-command-grid [data-task=draft]').click();
 const slider=targeted('.troop-slider input[type=range]').first();
 const number=targeted('.troop-slider input[type=number]').first();
 await number.fill('1000');
 assert.equal(await slider.evaluate(el=>el.style.getPropertyValue('--slider-fill')),'0%');
 await press('Escape');
 assert.equal(await saved(),before,'navigating and cancelling a draft leaves the save intact');
 await page.close();

 await enter({viewport:{width:844,height:390},hasTouch:true,reducedMotion:'reduce'});
 await targeted('.mode-lobby [data-action=settings]').tap();
 const toggle=targeted('.page-guide-settings [data-guide-action=toggle]');
 await toggle.tap();
 assert.equal(await toggle.getAttribute('aria-pressed'),'true');
 assert.equal(await targeted('.command-caption').isVisible(),false);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await targeted('.modal-header .close-button').tap();
 await targeted('.modal').waitFor({state:'hidden'});
 await shot('touch');
 assert.deepEqual(errors,[]);
 console.log('PASS keyboard, tooltip dismissal, focus return, sliders, map commands, touch and save isolation');
}catch(error){await page?.screenshot({path:out+'/failure.png'}).catch(()=>{});throw error;}
finally{await browser?.close();server.kill();}
