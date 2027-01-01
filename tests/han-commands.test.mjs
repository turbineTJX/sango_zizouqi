import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign} from '../strategic-campaign.mjs';
import {HAN_COMMANDS,HAN_COURT,HAN_MANDATE,YELLOW_TURBANS} from '../data/design/han-commands.mjs';
import {settleRevolts} from '../officer-revolt.mjs';
import {validateRevolts,revoltWarning} from '../revolt-state.mjs';
import {servingPeople} from '../serving-people.mjs';
import {isMainCity} from '../city-classification.mjs';
import {diplomaticProtection,factionsHostile} from '../diplomacy-relations.mjs';
import {advanceDiplomacy,validateDiplomacy} from '../diplomacy.mjs';

const opening=()=>newCampaign(417,'yellow-184',undefined,{allAI:true});
const city=(s,id)=>s.cities.find(c=>c.id===id);
// Isolate the political settlement. These dates do not simulate daily movement or the intervening battles.
function settle(s,day){
 s.campaign.day=day;s.turn=day/10;
 settleRevolts(s);
}
const check=s=>validateRevolts(s,(ok,message)=>assert.ok(ok,message));
function inventory(s){
 return {
  stocks:s.cities.map(c=>[c.id,c.gold,c.grain,c.manpower,c.garrison]),
  units:s.cities.flatMap(c=>c.units.map(u=>[c.id,u.id,u.troops,u.wounded])),
  idle:s.campaign.idle.map(o=>[o.location,o.unit.id,o.unit.troops,o.unit.wounded])
 };
}

test('黄巾开局保留一百四十名在职和十八万二千兵，各镇主将实际领兵驻守主城',()=>{
 const s=opening(),roster=servingPeople(s);
 assert.equal(roster.size,140);
 const troops=f=>[...roster.values()].filter(o=>o.faction===f).reduce((sum,o)=>sum+o.unit.troops,0);
 assert.deepEqual([troops(HAN_COURT),troops(YELLOW_TURBANS)],[148000,34000]);
 for(const q of HAN_COMMANDS){
  const o=roster.get(q.leader);
  assert.equal(o.faction,HAN_COURT);
  assert.ok(o.unit.troops>0&&q.seats.includes(o.location),q.leader);
  for(const id of q.seats)assert.ok(isMainCity(city(s,id)),id);
  for(const id of q.district)assert.ok(city(s,id),id);
 }
});

test('诏令隔旬复核，主将调离、缺粮或围城均会阻止交接',()=>{
 const s=opening(),r=s.campaign.revolts;
 settle(s,40);
 assert.deepEqual(r.warnings.cao,{day:40,parent:HAN_COURT,city:'chenliu',kind:'mandate'});
 assert.equal(revoltWarning(s,city(s,'chenliu'),'cao'),false);
 check(s);
 settle(s,40);
 assert.equal(r.foundings.length,0);
 for(const block of [
  (copy,c)=>{const [u]=c.units.splice(c.units.findIndex(x=>x.id==='cao'),1);city(copy,'luoyang').units.push(u);},
  (_,c)=>{c.grain=HAN_MANDATE.minimumGrain-1;},
  (copy,c)=>copy.campaign.battles.push({cityId:c.id,kind:'siege',settled:false})
 ]){
  const copy=structuredClone(s),c=city(copy,'chenliu');
  block(copy,c);settle(copy,50);
  assert.equal(c.owner,HAN_COURT);
  assert.equal(copy.campaign.revolts.foundings.length,0);
  assert.equal(copy.campaign.revolts.warnings.cao,undefined);
 }
 const invalid=structuredClone(s);
 invalid.campaign.revolts.warnings.cao.parent=YELLOW_TURBANS;
 assert.throws(()=>check(invalid),/反叛记录/);
});

test('分镇当旬保留他城仍有效的异动，下一旬才复核起兵',()=>{
 const s=opening(),camp=s.campaign,r=camp.revolts,c=city(s,'town-11'),id='person-17';
 c.governor=id;c.garrison=0;camp.domestic.loyalty[id]=40;r.seed=1972;
 settle(s,40);
 const warning={day:40,parent:HAN_COURT,city:c.id,kind:'governor'};
 assert.deepEqual(r.warnings[id],warning);
 const reassured=structuredClone(s);
 reassured.campaign.domestic.loyalty[id]=100;
 settle(reassured,50);
 assert.equal(reassured.campaign.revolts.warnings[id],undefined);
 settle(s,50);
 assert.deepEqual(r.foundings.map(f=>f.leader),['cao']);
 assert.deepEqual(r.warnings[id],warning);
 assert.equal(r.seed,1972);
 assert.equal(camp.talent.reports.filter(e=>e.personId===id&&e.code==='revolt-warning').length,1);
 check(s);
 settle(s,60);
 assert.deepEqual(r.foundings.map(f=>[f.day,f.leader]),[[50,'cao'],[60,id]]);
 assert.equal(r.warnings[id],undefined);
 check(s);
});

test('陈留与蓟分镇只交接现有驻军，互不侵犯到期前共同讨贼',()=>{
 const s=opening(),r=s.campaign.revolts,before=inventory(s);
 for(const day of [40,50,60,70])settle(s,day);
 assert.deepEqual(r.foundings.map(f=>[f.day,f.leader,f.kind]),[[50,'cao','mandate'],[70,'person-636','mandate']]);
 const [cao,bei]=r.foundings.map(f=>f.id);
 assert.equal(city(s,'chenliu').owner,cao);
 // Qiao is no longer directly connected to Chenliu. Reaching it now
 // crosses another command's seat, so both the post and its guard stay Han.
 assert.equal(city(s,'atlas-qiao').owner,HAN_COURT);
 assert.equal(servingPeople(s).get('dun').faction,HAN_COURT);
 assert.equal(city(s,'town-3').owner,bei);
 for(const id of ['xuchang','town-12','atlas-zhongshan'])assert.equal(city(s,id).owner,YELLOW_TURBANS);
 assert.deepEqual(inventory(s),before);
 const people=servingPeople(s);
 assert.equal(people.size,140);
 assert.equal(before.units.length+before.idle.length,people.size);
 for(const [f,ids] of [[cao,['cao','yuanxia']],[bei,['person-636','person-99','person-433','person-123']]]){
  assert.ok(factionsHostile(s,f,YELLOW_TURBANS));
  for(const id of ids)assert.equal(people.get(id).faction,f);
 }
 check(s);validateDiplomacy(s);
 const invalid=structuredClone(s);
 invalid.campaign.revolts.foundings[0].parent=YELLOW_TURBANS;
 assert.throws(()=>check(invalid),/反叛记录/);
 s.campaign.day=HAN_MANDATE.truceEnd;
 const pacts=[];
 for(const [a,b] of [[cao,HAN_COURT],[bei,HAN_COURT],[cao,bei]]){
  for(const [x,y] of [[a,b],[b,a]]){
   const {c}=diplomaticProtection(s,x,y);
   assert.equal(c.kind,'nonaggression');
   assert.equal(c.untilDay,HAN_MANDATE.truceEnd);
   pacts.push(c);
  }
 }
 s.campaign.day++;
 advanceDiplomacy(s);
 for(const c of pacts){
  assert.equal(c.status,'expired');
  assert.equal(diplomaticProtection(s,c.from,c.to),undefined);
 }
});
