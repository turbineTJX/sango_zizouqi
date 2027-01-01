import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,assignDomestic,beginExecution,advanceCampaignDay,activeBattles,chooseEncounter,serializeCampaign,validateCampaign} from './helpers/auto-domestic-campaign.mjs';
import {NATIONAL_SCENARIOS,BUILTIN_SCENARIOS} from '../national-scenarios.mjs';
import {createScenarioDocument,scenarioRuntimeId} from '../scenario-document.mjs';
import {campaignOfficers} from '../strategic-roster.mjs';
import {nationalLobby,nationalDetail} from '../national-lobby.mjs';
const restore=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
test('the Han timeline keeps other series and edited copies out of the historical sequence',()=>{
 const copy=createScenarioDocument('guandu-200');
 copy.description='自建官渡，另有安排。';
 const id=scenarioRuntimeId(copy);
 const html=nationalLobby(null,{scenarioId:id},[copy]);
 const timeline=html.match(/<section class="scenario-group scenario-timeline".*?<\/section>/s)[0];
 const ids=markup=>[...markup.matchAll(/data-scenario="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(ids(timeline),NATIONAL_SCENARIOS.filter(s=>s.kind==='historical').sort((a,b)=>a.year-b.year).map(s=>s.id));
 assert.deepEqual(ids(html),[...BUILTIN_SCENARIOS.map(s=>s.id),id]);
 assert.ok(html.includes(copy.description));
 assert.doesNotMatch(html,/scenario-change|scenario-people/);
 assert.match(nationalLobby(null),/data-scenario="guandu-200" aria-current="true"/);
});
// All source rulers are initialized and saved in reference-scenarios.test.mjs;
// daily control here samples a different non-Cao ruler in each new layout.
const controlSamples={'coalition-190':'force-6','warlords-194':'lijue','red-cliffs-208':'sunquan','hanzhong-219':'force-2','all-heroes-251':'force-29'};
for(const spec of NATIONAL_SCENARIOS)for(const faction of spec.factions.filter(f=>!controlSamples[spec.id]||f===controlSamples[spec.id]))test(`${spec.id}: control and persistence for ${faction}`,()=>{
 const s=newCampaign(521200,spec.id,faction),rows=campaignOfficers(s);
 assert.ok(rows.length>0);const expected=[...s.cities.filter(c=>c.owner===faction).flatMap(c=>c.units.map(u=>u.id)),...s.campaign.idle.filter(o=>o.faction===faction).map(o=>o.unit.id)];assert.deepEqual(rows.map(r=>r.unit.id).sort(),expected.sort());
 assert.deepEqual(Object.keys(s.campaign.ai.factions).sort(),spec.factions.filter(f=>f!==faction).sort());
 assert.equal(s.grain,Math.floor(s.cities.filter(c=>c.owner===faction).reduce((n,c)=>n+c.grain,0)));
 const own=s.cities.find(c=>c.owner===faction&&c.citySize==='large'&&rows.some(r=>r.location===c.id));
 const officer=rows.find(r=>r.location===own.id);assert.equal(assignDomestic(s,own.id,'agriculture',officer.unit.id),null);
 assert.ok(assignDomestic(s,s.cities.find(c=>c.owner!==faction).id,'agriculture',officer.unit.id));
 assert.equal(restore(s).campaign.playerFaction,faction);
 beginExecution(s);advanceCampaignDay(s);const copy=restore(s);
 for(const value of [s,copy]){for(const b of activeBattles(value).filter(b=>b.awaiting))chooseEncounter(value,b.id,false);advanceCampaignDay(value);}
 assert.equal(serializeCampaign(s),serializeCampaign(copy));restore(s);
 for(const r of activeBattles(s)){for(const side of r.battle.sides)for(const u of side.units){if(u.armyId.startsWith('city:'))continue;assert.equal(r.armies.find(a=>a.id===u.armyId)?.faction,side.faction);}if(r.armies.some(a=>a.faction===faction))assert.equal(r.battle.sides[0].faction,faction);}
});
test('the two preview directories agree with the opening garrisons for every scenario',()=>{
 for(const spec of NATIONAL_SCENARIOS){
  const {id:scenarioId,factions}=spec;
  const faction=factions[0],game=newCampaign(732,scenarioId,faction);
  const html=nationalLobby(null,{scenarioId});
  if(spec.kind==='historical'){
   assert.ok(spec.change&&html.includes(spec.change));
   const population=html.match(/scenario-people".*?<\/dl>/s)[0];
   const officers=game.campaign.idle.length+game.cities.reduce((sum,c)=>sum+c.units.length,0);
   assert.deepEqual([...population.matchAll(/<dd>(\d+)<\/dd>/g)].map(m=>Number(m[1])),[officers,...['FREE','NOT_DEBUTED'].map(status=>game.campaign.domestic.people.filter(o=>o.status===status).length)]);
  }else assert.doesNotMatch(html,/scenario-change|scenario-people/);
  const preview=nationalDetail({scenarioId,faction},'cities'),members=campaignOfficers(game);
  assert.equal(preview.cities.length,game.cities.filter(c=>c.owner===faction).length);
  for(const city of preview.cities){
   const id=game.cities.find(c=>c.name===city.name).id;
   const stationed=members.filter(r=>r.location===id).map(r=>r.unit.name).sort();
   assert.equal(city.count,stationed.length);
   assert.deepEqual(preview.officers.filter(o=>o.place===city.name).map(o=>o.name).sort(),stationed);
  }
  assert.equal(preview.officers.length,members.length);
 }
});

test('lobby requires scenario then faction and invalid faction cannot start',()=>{
 assert.doesNotMatch(nationalLobby(null),/data-action="launch-national"/);
 assert.match(nationalLobby(null,{step:'faction',scenarioId:'guandu-200'}),/data-action="launch-national" disabled/);
 assert.throws(()=>newCampaign(1,'guandu-200','force-11'),/剧本势力无效/);
 const s=newCampaign(1,'guandu-200','yuan');s.campaign.playerFaction='force-11';assert.throws(()=>restore(s),/玩家势力无效/);
});
