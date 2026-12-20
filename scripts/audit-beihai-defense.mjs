// Player-side timing comparison. The two mobilization dates are fixed before
// play. This script never uses an unseen army or its orders to choose a move.
import assert from 'node:assert/strict';
import {newCampaign,beginExecution,advanceCampaignDay,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {resolveCampaignDecisions} from '../tests/helpers/resolve-campaign-decisions.mjs';
import {recruitCityUnits} from '../campaign-muster.mjs';
import {launchExpedition} from '../campaign-armies.mjs';
import {armyVisible} from '../strategic-vision.mjs';
import {setDomesticAutoApprove} from '../domestic.mjs';

const seat='town-8',faction='cao',seed=417;
function reinforce(s){
 const orders=[];
 for(const cityId of [seat,'atlas-linshi','atlas-donglai']){
  const c=s.cities.find(c=>c.id===cityId);
  if(c.owner!==faction)continue;
  const units=c.units.filter(u=>!u.mission&&u.troops),gold=c.gold;
  const training=units.map(u=>recruitCityUnits(s,cityId,[u.id])).filter(Boolean);
  const unit=units.sort((a,b)=>b.troops-a.troops)[0];
  const error=unit&&cityId!==seat?launchExpedition(s,{cityId,officerIds:[unit.id],leader:unit.id,
   advisor:unit.id,target:seat,policy:'auto'},{faction}):null;
  orders.push({city:c.name,spent:gold-c.gold,officer:unit?.id,troops:unit?.troops,training,error});
 }
 return orders;
}
function play(s,until,prepareDay){
 let steps=0,orders=[],visible=[];
 while(s.campaign.day<until&&!s.finished){
  assert.ok(++steps<500,'Campaign stopped advancing');
  resolveCampaignDecisions(s);
  if(s.campaign.phase==='planning'){
   if(s.campaign.day===prepareDay){
    visible=s.armies.filter(a=>a.faction==='yuan'&&armyVisible(s,a,faction)).map(a=>a.location);
    orders=reinforce(s);
   }
   assert.equal(beginExecution(s),null);
  }
  advanceCampaignDay(s);
 }
 return {prepareDay,visible,orders,day:s.campaign.day,owner:s.cities.find(c=>c.id===seat).owner,
  battles:s.campaign.battles.filter(b=>b.cityId===seat).map(b=>({day:b.startedDay,winner:b.battle.sides[b.report?.winner]?.faction})),
  approaches:s.campaign.ai.plans.filter(p=>p.target===seat).map(p=>({faction:p.faction,day:p.createdDay,phase:p.phase,reason:p.reason}))};
}
const s=newCampaign(seed,'guandu-200',faction);
setDomesticAutoApprove(s,true);
play(s,91,null);
const checkpoint=serializeCampaign(s);
for(const day of [null,91,111]){
 const world=validateCampaign(JSON.parse(checkpoint));
 const result=play(world,151,day);
 validateCampaign(JSON.parse(serializeCampaign(world)));
 console.log(JSON.stringify(result));
}
