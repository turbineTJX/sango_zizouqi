import test from 'node:test';
import assert from 'node:assert/strict';
import * as campaign from '../strategic-campaign.mjs';
import * as ai from '../strategic-ai.mjs';
import * as battle from '../engine.mjs';
import * as editor from '../custom-battle.mjs';
import {CAMPAIGN_TIME,isCampaignPlanningDay,isCampaignTurnEnd,nextCampaignPlanningDay} from '../campaign-calendar.mjs';
import {prepareDepartureUnits} from '../campaign-muster.mjs';
import {expeditionError,launchExpedition} from '../campaign-armies.mjs';
import {findCampaignRoute} from '../campaign-routes.mjs';
import {supplyConnection,dailyConsumption} from '../campaign-supply.mjs';
import {strategicDepartureError} from '../ai-policy/departure.mjs';
import {strategicTravelDays} from '../ai-policy/force-assessment.mjs';
import {makeOfficer,chooseArmyAdvisor} from '../battle-roster.mjs';
import {validateCustomBattle} from '../custom-battle-rules.mjs';
import {requestStrategicOrder,requestFactionOrder} from '../strategic-orders.mjs';

test('public entry points share command, assessment and validation implementations',()=>{
 for(const [entry,implementations] of [
  [campaign,{prepareDepartureUnits,expeditionError,launchExpedition,findCampaignRoute,supplyConnection,dailyConsumption}],
  [ai,{strategicDepartureError,strategicTravelDays}],
  [battle,{makeOfficer,chooseArmyAdvisor}],
  [editor,{validateCustomBattle}],
 ])for(const [name,fn] of Object.entries(implementations))assert.equal(entry[name],fn,name);
});

test('a mid-turn start gives one planning opportunity and respects the next calendar boundary',()=>{
 const {daysPerTurn}=CAMPAIGN_TIME,start=daysPerTurn+3,end=2*daysPerTurn;
 assert.equal(isCampaignPlanningDay(start-1,start),false);
 for(let day=start;day<=end;day++){
  assert.equal(isCampaignPlanningDay(day,start),day===start);
  assert.equal(nextCampaignPlanningDay(day),end+1);
  assert.equal(isCampaignTurnEnd(day),day===end);
  assert.deepEqual(campaign.calendar({campaign:{day}}),{day,turn:2,dayInTurn:day-daysPerTurn});
 }
 assert.equal(isCampaignPlanningDay(end+1,start),true);
 assert.deepEqual(campaign.calendar({campaign:{day:end+1}}),{day:end+1,turn:3,dayInTurn:1});
});

test('player and faction orders use the same expedition rules and queries do not mutate the world',()=>{
 const player=campaign.newCampaign(81,'guandu-200','cao');
 const city=player.cities.find(c=>c.id==='xuchang');
 const ids=city.units.filter(u=>u.troops>0).slice(0,2).map(u=>u.id);
 assert.equal(ids.length,2);
 const order={kind:'expedition',cityId:city.id,target:'chenliu',policy:'auto',
  officerIds:ids,leader:ids[0],advisor:ids[1]};
 const initial=campaign.serializeCampaign(player);
 assert.ok(expeditionError(player,{...order,leader:'absent'}));
 assert.equal(expeditionError(player,order),null);
 assert.ok(findCampaignRoute(player,city.id,order.target,'cao')?.length);
 assert.equal(campaign.serializeCampaign(player),initial);
 const faction=structuredClone(player);
 const direct=requestStrategicOrder(player,order,'now');
 const scheduled=requestFactionOrder(faction,'cao',order,'now',true);
 assert.ifError(direct.error);
 assert.ifError(scheduled.error);
 assert.equal(player.armies.length,1);
 assert.equal(campaign.serializeCampaign(player),campaign.serializeCampaign(faction));
 const army=player.armies[0],departed=campaign.serializeCampaign(player);
 assert.ok(dailyConsumption(player,army)>0);
 assert.ok(supplyConnection(player,army));
 assert.ok(Number.isFinite(strategicTravelDays(player,army,army.route)));
 assert.equal(campaign.serializeCampaign(player),departed);
});
