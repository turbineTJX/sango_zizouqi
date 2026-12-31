import { RULES } from './rules.mjs';

export function holdsFoothold(scenario, lord, anchors) {
  return RULES.history.fronts[scenario]?.find(f => f.lord === lord)?.bases.some(id => anchors.includes(id)) ?? false;
}

// A decision is evidence only when it could have gone either way. The
// evaluator derives the label from the frozen reference, never from AI text.
export function classifyDirection(scenario, row) {
  if (!row || !Array.isArray(row.anchors) || !Array.isArray(row.options)) return null;
  const front = RULES.history.fronts[scenario]?.find(f => f.lord === row.lord);
  if (!front || !RULES.history.actions.includes(row.action) || !row.base ||
      !Number.isSafeInteger(row.day) || row.day < 1 || (row.day - 1) % 10 ||
      !holdsFoothold(scenario, row.lord, row.anchors) ||
      row.options.some(o => !o?.base || !o.target || !o.lord || o.lord === row.lord)) return null;
  const key = o => JSON.stringify([o.base, o.target]);
  const targets = new Map(row.options.map(o => [key(o), o.lord]));
  if (!targets.has(key(row)) || targets.size !== row.options.length) return null;
  const rivals = new Set(front.rivals.filter(id => holdsFoothold(scenario, id, row.anchors)));
  // Loss of a rival's foothold removes the reference. Do not use that
  // rival as a negative example against a second, still applicable front.
  if ([...targets.values()].some(id => front.rivals.includes(id) && !rivals.has(id))) return null;
  const relevant = Array.from(targets.values(), lord => rivals.has(lord));
  if (!relevant.includes(true) || !relevant.includes(false)) return null;
  return { aligned: rivals.has(targets.get(key(row))), lord: row.lord, action: row.action,
    day: row.day, base: row.base, target: row.target, opponent: targets.get(key(row)) };
}

// Only the first informative choice of each kind per ruler counts. A later
// rematch, a new war or a larger number of orders cannot increase the score.
function decisions(row) {
  if (!Array.isArray(row.history)) return null;
  const byActor = new Map();
  for (const item of row.history) {
    const choice = classifyDirection(row.scenario, item);
    if (!choice || choice.day > row.turns * 10) return null;
    const key = choice.lord + ':' + choice.action;
    if (byActor.has(key)) return null;
    const context = JSON.stringify([choice.day, [...item.anchors].sort(),
      item.options.map(o => JSON.stringify([o.base, o.target, o.lord])).sort()]);
    byActor.set(key, { context, choice });
  }
  return byActor;
}

export function compareDirections(a, b) {
  const left = decisions(a), right = decisions(b);
  const result = { case: a.key, matched: [], unmatched: [], gain: null };
  if (!left || !right || a.scenario !== b.scenario) return { ...result, invalid: true };
  for (const key of new Set([...left.keys(), ...right.keys()])) {
    const x = left.get(key), y = right.get(key);
    if (!x || !y || x.context !== y.context) { result.unmatched.push(key); continue; }
    const { day, lord, action } = x.choice;
    result.matched.push({ day, lord, action, baseline: x.choice, candidate: y.choice,
      delta: Number(y.choice.aligned) - Number(x.choice.aligned) });
  }
  if (result.matched.length) result.gain = result.matched.reduce((n, d) => n + d.delta, 0);
  return result;
}
