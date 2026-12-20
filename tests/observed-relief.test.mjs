import test from 'node:test';
import assert from 'node:assert/strict';
import {planningFront} from './helpers/strategic-planning.mjs';
import {observeFixtureCity} from './helpers/observed-city.mjs';
import {initializeVision,updateVision} from '../strategic-vision.mjs';
import {evaluateOffensive,planStrategicAI} from '../strategic-ai.mjs';
import {cityForce} from '../city-units.mjs';
import {makeOfficer} from '../engine.mjs';

function front(){
 const f=planningFront(),{s,target,rear,home}=f;
 target.gold=target.manpower=rear.gold=rear.manpower=0;
 rear.owner=rear.domestic.owner=target.owner;rear.x=16;
 s.roads=[[home.id,target.id],[target.id,rear.id]];
 s.roadSegments[[target.id,rear.id].sort().join(':')]={distance:1};
 initializeVision(s);
 return f;
}
function reinforce({s,rear},ids){
 const units=ids.map((id,i)=>({...makeOfficer(id,6000,i,3),homeCity:rear.id}));
 const a={...cityForce(rear),id:'a'+s.nextId++,cityForce:false,units,leader:ids[0],advisor:ids[0],supply:900,supplyCapacity:900,route:[],target:null};
 s.armies.push(a);
 return a;
}
test('the same nearby relief column affects a launch only after lawful observation',()=>{
 const f=front(),{s,home,target,rear}=f;
 const assess=()=>evaluateOffensive(s,{faction:home.owner,staging:home,target,groups:[{c:home,units:home.units.slice(0,3),days:0}],assaultDays:1,siegeDays:2});
 const initial=assess(),a=reinforce(f,['gao']);
 assert.ok(initial.accepted);
 assert.deepEqual(assess().opposition,initial.opposition);
 observeFixtureCity(s,rear.id,home.owner);
 const seen=assess();
 assert.ok(seen.opposition.reinforcements.some(r=>r.id===a.id&&r.kind==='field'));
 assert.ok(!seen.accepted&&seen.estimatedLosses>initial.estimatedLosses);
});
test('observed relief can reverse a launched attack only at the next planning turn',()=>{
 const f=front(),{s,home,target,rear}=f;
 target.units=[];planStrategicAI(s);
 const p=s.campaign.ai.plans.find(p=>p.faction===home.owner);
 assert.equal(p.phase,'attack');
 reinforce(f,['gao','cao','dun','chu']);
 s.campaign.day=2;observeFixtureCity(s,rear.id,home.owner,20);planStrategicAI(s);
 assert.equal(p.phase,'attack');
 s.campaign.day=11;s.turn=2;updateVision(s);planStrategicAI(s);
 assert.equal(p.phase,'cancelled');assert.match(p.reason,/增援.*优势不足/);
});
test('affordable emergency troops change the risk assessment without granting anyone free soldiers',()=>{
 const {s,home,target}=front();target.units=[];target.manpower=9000;
 const assess=()=>home.units.map(u=>evaluateOffensive(s,{faction:home.owner,staging:home,target,groups:[{c:home,units:[u],days:0}],assaultDays:1,siegeDays:2}));
 const free=assess();target.gold=500;
 const paid=assess();
 assert.ok(free.every(r=>r.accepted&&r.estimatedLosses===0));
 assert.ok(paid.every(r=>r.opposition.emergencyMen===2000&&r.estimatedLosses>0));
 assert.ok(paid.some(r=>!r.accepted));
 assert.deepEqual([target.gold,target.manpower,target.units.length],[500,9000,0]);
});
