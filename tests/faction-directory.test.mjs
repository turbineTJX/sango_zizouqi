
import test from 'node:test';import assert from 'node:assert/strict';
import {fieldFromCity} from './helpers/field-campaign.mjs';
import {newCampaign} from './helpers/auto-domestic-campaign.mjs';
import {factionDirectoryRows,factionDirectoryMarkup,mapQuickDirectory,FACTION_DIRECTORIES} from '../faction-directory.mjs';
import {campaignOfficerCount,campaignOfficers} from '../strategic-roster.mjs';
import {strategicView} from '../strategic-view.mjs';
import {factionNavigation} from '../strategic-hud.mjs';
import {intelligenceWorld,withIntelligenceQueries} from '../strategic-vision.mjs';
import {assignDomestic,assignmentFor} from '../domestic.mjs';
import {cityStaffStatus} from '../domestic-feedback.mjs';
import {pickerReason} from '../strategic-roster.mjs';
import {NATIONAL_SCENARIOS} from '../national-scenarios.mjs';
import {factionLord} from '../talent-core.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
test('a closed map directory skips its rows and all five badges match the live directories',()=>{
 const s=newCampaign(203,'red-cliffs-208'),ui={paused:true,city:'xuchang'};
 const render=()=>withIntelligenceQueries(s,()=>strategicView(s,ui,{deferHiddenPanel:true,retainMap:true}));
 const check=()=>{
  const before=JSON.stringify(s),view=intelligenceWorld(s),nav=factionNavigation(view,ui);
  const html=render();
  assert.ok(html.includes(nav));
  assert.doesNotMatch(html,/map-quick-query|data-action="map-quick-select"/);
  for(const [kind,label]of Object.entries(FACTION_DIRECTORIES)){
   const rows=factionDirectoryRows(view,kind);
   const posts=rows.filter(r=>r.post).length;
   const badge=kind==='city'?`主城 ${rows.length-posts} · 府 ${posts}<b>有闲员 ${rows.filter(r=>r.idle>0).length}</b>`:label+'<b>'+rows.length+'</b>';
   assert.ok(nav.includes(badge),kind);
  }
  for(const kind of ['city','army','battle']){
   Object.assign(ui,{mapDirectoryOpen:true,mapQuickKind:kind});
   const open=render();
   assert.ok(open.includes(mapQuickDirectory(view,ui)));
   assert.equal((open.match(/data-action="map-quick-select"/g)||[]).length,factionDirectoryRows(view,kind).length);
  }
  ui.mapDirectoryOpen=false;
  assert.equal(JSON.stringify(s),before);
 };
 check();
 fieldFromCity(s,'xuchang');
 check();
});
test('the officer badge counts returning officers once without counting disbanded units',()=>{
 const s=newCampaign(203,'guandu-200'),army=fieldFromCity(s,'xuchang');
 const total=campaignOfficers(s).length;
 assert.ok(army.units.length>1);
 army.disbanded=true;
 const returning={unit:army.units[0],faction:army.faction,location:army.location};
 army.returningOfficers=[returning];
 assert.equal(campaignOfficerCount(s),total-army.units.length+1);
 assert.equal(campaignOfficerCount(s),campaignOfficers(s).length);
 s.campaign.idle.push(returning);
 assert.equal(campaignOfficerCount(s),total-army.units.length+1);
 assert.equal(campaignOfficerCount(s),campaignOfficers(s).length);
});
test('owned directories restrict scope, search without mutations and expose all fixed entrances',()=>{
 const s=newCampaign(203,'guandu-200'),before=JSON.stringify(s);
 assert.deepEqual(factionDirectoryRows(s,'city').map(r=>r.id),s.cities.filter(c=>c.owner==='cao').map(c=>c.id));
 assert.deepEqual(factionDirectoryRows(s,'officer').map(r=>r.id),campaignOfficers(s).map(r=>r.unit.id));
 assert.deepEqual(factionDirectoryRows(s,'army'),[]);
 const matches=factionDirectoryRows(s,'city').filter(r=>r.name==='许昌'||r.place==='属许昌');
 const results=factionDirectoryMarkup(s,'city',{query:'许昌'});
 assert.ok(results.includes(matches.length+' / '));
 for(const r of matches)assert.ok(results.includes('data-id="'+r.id+'"'));
 const html=strategicView(s,{city:'xuchang'});for(const kind of Object.keys(FACTION_DIRECTORIES))assert.ok(html.includes('data-kind="'+kind+'"'));
 assert.equal(JSON.stringify(s),before);
});
test('battle directory excludes finished and foreign-only battles',()=>{
 const s=newCampaign(203,'guandu-200');s.campaign.battles=[{id:1,name:'己方战场',startedDay:1,battle:{sides:[{faction:'cao'},{faction:'yuan'}]}},{id:2,name:'敌方战场',battle:{sides:[{faction:'liu'},{faction:'yuan'}]}},{id:3,name:'结束',settled:true,battle:{sides:[{faction:'cao'}]}}];
 assert.deepEqual(factionDirectoryRows(s,'battle').map(r=>r.id),[1]);
});

test('appointments distinguish free prepared officers from real work and keep viewing read-only',()=>{
 const s=newCampaign(203,'guandu-200'),c=s.cities.find(c=>c.id==='xuchang');
 assert.equal(c.governor,'cao');
 const free=cityStaffStatus(s,c).idle.find(o=>o.cityUnit),busy=cityStaffStatus(s,c).idle.find(o=>o.unit.id!==free.unit.id);
 assert.ok(free);assert.ok(busy);assert.equal(assignDomestic(s,c.id,'commerce',busy.unit.id),null);
 const a=assignmentFor(s,busy.unit.id);a.action={key:'build_commerce',remaining:2.5,paused:true,cost:0};
 const before=JSON.stringify(s),rows=campaignOfficers(s);
 assert.equal(rows.find(r=>r.unit.id===free.unit.id).duty,'空闲');
 assert.equal(pickerReason(s,rows.find(r=>r.unit.id===free.unit.id),{task:'domestic',city:c.id,direction:'commerce'}),'');
 assert.match(rows.find(r=>r.unit.id===busy.unit.id).duty,/商业负责人/);
 const html=factionDirectoryMarkup(s,'officer');
 assert.doesNotMatch(html,/data-sort-key="status"|驻城部队/);
 assert.match(html,/data-sort-key="duty"/);assert.match(html,/还需 3 天 · 暂停/);
 assert.match(factionDirectoryMarkup(s,'officer',{query:'空闲'}),new RegExp('data-id="'+free.unit.id+'"'));
 assert.doesNotMatch(factionDirectoryMarkup(s,'officer',{query:'空闲'}),new RegExp('data-id="'+busy.unit.id+'"'));
 assert.equal(JSON.stringify(s),before);
});

test('every scenario starts resident rulers in the actual governor office without changing the local roster',()=>{
 for(const spec of NATIONAL_SCENARIOS){
  const s=newCampaign(203,spec.id);
  for(const c of s.cities.filter(c=>c.owner!=='neutral')){
   const lord=factionLord(s,c.owner),residents=cityPersonnel(s,c.id);
   if(!residents.some(o=>o.unit.id===lord))continue;
   if(c.citySize==='small'){
    assert.equal(c.governor,null,spec.name+' '+c.name);
    assert.equal(residents.filter(o=>o.unit.id===lord).length,1);
    continue;
   }
   assert.equal(c.governor,lord,spec.name+' '+c.name);
   assert.equal(residents.filter(o=>o.unit.id===lord).length,1);
   assert.ok(!cityStaffStatus(s,c).idle.some(o=>o.unit.id===lord));
  }
 }
});


test('unit directory separates stationed soldiers from an absent commander',()=>{
 const s=newCampaign(203,'guandu-200'),home=s.cities.find(c=>c.owner==='cao'&&c.units.length),u=home.units[0];
 u.mission={homeCity:home.id,faction:home.owner,targetCity:'town-26',location:'town-26',route:[],progress:0,phase:'work'};
 const before=JSON.stringify(s),row=factionDirectoryRows(s,'unit').find(r=>r.id===u.id);
 assert.equal(row.place,home.name);assert.match(row.army,/主将外出/);assert.equal(row.troops,u.troops);
 assert.equal(JSON.stringify(s),before);
});

test('army lists follow current surviving and reserve troops throughout an unsettled battle',()=>{
 const s=newCampaign(203),army=fieldFromCity(s,'xuchang'),row=()=>factionDirectoryRows(s,'army').find(r=>r.id===army.id);
 assert.equal(row().count,army.units.length);
 assert.equal(row().troops,army.units.reduce((sum,u)=>sum+u.troops,0));
 const units=army.units.map(u=>({id:u.id,armyId:army.id,initial:u.troops,hp:u.troops,status:'active'}));
 units[0].hp=0;units[0].status='defeated';
 units[1].status='withdrawn';units[1].retreatDispatched=true;
 units[2].status='reserve';units[3].hp-=100;
 s.campaign.battles.push({id:'current',armyIds:[army.id],battle:{sides:[{faction:army.faction,units}]}});
 const before=JSON.stringify(s),count=units.length-2,soldiers=units.slice(2).reduce((sum,u)=>sum+u.hp,0);
 assert.equal(row().count,count);assert.equal(row().troops,soldiers);
 const quick=mapQuickDirectory(s,{mapQuickKind:'army'});
 assert.ok(quick.includes(count+' 队</span>'));
 assert.ok(quick.includes(soldiers.toLocaleString('zh-CN')+' 人</span>'));
 assert.ok(factionDirectoryMarkup(s,'army').includes('<td class="numeric">'+count+'</td><td class="numeric">'+soldiers+'</td>'));
 assert.equal(JSON.stringify(s),before);
});
