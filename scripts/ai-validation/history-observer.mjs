// These imports resolve in the frozen judge, independently of the policy
// under test. Only the observer sees the reference. It reads a private copy
// of the pre-turn situation and the actual orders left by the shared engine.
import { RULES } from './rules.mjs';
import { classifyDirection, holdsFoothold } from './history.mjs';
import { factionLord } from '../../faction-lord.mjs';
import { cityFoodRelief } from '../../ai-policy/food-relief.mjs';
import { macroDefenseThreats } from '../../ai-policy/defense-threats.mjs';
import { diplomaticProtection } from '../../diplomacy-relations.mjs';
import { planStrategicScouting } from '../../strategic-scouting-ai.mjs';
import { CAMPAIGN_TIME } from '../../campaign-calendar.mjs';

// The choice is made for the whole faction. Separate safe depots can
// compete for a slot. Enumerate the frozen planner's legally staffed routes
// on a disposable copy, before any preference or historical label is applied.
function scoutOptions(s, faction) {
  const routes = [];
  planStrategicScouting(structuredClone(s), faction, { frontierValue(base, target) {
    routes.push({ base, target });
    return 0;
  } });
  return routes;
}

function planOptions(trace, order) {
  if (trace?.day !== order.createdDay) return [];
  const ready = new Set(trace.candidates.filter(c => c.kind === 'capture' && c.ready && c.score >= 0).map(c => c.target));
  return trace.admission.filter(a => a.stage === 'ready' && ready.has(a.target))
    .map(a => ({ base: a.staging, target: a.target }));
}

export function observeDirections(history, before, after) {
  const { scenarioId, day, ai } = before.campaign;
  const fronts = RULES.history.fronts[scenarioId];
  if (!fronts || (day - 1) % CAMPAIGN_TIME.daysPerTurn) return;
  const cities = new Map(before.cities.map(c => [c.id, c]));
  const anchors = fronts.flatMap(f => f.bases.filter(id => {
    const owner = cities.get(id)?.owner;
    return owner && owner !== 'neutral' && factionLord(before, owner) === f.lord;
  })).sort();
  const oldScouts = new Set(before.campaign.scouting.tasks.map(t => t.id));
  for (const faction of Object.keys(ai.factions)) {
    const lord = factionLord(before, faction);
    const front = fronts.find(f => f.lord === lord);
    if (!front || !holdsFoothold(scenarioId, lord, anchors)) continue;
    const strategy = after.campaign.ai.factions[faction]?.strategy;
    const previous = ai.factions[faction].strategy.goal;
    if (!strategy || strategy.critical ||
        (previous?.kind === 'capture' && !['complete','cancelled'].includes(previous.status)) ||
        ai.plans.some(p => p.faction === faction && !['complete','cancelled'].includes(p.phase))) continue;
    const scout = after.campaign.scouting.tasks.find(t => t.faction === faction && !oldScouts.has(t.id));
    const plan = after.campaign.ai.plans.find(p => p.faction === faction && p.createdDay === day &&
      p.phase !== 'cancelled' && strategy.goal?.planId === p.id);
    for (const action of RULES.history.actions) {
      if (history.some(h => h.lord === lord && h.action === action)) continue;
      const order = action === 'scout' ? scout : plan;
      if (!order) continue;
      const base = order.homeCity ?? order.staging;
      const choices = action === 'scout' ? scoutOptions(before, faction) : planOptions(strategy.trace.at(-1), order);
      const options = [], safe = new Map();
      for (const { base: from, target } of choices) {
        if (options.some(o => o.target === target && o.base === from)) continue;
        const city = cities.get(from);
        if (!safe.has(from)) safe.set(from, city?.owner === faction && !city.hunger && !city.payroll?.arrears &&
          !cityFoodRelief(before, city).urgent && !macroDefenseThreats(before, city).length);
        if (!safe.get(from)) continue;
        const owner = cities.get(target)?.owner;
        if (owner === 'neutral') { options.push({ base: from, target, lord: owner }); continue; }
        if (!owner || owner === faction || diplomaticProtection(before, faction, owner) ||
            diplomaticProtection(before, owner, faction)) continue;
        const other = factionLord(before, owner);
        if (front.rivals.includes(other) && !holdsFoothold(scenarioId, other, anchors)) continue;
        if (other) options.push({ base: from, target, lord: other });
      }
      const row = { day, lord, action, base, anchors, options, target: order.targetCity ?? order.target };
      if (classifyDirection(scenarioId, row)) history.push(row);
    }
  }
}
