import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {importSaveFixture} from './save-fixture-ui-helpers.mjs';
import assert from 'node:assert/strict';
import {xiapiCompany} from './xiapi-player-lab.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const folder=process.env.SANGO_XIAPI_OUT||'work/xiapi-playability',port=process.env.SANGO_PORT||'4238';
await mkdir(folder,{recursive:true});
const deployment=folder+'/下邳之战-五将同阵.json';
await writeFile(deployment,JSON.stringify(xiapiCompany(),null,2));
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:port,SANGO_ART:'local'},stdio:'pipe',windowsHide:true});
let browser;
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',c=>no(new Error('server exit '+c)));});
 browser=await chromium.launch({channel:'msedge',headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:1000},serviceWorkers:'block'}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+port+'/');
 await importSaveFixture(page,await readFile(deployment,'utf8'));
 await page.locator('#battle-board').waitFor();
 assert.equal(await page.locator('.battle-unit.side-0').count(),6);
 const panel=page.locator('#battle-bonds .bond-panel').first();
 for(const [key,tier] of Object.entries({bondCharm:3,bondMight:4,bondSiege:4,bondAmbush:3,bondRider:3})){
  assert.equal(await panel.locator('[data-bond="'+key+'"]').getAttribute('data-bond-tier'),String(tier),key);
 }
 const charm=panel.locator('[data-bond="bondCharm"]');
 await charm.hover();
 const hover=page.locator('#bond-contributors-tooltip');
 await hover.waitFor({state:'visible'});
 assert.equal(await hover.locator('[data-art-portrait]').count(),3);
 const text=await hover.innerText();
 for(const name of ['貂蝉','吕布','陈宫'])assert.ok(text.includes(name));
 await charm.click();
 const dialog=page.locator('.modal');
 for(const name of ['貂蝉','吕布','陈宫'])assert.ok((await dialog.innerText()).includes(name));
 assert.match(await dialog.innerText(),/连环计/);
 assert.match(await dialog.innerText(),/4 点 · 当前.*−12%.*再补1点/);
 assert.match(await dialog.innerText(),/5 点.*策反兵力最多的一队1天/);
 await dialog.locator('[data-action="close"]').first().click();
 for(const [key,expected] of [
  ['bondMight',['吕布','张辽','高顺','反扫','普攻']],
  ['bondAmbush',['陈宫','张辽','奇兵','破隐首击']],
 ]){
  await panel.locator('[data-bond="'+key+'"]').click();
  const text=await dialog.innerText();
  assert.doesNotMatch(text,/每战额外|升[一二三]档|[一二三]档无双/);
  for(const word of expected)assert.ok(text.includes(word),word);
  await dialog.locator('[data-action="close"]').first().click();
 }
 await page.setViewportSize({width:390,height:844});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
 assert.deepEqual(errors,[]);
 console.log('下邳五将存档导入、六队上阵、实际档位、贡献武将、详情和窄屏检查通过。');
}finally{await browser?.close();server.kill();}
