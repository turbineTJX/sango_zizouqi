import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const port=4793,out='outputs/battle-portraits';
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)},windowsHide:true,stdio:'pipe'});
let browser;
try{
 await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);server.once('exit',code=>reject(Error('server '+code)));});
 browser=await chromium.launch({channel:'msedge',headless:true});
 const errors=[],results=[],sizes=[[640,320],[740,360],[844,390],[1280,720]];
 const page=await browser.newPage({viewport:{width:640,height:320},hasTouch:true,serviceWorkers:'block'});
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+port+'/');
 const action=id=>page.locator('[data-action="'+id+'"]');
 const lesson=async id=>{
  await action('campaign-lobby').click();
  await page.locator('[data-action="begin-lesson"][data-lesson="'+id+'"]').click();
  await page.locator('.lesson-instruction').waitFor();
  await page.waitForFunction(()=>document.querySelector('#battle-board')?.dataset.modelStatus==='ready',null,{timeout:60000});
 };
 const sample=async(stage,width,height)=>{
  await page.setViewportSize({width,height});
  await page.mouse.move(0,0);
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));});
  const check=await page.evaluate(()=>{
   const rect=el=>{const {x,y,width,height}=el.getBoundingClientRect();return {x,y,width,height};};
   const center=r=>[r.x+r.width/2,r.y+r.height/2];
   const board=rect(document.querySelector('#battle-board')),header=rect(document.querySelector('#battle-header'));
   const units=[...document.querySelectorAll('#battle-board [data-unit]')].map(el=>{
    const part=sel=>rect(el.querySelector(sel));
    return {id:el.dataset.unit,at:center(rect(el)),face:part('.map-portrait-row .portrait'),bars:[part('.map-health-bar'),part('.map-intent-pips')],
     name:el.querySelector('.lesson-unit-name')?part('.lesson-unit-name'):null};
   });
   const issues=[];
   for(const u of units){
    if(u.name)for(const v of units){
     const n=u.name;
     for(const rect of [v.face,...v.bars]){
      if(Math.min(n.x+n.width,rect.x+rect.width)>Math.max(n.x,rect.x)+1&&
       Math.min(n.y+n.height,rect.y+rect.height)>Math.max(n.y,rect.y)+1)issues.push([u.id,v.id,'name']);
     }
    }
    const [x,y]=center(u.face),radius=u.face.width/2;
    if(radius<18||u.face.y+1<header.y+header.height||x-radius<0||x+radius>innerWidth)issues.push([u.id,'clipped']);
    for(const v of units)if(u!==v){
     const [a,b]=center(v.face);
     if(u.id<v.id&&Math.hypot(x-a,y-b)<radius+v.face.width/2-1)issues.push([u.id,v.id,'face']);
     for(const r of v.bars){
      const dx=Math.max(r.x-x,x-r.x-r.width,0),dy=Math.max(r.y-y,y-r.y-r.height,0);
      if(Math.hypot(dx,dy)<radius-1)issues.push([u.id,v.id,'bar']);
     }
    }
   }
   return {units,issues,board,header};
  });
  results.push({stage,width,height,...check});
  await page.screenshot({path:out+'/'+stage+'-'+width+'.png',animations:'disabled'});
  console.log(stage,width,check.units.length,'portraits,',check.issues.length,'overlaps');
 };
 const tapFaces=async()=>{
  const faces=page.locator('#battle-board [data-unit] .map-portrait-row');
  for(const face of await faces.all()){
   const id=await face.evaluate(el=>el.closest('[data-unit]').dataset.unit);
   const r=await face.boundingBox();
   await page.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);
   const picker=page.locator('#inspect-unit');
   await picker.waitFor({state:'visible',timeout:5000}).catch(async error=>{
    await page.screenshot({path:out+'/miss-'+id+'.png'});throw error;
   });
   assert.equal(await picker.inputValue(),id,'tap must open the unit whose portrait is visible');
   // A first visit may also open the unit guide over the details.
   await page.waitForTimeout(200);
   for(let i=0;i<3&&await page.locator('.modal:visible').count();i++){
    await page.keyboard.press('Escape');await page.waitForTimeout(200);
   }
   assert.equal(await page.locator('.modal:visible').count(),0);
  }
 };
 await lesson('hefei');
 await action('lesson-hints').click();
 await page.locator('.lesson-unit-name').first().waitFor();
 for(const size of [[568,320],...sizes]){
  await sample('lesson',...size);
  if(size[0]===568)await tapFaces();
 }
 await page.locator('#battle-header [data-action="lobby"]').click();
 await lesson('guandu');
 for(const size of sizes){
  await sample('deploy',...size);
  if(size[0]===640)await tapFaces();
 }
 await page.setViewportSize({width:640,height:320});
 await action('pause').click();
 await action('speed').click();await action('speed').click();
 const tick=()=>page.evaluate(async()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-historical-battle-v1')).battle.tick);
 for(let i=0;i<200&&await tick()<10;i++)await page.waitForTimeout(100);
 assert.ok(await tick()>=10);
 await action('pause').click();
 // Pausing can freeze the full-screen cut-in. Reopen this actual saved
 // turn to measure settled unit positions independently of the animation.
 const paused=await tick();
 await page.reload();
 await page.waitForFunction(()=>document.querySelector('#battle-board')?.dataset.modelStatus==='ready',null,{timeout:60000});
 assert.equal(await tick(),paused);
 for(const size of sizes){
  await sample('combat',...size);
  if(size[0]===640)await tapFaces();
 }
 await writeFile(out+'/check.json',JSON.stringify(results,null,2));
 assert.equal(await tick(),paused,'inspecting portraits must leave combat paused');
 assert.deepEqual(errors,[]);
 for(const r of results){
  if(r.stage==='lesson'){
   assert.equal(r.units.length,9);
   assert.equal(r.units.filter(u=>u.name).length,2);
  }else assert.ok(r.units.length>=10);
  assert.deepEqual(r.issues,[],r.stage+' '+r.width);
 }
}finally{await browser?.close();server.kill();}
