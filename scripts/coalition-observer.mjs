// A battle side is a tactical proxy. The strategic contingents retain their
// own flags in encounter.armies even after their settlement or withdrawal.
function agreements(s,day){
 const rows=[];
 for(const p of s.campaign.diplomacy?.contracts??[]){
  if(p.status!=='signed'||!Number.isInteger(p.signedDay)||p.signedDay<1||p.signedDay>day)continue;
  for(const c of p.clauses){
   if(!c.enemy||c.from===c.to||![c.from,c.to].every(f=>p.factions.includes(f))||p.factions.includes(c.enemy))continue;
   if(c.kind==='alliance'){
    if(c.status!=='active'||!(c.effectiveDay<=day&&day<=c.untilDay))continue;
   }else if(c.kind==='deploy'){
    // A signed intention is insufficient. Look for the actual dispatched
    // column, not an arbitrary visiting army from the same faction.
    const a=s.armies?.find(a=>a.id===c.armyId&&!a.disbanded&&a.faction===c.from),t=a?.diplomaticTask;
    if(!t||t.contractId!==p.id||t.clauseId!==c.id||t.recipient!==c.to||t.enemy!==c.enemy||t.ending||t.untilDay<day)continue;
   }else continue;
   rows.push({contract:p.id,clause:c.id,kind:c.kind,from:c.from,to:c.to,enemy:c.enemy,signedDay:p.signedDay,
    ...(c.kind==='deploy'?{army:c.armyId,target:c.targetId}:{})});
  }
 }
 return rows;
}

// Frame rows are deltas. A reserve that never entered, a force still on
// the road, or two detachments active at disjoint times cannot make a joint
// engagement. Only use frames which led to an actual combat step.
function* deployments(r,after){
 const troops=new Map(),armies=new Map(r.armies.map(a=>[a.id,a]));
 for(const side of r.battle.sides)for(const u of side.units)troops.set(u.id,u);
 const active=new Map();
 for(const frame of r.replay?.frames??[]){
  if(frame.tick>=r.battle.tick)break;
  for(const [id,side,,,hp,,,status] of frame.units){
   const u=troops.get(id)??r.templates?.[id],a=armies.get(u?.armyId);
   if(!a||u.isDecoy||u.cityGuard||u.arrivalConfirmed===false||u.arrivalTick>frame.tick||status!=='active'||hp<=0)active.delete(id);
   else active.set(id,{side,a});
  }
  if(frame.tick<after)continue;
  const sides=[new Map(),new Map()];
  const columns=new Map();
  for(const {side,a} of active.values()){
   columns.set(a.id,a);
   if(!sides[side].has(a.faction)||a.diplomaticTask)sides[side].set(a.faction,a);
  }
  if(sides.every(group=>group.size))yield {sides,columns,tick:frame.tick};
 }
}

export function coalitionObserver(s,report,prior,name){
 const sites=new Map([...s.cities,...s.junctions??[]].map(c=>[c.id,c]));
 const ticks=new Map(s.campaign.battles.map(r=>[r.id,r.battle.tick]));
 report.coalitions??=[];
 report.fronts??=[];
 // Contracts and armies may leave the live registry during settlement.
 const offset=(report.startDay??1)-1;
 let next=offset+report.elapsed+1,previous=agreements(s,next);
 return ()=>{
  const day=offset+report.elapsed,terms=agreements(s,day);
  if(day!==next)previous=[];
  const pledges=[...previous,...terms.filter(t=>!previous.some(p=>p.contract===t.contract&&p.clause===t.clause))];
  next=day+1;previous=agreements(s,next);
  for(const r of s.campaign.battles){
   if(r.banditCampId||r.settled&&r.endedDay!==day||!r.armies?.length)continue;
   const after=ticks.get(r.id)??0;
   ticks.set(r.id,r.battle.tick);
   const factions=new Set(r.armies.map(a=>a.faction));
   const relevant=pledges.filter(t=>factions.has(t.enemy)&&(factions.has(t.from)||factions.has(t.to)));
   if(factions.size<3&&!relevant.length)continue;
   const site=sites.get(r.cityId);
   const base={id:r.id,day,startedDay:r.startedDay,name:r.name,cityId:r.cityId,site:site?.name,province:site?.province,
    kind:r.kind,terrain:r.battle.terrain,attackSide:r.attackSide};
   const company=a=>{
    const lord=prior(a.faction),task=a.diplomaticTask;
    return {faction:a.faction,lord,ruler:lord?name(lord):null,army:a.id,
     ...(task?{aid:{contract:task.contractId,recipient:task.recipient,enemy:task.enemy}}:{})};
   };
   for(const {sides,columns,tick} of deployments(r,after)){
    if(sides.some(g=>g.size>=2)&&!report.coalitions.some(e=>e.id===r.id&&e.sides.every((row,i)=>row.length===sides[i].size&&
     row.every(x=>sides[i].has(x.faction)&&prior(x.faction)===x.lord)))){
     report.coalitions.push({...base,tick,sides:sides.map(g=>[...g.values()].map(company))});
    }
    for(const t of relevant){
     const side=sides.findIndex(g=>g.has(t.enemy));
     if(side<0)continue;
     for(const f of [t.from,t.to]){
      if(!sides[1-side].has(f))continue;
      const a=t.kind==='deploy'&&f===t.from?columns.get(t.army):sides[1-side].get(f);
      if(!a||a.faction!==f)continue;
      if(report.fronts.some(e=>e.id===r.id&&e.actor.faction===f&&e.term.contract===t.contract&&
       e.term.clause===t.clause&&e.actor.lord===prior(f)&&e.enemy.lord===prior(t.enemy)))continue;
      report.fronts.push({...base,tick,actor:company(a),enemy:company(sides[side].get(t.enemy)),term:t});
     }
    }
   }
  }
 };
}
