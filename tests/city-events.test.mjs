import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,advanceCampaignDay,beginExecution,settleCityEconomy,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {rollCityEvent,grainAtRisk,capturedEquipment,CITY_EVENTS} from '../city-events.mjs';
import {recordBattleCapture,TECHS} from '../domestic.mjs';
import {grainCapacity} from '../city-resources.mjs';
import {cityRecurringIncome} from '../economy.mjs';
import {cityBudget,cityBudgetMarkup} from '../city-budget.mjs';
import {cityEventMarkup} from '../domestic-incident-view.mjs';
import {domesticDirectionMarkup} from '../domestic-direction-view.mjs';
import {factionAffairsMarkup} from '../strategic-view.mjs';
import {peacefulCities} from './helpers/field-campaign.mjs';
const setup=()=>{
 const s=peacefulCities(newCampaign(27)),c=s.cities.find(c=>c.id==='xuchang');
 return {s,c};
};
const hazard=(kind,amount,expires,saved=0)=>({kind,amount,expires,saved});

test('one city draw has bounded severity, needs a real project, excludes neutral cities and never stacks',()=>{
 const {s,c}=setup(),roll=n=>rollCityEvent(s,c,n);
 assert.equal(roll(.01).kind,'master');assert.equal(roll(.01).expires,20);
 const field=roll(.11),mold=roll(.17);
 assert.equal(field.amount,Math.floor(cityRecurringIncome(s,c).grain*.55));
 assert.ok(field.amount>0&&field.amount<=CITY_EVENTS.disaster.limit);
 assert.equal(mold.kind,'mold');assert.equal(mold.expires,15);
 assert.ok(roll(.15).amount<roll(.19).amount);
 assert.equal(roll(.21),null);
 c.grain=4000;
 assert.ok(roll(.17).amount<mold.amount/4);
 assert.deepEqual(roll(.11),field);
 c.grain=2000;assert.equal(roll(.17),null);
 c.domestic.opportunities.push(field);assert.equal(roll(.11),null);
 c.domestic.techs=Object.keys(TECHS);assert.equal(roll(.01),null);
 c.owner='neutral';c.grain=20000;assert.equal(roll(.17),null);
});

test('harvest and warehouse receipts respect actual exposure, even with a siege, partial protection or no room',()=>{
 assert.equal(grainAtRisk(hazard('mold',900,10,.5),200),100);
 for(const [stock,crop,left,loss]of [[8000,0,0,0],[8000,1200,750,450],[8000,100,50,50],[25000,900,0,0]]){
  const {s,c}=setup();s.campaign.day=10;c.grain=stock;
  c.domestic.opportunities.push(hazard('disaster',900,10,.5));
  const result=settleCityEconomy(s,c,{income:{gold:0,grain:crop,manpower:0}});
  assert.equal(c.grain,stock+left);assert.equal(result.fieldLoss,loss);
  assert.equal(c.domestic.opportunities.length,0);
  const node=s.campaign.activity.nodes.find(n=>n.result?.hazard==='disaster');
  assert.equal(node.result.loss,loss);assert.equal(node.result.prevented,loss);
 }
});

test('the budget separates reduced intake, mold and ordinary headroom; actual stored grain agrees',()=>{
 const {s,c}=setup();
 c.grain=grainCapacity(c)-5000;
 c.domestic.opportunities.push(hazard('disaster',900,10,.5),hazard('mold',800,5,.25));
 const before=serializeCampaign(s),b=cityBudget(s,c),html=cityBudgetMarkup(s,c);
 assert.equal(b.fieldLoss,450);assert.equal(b.storageLoss,600);
 assert.match(html,/田灾预计少收 450 粮/);assert.match(html,/霉变预计损失 600 粮/);
 assert.equal(serializeCampaign(s),before);
 beginExecution(s);
 for(let i=0;i<10;i++)advanceCampaignDay(s);
 assert.equal(c.grain,b.projected.grain);
 const receipts=s.campaign.activity.nodes.filter(n=>n.cityId===c.id&&n.result?.hazard);
 assert.deepEqual(receipts.map(n=>[n.day,n.result.loss,n.result.prevented]),[[5,600,200],[10,450,450]]);
 assert.ok(!c.domestic.opportunities.some(e=>e.kind==='disaster'||e.kind==='mold'));
 validateCampaign(JSON.parse(serializeCampaign(s)));
});

test('the winning city owner can study captured weapons on either side; repeated victories extend one window',()=>{
 const s=newCampaign(27);
 for(const [winner,id]of [[0,'xuchang'],[1,'ye']]){
  const c=s.cities.find(c=>c.id===id);
  const b={result:{winner},sides:[{faction:'cao',units:[{type:'siege'}]},{faction:s.cities.find(c=>c.id==='ye').owner,units:[{type:'crossbow'}]}]};
  assert.equal(b.sides[winner].faction,c.owner);
  assert.equal(capturedEquipment(s,c,{...b,result:{winner:1-winner}}),null);
  const start=s.campaign.day;
  recordBattleCapture(s,c,b);recordBattleCapture(s,c,b);
  assert.equal(c.domestic.opportunities.length,1);
  assert.equal(c.domestic.opportunities[0].expires,start+30);
  const n=s.campaign.activity.nodes.filter(n=>n.result?.opportunity==='capture'&&n.cityId===id);
  assert.equal(n.length,1);assert.equal(n[0].faction,c.owner);
  s.campaign.day+=2;
  assert.equal(capturedEquipment(s,c,b).expires,start+32);assert.equal(c.domestic.opportunities.length,1);
  s.campaign.day++;
  b.sides[1-winner].units[0].type='spear';assert.equal(capturedEquipment(s,c,b),null);
  b.result.winner=null;assert.equal(capturedEquipment(s,c,b),null);
 }
});

test('the planning ledger and matching post show only owned risks without spending or rerolling',()=>{
 const s=newCampaign(27),c=s.cities.find(c=>c.id==='xuchang'),enemy=s.cities.find(c=>c.id==='ye');
 c.domestic.opportunities.push(hazard('mold',1200,5,.25));
 enemy.domestic.opportunities.push(hazard('disaster',1977,10));
 const before=serializeCampaign(s),html=cityEventMarkup(s);
 assert.match(html,/许昌.*仓储霉变.*最多损失900粮.*余5天/);
 assert.match(html,/整理仓储.*30金.*常规工期5天.*农业负责人/);
 assert.doesNotMatch(html,/田间灾情|1977/);
 assert.equal(cityEventMarkup(s,enemy),'');
 assert.match(factionAffairsMarkup(s),/data-city-event="mold"/);
 assert.match(domesticDirectionMarkup(s,c.id,'agriculture'),/data-city-event="mold"/);
 assert.doesNotMatch(domesticDirectionMarkup(s,c.id,'military'),/data-city-event/);
 assert.equal(serializeCampaign(s),before);
});
