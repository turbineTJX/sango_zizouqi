import assert from 'node:assert/strict';
import test from 'node:test';
import {newCampaign,beginExecution,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {actionCandidates,assignDomestic,assignmentFor,beginDomesticTurn,setDomesticAutoApprove,TECHS} from '../domestic.mjs';
import {fillFactionAppointments,keepCityAppointment,setCityFocus} from '../faction-affairs.mjs';
import {foodInvestment,localDevelopment,needsSupplyDepot} from '../economy.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
import {technologyResearchStaff} from '../technology-research-staff.mjs';
import {prepareEnemyDomestic} from '../talent-lifecycle.mjs';
import {setBuildingLevel} from './building-fixtures.mjs';

function wu(){
 const s=newCampaign(417,'warlords-194','force-24'),c=s.cities.find(c=>c.id==='town-24');
 setDomesticAutoApprove(s,true);
 assert.equal(fillFactionAppointments(s).count,2);
 const [merchant,farmer]=s.campaign.domestic.assignments.filter(a=>a.cityId===c.id);
 assert.equal(merchant.direction,'commerce');assert.equal(farmer.direction,'agriculture');
 return {s,c,merchant,farmer};
}

test('the second automatic officer covers real work after the first claims the site, without a second charge',()=>{
 const {s,c,merchant,farmer}=wu(),gold=c.gold,men=c.manpower;
 const copy=validateCampaign(JSON.parse(serializeCampaign(s)));
 assert.equal(beginExecution(s),null);assert.equal(beginExecution(copy),null);
 assert.equal(serializeCampaign(s),serializeCampaign(copy));
 const first=assignmentFor(s,merchant.officerId),other=assignmentFor(s,farmer.officerId);
 assert.equal(first.action.key,'build_commerce');assert.equal(other.direction,'military');
 assert.equal(other.automatic,true);assert.ok(['recruit','urgent'].includes(other.action.key));
 assert.equal(other.action.recruitMode,'replenish');
 const town=s.cities.find(t=>t.id===c.id);
 assert.equal(town.project.actionId,first.action.id);
 assert.equal(gold-town.gold,first.action.cost+other.action.cost);
 assert.equal(town.manpower,men);
 assert.equal(town.domestic.reserved,other.action.amount);
 validateCampaign(JSON.parse(serializeCampaign(s)));
});

test('pinning, explicit local focus, and a shortage take precedence over a vacant job',()=>{
 for(const mode of ['pin','focus','food']){
  const {s,c,farmer}=wu();
  if(mode==='pin')assert.equal(keepCityAppointment(s,farmer.officerId),null);
  if(mode==='focus')assert.equal(setCityFocus(s,c.id,'agriculture'),null);
  if(mode==='food')c.grain=200;
  beginDomesticTurn(s);
  const field=s.campaign.domestic.assignments.find(a=>a.cityId===c.id&&a.direction==='agriculture');
  assert.ok(field,mode);
  if(mode==='pin')assert.equal(field.officerId,farmer.officerId);
  if(mode==='food')assert.equal(field.action.key,'cultivate');
  const cityState=()=>structuredClone([c,s.campaign.domestic.assignments.filter(x=>x.cityId===c.id)]);
  const frozen=cityState();beginDomesticTurn(s);
  assert.deepEqual(cityState(),frozen,mode);
 }
});

test('warehouse pressure accounts for real consumption, pending baggage and export commitments',()=>{
 const c={grain:20000,granary:1,farm:2,budget:{grainReserve:0}};
 const surplus=foodInvestment(c,2900,500,0);
 assert.ok(surplus.sell&&!surplus.granary&&!surplus.farm&&!surplus.cultivate);
 assert.equal(foodInvestment(c,2900,500,17500).sell,false);
 assert.equal(foodInvestment({...c,pendingArmyGrain:500},2900,500,0).granary,true);
 const frontline=foodInvestment(c,2900,4900,0);
 assert.ok(frontline.farm&&frontline.granary&&frontline.cultivate&&!frontline.sell);
});

test('a border depot considers delivery distance even when the same stores suffice inland',()=>{
 const s=newCampaign(417,'guandu-200'),border=s.cities.find(c=>c.id==='xuchang'),rear=s.cities.find(c=>c.id==='atlas-qiao');
 assert.equal(border.granary,rear.granary);
 const before=serializeCampaign(s);
 assert.equal(needsSupplyDepot(s,rear),false);
 assert.equal(needsSupplyDepot(s,border),true);
 assert.equal(serializeCampaign(s),before);
 setBuildingLevel(border,'granary',5);
 assert.equal(needsSupplyDepot(s,border),false);
});

test('automatic investment seeks local prerequisites, and recommendations are read-only',()=>{
 const s=newCampaign(203,'guandu-200'),c=s.cities.find(x=>x.id==='xuchang');
 for(const [key,level]of Object.entries({commerce:2,granary:3,drill:3,clinic:1}))setBuildingLevel(c,key,level);
 c.domestic.techs=['taxation','militaryRegistry','baier'];c.order=80;
 c.payroll.lastTurn=1;s.turn=2;s.campaign.day=11;
 fillFactionAppointments(s);
 const a=s.campaign.domestic.assignments.find(x=>x.cityId===c.id&&x.direction==='technology');
 const before=serializeCampaign(s),project=localDevelopment(s,c,false);
 assert.ok(project.fields.includes('workshop'));
 assert.equal(actionCandidates(s,a)[0].key,'build_workshop');
 assert.equal(serializeCampaign(s),before);
 setBuildingLevel(c,'workshop',2);
 assert.equal(technologyResearchStaff(s,c),1);
 assert.ok(!actionCandidates(s,a).some(p=>p.targetId==='tigerCavalry'));
 const helper=cityPersonnel(s,c.id).find(o=>o.unit.id!==a.officerId);
 assert.equal(assignDomestic(s,c.id,'technology',helper.unit.id),null);
 assert.equal(technologyResearchStaff(s,c),2);
 assert.ok(actionCandidates(s,a).some(p=>p.targetId==='tigerCavalry'&&p.cost===TECHS.tigerCavalry.cost));
 c.order=79;assert.ok(!actionCandidates(s,a).some(p=>p.targetId==='tigerCavalry'));
});

test('funded advanced research can use idle surplus staff without removing the last producer',()=>{
 const s=newCampaign(417,'guandu-200','cao',{allAI:true}),c=s.cities.find(x=>x.id==='xuchang');
 for(const [key,level] of Object.entries({commerce:2,workshop:3,granary:2}))setBuildingLevel(c,key,level);
 c.domestic.techs=['militaryRegistry','taxation'];c.order=80;
 const units=cityPersonnel(s,c.id).map(o=>o.unit);
 const jobs=['technology','commerce','commerce','agriculture','military','martial','talent','military','agriculture','commerce','talent','martial','agriculture','martial','talent'];
 assert.equal(units.length,jobs.length);
 for(const [i,u] of units.entries())assert.equal(assignDomestic(s,c.id,jobs[i],u.id,{scheduled:true,faction:c.owner}),null);
 const gold=c.gold;
 prepareEnemyDomestic(s);
 assert.equal(technologyResearchStaff(s,c),2);
 assert.ok(units.some(u=>assignmentFor(s,u.id)?.direction==='commerce'));
 assert.ok(units.some(u=>assignmentFor(s,u.id)?.direction==='agriculture'));
 assert.equal(c.gold,gold);
});
