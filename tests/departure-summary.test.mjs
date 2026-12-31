import {metricText} from './helpers/metric-text.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign,beginExecution,advanceCampaignDay,dailyConsumption} from '../strategic-campaign.mjs';
import {newCommand,commandMarkup,selectCommandPoint} from '../strategic-command.mjs';
import {cancelPlayerOrder,requestFactionOrder,requestStrategicOrder} from '../strategic-orders.mjs';
import {setDomesticAutoApprove} from '../domestic.mjs';
import {residentArmy} from '../city-personnel.mjs';
import {busyFixture} from './helpers/domestic-orders.mjs';
import {fieldFromCity} from './helpers/field-campaign.mjs';
import {marchItinerary} from '../strategic-movement.mjs';
import {cityVisible} from '../strategic-vision.mjs';

test('departure review separates real remaining guards from reserves and away commanders',()=>{
 const s=newCampaign(203,'guandu-200'),c=s.cities.find(c=>c.owner==='cao'&&c.units.length>=3&&c.id!=='chenliu'),[leaving,guard,away]=c.units;
 leaving.troops=3000;leaving.wounded=100;guard.troops=1200;guard.wounded=500;
 away.troops=2000;away.mission={type:'hire',location:'chenliu',route:[]};
 for(const u of c.units.slice(3))u.troops=0;
 c.grain=310;c.manpower=20000;
 const p=newCommand(s,'expedition',c.id);
 Object.assign(p,{step:'review',selected:[leaving.id],leader:leaving.id,advisor:leaving.id,destination:'chenliu'});
 const before=serializeCampaign(s),html=commandMarkup(s,{officerPick:p,personnel:{}},'').body;
 assert.match(metricText(html),/<dt>可用守军<\/dt><dd>1,200 人<\/dd>/);
 assert.equal(serializeCampaign(s),before);
});

function expedition(cityId,ids,target){
 return {kind:'expedition',cityId,officerIds:ids,leader:ids[0],advisor:ids[0],target,policy:'auto'};
}

test('a long departure distinguishes the approach from retracing the route using only observed supplies',()=>{
 const s=newCampaign(203,'guandu-200'),c=s.cities.find(c=>c.id==='chenliu'),u=c.units.find(u=>u.troops>0);
 const p={...newCommand(s,'expedition',c.id),step:'review',selected:[u.id],leader:u.id,advisor:u.id,destination:'runan'};
 const preview=()=>commandMarkup(s,{officerPick:p},'').body;
 const before=serializeCampaign(s),html=preview();
 assert.equal(serializeCampaign(s),before);
 assert.equal(cityVisible(s,'runan'),false);
 const target=s.cities.find(c=>c.id==='runan');target.grain=59431;
 assert.equal(preview(),html,'an unseen stockpile cannot fund or change the quote');
 const actual=structuredClone(s);
 assert.deepEqual(requestStrategicOrder(actual,expedition(c.id,[u.id],'runan'),'now'),{applied:true});
 const army=actual.armies.find(a=>a.leader===u.id),food=dailyConsumption(actual,army);
 const outward=marchItinerary(actual,c.id,army.route,army,army.roadPolicy).days;
 const back=[...army.route.slice(0,-1).reverse(),c.id];
 const roundTrip=outward+marchItinerary(actual,p.destination,back,army,army.roadPolicy).days;
 const need=days=>(days*food).toLocaleString('zh-CN')+' 粮';
 assert.ok(army.supply>0&&army.supply<outward*food);
 assert.ok(html.includes(`去程携粮还差 ${outward-Math.floor(army.supply/food)} 天，需沿途补给`));
 assert.ok(html.includes('去程粮需</dt><dd>'+need(outward)));
 assert.ok(html.includes('原路往返 '+roundTrip+' 天</dt><dd>'+need(roundTrip)));
 c.grain=1;
 assert.ok(preview().includes('去程粮需</dt><dd>'+need(outward)+' · 预计不足'));
 const partial=structuredClone(s);
 assert.deepEqual(requestStrategicOrder(partial,expedition(c.id,[u.id],'runan'),'now'),{applied:true});
 assert.equal(partial.armies.find(a=>a.leader===u.id).supply,1);
});

test('route selection and review quote the speed, grain and rations of the army that actually departs',()=>{
 const s=newCampaign(203,'guandu-200'),c=s.cities.find(c=>c.id==='xuchang'),u=c.units[0];
 c.hunger=3;c.grain=40000;u.troops=2000;u.wounded=600;
 const before=serializeCampaign(s),pool=c.wounded,stock=c.grain,q=expedition(c.id,[u.id],'chenliu');
 const p=newCommand(s,'expedition',c.id);
 Object.assign(p,{selected:q.officerIds,leader:q.leader,advisor:q.advisor});
 assert.equal(selectCommandPoint(s,p,q.target),null);
 const screen=step=>{p.step=step;return commandMarkup(s,{officerPick:p},'').body;};
 const target=screen('target'),review=screen('review');
 assert.equal(serializeCampaign(s),before);
 assert.deepEqual(requestStrategicOrder(s,q,'now'),{applied:true});
 const army=s.armies.find(a=>a.leader===u.id),home=s.cities.find(city=>city.id===c.id);
 const eta=marchItinerary(s,c.id,army.route,army,army.roadPolicy).days,food=dailyConsumption(s,army);
 assert.ok(eta>marchItinerary(s,c.id,army.route,{...army,hunger:0},army.roadPolicy).days);
 for(const html of [target,review])assert.ok(html.includes(`预计 ${eta} 天抵达`));
 assert.equal(home.wounded-pool,600);assert.equal(stock-home.grain,army.supply);
 assert.equal(army.supply,600);assert.equal(food,20);
 for(const [label,value] of [['拟携粮',army.supply],['每日耗粮',food],['无补给续航',Math.floor(army.supply/food)+' 天']]){
  assert.ok(metricText(review).includes(`<dt>${label}</dt><dd>${value}</dd>`));
 }
});

function reviewedGuards(s,q){
 const before=serializeCampaign(s),draft=newCommand(s,'expedition',q.cityId);
 Object.assign(draft,{step:'review',selected:q.officerIds,leader:q.leader,advisor:q.advisor});
 assert.equal(selectCommandPoint(s,draft,q.target),null);
 const html=commandMarkup(s,{officerPick:draft},'').body;
 assert.doesNotMatch(html,/<p role="alert">/);
 const fact=metricText(html).match(/<dt>可用守军<\/dt><dd>([\d,]+) 人<\/dd>/);
 assert.ok(fact,'review must show an active guard count');
 assert.equal(serializeCampaign(s),before);
 return Number(fact[1].replaceAll(',',''));
}

test('Chenliu departure review matches the two orders actually executed from the same save',async t=>{
 const s=newCampaign(113487,'coalition-190','cao'),cityId='chenliu',target='junction:chenliu:town-10';
 setDomesticAutoApprove(s,true);
 const c=s.cities.find(c=>c.id===cityId),first=c.units.filter(u=>u.id!=='person-342');
 assert.ok(first.length>0);
 const guards=first.reduce((n,u)=>n+u.troops,0);
 assert.deepEqual(requestStrategicOrder(s,expedition(cityId,first.map(u=>u.id),target),'now'),{applied:true});
 const snapshot=serializeCampaign(s),second=expedition(cityId,['person-342'],target);
 for(const hold of [false,true])await t.test(hold?'Cao Cao holds in Chenliu':'both armies march to Kaocheng',()=>{
  const world=validateCampaign(JSON.parse(snapshot));
  const army=world.armies.find(a=>a.leader==='cao');
  if(hold)assert.deepEqual(requestStrategicOrder(world,{kind:'hold',armyId:army.id}),{applied:true});
  const quote=reviewedGuards(world,second);
  assert.deepEqual(requestStrategicOrder(world,second,'now'),{applied:true});
  assert.equal(beginExecution(world),null);
  assert.ok(advanceCampaignDay(world).dayEnded);
  const town=world.cities.find(c=>c.id===cityId);
  const stationed=world.armies.filter(a=>a.location===cityId&&residentArmy(world,a)).flatMap(a=>a.units);
  const actual=[...town.units.filter(u=>!u.mission),...stationed].reduce((n,u)=>n+u.troops,0);
  assert.deepEqual(world.armies.filter(a=>a.faction==='cao'&&a.travel?.from===cityId).map(a=>a.leader).sort(),hold?['person-342']:['cao','person-342']);
  assert.equal(actual,hold?guards:0);
  assert.equal(quote,actual);
 });
});

test('saved expedition, transport and march orders commit only the units that will depart',()=>{
 const {s,id,c}=busyFixture(),[leaving,,companion]=c.units;
 const q=expedition(c.id,[leaving.id],'chenliu');
 const retained=c.units.filter(u=>u.id!==leaving.id&&!u.mission).reduce((n,u)=>n+u.troops,0);
 const worker=c.units.find(u=>u.id===id),both=worker.troops+companion.troops;
 const deferred=expedition(c.id,[id,companion.id],q.target);
 assert.deepEqual(requestFactionOrder(s,'cao',deferred,'after'),{queued:true});
 assert.equal(reviewedGuards(s,q),retained-both);
 assert.ok(cancelPlayerOrder(s,s.campaign.domestic.orders[0].id));
 for(const [kind,details,expected] of [
  ['transfer',{target:q.target},retained-worker.troops],
  ['assign',{direction:'commerce'},retained],
  ['scout',{target:q.target},retained]
 ]){
  const order={kind,cityId:c.id,officerIds:[id],...details};
  assert.deepEqual(requestFactionOrder(s,'cao',order,'after'),{queued:true});
  assert.equal(reviewedGuards(s,q),expected,kind);
 }
 assert.ok(cancelPlayerOrder(s,s.campaign.domestic.orders[0].id));
 const army=fieldFromCity(s,c.id,{ids:[id,companion.id]});
 assert.deepEqual(requestStrategicOrder(s,{kind:'march',armyId:army.id,target:q.target},'after'),{queued:true});
 assert.equal(reviewedGuards(s,q),retained-both);
 assert.deepEqual(requestStrategicOrder(s,{kind:'hold',armyId:army.id}),{applied:true});
 assert.equal(reviewedGuards(s,q),retained);
});

test('foreign troops stationed at the departure city do not contribute to its own guards',()=>{
 const s=newCampaign(203,'guandu-200'),c=s.cities.find(c=>c.id==='xuchang');
 const q=expedition(c.id,[c.units[0].id],'chenliu');
 const expected=c.units.slice(1).reduce((n,u)=>n+u.troops,0);
 const foreign=s.cities.find(c=>c.owner==='yuan'&&c.units.some(u=>u.troops>0));
 const guest=fieldFromCity(s,foreign.id,{ids:[foreign.units.find(u=>u.troops>0).id]});
 guest.location=c.id;
 assert.equal(reviewedGuards(s,q),expected);
});
