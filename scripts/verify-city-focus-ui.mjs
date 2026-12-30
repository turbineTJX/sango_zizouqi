import {councilCommand} from './council-ui-helpers.mjs';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {pendingActivityReports,acknowledgeActivityReports} from '../activity-nodes.mjs';
const port=Number(process.env.CITY_FOCUS_PORT||4617),out='work/city-focus-ui';
const s=newCampaign(203,'guandu-200'),key='sango-sovereign-v2',errors=[];
acknowledgeActivityReports(s,pendingActivityReports(s).map(n=>n.id));
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)},windowsHide:true,stdio:'pipe'});
let browser,page;
server.stderr.on('data',chunk=>process.stderr.write(chunk));
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',n=>no(Error('server '+n)));});
 browser=await chromium.launch({channel:'msedge',headless:true});
 page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true,serviceWorkers:'block'});
 page.setDefaultTimeout(30000);
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
  localStorage.setItem('sango-audio-v1',JSON.stringify({muted:true}));
 });
 await page.route('**/__city_focus_seed__',route=>route.fulfill({contentType:'text/html',body:'<!doctype html>'}));
 await page.goto('http://127.0.0.1:'+port+'/__city_focus_seed__');
 await page.evaluate(async ({key,raw})=>await(await import('/save-storage.mjs')).writeSavedGame(key,raw),{key,raw:serializeCampaign(s)});
 const action=id=>page.locator('[data-action="'+id+'"]:visible').first(),focus=id=>page.locator('[data-city-focus="'+id+'"]');
 const saved=()=>page.evaluate(async key=>JSON.parse(await(await import('/save-storage.mjs')).readSavedGame(key)),key);
 const open=async()=>{await page.locator('.national-world').waitFor();await councilCommand(page,'faction-domestic');await focus('xuchang').waitFor();};
 const close=()=>page.locator('.modal-header [data-action="close"]:visible').last().click();
 const shot=async name=>{await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(220);await page.screenshot({path:out+'/'+name+'.png'});};
 await page.goto('http://127.0.0.1:'+port+'/#strategy');await open();
 assert.equal(await focus('ye').count(),0);
 await focus('town-8').selectOption('commerce');await focus('town-9').selectOption('agriculture');
 await focus('xuchang').selectOption('military');
 const filter=page.locator('[data-focus-filter]');await filter.fill('许昌');
 assert.equal(await page.locator('[data-city-focus]:visible').count(),1);
 await filter.fill('');await shot('desktop');
 const first=validateCampaign(await saved());assert.equal(first.campaign.domestic.assignments.length,s.campaign.domestic.assignments.length);
 await close();await page.reload();await open();
 assert.equal(await focus('xuchang').inputValue(),'military');assert.equal(await focus('town-8').inputValue(),'commerce');
 for(const [width,height] of [[844,390],[390,844]]){
  await page.setViewportSize({width,height});await filter.fill('许昌');await focus('xuchang').scrollIntoViewIfNeeded();
  await focus('xuchang').selectOption('talent');await focus('xuchang').selectOption('military');await shot('screen-'+width);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await filter.fill('');
 }
 await page.setViewportSize({width:1440,height:900});await action('faction-appoint').click();
 const staffed=validateCampaign(await saved()),military=staffed.campaign.domestic.assignments.find(a=>a.cityId==='xuchang'&&a.direction==='military');
 assert.ok(military?.automatic);await close();
 if(!await page.locator('#national-city-search').isVisible())await page.locator('.map-search summary').click();
 await page.locator('#national-city-search').selectOption('xuchang');await action('city-domestic').click();
 await page.locator('[data-action="domestic-direction-open"][data-direction="military"]').click();
 await page.locator('[data-action="domestic-keep"][data-officer="'+military.officerId+'"]').click();
 const manual=validateCampaign(await saved()).campaign.domestic.assignments.filter(a=>a.cityId==='xuchang'&&a.direction==='military');
 assert.equal(manual.length,1);assert.equal(manual[0].officerId,military.officerId);assert.ok(!manual[0].automatic);
 await shot('manual');assert.deepEqual(errors,[]);console.log('PASS local focus, reload, responsive selection, unified appointment and manual priority');
} catch(e){if(page){await page.screenshot({path:out+'/error.png'});console.error(errors, (await page.locator('body').innerText()).slice(-700));}throw e;}
finally{await browser?.close();server.kill();}
