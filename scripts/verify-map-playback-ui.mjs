import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import {newCampaign,serializeCampaign} from '../tests/helpers/auto-domestic-campaign.mjs';
import {mapResourcesReady,readMapView} from './map-camera-ui-helpers.mjs';

const port=process.env.MAP_PLAYBACK_PORT||'4786';
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:port,SANGO_ART:'off'},windowsHide:true,stdio:'pipe'});
let browser;
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',code=>no(Error('server '+code)));});
 browser=await chromium.launch({channel:'msedge',headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true,serviceWorkers:'block'}),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await addSaveFixture(page,(raw,seedSave)=>{
  seedSave('sango-sovereign-v2',raw);
  localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
 },serializeCampaign(newCampaign(81,'coalition-190','cao')));
 await page.goto('http://127.0.0.1:'+port+'/#strategy');
 await page.waitForFunction(mapResourcesReady);
 const seal=page.locator('.turn-seal'),map=page.locator('.national-world'),city=map.locator('[data-city="chenliu"]').first();
 const directory=page.locator('.faction-navigation [data-kind="city"]'),card=page.locator('.map-object-menu');
 const saved=()=>page.evaluate(async()=>JSON.parse(await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')).campaign);
 const checkLocked=async()=>{
  assert.equal(await seal.innerText(),'暂停');
  assert.deepEqual(await page.locator('.strategy-map-first button:visible:not([inert] *)').allTextContents(),['暂停']);
  assert.ok(await directory.evaluate(el=>!!el.closest('[inert]')));
  await directory.dispatchEvent('click');
  await city.dispatchEvent('click');
  await city.dispatchEvent('keydown',{key:'Enter'});
  await city.dispatchEvent('dblclick');
  await page.keyboard.press('F1');
  assert.equal(await page.locator('#overlay-root [role="dialog"],#page-guide-root [data-guide-done],.map-object-menu,.directory-open').count(),0);
  assert.equal(await seal.innerText(),'暂停');
 };
 await directory.click();
 await page.locator('[data-action="map-quick-select"][data-id="chenliu"]').click();
 await card.locator('[data-action="city-domestic"]').waitFor();
 await seal.click();
 // The old planning DOM still exists while the first worker calculation runs.
 await page.locator('.world-commands [data-action="council-open"]').dispatchEvent('click');
 assert.equal(await page.locator('.world-turn').getAttribute('aria-busy'),'true');
 await checkLocked();
 await page.waitForFunction(()=>document.querySelector('.world-turn').getAttribute('aria-busy')==='false',null,{timeout:120000});
 await checkLocked();
 assert.equal((await saved()).phase,'executing');
 const start=await map.evaluate(readMapView);
 await page.mouse.move(720,450);await page.mouse.wheel(0,-360);
 await page.waitForFunction(width=>Number(document.querySelector('.national-world').dataset.cameraViewBox.split(' ')[2])<width,start.width,{timeout:3000});
 const before=await map.evaluate(readMapView);
 await map.press(before.x>0?'ArrowLeft':'ArrowRight');
 await page.waitForFunction(x=>Number(document.querySelector('.national-world').dataset.cameraViewBox.split(' ')[0])!==x,before.x,{timeout:3000});
 await page.locator('.sovereign-identity small').filter({hasText:'190年1月5日'}).waitFor({timeout:60000});
 await checkLocked();
 await page.setViewportSize({width:844,height:390});
 await page.touchscreen.tap(420,200);
 await seal.tap();
 assert.equal(await seal.innerText(),'进行');
 const paused=await saved();assert.equal(paused.day,5);
 assert.equal(await page.locator('.world-commands [data-action="faction-domestic"],.world-commands [data-action="scout-open"],.world-commands [data-action="faction-diplomacy"],.world-commands [data-action="treasure-open"]').count(),0);
 await city.dispatchEvent('click');
 assert.deepEqual(await card.locator('nav button:enabled').allTextContents(),['详情']);
 await card.locator('[data-action="map-object-close"]').tap();
 await directory.tap();
 assert.equal(await page.locator('[data-action="city-idle-assign"],[data-action="map-quick-manage"]').count(),0);
 await page.waitForTimeout(3200);assert.deepEqual(await saved(),paused);
 await seal.tap();await checkLocked();
 for(;;){
  await page.locator('.domestic-alert-list,[data-action="campaign-begin"]').first().waitFor({timeout:60000});
  if(await seal.getAttribute('data-action')==='campaign-begin')break;
  await page.getByRole('button',{name:'确认',exact:true}).click();
 }
 assert.equal((await saved()).day,11);
 await page.locator('.world-commands [data-action="council-open"]').tap();
 await page.locator('#overlay-root [role="dialog"]').waitFor();
 assert.deepEqual(errors,[]);
 console.log('Map playback passed: worker start, clock, camera, day 5 touch pause, read-only inspection, reports and day 11 planning.');
}finally{await browser?.close();server.kill();}
