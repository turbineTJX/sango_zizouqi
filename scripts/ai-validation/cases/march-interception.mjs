import assert from 'node:assert/strict';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

// Use the same short road for early contact and contact near a turn boundary.
// Both orders are real. The common clock determines casualties and recovery.
export async function exercise({source}){
 const load=file=>import(pathToFileURL(join(source,file)));
 const {planningFront}=await load('tests/helpers/strategic-planning.mjs');
 const {launchExpedition,beginExecution,advanceCampaignDay,activeBattles,chooseEncounter,serializeCampaign,holdCampaignArmy}=await load('strategic-campaign.mjs');
 const {makeOfficer}=await load('engine.mjs');
 const men=a=>a.units.reduce((n,u)=>n+u.troops,0);
 function intercept(contactDay){
  const {s,home,target}=planningFront();
  Object.assign(home,{grain:50000,gold:30000,manpower:30000});
  target.manpower=0;
  assert.equal(launchExpedition(s,{cityId:target.id,officerIds:['cao'],leader:'cao',advisor:'cao',target:home.id,policy:'auto'},{faction:'cao'}),null);
  assert.equal(beginExecution(s),null);
  const column=s.armies.find(a=>a.faction===home.owner&&a.target===target.id);
  const plan=s.campaign.ai.plans.find(p=>p.faction===home.owner&&p.target===target.id&&p.phase==='attack');
  assert.ok(column&&plan);
  const initial=men(column);
  assert.ok(initial>=10000);
  if(contactDay>1)for(const a of s.armies)a.cooldownDay=contactDay;
  for(let i=0;i<20&&!s.campaign.battles.some(b=>b.kind==='field'&&b.settled);i++){
   for(const r of activeBattles(s))if(r.awaiting)assert.equal(chooseEncounter(s,r.id,false),null);
   advanceCampaignDay(s);
  }
  const battle=s.campaign.battles.find(b=>b.kind==='field'&&b.armyIds.includes(column.id));
  assert.equal(battle?.battle.sides[battle.report?.winner]?.faction,home.owner);
  assert.equal(battle.endedDay,contactDay);
  assert.ok(men(column)>initial*.9&&men(column)<initial);
  const before=battle.armies.find(a=>a.id===column.id);
  assert.equal(before.target,target.id);
  assert.equal(column.cooldownDay,contactDay+2);
  assert.equal(column.target,target.id);
  assert.deepEqual(column.route,before.route);
  assert.deepEqual(column.travel,before.travel);
  advanceCampaignDay(s);
  assert.equal(s.campaign.day,column.cooldownDay);
  assert.deepEqual(column.travel,before.travel);
  return {s,home,target,column,plan,battle,before};
 }

 const early=intercept(1);
 assert.equal(early.s.campaign.phase,'executing');
 advanceCampaignDay(early.s);
 const checks={resumesInSameTurn:early.s.campaign.battles.some(b=>b.kind==='siege'&&b.cityId===early.target.id&&b.armyIds.includes(early.column.id))};
 const {s,home,target,column,plan,battle,before}=intercept(9);
 assert.equal(s.campaign.day,11);
 assert.equal(s.campaign.phase,'planning');
 const snapshot=serializeCampaign(s),army=w=>w.armies.find(a=>a.id===column.id);
 function review(edit){
  const w=JSON.parse(snapshot);
  edit?.(w,army(w));
  assert.equal(beginExecution(w),null);
  return w;
 }
 const remaining=men(column),supply=column.supply;
 assert.equal(beginExecution(s),null);
 checks.resumesOriginalAssault=plan.phase==='attack'&&column.target===target.id&&column.route.length===1&&column.route[0]===target.id;
 checks.keepsPositionAndResources=column.travel?.progress===before.travel.progress&&column.travel.from===before.travel.from&&men(column)===remaining&&column.supply===supply;
 checks.deterministicReview=serializeCampaign(s)===serializeCampaign(review());
 advanceCampaignDay(s);
 checks.reachesSiege=s.campaign.battles.some(b=>b.kind==='siege'&&b.cityId===target.id&&b.armyIds.includes(column.id));

 // Change only the next review's conditions, retaining the same field victory.
 const reinforced=review(w=>{
  const city=w.cities.find(c=>c.id===target.id);
  for(const id of ['liao','person-99','person-433','person-396','person-516','person-186'])
   city.units.push({...makeOfficer(id,4000,city.units.length,3),homeCity:city.id});
 });
 const starving=review((w,a)=>{a.hunger=1;a.supply=0;});
 const held=review((w,a)=>assert.equal(holdCampaignArmy(w,a.id,{faction:home.owner}),null));
 // An interrupted column has no active order. Only a matching battle record
 // can authorize a restart, independently of the normal retained-order case.
 function regroup(a){a.task='整队';a.route=[];a.target=null;}
 const interrupted=review((w,a)=>regroup(a));
 const stale=review((w,a)=>{regroup(a);a.cooldownDay++;});
 const otherOrder=review((w,a)=>{
  regroup(a);
  const original=w.campaign.battles.find(r=>r.id===battle.id).armies.find(o=>o.id===a.id);
  original.target=home.id;original.route=[home.id];
 });
 checks.strongerDefenseStopsAssault=army(reinforced).target===home.id;
 checks.hungerStopsAssault=army(starving).target===home.id;
 checks.holdOrderRespected=army(held).stationary&&!army(held).route.length;
 checks.matchingRestart=army(interrupted).target===target.id;
 checks.noUnrelatedRestart=army(stale).target!==target.id&&army(otherOrder).target!==target.id;
 return checks;
}
