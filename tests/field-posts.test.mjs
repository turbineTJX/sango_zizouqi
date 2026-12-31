import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,transferOfficer,dailySupply,prepareDepartureUnits,validateCampaign,advanceCampaignStep,beginExecution} from '../strategic-campaign.mjs';
import {campaignWorld,NATIONAL_SCENARIOS} from '../national-scenarios.mjs';
import {mapNode} from '../road-network.mjs';
import {metropolitanMembers} from '../metropolitan-areas.mjs';
import {prefectureIncome,cityRecurringIncome} from '../city-income.mjs';
import {advancePersonnel} from '../personnel-movement.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
import {syncResourceTotals} from '../city-resources.mjs';
import {fieldFromCity,approachDestination} from './helpers/field-campaign.mjs';
import {reconcileDomestic,assignDomestic} from '../domestic.mjs';

test('每个剧本全图主城有府，府无本地产出，断路或丢府扣除收益',()=>{
 for(const spec of NATIONAL_SCENARIOS){
  const w=campaignWorld(spec.id),centers=w.cities.filter(c=>c.citySize==='large');
  assert.equal(centers.length,49);assert.equal(w.cities.length-centers.length,123);
  for(const c of centers)assert.ok(metropolitanMembers(w,c).some(p=>p.citySize==='small'),c.name);
 }
 const s=newCampaign(81,'guandu-200'),c=mapNode(s,'xuchang'),p=metropolitanMembers(s,c).find(t=>t.citySize==='small'&&t.owner===c.owner);
 assert.deepEqual(cityRecurringIncome(s,p),{gold:0,grain:0,manpower:0});
 const before=prefectureIncome(s,c);
 s.armies.push({faction:'yuan',location:p.id,units:[{troops:1000}]});
 const after=prefectureIncome(s,c);assert.equal(before.gold-after.gold,100);assert.equal(before.grain-after.grain,500);
 s.armies.pop();p.owner='yuan';assert.deepEqual(prefectureIncome(s,c),after);
});

test('大城到府、府到府、府回大城的押运按实扣粮入仓',()=>{
 const s=newCampaign(81,'guandu-200'),c=mapNode(s,'xuchang'),posts=metropolitanMembers(s,c).filter(t=>t.citySize==='small'&&t.owner==='cao');
 const id=cityPersonnel(s,c.id).find(o=>!o.unit.troops&&o.unit.id!==c.governor).unit.id;
 let from=c;
 for(const to of [...posts,c]){
  const start=from.grain,end=to.grain;
  assert.equal(transferOfficer(s,id,to.id,{scheduled:true,faction:'cao',cargo:{grain:150,manpower:0}}),null);
  assert.equal(from.grain,start-150);assert.equal(to.grain,end);
  const o=s.campaign.idle.find(o=>o.unit.id===id);
  for(let i=0;i<100&&o.destination;i++)advancePersonnel(s,o);
  assert.equal(o.location,to.id);assert.equal(to.grain,end+150);
  from=to;
 }
 syncResourceTotals(s);validateCampaign(s);
});

test('府可调配本地兵员，断路后直接消耗本仓',()=>{
 const s=newCampaign(81,'guandu-200'),p=mapNode(s,'atlas-linshi'),u=p.units[0];
 assert.equal(p.gold,0);assert.equal(p.manpower,0);
 assert.ok(assignDomestic(s,p.id,'commerce',u.id));
 const men=u.troops;
 for(const n of [men-100,men])assert.equal(prepareDepartureUnits(s,p.id,[u.id],{},false,{[u.id]:n}),null);
 assert.equal(p.manpower,0);
 s.roads=s.roads.filter(r=>!r.includes(p.id));
 const grain=p.grain;dailySupply(s);assert.ok(p.grain<grain);assert.equal(p.hunger,0);
 p.grain=0;dailySupply(s);assert.ok(p.hunger>0);
});

for(const defended of [false,true])test(defended?'守府驻军打野战，胜者接收府和余粮':'空府直接易主',()=>{
 const s=newCampaign(31,'guandu-200','cao',{allAI:true}),p=metropolitanMembers(s,mapNode(s,'ye')).find(t=>t.citySize==='small'&&t.owner==='yuan'&&!t.units.length);
 if(defended){const u=mapNode(s,'ye').units.pop();u.troops=1000;p.units.push(u);reconcileDomestic(s);}
 const a=fieldFromCity(s,'xuchang'),edge=s.roads.find(r=>r.includes(p.id));
 a.location=edge.find(id=>id!==p.id);a.route=[p.id];a.target=p.id;approachDestination(s,a,0);
 s.campaign.phase='executing';s.campaign.ai.lastPlanDay=s.campaign.day;s.campaign.diplomacy.lastDay=s.campaign.day;
 advanceCampaignStep(s);
 const r=s.campaign.battles.find(b=>b.cityId===p.id);
 if(defended){
  assert.equal(r.kind,'field');assert.ok(!r.battle.siege);assert.equal(p.owner,'yuan');validateCampaign(s);
  for(let i=0;!r.settled&&i<1000;i++){
   s.campaign.ai.lastPlanDay=s.campaign.day;s.campaign.diplomacy.lastDay=s.campaign.day;
   if(s.campaign.phase==='planning')beginExecution(s);advanceCampaignStep(s);
  }
  assert.equal(r.report.winner,r.attackSide);
 }else assert.equal(r,undefined);
 assert.equal(p.owner,'cao');
 const receipt=s.campaign.activity.nodes.find(n=>n.sourceId.startsWith('occupation:')&&n.cityId===p.id);
 assert.ok(receipt);validateCampaign(s);
});
