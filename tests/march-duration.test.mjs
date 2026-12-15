import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,findCampaignRoute,orderCampaignArmy,beginExecution,advanceCampaignDay,advanceCampaignStep,serializeCampaign,validateCampaign} from './helpers/auto-domestic-campaign.mjs';
import {movementPoints,marchItinerary,remainingMarchDays,roadCost,roadDistance,chosenRoad} from '../strategic-movement.mjs';
import {strategicTravelDays} from '../strategic-ai.mjs';
import {fieldFromCity} from './helpers/field-campaign.mjs';
import {initializeTacticLearning} from '../tactic-learning.mjs';
import {resourceRecipe} from '../scripts/resource-recipe.mjs';

for(const type of ['spear','cavalry','siege']){
 test(`${type} march forecasts match actual arrival and deterministic continuation`,()=>{
  const s=newCampaign(217,'guandu-200','force-7'),home=s.cities.find(c=>c.id==='town-30');
  assert.ok(home.units.length,'journey starts at the faction’s actual opening garrison');
  const a=fieldFromCity(s,home.id,{ids:[home.units[0].id]});
  resourceRecipe(a.units[0],type);
  a.units[0].equipment.ship='ship'; // Xiangyang lies across the Han from Xinye.
  initializeTacticLearning(a.units[0],s.seed);
  a.morale=80;a.hunger=0;
  assert.equal(orderCampaignArmy(s,a.id,'runan'),null);
  const trip=marchItinerary(s,a.location,a.route,a),expected=trip.days;
  assert.ok(Number.isFinite(expected)&&expected>0);assert.equal(strategicTravelDays(s,a,a.route),expected);
  let restored;
  for(let day=1;day<=expected;day++){
   // Isolate the journey from unrelated AI orders, retaining real supply,
   // daily movement, occupation and save validation.
   for(const state of [s,restored].filter(Boolean)){
    state.campaign.ai.lastPlanDay=state.campaign.day;
    if(state.campaign.phase==='planning')beginExecution(state);
    if(day===2){advanceCampaignStep(state);}
   }
   if(day===2)restored=validateCampaign(JSON.parse(serializeCampaign(s)));
   for(const state of [s,restored].filter(Boolean))advanceCampaignDay(state);
   if(restored)assert.equal(serializeCampaign(s),serializeCampaign(restored));
   if(day<expected){assert.notEqual(a.location,'runan');assert.ok(a.route.length||a.travel);assert.equal(s.cities.find(c=>c.id==='runan').owner,'neutral');}
  }
  assert.equal(a.location,'runan');assert.equal(a.travel,null);
  assert.equal(s.campaign.day,expected+1);assert.equal(s.cities.find(c=>c.id==='runan').owner,a.faction);
  validateCampaign(JSON.parse(serializeCampaign(s)));
 });
}

test('sub-one daily movement retains its full remaining road time',()=>{
 const s=newCampaign(217,'guandu-200'),from='town-29',to=findCampaignRoute(s,from,'runan')[0];
 const a={leader:'u',morale:80,hunger:0,units:[{id:'u',type:'spear',troops:1000,leadership:80,equipment:{siege:'ram',ship:null}}],travel:{from,to,road:'main',progress:roadDistance(s,from,to)/2}};
 const speed=movementPoints(a);assert.ok(speed>0&&speed<1);
 assert.equal(remainingMarchDays(s,a),Math.ceil(roadCost(s,from,to)/2/speed));
 assert.ok(remainingMarchDays(s,a)>Math.ceil(roadCost(s,from,to)/2));
});

test('army itinerary uses each actual land or water speed instead of reusing land speed',()=>{
 const s=newCampaign(217,'guandu-200'),water=s.roads.find(([a,b])=>chosenRoad(s,a,b).terrain==='water');
 const [port,other]=water,land=s.roads.find(e=>e.includes(port)&&chosenRoad(s,...e).terrain==='land'),from=land.find(id=>id!==port);
 const a={leader:'u',morale:80,hunger:0,units:[{id:'u',type:'spear',troops:1000,leadership:80,equipment:{siege:null,ship:'ship'}}]};
 const trip=marchItinerary(s,from,[port,other],a),waterSpeed=movementPoints({...a,travel:{terrain:'water'}});
 assert.ok(waterSpeed>movementPoints(a));
 assert.equal(trip.legs[0].days,Math.ceil(roadCost(s,from,port)/movementPoints(a)));
 assert.equal(trip.legs[1].days,Math.ceil(roadCost(s,port,other)/waterSpeed));
 assert.equal(strategicTravelDays(s,a,[port,other],from),trip.days);
});
