import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,transferOfficer,appointGovernor,serializeCampaign,validateCampaign} from './helpers/auto-domestic-campaign.mjs';
import {campaignOfficers,pickerReason,cityRosterMarkup,campaignRosterMarkup} from '../strategic-roster.mjs';
import {cityStaffStatus} from '../domestic-feedback.mjs';
import {assignDomestic} from '../domestic.mjs';

test('standby counts and filters include prepared garrisons without confusing formation with an actual appointment',()=>{
 const s=newCampaign(203,'guandu-200'),c=s.cities.find(c=>c.id==='xuchang'),u=c.units.find(u=>cityStaffStatus(s,c).idle.some(o=>o.unit.id===u.id));assert.ok(u);
 const expected=cityStaffStatus(s,c).idle.map(o=>o.unit.id).sort(),before=serializeCampaign(s);
 const rows=campaignOfficers(s);assert.deepEqual(rows.filter(r=>r.location===c.id&&r.availableIdle).map(r=>r.unit.id).sort(),expected);
 const html=cityRosterMarkup(s,{personnel:{status:'空闲'}},c.id);assert.equal(Number(html.match(/class="idle-officer-count">(\d+)/)?.[1]),expected.length);assert.ok(html.includes('data-officer="'+u.id+'"'));assert.equal(serializeCampaign(s),before);
 assert.equal(assignDomestic(s,c.id,'commerce',u.id),null);assert.equal(campaignOfficers(s).find(r=>r.unit.id===u.id).availableIdle,false);
 assert.ok(!cityRosterMarkup(s,{personnel:{status:'待命'}},c.id).includes('data-officer="'+u.id+'"'));
});
test('personnel census covers every owned officer once and tracks real transfer locations',()=>{
 const s=newCampaign(203,'guandu-200'),rows=campaignOfficers(s);
 const expected=[...s.cities.filter(c=>c.owner==='cao').flatMap(c=>c.units.map(u=>u.id)),...s.armies.filter(a=>a.faction==='cao').flatMap(a=>a.units.map(u=>u.id)),...s.campaign.idle.filter(o=>o.faction==='cao').map(o=>o.unit.id)];
 assert.equal(new Set(rows.map(r=>r.unit.id)).size,expected.length);assert.deepEqual(rows.map(r=>r.unit.id).sort(),expected.sort());
 const r=rows.find(r=>r.idle&&r.location==='xuchang'&&r.status==='待命');
 assert.equal(transferOfficer(s,r.unit.id,'chenliu'),null);
 const moved=campaignOfficers(s).find(x=>x.unit.id===r.unit.id);assert.equal(moved.location,null);assert.equal(moved.status,'调任');assert.equal(moved.duty,'调任');assert.equal(moved.availableIdle,false);
 assert.ok(pickerReason(s,moved,{task:'domestic',city:'chenliu',direction:'commerce'}));
 assert.ok(validateCampaign(JSON.parse(serializeCampaign(s))));
});
test('picker allows civil duties alongside prepared units and retains departure restrictions',()=>{
 for(const id of ['guandu-200','heroes-251']){
 const s=newCampaign(5,id),rows=campaignOfficers(s);
 for(const c of s.cities.filter(c=>c.owner==='cao'&&c.kind==='city'))assert.deepEqual(rows.filter(r=>r.idle&&r.location===c.id).map(r=>r.unit.id).sort(),s.campaign.idle.filter(o=>o.faction==='cao'&&o.location===c.id).map(o=>o.unit.id).sort(),c.name);
 const p={task:'draft',city:'xuchang'},idle=rows.find(r=>r.idle&&r.location===p.city);
 assert.equal(appointGovernor(s,p.city,idle.unit.id),null);
 assert.equal(pickerReason(s,idle,p),'');
 assert.ok(pickerReason(s,idle,{...p,task:'transfer'}));
 const armed=rows.find(r=>r.cityUnit&&r.location===p.city);assert.ok(pickerReason(s,armed,p));
 assert.equal(pickerReason(s,armed,{...p,task:'domestic',direction:'commerce'}),'');
 assert.equal(pickerReason(s,armed,{...p,task:'governor'}),'');
 s.campaign.phase='executing';assert.ok(pickerReason(s,idle,{...p,task:'domestic'}));
 }
});


test('city roster has a fixed local population and independent city context',()=>{
 const s=newCampaign(203,'guandu-200'),all=campaignOfficers(s),local=all.filter(r=>r.location==='xuchang');
 const html=cityRosterMarkup(s,{personnel:{city:'chenliu'}},'xuchang');
 assert.match(html,new RegExp('class="personnel-summary"><b>许昌[^<]* '+local.length+' 人'));
 assert.ok(!html.includes('全部据点'));assert.ok(!html.includes('麾下武将'));
 for(const r of all)assert.equal(html.includes('data-officer="'+r.unit.id+'"'),r.location==='xuchang');
 const empty=cityRosterMarkup(s,{personnel:{}},'missing');assert.ok(empty.includes('显示 0 / 0 人'));
 const global=campaignRosterMarkup(s,{personnel:{}});assert.ok(global.includes('麾下武将 '+all.length+' 人'));assert.ok(global.includes('全部据点'));
});

 test('siege preparation accepts prepared residents for replenishment and hides when no residents remain',async()=>{
 const {canPrepareSiegeDefense}=await import('../strategic-roster.mjs');
 const s=newCampaign(203,'guandu-200'),r={id:'pending-defense',kind:'siege',cityId:'xuchang',awaiting:true,settled:false};
 assert.equal(canPrepareSiegeDefense(s,r),true);
 const before=serializeCampaign(s);canPrepareSiegeDefense(s,r);assert.equal(serializeCampaign(s),before);
 s.campaign.idle=s.campaign.idle.filter(o=>o.location!=='xuchang');
 assert.equal(canPrepareSiegeDefense(s,r),true,'prepared resident units can still replenish');
 s.cities.find(c=>c.id==='xuchang').governor=null;
 s.cities.find(c=>c.id==='xuchang').units=[];
 assert.equal(canPrepareSiegeDefense(s,r),false);
 r.awaiting=false;assert.equal(canPrepareSiegeDefense(s,r),false);
 });
