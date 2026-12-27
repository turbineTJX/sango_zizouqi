import assert from 'node:assert/strict';
import {withGuanduGame} from './verify-command-flow-ui.mjs';

await withGuanduGame('garrison-domestic-ui',async(game,initial)=>{
 const {page,action,next,confirm,person,unit,city,shot,saved,changed,reload,openCity,order,appointment,closeAppointment,draft,target}=game;
 const armed=city(initial).units.find(u=>u.name==='夏侯惇').id;
 const idle=initial.campaign.idle.find(o=>o.location==='xuchang'&&o.unit.name==='许褚').unit.id;
 const officers=[armed,idle];
 const jobs=s=>s.campaign.domestic.assignments.filter(a=>officers.includes(a.officerId));
 const expectDuties=s=>{
  assert.equal(city(s).governor,idle);
  assert.deepEqual(jobs(s).map(a=>[a.cityId,a.officerId,a.direction]).sort(),[
   ['xuchang',armed,'commerce'],['xuchang',idle,'agriculture']
  ].sort());
 };
 const expectDeparture=s=>{
  assert.equal(city(s).governor,null);
  assert.deepEqual(jobs(s),[]);
  assert.equal(s.armies.length,1);
  const [army]=s.armies;
  assert.equal(army.location,'xuchang');
  assert.equal(army.target,'chenliu');
  assert.equal(army.route.at(-1),'chenliu');
  assert.deepEqual(army.units.map(u=>u.id).sort(),[...officers].sort());
  assert.ok(!city(s).units.some(u=>officers.includes(u.id)));
  assert.ok(!s.campaign.idle.some(o=>officers.includes(o.unit.id)));
 };
 async function appoint(id,direction){
  const before=await saved();
  if(direction){
   await openCity();
   await action('city-domestic').click();
   await appointment(direction);
  }else await order('governor');
  assert.ok(await person(id).isEnabled());
  await person(id).check();
  assert.ok(await saved()===before,'Selection changed the job before confirmation');
  await confirm();
  const state=await changed(before);
  if(direction){
   assert.ok(jobs(state).some(a=>a.cityId==='xuchang'&&a.officerId===id&&a.direction===direction));
   await closeAppointment();
  }else assert.equal(city(state).governor,id);
  return state;
 }

 // A city unit can hold both civil posts before being mobilized.
 await appoint(armed,'commerce');
 const combined=await appoint(armed);
 assert.ok(city(combined).units.some(u=>u.id===armed));
 assert.ok(jobs(combined).some(a=>a.officerId===armed&&a.direction==='commerce'));
 await order('roster');
 const row=page.locator('.personnel-table tbody tr').filter({has:page.locator('[data-officer="'+armed+'"]')});
 assert.doesNotMatch(await row.innerText(),/驻城部队|驻军/);
 assert.match(await row.innerText(),/太守/);
 assert.match(await row.innerText(),/商业负责人/);
 await page.locator('[data-personnel-filter="status"]').selectOption({label:'内政'});
 assert.equal(await row.count(),1);
 assert.equal(await page.locator('.personnel-table tbody [data-officer]').count(),1);
 await shot('combined-duties');
 await page.keyboard.press('Escape');

 // Forming a new unit is a city edit and must preserve the governor and jobs.
 await appoint(idle);
 const assigned=await appoint(idle,'agriculture');
 expectDuties(assigned);
 const beforeDraft=await saved();
 await draft(idle,1500);
 assert.ok(await saved()===beforeDraft);
 await confirm();
 const prepared=await changed(beforeDraft);
 expectDuties(prepared);
 assert.ok(city(prepared).units.some(u=>u.id===idle&&u.troops===1500));
 assert.ok(!prepared.campaign.idle.some(o=>o.unit.id===idle));
 assert.equal(prepared.armies.length,0);
 expectDuties(await reload());
 await openCity();
 await action('city-domestic').click();
 await appointment('technology');
 assert.ok(await person(idle).isEnabled());
 await shot('prepared-governor-selectable');
 await action('campaign-command-cancel').click();
 await closeAppointment();

 const beforeDispatch=await saved();
 await order('expedition');
 for(const id of officers)await unit(id).check();
 await next();
 await next();
 await target();
 await confirm();
 const now=page.locator('[data-action="campaign-order-choice"][data-choice="now"]');
 await now.waitFor();
 assert.equal(await page.locator('[data-action="campaign-order-choice"][data-choice="after"]').count(),0);
 const warning=await page.locator('.modal-body').innerText();
 for(const duty of ['太守','商业负责人','农业负责人'])assert.ok(warning.includes(duty),warning);
 await action('campaign-command-return').click();
 assert.ok(await saved()===beforeDispatch,'Returning from a conflict resigned an officer');
 await confirm();
 await now.click();
 const dispatched=await changed(beforeDispatch);
 expectDeparture(dispatched);
 const armyId=dispatched.armies[0].id;

 // Hold at the source before advancing time to test an actual resident army.
 const openArmy=()=>page.locator('[data-campaign-army="'+armyId+'"]').press('Enter');
 await openArmy();
 await action('campaign-order-hold').click();
 const beforeHold=await saved();
 await action('campaign-confirm-action').click();
 const held=await changed(beforeHold);
 assert.equal(held.armies[0].location,'xuchang');
 assert.equal(held.armies[0].target,null);
 assert.deepEqual(held.armies[0].route,[]);
 assert.deepEqual(held.armies[0].units,dispatched.armies[0].units);
 await appoint(armed,'commerce');
 await appoint(idle);
 const resident=await appoint(idle,'agriculture');
 expectDuties(resident);
 assert.equal(resident.armies[0].id,armyId);
 assert.deepEqual(resident.armies[0].units.map(u=>u.id).sort(),[...officers].sort());
 expectDuties(await reload());

 const beforeMarch=await saved();
 await openArmy();
 await action('campaign-order').click();
 await target();
 assert.ok(await saved()===beforeMarch,'Previewing a march cancelled resident duties');
 await confirm();
 const marching=await changed(beforeMarch);
 assert.equal(marching.armies[0].id,armyId);
 expectDeparture(marching);
 expectDeparture(await reload());
 return {preparedOfficer:armed,preparedGovernor:idle,armyId};
});
console.log('PASS garrison: concurrent posts, roster filtering, governor training, dispatch, resident army, march cleanup and reload.');
