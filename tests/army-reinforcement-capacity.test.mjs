import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign} from './helpers/auto-domestic-campaign.mjs';
import {fieldFromCity} from './helpers/field-campaign.mjs';
import {mergeCampaignArmies,recruitCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {newMilitaryFlow,militarySelectionError,previewMilitaryFlow,applyMilitaryFlow} from '../army-management.mjs';
import {militaryFlowMarkup} from '../military-flow.mjs';
import {ACTIONS,assignDomestic,assignmentFor,beginDomesticTurn,finishDomesticDay} from '../domestic.mjs';
import {syncResourceTotals} from '../city-resources.mjs';
import {formedUnitCount} from '../troop-capacity.mjs';

const restore=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
function sameCity(){
 const s=newCampaign(203,'guandu-200'),c=s.cities.find(c=>c.id==='xuchang');
 // Stage eleven real units for the merge and keep a resident for recruitment.
 const sources=s.cities.filter(t=>t.owner===c.owner&&t!==c);
 for(const source of sources){
  if(c.units.length>=12)break;
  const moved=source.units.splice(0,12-c.units.length);
  if(moved.some(u=>u.id===source.governor))source.governor=null;
  c.units.push(...moved);
 }
 assert.ok(c.units.length>=12);
 c.governor=null;
 const ids=c.units.map(u=>u.id),a=fieldFromCity(s,c.id,{ids:ids.slice(0,6)}),b=fieldFromCity(s,c.id,{ids:ids.slice(6,11)});
 return {s,a,b,c,follower:a.units.at(-1)};
}

test('two armies can merge with ten formed units and a follower, while eleven formed units are refused',()=>{
 const {s,a,b,c,follower}=sameCity(),p=newMilitaryFlow(s,a.id,'merge');p.target=b.id;
 const before=serializeCampaign(s);
 assert.match(militarySelectionError(s,p),/最多十队/);assert.match(previewMilitaryFlow(s,p).error,/最多十队/);
 assert.match(mergeCampaignArmies(s,a.id,b.id),/最多十队/);assert.equal(serializeCampaign(s),before);
 follower.troops=0;
 const units=[...a.units,...b.units],sum=units.reduce((n,u)=>n+u.troops,0),grain=a.supply+b.supply,gold=c.gold;
 const displayed=militaryFlowMarkup(s,p);assert.match(displayed.body,/合并后 10 队 · 随军待整编 1 人/);
 const draft=serializeCampaign(s);assert.equal(militarySelectionError(s,p),null);assert.equal(previewMilitaryFlow(s,p).error,undefined);assert.equal(serializeCampaign(s),draft);
 p.step='review';assert.match(militaryFlowMarkup(s,p).body.replace(/<[^>]+>/g,''),/10 队[^<]+随军待整编 1 人/);
 const {army}=applyMilitaryFlow(s,p);
 assert.equal(army.units.length,11);assert.equal(formedUnitCount(army.units),10);assert.equal(army.units.find(u=>u.id===follower.id).troops,0);
 assert.equal(army.units.reduce((n,u)=>n+u.troops,0),sum);assert.equal(army.supply,grain);assert.equal(c.gold,gold);restore(s);
 const split=newMilitaryFlow(s,army.id,'split');split.selected=[follower.id];
 assert.match(militaryFlowMarkup(s,split).body,/两支军团都须保留有兵力的部队/);
 split.selected.push('dun');split.roles={leader:'dun',advisor:'dun'};
 assert.match(militaryFlowMarkup(s,split).body,/已选部队 · 1 队 · 随军待整编 1 人/);
 assert.equal(applyMilitaryFlow(s,split).army.units.length,2);restore(s);
});

test('paid recruitment fills the tenth unit once, keeps the other follower and charges for actual soldiers',()=>{
 const {s,a,b,c,follower}=sameCity(),second=b.units[0];follower.troops=0;second.troops=0;
 assert.equal(mergeCampaignArmies(s,a.id,b.id),null);assert.equal(formedUnitCount(a.units),9);
 const gold=c.gold,men=c.manpower,quota=c.drafted,units=[follower,second].sort((a,b)=>a.id.localeCompare(b.id));
 assert.equal(recruitCampaign(s,a.id,[follower.id,second.id],{cap:40}),null);
 assert.equal(units[0].troops,40);assert.equal(units[1].troops,0);
 assert.equal(formedUnitCount(a.units),10);assert.equal(men-c.manpower,40);assert.equal(c.drafted-quota,40);assert.equal(gold-c.gold,10);
 const before=serializeCampaign(s);assert.match(recruitCampaign(s,a.id,[units[1].id]),/十队/);assert.equal(serializeCampaign(s),before);
 const next=restore(s),active=a.units.find(u=>u.id==='dun'),original=active.troops;
 const p=newMilitaryFlow(s,a.id,'recruit');p.selected=[active.id,units[1].id];
 const preview=previewMilitaryFlow(s,p);assert.equal(preview.reinforcements[units[1].id],0);assert.ok(preview.reinforcements[active.id]>0);
 for(const state of [s,next]){
  const result=applyMilitaryFlow(state,p);
  assert.equal(result.men,preview.reinforcements[active.id]);assert.equal(result.gold,preview.gold);
  assert.equal(result.army.units.find(u=>u.id===active.id).troops,original+result.men);
  assert.equal(result.army.units.find(u=>u.id===units[1].id).troops,0);restore(state);
 }
 assert.equal(serializeCampaign(s),serializeCampaign(next));
});

test('paid domestic replenishment rechecks the formed-unit limit after a merge and refunds unused training',()=>{
 for(const mergeBefore of [true,false]){
  const {s,a,b,c,follower}=sameCity(),officer=c.units[0].id;follower.troops=0;
  c.manpower=18000;syncResourceTotals(s);
  for(const [key,def] of Object.entries(ACTIONS))if(def.direction==='military'&&key!=='recruit')c.domestic.cooldowns[key]=10000;
  if(mergeBefore)assert.equal(mergeCampaignArmies(s,a.id,b.id),null);
  assert.equal(assignDomestic(s,c.id,'military',officer),null);beginDomesticTurn(s);
  const work=assignmentFor(s,officer).action;
  assert.equal(work.recruitMode,'replenish');assert.ok(work.recipients.length);
  assert.equal(work.recipients.some(r=>r.id===follower.id),!mergeBefore);
  if(!mergeBefore){assert.deepEqual(work.recipients.map(r=>r.id),[follower.id]);assert.equal(mergeCampaignArmies(s,a.id,b.id),null);}
  const copy=restore(s),before={gold:c.gold,men:c.manpower,drafted:c.drafted};
  for(const state of [s,copy]){
   const city=state.cities.find(t=>t.id===c.id),army=state.armies.find(t=>t.id===a.id);
   for(let i=0;assignmentFor(state,officer).action?.id===work.id&&i<20;i++){finishDomesticDay(state);state.campaign.day++;}
   assert.notEqual(assignmentFor(state,officer).action?.id,work.id);
   const event=state.campaign.domestic.events.find(e=>e.officerId===officer&&['complete','failure'].includes(e.phase));
   assert.ok(event);const actual=event.result.actual;
   assert.equal(army.units.find(u=>u.id===follower.id).troops,0);assert.equal(formedUnitCount(army.units),10);
   assert.equal(before.men-city.manpower,actual);assert.equal(city.drafted-before.drafted,actual);assert.equal(city.domestic.reserved,0);
   if(mergeBefore)assert.ok(actual>0);
   else {assert.equal(actual,0);assert.equal(city.gold-before.gold,work.cost-work.baseCost);}
  }
  assert.equal(serializeCampaign(s),serializeCampaign(copy));
 }
});
