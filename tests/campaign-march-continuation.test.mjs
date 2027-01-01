import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign} from './helpers/auto-domestic-campaign.mjs';
import {fieldFromCity,approachDestination,approachFieldContact} from './helpers/field-campaign.mjs';
import {advanceCampaignStep,advanceCampaignDay,armyBattle,chooseEncounter,serializeCampaign,validateCampaign,holdCampaignArmy,orderCampaignArmy} from '../strategic-campaign.mjs';
import {reconcileDomestic} from '../domestic.mjs';
import {syncResourceTotals} from '../city-resources.mjs';
import {armyObservation} from '../strategic-vision.mjs';
import {marchSummary} from '../campaign-info-status.mjs';

const restore=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
const post='junction:atlas-pengcheng:town-10',target='atlas-pengcheng';
function encounter(road){
 // Place the columns just before contact, then run real movement and combat.
 const s=newCampaign(31,'guandu-200','force-2');
 const city=id=>s.cities.find(c=>c.id===id);
 const a=fieldFromCity(s,'town-10',{ids:['person-433','person-457']});
 assert.equal(orderCampaignArmy(s,a.id,target),null);
 const guard=city(target).units.pop();guard.troops=road?1400:400;
 city(post).units.push(guard);
 let support;
 if(road){
  const enemy=fieldFromCity(s,post,{ids:[guard.id],target:a.location});
  approachFieldContact(s,a,enemy);
  support=fieldFromCity(s,'town-10',{ids:['person-636']});
  assert.equal(orderCampaignArmy(s,support.id,'town-9','main',{path:[post,target,'town-9']}),null);
  support.travel={...a.travel,progress:a.travel.progress-0.1};
 }else approachDestination(s,a,0);
 reconcileDomestic(s);syncResourceTotals(s);
 s.campaign.phase='executing';s.campaign.ai.lastPlanDay=s.campaign.day;s.campaign.diplomacy.lastDay=s.campaign.day;
 advanceCampaignStep(s);
 const r=armyBattle(s,a.id);
 assert.ok(r?.awaiting);
 assert.equal(chooseEncounter(s,r.id,false),null);
 return {s:restore(s),id:a.id,other:support?.id};
}
function settle(s,id){
 const r=armyBattle(s,id);
 for(let i=0;i<210&&!r.settled;i++)advanceCampaignStep(s);
 assert.equal(r.report?.winner,r.attackSide);
 return restore(s);
}

test('小沛攻彭城，拿下途经的夏丘后休整续行，不并入府驻军',()=>{
 const {s,id}=encounter(false);
 const a=s.armies.find(a=>a.id===id);
 assert.equal(a.location,post);
 assert.deepEqual(a.route,[target]);
 assert.match(marchSummary(s,a),/彭城/);
 const next=settle(s,id),army=next.armies.find(a=>a.id===id);
 assert.equal(next.cities.find(c=>c.id===post).owner,a.faction);
 assert.equal(army.target,target);
 assert.match(marchSummary(next,army),/休整.*彭城/);
 for(let i=0;i<2&&next.campaign.day<army.cooldownDay;i++){
  advanceCampaignDay(next);
  assert.equal(army.travel,null);
 }
 advanceCampaignDay(next);
 assert.equal(army.travel.to,target);
 assert.ok(army.travel.progress>0);
 restore(next);
});

test('道中遇敌与中途加入的援军分别保留目标和路段，换旬可驻守或折返',()=>{
 const {s,id,other}=encounter(true),r=armyBattle(s,id);
 assert.ok(r.armyIds.includes(other));
 const contact=structuredClone(s.armies),next=settle(s,id);
 for(const [armyId,route] of [[id,[post,target]],[other,[post,target,'town-9']]]){
  const before=contact.find(a=>a.id===armyId),after=next.armies.find(a=>a.id===armyId);
  assert.deepEqual(before.route,route);
  assert.equal(before.target,route.at(-1));
  assert.deepEqual(after.travel,before.travel);
  assert.deepEqual(after.route,route);
  assert.equal(after.target,route.at(-1));
  assert.equal(armyObservation(next,after).target,null);
 }
 for(let i=0;i<10&&next.campaign.phase!=='planning';i++)advanceCampaignDay(next);
 const loaded=restore(next),a=loaded.armies.find(a=>a.id===id),support=loaded.armies.find(a=>a.id===other);
 assert.equal(a.travel.from,post);
 assert.equal(a.travel.to,target);
 assert.equal(support.target,'town-9');
 assert.equal(holdCampaignArmy(loaded,id),null);
 assert.equal(a.target,null);
 assert.deepEqual(a.route,[]);
 assert.equal(orderCampaignArmy(loaded,other,post,'auto',{reverse:true}),null);
 assert.equal(support.target,post);
 assert.deepEqual(support.route,[post]);
 restore(loaded);
});
