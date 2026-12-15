// Run in an isolated browser context. Pass --release to test the binary data pack.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {BUILTIN_SCENARIOS} from '../national-scenarios.mjs';
import {buildCodeRelease,ROOT} from './release-lib.mjs';

const release=process.argv.includes('--release'),port=release?4613:4612;
const out=join(ROOT,'.local','verify-s11-'+(release?'release':'source'));
await mkdir(out,{recursive:true});
const cwd=release?join(out,'code'):ROOT;
if(release)await buildCodeRelease(cwd);
const server=spawn(process.execPath,['server.mjs'],{cwd,env:{...process.env,PORT:String(port),SANGO_ART:'off'},stdio:'pipe',windowsHide:true});
let browser;
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',code=>no(Error('server '+code)));});
 browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
 const page=await browser.newPage({viewport:{width:1366,height:768}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const action=name=>page.locator('[data-action="'+name+'"]');
 const entries=BUILTIN_SCENARIOS.filter(s=>s.series==='血色衣冠');
 assert.equal(entries.length,6);
 await page.goto('http://127.0.0.1:'+port+'/');
 await action('strategy').click();
 await action('select-national-scenario').first().waitFor();
 assert.equal(await action('select-national-scenario').count(),13);
 await page.screenshot({path:join(out,'lobby.png')});
 for(const [i,s] of entries.entries()){
  if(i===3)await page.setViewportSize({width:390,height:844});
  const row=page.locator('[data-scenario="'+s.id+'"]');
  assert.match(await row.innerText(),/血色衣冠/);
  await row.click();
  const rulers=page.locator('.ruler-strip [data-faction]');
  await rulers.first().waitFor();
  assert.equal(await rulers.count(),[42,4,4,6,12,41][i]);
  if(i===4){
   const text=(await rulers.allTextContents()).join(' ');
   assert.doesNotMatch(text,/义渠戎王|蜀王|巴王/);
   for(const leader of ['苻坚','孟知祥','刘备'])assert.ok(text.includes(leader));
  }
  await rulers.last().click();
  assert.ok(await action('launch-national').isEnabled());
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  if(i===0||i===3)await page.screenshot({path:join(out,'force-'+i+'.png')});
  await action('national-back').click();
 }
 await page.screenshot({path:join(out,'mobile.png')});
 await page.setViewportSize({width:1366,height:768});
 await page.locator('[data-scenario="'+entries[0].id+'"]').click();
 await page.locator('.ruler-strip button').filter({hasText:'刘邦'}).click();
 await page.locator('[data-action="national-detail"][data-tab="officers"]').click();
 await page.getByText('韩信',{exact:true}).first().waitFor();
 await page.keyboard.press('Escape');
 await action('launch-national').click();
 await page.locator('.national-world').waitFor();
 const save=()=>page.evaluate(async()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));
 await page.waitForFunction(async()=>!!await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
 const saved=await save();
 assert.equal(saved.campaign.scenarioId,entries[0].id);
 assert.equal(saved.officerLibrary.officers.length,746);
 assert.equal(saved.officerLibrary.officers.find(o=>o.name==='韩信').leadership,98);
 assert.equal(saved.officerLibrary.officers.find(o=>o.name==='韩信').s11Edition,2);
 assert.deepEqual(saved.officerLibrary.officers.find(o=>o.name==='韩信').aptitudes,{spear:3,halberd:3,cavalry:1,archer:2,siege:1,ship:1});
 const deployed=saved.cities.flatMap(c=>c.units).concat(saved.campaign.idle.map(o=>o.unit));
 assert.ok(deployed.find(u=>u.name==='韩信').tactics.includes('sp11-art-132'));
 await page.reload();
 await page.locator('.national-world').waitFor();
 assert.equal((await save()).campaign.playerFaction,saved.campaign.playerFaction);
 await page.locator('[data-action="faction-directory"][data-kind="officer"]').click();
 await page.locator('[data-action="officer-directory-tab"][data-tab="aptitudes"]').click();
 const han=page.locator('.officer-directory tbody tr').filter({hasText:'韩信'});
 assert.equal(await han.count(),1);
 assert.deepEqual(await han.locator('td:not(:first-child)').allTextContents(),['S','S','B','A','B','B']);
 for(const key of ['siege','ship']){
  await page.locator('.officer-directory [data-sort-key="'+key+'"]').click();
  await page.locator('.officer-directory [data-sort-key="'+key+'"]').click();
  const ranks=await page.locator('.officer-directory tbody tr').evaluateAll((rows,index)=>rows.map(r=>'CBAS'.indexOf(r.cells[index].textContent)),key==='siege'?5:6);
  assert.deepEqual(ranks,[...ranks].sort((a,b)=>b-a));
 }
 await han.locator('[data-action="faction-object"]').click();
 assert.deepEqual(await page.locator('[data-aptitude-family] b').allTextContents(),['S','S','B','A','B','B']);
 await page.screenshot({path:join(out,'han-aptitudes.png')});
 await page.locator('[data-action="campaign-info-page"][data-page="能力"]').click();
 await page.getByText('约前228',{exact:true}).first().waitFor();
 await page.screenshot({path:join(out,'han-profile.png')});
 const editor=await browser.newPage();
 editor.on('pageerror',e=>errors.push(e.message));
 await editor.goto('http://127.0.0.1:'+port+'/');
 await editor.locator('[data-action="scenario-editor"]').click();
 const templates=editor.locator('.scenario-editor-library [data-se-action="load"]');
 await templates.first().waitFor();
 assert.equal(await templates.count(),13);
 await templates.filter({hasText:'六世遗烈'}).click();
 const confirm=editor.locator('[data-se-action="confirm-load"]');
 if(await confirm.isVisible())await confirm.click();
 const name=editor.locator('[data-se-field="name"]');
 await editor.waitForFunction(()=>document.querySelector('[data-se-field="name"]')?.value.includes('六世遗烈'));
 assert.match(await name.inputValue(),/六世遗烈 副本/);
 await editor.locator('[data-se-action="save"]').click();
 await editor.locator('.scenario-editor-toolbar [role=status]').filter({hasText:'已保存'}).waitFor();
 assert.equal(await templates.count(),14);
 assert.deepEqual(errors,[]);
 console.log('PASS '+(release?'binary release':'source')+' · 13 scenarios, 6 SP11 previews, mobile, ruler selection, officer preview, launch and reload');
}finally{await browser?.close();server.kill();}
