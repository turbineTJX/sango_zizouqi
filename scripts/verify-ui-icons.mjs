import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const page=await browser.newPage(),errors=[];
 await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}}));
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 for(const [width,height] of [[1280,720],[1920,1080]]){
  await page.setViewportSize({width,height});
  await page.goto(pathToFileURL('docs/ui-icons.html').href);
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:'work/icons-'+width+'.png',fullPage:true});
  for(const size of ['20px','24px','28px','36px']){
   await page.locator('select').last().selectOption({label:size});
   const bad=await page.locator('.grid svg').evaluateAll((nodes,size)=>nodes.filter(n=>{
    const b=n.getBBox();
    return (!b.width&&!b.height)||b.x<0||b.y<0||b.x+b.width>24.01||b.y+b.height>24.01||getComputedStyle(n).width!==size||n.parentElement.scrollWidth>n.parentElement.clientWidth;
   }).map(n=>n.parentElement.title),size);
   assert.deepEqual(bad,[]);
  }
  assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
  const hits=page.locator('[data-call]:visible'),total=await hits.count();
  await page.locator('input').fill('粮草');assert.equal(await hits.count(),1);
  await hits.first().click();await page.waitForFunction(()=>document.querySelector('output').textContent.includes("icon('grain')"));
  assert.equal(await page.evaluate(()=>window.copied),"icon('grain')");
  await page.locator('input').fill('ROUTE');assert.equal(await hits.count(),1);
  await page.locator('select').first().selectOption('0');assert.equal(await hits.count(),0);
  await page.locator('#reset').click();assert.equal(await hits.count(),total);
  console.log(width,total,await page.locator('output').innerText());
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
