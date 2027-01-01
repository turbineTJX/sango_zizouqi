import {manualCaptureOutput} from './manual-capture-output.mjs';
// Run in an isolated browser context. Pass --release to test the binary data pack.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {isMainCity} from '../city-classification.mjs';
import {newCampaign} from '../strategic-campaign.mjs';
import {BUILTIN_SCENARIOS} from '../national-scenarios.mjs';
import {buildCodeRelease,buildLocalPreview,ROOT} from './release-lib.mjs';

const release=process.argv.includes('--release'),preview=process.argv.includes('--preview'),port=release?4613:preview?4614:4612;
const out=join(ROOT,'.local','verify-s11-'+(release?'release':preview?'preview':'source'));
await mkdir(out,{recursive:true});
const cwd=release||preview?join(out,'code'):ROOT;
if(release)await buildCodeRelease(cwd);
else if(preview)await buildLocalPreview(cwd);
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
 if(release){
  const ids=await action('select-national-scenario').evaluateAll(rows=>rows.map(row=>row.dataset.scenario));
  assert.deepEqual(ids,BUILTIN_SCENARIOS.filter(s=>!s.series).map(s=>s.id));
  assert.doesNotMatch(await page.locator('body').innerText(),/血色衣冠/);
  assert.deepEqual(errors,[]);
  console.log('正式包只列三国剧本',ids.length);
 }else{
 assert.equal(await action('select-national-scenario').count(),BUILTIN_SCENARIOS.length);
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
 const rows=page.locator('.opening-directory tbody tr'),opening=newCampaign(15,entries[0].id);
 for(const [lord,cities,posts,freeAgent] of [
  ['赵匡胤',{陈留:9,谯:8,小沛:8},{赵匡胤:'陈留',岳飞:'谯',韩世忠:'小沛'},'王安石'],
  ['刘邦',{成都:11,汉中:9,梓潼:9},{韩信:'汉中',卫青:'梓潼',萧何:'成都'},'贾谊']
 ]){
  await page.locator('.ruler-strip button').filter({hasText:lord}).click();
  await page.locator('.force-numbers [data-tab="cities"]').click();
  await rows.first().waitFor();
  const counts=await rows.evaluateAll(rows=>Object.fromEntries(rows.map(r=>[r.cells[0].textContent,Number(r.cells[3].textContent)])));
  const owner=opening.cities.find(c=>c.name===Object.keys(cities)[0]).owner;
  const expected={...cities};
  for(const c of opening.cities)if(c.owner===owner&&!isMainCity(c))expected[c.name]=0;
  assert.deepEqual(counts,expected);
  if(lord==='赵匡胤')await page.screenshot({path:join(out,'song-cities.png')});
  await page.locator('.opening-directory [data-tab="officers"]').click();
  for(const [name,city] of Object.entries(posts)){
   assert.equal(await rows.filter({hasText:name}).locator('td').nth(1).innerText(),city);
  }
  assert.equal(await rows.filter({hasText:freeAgent}).count(),0);
  await page.keyboard.press('Escape');
  await page.locator('.opening-directory').waitFor({state:'hidden'});
 }
 await action('launch-national').click();
 await page.locator('.national-world').waitFor();
 const save=()=>page.evaluate(async()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));
 await page.waitForFunction(async()=>!!await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
 const saved=await save();
 assert.equal(saved.campaign.scenarioId,entries[0].id);
 assert.equal(saved.officerLibrary.officers.length,746);
 assert.equal(saved.officerLibrary.officers.find(o=>o.name==='曹操').leadership,82);
 assert.equal(saved.officerLibrary.officers.find(o=>o.name==='吕布').leadership,54);
 assert.equal(saved.officerLibrary.officers.find(o=>o.name==='韩信').leadership,98);
 assert.equal(saved.officerLibrary.officers.find(o=>o.name==='韩信').s11Edition,2);
 assert.deepEqual(saved.officerLibrary.officers.find(o=>o.name==='韩信').aptitudes,{spear:3,halberd:3,cavalry:1,archer:2,siege:1,ship:1});
 const defenders=saved.cities.find(c=>c.name==='汉中').units;
 assert.equal(saved.officerDataVersion,13);
 const tactics=['sp11-art-132','phalanx','advanceOrder','discern','spearThrust'];
 assert.deepEqual(defenders.find(u=>u.name==='韩信').tactics,tactics);
 assert.ok(defenders.find(u=>u.name==='韩信').treasureIds.includes('divination'));
 assert.equal(saved.treasureDesigns.divination.name,'淮阴兵法');
 const free=saved.campaign.domestic.people.filter(p=>p.status==='FREE');
 assert.equal(free.length,250);
 assert.equal(free.find(p=>p.unit.name==='班超').cityId,saved.cities.find(c=>c.name==='敦煌').id);
 await page.reload();
 await page.locator('.national-world').waitFor();
 const resumed=await save();
 assert.equal(resumed.campaign.playerFaction,saved.campaign.playerFaction);
 assert.deepEqual(resumed.cities.find(c=>c.name==='汉中').units.find(u=>u.name==='韩信').tactics,tactics);
 await page.locator('[data-action="faction-directory"][data-kind="officer"]').click();
 await page.locator('[data-action="officer-directory-tab"][data-tab="aptitudes"]').click();
 const han=page.locator('.officer-directory tbody tr').filter({hasText:'韩信'});
 assert.equal(await han.count(),1);
 assert.deepEqual(await han.locator('td:not(:first-child)').allTextContents(),['卓绝','卓绝','熟练','精通','熟练','熟练']);
 for(const key of ['siege','ship']){
  await page.locator('.officer-directory [data-sort-key="'+key+'"]').click();
  await page.locator('.officer-directory [data-sort-key="'+key+'"]').click();
  const ranks=await page.locator('.officer-directory tbody tr').evaluateAll((rows,index)=>rows.map(r=>['生疏','熟练','精通','卓绝'].indexOf(r.cells[index].textContent)),key==='siege'?5:6);
  assert.deepEqual(ranks,[...ranks].sort((a,b)=>b-a));
 }
 await han.locator('[data-action="faction-object"]').click();
 assert.deepEqual(await page.locator('[data-aptitude-family] b').allTextContents(),['卓绝','卓绝','熟练','精通','熟练','熟练']);
 await page.screenshot({path:join(out,'han-aptitudes.png')});
 await page.locator('[data-action="campaign-info-page"][data-page="列传"]').click();
 await page.getByText('约前228',{exact:true}).first().waitFor();
 assert.match(await page.locator('.info-dossier .s11-role').innerText(),/持重统军.*枪兵、戟兵或弓弩.*井陉背水/);
 await page.screenshot({path:join(out,'han-profile.png')});
 await page.locator('[data-action="campaign-info-page"][data-page="技能"]').click();
 await page.locator('[data-action="campaign-info-page"][data-page="战法"]').click();
 assert.deepEqual(await page.locator('.info-dossier .officer-row [data-kind="tactic"]').allTextContents(),['背水一战','列阵','奋进','识破','突刺']);
 await page.locator('[data-action="campaign-info-page"][data-page="军略"]').click();
 assert.deepEqual(await page.locator('.info-dossier [data-kind="stratagem"]').allTextContents(),['奇兵突入']);
 await page.locator('[data-action="campaign-info-page"][data-page="交情"]').click();
 await page.locator('[data-action="campaign-info-page"][data-page="羁绊"]').click();
 await page.locator('.info-dossier [data-formations]').click();
 const overview=page.locator('.text-detail-view');
 assert.match(await overview.innerText(),/本篇首发 3 套/);
 await overview.locator('tr').filter({hasText:'韩信 · 兵种定位'}).locator('summary').click();
 assert.match(await overview.innerText(),/枪兵　背水推进/);
 await page.screenshot({path:join(out,'han-roles.png')});
 await overview.getByRole('button',{name:'搭档',exact:true}).click();
 assert.ok(await overview.getByText('淮阴奇兵',{exact:true}).isVisible());
 const pairing=overview.locator('tr').filter({hasText:'汉中戟阵'});
 await pairing.locator('summary').click();
 assert.match(await pairing.innerText(),/曹参同场加 1 点/);
 assert.match(await pairing.innerText(),/戟将五点/);
 await page.screenshot({path:join(out,'han-formations.png')});
 await page.locator('.modal-footer [data-action="close"]').last().click();
 await page.locator('.info-dossier [data-action="bond-overview"]').click();
 await overview.getByRole('button',{name:'阵容',exact:true}).click();
 assert.equal(await overview.locator('tbody tr').count(),81);
 await page.setViewportSize({width:390,height:844});
 const filter=overview.locator('[data-detail-search]');
 await filter.fill('西汉 明修暗渡');
 assert.equal(await overview.locator('tbody tr:visible').count(),1);
 await overview.locator('tr:visible summary').click();
 assert.match(await overview.innerText(),/韩信改弩/);
 assert.match(await overview.innerText(),/军团长 韩信/);
 assert.match(await overview.innerText(),/改任军团长或军师可换用/);
 assert.ok(await overview.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
 await page.screenshot({path:join(out,'lineup-mobile.png')});
 await overview.getByRole('button',{name:'求贤',exact:true}).click();
 assert.equal(await overview.locator('tbody tr').count(),49);
 for(const [query,detail] of [['秦 姜维',/二人同场（无宝物）　枪将 4 点/],['闽 俞大猷',/二人同场（无宝物）　水将 2 点/]]){
  await filter.fill(query);
  assert.equal(await overview.locator('tbody tr:visible').count(),1);
  await overview.locator('tr:visible summary').click();
  assert.match(await overview.innerText(),detail);
  assert.ok(await overview.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
 }
 await page.screenshot({path:join(out,'pursuits-mobile.png')});
 await overview.getByRole('button',{name:'搭档',exact:true}).click();
 assert.equal(await overview.locator('tbody tr').count(),241);
 await filter.fill('韩信 奇兵');
 assert.equal(await overview.locator('tbody tr:visible').count(),1);
 await filter.fill('王审知');
 await overview.locator('tr').filter({hasText:'闽中兄弟'}).locator('summary').click();
 await page.screenshot({path:join(out,'formation-mobile.png')});
 assert.ok(await overview.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
 const editor=await browser.newPage();
 editor.on('pageerror',e=>errors.push(e.message));
 await editor.goto('http://127.0.0.1:'+port+'/');
 await editor.locator('[data-action="scenario-editor"]').click();
 const templates=editor.locator('.scenario-editor-library [data-se-action="load"]');
 await templates.first().waitFor();
 assert.equal(await templates.count(),BUILTIN_SCENARIOS.length);
 await templates.filter({hasText:'六世遗烈'}).click();
 const confirm=editor.locator('[data-se-action="confirm-load"]');
 if(await confirm.isVisible())await confirm.click();
 const name=editor.locator('[data-se-field="name"]');
 await editor.waitForFunction(()=>document.querySelector('[data-se-field="name"]')?.value.includes('六世遗烈'));
 assert.match(await name.inputValue(),/六世遗烈 副本/);
 await editor.locator('[data-se-action="save"]').click();
 await editor.locator('.scenario-editor-toolbar [role=status]').filter({hasText:'已保存'}).waitFor();
 assert.equal(await templates.count(),BUILTIN_SCENARIOS.length+1);
 assert.deepEqual(errors,[]);
 if(process.argv.includes('--manual')){
  const {default:sharp}=await import('sharp'),{runtimeSources,sha}=await import('./player-manual-sync.mjs');
  const sourceHash=sha(JSON.stringify(await runtimeSources(ROOT)));
  const file='images/player-actions/s11-pursuits.webp',{path,captures,imagePath}=await manualCaptureOutput('http://127.0.0.1:'+port);
  await sharp(join(out,'pursuits-mobile.png')).webp({quality:90}).toFile(imagePath('s11-pursuits'));
  captures['s11-pursuits']={playtestArt:false,title:'血色衣冠 · 在羁绊一览中查求贤搭档',file,group:'s11-pursuits',
   sample:'本篇开局，查闽的求贤建议。两人同阵按无宝物试算，实际出仕和配船另计。',
   viewport:{width:390,height:844},capturedAt:new Date().toISOString(),sourceHash};
  await writeFile(path,JSON.stringify(captures,null,2)+'\n');
 }
 console.log('PASS '+(preview?'desktop preview':'source')+' · '+BUILTIN_SCENARIOS.length+' scenarios, 6 SP11 previews, mobile, Song and Han garrisons, free officers, launch and reload');
 }
}finally{await browser?.close();server.kill();}
