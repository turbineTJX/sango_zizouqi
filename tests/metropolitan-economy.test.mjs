import {resolveCampaignDecisions} from './helpers/resolve-campaign-decisions.mjs';
import {setBuildingLevel} from './building-fixtures.mjs';
import {fundCities} from './resource-fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,beginExecution,advanceCampaignDay,serializeCampaign,validateCampaign,cityIncome} from './helpers/auto-domestic-campaign.mjs';
import {buildingLimit,localBuildingLimit,canExpandBuilding,metropolitanMembers} from '../metropolitan-areas.mjs';
import {cityWorkLimit,cityWorkRemaining,resourceValue} from '../economy.mjs';
import {assignDomestic,ACTIONS,reconcileDomestic} from '../domestic.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
import {ECONOMY_RULES} from '../data/design/economy-rules.mjs';
import {validateDesignTables,DESIGN_TABLES} from '../design-catalog.mjs';
import {cityProductionMarkup} from '../finance-view.mjs';
import {domesticStaffingLimit} from '../domestic-staffing.mjs';

test('small cities, rich centers and large metropolises have different physical development ceilings',()=>{
 const s=newCampaign(417,'guandu-200'),city=id=>s.cities.find(c=>c.id===id);
 const xuchang=city('xuchang'),outer=metropolitanMembers(s,xuchang).filter(n=>n.id!==xuchang.id);
 assert.deepEqual(outer.map(n=>n.citySize),['small','small']);
 for(const key of ['commerce','farm','barracks']){
  assert.equal(buildingLimit(s,outer[0],key),2);
  assert.equal(localBuildingLimit(s,xuchang,key,xuchang.id),6);
  assert.equal(localBuildingLimit(s,xuchang,key,outer[0].id),2);
  assert.equal(buildingLimit(s,xuchang,key),10);
  const largest=Math.max(...s.cities.map(c=>buildingLimit(s,c,key)));
  assert.ok(largest>buildingLimit(s,xuchang,key));
  assert.ok(largest<=ECONOMY_RULES.development.metropolitanMax);
 }
 const big=city('jinyang'),small=metropolitanMembers(s,big).find(n=>n.citySize==='small');
 assert.equal(localBuildingLimit(s,big,'farm',small.id),2);
 assert.ok(canExpandBuilding(s,big,'farm',small.id));
 setBuildingLevel(big,'farm',2,small.id);
 assert.ok(!canExpandBuilding(s,big,'farm',small.id),'the main city cannot exceed the site limit at its post');
 assert.equal(localBuildingLimit(s,big,'walls',small.id),0);
 const d=structuredClone(DESIGN_TABLES);d.economy.development.richCities.push('missing');
 assert.ok(validateDesignTables(d).some(e=>e.includes('richCities')));
});

test('cash scheduling reserves a shared saved turn allowance and continuation cannot restore spent output',()=>{
 const s=newCampaign(911,'heroes-251'),c=s.cities.find(c=>c.id==='xuchang');fundCities(s,30000);c.commerce=1;
 for(const [key,def]of Object.entries(ACTIONS))if(def.direction==='commerce'&&key!=='fair')c.domestic.cooldowns[key]=10000;
 // Expand staffing through completed agricultural facilities, keeping the
 // commercial output allowance at level one for the shared-capacity check.
 setBuildingLevel(c,'farm',6);assert.ok(domesticStaffingLimit(c)>=4);
 const people=cityPersonnel(s,c.id).slice(0,4);assert.equal(people.length,4);
 for(const p of people)assert.equal(assignDomestic(s,c.id,'commerce',p.unit.id),null);
 assert.equal(beginExecution(s),null);
 const started=s.campaign.domestic.assignments.filter(a=>a.cityId===c.id&&a.action?.key==='fair').length;
 assert.ok(started>0&&started<people.length,'forecast capacity prevents redundant cash work');
 for(let i=0;i<4;i++)advanceCampaignDay(s);
 const restored=validateCampaign(JSON.parse(serializeCampaign(s)));
 for(let guard=0;s.campaign.day<11&&guard<40;guard++){resolveCampaignDecisions(s);resolveCampaignDecisions(restored);advanceCampaignDay(s);advanceCampaignDay(restored);assert.equal(serializeCampaign(s),serializeCampaign(restored));}
 assert.equal(s.campaign.day,11,'all delegated decisions must allow the world to advance');
 const current=s.cities.find(x=>x.id===c.id),results=s.campaign.activity.nodes.filter(e=>e.category==='domestic'&&e.cityId===c.id&&e.key==='fair'&&['complete','failure'].includes(e.phase));
 assert.equal(results.length,started);assert.equal(current.domestic.production.gold,results.reduce((n,e)=>n+(e.result.resourceCredit?.gold||0),0));
 const pair=s.campaign.domestic.cooperation[c.id+':commerce'];
 assert.ok(current.domestic.production.gold>0&&current.domestic.production.gold<=cityWorkLimit(s,current,'gold',pair?.success?1+pair.gain:1),JSON.stringify([current.domestic.production,pair]));
 // Viewing the following month's unused allowance does not rewrite history.
 const before=serializeCampaign(s);assert.equal(cityWorkRemaining(s,c,'gold'),cityWorkLimit(s,c,'gold'));assert.match(cityProductionMarkup(s,c),/本旬剩余产能/);assert.equal(serializeCampaign(s),before);
});

test('disrupted external farms stop income and conquest transfers facilities without duplicating productivity',()=>{
 const s=newCampaign(417,'guandu-200'),c=s.cities.find(c=>c.id==='jinyang'),small=metropolitanMembers(s,c).find(n=>n.id==='atlas-chengle');c.governor=null;
 setBuildingLevel(c,'farm',1);setBuildingLevel(c,'farm',1,small.id);const before=cityIncome(s,c).grain;
 small.owner='cao';assert.equal(cityIncome(s,c).grain,before-ECONOMY_RULES.income.grain.perFarm-ECONOMY_RULES.prefecture.grain);
 reconcileDomestic(s);assert.equal(c.farm,1);assert.equal(small.farm,1);
 assert.equal(c.farm+small.farm,2);assert.equal(cityIncome(s,c).grain,before-ECONOMY_RULES.income.grain.perFarm-ECONOMY_RULES.prefecture.grain);
 const poor=s.cities.find(c=>c.id==='runan'),rich=s.cities.find(c=>c.id==='xuchang');
 for(const key of ['commerce','farm','barracks']){poor[key]=buildingLimit(s,poor,key);rich[key]=buildingLimit(s,rich,key);}
 const value=x=>resourceValue(cityIncome(s,x))+resourceValue(Object.fromEntries(['gold','grain','manpower'].map(k=>[k,cityWorkLimit(s,x,k)])));
 assert.ok(value(rich)>value(poor)*2,'richness must survive equally numerous hypothetical workers at the throughput ceiling');
});
