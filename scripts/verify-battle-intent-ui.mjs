import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'4196'},stdio:'pipe',windowsHide:true});
let browser;
try {
  await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);server.once('exit',code=>reject(new Error(`Server exited: ${code}`)));});
  browser=await chromium.launch({channel:'msedge',headless:true});
  for(const kind of ['siege','defense','field']){
    const page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'}),errors=[];
    page.setDefaultTimeout(12000);
    page.on('pageerror',error=>errors.push(error.message));
    const entry=(id,type)=>({id,type,troops:4000,level:5,equipment:{siege:id==='person-246'?'siege':null,ship:null}});
    const s=generateBattle({battleKind:kind,seed:124,terrain:'land',gateHp:12000,ownTeam:[entry('person-246','spear'),entry('person-668','spear'),entry('chu','spear')],enemyTeam:[entry('shao','archer'),entry('wen','cavalry'),entry('yan','spear')],ownTeamRoles:{leader:'person-246',advisor:'person-668'}});
    await addSaveFixture(page,(state,seed)=>{
      seed('sango-historical-battle-v1',JSON.stringify(state));
      localStorage.setItem('sango-battle-onboarding-v1',JSON.stringify({version:1,status:'skipped',battleKey:null,step:0}));
      localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
    },s);
    await page.goto('http://127.0.0.1:4196/#historical-battle');
    const action=name=>page.locator('[data-action="'+name+'"]:visible').first();
    const checkHeader=async()=>{
      assert.doesNotMatch(await page.locator('.arena-title').innerText(),/意图|已锁定/);
      assert.equal(await page.locator('#battle-intent').count(),0);
    };
    await action('show-council').click();
    for(const viewport of [{width:1440,height:900},{width:844,height:390}]){
      await page.setViewportSize(viewport);
      await checkHeader();
      await action('loadout').click();
      await page.locator('#loadout-unit').selectOption('chu');
      const grid=page.locator('.loadout-grid');
      assert.equal(await grid.locator('article').count(),6);
      assert.match(await grid.innerText(),/护阵/);
      assert.match(await grid.innerText(),/未掌握/);
      assert.ok(await grid.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await page.locator('.modal-footer [data-action="close"]').click();
      assert.ok(await page.locator('#battle-terrain').isVisible());
      assert.ok(await action('reset-deployment').isVisible());
      const board=page.locator('#deployment-grid');
      assert.equal(await page.locator('.battle-council .siege-hint:visible').count(),kind==='siege'?1:0);
      assert.equal(await board.locator('.deployment-lane,.gate-lane-cell').count(),0);
      for(const plan of ['wedge','wings','circle','line']){
        await page.locator('[data-action="battle-formation"][data-formation="'+plan+'"]').click();
        const tiles=await board.locator('.formation-tile').evaluateAll(nodes=>nodes.map(el=>[el.dataset.role,el.parentElement.ariaLabel,el.parentElement.title]));
        assert.ok(tiles.length>=30);
        assert.deepEqual(new Set(tiles.map(([role])=>role)),new Set(['前锋','中军','殿后']));
        for(const [role,label,title] of tiles){
          assert.ok(label.includes(role)&&title.includes(role));
          assert.doesNotMatch(label,/中路|侧翼/);
          if(kind==='siege')assert.ok(label.includes(role==='前锋'?'优先接敌':'射程内优先攻门'));
          else assert.doesNotMatch(label,/攻门|护门/);
        }
      }
      await page.locator('.battle-unit.side-0 .map-portrait-row').first().click();
      for(const [id,duty] of [['person-246','主动寻找攻门位置'],['person-668','射程内优先攻门'],['chu','优先接敌']]){
        await page.locator('#inspect-unit').selectOption(id);
        const details=page.locator('.battle-inspection-more');
        if(!await details.locator('.unit-state-grid').isVisible())await details.locator(':scope > summary').click();
        const info=await details.locator('.unit-state-grid').innerText();
        assert.match(info,/军团阵法/);
        if(kind==='siege')assert.ok(info.includes('攻城职责')&&info.includes(duty),info);
        else assert.doesNotMatch(info,/攻城职责/);
      }
      await page.locator('.modal-footer [data-action="close"]').click();
    }
    await action('show-council').click();
    await action('pause').click();
    await action('pause').click();
    assert.equal(await page.locator('.deployment-lane:visible').count(),0);
    await checkHeader();
    await action('choose-stratagem').click();
    assert.equal(await page.locator('[data-command="focus"], [data-command="reserve"]').count(),0);
    assert.match(await page.locator('[data-command="retreat"]').innerText(),/全军撤退/);
    assert.ok(await page.locator('[data-command]').count()>1,'stratagems remain available');
    await page.reload();
    await checkHeader();
    assert.deepEqual(errors,[]);
    await page.close();
    console.log('PASS',kind,'desktop, landscape, orders and reload');
  }
} finally {
  await browser?.close();server.kill();
}
