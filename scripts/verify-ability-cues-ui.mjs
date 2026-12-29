import '../tests/helpers/library-traits.mjs';
import '../tests/helpers/library-orders.mjs';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createScenario} from '../scenarios.mjs';
import {lockDeployment,stepBattle,validateSave,issueCommand,COMMAND_RESOURCE} from '../engine.mjs';
import {unitTactics,setStatus} from '../tactics.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const entry=(id,type)=>({id,type,troops:3000,level:1,retreatAt:null});
const s=createScenario('custom-battle',14,20,null,{seed:14,terrain:'land',
 ownTeam:[entry('person-368','crossbow'),entry('person-636','spear')],ownTeamRoles:{leader:'person-368',advisor:'person-636'},
 enemyTeam:[entry('person-226','archer'),entry('shao','spear')],enemyTeamRoles:{leader:'person-226',advisor:'shao'}});
const b=s.battle;lockDeployment(b);
const [sun,liu]=b.sides[0].units,[sima,shao]=b.sides[1].units;
for(const u of b.sides.flatMap(s=>s.units)){u.cooldown=999;u.intent=0;u.skillReady=Object.fromEntries(unitTactics(u).map(t=>[t.id,999]));setStatus(b,u,'root',999);}
Object.assign(sun,{x:4,y:3,cooldown:0});Object.assign(liu,{x:4,y:5});Object.assign(sima,{x:6,y:3,cooldown:0});Object.assign(shao,{x:7,y:5});
// Keep ordinary attacks alongside two actual command-triggered traits.
stepBattle(b);b.commandProgress=COMMAND_RESOURCE.capacity;b.enemyCommand.commandProgress=0;
assert.equal(issueCommand(b,'fortify',{x:liu.x,y:liu.y}),null);
assert.ok(b.effects.some(e=>e.label==='碧眼'&&e.traitEffective));assert.ok(b.effects.some(e=>e.label==='隐忍'&&e.traitEffective));
assert.equal(liu.statuses.shield.layers.find(l=>l.label.includes('碧眼')).amount,360);
assert.equal(b.enemyCommand.commandProgress,COMMAND_RESOURCE.capacity*.25);
validateSave(structuredClone(s));
const port=4198,url=`http://127.0.0.1:${port}`,out='outputs/ability-cues';await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)},stdio:'pipe',windowsHide:true});let browser;
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',code=>no(Error('server '+code)));});
 browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:1440,height:1000},serviceWorkers:'block'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
  localStorage.setItem('sango-battle-onboarding-v1',JSON.stringify({version:1,status:'skipped',battleKey:null,step:0}));
 });
 // Share the isolated test catalogue with the page and the archive validation worker.
 const imports="import './tests/helpers/library-traits.mjs';\nimport './tests/helpers/library-orders.mjs';\n";
 await page.context().route('**/campaign-worker.mjs',async route=>{
  const response=await route.fetch();
  await route.fulfill({response,body:imports+await response.text()});
 });
 await page.goto(url);await page.locator('[data-action="settings"]').first().click();
 await page.evaluate(async()=>{await import('./tests/helpers/library-traits.mjs');await import('./tests/helpers/library-orders.mjs');});
 await page.locator('#import-file').setInputFiles({name:'ability-cues.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(s))});
 await page.locator('.ability-cue.active').first().waitFor();await page.waitForTimeout(800);
 assert.match(await page.locator('.ability-cue.side-0').innerText(),/孙权[\s\S]*碧眼/);
 assert.match(await page.locator('.ability-cue.side-0').getAttribute('aria-label'),/护盾 360/);
 assert.match(await page.locator('.ability-cue.side-1').innerText(),/司马懿[\s\S]*隐忍/);
 await page.screenshot({path:out+'/desktop.png'});
 await page.locator('.ability-cue.side-0').click();assert.equal(await page.locator('#arena-panel').isVisible(),true);
 const journal=page.locator('#battle-journal'),traits=(await journal.locator('[aria-label*="特性"]').allInnerTexts()).join('\n');
 assert.match(traits,/碧眼.*护盾 360/);assert.match(traits,/隐忍.*军略进度 \+25%/);
 await page.locator('#battle-log-filters [data-kind=attack]').click();assert.match(await journal.innerText(),/普攻/);
 assert.doesNotMatch(await journal.innerText(),/碧眼|隐忍/);
 await page.locator('#battle-log-filters [data-kind=all]').click();assert.match(await journal.innerText(),/碧眼/);
 await page.screenshot({path:out+'/records.png'});await page.locator('[data-action="close-battle-panel"]').click();
 const measureCues=()=>page.locator('.ability-cue.active').evaluateAll(xs=>xs.map(e=>{
  const box=e.getBoundingClientRect();
  const fits=[...e.querySelectorAll('.ability-owner,strong')].every(node=>{
   const r=node.getBoundingClientRect();
   return r.width>0&&r.height>0&&r.left>=box.left&&r.top>=box.top&&r.right<=box.right+1&&r.bottom<=box.bottom+1;
  });
  return {width:e.clientWidth,scroll:e.scrollWidth,top:box.top,bottom:box.bottom,fits};
 }));
 const desktop=await measureCues();
 assert.equal(desktop.length,2);assert.ok(desktop.every(b=>b.width>=160&&b.scroll<=b.width+2&&b.fits),JSON.stringify(desktop));
 await page.setViewportSize({width:390,height:844});
 await page.getByText('请横屏游玩',{exact:true}).waitFor();await page.screenshot({path:out+'/portrait.png'});
 await page.setViewportSize({width:844,height:390});await page.locator('.ability-cue.side-0').waitFor();
 await page.screenshot({path:out+'/mobile.png'});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 const boxes=await measureCues();
 assert.equal(boxes.length,2);assert.ok(boxes.every(b=>b.fits&&b.scroll<=b.width+2&&b.top>=0&&b.bottom<=390),JSON.stringify(boxes));
 await page.emulateMedia({reducedMotion:'reduce'});await page.screenshot({path:out+'/reduced.png'});
 await page.setViewportSize({width:1440,height:1000});await page.emulateMedia({reducedMotion:'no-preference'});
 await page.locator('[data-action="pause"]').click();await page.waitForTimeout(650);await page.screenshot({path:out+'/playing.png'});
 await page.locator('.ability-cue.side-0').click();assert.equal(await page.locator('#pause-note').isVisible(),true);
 assert.deepEqual(errors,[]);await writeFile(out+'/result.json',JSON.stringify({desktop,boxes,errors,realBattle:true,mechanismFixture:true,records:true},null,2));console.log('Ability cue UI passed',out);
}finally{await browser?.close();server.kill();}
