import assert from 'node:assert/strict';
import test from 'node:test';
import {afterGanNingDefects} from './helpers/guandu-defection.mjs';
import {newCampaign,serializeCampaign,settleCityEconomy,validateCampaign} from '../strategic-campaign.mjs';
import {ACTIONS,assignDomestic,assignmentFor,beginDomesticTurn,cancelDomestic,domesticOutlook,setDomesticAutoApprove} from '../domestic.mjs';
import {mapNode} from '../road-network.mjs';
import {factionLord,expectedGrade,persuasionEligibility,projectNeed,servingPeople,talentEligibility,talentKey,transferLoyaltyLimit,localTalentFit} from '../talent-core.mjs';
import {finishTalentDay,startTalentProject,completeTalentProject,resolveTalentOffers,talentCandidates} from '../talent-lifecycle.mjs';
import {officerGrade,repayPayroll,setHireGrade} from '../officer-salaries.mjs';
import {setRelationshipType} from '../relationships.mjs';
import {observeFixtureCity} from './helpers/observed-city.mjs';

const id='person-355',ally='person-119',agent='person-267',f='sunce',old='force-7',city='town-27',origin='town-28';
const project=s=>s.campaign.talent.projects[talentKey(id,f)];
const ready=s=>persuasionEligibility(s,id,f,city);
const actual=s=>talentEligibility(s,id,f,city,'persuade');
function scenario(){
 const s=afterGanNingDefects();
 s.campaign.domestic.loyalty[id]=67;
 observeFixtureCity(s,origin,f,100);
 return s;
}
// Directly exercise the outcome boundary with controlled results. Selection,
// payment and departure are separately checked through the real city planner.
function meet(s,day,factor){
 s.campaign.day=day;
 const c=mapNode(s,city),a={officerId:agent,action:{id:day,key:'persuade',targetId:id,cost:240}};
 assert.equal(ready(s).ok,true);
 startTalentProject(s,a,c);
 const gain=completeTalentProject(s,a,c,factor).actual;
 assert.equal(completeTalentProject(s,a,c,1.2).actual,0);
 return gain;
}

test('柴桑小乔实付出访，甘宁引荐，不能换人重置失败冷却',()=>{
 const s=scenario(),c=mapNode(s,city);
 // A preview does not reserve work. Keep competing tasks such as hall construction on cooldown today.
 for(const [key,def] of Object.entries(ACTIONS)){
  if(def.direction==='talent'&&key!=='persuade')c.domestic.cooldowns[key]=s.campaign.day+1;
 }
 setDomesticAutoApprove(s,true);
 assert.equal(assignDomestic(s,city,'talent',agent),null);
 assert.equal(ready(s).introducerId,ally);
 const plan=domesticOutlook(s,c,servingPeople(s).get(agent).unit,'talent');
 assert.equal(plan.work.targetId,id);assert.equal(plan.progress,projectNeed(id,'persuade')/2);
 const gold=c.gold;
 beginDomesticTurn(s);
 assert.equal(assignmentFor(s,agent).action.key,'persuade');
 assert.equal(gold-c.gold,240);
 assert.equal(project(s).grade,2);
 assert.equal(assignmentFor(s,agent).action.targetId,id);
 assert.equal(servingPeople(s).get(agent).unit.mission.targetCity,origin);
 const saved=serializeCampaign(s);
 assert.equal(serializeCampaign(validateCampaign(JSON.parse(saved))),saved);
 for(const bad of [0,6,1.5]){
  const copy=JSON.parse(saved);project(copy).grade=bad;
  assert.throws(()=>validateCampaign(copy),/招揽官阶/);
 }
 cancelDomestic(s,agent);
 assert.equal(ready(s).reason,'cooldown');
 assert.equal(project(s).spent,240);
 assert.equal(project(s).nextAttemptDay,32);
});

test('张辽及与原主极亲近者须低于五十，旧交和真实缺人各有独立条件',()=>{
 const s=newCampaign(417,'warlords-194','yuan');
 assert.equal(transferLoyaltyLimit(s,'liao','force-11'),50);
 const check=()=>talentEligibility(s,'person-431','yuan','ye','persuade');
 // Keep the roster below the severe overcrowding tier. The existing old
 // friendship, not a general local vacancy, must still qualify the approach.
 s.campaign.talent.demands.yuan.demand=33;
 s.campaign.domestic.loyalty['person-431']=69;
 assert.equal(check().transferPath,'patron');
 assert.equal(setRelationshipType(s,'person-431',factionLord(s,'force-11'),'sworn',90),null);
 assert.equal(check().reason,'loyal');
 const other=scenario();
 assert.equal(transferLoyaltyLimit(other,id,old),70);
 const scholar=other.campaign.idle.find(o=>o.location==='town-29'&&o.unit.id==='person-34');
 const officer=servingPeople(other).get('person-68').unit;
 officer.intellect=65;
 scholar.location=scholar.unit.homeCity='town-30';
 // Jiyang now occupies the road between Wan and Xinye. Stage Lou Gui in
 // that adjacent garrison instead of asking the envoy to skip over it.
 const post=mapNode(other,'junction:town-29:wan'),guest=other.campaign.idle.find(o=>o.unit.id==='person-666');
 assert.equal(post.units.length,0);
 post.owner=guest.faction;guest.location=guest.unit.homeCity=post.id;
 assert.equal(localTalentFit(other,guest.unit.id,guest.faction,post.id),null,'府不产生内政岗位空缺');
 const vacancy=()=>talentEligibility(other,'person-666',old,'town-29','persuade');
 other.campaign.domestic.loyalty['person-666']=49;
 assert.equal(vacancy().transferPath,'vacancy');
 other.campaign.talent.demands[old].demand=1;
 assert.equal(vacancy().transferPath,'vacancy');
 assert.equal(vacancy().fit.role,'研究','全势力人手充足，本城仍缺研究人才');
 const substitute=officer;
 for(const k of ['leadership','force','intellect','politics','charm'])substitute[k]=90;
 assert.equal(vacancy().ok,false,'本城也有替手时不能用缺人理由改仕');
});

test('接洽提案看不到对方亲友人数，高官无法替代关系，刚入仕者不能连锁引荐',()=>{
 const s=scenario();
 assert.equal(ready(s).introducerId,ally);
 assert.equal(actual(s).transferPath,'friend');
 const hidden=structuredClone(s);
 const friend=[...servingPeople(hidden).values()].find(o=>o.faction===old&&o.unit.id!==id&&o.location!==origin);
 assert.equal(setRelationshipType(hidden,id,friend.unit.id,'liked',70),null);
 assert.deepEqual(ready(hidden),ready(s));
 assert.equal(actual(hidden).reason,'difference');
 setHireGrade(s,ally,f,4);
 assert.equal(ready(s).ok,false);
 s.campaign.day=91;
 assert.equal(ready(s).ok,true);
 s.campaign.stipends[id].grade=5;
 assert.equal(expectedGrade(s,id,f,'persuade'),5);
 s.campaign.domestic.loyalty[id]=70;
 assert.equal(ready(s).reason,'loyal');
});

test('一次大成功只谈成一轮，部分成功不算，三访后只身改仕，官阶和保护期随人',()=>{
 const s=scenario(),governor=mapNode(s,city).governor;
 Object.assign(s.campaign.stipends[id],{arrears:15,months:1,loss:4});
 assert.equal(meet(s,1,1.2),60);
 assert.equal(servingPeople(s).get(id).faction,old);
 assert.equal(meet(s,21,.45),0);
 assert.equal(ready(s).reason,'cooldown');
 assert.equal(meet(s,61,1),60);
 assert.equal(project(s).spent,720);
 assert.equal(project(s).attempts,3);
 s.campaign.day=70;
 resolveTalentOffers(s,cancelDomestic);resolveTalentOffers(s,cancelDomestic);
 const o=servingPeople(s).get(id);
 assert.deepEqual([o.faction,o.location,o.destination,o.unit.troops],[f,origin,city,0]);
 assert.equal(mapNode(s,city).governor,governor);
 assert.equal(mapNode(s,origin).owner,old);
 assert.equal(officerGrade(s,id),2);
 assert.equal(s.campaign.stipends[id].since,70);
 assert.equal(s.campaign.stipends[id].arrears,0);
 assert.equal(project(s).introducerId,ally);
 assert.equal(project(s).reason,'signed');
 assert.equal(s.campaign.talent.reports.filter(r=>r.personId===id&&r.code==='signed'&&r.grade===2).length,1);
});

test('两败即止，换城不重置九十日限制，期满从零开始',()=>{
 const s=scenario();
 meet(s,1,0);meet(s,32,0);
 assert.equal(project(s).reason,'exhausted');
 assert.equal(project(s).nextAttemptDay,123);
 s.campaign.day=122;observeFixtureCity(s,origin,f,20);
 assert.equal(ready(s).reason,'cooldown');
 assert.equal(persuasionEligibility(s,id,f,'town-24').reason,'cooldown');
 assert.equal(meet(s,123,1),60);
 assert.equal(project(s).attempts,1);
 assert.equal(project(s).spent,240);
});

test('签约复核忠诚、官阶、引荐人与预算，失效后不自动监视对手再签',()=>{
 const s=scenario(),c=mapNode(s,city);
 assert.ok(talentCandidates(s,c,'persuade').some(p=>p.id===id&&p.grade===2));
 meet(s,1,1);meet(s,21,1);
 s.campaign.day=30;
 for(const [reason,modify] of [
  ['loyal',v=>v.campaign.domestic.loyalty[id]=76],
  ['rank',v=>project(v).grade=1],
  ['budget',v=>mapNode(v,city).gold=0],
  ['difference',v=>setRelationshipType(v,id,ally,'ordinary',50)]
 ]){
  const v=structuredClone(s);
  modify(v);resolveTalentOffers(v,cancelDomestic);
  assert.equal(project(v).state,'CLOSED');
  assert.equal(project(v).reason,reason);
  assert.equal(project(v).nextAttemptDay,121);
  assert.equal(servingPeople(v).get(id).faction,old);
 }
});

test('实发才加任职忠诚，连续三月欠俸后可以洽谈，原主补发能在签约前留人',()=>{
 const s=afterGanNingDefects(old),home=mapNode(s,origin),zero={gold:0,grain:0,manpower:0};
 assert.equal(assignDomestic(s,origin,'military',id),null);
 const r=s.campaign.talent.records[id],loyalty=()=>s.campaign.domestic.loyalty[id];
 r.workedDays=29;
 s.campaign.day=30;
 finishTalentDay(s,cancelDomestic,{deferResignations:true});
 assert.equal(loyalty(),85);
 const paid=structuredClone(s);
 for(let i=0;i<2;i++)settleCityEconomy(paid,mapNode(paid,origin),{income:zero});
 assert.equal(paid.campaign.domestic.loyalty[id],86);
 home.gold=0;
 for(const [day,after] of [[30,81],[60,75],[90,67]]){
  s.campaign.day=day;
  finishTalentDay(s,cancelDomestic,{deferResignations:true});
  settleCityEconomy(s,home,{income:zero});
  assert.equal(loyalty(),after);
 }
 observeFixtureCity(s,origin,f,60);
 meet(s,91,1);meet(s,111,1);
 home.gold=10000;
 assert.equal(repayPayroll(s,origin),null);
 assert.equal(loyalty(),76);
 s.campaign.day=120;
 resolveTalentOffers(s,cancelDomestic);
 assert.equal(project(s).reason,'loyal');
 assert.equal(servingPeople(s).get(id).faction,old);
 assert.equal(assignmentFor(s,id).direction,'military');
});

test('入职九十天内不可再挖，届满按现阶议价',()=>{
 const s=scenario();
 setHireGrade(s,id,old,2);
 s.campaign.day=90;
 assert.equal(ready(s).reason,'protected');
 s.campaign.day=91;
 assert.equal(ready(s).ok,true);
 assert.equal(expectedGrade(s,id,f,'persuade'),3);
});
