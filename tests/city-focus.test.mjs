import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,beginExecution,advanceCampaignDay,serializeCampaign,validateCampaign} from './helpers/auto-domestic-campaign.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
import {cityFocus,cityPriority,domesticStaffing} from '../domestic-staffing.mjs';
import {setCityFocus,keepCityAppointment,fillFactionAppointments,prepareCityAppointments} from '../faction-affairs.mjs';
import {assignmentFor,assignDomestic,domesticPriority,reconcileDomestic,beginDomesticTurn} from '../domestic.mjs';
import {requestStrategicOrder} from '../strategic-orders.mjs';
import {busyFixture} from './helpers/domestic-orders.mjs';
import {domesticGovernanceMarkup} from '../domestic-governance-view.mjs';
import {domesticDirectionMarkup} from '../domestic-direction-view.mjs';
const restore=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
const jobs=(s,cityId='xuchang')=>s.campaign.domestic.assignments.filter(a=>a.cityId===cityId);
const city=(s,id='xuchang')=>s.cities.find(c=>c.id===id);
test('city preferences are local, persistent and applied at the planning boundary',()=>{
 const s=newCampaign(203,'guandu-200'),order=[...domesticPriority(s)];
 assert.equal(setCityFocus(s,'chenliu','commerce'),null);
 assert.equal(setCityFocus(s,'xuchang','military'),null);
 assert.equal(setCityFocus(s,'town-11','agriculture'),null);
 assert.deepEqual(domesticPriority(s),order);
 assert.deepEqual(cityPriority(city(s),order).slice(0,2),['military','martial']);
 assert.equal(jobs(s).length,0);
 const raw=serializeCampaign(s),html=domesticGovernanceMarkup(s);
 assert.match(html,/data-city-focus="xuchang"/);assert.doesNotMatch(html,/data-city-focus="ye"/);
 assert.equal(serializeCampaign(s),raw);
 const copy=restore(s);beginDomesticTurn(copy);
 assert.ok(jobs(copy).some(a=>a.direction==='military'&&a.automatic));
 assert.ok(jobs(copy).some(a=>a.direction==='martial'&&a.automatic));
 assert.equal(jobs(copy,'chenliu')[0].direction,'commerce');
 assert.equal(jobs(copy,'town-11')[0].direction,'agriculture');
 assert.equal(jobs(copy,'town-12').length,0);
 assert.equal(cityFocus(city(restore(copy))),'military');
});
test('manual choice replaces automatic staff and a dismissed officer is not immediately recruited again',()=>{
 const s=newCampaign(506,'guandu-200'),c=city(s);
 setCityFocus(s,c.id,'military');prepareCityAppointments(s);
 const first=jobs(s).find(a=>a.direction==='military'),manual=jobs(s).find(a=>a.direction==='commerce');
 assert.ok(domesticStaffing(s,c.id,'military').remaining);
 assert.equal(requestStrategicOrder(s,{kind:'assign',cityId:c.id,officerIds:[manual.officerId],direction:'military'}).applied,true);
 assert.equal(assignmentFor(s,first.officerId),undefined);
 const selected=assignmentFor(s,manual.officerId);assert.ok(!selected.automatic);
 setCityFocus(s,c.id,'agriculture');fillFactionAppointments(s);
 assert.deepEqual(jobs(s).filter(a=>a.direction==='military'),[selected]);
 assert.equal(requestStrategicOrder(s,{kind:'dismiss',cityId:c.id,officerIds:[manual.officerId]}).applied,true);
 const copy=restore(s);prepareCityAppointments(copy);
 assert.equal(assignmentFor(copy,manual.officerId),undefined);
 assert.ok(jobs(copy).some(a=>a.automatic&&a.direction==='military'));
 assert.equal(assignDomestic(copy,c.id,'military',manual.officerId),null);
 assert.ok(!city(copy).domestic.focus.excluded.includes(manual.officerId));
});
test('pinning auto staff preserves the appointment, turning off does not release existing work',()=>{
 const s=newCampaign(21,'guandu-200');setCityFocus(s,'xuchang','technology');prepareCityAppointments(s);
 const a=jobs(s).find(a=>a.direction==='technology');
 assert.match(domesticDirectionMarkup(s,a.cityId,a.direction),/domestic-keep/);
 assert.equal(keepCityAppointment(s,a.officerId),null);assert.ok(!a.automatic);
 setCityFocus(s,a.cityId,'talent');prepareCityAppointments(s);
 assert.deepEqual(jobs(s).filter(b=>b.direction===a.direction),[a]);
 setCityFocus(s,a.cityId,'manual');const frozen=serializeCampaign(s);prepareCityAppointments(s);assert.equal(serializeCampaign(s),frozen);
});
test('a manual queued transfer of duties reserves a job and an active project is never cancelled',()=>{
 const {s,c,id}=busyFixture(),a=assignmentFor(s,id),before=structuredClone(a);
 a.automatic=true;before.automatic=true;
 assert.equal(requestStrategicOrder(s,{kind:'assign',cityId:c.id,direction:'commerce',officerIds:[id]},'after').queued,true);
 setCityFocus(s,c.id,'commerce');prepareCityAppointments(s);
 assert.deepEqual(a,before);assert.ok(!jobs(s).some(x=>x.direction==='commerce'));
 assert.ok(s.campaign.domestic.orders.some(q=>q.officerIds.includes(id)));
 restore(s);
});
test('a manual successor takes priority while the incumbent finishes an active automatic project',()=>{
 const {s,c,id}=busyFixture(19),old=assignmentFor(s,id);
 old.automatic=true;const progress=structuredClone(old.action);
 const successor=cityPersonnel(s,c.id).map(x=>x.unit.id).find(x=>x!==id&&!assignmentFor(s,x));
 setCityFocus(s,c.id,'technology');
 assert.equal(requestStrategicOrder(s,{kind:'assign',cityId:c.id,direction:'technology',officerIds:[successor]}).applied,true);
 prepareCityAppointments(s);
 assert.deepEqual(old.action,progress);
 assert.equal(assignmentFor(s,successor).direction,'technology');
 assert.ok(!assignmentFor(s,successor).automatic);
 assert.deepEqual(jobs(s).filter(x=>x.direction==='technology').map(x=>x.officerId),[id,successor]);restore(s);
});
test('changing one single-officer main city focus reuses its free officer and cannot borrow from another city',()=>{
 const s=newCampaign(203,'warlords-194','force-17'),c=city(s,'town-8');
 assert.equal(cityPersonnel(s,c.id).length,1);
 setCityFocus(s,c.id,'commerce');prepareCityAppointments(s);
 const first=jobs(s,c.id)[0];assert.equal(first.direction,'commerce');
 setCityFocus(s,c.id,'agriculture');prepareCityAppointments(s);
 const next=jobs(s,c.id);assert.equal(next.length,1);assert.equal(next[0].direction,'agriculture');assert.equal(next[0].officerId,first.officerId);
 const before=serializeCampaign(s);prepareCityAppointments(s);assert.equal(serializeCampaign(s),before);
 assert.equal(s.campaign.domestic.assignments.length,1);restore(s);
});
test('same input continues identically, new turns refill but daily execution never appoints',()=>{
 const s=newCampaign(31),c=city(s);setCityFocus(s,c.id,'military');const other=restore(s);
 for(const state of [s,other]){
  assert.equal(beginExecution(state),null);assert.ok(jobs(state).length);
  const before=serializeCampaign(state);prepareCityAppointments(state);assert.equal(serializeCampaign(state),before);
  for(let i=0;i<10;i++)advanceCampaignDay(state);
  assert.equal(state.campaign.phase,'planning');
  const a=jobs(state).find(a=>!a.action);
  if(a)assert.equal(requestStrategicOrder(state,{kind:'dismiss',cityId:c.id,officerIds:[a.officerId]}).applied,true);
  beginExecution(state);assert.ok(jobs(state).length);restore(state);
 }
 assert.equal(serializeCampaign(s),serializeCampaign(other));
});
test('invalid, observer, hostile and execution edits are refused. Loss of a city clears its policy',()=>{
 const s=newCampaign(400,'guandu-200'),c=city(s),raw=serializeCampaign(s);
 for(const [id,key] of [['ye','commerce'],['unknown','military'],[c.id,'__proto__'],[c.id,'attack']])assert.ok(setCityFocus(s,id,key));
 assert.equal(serializeCampaign(s),raw);
 setCityFocus(s,c.id,'balanced');const broken=structuredClone(s);city(broken).domestic.focus.mode='attack';
 assert.throws(()=>restore(broken),/重心/);
 s.campaign.phase='executing';assert.ok(setCityFocus(s,c.id,'talent'));
 c.owner='yuan';reconcileDomestic(s);assert.equal(cityFocus(c),'manual');
 const ai=newCampaign(400,'guandu-200','cao',{allAI:true});
 assert.ok(setCityFocus(ai,c.id,'talent'));assert.ok(fillFactionAppointments(ai).error);
 assert.equal(setCityFocus(ai,c.id,'talent',{scheduled:true,faction:'cao'}),null);
 beginDomesticTurn(ai);assert.ok(jobs(ai).some(a=>a.direction==='talent'&&a.automatic));
});
test('automatic selection observes pending orders, scouting, diplomacy and manual officers',()=>{
 const s=newCampaign(203,'guandu-200'),c=city(s),[a,b,d,e]=cityPersonnel(s,c.id).map(x=>x.unit);
 assignDomestic(s,c.id,'military',e.id);
 a.scouting=true;s.campaign.domestic.orders.push({officerIds:[b.id]});s.campaign.diplomacy.assignments.push({officerId:d.id});
 setCityFocus(s,c.id,'military');prepareCityAppointments(s);
 for(const u of [a,b,d])assert.equal(assignmentFor(s,u.id),undefined);
 assert.deepEqual(jobs(s).filter(x=>x.direction==='military').map(x=>x.officerId),[e.id]);
});

test('跨区统一委任只处理主城，府不可设置内政重心，预览与实派一致',()=>{
 for(const [scenario,faction,seats]of [['guandu-200','cao',9],['jiange-263','caohuan',29]]){
  const s=newCampaign(417,scenario,faction),before=serializeCampaign(s);
  const holdings=s.cities.filter(c=>c.owner===faction),eligible=new Set(holdings.filter(c=>c.citySize==='large').map(c=>c.id));
  assert.equal(eligible.size,seats);
  for(const c of holdings)if(!eligible.has(c.id))assert.ok(setCityFocus(s,c.id,'commerce'));
  const preview=structuredClone(s),proposal=fillFactionAppointments(preview);
  assert.equal(serializeCampaign(s),before);
  assert.deepEqual(fillFactionAppointments(s),proposal);
  const assignments=s.campaign.domestic.assignments;
  assert.equal(assignments.length,proposal.count);
  assert.deepEqual(new Set(assignments.map(a=>a.cityId)),eligible);
  assert.equal(new Set(assignments.map(a=>a.officerId)).size,proposal.count);
  assert.deepEqual(restore(s).campaign.domestic.assignments,preview.campaign.domestic.assignments);
 }
});
