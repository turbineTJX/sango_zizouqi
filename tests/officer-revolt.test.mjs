import {strategyTraits} from '../officer-strategy.mjs';
import {OFFICER_BY_ID} from '../officer-catalog.mjs';
import {newCampaign,beginExecution,advanceCampaignDay,serializeCampaign,validateCampaign} from './helpers/auto-domestic-campaign.mjs';
import {settleRevolts,revoltRisk} from '../officer-revolt.mjs';
import {setHireGrade} from '../officer-salaries.mjs';
import {finishTalentDay,noteTalentCityCapture,processTalentDefeats} from '../talent-lifecycle.mjs';
import {reconcileDomestic,cancelDomestic} from '../domestic.mjs';
import {updateVision} from '../strategic-vision.mjs';
import {servingPeople} from '../talent-core.mjs';
import {followTreasureOfficerFaction} from '../treasures.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {intelligenceWorld} from '../strategic-vision.mjs';
import {factionsHostile} from '../diplomacy-relations.mjs';
import {campaignFactions} from '../revolt-state.mjs';
import {factionLord} from '../faction-lord.mjs';
import {payrollDirectory} from '../payroll-view.mjs';
import {appointGovernor} from '../campaign-personnel.mjs';
import {recordOccupation} from '../campaign-settlement.mjs';
import {trainingCost} from '../troop-training.mjs';
import {isMainCity} from '../city-classification.mjs';
import {setObserverFaction} from '../strategic-campaign.mjs';

const bei='person-636',fei='person-433';
function loseLastCities(s,event){
 const seats=s.cities.filter(c=>c.owner==='force-2'&&isMainCity(c));
 assert.ok(seats.length);
 for(const c of seats){
  for(const unit of c.units)s.campaign.idle.push({unit,faction:c.owner,location:c.id,destination:null,remainingDays:0});
  c.units=[];c.owner='cao';c.governor=null;
 }
 noteTalentCityCapture(s,'force-2','cao',event);
 processTalentDefeats(s,cancelDomestic);reconcileDomestic(s);
}
// Start with the regular defeat settlement. Stage only the later appointments
// so these tests can exercise real travel and costs without waiting for an AI
// recruitment decision. A separate case checks the pre-employment journey.
function formerOfficers(dest='atlas-pengcheng'){
 const s=newCampaign(417,'guandu-200','cao'),camp=s.campaign;
 const home=s.cities.find(c=>c.id===dest);
 loseLastCities(s,'lost');
 for(const id of [bei,fei]){
  const p=camp.domestic.people.find(p=>p.id===id);
  camp.domestic.people=camp.domestic.people.filter(x=>x!==p);
  const unit=p.unit;unit.troops=2000;unit.homeCity=home.id;home.units.push(unit);
  followTreasureOfficerFaction(s,id,'cao');setHireGrade(s,id,'cao',3);
  Object.assign(camp.talent.records[id],{meritFaction:'cao',voluntaryFaction:'cao',hardWaitUntilDay:0});
  camp.domestic.loyalty[id]=80;
 }
 updateVision(s);
 camp.revolts.seed=1972;
 return s;
}

const city=(s,id)=>s.cities.find(c=>c.id===id);
const restore=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
function advance(s,until){
 while(s.campaign.day<until){
  if(s.campaign.phase==='planning')assert.equal(beginExecution(s),null);
  const before=s.campaign.day;
  advanceCampaignDay(s);
  assert.equal(s.campaign.day,before+1);
 }
}
function politicalTurn(s,day){
 s.campaign.day=day;s.turn=day/10;
 settleRevolts(s);
}

test('失去最后主城的武将整理后实际投奔，抵达只产生线索',()=>{
 const s=newCampaign(417,'guandu-200','cao'),home=city(s,'town-10');
 const camp=s.campaign,t=camp.talent;
 const unit=home.units.find(u=>u.id===bei);
 loseLastCities(s,'fall');
 const p=camp.domestic.people.find(p=>p.id===bei),r=t.records[bei];
 assert.equal(r.defeatHistory.at(-1).formerLordId,bei);assert.equal(p.status,'FREE');assert.equal(unit.troops,0);
 const from=p.cityId,wait=r.hardWaitUntilDay;
 for(let day=1;day<=190;day++){
  camp.day=day;s.turn=Math.ceil(day/10);finishTalentDay(s,cancelDomestic);
  if(day<wait)assert.equal(p.cityId,from);
  if(Object.entries(t.knowledge).some(([f,k])=>f!=='force-2'&&k[bei]?.locationConfirmed)){
   assert.ok(day>=wait);assert.equal(p.travel,null);break;
  }
 }
 assert.ok(Object.entries(t.knowledge).some(([f,k])=>f!=='force-2'&&k[bei]?.locationConfirmed&&city(s,p.cityId)?.owner===f));
 assert.equal(p.status,'FREE');assert.equal(servingPeople(s).has(bei),false);
});

test('玩家麾下普通太守先告警，下一旬可安抚或撤职，任其反叛后独立决策且可确定续行',()=>{
 const s=newCampaign(417,'guandu-200','cao'),c=city(s,'town-18'),id=c.governor;
 const camp=s.campaign;
 assert.ok(strategyTraits(OFFICER_BY_ID[id]).initiative<strategyTraits(OFFICER_BY_ID[bei]).initiative);
 camp.domestic.loyalty[id]=42;camp.revolts.seed=1972;
 const before=serializeCampaign(s);
 assert.equal(revoltRisk(s,c).kind,'governor');assert.equal(before===serializeCampaign(s),true);
 advance(s,11);
 assert.equal(c.owner,'cao');assert.equal(camp.revolts.warnings[id].city,c.id);
 assert.match(payrollDirectory(s),/有自立之意/);
 assert.equal(intelligenceWorld(s,'yuan').campaign.revolts.warnings[id],undefined);
 assert.equal(intelligenceWorld(s,'yuan').campaign.revolts.seed,undefined);
 const calm=restore(s);calm.campaign.domestic.loyalty[id]=95;
 politicalTurn(calm,20);assert.equal(city(calm,c.id).owner,'cao');assert.deepEqual(calm.campaign.revolts.warnings,{});
 const dismissed=restore(s);assert.equal(appointGovernor(dismissed,c.id,null),null);
 politicalTurn(dismissed,20);assert.equal(city(dismissed,c.id).owner,'cao');
 const copy=restore(s);
 advance(s,21);advance(copy,21);
 assert.ok(serializeCampaign(s)===serializeCampaign(copy));
 const f=c.owner;
 assert.notEqual(f,'cao');assert.ok(campaignFactions(camp).includes(f));assert.equal(factionLord(s,f),id);
 assert.equal(camp.stipends[id].faction,f);assert.equal(camp.domestic.loyalty[id],100);
 assert.ok(factionsHostile(s,'cao',f));assert.ok(!factionsHostile(s,'yuan',f));
 assert.equal(camp.vision.factions[f].cities['town-2'].data,null);
 assert.ok(camp.activity.nodes.some(n=>n.phase==='lost'&&n.faction==='cao'&&n.result.revolt==='governor'));
 const saved=restore(s);advance(saved,22);assert.ok(saved.campaign.ai.factions[f].lastReviewTurn>0);restore(saved);
 const corrupt=JSON.parse(serializeCampaign(s));corrupt.campaign.revolts.foundings[0].leader='cao';
 assert.throws(()=>validateCampaign(corrupt),/自立与反叛/);
 assert.equal(newCampaign(417,'guandu-200','cao').campaign.ai.factions[f],undefined);
});

test('领兵夺城后可自立，旧部凭交情追随，忠于主家者携原兵撤离，库存不变',()=>{
 const s=formerOfficers('town-18'),c=city(s,'town-18'),camp=s.campaign;
 const balance=()=>[c.gold,c.grain,c.manpower,c.wounded,...[...servingPeople(s)].map(([id,o])=>id+'='+o.unit.troops).sort()];
 const amounts={gold:c.gold,grain:c.grain,manpower:c.manpower};
 recordOccupation(s,c,'yuan','taken',[{faction:'cao',leader:bei,units:c.units}],{before:amounts,retained:amounts,lost:{gold:0,grain:0,manpower:0}});
 assert.equal(revoltRisk(s,c).kind,'conquest');
 const higher=structuredClone(s);higher.campaign.domestic.loyalty[fei]=100;
 assert.equal(revoltRisk(higher,city(higher,c.id)),null);
 const expired=structuredClone(s);expired.campaign.day=100;
 assert.equal(revoltRisk(expired,city(expired,c.id)),null);
 const initial=balance(),loyal=c.governor;
 politicalTurn(s,10);politicalTurn(s,20);
 const house=camp.revolts.foundings[0];
 assert.equal(house.kind,'conquest');assert.equal(c.owner,house.id);
 assert.notEqual(c.owner,'force-2');assert.equal(factionLord(s,c.owner),bei);
 assert.equal(servingPeople(s).get(fei).faction,c.owner);
 const retreat=servingPeople(s).get(loyal);
 assert.equal(retreat.faction,'cao');assert.ok(retreat.destination);assert.equal(retreat.location,c.id);
 for(const o of camp.idle.filter(p=>p.location===c.id&&p.faction==='cao'&&p.unit.troops)){
  assert.equal(o.retreating,true);assert.equal(o.returningHome,undefined);
 }
 assert.deepEqual(balance(),initial);assert.equal(camp.diplomacy.contacts[house.id],c.id);
 const seed=camp.revolts.seed;settleRevolts(s);assert.equal(camp.revolts.seed,seed);
});

test('结伴出走途中可存读，空城易主则落空，起兵实扣当地预备兵与训练费',()=>{
 const s=formerOfficers(),home=city(s,'atlas-pengcheng'),camp=s.campaign;
 // The vacant main city Xiapi is directly adjacent to Pengcheng. Qiao is
 // now a field post and the route from it to Runan crosses another post.
 const vacant=city(s,'town-9');
 vacant.owner='neutral';vacant.garrison=0;
 reconcileDomestic(s);updateVision(s);
 const reserve=home.manpower;
 advance(s,21);
 const q=camp.revolts.parties[0];assert.deepEqual(q.members,[bei,fei]);assert.equal(q.target,vacant.id);
 assert.equal(home.owner,'cao');assert.ok(home.manpower>=reserve+4000);
 for(const id of q.members){
  const p=camp.domestic.people.find(p=>p.id===id);
  assert.equal(p.unit.troops,0);assert.equal(p.cityId,home.id);assert.equal(p.travel.path.at(-1),q.target);
 }
 const marching=restore(s);advance(marching,30);
 const occupied=restore(marching),target=city(marching,q.target);
 city(occupied,q.target).owner='cao';politicalTurn(occupied,30);
 assert.equal(occupied.campaign.revolts.foundings.length,0);assert.equal(city(occupied,q.target).owner,'cao');
 assert.ok(occupied.campaign.domestic.people.some(p=>p.id===bei&&p.status==='FREE'));
 const simulation=restore(marching),before={gold:target.gold,reserve:target.manpower};
 politicalTurn(marching,30);
 const f=target.owner;assert.notEqual(f,'neutral');assert.equal(factionLord(marching,f),bei);
 assert.equal(target.manpower+target.units[0].troops,before.reserve);
 assert.equal(target.gold+trainingCost(target.units[0],target.units[0].troops,target),before.gold);
 assert.equal(servingPeople(marching).get(fei).faction,f);
 assert.equal(factionsHostile(marching,f,'cao'),false);
 advance(simulation,32);restore(simulation);
 assert.ok(simulation.campaign.ai.factions[f].lastReviewTurn>0);
});

test('围城、最后主城及君主在城时不能发动兵变，观战可以切换新势力',()=>{
 const s=newCampaign(417,'guandu-200','cao',{allAI:true}),c=city(s,'town-18');
 s.campaign.domestic.loyalty[c.governor]=42;s.campaign.revolts.seed=1972;
 s.campaign.battles.push({cityId:c.id,settled:false});assert.equal(revoltRisk(s,c),null);s.campaign.battles.pop();
 const last=structuredClone(s);
 for(const t of last.cities)if(t.owner==='cao'&&t.id!==c.id&&isMainCity(t))t.owner='neutral';
 assert.equal(revoltRisk(last,city(last,c.id)),null);
 const ruler=structuredClone(s);city(ruler,c.id).units.push(city(ruler,'xuchang').units.find(u=>u.id==='cao'));
 assert.equal(revoltRisk(ruler,city(ruler,c.id)),null);
 politicalTurn(s,10);politicalTurn(s,20);assert.notEqual(c.owner,'cao');
 assert.equal(setObserverFaction(s,c.owner),null);assert.equal(s.campaign.playerFaction,c.owner);
 assert.equal(s.campaign.allAI,true);
});

test('志向高而情义薄的太守须久任才可能凭亲兵割据，拒绝追随的驻军作为撤离队跨旬存读',()=>{
 const s=newCampaign(417,'heroes-251','cao'),camp=s.campaign,c=city(s,'luoyang'),id=c.governor;
 const career=camp.stipends[id].career,loyal=c.units.find(u=>u.id!==id);
 assert.equal(id,'person-226');assert.equal(revoltRisk(s,c),null);
 Object.assign(career,{seat:c.id,tenure:59,governed:true});
 assert.equal(revoltRisk(s,c),null);career.tenure=60;
 assert.equal(revoltRisk(s,c).kind,'governor');
 camp.revolts.seed=1972;
 advance(s,11);assert.equal(camp.revolts.warnings[id].city,c.id);
 const size=loyal.troops;advance(s,21);
 const saved=restore(s),guard=saved.campaign.idle.find(o=>o.unit.id===loyal.id);
 assert.ok(guard.retreating&&guard.destination);assert.equal(guard.returningHome,undefined);
 assert.equal(guard.unit.troops,size);assert.equal(guard.faction,'cao');
 assert.notEqual(city(saved,'luoyang').owner,'cao');
 advance(saved,24);restore(saved);
});
