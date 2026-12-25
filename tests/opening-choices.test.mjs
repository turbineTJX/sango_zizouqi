import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,beginExecution,advanceCampaignDay,serializeCampaign} from './helpers/auto-domestic-campaign.mjs';
import {scoutOrigins,scoutDestinations,scoutOfficers} from '../scouting-options.mjs';
import {scoutDispatchError,dispatchScout,recallScout} from '../scouting.mjs';
import {strategicHUD} from '../strategic-hud.mjs';
import {scoutingMarkup} from '../scouting-view.mjs';
import {scoutTurnSummary} from '../reward-presentation.mjs';
import {fillFactionAppointments} from '../faction-affairs.mjs';
import {scoutMethod} from '../appointment-methods.mjs';
import {playerFaction} from '../player-faction.mjs';

test('opening suggestions offer an affordable early return and an unknown city without acting or revealing its garrison',()=>{
 const s=newCampaign(203,'guandu-200'),before=serializeCampaign(s);
 const [{city,target,days,gold}]=scoutOrigins(s);
 assert.deepEqual([city.name,target.name,days,gold],['许昌','鄢陵',5,20]);
 const officers=scoutOfficers(s,city);
 assert.equal(new Set(officers.map(scoutMethod)).size,3);
 const draft={city:city.id,officer:officers[0].id},choices=scoutingMarkup(s,draft);
 const frontier=scoutDestinations(s,city).find(r=>r.unknown);
 assert.equal(frontier.target.name,'汝南');
 assert.match(choices,/本旬可达/);assert.match(choices,/探明守军/);
 assert.match(strategicHUD(s,{}),/本旬查探鄢陵/);
 assert.equal(serializeCampaign(s),before);
 frontier.target.units.length=0;frontier.target.gold=0;
 assert.equal(scoutingMarkup(s,draft),choices);
});

test('other scenarios choose their own eligible officers, exclude governors and offer no unaffordable shortcuts',()=>{
 for(const [scenario,faction] of [['coalition-190','cao'],['red-cliffs-208','sunquan'],['guandu-200','yuan']]){
  const s=newCampaign(203,scenario,faction);
  assert.equal(playerFaction(s),faction);
  const origins=scoutOrigins(s);
  assert.ok(origins.length);
  for(const {city} of origins){
   assert.equal(city.owner,faction);
   for(const officer of scoutOfficers(s,city)){
    assert.notEqual(officer.id,city.governor);
    for(const {target} of scoutDestinations(s,city))
     assert.ok(!scoutDispatchError(s,city.id,officer.id,target.id));
   }
  }
  for(const city of s.cities)if(city.owner===faction)city.gold=0;
  assert.deepEqual(scoutOrigins(s),[]);
  assert.doesNotMatch(strategicHUD(s,{}),/data-action="opening-scout"/);
  assert.match(strategicHUD(s,{}),/data-action="opening-domestic"/);
 }
});

test('opening strip respects first planning day, folding, recall and spectator mode',()=>{
 const s=newCampaign(203,'guandu-200'),c=s.campaign;
 const [{city,target}]=scoutOrigins(s),u=scoutOfficers(s,city)[0];
 assert.doesNotMatch(strategicHUD(s,{openingFolded:true}),/opening-scout/);
 assert.equal(dispatchScout(s,city.id,u.id,target.id),null);
 assert.match(strategicHUD(s,{}),/待出发/);
 assert.ok(!scoutDestinations(s,city).some(o=>o.target.id===target.id));
 assert.ok(!scoutOfficers(s,city).includes(u));
 assert.equal(recallScout(s,u.id),null);
 assert.match(strategicHUD(s,{}),/本旬查探/);
 c.day=31;assert.doesNotMatch(strategicHUD(s,{}),/opening-plan/);
 c.startDay=31;assert.match(strategicHUD(s,{}),/opening-plan/);
 c.allAI=true;assert.doesNotMatch(strategicHUD(s,{}),/opening-plan/);
});

test('first harvest reports completed scouting only from our current receipt and keeps a live ETA for longer missions',()=>{
 const s=newCampaign(203,'guandu-200'),[{city}]=scoutOrigins(s);
 const [near,far]=scoutDestinations(s,city),officers=scoutOfficers(s,city);
 for(const [i,r] of [near,far].entries())assert.equal(dispatchScout(s,city.id,officers[i].id,r.target.id),null);
 assert.ok(fillFactionAppointments(s).count>0);
 assert.ok(!s.campaign.domestic.assignments.some(a=>officers.slice(0,2).some(u=>u.id===a.officerId)));
 assert.match(strategicHUD(s,{}),/data-ready="true"/);
 assert.equal(beginExecution(s),null);
 assert.doesNotMatch(strategicHUD(s,{}),/opening-plan/);
 for(let i=0;i<10;i++)advanceCampaignDay(s);
 const harvest=s.campaign.activity.nodes.findLast(n=>n.phase==='harvest'&&n.faction==='cao');
 const before=serializeCampaign(s),summary=scoutTurnSummary(s,harvest);
 assert.match(summary,/鄢陵/);assert.match(summary,/商路/);assert.match(summary,/汝南/);assert.match(summary,/侦察还需7天/);
 assert.equal(scoutTurnSummary(s,{...harvest,faction:'other'}),'');
 assert.doesNotMatch(scoutTurnSummary(s,{...harvest,result:{appointmentIds:[]}}),/鄢陵/);
 assert.equal(serializeCampaign(s),before);
});
