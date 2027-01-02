import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createScenario} from '../scenarios.mjs';
import {bondContributors} from '../bond-display.mjs';
import {BOND_DESIGNS} from '../data/design/bonds.mjs';
import {sideBonds} from '../bonds.mjs';
import {OFFICER_DESIGNS} from '../data/design/officers.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const server=process.env.SANGO_URL?null:spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'4207',SANGO_ART:process.env.SANGO_ART||'local'},stdio:'pipe',windowsHide:true});
let browser;
try{
 if(server)await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',code=>no(new Error('server exited '+code)));});
 const id=name=>Object.values(OFFICER_DESIGNS).find(o=>o.name===name).id;
 const team=names=>names.map(name=>({id:id(name),type:'archer',level:1,troops:3000}));
 const state=createScenario('custom-battle',95,20,null,{seed:95,terrain:'land',ownTeam:team(['貂蝉','大乔','小乔','蔡琰','吕布','关羽','甄氏']),enemyTeam:team(['赵云','张飞','关平'])});
 browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:1440,height:1000},serviceWorkers:'block'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await addSaveFixture(page, (s, seedSave)=>seedSave('sango-historical-battle-v1',JSON.stringify(s)),state);await page.goto((process.env.SANGO_URL||'http://127.0.0.1:4207/')+'#historical-battle');await page.locator('#battle-bonds').waitFor({state:'attached'});
 page.setDefaultTimeout(7500);
 const intro=page.locator('.modal').filter({hasText:'首次战斗'});
 if(await intro.isVisible())await intro.locator('[data-action="close"]').first().click();
 await mkdir('.local/field-ui',{recursive:true});
 if(!await page.locator('#battle-bonds').isVisible())await page.locator('#battle-bonds-toggle').click();
 const check=async(side,id,fragment)=>{
  const root=side?'#enemy-battle-bonds':'#battle-bonds',button=page.locator(root+' [data-id="'+id+'"]').first();
  const actual=sideBonds(state.battle,side)[id];
  assert.equal(await button.getAttribute('data-bond-tier'),String(actual.tier));
  await button.hover();
  const hover=page.locator('#bond-contributors-tooltip');
  await hover.waitFor({state:'visible'});
  const contributors=bondContributors([],state.battle,side,id);
  assert.equal(await hover.locator('[data-art-portrait]').count(),contributors.length);
  assert.equal(await hover.locator('[data-art-portrait="'+globalId+'"]').count(),0);
  await page.keyboard.press('Escape');await hover.waitFor({state:'hidden'});
  await button.focus();await hover.waitFor({state:'visible'});
  await button.click();await hover.waitFor({state:'hidden'});
  const dialog=page.locator('.modal').last();
  const content=await dialog.innerText();
  for(const n of BOND_DESIGNS[id].thresholds)assert.ok(content.includes(n+' 点'));
  assert.match(content,fragment);
  await page.screenshot({path:'.local/field-ui/'+id+'.png',animations:'disabled'});
  await dialog.locator('[data-action="close"]').first().click();
 };
 const globalId=id('甄氏');
 await check(0,'bondMusic',/再奏/);await check(0,'bondCharm',/策反兵力最多的一队1天/);await check(0,'bondMight',/斩溃/);
 await page.setViewportSize({width:915,height:412});
 await page.locator('#battle-bond-side').click();await check(1,'bondSpear',/缴械/);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.locator('#battle-bond-side').click();
 await page.screenshot({path:'.local/field-ui/mobile.png',animations:'disabled'});
 assert.deepEqual(errors,[]);console.log('PASS desktop, landscape, contributors, reserve exclusion and both sides');
}finally{await browser?.close();server?.kill();}



