import test from 'node:test';
import assert from 'node:assert/strict';
import {planningFront} from './helpers/strategic-planning.mjs';
import {serializeCampaign} from '../strategic-campaign.mjs';
import {planStrategicAI} from '../strategic-ai.mjs';
import {proposeFactionPlanning,commitFactionPlanning,runFactionPlanning,runDecisionModule} from '../ai-policy/action-runtime.mjs';
import {installWorld} from '../ai-policy/planning-transaction.mjs';
import {prepareDepartureUnits} from '../campaign-muster.mjs';

test('a changed admitted draft cannot bypass the faction task and resource checks',()=>{
 const {s}=planningFront(),before=serializeCampaign(s),p=proposeFactionPlanning(s,draft=>planStrategicAI(draft));
 p.draft.cities[0].gold++;
 assert.throws(()=>commitFactionPlanning(s,p),/草案被修改/);assert.equal(serializeCampaign(s),before);
});
test('a newer real-world change invalidates an earlier faction proposal without overwriting it',()=>{
 const {s}=planningFront(),p=proposeFactionPlanning(s,draft=>planStrategicAI(draft));
 s.cities[0].gold--;const newer=serializeCampaign(s);
 assert.throws(()=>commitFactionPlanning(s,p),/已过期/);assert.equal(serializeCampaign(s),newer);
});
test('an admitted faction proposal is single-use and keeps external city references live',()=>{
 const {s,home}=planningFront(),p=proposeFactionPlanning(s,draft=>planStrategicAI(draft));
 commitFactionPlanning(s,p);assert.strictEqual(s.cities.find(c=>c.id===home.id),home);
 assert.ok(s.armies.some(a=>a.faction==='yuan'));const done=serializeCampaign(s);
 assert.throws(()=>commitFactionPlanning(s,p),/已过期/);assert.equal(serializeCampaign(s),done);
});

test('immediate planning and a separate proposal charge nested muster actions exactly once',()=>{
 const {s,home}=planningFront(),copy=structuredClone(s),{gold,manpower}=home;
 const muster=draft=>runDecisionModule('muster',[draft],()=>{
  const c=draft.cities.find(city=>city.id===home.id),u=c.units[0];
  assert.equal(prepareDepartureUnits(draft,c.id,[u.id],{[u.id]:u.type},true,{[u.id]:u.troops+500},[],{},{faction:c.owner,scheduled:true}),null);
 });
 const plan=runFactionPlanning(s,muster);
 assert.deepEqual(plan,commitFactionPlanning(copy,proposeFactionPlanning(copy,muster)));
 assert.equal(serializeCampaign(s),serializeCampaign(copy));
 assert.ok(home.gold<gold&&home.manpower<manpower);
 const changes=[{cityId:home.id,key:'gold',delta:home.gold-gold},{cityId:home.id,key:'manpower',delta:home.manpower-manpower}];
 const [outer,...children]=plan.actions;
 assert.deepEqual(plan.effects,[{module:'muster',changes}]);
 assert.deepEqual(outer.changes,changes);
 assert.ok(children.some(a=>a.name==='recruitLocalUnits'));
 assert.ok(children.every(a=>a.parent===outer.sequence&&!a.changes.length));
});

test('an immediate proposal rejects stale sources and unserializable drafts before writeback',()=>{
 const {s,home}=planningFront();
 let newer;
 assert.throws(()=>runFactionPlanning(s,draft=>{
  draft.cities[0].grain--;
  home.gold--;newer=serializeCampaign(s);
 }),/已过期/);
 assert.equal(serializeCampaign(s),newer);
 assert.throws(()=>runFactionPlanning(s,draft=>{
  draft.cities[0].grain--;draft.campaign.invalid=draft;
 }),TypeError);
 assert.equal(serializeCampaign(s),newer);
});

test('installing a draft follows live officers across containers and keeps battle history separate',()=>{
 const a={id:'a',troops:1000},b={id:'b',troops:2000},c={id:'c',troops:0};
 const home={id:'home',units:[a]},army={id:'army',units:[b]},shared={gold:8};
 const frame=[1,2,3],recorded={...a};
 const s={cities:[home,{id:'other',units:[]}],armies:[army],campaign:{
  idle:[{unit:c}],battles:[{id:'battle',units:[recorded],frames:[frame]}],left:shared,right:shared
 }};
 const draft=structuredClone(s),[first]=draft.cities[0].units;
 const [second]=draft.armies[0].units,[{unit:third}]=draft.campaign.idle;
 draft.cities.reverse();
 draft.cities[1].units=[third];draft.armies[0].units=[first];draft.campaign.idle=[{unit:second}];
 first.troops=900;third.troops=1500;second.troops=0;
 draft.campaign.right={gold:5};draft.campaign.alias=draft.campaign.right;
 draft.campaign.battles[0].frames[0].splice(1,2,4);
 installWorld(s,draft);
 assert.deepEqual(s,draft);
 assert.equal(s.cities[1],home);assert.equal(s.armies[0],army);
 assert.equal(home.units[0],c);assert.equal(army.units[0],a);assert.equal(s.campaign.idle[0].unit,b);
 assert.equal(s.campaign.battles[0].units[0],recorded);assert.equal(recorded.troops,1000);
 assert.equal(s.campaign.battles[0].frames[0],frame);assert.deepEqual(frame,[1,4]);
 assert.equal(s.campaign.left,shared);assert.notEqual(s.campaign.right,shared);
 assert.equal(s.campaign.right,s.campaign.alias);
 draft.campaign.right.gold++;assert.equal(s.campaign.right.gold,5);
});
