import {frontlineMissions} from './faction-coordination.mjs';
import {resourceCommitments} from './resource-commitments.mjs';
import {chronicleError} from './chronicle.mjs';
import {validOccupationPayoff} from './campaign-payoff.mjs';
import {missionUnits} from '../officer-missions.mjs';
import {OFFICER_BY_ID} from '../officer-catalog.mjs';
import {queuedMarchArmy} from '../city-personnel.mjs';
const endOfLease=1000000000;
const task=(id,start,end,ids,extra={})=>({id,start,end,after:[],claims:ids.map(id=>({resource:'officer:'+id,amount:1})),conditions:[],effects:[],...extra});

export function defendingDiplomaticPost(s,army,homeCity){
 return army?.defense&&!army.disbanded&&army.location===homeCity
  &&s.campaign.battles.some(b=>!b.settled&&b.armyIds.includes(army.id));
}

function executesContractClause(s,unit){
 const m=unit.mission;
 if(m.type!=='diplomacy'||m.clauseId==null)return false;
 const contract=s.campaign.diplomacy.contracts.find(p=>p.id===m.projectId);
 const clause=contract?.clauses.find(c=>c.id===m.clauseId);
 if(!clause)return false;
 const purpose=m.purpose.replace(/^collect-/,'');
 if(purpose==='handover')return clause.kind==='city'&&clause.to===m.faction&&contract.receivers[clause.id]===unit.id;
 if(clause.from!==m.faction)return false;
 if(purpose==='evacuation'){
  // The carrier is dispatched for one captive of the ceded city. The captive
  // loses the escort link at delivery while the same officer travels home.
  if(clause.kind!=='city'||clause.cityId!==m.sourceCity||!Object.hasOwn(OFFICER_BY_ID,m.evacuationId))return false;
  return m.phase==='return'||s.campaign.domestic.people.some(t=>t.id===m.evacuationId&&t.diplomaticEscort===unit.id&&t.diplomaticLock===contract.id);
 }
 if(clause.carrierId!==unit.id)return false;
 return purpose==='prisoner'&&clause.kind==='prisoner'||purpose==='cargo'&&['grain','manpower'].includes(clause.kind);
}

// Execution records are the only authority. This projection contains no
// synthetic soldiers, speculative receipts or separately mutable inventories.
export function projectFactionTasks(s){
 const day=s.campaign.day,ai=s.campaign.ai,tasks=[],capacities={},owners=new Map(),work=new Map(),steps=[];
 const add=(id,ids,kind,refs={})=>{
  const unique=[...new Set(ids)];if(!unique.length)return;
  const t=task(id,day,endOfLease,unique,{kind,...refs});tasks.push(t);
  for(const id of unique){const rows=owners.get(id)||[];rows.push(t);owners.set(id,rows);}return t;
 };
 for(const p of ai?.plans||[])if(!['complete','cancelled','consolidate'].includes(p.phase))add('capture:'+p.id,p.officerIds,'capture',{faction:p.faction,cityId:p.staging,target:p.target});
 for(const p of ai?.concentrations||[])if(p.status==='active')add('concentration:'+p.faction+':'+p.createdDay,p.officerIds,'concentration',{faction:p.faction,cityId:p.staging,target:p.target});
 for(const m of frontlineMissions(s))add('frontline:'+m.id,m.officerIds,'frontline',{faction:m.faction,cityId:m.cityId,target:m.target});
 for(const p of ai?.supports||[])add('support:'+p.id,p.officerIds,'support',{faction:p.faction,cityId:null,target:p.target});
 for(const p of ai?.staffing||[])add('staffing:'+p.officerId,[p.officerId],'staffing',{faction:p.faction,cityId:p.cityId,target:p.cityId});
 for(const p of [...(s.campaign.diplomacy?.proposals||[]),...(s.campaign.diplomacy?.contracts||[])]){
  if(!['outbound','negotiating','pending','approved','signed'].includes(p.status))continue;
  for(const c of p.clauses)if(c.kind==='deploy'&&(p.status!=='signed'||c.status==='waiting'&&!c.armyId))add('diplomatic-deploy:'+p.id+':'+c.id,c.officerIds,'diplomatic-deploy',{faction:c.from,cityId:c.cityId,target:c.targetId});
 }
 // Physical executors retain their parent identity until a witnessed handoff.
 // Movement consumes the parent's officer claim, never a second claim.
 const execution=(id,ids,kind,refs={},compatible=()=>false)=>{
  const inherited=ids.filter(id=>(owners.get(id)||[]).some(compatible)),independent=ids.filter(id=>!inherited.includes(id));
  // A resident army may contain both officers assigned to the next operation
  // and a real remaining garrison. Project ownership per person; the physical
  // container must not claim its already-reserved members a second time.
  if(inherited.length){const parents=[...new Set(inherited.flatMap(id=>owners.get(id)||[]))].filter(compatible);steps.push({id:independent.length?id+':assigned':id,kind,officerIds:inherited,parents:parents.map(p=>p.id),...refs});}
  if(independent.length)add(id,independent,kind,refs);
 };
 for(const t of s.campaign.scouting.tasks)execution('scout:'+t.id,[t.officerId],'scout',{faction:t.faction,cityId:t.homeCity,target:t.targetCity,route:[t.location,...t.route]});
 const missions=missionUnits(s),deliveries=new Map();
 for(const u of missions)if(executesContractClause(s,u)){
  const m=u.mission,target=m.phase==='return'?m.homeCity:m.targetCity;
  const t=add('delivery:'+m.projectId+':'+m.clauseId+':'+u.id,[u.id],'diplomatic-delivery',{
   faction:m.faction,cityId:m.homeCity,target,projectId:m.projectId,clauseId:m.clauseId,
   purpose:m.purpose,phase:m.phase,route:[m.location,...m.route],
  });
  deliveries.set(u.id,t);
 }
 const suspendedDiplomats=[];
 for(const a of s.campaign.diplomacy.assignments){
  const delivery=deliveries.get(a.officerId);
  if(!a.projectId&&delivery?.faction===a.faction){
   steps.push({id:'diplomat:'+a.id,kind:'suspended-diplomat',officerIds:[a.officerId],parents:[delivery.id],cityId:a.homeCity,target:null});
   continue;
  }
  const defender=!a.projectId&&s.armies.find(b=>defendingDiplomaticPost(s,b,a.homeCity)&&b.units.some(u=>u.id===a.officerId));
  // Shared siege mobilisation temporarily suspends an unstarted embassy.
  // Preserve its appointment as a dependent continuation, not concurrent work.
  if(defender)suspendedDiplomats.push({id:'diplomat:'+a.id,kind:'suspended-diplomat',officerIds:[a.officerId],armyId:defender.id,cityId:a.homeCity,target:null});
  else execution('diplomat:'+a.id,[a.officerId],'diplomat',{faction:a.faction,cityId:a.homeCity,target:null,projectId:a.projectId});
 }
 for(const o of s.campaign.idle.filter(o=>o.destination))execution('travel:'+o.unit.id,[o.unit.id],'travel',{faction:o.faction,cityId:o.location,target:o.relayDestination||o.destination,route:[o.location,...(o.journey?.route||[])]},p=>[p.cityId,p.target].includes(o.relayDestination||o.destination));
 for(const u of missions)if(!deliveries.has(u.id)){
  const m=u.mission;
  execution('envoy:'+u.id,[u.id],'envoy',{faction:m.faction,cityId:m.homeCity,target:m.targetCity||m.target||m.destination||null},p=>
   m.type==='diplomacy'?m.purpose==='envoy'&&p.kind==='diplomat'&&p.faction===m.faction&&p.projectId===m.projectId:p.kind==='staffing'&&p.cityId===m.homeCity);
 }
 for(const a of s.armies.filter(a=>!a.disbanded))execution('army:'+a.id,a.units.map(u=>u.id),'army',{faction:a.faction,cityId:a.location,target:a.target,route:[a.travel?.from||a.location,...a.route]},p=>['capture','support','diplomatic-deploy'].includes(p.kind));
 for(const d of suspendedDiplomats)steps.push({...d,parents:[...new Set(d.officerIds.flatMap(id=>(owners.get(id)||[]).map(p=>p.id)))]});
 const orderedArmies=new Set();
 for(const q of s.campaign.domestic.orders){
  const parents=q.officerIds.flatMap(id=>owners.get(id)||[]);
  // A concrete saved child command realizes its parent's reservation once.
  const march=q.kind==='march',army=march&&q.waits?.length?queuedMarchArmy(s,q):null;
  const compatible=t=>{
   if(march&&t.faction!==q.faction)return false;
   if(march&&t.kind==='army')return army&&t.id==='army:'+army.id;
   return [t.cityId,t.target].includes(q.target);
  };
  const inherited=(!march||army&&!orderedArmies.has(army.id))&&parents.length&&q.officerIds.every(id=>(owners.get(id)||[]).some(compatible));
  if(army)orderedArmies.add(army.id);
  if(!inherited)add('order:'+q.id,q.officerIds,'order',{faction:q.faction,cityId:q.cityId,target:q.target||null});
  else steps.push({id:'order:'+q.id,kind:'order',officerIds:q.officerIds,parents:[...new Set((march?parents.filter(compatible):parents).map(p=>p.id))],cityId:q.cityId,target:q.target||null});
 }
 for(const a of s.campaign.domestic.assignments){
  if(!a.action)continue;
  const t=task('work:'+a.id,day,day+Math.max(1,Math.ceil(a.action.remaining)),[a.officerId],{kind:'paid-work',cityId:a.cityId});
  t.effects=[{key:'work-complete:'+a.officerId,value:true}];work.set(a.officerId,t);tasks.push(t);
 }
 for(const [id,rows]of owners){
  const paid=work.get(id);if(!paid)continue;
  // A staff parent's real work is its own child. Other saved departures wait
  // for that paid child to finish; estimated time alone grants no departure.
  for(const t of rows){
   t.start=Math.max(t.start,paid.end);
   if(!t.after.includes(paid.id))t.after.push(paid.id);
   t.conditions.push({key:'work-complete:'+id,value:true,source:paid.id});
  }
 }
 for(const c of s.cities){
  for(const [key,project]of [['construction',c.project],['research',c.domestic.research]])if(project){
   const resource='slot:'+c.id+':'+key;capacities[resource]=1;
   tasks.push(task('slot:'+c.id+':'+key,day,endOfLease,[],{kind:'paid-slot',claims:[{resource,amount:1}],cityId:c.id}));
  }
 }
 const reservations=[];
 for(const c of s.cities)for(const key of ['gold','grain','manpower']){
  let available=c[key];
  for(const [index,r]of resourceCommitments(s,c.id,key).entries()){
   const funded=Math.min(available,r.amount);available-=funded;
   reservations.push({id:c.id+':'+key+':'+index,cityId:c.id,key,kind:r.kind,amount:r.amount,funded,waiting:r.amount-funded});
  }
  capacities['stock:'+c.id+':'+key]=c[key];
  for(const r of reservations.filter(r=>r.cityId===c.id&&r.key===key&&r.funded))tasks.push(task('reserve:'+r.id,day,endOfLease,[],{kind:'stock-reservation',claims:[{resource:'stock:'+c.id+':'+key,amount:r.funded}]}));
 }
 return {version:1,tasks,steps,capacities,reservations};
}
export function validateTurnPlan(p,day,fail){
 const int=n=>Number.isSafeInteger(n)&&n>=0;
 fail(p&&p.version===1&&int(p.day)&&p.day>0&&p.day<=day&&int(p.revision)&&p.revision>0&&p.status==='authorized');
 fail(Array.isArray(p.modules)&&p.modules.every(x=>typeof x==='string')&&Array.isArray(p.actions)&&p.actions.length<=2048&&Array.isArray(p.rejected)&&p.rejected.length<=128);
 for(const a of p.actions)fail(int(a.sequence)&&typeof a.name==='string'&&typeof a.module==='string'&&Array.isArray(a.officerIds)&&a.officerIds.every(x=>typeof x==='string')&&Array.isArray(a.changes)&&a.changes.every(r=>typeof r.cityId==='string'&&['gold','grain','manpower'].includes(r.key)&&Number.isSafeInteger(r.delta)));
 fail(p.ledger?.version===1&&Array.isArray(p.ledger.tasks)&&p.ledger.tasks.length<10000&&p.ledger.capacities&&Array.isArray(p.ledger.reservations));
 fail(!chronicleError(p.ledger.tasks,p.ledger.capacities));
 fail(Array.isArray(p.effects)&&p.effects.every(e=>typeof e.module==='string'&&Array.isArray(e.changes)));
 if(p.methods!==undefined){
  fail(Array.isArray(p.methods)&&p.methods.length<=256);
  for(const m of p.methods){
   fail(['capture','observe-to-decide'].includes(m.kind)&&typeof m.faction==='string'&&typeof m.staging==='string'&&typeof m.target==='string'&&typeof m.reason==='string');
   if(m.kind==='capture')fail(validOccupationPayoff(m.payoff));
   else fail(typeof m.taskId==='string'&&typeof m.continued==='boolean'&&m.evidence&&['attackPower','reportedDefense','uncertainDefense','scoreIfConfirmed'].every(k=>Number.isFinite(m.evidence[k]))&&validOccupationPayoff(m.evidence.payoffIfConfirmed));
  }
 }
 const ids=new Set(p.ledger.tasks.map(t=>t.id));
 fail(Array.isArray(p.ledger.steps));
 for(const step of p.ledger.steps){
  fail(typeof step.id==='string'&&Array.isArray(step.parents)&&step.parents.length>0&&step.parents.every(id=>ids.has(id))&&Array.isArray(step.officerIds));
  for(const id of step.officerIds)fail(step.parents.some(parent=>p.ledger.tasks.find(t=>t.id===parent)?.claims.some(c=>c.resource==='officer:'+id)));
 }
 for(const r of p.ledger.reservations)fail(int(r.amount)&&int(r.funded)&&int(r.waiting)&&r.amount===r.funded+r.waiting);
}
