import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign} from './helpers/auto-domestic-campaign.mjs';
import {approveAndSign,diplomaticDay,proposeDiplomatic,stationDiplomaticRuler,untilDiplomatic} from './helpers/diplomacy-campaign.mjs';
import {fieldFromCity} from './helpers/field-campaign.mjs';
import {advanceDiplomacy,diplomaticRoute} from '../diplomacy.mjs';
import {diplomaticPassage,factionsAllied,factionsHostile} from '../diplomacy-relations.mjs';
import {beginMission} from '../diplomatic-travel.mjs';
import {servingPeople} from '../serving-people.mjs';

const gate='town-5',host='force-2',destination='town-4';
// From Chenliu, negotiate access to Pingyuan first. A separate proposal can
// then reach Nanpi. The transit ruler is not a party to the second proposal.
const fixtures=new Map();
function visit(duration=90){
 if(!fixtures.has(duration)){
  const s=newCampaign(417,'coalition-190','cao');
  for(const f of [host,'yuan'])stationDiplomaticRuler(s,f);
  assert.equal(diplomaticRoute(s,'chenliu',destination,'cao','yuan'),null);
  const {p}=proposeDiplomatic(s,{goal:'friendship',direction:'friendship',other:host,clauses:[
   {kind:'gold',from:'cao',to:host,amount:150,gift:true},
   {kind:'envoyPass',from:host,to:'cao',duration}
  ]});
  approveAndSign(s,p);
  untilDiplomatic(s,()=>s.campaign.phase==='planning');
  fixtures.set(duration,serializeCampaign(s));
 }
 const s=validateCampaign(JSON.parse(fixtures.get(duration)));
 assert.ok(factionsHostile(s,'cao',host));
 assert.ok(diplomaticPassage(s,'cao',gate,'envoy'));
 const {p,o}=proposeDiplomatic(s,{goal:'alliance',other:'yuan',relation:62,clauses:[
  {kind:'nonaggression',from:'cao',to:'yuan',duration:180},
  {kind:'nonaggression',from:'yuan',to:'cao',duration:180},
  // The two courts have no common frontier with force-14 in this opening.
  // Negotiate the alliance itself without an unrelated pledge to bar aid.
  {kind:'alliance',from:'cao',to:'yuan',duration:180,enemy:'force-14'}
 ]});
 assert.ok(o.unit.mission.route.includes(gate));
 assert.equal(diplomaticPassage(s,'cao',gate,'envoy',p.id),false);
 return {s,p,u:o.unit};
}

test('使臣凭另一份有效通行约赴第三方签署同盟，读档后仍能原路返城',()=>{
 const {s,p,u}=visit();
 approveAndSign(s,p);
 assert.equal(u.mission.phase,'return');
 assert.ok(u.mission.route.includes(gate));
 const restored=validateCampaign(JSON.parse(serializeCampaign(s)));
 const envoy=servingPeople(restored).get(u.id).unit;
 untilDiplomatic(restored,()=>!envoy.mission,6);
 assert.equal(servingPeople(restored).get(u.id).location,'chenliu');
 assert.ok(factionsAllied(restored,'cao','yuan'));
 assert.ok(factionsHostile(restored,'cao',host));
});

test('通行约在使臣途中到期，下一站重新核准，未进入交涉',()=>{
 const {s,p,u}=visit(11);
 const permit=s.campaign.diplomacy.contracts.flatMap(c=>c.clauses).find(c=>c.kind==='envoyPass'&&c.from===host);
 untilDiplomatic(s,()=>s.campaign.day===permit.untilDay);
 assert.equal(diplomaticPassage(s,'cao',gate,'envoy'),true);
 diplomaticDay(s);
 assert.equal(diplomaticPassage(s,'cao',gate,'envoy'),false);
 untilDiplomatic(s,()=>u.mission.blocked==='通行路线受阻',5);
 assert.equal(u.mission.route[0],gate);
 assert.equal(p.status,'outbound');
 assert.equal(p.progress,0);
});

test('通行许可不穿越实际敌军，不给押送、商队和军团放行',()=>{
 const {s,p,u}=visit();
 for(const kind of ['military','trade','station'])assert.equal(diplomaticPassage(s,'cao',gate,kind),false);
 for(const purpose of ['cargo','prisoner','collect-cargo','collect-prisoner','evacuation']){
  assert.equal(beginMission(s,{},{
   faction:'cao',homeCity:'chenliu',targetCity:destination,other:'yuan',projectId:p.id,purpose
  }),false);
 }
 untilDiplomatic(s,()=>u.mission.route[0]===gate,5);
 const c=s.cities.find(c=>c.id===gate),guard=c.units.find(o=>!o.mission&&o.troops&&o.id!==c.governor&&o.id!=='person-636');
 assert.ok(guard);
 fieldFromCity(s,c.id,{ids:[guard.id]});
 advanceDiplomacy(s);
 assert.equal(u.mission.blocked,'通行路线受阻');
 assert.equal(u.mission.route[0],gate);
 assert.equal(p.status,'outbound');
});
