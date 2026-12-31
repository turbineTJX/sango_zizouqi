// Diagnostics are collected by the frozen observer, never by a policy.
export function retainedCities(captures, owners, endDay, days = 10) {
  const last = new Map();
  for (const c of captures) if (!last.has(c.city) || c.day >= last.get(c.city).day) last.set(c.city, c);
  return [...last.values()].filter(c => c.from !== 'neutral' && c.to !== 'neutral' &&
    c.from !== c.to && c.to === owners[c.city] && endDay - c.day >= days);
}

export function observeDay(acc, s, day) {
  const trace = acc.trace;
  for (const c of s.cities) {
    if (c.owner === 'neutral') continue;
    if (c.hunger > 0) trace.hunger.push({day,kind:'city',id:c.id,faction:c.owner});
    if (c.payroll?.arrears > 0 && !trace.arrears[c.id])
      trace.arrears[c.id] = {day,id:c.id,faction:c.owner,arrears:c.payroll.arrears};
  }
  for (const a of s.armies) {
    if (a.disbanded) continue;
    if (a.hunger > 0) trace.hunger.push({day,kind:'army',id:a.id,faction:a.faction});
    if (!a.defense && !trace.departures[a.id])
      trace.departures[a.id] = {day,id:a.id,faction:a.faction,target:a.target,task:a.task};
  }
  for (const p of s.campaign.ai.plans) {
    const old = acc.plans[p.id];
    const tasks = p.tasks.filter(t => t.id === 'assault').map(({id,refs}) => ({id,refs:[...(refs || [])]}));
    if (!old || old.phase !== p.phase || old.reason !== p.reason || JSON.stringify(old.tasks) !== JSON.stringify(tasks))
      trace.planTrace.push({day,id:p.id,faction:p.faction,target:p.target,phase:p.phase,reason:p.reason,tasks});
    acc.plans[p.id] = {phase:p.phase,createdDay:p.createdDay,deadline:p.deadline,target:p.target,faction:p.faction,reason:p.reason,tasks};
  }
  if ((day - 1) % 10 === 0) {
    const decisions = s.campaign.ai.decisions.filter(d => d.day === day);
    trace.reviews.push({day,assignments:s.campaign.domestic.assignments.length,
      transports:s.campaign.idle.filter(o => o.destination && Object.values(o.cargo || {}).some(Boolean)).length,
      decisions:decisions.map(({faction,armyId,kind,target,reason}) => ({faction,armyId,kind,target,reason}))});
  }
}

export function dailySummary(trace) {
  const cancelled = trace.planTrace.filter(p => p.phase === 'cancelled');
  return { reviews:trace.reviews.map(({decisions,...r}) => ({...r,decisions:decisions.length})),
    departures:Object.values(trace.departures).filter(d => !d.existingAtStart).length, hungerDays:trace.hunger.length,
    arrearsCities:Object.keys(trace.arrears).length, cancellations:cancelled.length,
    inspect:[...trace.hunger.slice(0,3),...Object.values(trace.arrears).slice(0,3),...cancelled.slice(0,3)] };
}

// Opportunity counts show exposure only. They cannot prove that a defect recurred.
export function windowSignals(log) {
  const start = log.metrics.startDay;
  return {
    hunger:log.metrics.cityHungerDays + log.metrics.armyHungerDays,
    battle:log.battleStarts.filter(b => !b.banditCampId && b.startedDay >= start).length,
    departure:log.metrics.newDepartures,
    transport:log.daily.filter(d => d.day > start && d.transports > 0).length,
    capture:log.captures.filter(c => c.from !== 'neutral' && c.to !== 'neutral').length,
  };
}
