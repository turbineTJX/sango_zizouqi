import test from 'node:test';
import assert from 'node:assert/strict';
import {planningFront} from './helpers/strategic-planning.mjs';
import {makeOfficer} from '../engine.mjs';
import {initializeStrategicAI,manageStrategicEconomy,strategicCityBudget} from '../strategic-ai.mjs';
import {adoptConcentration} from '../strategic-concentration.mjs';
import {readyStrength} from '../ai-policy/unit-readiness.mjs';
import {requestFactionOrder} from '../strategic-orders.mjs';
import {advancePersonnel} from '../personnel-movement.mjs';
import {updateVision,cityVisible,cityIntelligence} from '../strategic-vision.mjs';
import {troopCapacity} from '../troop-capacity.mjs';
import {trainingCost} from '../troop-training.mjs';

function front({waiting=false,hidden=false,reserve=0}={}){
 const {s,home,target,rear}=planningFront(),faction=home.owner;
 s.campaign.allAI=true;
 rear.units=['jin','jia'].map((id,i)=>({...makeOfficer(id,3000,i,3),homeCity:rear.id}));
 for(const u of [...home.units,...rear.units])u.troops=readyStrength(u);
 home.units[0].wounded=100;
 home.grain=60000;home.gold=6001;home.budget.goldReserve=reserve;
 target.manpower=0;target.gold=0;
 initializeStrategicAI(s);
 const ids=rear.units.map(u=>u.id);
 const p=adoptConcentration(s,faction,{
  staging:home.id,targetCity:target.id,score:10,reason:'集结',
  requirements:[{cityId:home.id,gold:0,grain:0,manpower:0,defensePower:1}],
  concentration:{full:false,intendedIds:ids}
 });
 for(const id of ids){
  const result=requestFactionOrder(s,faction,{kind:'transfer',cityId:rear.id,officerIds:[id],target:home.id,cargo:{gold:0,grain:0,manpower:0},route:[home.id],safeOnly:true},'now');
  assert.equal(result.error,undefined);p.officerIds.push(id);
  const rider=s.campaign.idle.find(o=>o.unit.id===id&&o.destination===home.id);assert.ok(rider);
  if(!waiting||id===ids[0])assert.equal(advancePersonnel(s,rider),true);
 }
 // Keep the initial intelligence report, then put this fixture's objective out of sight.
 if(hidden)target.x+=1000;
 updateVision(s);
 assert.equal(cityVisible(s,target.id,faction),!hidden);
 assert.ok(cityIntelligence(s,target.id,faction).data);
 return {s,home,p};
}

function review(options){
 const {s,home,p}=front(options);
 const before=new Map(home.units.map(u=>[u.id,u.troops]));
 const {gold,manpower,grain}=home,goldNeed=strategicCityBudget(s,home).goldNeed;
 manageStrategicEconomy(s);
 assert.equal(p.status,'active');
 assert.deepEqual(p.arrivedIds,options.waiting?p.intendedIds.slice(0,1):p.intendedIds);
 assert.equal(home.wounded,100);
 assert.equal(home.grain,grain);
 let recruits=0,cost=0;
 for(const u of home.units){
  const added=u.troops-before.get(u.id);
  assert.ok(added>=0&&u.troops+u.wounded<=troopCapacity(u));
  assert.equal(u.wounded,0);
  recruits+=added;
  cost+=trainingCost(u,added,home);
 }
 assert.equal(manpower-home.manpower,recruits);
 assert.equal(gold-home.gold,cost);
 assert.ok(home.gold>=Math.max(goldNeed,Math.ceil(gold/2)));
 return {s,home,p,before,gold,goldNeed,recruits};
}

test('a fully assembled visible front pays for resident and arriving troops before mission handoff',()=>{
 const {home,p,before,gold,recruits}=review({});
 assert.ok(recruits>0);
 assert.ok(home.units.some(u=>!p.intendedIds.includes(u.id)&&u.troops>before.get(u.id)));
 assert.ok(home.units.some(u=>p.arrivedIds.includes(u.id)&&u.troops>before.get(u.id)));
 assert.equal(home.gold,Math.ceil(gold/2));
});

test('a column with a transfer still en route keeps ordinary readiness',()=>{
 const {s,home,p,recruits}=review({waiting:true});
 assert.equal(recruits,0);
 assert.ok(s.campaign.idle.some(o=>o.unit.id===p.intendedIds[1]&&o.destination===home.id&&o.journey));
});

test('a stored enemy report alone cannot trigger additional training',()=>{
 const {recruits}=review({hidden:true});
 assert.equal(recruits,0);
});

test('the same front honors a city gold reserve above the ordinary training floor',()=>{
 const {home,gold,goldNeed,recruits}=review({reserve:4200});
 assert.ok(goldNeed>Math.ceil(gold/2)&&goldNeed<gold);
 assert.ok(home.gold>=goldNeed&&recruits>0);
});
