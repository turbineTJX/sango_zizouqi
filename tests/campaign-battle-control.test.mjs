import {observeBanditCamps} from '../bandit-state.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newCampaign, launchExpedition, beginExecution, advanceCampaignStep, advanceCampaignDay, battleRecord,
  takeOverBattle, chooseEncounter, validateCampaign, serializeCampaign
} from '../strategic-campaign.mjs';
import {setDomesticAutoApprove} from '../domestic.mjs';
import {battleVisible, intelligenceWorld} from '../strategic-vision.mjs';
import {battlesPanel, observedBattleMarkup} from '../strategic-view.mjs';
import {fieldFromCity, approachFieldContact} from './helpers/field-campaign.mjs';

function advance(s) {
  if (s.campaign.phase === 'planning') assert.equal(beginExecution(s), null);
  return advanceCampaignStep(s);
}

// Start from a real expedition so the battle sides, participant records and
// vision all come from contact on the map. Each case loads its own copy.
let savedEncounter;
function jiyangEncounter() {
  if (!savedEncounter) {
    const s = newCampaign(521200, 'red-cliffs-208', 'cao');
    setDomesticAutoApprove(s, true);
    const city = s.cities.find(c => c.id === 'town-29');
    const camp = s.campaign.bandits.camps.find(c => c.nodeId === 'junction:town-29:wan');
    observeBanditCamps(s,city.owner,p=>p.id===camp.nodeId);
    const officers = city.units.filter(u => u.id !== city.governor).slice(0, 2).map(u => u.id);
    assert.equal(launchExpedition(s, {
      cityId: city.id, officerIds: officers, leader: officers[0], advisor: officers[1],
      target: camp.nodeId, banditTarget:camp.id, policy: 'auto'
    }, {scheduled: true, faction: city.owner}), null);
    let record;
    for (let step = 0; step < 900 && !record; step++) {
      advance(s);
      record = s.campaign.battles.find(r => r.banditCampId === camp.id);
    }
    assert.ok(record, 'Liu Bei’s column must reach the bandit camp');
    savedEncounter = {save: serializeCampaign(s), id: record.id};
  }
  const {save, id} = savedEncounter;
  return {s: validateCampaign(JSON.parse(save)), id};
}

test('a visible third-party battle remains observable and takeover attempts leave its outcome unchanged', () => {
  const {s, id} = jiyangEncounter();
  const record = battleRecord(s, id);
  assert.equal(record.awaiting, false);
  assert.equal(record.control, 'auto');
  assert.ok(record.armies.every(a => a.faction !== s.campaign.playerFaction && !a.diplomaticTask));
  assert.ok(battleVisible(s, record));
  const observed = battleRecord(intelligenceWorld(s), id);
  assert.deepEqual(observed.snapshots.map(x => x.day), [s.campaign.day]);
  assert.equal(observed.replay, undefined);
  const before = serializeCampaign(s);
  const row = battlesPanel(s, false).split('<tr>').find(tr => tr.includes(`data-battle="${id}"`));
  assert.match(row, />观战</);
  const screen = observedBattleMarkup(s, observed, true);
  assert.match(screen, /data-observed-battle=/);
  assert.doesNotMatch(screen, /我军|全军撤退|第\s*\d+\s*回合/);
  assert.ok(takeOverBattle(s, id));
  assert.equal(s.battle, null);
  assert.equal(serializeCampaign(s), before);

  const baseline = validateCampaign(JSON.parse(before));
  for (const world of [s, baseline]) {
    for (let step = 0; step < 720 && !battleRecord(world, id).settled; step++) advance(world);
    assert.ok(battleRecord(world, id).settled);
  }
  assert.deepEqual(record.battle, battleRecord(baseline, id).battle);
  assert.deepEqual(record.report, battleRecord(baseline, id).report);
});

test('a stale third-party opening or manual save cannot grant command on entry or resume', () => {
  const {s, id} = jiyangEncounter();
  const record = battleRecord(s, id);
  const save = serializeCampaign(s);
  // A player-colored combat side alone grants no authority over the troops.
  record.battle.sides[0].faction = s.campaign.playerFaction;
  record.awaiting = true;
  const beforeChoice = serializeCampaign(s);
  assert.ok(chooseEncounter(s, id, true));
  assert.ok(chooseEncounter(s, id, false));
  assert.ok(takeOverBattle(s, id));
  assert.equal(serializeCampaign(s), beforeChoice);

  const oldFocus = JSON.parse(save);
  battleRecord(oldFocus, id).control = 'manual';
  oldFocus.campaign.focusId = oldFocus.campaign.resumeId = id;
  assert.throws(() => validateCampaign(oldFocus), /无权指挥/);
});

test('beginning a new turn cannot resume command of a visible third-party battle', () => {
  const s = newCampaign(621, 'guandu-200', 'cao');
  setDomesticAutoApprove(s, true);
  s.campaign.ai.lastPlanDay = 1;
  assert.equal(beginExecution(s), null);
  for (let day = 1; day < 10; day++) advanceCampaignDay(s);
  assert.equal(s.campaign.day, 10);

  const road = s.roads.find(edge => edge.includes('xuchang'));
  const armies = ['yuan', 'sunce'].map((faction, index) => {
    const city = s.cities.find(c => c.owner === faction && c.units.filter(u => !u.mission && u.troops > 0).length >= 3);
    const ids = city.units.filter(u => !u.mission && u.troops > 0 && u.id !== city.governor).slice(0, 3).map(u => u.id);
    const army = fieldFromCity(s, city.id, {ids});
    army.location = road[index];
    army.target = road[1 - index];
    army.route = [army.target];
    army.tactic = 'defensive';
    return army;
  });
  approachFieldContact(s, ...armies);
  advanceCampaignDay(s);
  assert.equal(s.campaign.phase, 'planning');
  const battle = s.campaign.battles.find(r => armies.every(a => r.armyIds.includes(a.id)));
  assert.ok(battle && !battle.settled && battleVisible(s, battle));
  s.campaign.resumeId = battle.id;
  battle.control = 'manual';
  assert.throws(() => validateCampaign(JSON.parse(serializeCampaign(s))), /无权指挥/);
  assert.equal(beginExecution(s), null);
  assert.equal(s.campaign.focusId, null);
  assert.equal(s.campaign.resumeId, null);
  assert.equal(s.battle, null);
  assert.equal(battleRecord(s, battle.id).control, 'auto');
});
