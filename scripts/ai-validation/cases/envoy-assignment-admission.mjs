import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

export async function exercise({source, save}) {
  const {advanceCampaignDay, serializeCampaign, validateCampaign} =
    await import(pathToFileURL(join(source, 'strategic-campaign.mjs')));
  const bytes = await readFile(save, 'utf8');
  const state = validateCampaign(JSON.parse(bytes));
  const officer = 'person-179';
  const assignment = world => world.campaign.diplomacy.assignments.find(a => a.officerId === officer);
  assert.equal(state.campaign.scenarioId, 'warlords-194');
  assert.equal(state.campaign.day, 51);
  assert.equal(assignment(state).direction, 'friendship');
  assert.equal(assignment(state).projectId, null);
  // Fees belong to feeTurn. An idle review can preserve an older ledger verbatim.
  const reviewTurn = Math.floor((state.campaign.day - 1) / 10);
  const priorPolicy = {...state.campaign.diplomacy.policies[assignment(state).faction]};
  const firstEvent = state.campaign.activity.nextSequence;
  const originalAssignment = {...assignment(state)};

  // Normal turn settlement includes earlier spending. The day-start treasury is
  // larger than the treasury the diplomatic planner can actually use.
  advanceCampaignDay(state);
  const replay = validateCampaign(JSON.parse(bytes));
  advanceCampaignDay(replay);
  const current = assignment(state);
  const diplomacy = state.campaign.diplomacy;
  const policy = diplomacy.policies[originalAssignment.faction];
  const city = state.cities.find(c => c.id === originalAssignment.homeCity);
  const events = state.campaign.activity.nodes.filter(n => n.sequence >= firstEvent
    && n.category === 'diplomacy' && n.officerId === officer && n.phase === 'appointment');
  return {
    existingFriendshipAppointmentKept: current?.id === originalAssignment.id
      && current.direction === originalAssignment.direction && current.version === originalAssignment.version,
    noUnfundedReassignmentRecorded: events.length === 0,
    noUnfundedMissionStarted: current?.projectId === null
      && !diplomacy.proposals.some(p => p.officerId === officer && p.createdDay === 51),
    remainingGoldAndFeeBudgetPreserved: city.gold === 645 && Math.max(city.budget.goldReserve, policy.goldReserve) === 500
      && (policy.feeTurn === reviewTurn ? policy.fees === 0
        : policy.feeTurn === priorPolicy.feeTurn && policy.fees === priorPolicy.fees),
    saveReplays: serializeCampaign(state) === serializeCampaign(replay),
  };
}
