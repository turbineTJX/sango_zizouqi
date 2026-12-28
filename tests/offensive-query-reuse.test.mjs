import test from 'node:test';
import assert from 'node:assert/strict';
import {planningFront} from './helpers/strategic-planning.mjs';
import {officeScenario,commanderId} from './helpers/office-petitions.mjs';
import {servingPeople} from '../serving-people.mjs';
import {plannedCombatForce} from '../ai-policy/faction-assessment.mjs';
import {rankOfficerCandidates} from '../officer-recommendation.mjs';
import {offensiveFacts,evaluateOffensive,planStrategicAI} from '../strategic-ai.mjs';
import {registerStrategicAlgorithm} from '../strategic-algorithms.mjs';
import {predictAttritionV3} from '../strategic-algorithm-defaults.mjs';
import {blockedOperation,fundedOperationAdvantage} from '../ai-policy/operation-risk.mjs';
import {recoveryAdvantageRequirement} from '../strategic-recovery.mjs';
import {temperamentAdvantage,temperamentTolerance} from '../strategic-temperament.mjs';
import {cityReserve} from '../talent-core.mjs';
import {withPlanningQueries} from '../planning-queries.mjs';
import {initializeVision,updateVision} from '../strategic-vision.mjs';
import {serializeCampaign} from '../strategic-campaign.mjs';

test('缺粮时只在攻守优势的上下限给出相同结论时跳过战后预算',()=>{
 const day=91,ratio=1.7,defense=3010.47;
 const facts={supply:{feasible:false},intelligence:{known:true,observedDay:day},day,defense,men:10000,sourcesSupplied:true};
 const normal=temperamentTolerance(null,0,{feasible:true});
 const check=(power,tolerance=normal)=>blockedOperation({...facts,fieldPower:power},ratio,tolerance);
 assert.equal(check(defense*1.2),'weak');
 assert.equal(check(defense*ratio),null);
 assert.equal(check(defense*ratio+.001),'carry');
 assert.equal(blockedOperation({...facts,supply:{feasible:true},fieldPower:0},ratio,normal),null);
 for(const observedDay of [1,day])for(const personality of [1,3,4]){
  facts.intelligence.observedDay=observedDay;
  const intent={willing:true,personality},maximum=temperamentTolerance(intent,0,{feasible:true});
  for(const currentCoverage of [0,1,1.25,1.75,2,5])for(const estimatedLosses of [0,5500,5501]){
   const recovery={feasible:currentCoverage>=1,currentCoverage,projectedCoverage:2};
   const tolerance=temperamentTolerance(intent,estimatedLosses/facts.men,recovery);
   const base=temperamentAdvantage(recoveryAdvantageRequirement(ratio,recovery,facts.intelligence,day),tolerance);
   const required=fundedOperationAdvantage(base,{facts,recovery,prediction:{estimatedLosses}});
   const limit=defense*required;
   for(const power of [0,limit-.001,limit,limit+.001,2*defense]){
    const decision=check(power,maximum);
    if(decision)assert.equal(decision,power<=limit?'weak':'carry');
   }
  }
 }
});

test('过时军情下按原顺序复核侦察与粮道，完整逐案推演与快速判定的存档一致',t=>{
 // Same predictor under an extension ID forces a complete assessment for
 // every candidate. Only the recorded predictor ID differs between runs.
 const id='test-full-attrition-v3',seen=[];
 t.after(registerStrategicAlgorithm('battlePredictor',{id,run(input){
  const f=input.facts;
  if(f.faction==='yuan')seen.push({fresh:f.intelligence.observedDay===f.day,feasible:f.supply.feasible});
  return predictAttritionV3(input);
 }}));
 for(const distance of [100,200,240]){
  seen.length=0;
  const {s,home,target}=planningFront();
  target.gold=target.manpower=0;
  for(const u of target.units)u.troops=500;
  s.roadSegments[[home.id,target.id].sort().join(':')].distance=distance;
  initializeVision(s);
  target.x=150;s.campaign.day=91;s.turn=10;updateVision(s);
  const reference=structuredClone(s),original=s.campaign.ai.algorithms.battlePredictor;
  reference.campaign.ai.algorithms.battlePredictor=id;
  planStrategicAI(s);planStrategicAI(reference);
  assert.ok(seen.some(x=>!x.fresh&&!x.feasible));
  assert.equal(seen.some(x=>x.fresh&&x.feasible),distance<240);
  assert.equal(seen.some(x=>x.fresh&&!x.feasible),distance>=200);
  const expected=serializeCampaign(reference).replaceAll('"battlePredictor":"'+id+'"','"battlePredictor":"'+original+'"');
  assert.ok(serializeCampaign(s)===expected,'路线长度 '+distance);
 }
});

test('军团长与军师按本次编组、出兵城和武将实际能力独立推荐',()=>{
 const s=officeScenario(),people=servingPeople(s);
 const home=s.cities.find(c=>c.id==='xuchang'),other=s.cities.find(c=>c.id==='ye');
 const cao=people.get('cao').unit,zhang=people.get(commanderId).unit;
 // A closer race lets the command petition decide only in its own faction.
 const trial={...cao,leadership:cao.leadership-4,intellect:1};
 const groups=[[home,[cao,zhang]],[home,[trial,zhang]],[other,[trial,zhang]],[home,[zhang]],[home,[zhang,cao]]];
 const ranked=([c,units])=>['leader','advisor'].map(role=>rankOfficerCandidates(s,units,{task:'role',role,city:c.id})[0].unit.id);
 const expected=groups.map(ranked);
 assert.notEqual(expected[0][1],expected[1][1]);
 assert.notEqual(expected[1][0],expected[2][0]);
 function roles([c,units]){
  const {leader,advisor}=plannedCombatForce(s,c,units);
  return [leader,advisor];
 }
 assert.deepEqual(withPlanningQueries(s,()=>groups.map(roles)),expected);
 s.campaign.stipends[commanderId].career.request=null;
 const updated=withPlanningQueries(s,()=>roles(groups[1]));
 assert.deepEqual(updated,ranked(groups[1]));
 assert.notEqual(updated[0],expected[1][0]);
});

test('同旬比较不同敌国和留守人数与逐项评估一致，缺粮后重新判断',()=>{
 const {s,home,target,rear}=planningFront();
 s.campaign.diplomacy.wars['cao:yuan'].active=false;
 rear.owner=rear.domestic.owner='sunce';initializeVision(s);
 const propose=(target,count)=>({faction:home.owner,staging:home,target,
  groups:[{c:home,units:home.units.slice(0,count),days:0}],assaultDays:1,siegeDays:2});
 const plans=[propose(target,5),propose(rear,5),propose(target,3)];
 const before=serializeCampaign(s);
 const assess=p=>({source:offensiveFacts(s,p).facts.sources[0],decision:evaluateOffensive(s,p)});
 const expected=plans.map(assess);
 assert.notEqual(expected[0].source.defenseNeed,expected[1].source.defenseNeed);
 assert.notEqual(expected[0].source.remainingPower,expected[2].source.remainingPower);
 assert.deepEqual(withPlanningQueries(s,()=>plans.map(assess)),expected);
 assert.equal(serializeCampaign(s),before);
 assert.equal(expected[0].decision.accepted,true);
 home.grain=0;
 assert.equal(withPlanningQueries(s,()=>evaluateOffensive(s,plans[0])).accepted,false);
});

test('同城预算试算互不覆盖，确认预留和待发运输后重新计入',()=>{
 const {s,home,rear}=planningFront(),gold=home.gold,initial=cityReserve(s,home);
 const trial={...home,budget:{...home.budget,goldReserve:home.budget.goldReserve+200}};
 const read=()=>withPlanningQueries(s,()=>[home,trial,rear,home].map(c=>cityReserve(s,c)));
 const other=cityReserve(s,rear);
 assert.deepEqual(read(),[initial,initial+200,other,initial]);
 home.budget.goldReserve+=100;
 s.campaign.domestic.orders.push({kind:'transfer',faction:home.owner,cityId:home.id,target:rear.id,
  officerIds:[home.units[0].id],cargo:{gold:400,grain:0,manpower:0}});
 assert.deepEqual(read(),[initial+500,initial+600,other,initial+500]);
 assert.equal(home.gold,gold);
});
