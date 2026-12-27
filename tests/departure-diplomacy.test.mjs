import test from 'node:test';
import assert from 'node:assert/strict';
import {findCampaignRoute,newCampaign,serializeCampaign,validateCampaign} from './helpers/auto-domestic-campaign.mjs';
import {diplomaticDay,proposeDiplomatic,untilDiplomatic,stationDiplomaticRuler} from './helpers/diplomacy-campaign.mjs';
import {fundCities} from './resource-fixtures.mjs';
import {approveDiplomaticProposal,assignDiplomat,cancelDiplomaticOrder,diplomaticRoute,lordCity,prepareDiplomaticProposal} from '../diplomacy.mjs';
import {cancelPlayerOrder,requestFactionOrder,requestStrategicOrder} from '../strategic-orders.mjs';
import {departureGuardTroops} from '../information-display.mjs';
import {officerCommitments} from '../ai-policy/faction-coordination.mjs';
import {resourceCommitments} from '../ai-policy/resource-commitments.mjs';
import {projectFactionTasks} from '../ai-policy/task-ledger.mjs';
import {changeCommandUnit,commandMarkup,expeditionFormation,newCommand,prepareCommandFormation,selectCommandOfficers} from '../strategic-command.mjs';

const cityId='xuchang',target='junction:chenliu:xuchang';

function envoyFixture(){
 const s=newCampaign(281,'guandu-200');fundCities(s,9000);stationDiplomaticRuler(s,'sunce');
 const home=s.cities.find(c=>c.id===cityId);
 // Fix the headcount independently of changes to the historical garrison.
 for(const source of s.cities.filter(c=>c.id==='chenliu')){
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

function sendEnvoy(s,envoy){
 const seat=lordCity(s,'sunce').id;
 assert.ok(assignDiplomat(s,envoy,'friendship',{choice:'now'}).applied);
 const assignment=s.campaign.diplomacy.assignments.find(a=>a.officerId===envoy);
 const proposal=prepareDiplomaticProposal(s,assignment,{goal:'friendship',other:'sunce',targetCity:seat,
  path:diplomaticRoute(s,cityId,seat,'cao','sunce'),clauses:[{kind:'gold',from:'cao',to:'sunce',amount:150,gift:true}],score:60,reason:'friendship'});
 assert.ok(proposal);
}

test('an expedition waiting for an envoy commits its resident companions only while the army can still form',()=>{
 const s=envoyFixture();
 const envoy='dun',companion='yuanxia',secondCompanion='liao',leaving='jin';
 sendEnvoy(s,envoy);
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

function expedition(officerIds,formation){
 return {kind:'expedition',cityId,officerIds,leader:officerIds[0],advisor:officerIds.at(-1),target,route:[target],policy:'auto',formation};
}

test('redirecting a guard needed for a deferred muster releases its companions in the review',()=>{
 const s=envoyFixture();
 sendEnvoy(s,'dun');
 const departure=expedition(['dun','yuanxia'],{garrisonIds:['liao'],troops:{dun:4000,liao:1000}});
 assert.deepEqual(requestStrategicOrder(s,departure,'now'),{queued:true});
 const saved=serializeCampaign(s),world=validateCampaign(JSON.parse(saved));
 const conflicting=expedition(['jin'],{garrisonIds:['liao'],troops:{jin:4000,liao:1000}});
 assert.ok(requestStrategicOrder(world,conflicting,'now').error);
 assert.equal(serializeCampaign(world),saved);
 // While Zhang Liao is present, the order commits Xiahou Yuan. If Zhang Liao leaves,
 // the original order cannot assemble, even before the envoy returns.
 assert.equal(reviewGuards(world,'jin'),7500);
 assert.equal(reviewGuards(world,'liao'),10000);
 assert.deepEqual(requestStrategicOrder(world,expedition(['liao']),'now'),{applied:true});
 assert.equal(world.campaign.diplomacy.orders.length,1);
 assert.equal(reviewGuards(world,'jin'),7500);
 untilDiplomatic(world,()=>world.campaign.diplomacy.orders.length===0,4);
 const home=world.cities.find(c=>c.id===cityId);
 assert.ok(home.units.some(u=>u.id==='yuanxia'&&u.troops===2500));
 assert.ok(home.units.some(u=>u.id==='dun'&&u.troops===2500));
 assert.ok(!world.armies.some(a=>a.units.some(u=>u.id==='yuanxia')));
});

test('an envoy is recalled only after the whole muster validates, then the saved formation applies on return',()=>{
 const s=envoyFixture();
 sendEnvoy(s,'dun');
 const delayed={...expedition(['jin']),notBeforeDay:s.campaign.day+2};
 assert.deepEqual(requestStrategicOrder(s,delayed,'now'),{queued:true});
 const formation={garrisonIds:['cao','chu'],disbandIds:['jin'],types:{cao:'archer'},troops:{dun:4000,cao:1000,chu:2500}};
 const order=expedition(['dun','yuanxia'],formation);
 const before=serializeCampaign(s);
 const borrowing=expedition(['dun'],{garrisonIds:['jin'],troops:{dun:4000,jin:1000}});
 assert.ok(requestStrategicOrder(s,borrowing,'now').error);
 assert.equal(serializeCampaign(s),before);
 assert.ok(requestStrategicOrder(s,order,'now').error);
 assert.equal(serializeCampaign(s),before);
 assert.ok(cancelPlayerOrder(s,s.campaign.domestic.orders[0].id));
 const clean=serializeCampaign(s),city=s.cities.find(c=>c.id===cityId);
 const initial=[city.gold,city.manpower];
 assert.ok(requestStrategicOrder(s,{...order,advisor:'cao'},'now').error);
 assert.equal(serializeCampaign(s),clean);
 const p=Object.assign(newCommand(s,'expedition',cityId),formation,{selected:order.officerIds,formationPool:formation.garrisonIds});
 const preview=prepareCommandFormation(s,p);
 assert.equal(preview.error,undefined);
 assert.equal(serializeCampaign(s),clean);
 assert.deepEqual(requestStrategicOrder(s,order,'now'),{queued:true});
 const world=validateCampaign(JSON.parse(serializeCampaign(s)));
 const home=state=>state.cities.find(c=>c.id===cityId);
 assert.deepEqual([home(world).gold,home(world).manpower],initial);
 assert.ok(home(world).units.some(u=>u.id==='jin'));
 assert.ok(home(world).units.some(u=>u.id==='cao'&&u.troops===2500));
 // The unformed local recruit is still eligible, so Xiahou Yuan and Yu Jin
 // (pending disbandment) are both unavailable to the next preview.
 assert.equal(reviewGuards(world,'liao'),5000);
 untilDiplomatic(world,()=>world.campaign.diplomacy.orders.length===0,4);
 const army=world.armies.find(a=>a.units.some(u=>u.id==='dun'));
 assert.deepEqual(army?.units.map(u=>[u.id,u.troops]),[['dun',4000],['yuanxia',2500]]);
 assert.equal(home(world).governor,'cao');
 const guards=units=>units.filter(u=>!order.officerIds.includes(u.id)).map(u=>[u.id,u.type,u.troops]);
 assert.deepEqual(guards(home(world).units),guards(home(preview.state).units));
});

test('changing the marching commander preserves edits without enlisting a cancelled recruit',()=>{
 const s=envoyFixture(),p=newCommand(s,'expedition',cityId),before=serializeCampaign(s);
 assert.equal(changeCommandUnit(s,p,'cao','troops',1000),null);
 assert.equal(changeCommandUnit(s,p,'dun','troops',4000),null);
 p.formationPool.push('jin');p.troops.jin=2500;
 p.troops.chu=1000; // Opening an editor initializes the field before confirmation.
 for(const [leader,guard] of [['dun','cao'],['cao','dun'],['dun','cao']]){
  selectCommandOfficers(p,[leader]);
  const formation=expeditionFormation(s,p);
  assert.deepEqual(formation.garrisonIds,[guard]);
  const preview=prepareCommandFormation(s,p);
  assert.equal(preview.error,undefined);
  const home=preview.state.cities.find(c=>c.id===cityId);
  assert.equal(home.units.find(u=>u.id==='dun').troops,4000);
  assert.equal(home.units.find(u=>u.id==='cao').troops,1000);
  assert.ok(!home.units.some(u=>u.id==='chu'));
  const next=structuredClone(s);
  assert.deepEqual(requestStrategicOrder(next,expedition(p.selected,formation),'now'),{applied:true});
  const actual=validateCampaign(JSON.parse(serializeCampaign(next)));
  const city=actual.cities.find(c=>c.id===cityId);
  assert.equal(actual.armies.find(a=>a.leader===leader).units[0].troops,p.troops[leader]);
  assert.equal(city.units.find(u=>u.id===guard).troops,p.troops[guard]);
  assert.ok(!city.units.some(u=>u.id==='chu'));
  assert.equal(serializeCampaign(s),before);
 }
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
 const formation={garrisonIds:[relief],troops:{[relief]:1000,[leaving]:4000}};
 const adjust=expedition([leaving],formation);
 assert.deepEqual(requestStrategicOrder(structuredClone(s),adjust,'now'),{applied:true});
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
 const saved=serializeCampaign(s);
 assert.ok(requestFactionOrder(s,'cao',adjust,'now',true).error);
 assert.equal(serializeCampaign(s),saved);
 assert.equal(departureGuardTroops(s,s.cities.find(c=>c.id===cityId),[leaving]),10000);
 diplomaticDay(s);
 const army=s.armies.find(a=>a.id===deployment.armyId);
 assert.deepEqual(army?.units.map(u=>u.id),[relief]);
 assert.equal(army.travel?.from,cityId);
 checkReservation(0);
});
