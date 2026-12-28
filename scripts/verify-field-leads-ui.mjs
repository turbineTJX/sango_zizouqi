import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import sharp from 'sharp';
import {importSaveFixture} from './save-fixture-ui-helpers.mjs';
import {validateSave,leadOptions} from '../engine.mjs';
import {withOfficerLibrary} from '../officer-catalog.mjs';
import {leadEffectText} from '../field-leads.mjs';

const out='.local/field-lead-ui',port=Number(process.env.ACTION_GUIDE_PORT)||4684;
await mkdir(out,{recursive:true});
execFileSync(process.execPath,['scripts/audit-field-leads.mjs',out,'88103','--saves-only'],{windowsHide:true});
const raw=await readFile(out+'/01 岳家突阵 第5回合.json','utf8');
const state=validateSave(JSON.parse(raw)),id='s11-653';
const expected=withOfficerLibrary(state.officerLibrary,()=>leadOptions(state.battle).find(p=>p.actor.id===id));
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port),SANGO_ART:'on'},windowsHide:true,stdio:'pipe'});
let browser,page;
const errors=[],shots=[];
const stored=()=>page.evaluate(async()=>{const m=await import('/save-storage.mjs');return JSON.parse(await m.readSavedGame(m.HISTORY_SAVE_KEY));});
const shot=async name=>{
 await page.evaluate(()=>document.fonts.ready);
 await page.screenshot({path:out+'/'+name+'.png',animations:'disabled',style:'#toast{visibility:hidden}'});
};
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',c=>no(Error('server '+c)));});
 browser=await chromium.launch({channel:'msedge',headless:true});
 for(const [width,height] of [[1440,900],[844,390],[568,320]]){
  page=await browser.newPage({viewport:{width,height},serviceWorkers:'block',hasTouch:width<900});
  page.setDefaultTimeout(14000);
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  await page.addInitScript(()=>localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]})));
  await page.goto('http://127.0.0.1:'+port);
  await importSaveFixture(page,raw);
  await page.locator('.scene-loading[open]').waitFor({state:'hidden'});
  const dismiss=page.getByText('关闭全部新手指引',{exact:true});
  if(await dismiss.isVisible())await dismiss.click();
  const open=page.locator('#lead-cue'),choose=page.locator('[data-action="select-lead"][data-actor="'+id+'"]'),confirm=page.locator('[data-action="confirm-lead"]');
  await open.waitFor();
  await page.waitForFunction(()=>document.querySelector('#battle-board')?.dataset.modelStatus==='ready');
  await shot('board-'+width);
  const r=await open.boundingBox();
  assert(r.x>=0&&r.x+r.width<=width+1&&r.y+r.height<=height+1,JSON.stringify(r));
  assert.match(await open.innerText(),/可用 2 次/);
  if(width===1440){
   const hero=page.locator('.battle-unit[data-unit="'+id+'"] .map-portrait-row');
   await hero.hover();await hero.click();
   await page.locator('.battle-inspection-more>summary').click();
   await page.getByText('领战 · 撼山难',{exact:true}).click();
   await page.locator('.text-detail-view').getByText(/解除眩晕、混乱/).waitFor();
   await page.keyboard.press('Escape');
   if(await page.locator('.battle-unit-inspection').isVisible())await page.keyboard.press('Escape');
  }
  await open.click();
  assert(await confirm.isDisabled());
  await choose.click();
  const preview=await choose.innerText();
  for(const effect of expected.effects)assert.ok(preview.includes(effect.t.name+' '+leadEffectText(effect)),preview);
  await shot('choices-'+width);
  assert.equal(await page.locator('.lead-list').evaluate(el=>el.scrollWidth>el.clientWidth+1),false);
  await page.keyboard.press('Escape');
  await confirm.waitFor({state:'hidden'});
  assert.equal((await stored()).battle.sides[0].field.leads,undefined);
  await open.click();await choose.click();
  await confirm.click();
  await page.locator('.ability-cue.side-0.active').filter({hasText:'撼山难'}).waitFor();
  await shot('response-'+width);
  await open.click();
  assert.match(await page.locator('.lead-used').innerText(),/第 5 回合.*岳飞 · 撼山难/);
  assert(await choose.isDisabled());
  assert(await confirm.isDisabled());
  await page.reload();
  const saved=validateSave(await stored());
  assert.deepEqual(saved.battle.sides[0].field.leads,[{id,tick:5,targets:expected.effects.map(e=>e.t.id)}]);
  await open.click();
  assert(await choose.isDisabled());
  assert.deepEqual(errors,[]);
  shots.push([width,height]);
  await page.context().close();
 }
 if(process.argv.includes('--capture')){
  const dir='docs/images/player-actions',manifestPath=dir+'/captures.json',manifest=JSON.parse(await readFile(manifestPath,'utf8'));
  const hash=createHash('sha256');
  for(const f of ['app.js','battle-presentation.css','field-lead-view.mjs','field-leads.mjs','data/design/field-leads.mjs','engine.mjs'])hash.update(f).update(await readFile(f));
  const sourceHash=hash.digest('hex');
  for(const [key,name,title] of [['field-leads-ready','board','战斗中从底栏打开点将'],['field-leads','choices','选择岳飞，查看撼山难能保护哪些队伍']]){
   const file='images/player-actions/'+key+'.webp';
   await sharp(out+'/'+name+'-1440.png').webp({quality:88}).toFile('docs/'+file);
   manifest[key]={title,file,group:'field-leads',sample:'血色衣冠，岳家突阵第 5 回合，隔离试战存档',viewport:{width:1440,height:900},capturedAt:new Date().toISOString(),sourceHash};
  }
  await writeFile(manifestPath,JSON.stringify(manifest,null,2)+'\n');
 }
 console.log('点将入口、目标预览、取消、实战反馈和读档通过',shots);
}catch(err){
 if(page&&!page.isClosed()){await shot('failure');console.error((await page.locator('body').innerText()).slice(-330));}
 throw err;
}finally{await browser?.close();server.kill();}
