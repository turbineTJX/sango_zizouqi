// Build optional copies only. The existing scenarios and the regional pack are inputs.
import assert from 'node:assert/strict';
import {readFile, mkdir, writeFile} from 'node:fs/promises';
import {postings} from '../expansions/han-garrisons/postings.mjs';
import {NATIONAL_SCENARIOS, nationalWorld, registerCustomScenario} from '../national-scenarios.mjs';
import {scenarioPeople, validateScenarioDocument} from '../scenario-document.mjs';
import {scenarioDateDay, scenarioStartDay} from '../scenario-date.mjs';
import {emptyScenarioLibrary, importScenarioDocument} from '../scenario-library.mjs';
import {isMainCity} from '../city-classification.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
import {newCampaign, serializeCampaign, validateCampaign} from '../strategic-campaign.mjs';

const out = new URL('../expansions/han-garrisons/', import.meta.url);
const fronts = {
  'coalition-190': '洛阳 长安 平原 江夏 广陵 梓潼 汉中',
  'warlords-194': '陈留 濮阳 邺 南皮 平原 庐江 宛 蓟 柴桑 江夏 梓潼',
  'guandu-200': '陈留 濮阳 平原 邺 寿春 新野 江夏 庐江 柴桑 宛',
  'red-cliffs-208': '寿春 宛 长安 襄阳 新野 江陵 江夏 柴桑 建业 庐江',
  'hanzhong-219': '汉中 襄阳 寿春 梓潼 江陵 永安 江夏 庐江 柴桑 长安 上庸 合肥',
  'heroes-251': '邺 平原 晋阳 合肥 新野 寿春 庐江 汉中 江夏 江陵 许昌 濮阳',
  'all-heroes-251': '临淄 涪陵 平郭 豫章 柳城 肥如 广陵 彭城'
};
const total = rows => rows.reduce((n, o) => n + o.troops, 0);
const csv = cells => cells.map(v => '"' + String(v).replaceAll('"','""') + '"').join(',');
const report = ['剧本,势力,驻地,规模,原版人数,扩充后人数,分驻后人数,其中新增,分驻前现役,分驻后现役,在职名单,带兵人员及现役'];
const movements = ['剧本,势力,编号,姓名,字,人物来源,原驻地,新驻地'];
const output = new Map(), summary = [];

// Only split a force's existing troops. No drafts, reserve spending, or award
// for owning extra towns. The ordinary muster minimum is 1,000 per unit.
function stationTroops(force, cities, focus, profiles) {
  if (cities.length < 2) return;
  let available = cities.reduce((sum, c) => sum + total(c.before), 0);
  const staffed = cities.filter(c => c.after.length);
  const short = available < 1000 * staffed.length;
  for (const c of staffed) {
    // In 190 and 194 Kong Rong has 2,500 troops. Cover his sole main
    // city and his ruler's seat; the officer in Donglai can muster locally.
    const civil = force.name === '孔融' && c.name === '东莱' && short;
    c.strength = civil ? 0 : 1000;
    available -= c.strength;
    c.weight = (focus.has(c.name) ? 2.4 : 1) * (force.capitalId === c.id ? 1.6 : 1)
      * Math.sqrt(Math.min(c.after.length, 6));
    c.limit = civil ? 0 : Math.min(c.after.length, 6) * 2500;
  }
  assert.ok(available >= 0 && available % 500 === 0, force.name);
  while (available > 0) {
    const target = staffed.filter(c => c.strength < c.limit)
      .sort((a, b) => b.weight / (b.strength + 500) - a.weight / (a.strength + 500))[0];
    assert.ok(target, force.name);
    target.strength += 500;
    available -= 500;
  }
  function score(o) {
    const u = profiles.get(o.id);
    return 2 * u.leadership + u.force + 0.6 * u.intellect + (o.id === force.leaderId ? 80 : 0);
  }
  for (const c of staffed) {
    const ranked = [...c.after].sort((a, b) => score(b) - score(a));
    const teams = Math.ceil(c.strength / 2500);
    let rest = c.strength;
    ranked.forEach((o, i) => {
      o.troops = i < teams ? 500 * Math.ceil(rest / (teams - i) / 500) : 0;
      assert.ok(o.troops === 0 || (o.troops >= 1000 && o.troops <= 2500), force.name + ' · ' + c.name);
      rest -= o.troops;
    });
    assert.equal(rest, 0);
  }
}

for (const spec of NATIONAL_SCENARIOS) {
  const path = new URL('../expansions/han-regional/剧本/' + spec.name + '·汉末地方人物.json', import.meta.url);
  const base = validateScenarioDocument(JSON.parse(await readFile(path, 'utf8')));
  const copy = structuredClone(base);
  assert.equal(base.sourceScenario, spec.id);
  assert.equal(base.officerLibrary.officers.length, 128);
  const profiles = new Map(scenarioPeople(base).map(u => [u.id, u]));
  const present = o => o.state === 'serving' && scenarioDateDay(base, o.debutDate) <= scenarioStartDay(base);
  const here = new Map(copy.officers.filter(present).map(o => [o.id, o]));
  const lords = new Set(base.forces.map(f => f.leaderId));
  const cities = nationalWorld(spec.id).cities;
  const towns = new Map(cities.map(c => [c.id, c]));
  const forces = new Map(base.forces.map(f => [f.id, f]));
  const moved = new Set();
  for (const [cityId, list] of Object.entries(postings[spec.id])) {
    const target = towns.get(cityId);
    for (const id of list) {
      const person = here.get(id), u = profiles.get(id);
      assert.ok(person && target && !moved.has(id) && !lords.has(id), spec.name + ' ' + id);
      assert.ok(!person.role && !spec.officerPlacements?.some(row => row.sourceId === u.sourceId));
      assert.equal(target.owner, person.faction);
      assert.notEqual(cityId, person.cityId);
      movements.push(csv([spec.name, forces.get(person.faction).name, id, u.name, u.courtesy || '',
        u.sourceKind === 'custom' ? '汉末地方人物' : '原版', towns.get(person.cityId).name, target.name]));
      person.cityId = cityId;
      moved.add(id);
    }
  }
  const original = newCampaign(217, registerCustomScenario(base));
  const values = c => [c.gold, c.grain, c.manpower];
  for (const c of cities) {
    c.before = base.officers.filter(o => present(o) && o.cityId === c.id);
    c.after = [...here.values()].filter(o => o.cityId === c.id);
  }
  const owned = cities.filter(c => c.owner !== 'neutral');
  const empty = owned.filter(c => !c.after.length);
  assert.deepEqual(empty.map(c => c.name).sort(), spec.id === 'all-heroes-251' ? ['离石', '长子'].sort() : []);
  assert.ok(empty.every(c => !isMainCity(c)));
  const focus = new Set(fronts[spec.id].split(' '));
  for (const force of base.forces) {
    const towns = owned.filter(c => c.owner === force.id);
    stationTroops(force, towns, focus, profiles);
    assert.equal(total(towns.flatMap(c => c.before)), total(towns.flatMap(c => c.after)));
  }
  for (const c of copy.cities) {
    // The engine deposits carried grain per team; keep the actual opening stock.
    const t = towns.get(c.id);
    const teams = rows => rows.filter(o => o.troops > 0).length;
    if (teams(t.before) !== teams(t.after)) c.grain = original.cities.find(x => x.id === c.id).grain;
  }
  copy.id = 'scenario:han-garrisons-v1-' + spec.id;
  copy.name = spec.name + '·地方分驻';
  copy.description = '含汉末地方人物128名。本局在仕' + here.size + '人，各势力按原现役总数分驻，所有已归属主城均有驻将。'
    + (empty.length ? '丁原五人分守五座主城，离石、长子暂空。' : '各势力所属的府也有人员驻守。');
  const json = JSON.stringify(validateScenarioDocument(copy), null, 2) + '\n';
  assert.ok(Buffer.byteLength(json) <= 2 * 1024 * 1024);
  const imported = importScenarioDocument(emptyScenarioLibrary(), JSON.parse(json)).scenarios[0];
  const game = newCampaign(217, registerCustomScenario(imported));
  const restored = validateCampaign(JSON.parse(serializeCampaign(game)));
  assert.deepEqual(restored.cities.map(values), original.cities.map(values));
  const names = o => profiles.get(o.id).name;
  for (const c of cities) {
    const rows = cityPersonnel(restored, c.id);
    assert.deepEqual(rows.map(o => o.unit.id).sort(), c.after.map(o => o.id).sort());
    const men = total(rows.map(o => o.unit));
    assert.equal(men, total(c.after));
    if (c.owner !== 'neutral' && isMainCity(c)) assert.ok(men >= 1000, c.name);
    report.push(csv([spec.name, forces.get(c.owner)?.name || '中立', c.name, isMainCity(c) ? '主城' : '府',
      c.before.filter(o => !o.id.startsWith('custom-')).length, c.before.length, c.after.length,
      c.after.filter(o => o.id.startsWith('custom-')).length, total(c.before), men,
      c.after.map(names).join('、'), c.after.filter(o => o.troops).map(o => names(o) + o.troops).join('、')]));
  }
  summary.push({剧本:spec.name, 在职:here.size, 调任:moved.size, 有主:owned.length,
    原缺:owned.filter(c => !c.before.length).length, 现缺:empty.length,
    单人:owned.filter(c => c.after.length === 1).length, 现役:total([...here.values()])});
  output.set('剧本/' + copy.name + '.json', json);
}
output.set('逐城分布.csv', '\uFEFF' + report.join('\r\n') + '\r\n');
output.set('调任清单.csv', '\uFEFF' + movements.join('\r\n') + '\r\n');
await mkdir(new URL('剧本/', out), {recursive:true});
for (const [name, content] of output) await writeFile(new URL(name, out), content);
console.table(summary);

