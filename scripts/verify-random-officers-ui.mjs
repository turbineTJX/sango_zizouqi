import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const port=process.env.RANDOM_OFFICER_PORT||'49487';
const out='.local/random-officers-ui';
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:port},windowsHide:true,stdio:'pipe'});
let browser,page;
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',c=>no(Error('server '+c)));});
 browser=await chromium.launch({channel:'msedge',headless:true});
 page=await browser.newPage({viewport:{width:1366,height:850},serviceWorkers:'block'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]})));
 const open=()=>page.locator('[data-action="officer-editor"]').first().click();
 const action=k=>page.locator('[data-officer-edit-action="'+k+'"]').first();
 const field=k=>page.locator('[data-roll-field="'+k+'"]');
 const saved=()=>page.evaluate(async()=>{const s=await(await import('/officer-library.mjs')).openOfficerLibrary();try{return(await s.read()).officers;}finally{s.close();}});
 const face=async()=>{
  await page.waitForFunction(()=>document.querySelector('.roll-face img')?.naturalWidth>0);
  return page.locator('.roll-face img').first().getAttribute('src');
 };
 page.setDefaultTimeout(12000);
 await page.goto('http://127.0.0.1:'+port);
 await open();await action('random').click();await face();
 assert.equal(await page.locator('.roll-candidate').count(),6);
 for(const [width,height] of [[1366,850],[844,390],[390,844]]){
  await page.setViewportSize({width,height});
  await page.evaluate(()=>document.fonts.ready);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'overflow '+width);
  await page.screenshot({path:out+'/'+width+'.png'});
 }
 await page.setViewportSize({width:1366,height:850});
 await action('cancel-draw').click();assert.equal((await saved()).length,0);
 await action('random').click();await field('sex').selectOption('1');await field('template').selectOption('doctor');
 await field('count').fill('4');await field('cityId').selectOption('xuchang');
 assert.equal(await action('save-draw').isEnabled(),false);
 await action('roll').click();assert.equal(await page.locator('.roll-candidate').count(),4);
 const old=await face();await action('draw-face').click();const fresh=await face();assert.notEqual(fresh,old);
 const label=page.locator('.roll-candidate header p').first(),was=await label.innerText();
 await action('draw-voice').click();assert.notEqual(await label.innerText(),was);
 assert.match(await label.innerText(),/许昌.*女声/);
 const actual=page.waitForResponse(r=>r.url().includes('female-')&&r.url().includes('acknowledge')&&r.ok());
 await action('listen').click();await page.locator('#officer-voice:not([hidden])').waitFor();
 const played=await actual;
 console.log('Played',played.url().split('/').pop());
 await page.locator('[data-officer-edit-action="discard-candidate"]').last().click();
 assert.equal((await saved()).length,0);
 await action('save-draw').click();await page.locator('.roll-profile').waitFor();
 const rows=await saved();assert.equal(rows.length,3);assert.equal(await face(),fresh);
 assert.ok(rows.every(x=>x.sex===1&&x.randomProfile.template==='doctor'&&x.randomProfile.cityId==='xuchang'));
 await page.reload();await open();await page.locator('[data-officer-search]').fill(rows[0].name);await action('load').click();
 assert.equal(await face(),fresh);
 await page.locator('[data-officer-edit-field="sex"]').selectOption('0');
 const changed=await face();assert.notEqual(changed,fresh);
 await action('save').click();await page.locator('[data-officer-save-status]').filter({hasText:'已保存'}).waitFor();
 const male=(await saved()).find(o=>o.id===rows[0].id);
 assert.equal(male.sex,0);assert.ok(male.randomProfile.portrait<2100);
 assert.deepEqual(errors,[]);
 console.log('Random officer preview, local audio, cancel, batch, reload and sex change passed');
}catch(e){
 await page?.screenshot({path:out+'/failure.png'}).catch(()=>{});
 throw e;
}finally{await browser?.close();server.kill();}
