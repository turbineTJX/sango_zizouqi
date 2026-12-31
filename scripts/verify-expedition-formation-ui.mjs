import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {armySupplyCapacity} from '../army-supply.mjs';
import {trainingCost} from '../troop-training.mjs';

// Start each game through the lobby. The larger transfer needs the soldiers
// returned by the guard, while the smaller one can be funded either way.
const scenarios=[
 // 北平 has 1,666 in reserve. Raising 苏秦 by 1,700 must draw on 秦开's returned troops.
 {scenario:'custom-play:sp11-6:',lord:'燕职',home:'北平',target:'蓟',leader:'苏秦',guard:'秦开',troops:4200,needsReturn:true},
 {scenario:'guandu-200',lord:'刘备',home:'下邳',target:'小沛',leader:'关羽',guard:'糜芳',troops:2800,needsReturn:false}
];

async function startServer(t){
 const socket=createServer();
 await new Promise((ok,no)=>socket.once('error',no).listen(0,'127.0.0.1',ok));
 const {port}=socket.address();
 await new Promise(ok=>socket.close(ok));
 const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port),SANGO_ART:'off'},stdio:['ignore','pipe','inherit'],windowsHide:true});
 t.after(()=>server.kill());
 await new Promise((ok,no)=>{
  server.stdout.once('data',ok);
  server.once('error',no);
  server.once('exit',code=>no(Error('Game server exited: '+code)));
 });
 return 'http://127.0.0.1:'+port+'/';
}

async function play(page,origin,sample){
 const action=name=>page.locator('[data-action="'+name+'"]');
 const next=()=>action('campaign-command-next').click(),back=()=>action('campaign-command-back').click();
 const saved=()=>page.evaluate(async()=>{
  const {readSavedGame,SAVE_KEY}=await import('/save-storage.mjs');
  return readSavedGame(SAVE_KEY);
 });
 const world=page.locator('.national-world');
 await page.goto(origin);
 await action('strategy').click();
 await page.locator('[data-scenario^="'+sample.scenario+'"]').click();
 await page.locator('.ruler-strip button').filter({hasText:sample.lord}).click();
 await action('launch-national').click();
 await world.waitFor();
 await page.waitForFunction(async()=>{
  const {readSavedGame,SAVE_KEY}=await import('/save-storage.mjs');
  return !!await readSavedGame(SAVE_KEY);
 });
 const initial=await saved(),before=JSON.parse(initial);
 const ownCity=name=>before.cities.find(c=>c.name===name&&c.owner===before.campaign.playerFaction);
 const home=ownCity(sample.home),target=ownCity(sample.target);
 assert.ok(home&&target,'Both cities must belong to the selected lord');
 const leader=home.units.find(u=>u.name===sample.leader),guard=home.units.find(u=>u.name===sample.guard);
 assert.ok(leader&&guard,'Both officers must start in the city garrison');
 const added=sample.troops-leader.troops,returned=guard.troops-1000;
 assert.ok(added>0&&returned>0&&home.manpower+returned>=added);
 assert.equal(added>home.manpower,sample.needsReturn);
 const gold=trainingCost(leader,added,home);
 const grain=Math.min(home.grain,armySupplyCapacity([{...leader,troops:sample.troops}]));
 const number=u=>page.locator('[data-command-troops="'+u.id+'"]');
 const choice=u=>page.locator('[data-command-army-unit="'+u.id+'"]');
 const destination=page.locator('[data-command-city="'+target.id+'"]');
 const review=page.locator('.command-decree');
 const edit=async(u,troops)=>{
  await number(u).fill(String(troops));
  await number(u).press('Enter');
  await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
 };
 const draft=async()=>{
  await page.locator('.faction-navigation [data-kind="city"]').click();
  await page.locator('.city-directory-item[data-id="'+home.id+'"]').click();
  await page.locator('.map-selection-card [data-group="military"]').click();
  await page.locator('.city-command-grid [data-task="expedition"]').click();
  await action('campaign-unit-list').click();
  await edit(guard,1000);
  assert.ok(Number(await number(leader).getAttribute('max'))>=sample.troops);
  await edit(leader,sample.troops);
  await next();
  await choice(leader).check();
  assert.ok(await action('campaign-command-next').isEnabled(),await page.locator('#command-readiness').innerText());
  await next();
  await next();
  await destination.press('Enter');
  await next();
  await review.waitFor();
 };

 await draft();
 await back(); // destination
 assert.equal(await destination.getAttribute('aria-pressed'),'true');
 await back(); // appointments
 await back(); // army selection
 assert.ok(await choice(leader).isChecked());
 assert.ok(!await choice(guard).isChecked());
 await action('campaign-unit-list').click();
 assert.equal(await number(leader).inputValue(),String(sample.troops));
 assert.equal(await number(guard).inputValue(),'1000');
 await action('campaign-command-cancel').click();
 assert.ok(await saved()===initial,'Cancel changed the opening save');
 await page.reload();
 await world.waitFor();
 assert.ok(await saved()===initial,'Canceled changes survived reload');

 await draft();
 assert.ok(await saved()===initial,'Review spent resources before confirmation');
 const facts=await review.locator('dt').evaluateAll(rows=>Object.fromEntries(
  rows.map(row=>[row.innerText,Number(row.nextElementSibling.innerText.replace(/[, 人金粮]/g,''))])
 ));
 assert.equal(facts['剩余预备兵'],home.manpower+returned-added);
 const edits=review.locator('details').filter({hasText:sample.guard});
 await edits.locator('summary').click();
 assert.ok((await edits.innerText()).includes('1,000'));
 assert.ok(await saved()===initial,'Viewing guard edits submitted the order');
 await action('campaign-pick-confirm').click();
 await review.waitFor({state:'hidden'});
 await page.waitForFunction(async id=>{
  const {readSavedGame,SAVE_KEY}=await import('/save-storage.mjs');
  return JSON.parse(await readSavedGame(SAVE_KEY)).armies.some(a=>a.leader===id);
 },leader.id);
 const issued=await saved(),after=JSON.parse(issued);
 await page.reload();
 await world.waitFor();
 assert.ok(await saved()===issued,'Reload changed the issued order or paid twice');
 const forces=after.armies.filter(a=>a.faction===home.owner);
 assert.equal(forces.length,1);
 const [army]=forces,city=after.cities.find(c=>c.id===home.id);
 assert.deepEqual(army.units.map(u=>[u.id,u.troops]),[[leader.id,sample.troops]]);
 assert.deepEqual(city.units.map(u=>u.id).sort(),home.units.filter(u=>u.id!==leader.id).map(u=>u.id).sort());
 assert.equal(army.target,target.id);
 assert.equal(army.route.at(-1),target.id);
 assert.equal(army.supply,grain);
 assert.deepEqual({
  quotedGuard:facts['可用守军'],guard:city.units.find(u=>u.id===guard.id)?.troops,
  reserve:city.manpower,quotedGold:facts['编制金'],spentGold:home.gold-city.gold,
  quotedGrain:facts['拟携粮'],loadedGrain:home.grain-city.grain
 },{
  quotedGuard:home.units.filter(u=>u.id!==leader.id).reduce((n,u)=>n+u.troops,0)-returned,
  guard:1000,reserve:home.manpower+returned-added,
  quotedGold:gold,spentGold:gold,quotedGrain:grain,loadedGrain:grain
 });
}

test('Expedition applies the full muster and only dispatches the selected troops',async t=>{
 const origin=await startServer(t);
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
 t.after(()=>browser.close());
 for(const sample of scenarios)await t.test(sample.home+' → '+sample.target,async sub=>{
  const context=await browser.newContext({viewport:{width:1366,height:768},serviceWorkers:'block'});
  sub.after(()=>context.close());
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await play(page,origin,sample);
  assert.deepEqual(errors,[]);
 });
});
