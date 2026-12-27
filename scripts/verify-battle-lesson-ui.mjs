import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {battleDay,battleDays} from '../player-time.mjs';

const out='outputs/lesson-cues',port=4742;
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)},windowsHide:true,stdio:'pipe'});
let browser,page;
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.on('error',no);server.once('exit',code=>no(Error('server '+code)));});
 browser=await chromium.launch({channel:'msedge',headless:true});
 page=await browser.newPage({viewport:{width:1366,height:768},hasTouch:true,serviceWorkers:'block'});
 const errors=[],layouts=[],action=name=>page.locator('[data-action="'+name+'"]');
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+port+'/');
 // Here the lobby's tutorial shortcut sits directly under the battle's
 // home button. One tap must not also open the shortcut after navigation.
 await action('campaign-lobby').tap();
 await page.locator('[data-action="begin-lesson"][data-lesson="hefei"]').tap();
 await page.locator('#battle-header [data-action="lobby"]').tap();
 await page.waitForTimeout(750); // include the delayed compatibility click
 assert.ok(await action('campaign-lobby').isVisible(),'点一次首页不应再点中桃园初战');
 await page.setViewportSize({width:640,height:320});
 await action('campaign-lobby').click();
 await page.locator('[data-action="begin-lesson"][data-lesson="guandu"]').click();
 await page.locator('#battle-playback [data-action="show-council"]').click();
 await page.locator('#deployment-guide .battle-council').waitFor();
 await page.locator('#battle-header [data-action="lobby"]').click();
 await action('campaign-lobby').click();
 await page.locator('[data-action="begin-lesson"][data-lesson="hefei"]').click();
 await page.locator('.lesson-instruction strong').waitFor();
 await page.locator('dialog.scene-loading[open]').waitFor({state:'detached'});
 assert.equal(await page.locator('#deployment-guide').isVisible(),false,'上场军议不应遮挡合肥守城目标和敌军');
 await page.setViewportSize({width:1366,height:768});
 await action('pause').click();
 await action('speed').click();
 await action('speed').click();
 await page.locator('#ability-cues .ability-cue.active').first().waitFor({timeout:90000});
 await action('pause').click();
 await page.mouse.move(0,0);
 const saved=()=>page.evaluate(async()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-historical-battle-v1')));
 const before=await saved();
 for(const [width,height] of [[1366,768],[740,360],[640,320]]){
  await page.setViewportSize({width,height});
  for(const open of [false,true]){
   if((await action('lesson-hints').getAttribute('aria-expanded')==='true')!==open)await action('lesson-hints').click();
   await page.mouse.move(0,0);
   await page.waitForFunction(()=>document.fonts.status==='loaded');
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const geometry=await page.evaluate(()=>{
    const rect=s=>document.querySelector(s).getBoundingClientRect();
    const hint=rect('.lesson-instruction'),cues=rect('#ability-cues'),header=rect('#battle-header');
    const title=rect('.arena-title'),strength=rect('.arena-strength'),tools=rect('.battle-header-tools');
    return {gap:Math.round(cues.top-header.bottom),visible:hint.left>=0&&hint.right<=innerWidth&&cues.bottom<=innerHeight,
     toolbar:title.right<=strength.left&&strength.right<=tools.left&&tools.right<=innerWidth};
   });
   layouts.push({width,open,...geometry});
   await page.screenshot({path:out+'/'+width+'-'+open+'.png'});
  }
 }
 console.table(layouts);
 assert.ok(layouts.every(l=>l.gap>=0&&l.visible&&l.toolbar),'battle header overlaps the strength, tools or ability cards');
 const {battle:b}=before;
 assert.equal(await page.locator('.lesson-instruction strong').getAttribute('data-day'),String(Math.min(battleDay(b.tick),battleDays(b.holdUntil))));
 assert.equal((await saved()).battle.tick,b.tick,'hints and resizing must not advance combat during pause');
 assert.deepEqual(errors,[]);
 console.log('PASS Hefei battle clock and ability cards on desktop and landscape layouts.');
}finally{await browser?.close();server.kill();}
