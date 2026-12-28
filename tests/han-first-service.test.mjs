import assert from 'node:assert/strict';
import test from 'node:test';
import {newCampaign} from '../strategic-campaign.mjs';
import {settleRevolts} from '../officer-revolt.mjs';
import {isMainCity} from '../city-classification.mjs';
import {cancelDomestic} from '../domestic-appointments.mjs';
import {firstService,knownTalentWorld,servingPeople,talentEligibility,willingness} from '../talent-core.mjs';
import {activateScheduledScenarioPeople,finishTalentDay,startTalentProject} from '../talent-lifecycle.mjs';
import {setRelationshipType} from '../relationships.mjs';
import {HAN_FIRST_PATRONS} from '../data/design/historical-service.mjs';
import {OFFICER_BY_ID} from '../officer-catalog.mjs';

const opening=()=>newCampaign(417,'yellow-184');
const free=(s,id)=>s.campaign.domestic.people.find(p=>p.id===id);
const town=(s,id)=>s.cities.find(c=>c.id===id);
const tick=(s,day)=>{
 s.campaign.day=day;
 finishTalentDay(s,cancelDomestic,{deferResignations:true});
};

// Start after the initial search period and settle the real notices and
// appointments in order, retaining the original garrisons and loyalties.
function found(s,city='chenliu',leader='cao'){
 const camp=s.campaign;
 for(let day=230;day<=400;day+=10){
  camp.day=day;s.turn=day/10;
  const notice=camp.revolts.warnings[leader];
  settleRevolts(s);
  const house=camp.revolts.foundings.find(h=>h.leader===leader&&h.kind==='mandate');
  if(!house)continue;
  assert.equal(notice?.kind,'mandate');
  assert.equal(notice.day,house.day-10);
  assert.equal(town(s,city).owner,house.id);
  return house.id;
 }
 assert.fail('未获分镇 '+leader);
}

test('黄巾诸侯按本局君主和实际主城吸引初仕者，旧主家、他局与已仕者不混用',()=>{
 for(const [id,patrons] of Object.entries(HAN_FIRST_PATRONS)){
  assert(OFFICER_BY_ID[id]&&patrons.length&&!patrons.includes(id));
  for(const lord of patrons)assert(OFFICER_BY_ID[lord]);
 }
 for(const [city,lord,id] of [
  ['chenliu','cao','person-255'],['town-32','person-366','person-246'],
  ['town-3','person-636','person-290'],['town-3','person-636','person-396']
 ]){
  const s=opening(),p=free(s,id);
  assert.equal(firstService(s,id),null);
  assert.equal(firstService(s,'person-472'),'force-30');
  const f=found(s,city,lord);
  assert.equal(p.status,'NOT_DEBUTED');
  assert(!s.campaign.talent.knowledge[f][id]);
  s.campaign.day=p.debutDay;activateScheduledScenarioPeople(s);
  assert.equal(p.status,'FREE');
  assert.equal(firstService(s,id),f);
  const view=knownTalentWorld(s,f);
  assert(!view.campaign.revolts.foundings);
  assert.equal(firstService(view,id),f);
  assert.equal(talentEligibility(view,id,f,city,'hire').reason,'invalid');
  assert.equal(firstService(s,lord),null);
  assert.equal(firstService(s,'dun'),null);
  for(const seat of s.cities.filter(c=>c.owner===f&&isMainCity(c))){
   assert.equal(firstService(s,id),f);
   seat.owner='neutral';
  }
  assert.equal(firstService(s,id),null);
 }
 assert.equal(firstService(opening(),'person-255'),null);
});

test('主家晚立时尚未任职的戏志才从许昌实际赴陈留，先有线索再谈签约',()=>{
 const s=opening(),id='person-127',p=free(s,id),f=found(s);
 const t=s.campaign.talent;
 assert.equal(p.debutDay,1);
 assert.equal(p.cityId,'xuchang');
 const held=structuredClone(s);
 held.campaign.day=310;
 const city=town(held,'xuchang');
 startTalentProject(held,{officerId:city.units[0].id,action:{key:'hire',targetId:id,cost:180}},city);
 tick(held,320);
 assert.equal(free(held,id).travel,null);
 const hostile=structuredClone(s);
 assert.equal(setRelationshipType(hostile,id,'cao','disliked',0),null);
 assert.equal(willingness(hostile,id,f).interest,undefined);
 const expired=structuredClone(s);
 Object.assign(expired.campaign.talent.records[id],{phase:'WAIT',phaseUntilDay:500});
 tick(expired,430);
 assert.equal(free(expired,id).travel,null);
 tick(s,320);
 assert.equal(p.travel.path.at(-1),'chenliu');
 assert(!t.knowledge[f][id]);
 for(let d=321;d<=360&&!t.knowledge[f][id];d++)tick(s,d);
 assert.equal(p.cityId,'chenliu');
 assert.equal(t.knowledge[f][id].locationConfirmed,true);
 assert(!servingPeople(s).has(id));
 const view=knownTalentWorld(s,f);
 assert(talentEligibility(view,id,f,'chenliu','hire').interest>0);
 t.records[id].meritFaction='force-30';
 assert.equal(firstService(s,id),null);
});

test('曹氏亲族仍按原定年份和谯城归属登场，易主转在野后才有求仕机会',()=>{
 const intact=opening(),changed=opening(),f=found(changed);
 town(changed,'atlas-qiao').owner=f;
 for(const id of ['person-342','person-337','person-338']){
  const day=free(intact,id).debutDay;
  for(const s of [intact,changed]){
   s.campaign.day=day-1;activateScheduledScenarioPeople(s);
   assert.equal(free(s,id).status,'NOT_DEBUTED');
   s.campaign.day=day;activateScheduledScenarioPeople(s);
  }
  assert.equal(servingPeople(intact).get(id).faction,'force-30');
  assert.equal(firstService(intact,id),null);
  assert.equal(free(changed,id).status,'FREE');
  assert(!servingPeople(changed).has(id));
  assert.equal(firstService(changed,id),f);
 }
});
