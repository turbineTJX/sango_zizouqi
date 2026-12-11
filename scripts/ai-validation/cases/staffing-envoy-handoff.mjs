import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const officer = 'person-277';
const destination = 'atlas-qiao';
const conflictMessage = '势力任务不相容：resource-conflict:officer:' + officer;

function playTo(game, world, day) {
  while (world.campaign.day < day) {
    const previous = world.campaign.day;
    const result = game.advanceCampaignDay(world);
    if (result.encounter) {
      for (const battle of world.campaign.battles.filter(b => b.awaiting)) {
        assert.equal(game.chooseEncounter(world, battle.id, false), null);
      }
    } else {
      assert.ok(world.campaign.day > previous, 'Daily execution stopped on day ' + previous);
    }
  }
  assert.equal(world.campaign.phase, 'planning');
}

// A registered natural all-AI receipt supplies the scenario and seed. Recreate
// the player branch with real opening orders, without altering the receipt.
async function playerOpening(load, game, origin) {
  const faction = 'force-2';
  const world = game.newCampaign(origin.seed, origin.campaign.scenarioId, faction);
  const {setDomesticAutoApprove} = await load('domestic.mjs');
  const {scoutCandidates} = await load('scouting.mjs');
  const {requestStrategicOrder} = await load('strategic-orders.mjs');
  setDomesticAutoApprove(world, true);
  const scout = scoutCandidates(world, 'town-10', faction)[0];
  assert.ok(scout);
  assert.deepEqual(requestStrategicOrder(world, {
    kind: 'scout', cityId: 'town-10', officerIds: [scout.unit.id], target: 'chenliu',
  }, 'now'), {applied: true});
  const home = world.cities.find(c => c.id === 'town-12');
  const units = home.units.filter(u => u.troops > 0 && !u.mission && !u.scouting);
  assert.equal(game.launchExpedition(world, {
    cityId: home.id, officerIds: units.map(u => u.id), leader: units[0].id,
    advisor: units[0].id, target: 'chenliu', policy: 'auto',
  }, {faction: home.owner, scheduled: true}), null);
  assert.equal(game.beginExecution(world), null);
  playTo(game, world, 11);
  return world;
}

function checkDepartures(world, previousPolicies, firstSequence) {
  const diplomacy = world.campaign.diplomacy;
  const expensesByCity = new Map();
  const expensesByFaction = new Map();
  const proposals = diplomacy.proposals.filter(p => p.createdDay === 11);
  assert.ok(proposals.length > 0, 'Other legal diplomats can still depart');
  assert.equal(new Set(proposals.map(p => p.officerId)).size, proposals.length);
  const departures = world.campaign.activity.nodes.filter(n =>
    n.sequence >= firstSequence && n.category === 'diplomacy' && n.phase === 'departure');
  assert.equal(departures.length, proposals.length);
  for (const project of proposals) {
    const [faction] = project.factions;
    const [appointment] = diplomacy.assignments.filter(a => a.projectId === project.id);
    assert.equal(appointment?.officerId, project.officerId);
    assert.equal(departures.filter(n => n.officerId === project.officerId &&
      n.result.proposalId === project.id).length, 1);
    const fee = project.expenses[faction];
    assert.ok(Number.isSafeInteger(fee) && fee > 0);
    const home = appointment.homeCity;
    expensesByCity.set(home, (expensesByCity.get(home) || 0) + fee);
    expensesByFaction.set(faction, (expensesByFaction.get(faction) || 0) + fee);
  }
  const plan = world.campaign.ai.coordination.turnPlan;
  const costs = plan.effects.find(e => e.module === 'planDiplomaticAI').changes
    .filter(c => c.key === 'gold').map(c => [c.cityId, -c.delta]);
  assert.deepEqual(new Map(costs), expensesByCity, 'Paying city deductions match real departures');
  for (const [faction, policy] of Object.entries(diplomacy.policies)) {
    const previous = previousPolicies[faction];
    const initial = previous.feeTurn === 1 ? previous.fees : 0;
    const charged = policy.feeTurn === 1 ? policy.fees : 0;
    assert.equal(charged - initial, expensesByFaction.get(faction) || 0);
  }
}

export async function exercise({source, save}) {
  const load = file => import(pathToFileURL(join(source, file)));
  const game = await load('strategic-campaign.mjs');
  const {servingPeople} = await load('talent-core.mjs');
  const {projectFactionTasks} = await load('ai-policy/task-ledger.mjs');
  const {chronicleError} = await load('ai-policy/chronicle.mjs');
  const origin = game.validateCampaign(JSON.parse(await readFile(save, 'utf8')));
  assert.equal(origin.campaign.scenarioId, 'warlords-194');
  assert.equal(origin.seed, 62462);
  const position = origin.campaign.allAI ? await playerOpening(load, game, origin) : origin;
  assert.equal(position.campaign.day, 11);
  assert.equal(position.campaign.phase, 'planning');
  assert.equal(position.campaign.playerFaction, 'force-2');
  assert.equal(position.campaign.ai.staffing.find(p => p.officerId === officer)?.phase, 'travel');
  const before = game.serializeCampaign(position);
  const copies = [0, 1].map(() => game.validateCampaign(JSON.parse(before)));
  const failures = [];
  for (const world of copies) {
    try {
      assert.equal(game.beginExecution(world), null);
    } catch (error) {
      if (error.message !== conflictMessage) throw error;
      const claims = error.taskEvidence;
      assert.deepEqual(claims.map(t => t.kind).sort(), ['diplomat', 'staffing']);
      assert.ok(claims.every(t => t.cityId === destination && t.faction === 'cao'
        && t.claims.some(c => c.resource === 'officer:' + officer)));
      assert.ok(claims.find(t => t.kind === 'diplomat').projectId);
      failures.push(error.message);
    }
  }
  if (failures.length) {
    assert.equal(failures.length, copies.length, 'Both independent loads must reproduce the same conflict');
    return {day11PlanningCommits: false};
  }

  const [world, second] = copies;
  assert.equal(world.campaign.phase, 'executing');
  assert.ok(game.serializeCampaign(world) === game.serializeCampaign(second), 'Independent plans differ');
  const commitment = world.campaign.ai.staffing.find(p => p.officerId === officer);
  assert.equal(commitment?.cityId, destination);
  assert.equal(commitment.phase, 'work');
  assert.equal(commitment.arrivedDay, 11);
  const job = world.campaign.domestic.assignments.find(a => a.officerId === officer);
  assert.equal(job?.cityId, destination);
  assert.equal(job.direction, 'military');
  const actor = servingPeople(world).get(officer);
  assert.equal(actor.location, destination);
  assert.ok(!actor.destination && !actor.unit.mission);
  assert.ok(!world.campaign.diplomacy.assignments.some(a => a.officerId === officer));
  const ledger = projectFactionTasks(world);
  assert.equal(chronicleError(ledger.tasks, ledger.capacities), null);
  const priorTask = ledger.tasks.find(t => t.id === 'staffing:' + officer);
  const conflicting = {...priorTask, id: 'diplomat:duplicate-check', kind: 'diplomat'};
  assert.equal(chronicleError([...ledger.tasks, conflicting], ledger.capacities),
    'resource-conflict:officer:' + officer);
  checkDepartures(world, position.campaign.diplomacy.policies, position.campaign.activity.nextSequence);

  const after = game.serializeCampaign(world);
  assert.equal(game.beginExecution(world), '当前不在战略筹划阶段');
  assert.ok(game.serializeCampaign(world) === after, 'Retry changed charges or orders');
  const resumed = game.validateCampaign(JSON.parse(after));
  playTo(game, world, 21);
  playTo(game, resumed, 21);
  const nextTurn = game.serializeCampaign(world);
  assert.ok(game.serializeCampaign(resumed) === nextTurn, 'Reload differs at the next planning boundary');
  assert.equal(game.validateCampaign(JSON.parse(nextTurn)).campaign.day, 21);
  return {day11PlanningCommits: true, staffingHandoffPreserved: true, uniqueFundedDepartures: true,
    validatorRejectsConflictingOwner: true, repeatedClickHasNoEffect: true, nextTurnReplays: true};
}
