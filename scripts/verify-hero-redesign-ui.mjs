import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {unitTactics} from '../tactics.mjs';
import {tacticThresholdText} from '../tactic-tempo.mjs';
import {HERO_TEAMS,createHeroBattle} from './hero-redesign-cases.mjs';
import {importSaveFixture} from './save-fixture-ui-helpers.mjs';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'4414'},stdio:'pipe',windowsHide:true});
let browser;
try{
 await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);server.once('exit',code=>reject(Error('Server exited '+code)));});
 browser=await chromium.launch({channel:'msedge',headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const state=createHeroBattle(HERO_TEAMS.wei),out='outputs/hero-battles/ui';
 const officer=state.battle.sides[0].units.find(u=>u.id==='person-255');
 const skills=unitTactics(officer);
 assert.ok(skills.length);
 await page.addInitScript(()=>localStorage.setItem('sango-battle-onboarding-v1',JSON.stringify({version:1,status:'skipped',battleKey:null,step:0})));
 await page.goto('http://127.0.0.1:4414/');
 await importSaveFixture(page,state);
 await page.locator('[data-action="show-council"]:visible').first().click();
 await page.locator('[data-action="loadout"]:visible').first().click();
 await page.locator('#loadout-unit').selectOption(officer.id);
 assert.equal(await page.locator('#loadout-unit option:checked').innerText(),officer.name);
 const cards=page.locator('.compact-loadout:not(.muted)');
 assert.equal(await cards.count(),skills.length);
 for(const skill of skills){
  const card=cards.filter({has:page.locator(`[data-skill="${skill.id}"]`)});
  assert.equal(await card.locator('h3').innerText(),skill.name);
  assert.ok((await card.locator('footer').innerText()).includes(tacticThresholdText(skill)));
 }
 await cards.first().locator('[data-action="tactic-detail"]').click();
 await page.locator('.text-detail-view').waitFor();
 mkdirSync(out,{recursive:true});
 await page.screenshot({path:out+'/xunyu-desktop.png',fullPage:true});
 await page.setViewportSize({width:844,height:390});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.screenshot({path:out+'/xunyu-mobile.png',fullPage:true});
 assert.deepEqual(errors,[]);
 writeFileSync(out+'/result.json',JSON.stringify({passed:true,rulesVersion:state.rulesVersion,officer:officer.id,tactics:skills.map(s=>s.id)},null,2));
 console.log('战役导入、荀彧当前战法和横屏布局检查通过');
}finally{await browser?.close();server.kill();}
