import test from 'node:test';
import assert from 'node:assert/strict';
import {lineups,plans} from '../data/design/player-lineups.mjs';
import {FIELD_BONDS} from '../data/design/field-bonds.mjs';
import {BUILTIN_SCENARIOS,nationalScenario} from '../national-scenarios.mjs';
import {emptyOfficerLibrary} from '../officer-library-data.mjs';
import {emptyRelations,withOfficerLibrary,officerTemplate} from '../officer-catalog.mjs';
import {lineupGuide,lineupDetails,lineupGroup} from '../s11-lineup-reference.mjs';
import {lineupDraft,prepareLineup} from '../scripts/player-lineups.mjs';
import {validateCustomBattle} from '../custom-battle-rules.mjs';
import {battleStratagems,lockDeployment,stepBattle,validateSave} from '../engine.mjs';
import {rank,turned} from '../field-rules.mjs';
import {bondOverview} from '../bond-reference.mjs';

const libraries=BUILTIN_SCENARIOS.filter(s=>s.series==='血色衣冠').map(s=>nationalScenario(s.id).customDocument.officerLibrary);
const full=d=>Object.keys(d).filter(k=>d[k].tier===FIELD_BONDS[k].actions.length);
const lookup=key=>lineupGuide().find(e=>e.p.key===key).p;
test('all six libraries inherit the real 23 groups, 64 deployments, orders and every full starter bond',()=>{
 assert.equal(lineups.length,23);
 assert.equal(plans.length,64);
 assert.equal(lineupGuide().length,0);
 for(const lib of libraries)withOfficerLibrary(lib,()=>{
  assert.equal(lineupGuide().length,plans.length);
  assert.equal(lineupGroup().rows.length,64);
  for(const {p,details,text} of lineupGuide()){
   const original=plans.find(v=>v.key===p.key);
   assert.ok(original);
   assert.equal(p.form,original.form);
   assert.equal(p.orders,original.orders);
   assert.equal(p.waitForWind,original.waitForWind);
   assert.ok(text.includes(original.name));
   const cells=r=>r.map(({x,y,type})=>[x,y,type]);
   assert.deepEqual(cells(p.roster),cells(original.roster));
   assert.equal(new Set(p.roster.map(u=>u.id)).size,8);
   assert.equal(p.roster.reduce((a,u)=>a+u.troops,0),30000);
   if(p.key!=='tao-music')assert.deepEqual(p.roster.map(u=>u.troops),original.roster.map(u=>u.troops));
   assert.deepEqual(new Set(p.roles.flatMap(i=>officerTemplate(p.roster[i].id).stratagems)),new Set(p.orders.split(' ')),p.key);
   for(const key of full(lineupDetails(original)))assert.ok(full(details).includes(key),p.key+' '+key);
   if(lib===libraries[0])validateCustomBattle(lineupDraft(p,88103));
  }
 });
 assert.equal(lineupGroup(),null);
 assert.ok(!bondOverview().groups.some(g=>g.name==='阵容'));
});

test('replacing the one-point spear, changing wings, restoring the sixth point and swapping a reserve preserve their distinct costs',()=>{
 withOfficerLibrary(libraries[0],()=>{
  const points=key=>lineupDetails(lookup(key)).bondSpear.points;
  assert.deepEqual(['family','family-broken','family-wing','family-restore'].map(points),[6,5,5,6]);
  assert.equal(lookup('family-wing').roster[6].name,'王贲');
  assert.equal(lookup('family-restore').roster[5].name,'乐毅');
  const starters=new Set(lookup('family').roster.slice(0,6).map(u=>u.id));
  const guided=()=>lineupGroup(null,starters).rows;
  assert.match(guided()[0][2],/首发六人已齐.*\n关家枪阵/);
  starters.delete(lookup('family').roster[2].id);
  assert.match(guided()[0][2],/已有 5\/6　首发还缺 王贲/);
  starters.add(lookup('family-broken').roster[2].id);
  assert.match(guided()[0][2],/首发六人已齐.*\n关家枪阵 · 换将掉档/);
  assert.ok(!guided().some(row=>row[0].includes('西楚双骑')));
  assert.equal(lineupGroup(null,new Set()),null);
  assert.ok(lineupGroup(lookup('family').roster[6].id).rows.some(r=>r[2].includes('六点齐刺')));
  assert.equal(lookup('sima-ambush-wing').roster[6].troops,11000);
  assert.equal(lookup('sima-ambush-shield').roster[6].name,'秦琼');
  const ride=lookup('caoRide'),veteran=lookup('sima-veteran');
  assert.equal(ride.roster[ride.roles[0]].name,'曹操');
  assert.equal(ride.roster[ride.roles[0]].id,'s11-184');
  assert.equal(veteran.roster[veteran.roles[1]].name,'司马懿');
  assert.equal(veteran.roster[5].name,'李牧');
  assert.deepEqual(lookup('tao-music').roster.slice(0,2).map(v=>v.troops),[12800,5200]);
  assert.equal(lineupDetails(lookup('arrows')).bondMusic.tier,3);
  assert.equal(lineupDetails(lookup('arrows-ward')).bondMirror.tier,3);
  assert.equal(lineupDetails(lookup('arrows-ward')).bondMusic,undefined);
  const altered=structuredClone(libraries[0]);
  altered.officers.find(o=>o.name==='王贲').name='同槽新人';
  withOfficerLibrary(altered,()=>assert.ok(!lineupGuide().some(e=>e.p.id==='family')));
  assert.equal(lookup('family').roster[2].name,'王贲');
 });
});

for(const key of ['lu','sima-ambush-wing','fire-wait','wei-intercept','family-restore'])test('real deployment, battle and resume · '+key,()=>{
 const lib=libraries[0],p=withOfficerLibrary(lib,()=>lookup(key));
 const officers=lib.officers.filter(o=>p.roster.some(u=>u.id===o.id)).map(o=>({...o,relations:emptyRelations()}));
 withOfficerLibrary({...emptyOfficerLibrary(),officers},()=>{
  const state=prepareLineup(p,88103).player;
  const b=state.battle;
  validateSave(structuredClone(state));
  for(const u of p.roster.slice(0,6)){
   const on=b.sides[0].units.find(v=>v.id===u.id);
   assert.deepEqual([on.status,on.x,on.y,on.type,on.initial],['active',u.x,u.y,u.type,u.troops]);
  }
  assert.equal(lockDeployment(b),null);
  assert.deepEqual(new Set(battleStratagems(b,0)),new Set(p.orders.split(' ')));
  if(key==='lu'){
   for(const id of ['bondMight','bondAmbush','bondSiege','bondCharm'])assert.equal(rank(b,0,id),FIELD_BONDS[id].actions.length+1);
  }
  if(key==='sima-ambush-wing')assert.equal(b.sides[0].field.relief,p.roster[6].id);
  const step=x=>stepBattle(x,{aiSides:[0,1]});
  for(let i=0;i<5;i++)step(b);
  if(key==='lu')assert.equal(b.sides[1].units.filter(u=>turned(b,u)).length,2);
  const copy=validateSave(structuredClone(state)).battle;
  for(let i=0;i<12&&!b.result;i++){step(b);step(copy);}
  assert.deepEqual(copy,b);
 });
});
