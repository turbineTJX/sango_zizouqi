import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import assert from 'node:assert/strict';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {chromium} from 'playwright';
import {validateCampaign} from '../strategic-campaign.mjs';

// Against an already running source server (GAME_URL), replay the full six-starter Chenliu encounter.
const [originalPath, damagedPath] = process.argv.slice(2);
assert.ok(originalPath, 'Supply the Chenliu pre-deployment save, followed optionally by its captured seven-starter save.');
const output = resolve('.local/deployment-capacity-ui');
await mkdir(output, {recursive:true});
const original = await readFile(originalPath, 'utf8');
const initial = validateCampaign(JSON.parse(original));
const id = initial.campaign.focusId;
const battleOf = world => world.campaign.battles.find(b => b.id === id).battle;
const unitsOf = world => battleOf(world).sides[0].units;
const incoming = unitsOf(initial).find(u => u.name === '曹性' && u.status === 'reserve');
const outgoing = unitsOf(initial).find(u => u.name === '吕布' && u.status === 'active');
assert.ok(incoming && outgoing);
const originalIds = unitsOf(initial).filter(u => u.status === 'active').map(u => u.id).sort();
const swappedIds = originalIds.filter(unitId => unitId !== outgoing.id).concat(incoming.id).sort();
assert.equal(originalIds.length, 6);

function verifyRoster(world, expectedIds) {
  const army = world.armies.find(a => a.id === incoming.armyId);
  assert.deepEqual(army.units.filter(u => u.first).map(u => u.id).sort(), expectedIds);
  assert.deepEqual(unitsOf(world).filter(u => u.status === 'active').map(u => u.id).sort(), expectedIds);
  assert.equal(world.campaign.scenarioId, initial.campaign.scenarioId);
  assert.equal(world.campaign.day, initial.campaign.day);
  validateCampaign(world);
}

const baseUrl = process.env.GAME_URL || 'http://127.0.0.1:4173';
let browser;
const errors = [];
try {
  browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'msedge', headless:true});
  async function load(raw) {
    const page = await browser.newPage({viewport:{width:1540, height:1000}, serviceWorkers:'block'});
    page.setDefaultTimeout(15000);
    page.on('pageerror', error => errors.push(error.message));
    await addSaveFixture(page, (raw, seedSave)=>{
      if (sessionStorage.getItem('deployment-test-seeded')) return;
      seedSave('sango-sovereign-v2', raw);
      localStorage.setItem('sango-page-guides-v1', JSON.stringify({version:1, enabled:false, seen:[]}));
      localStorage.setItem('sango-battle-onboarding-v1', JSON.stringify({version:1, status:'skipped', battleKey:null, step:0}));
      sessionStorage.setItem('deployment-test-seeded', '1');
    }, raw);
    await page.goto(baseUrl + '/#strategy');
    await page.locator('.arena-page.is-deploying').waitFor();
    const bulletin = page.locator('.modal').filter({hasText:'战略奏报'}).getByRole('button', {name:'确认', exact:true});
    if (await bulletin.isVisible()) await bulletin.click();
    return page;
  }
  const read = page => page.evaluate(async () => (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
  const photo = (page, name) => page.screenshot({path:join(output, name + '.png'), animations:'disabled'});
  const action = (page, name) => page.locator(`[data-action="${name}"]:visible`).first();
  const visibleIds = page => page.locator('.battle-unit.side-0').evaluateAll(elements => elements.map(el => el.dataset.unit).sort());
  async function start(page, expectedIds) {
    assert.deepEqual(await visibleIds(page), expectedIds);
    await action(page, 'pause').click();
    await page.locator('.arena-page:not(.is-deploying)').waitFor();
    await page.waitForFunction(async id => {
      const raw = await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2');
      return JSON.parse(raw).campaign.battles.find(r => r.id === id)?.battle.deploymentLocked;
    }, id);
    const saved = JSON.parse(await read(page));
    verifyRoster(saved, expectedIds);
    return battleOf(saved).deploymentLocked;
  }
  const page = await load(original);
  verifyRoster(JSON.parse(await read(page)), originalIds);
  assert.deepEqual(await visibleIds(page), originalIds);
  const reserve = page.locator(`[data-council-unit="${incoming.id}"]:visible`);
  if (!await reserve.count()) await action(page, 'show-council').click();
  await reserve.click();
  await action(page, 'deployment-select').click();
  const before = await read(page);
  const target = page.locator(`[data-unit="${outgoing.id}"] .map-portrait-row`);
  const empty = page.locator('[data-deploy-x="0"][data-deploy-y="0"]');
  const confirm = action(page, 'deployment-confirm');
  await empty.click();
  assert.ok(await confirm.isDisabled());
  assert.ok(await read(page) === before, 'Placing a seventh starter on an empty cell must preserve the save bytes.');
  await reserve.dragTo(empty);
  assert.ok(await confirm.isDisabled());
  assert.ok(await read(page) === before, 'A rejected drag must preserve the stored save bytes.');
  // A rejected second target must also clear the previous, otherwise-confirmable swap.
  await target.click();
  assert.ok(await confirm.isEnabled());
  await empty.click();
  assert.ok(await confirm.isDisabled());
  assert.ok(await read(page) === before, 'A rejected cell must preserve the stored save bytes.');
  assert.deepEqual(await visibleIds(page), originalIds);
  const blocked = await page.locator('#deployment-preview').innerText();
  assert.match(blocked, /选择.*换下|选择.*替换/);
  await photo(page, 'full-empty-cell');
  await target.click();
  assert.ok(await confirm.isEnabled());
  assert.ok(await read(page) === before, 'Previewing a swap must preserve the stored save bytes.');
  const swap = await page.locator('#deployment-preview').innerText();
  assert.ok(swap.includes(incoming.name) && swap.includes(outgoing.name));
  assert.match(swap, /后备/);
  await photo(page, 'swap-preview');
  await confirm.click();
  await page.waitForFunction(async ({id, incomingId}) => {
    const raw = await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2');
    return JSON.parse(raw).campaign.battles.find(r => r.id === id).battle.sides[0].units.find(u => u.id === incomingId).status === 'active';
  }, {id, incomingId:incoming.id});
  const confirmed = JSON.parse(await read(page));
  verifyRoster(confirmed, swappedIds);
  const changed = unitsOf(confirmed).find(u => u.id === incoming.id);
  assert.deepEqual([changed.x, changed.y], [outgoing.x, outgoing.y]);
  assert.equal(unitsOf(confirmed).find(u => u.id === outgoing.id).status, 'reserve');
  await page.reload();
  await page.locator('.arena-page.is-deploying').waitFor();
  verifyRoster(JSON.parse(await read(page)), swappedIds);
  assert.deepEqual(await visibleIds(page), swappedIds);
  await photo(page, 'reloaded');
  const started = await start(page, swappedIds);
  await photo(page, 'started');
  if (damagedPath) {
    const damaged = JSON.parse(await readFile(damagedPath, 'utf8'));
    assert.throws(() => validateCampaign(damaged), /首发超出容量|战场超出容量/);
  }
  const result = {originalPath, damagedPath, day:initial.campaign.day, battle:id, blocked, swap, confirmed:swappedIds, started, errors};
  await writeFile(join(output, 'result.json'), JSON.stringify(result, null, 2));
  console.log(result);
} finally {
  await browser?.close();
}
