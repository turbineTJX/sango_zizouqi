import test from 'node:test';
import assert from 'node:assert/strict';
import {planningFront} from './helpers/strategic-planning.mjs';
import {officeScenario,commanderId} from './helpers/office-petitions.mjs';
import {servingPeople} from '../serving-people.mjs';
import {plannedCombatForce} from '../ai-policy/faction-assessment.mjs';
import {rankOfficerCandidates} from '../officer-recommendation.mjs';
import {offensiveFacts,evaluateOffensive} from '../strategic-ai.mjs';
import {cityReserve} from '../talent-core.mjs';
import {withPlanningQueries} from '../planning-queries.mjs';
import {initializeVision} from '../strategic-vision.mjs';
import {serializeCampaign} from '../strategic-campaign.mjs';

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
