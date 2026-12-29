import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {importSaveFixture} from './save-fixture-ui-helpers.mjs';
import {lockedAreaMiss} from '../tests/helpers/locked-area.mjs';
const {pending,shooter,skill}=lockedAreaMiss('陆逊','archer','wildfire');
const out='work/area-tactics-ui',port=4338;await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)},stdio:'pipe',windowsHide:true});let browser;
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',code=>no(Error('server '+code)));});
 browser=await chromium.launch({channel:'msedge',headless:true});
 const page=await browser.newPage({viewport:{width:1600,height:1000},serviceWorkers:'block'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
  localStorage.setItem('sango-battle-onboarding-v1',JSON.stringify({version:1,status:'skipped',battleKey:null,step:0}));
 });
 await page.goto('http://127.0.0.1:'+port);
 await page.locator('[data-action="settings"]').first().waitFor({state:'visible'});
 await page.evaluate(async()=>{const {BattleEffects}=await import('./battle-effects.mjs'),original=BattleEffects.prototype.update;BattleEffects.prototype.update=function(b,options){window.positioningBattle=b;return original.call(this,b,options);};});
 await importSaveFixture(page,pending);
 const aim=page.locator('.hex-grid [data-tactic-aim="'+shooter.id+'"]');
 assert.equal(await aim.count(),shooter.tacticAim.cells.length);
 assert.equal(await page.locator('.hex-grid .hex-tactic-aim.aim-side-0').count(),shooter.tacticAim.cells.length);
 await page.screenshot({path:out+'/desktop-locked-area.png',fullPage:true});
 await page.locator('[data-action="pause"]').first().click();
 await page.waitForFunction(name=>positioningBattle.logs.some(l=>l.kind==='tactic'&&l.text.includes(name)&&l.text.includes('锁定区域：落空')),skill.name);
 assert.equal(await aim.count(),0);
 assert.equal(await page.locator('.hex-grid :is(.hex-tactic-aim,.aim-side-0,.aim-side-1)').count(),0);
 if((await page.locator('[data-action="pause"]').first().getAttribute('aria-label')).includes('暂停'))await page.locator('[data-action="pause"]').first().click();
 await page.locator('.arena-dock [data-action="battle-panel"][data-panel="events"]').click();
 assert.match(await page.locator('#battle-journal').innerText(),/落空/);await page.screenshot({path:out+'/desktop-miss.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:out+'/mobile-miss.png',fullPage:true});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.deepEqual(errors,[]);
 await writeFile(out+'/result.json',JSON.stringify({passed:true,errors,mechanismFixture:true},null,2));
 console.log('PASS Lu Xun locked cells and miss log, desktop/mobile');
}finally{await browser?.close();server.kill();}
