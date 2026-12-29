import test from 'node:test';
import assert from 'node:assert/strict';
import {coalitionEvidence,coalitionEvents} from '../scripts/coalition-events.mjs';
import {historicalEvents} from '../scripts/historical-events.mjs';

function report(){
 const cao={faction:'north',lord:'cao',ruler:'曹操',army:'a1'};
 const sun={faction:'east',lord:'person-368',ruler:'孙权',army:'a2'};
 const liu={faction:'west',lord:'person-636',ruler:'刘备',army:'a3'};
 const encounter={id:'a',startedDay:347,day:348,kind:'field',terrain:'river',site:'陆口港',
  name:'陆口港港口战',province:'扬州',sides:[[cao],[sun,liu]]};
 const battle={id:'a',day:347,pair:'曹孙',attacker:'曹操',sides:['north','east'],lords:['曹操','孙权'],
  name:encounter.name,end:356,winner:'孙权',reason:'击溃'};
 return {start:208,startDay:271,elapsed:90,snapshots:[{elapsed:0,factions:[],cities:{}}],
  changes:[],fronts:[],coalitions:[encounter],battles:[battle]};
}
const water=r=>historicalEvents(r,new Map()).find(e=>e.name==='孙刘水战抗曹');

test('水战是同场作战子集，按实际同侧入阵日、战场和结算日分别列证',()=>{
 const r=report();
 r.coalitions.push({...r.coalitions[0],day:349});
 const copy=structuredClone(r);
 const {joint,parallel,river}=coalitionEvidence(r);
 assert.deepEqual([joint.length,parallel.length,river.length],[1,0,1]);
 assert.equal(river[0].outcome,'allies');
 assert.equal(river[0].end,356);
 assert.equal(river[0].reason,'击溃');
 assert.match(water(r).detail,/208年12月18日陆口港水战，孙权与刘备同侧对抗曹操。208年12月26日孙刘联军战术胜利（击溃）/);
 assert.deepEqual(r,copy);
});

test('同一港口陆路来袭、北方河战、内陆和缺失地形不作荆州长江水战',()=>{
 for(const change of [
  {terrain:'land'},{terrain:'hill'},{terrain:undefined},{kind:'siege'},{site:undefined},
  {site:'官渡港',province:'兖予'},{site:'白马港',province:'冀州'},
  {site:'淮水港'},{site:'合肥'},{site:'下邳',province:'青徐'}
 ]){
  const r=report();Object.assign(r.coalitions[0],change);
  const {joint,river}=coalitionEvidence(r);
  assert.equal(joint.length,1);
  assert.equal(river.length,0);
  assert.equal(water(r).status,'未观测');
 }
 for(const [site,province] of [['夏口港','荆北'],['洞庭港','荆南'],['江夏','荆北'],['鄱阳港','扬州'],['濡须港','青徐']]){
  const r=report();Object.assign(r.coalitions[0],{site,province,name:'道遭遇战'});
  assert.equal(water(r).status,'发生');
  assert.ok(water(r).detail.includes(site));
 }
 const r=report();
 r.coalitions[0].sides[1][1].lord='person-630';
 assert.equal(coalitionEvidence(r).river.length,0);
});

test('战果仅取同场双方的战报，换攻守与刘备主队仍能识别曹胜、无胜负及未结算',()=>{
 const r=report(),e=r.coalitions[0],b=r.battles[0];
 e.sides.reverse();
 Object.assign(b,{pair:'曹刘',sides:['west','north'],lords:['刘备','曹操'],winner:'曹操'});
 assert.match(water(r).detail,/208年12月26日曹军战术胜利/);
 b.winner='刘备';
 assert.equal(coalitionEvidence(r).river[0].outcome,'allies');
 Object.assign(b,{winner:null,reason:'时限'});
 assert.match(water(r).detail,/双方无胜负/);
 r.elapsed=80;
 assert.match(water(r).detail,/仍在交战/);
 assert.ok(!water(r).detail.includes('时限'));
 r.elapsed=90;
 for(const change of [{id:'b'},{day:340},{sides:['other','north']},{end:344},{winner:'袁绍'}]){
  const candidate=structuredClone(r);
  Object.assign(candidate.battles[0],change);
  assert.equal(coalitionEvidence(candidate).river[0].outcome,'unknown');
  assert.match(water(candidate).detail,/未留可核实的战果/);
 }
 delete r.battles;
 assert.equal(coalitionEvidence(r).river[0].outcome,'unknown');
 assert.deepEqual(coalitionEvents({elapsed:90},String),[]);
});
