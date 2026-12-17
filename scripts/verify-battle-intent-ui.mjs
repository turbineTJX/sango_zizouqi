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
    const entry=(id,type)=>({id,type,troops:4000,level:5});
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
      const lanes=page.locator('#deployment-grid .deployment-lane');
      assert.equal(await lanes.count(),kind==='field'?0:3);
      const center=page.locator('#deployment-grid .gate-lane-cell');
      assert.equal(await center.count(),kind==='field'?0:15);
      if(kind!=='field'){
        assert.deepEqual(await lanes.allTextContents(),['侧翼',kind==='siege'?'中路器械攻门':'中路优先护门','侧翼']);
        const geometry=await page.locator('#deployment-grid').evaluate(grid=>{
          const labels=[...grid.querySelectorAll('.deployment-lane')];
          return [...grid.querySelectorAll('.deployment-cell')].every(cell=>{
            const r=cell.getBoundingClientRect(),y=r.y+r.height/2;
            const matching=labels.filter(el=>{const box=el.getBoundingClientRect();return box.top<=y&&y<box.bottom;});
            if(matching.length!==1)return false;
            const label=matching[0],middle=Math.abs(Number(cell.dataset.deployY)-4)<=1;
            return label.classList.contains('gate-lane')===middle&&cell.classList.contains('gate-lane-cell')===middle
              &&getComputedStyle(label).pointerEvents==='none'&&label.getBoundingClientRect().left>=r.right-1
              &&label.getBoundingClientRect().right<innerWidth&&cell.ariaLabel.includes(middle?'中路':'侧翼');
          });
        });
        assert.ok(geometry,'siege lanes align with each deployment row without intercepting drops');
      }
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
