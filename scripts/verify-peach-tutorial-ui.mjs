import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {SAVE_KEY,HISTORY_SAVE_KEY,ARCHIVE_PREFIX} from '../save-storage.mjs';
import {newCampaign,serializeCampaign} from '../strategic-campaign.mjs';
import {createScenario} from '../scenarios.mjs';
import {addSaveFixture} from './save-fixture-ui-helpers.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const port=process.env.PEACH_UI_PORT||'4467',base='http://127.0.0.1:'+port;
const out=process.env.PEACH_UI_OUT||'outputs/peach',errors=[];
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,PORT:port,SANGO_ART:'off'},stdio:['ignore','pipe','inherit'],windowsHide:true});
let browser,page;
const action=(id,key)=>page.locator('[data-action="peach-'+id+'"]'+(key?'[data-key="'+key+'"]':''));
const home=()=>page.getByRole('button',{name:'新手指引'});
const shot=name=>page.screenshot({path:out+'/'+page.viewportSize().width+'-'+name+'.png',animations:'disabled'});

// Compare revisions too, so even an overwrite with identical bytes fails.
async function slots(){
 return page.evaluate(async()=>{
  const storage=await (await import('/save-storage.mjs')).openSaveStorage();
  try{
   if(!storage.available)throw Error('存档数据库不可用');
   const saves={};
   for(const key of await storage.keys()){
    const {raw,version}=await storage.getItemWithVersion(key);
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw));
    saves[key]={version,bytes:[...new Uint8Array(hash)]};
   }
   return {saves,draft:localStorage.getItem('sango-custom-draft-v46')};
  }finally{storage.close();}
 });
}

async function chapterShot(name){
 await page.evaluate(()=>document.fonts.ready);
 await shot(name);
 // Allow vertical scrolling. Catch cropped text inside fixed-height panels
 // even if the document itself has no horizontal scrollbar.
 const clipped=await page.locator('.peach-school').evaluate(root=>{
  const issues=new Set();
  if(document.documentElement.scrollWidth>innerWidth+2)issues.add('页面横向溢出');
  const texts=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  for(let text=texts.nextNode();text;text=texts.nextNode()){
   if(!text.textContent.trim()||text.parentElement.closest('.peach-face'))continue;
   const range=document.createRange();range.selectNodeContents(text);
   for(const box of range.getClientRects()){
    if(box.left < -2||box.right>innerWidth+2)issues.add(text.textContent);
    for(let el=text.parentElement;el;el=el.parentElement){
     const style=getComputedStyle(el),r=el.getBoundingClientRect();
     if(['hidden','clip'].includes(style.overflowX)&&(box.left<r.left-2||box.right>r.right+2)||
        ['hidden','clip'].includes(style.overflowY)&&(box.top<r.top-2||box.bottom>r.bottom+2))issues.add(text.textContent);
    }
   }
  }
  return [...issues];
 });
 assert.deepEqual(clipped,[],name+' 文案截断');
}

async function lessons(){
 await home().click();
 await action('priority','agriculture').waitFor();
 await chapterShot('01-affairs');
 await action('priority','agriculture').click();
 await page.locator('[data-action="peach-appoint"][data-peach-target]').click();
 await action('advance').waitFor();
 assert.match(await page.locator('.peach-orders h2').innerText(),/农业/);
 await action('advance').click();
 await page.locator('.peach-orders table').waitFor();
 assert.equal(await page.locator('.peach-orders tbody tr').count(),3);
 await chapterShot('02-harvest');
 const net=()=>page.locator('.peach-orders tbody td:nth-child(3)').allTextContents();
 const prior=await net();
 await action('reset').click();
 await action('priority','commerce').click();
 await action('appoint').click();await action('advance').click();
 await page.locator('.peach-orders tbody').waitFor();
 assert.deepEqual(await page.locator('.peach-orders tbody td:nth-child(4)').allTextContents(),prior);
 await chapterShot('02-compare');
 await action('next').click();
 const officer=page.locator('.peach-officer strong');
 assert.equal(await officer.innerText(),'刘备');
 await action('troop','spear').click();
 assert.equal(await officer.innerText(),'刘备');
 assert.ok((await page.locator('.peach-error').innerText()).trim());
 assert.equal(await page.locator('.peach-actions [data-peach-target]').getAttribute('data-key'),'archer');
 await chapterShot('03-try-again');
 for(const [name,type] of [['刘备','archer'],['关羽','cavalry'],['张飞','spear']]){
  assert.equal(await officer.innerText(),name);
  assert.match(await page.locator('.peach-orders').innerText(),/战法/);
  await action('troop',type).click();
 }
 await action('next').click();
 const escapeBond=page.locator('.peach-orders h2');
 assert.match(await escapeBond.innerText(),/血路\s*1\/5/);
 await chapterShot('04-bonds');
 await action('liu').click();
 assert.match(await escapeBond.innerText(),/血路\s*4\/5/);
 await chapterShot('05-active-bond');
}

async function checkDeployment(view){
 await page.evaluate(()=>document.fonts.ready);
 await shot(view);
 return page.locator('.battle-unit .lesson-unit-name').evaluateAll(names=>{
  const box=el=>el.getBoundingClientRect();
  const overlap=(a,b)=>Math.min(a.right,b.right)>Math.max(a.left,b.left)&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top);
  const issues=[];
  for(const name of names){
   const r=box(name);
   const face=name.closest('.battle-unit').querySelector('.map-portrait-row');
   const dock=document.querySelector('#battle-unit-labels');
   if(dock&&overlap(box(face),box(dock)))issues.push([name.innerText,'covered by bond dock']);
   if(r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight)issues.push([name.innerText,'outside viewport']);
   for(const el of document.querySelectorAll('.battle-unit :is(.map-portrait-row,.map-health-bar,.map-intent-pips,.lesson-unit-name)')){
    if(el!==name&&overlap(r,box(el)))issues.push([name.innerText,el.closest('.battle-unit').dataset.unit,el.className]);
   }
  }
  return {width:innerWidth,labels:names.length,issues};
 });
}

async function battle(before,viewport){
 // Exercise the transition unlocked by Liu Bei.
 await page.locator('.peach-actions [data-action="peach-battle"]').click();
 const zhang=page.locator('.battle-unit[data-unit="person-433"]');
 const cell=page.locator('[data-deploy-x="4"][data-deploy-y="6"]');
 await zhang.waitFor();
 await page.locator('.scene-loading[open]').waitFor({state:'hidden'});
 const position=el=>el.evaluate(node=>[node.style.left,node.style.top]);
 assert.notDeepEqual(await position(zhang),await position(cell));
 await page.mouse.move(2,2);
 await page.waitForFunction(()=>document.querySelector('#battle-board')?.dataset.modelStatus==='ready',null,{timeout:60000});
 const results=[];
 for(const [width,height] of [[844,390],[667,375],[1280,720],[1920,1080]]){
  await page.setViewportSize({width,height});
  await page.waitForTimeout(350);
  results.push(await checkDeployment('05-before-drag'));
 }
 assert.deepEqual(results.map(r=>r.labels),[6,6,6,6]);
 assert.deepEqual(results.filter(r=>r.issues.length),[]);
 await page.setViewportSize(viewport);
 await zhang.dragTo(cell);
 assert.deepEqual(await position(zhang),await position(cell));
 assert.deepEqual((await checkDeployment('06-deployment')).issues,[]);
 assert.deepEqual(await slots(),before,'布阵改写存档');
 const play=page.locator('#battle-playback [data-action="pause"]');
 const speed=page.locator('#battle-playback [data-action="speed"]');
 assert.equal(await play.innerText(),'开战');
 await play.click();
 for(let i=0;i<3&&await speed.innerText()!=='4×';i++)await speed.click();
 const cue=page.locator('#command-cue.ready');
 await cue.waitFor({timeout:90000});
 assert.equal(await cue.locator('[role="progressbar"]').getAttribute('aria-valuenow'),'100');
 assert.ok(await page.locator('[data-peach-step="command"]').isVisible());
 assert.equal(await play.getAttribute('aria-label'),'继续战斗','军略可用时应自动暂停');
 await shot('07-ready');
 await cue.click();
 const disrupt=page.locator('[data-command="disrupt"]');
 assert.match(await disrupt.innerText(),/关羽/);
 await disrupt.click();
 const enemy=page.locator('.battle-unit.side-1').first();
 await page.locator('[data-peach-step="aim"]').waitFor();
 await shot('08-aim');
 await enemy.locator('.map-portrait-row').click();
 await page.locator('[data-peach-step="cast"]').waitFor();
 assert.ok(await enemy.evaluate(el=>el.classList.contains('stratagem-affected')));
 await shot('08-disrupt');
 await page.locator('[data-area-action="confirm"]').click();
 await page.locator('#stratagem-area-controls').waitFor({state:'hidden'});
 await cue.waitFor({state:'hidden'});
 const finish=page.getByRole('dialog',{name:'战报'}).locator('[data-action="peach-finish"]');
 await finish.waitFor({timeout:90000});
 await shot('09-report');
 assert.deepEqual(await slots(),before,'战斗或结算改写存档');
 await finish.click();
 await home().waitFor();
}

try{
 await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);server.once('exit',code=>reject(Error('Server exited '+code)));});
 browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
 for(const viewport of [{width:390,height:844},{width:844,height:390},{width:1280,height:720},{width:1920,height:1080}]){
  const mobile=viewport.width<900;
  page=await browser.newPage({viewport,serviceWorkers:'block',isMobile:mobile,hasTouch:mobile});
  page.setDefaultTimeout(20000);
  page.on('pageerror',err=>errors.push(err.message));
  if(!mobile){
   const data=JSON.stringify(createScenario('custom-battle',4511));
   await addSaveFixture(page,(slots,seed)=>{for(const [key,raw] of Object.entries(slots))seed(key,raw);},{
    [SAVE_KEY]:serializeCampaign(newCampaign(521200,'guandu-200','cao')),
    [HISTORY_SAVE_KEY]:data,
    [ARCHIVE_PREFIX+'peach-test']:JSON.stringify({version:1,name:'测试战役',savedAt:Date.now(),data})
   });
  }
  await page.goto(base);
  await home().waitFor();
  const before=await slots();
  assert.equal(Object.keys(before.saves).length,mobile?0:3);
  await lessons();
  if(mobile)await action('exit').click();
  else await battle(before,viewport);
  await home().waitFor();
  assert.deepEqual(await slots(),before,'返回首页改写存档');
  if(!mobile){
   // Skip the first three chapters while their worker starts. Retry the
   // battle, exit through the normal HUD, and reload the unfinished drill.
   const jump=async()=>{
    await home().click();await page.locator('[data-action="peach-chapter"][data-index="3"]').click();
    await page.locator('[data-peach-step="drag"]').waitFor();
    assert.equal(await page.locator('.battle-unit.side-0').count(),3);
    assert.equal(await page.locator('[data-action="custom-edit"]').count(),0);
    assert.equal(new URL(page.url()).hash,'');
   };
   await jump();
   await page.locator('[data-action="battle-panel"][data-panel="tools"]').click();
   await page.locator('#scenario-controls [data-action="peach-retry"]').click();
   await page.locator('[data-peach-step="drag"]').waitFor();
   await page.getByRole('button',{name:'退出教学',exact:true}).click();
   await home().waitFor();await jump();
   assert.deepEqual(await slots(),before,'跳章或重试改写存档');
  }
  await page.reload();await home().waitFor();
  assert.deepEqual(await slots(),before,'刷新后存档变化');
  assert.deepEqual(errors,[]);
  console.log('PASS',viewport.width+'×'+viewport.height,mobile?'内政、配兵、羁绊和退出':'完整教学、真实战斗、正式存档隔离');
  await page.close();page=null;
 }
}catch(error){
 if(page&&!page.isClosed())await shot('failure').catch(()=>{});
 if(errors.length)console.error(errors);
 throw error;
}finally{await browser?.close();server.kill();}
