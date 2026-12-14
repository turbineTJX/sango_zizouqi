import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {postings} from '../expansions/han-garrisons/postings.mjs';
import {NATIONAL_SCENARIOS, nationalWorld} from '../national-scenarios.mjs';
import {scenarioStartDay, scenarioDateDay} from '../scenario-date.mjs';
import {isMainCity} from '../city-classification.mjs';

const read = file => JSON.parse(readFileSync(new URL('../expansions/' + file + '.json', import.meta.url), 'utf8'));
for (const spec of NATIONAL_SCENARIOS) {
  test(spec.name + ' 分驻版只调整已在职人员的驻地与现役，主城均有人守备', () => {
    const source = read('han-regional/剧本/' + spec.name + '·汉末地方人物');
    const result = read('han-garrisons/剧本/' + spec.name + '·地方分驻');
    const cities = nationalWorld(spec.id).cities;
    const active = o => o.state === 'serving' && scenarioDateDay(source, o.debutDate) <= scenarioStartDay(source);
    const placements = new Map();
    for (const [cityId, ids] of Object.entries(postings[spec.id])) {
      for (const id of ids) {
        assert.ok(!placements.has(id));
        placements.set(id, cityId);
      }
    }
    assert.notEqual(result.id, source.id);
    assert.deepEqual(result.officerLibrary, source.officerLibrary);
    assert.deepEqual(result.forces, source.forces);
    assert.deepEqual(result.diplomacy, source.diplomacy);
    assert.deepEqual(result.cities.map(({grain, ...city}) => city), source.cities.map(({grain, ...city}) => city));
    assert.equal(result.officers.length, source.officers.length);
    const present = result.officers.filter(active);
    for (const [i, before] of source.officers.entries()) {
      const after = result.officers[i];
      if (!active(before)) {
        assert.deepEqual(after, before);
        continue;
      }
      const cityId = placements.get(before.id) ?? before.cityId;
      assert.deepEqual(after, {...before, cityId, troops:after.troops});
      assert.equal(cities.find(c => c.id === cityId).owner, before.faction);
      assert.ok(after.troops === 0 || (Number.isInteger(after.troops) && after.troops >= 1000));
      placements.delete(before.id);
    }
    assert.equal(placements.size, 0);
    for (const f of source.forces) {
      const soldiers = rows => rows.filter(o => o.faction === f.id).reduce((n,o) => n + o.troops, 0);
      assert.equal(soldiers(present), soldiers(source.officers.filter(active)), f.name);
      assert.equal(present.find(o => o.id === f.leaderId).cityId, f.capitalId);
      const towns = cities.filter(c => c.owner === f.id);
      const vacant = towns.filter(c => !present.some(o => o.cityId === c.id));
      const officers = present.filter(o => o.faction === f.id);
      assert.equal(vacant.length, Math.max(0, towns.length - officers.length), f.name);
      for (const c of towns.filter(isMainCity)) {
        assert.ok(officers.some(o => o.cityId === c.id && o.troops > 0), c.name);
      }
    }
  });
}
