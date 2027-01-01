import test from 'node:test';
import assert from 'node:assert/strict';
import {relationshipInfo,relationshipScore,relationshipKey} from '../relationships.mjs';
import {newCampaign,serializeCampaign} from '../strategic-campaign.mjs';
import {servingPeople,withServingPeopleQueries} from '../talent-core.mjs';
import {intelligenceWorld,cityVisible} from '../strategic-vision.mjs';
import {campaignRoutesFrom,findCampaignRoute} from '../campaign-routes.mjs';
import {withRoadQueries,cityRoads,adjacentCityPath} from '../road-network.mjs';
import {campaignRoads,chosenRoad,roadCost,withRoadMetricQueries,inheritRoadMetricQueries,roadNeighborMap} from '../road-metrics.mjs';
import {cityBudget,cityGoldCommitment,withCityBudgetQueries} from '../city-budget.mjs';
import {citySupplyBudgets,forecastArmySupply,withCitySupplyQueries} from '../city-logistics.mjs';
import {actionCandidates,withDomesticCandidateQueries} from '../domestic.mjs';
import {diplomaticProtection,factionsAllied,withDiplomaticQueries} from '../diplomacy-relations.mjs';

test('catalogue relationship indexing keeps returned arrays detached and saved scores and types live',()=>{
 const scores={},types={},key=relationshipKey('cao','dian'),initial=relationshipInfo('cao','dian',scores,types);
 initial.sourceTypes.push('spouse');assert.ok(!relationshipInfo('cao','dian').sourceTypes.includes('spouse'));
 for(const [type,score]of [['ordinary',50],['friendly',65],['disliked',0]]){types[key]=type;scores[key]=score;assert.equal(relationshipScore('cao','dian',scores,types),score);assert.equal(relationshipInfo('cao','dian',scores,types).score,score);}
 delete scores[key];assert.equal(relationshipScore('cao','dian',scores,types),20);assert.equal(relationshipKey('dian','cao'),key);
});

test('person query scopes isolate fog perspectives, leave state untouched and expire after moves or throws',()=>{
 const s=newCampaign(217,'guandu-200'),hidden=s.cities.find(c=>c.owner==='yuan'&&c.units.length&&!cityVisible(s,c.id,'cao')),id=hidden.units[0].id,before=serializeCampaign(s);
 withServingPeopleQueries(()=>{const root=servingPeople(s),own=intelligenceWorld(s,'cao'),enemy=intelligenceWorld(s,'yuan');assert.equal(servingPeople(s),root);assert.ok(root.has(id));assert.ok(!servingPeople(own).has(id));assert.ok(servingPeople(enemy).has(id));});assert.equal(serializeCampaign(s),before);
 const city=s.cities.find(c=>c.owner==='cao'&&c.units.length),unit=city.units.shift(),target=s.cities.find(c=>c.owner==='cao'&&c.id!==city.id);target.units.push(unit);
 assert.equal(withServingPeopleQueries(()=>servingPeople(s)).get(unit.id).location,target.id);
 assert.throws(()=>withServingPeopleQueries(()=>{servingPeople(s);throw Error('closed');}),/closed/);
 target.units.pop();city.units.unshift(unit);assert.equal(servingPeople(s).get(unit.id).location,city.id);
});

test('a road scope indexes geometry on demand and uses one adjacency map for costs and paths',()=>{
 let reads=0;
 const s={cities:[{id:'east'},{id:'west'}],get roads(){reads++;return [['east','west']];},roadSegments:{'east:west':{distance:17}}};
 withRoadMetricQueries(s,()=>{
  assert.equal(reads,0);
  assert.deepEqual(roadNeighborMap(s).get('east'),['west']);
  assert.ok(Number.isFinite(roadCost(s,'west','east')));
  assert.equal(roadCost(s,'east','north'),Infinity);
  assert.equal(reads,1);
 });
});

test('direct road lookups in projected worlds reuse the public map only during the original read',()=>{
 let reads=0,distance=17;
 const s={cities:[{id:'east'},{id:'west'},{id:'north'}],roads:[['east','west']],
  roadSegments:{get 'east:west'(){reads++;return {distance};}}};
 const view=inheritRoadMetricQueries(s,{...s});
 const expected=campaignRoads(s,'east','west');
 assert.ok(expected.length);
 assert.throws(()=>withRoadMetricQueries(s,()=>{
  const roads=campaignRoads(s,'east','west'),firstReads=reads;
  roads[0].cost=0;
  const choice=chosenRoad(view,'west','east');
  const cost=choice.cost;choice.cost=0;
  assert.deepEqual(campaignRoads(view,'west','east'),expected);
  assert.equal(roadCost(view,'east','west'),cost);
  assert.equal(reads,firstReads,'consulting a view does not read the same segment again');
  assert.equal(roadCost(view,'east','north'),Infinity);
  throw Error('end query');
 }),/end query/);
 distance=48;
 assert.notDeepEqual(campaignRoads(view,'east','west'),expected);
 s.roads.length=0;
 assert.equal(withRoadMetricQueries(s,()=>chosenRoad(view,'west','east')),null);
});

test('public road queries may share geometry across fog views while returning detached paths',()=>{
 const s=newCampaign(217,'guandu-200'),[a,b]=cityRoads(s)[0],expected=adjacentCityPath(s,a,b),before=serializeCampaign(s);
 withRoadQueries(s,()=>{for(const faction of ['cao','yuan']){const view=intelligenceWorld(s,faction);assert.deepEqual(adjacentCityPath(view,a,b),expected);adjacentCityPath(view,a,b).pop();assert.deepEqual(adjacentCityPath(view,a,b),expected);}});
 assert.equal(serializeCampaign(s),before);
});

test('budget scopes distinguish counterfactual cities and supply forecasts and detach their results',()=>{
 const s=newCampaign(217,'guandu-200'),c=s.cities.find(c=>c.owner==='cao'),supplies=citySupplyBudgets(s),forecast=forecastArmySupply(s,{supplies}),options={supplies,supplyForecast:forecast,includeWork:false};
 const expected=cityBudget(s,c,options),gold=cityGoldCommitment(s,c),other=structuredClone(forecast);other.cities[c.id].grain+=100;
 const counterfactual=cityBudget(s,c,{...options,supplyForecast:other}),clone={...c,gold:c.gold+123},cloneExpected=cityBudget(s,clone,options),before=serializeCampaign(s);
 withCityBudgetQueries(()=>{assert.deepEqual(cityBudget(s,c,options),expected);cityBudget(s,c,options).stocks.gold=0;assert.deepEqual(cityBudget(s,c,options),expected);assert.deepEqual(cityBudget(s,c,{...options,supplyForecast:other}),counterfactual);assert.deepEqual(cityBudget(s,clone,options),cloneExpected);assert.deepEqual(cityGoldCommitment(s,c),gold);});assert.equal(serializeCampaign(s),before);
 assert.throws(()=>withCityBudgetQueries(()=>{cityBudget(s,c,options);throw Error('closed');}),/closed/);c.gold+=1;assert.equal(cityBudget(s,c,options).stocks.gold,c.gold);
});

test('domestic candidate scopes keep synthetic assignment identity and detached picks',()=>{
 const s=newCampaign(217,'guandu-200'),c=s.cities.find(c=>c.owner==='cao'&&c.units.length),a={cityId:c.id,officerId:c.units[0].id,direction:'commerce',lastKey:null,failures:0};
 const expected=actionCandidates(s,a),before=serializeCampaign(s);
 withDomesticCandidateQueries(()=>{assert.deepEqual(actionCandidates(s,a),expected);const picks=actionCandidates(s,a);if(picks.length)picks[0].score=-999;picks.push({key:'private'});assert.deepEqual(actionCandidates(s,a),expected);assert.deepEqual(actionCandidates(s,structuredClone(a)),expected);});assert.equal(serializeCampaign(s),before);
 assert.throws(()=>withDomesticCandidateQueries(()=>{actionCandidates(s,a);throw Error('closed');}),/closed/);c.gold=0;assert.deepEqual(withDomesticCandidateQueries(()=>actionCandidates(s,a)),actionCandidates(s,a));
});

test('supply query families keep projected worlds separate and release all caches on invalid input',()=>{
 const s=newCampaign(217,'guandu-200'),views=['cao','yuan'].map(f=>intelligenceWorld(s,f)),expected=views.map(v=>citySupplyBudgets(v));
 withCitySupplyQueries(s,()=>{for(const [i,view]of views.entries()){assert.deepEqual(citySupplyBudgets(view),expected[i]);assert.equal(citySupplyBudgets(view),citySupplyBudgets(view));}assert.notEqual(citySupplyBudgets(views[0]),citySupplyBudgets(views[1]));});
 assert.throws(()=>withCitySupplyQueries(null,()=>{}));assert.notEqual(citySupplyBudgets(s),citySupplyBudgets(s));
});

test('live treaty queries preserve contract identity, separate worlds and expire on day changes or exceptions',()=>{
 const clause={kind:'alliance',from:'cao',to:'yuan',status:'active',effectiveDay:2,untilDay:5};
 const contract={status:'signed',factions:['cao','yuan'],clauses:[clause]};
 const s={campaign:{day:5,diplomacy:{contracts:[contract]}}},other=structuredClone(s);other.campaign.diplomacy.contracts[0].status='cancelled';
 withDiplomaticQueries(()=>{const found=diplomaticProtection(s,'cao','yuan');assert.equal(found.p,contract);assert.equal(found.c,clause);assert.equal(factionsAllied(s,'cao','yuan'),true);assert.equal(diplomaticProtection(other,'cao','yuan'),undefined);});
 s.campaign.day=6;assert.equal(withDiplomaticQueries(()=>diplomaticProtection(s,'cao','yuan')),undefined);
 s.campaign.day=5;assert.throws(()=>withDiplomaticQueries(()=>{diplomaticProtection(s,'cao','yuan');throw Error('closed');}),/closed/);
 clause.status='expired';assert.equal(withDiplomaticQueries(()=>factionsAllied(s,'cao','yuan')),false);
});

test('batch routing preserves forward tie breaks, trails, permissions and fresh arrays',()=>{
 const s=newCampaign(417,'jiange-263',undefined,{allAI:true});
 const before=serializeCampaign(s),destinations=[...s.cities,...s.junctions].map(c=>c.id);
 const from=s.cities.find(c=>c.owner==='caohuan').id;
 for(const world of [s,intelligenceWorld(s,'caohuan')]){
  for(const faction of ['caohuan',null]){
   const routes=campaignRoutesFrom(world,from,destinations,faction);
   for(const id of destinations)assert.deepEqual(routes.get(id)??null,findCampaignRoute(world,from,id,faction));
   assert.deepEqual(routes.get(from),[]);
   routes.get(from).push('changed');assert.deepEqual(findCampaignRoute(world,from,from,faction),[]);
  }
 }
 assert.equal(serializeCampaign(s),before);
 const cities=['a','b','c','d'].map(id=>({id,owner:'us'}));
 const roads=[['a','c'],['c','d'],['a','b'],['b','d'],['a','d']];
 const world={cities,roads,roadSegments:Object.fromEntries(roads.map(e=>[e.join(':'),{distance:10}]))};
 world.roadSegments['a:d']={distance:1000,trail:true};
 assert.deepEqual(campaignRoutesFrom(world,'a',['d']).get('d'),['d']);
 world.roadSegments['a:d'].trail=false;
 assert.deepEqual(campaignRoutesFrom(world,'a',['d']).get('d'),['b','d']);
 assert.equal(campaignRoutesFrom(world,'a',['d'],null,'no-such-road').size,0);
 assert.equal(campaignRoutesFrom(world,'missing',['d']).size,0);
});
