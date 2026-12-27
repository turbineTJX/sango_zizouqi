import test from 'node:test';
import assert from 'node:assert/strict';
import {findCampaignRoute,newCampaign,serializeCampaign,validateCampaign} from './helpers/auto-domestic-campaign.mjs';
import {diplomaticDay,proposeDiplomatic,untilDiplomatic,stationDiplomaticRuler} from './helpers/diplomacy-campaign.mjs';
import {fundCities} from './resource-fixtures.mjs';
import {approveDiplomaticProposal,assignDiplomat,cancelDiplomaticOrder,diplomaticRoute,lordCity,prepareDiplomaticProposal} from '../diplomacy.mjs';
import {requestStrategicOrder} from '../strategic-orders.mjs';
import {departureGuardTroops} from '../information-display.mjs';
import {officerCommitments} from '../ai-policy/faction-coordination.mjs';
import {resourceCommitments} from '../ai-policy/resource-commitments.mjs';
import {projectFactionTasks} from '../ai-policy/task-ledger.mjs';
import {commandMarkup,newCommand} from '../strategic-command.mjs';

const cityId='xuchang',target='junction:chenliu:xuchang';

function envoyFixture(){
 const s=newCampaign(281,'guandu-200');fundCities(s,9000);stationDiplomaticRuler(s,'sunce');
 const home=s.cities.find(c=>c.id===cityId);
 // Fix the headcount independently of changes to the historical garrison.
 for(const source of s.cities.filter(c=>['chenliu','town-9'].includes(c.id))){
  home.units.push(...source.units.splice(0));
 }
 assert.equal(home.units.length,6);
 for(const u of home.units)u.troops=2500;
 return s;
}

function reviewGuards(s,id){
 const p=newCommand(s,'expedition',cityId);
 Object.assign(p,{step:'review',selected:[id],leader:id,advisor:id,destination:target,route:[target]});
 const before=serializeCampaign(s),html=commandMarkup(s,{officerPick:p},'').body;
 assert.equal(serializeCampaign(s),before);
 assert.doesNotMatch(html,/role="alert"/);
 const field=html.match(/<dt>可用守军<\/dt><dd>([\d,]+) 人<\/dd>/);
 assert.ok(field);
 return Number(field[1].replaceAll(',',''));
}

test('an expedition waiting for an envoy commits its resident companions only while the army can still form',()=>{
 const s=envoyFixture();
 const envoy='dun',companion='yuanxia',secondCompanion='liao',leaving='jin',seat=lordCity(s,'sunce').id;
 assert.ok(assignDiplomat(s,envoy,'friendship',{choice:'now'}).applied);
 const assignment=s.campaign.diplomacy.assignments.find(a=>a.officerId===envoy);
 const proposal=prepareDiplomaticProposal(s,assignment,{goal:'friendship',other:'sunce',targetCity:seat,
  path:diplomaticRoute(s,cityId,seat,'cao','sunce'),clauses:[{kind:'gold',from:'cao',to:'sunce',amount:150,gift:true}],score:60,reason:'friendship'});
 assert.ok(proposal);
 assert.equal(reviewGuards(s,leaving),10000);
 const command={kind:'expedition',cityId,officerIds:[envoy,companion,secondCompanion],leader:companion,advisor:envoy,target,route:[target],policy:'auto'};
 assert.deepEqual(requestStrategicOrder(s,command,'now'),{queued:true});
 const order=s.campaign.diplomacy.orders.find(q=>q.command.kind==='expedition');
 assert.ok(order);
 const saved=serializeCampaign(s),replay=validateCampaign(JSON.parse(saved));
 assert.equal(reviewGuards(replay,leaving),5000);
 assert.equal(cancelDiplomaticOrder(s,order.id),null);
 assert.equal(reviewGuards(s,leaving),10000);
 untilDiplomatic(replay,()=>replay.campaign.diplomacy.orders.length===0,4);
 const army=replay.armies.find(a=>a.units.some(u=>u.id===companion));
 assert.deepEqual(army?.units.map(u=>u.id),command.officerIds);
 assert.equal(army.travel?.from,cityId);

 const redirected=validateCampaign(JSON.parse(saved));
 assert.deepEqual(requestStrategicOrder(redirected,{...command,officerIds:[companion],leader:companion,advisor:companion},'now'),{applied:true});
 assert.ok(redirected.campaign.diplomacy.orders.some(q=>q.id===order.id));
 const remaining=reviewGuards(redirected,leaving);
 untilDiplomatic(redirected,()=>redirected.campaign.diplomacy.orders.length===0,4);
 assert.ok(redirected.cities.find(c=>c.id===cityId).units.some(u=>u.id===secondCompanion));
 assert.equal(remaining,7500);
});

test('aid troops remain available during negotiation and are committed once the deployment is signed',()=>{
 const s=envoyFixture();
 const route=findCampaignRoute(s,cityId,'ye','cao'),leaving='jin',relief='yuanxia';
 const {p}=proposeDiplomatic(s,{goal:'aid',clauses:[{kind:'deploy',from:'cao',to:'sunce',cityId,targetId:'ye',enemy:'yuan',
  officerIds:[relief],troops:2500,days:20,route,task:'attack',deadline:181,duration:20}]});
 function checkReservation(expected){
  const officers=officerCommitments(s,relief).filter(r=>r.kind==='diplomacy'&&r.owner.id===p.id);
  const grain=resourceCommitments(s,cityId,'grain').filter(r=>r.kind==='diplomatic-deploy'&&r.owner.id===p.id);
  const claims=projectFactionTasks(s).tasks.filter(t=>t.kind==='diplomatic-deploy'&&t.claims.some(c=>c.resource==='officer:'+relief));
  assert.deepEqual([officers.length,grain.length,claims.length],[expected,expected,expected],p.status);
  if(expected){
   assert.ok(grain[0].amount>0);
   const except={excludeDiplomacyId:p.id};
   assert.ok(!officerCommitments(s,relief,except).some(r=>r.owner===p));
   assert.ok(!resourceCommitments(s,cityId,'grain',except).some(r=>r.owner===p));
  }
 }
 assert.equal(reviewGuards(s,leaving),12500);
 checkReservation(0);
 untilDiplomatic(s,()=>p.status==='pending'&&s.campaign.phase==='planning');
 checkReservation(0);
 for(const faction of p.factions)if(!p.approvals[faction]){
  assert.equal(approveDiplomaticProposal(s,p.id,p.version,{faction,automatic:faction!=='cao'}),null);
 }
 checkReservation(0);
 diplomaticDay(s);
 const deployment=p.clauses[0];
 assert.equal(s.campaign.phase,'executing');assert.equal(p.status,'signed');
 assert.equal(deployment.status,'waiting');assert.equal(deployment.armyId,undefined);
 checkReservation(1);
 assert.equal(departureGuardTroops(s,s.cities.find(c=>c.id===cityId),[leaving]),10000);
 diplomaticDay(s);
 const army=s.armies.find(a=>a.id===deployment.armyId);
 assert.deepEqual(army?.units.map(u=>u.id),[relief]);
 assert.equal(army.travel?.from,cityId);
 checkReservation(0);
});
