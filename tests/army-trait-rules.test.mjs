import test from 'node:test';
import assert from 'node:assert/strict';
import {generateBattle} from '../battle-generator.mjs';
import {makeOfficer,activeUnits,lockDeployment,fillSlots,validateSave,stepBattle} from '../engine.mjs';
import {frontlineCapacity,validFrontline,armyMarchMultiplier} from '../army-trait-rules.mjs';
import {movementPoints} from '../strategic-movement.mjs';
import {newCampaign,launchExpedition,serializeCampaign,validateCampaign,beginExecution,advanceCampaignDay} from './helpers/auto-domestic-campaign.mjs';
import {assignDomestic,assignmentFor,actionCandidates,ACTIONS} from '../domestic.mjs';
import {receiveResidentWounded} from '../city-wounded.mjs';
import {setStatus,unitTactics} from '../tactics.mjs';

const entry=id=>({id,type:'spear',troops:2000,level:1,retreatAt:null});
// Use existing public officer IDs without duplicates across factions.
import {OFFICER_BY_ID} from '../officer-catalog.mjs';
const roster=['cao',...Object.keys(OFFICER_BY_ID).filter(id=>id!=='cao'&&id!=='shao').slice(0,8)];
function scene(side=0,leader='cao',waves=[]){
 const team=roster.map(entry),other=[entry('shao')];
 return generateBattle({seed:91,terrain:'land',ownTeam:side?other:team,enemyTeam:side?team:other,[side?'enemyTeamRoles':'ownTeamRoles']:{leader,advisor:'cao'},waves});
}
test('Jianxiong permits seven on either side, reserves refill and saves resume deterministically',()=>{
 for(const side of [0,1]){
  const s=scene(side),b=s.battle;assert.equal(frontlineCapacity(b,side),7);assert.equal(activeUnits(b,side).length,7);
  assert.equal(lockDeployment(b),null);validateSave(s);
  const defeated=activeUnits(b,side)[0],attacker=activeUnits(b,1-side)[0];
  for(const u of b.sides.flatMap(s=>s.units)){u.cooldown=999;u.skillReady=Object.fromEntries(unitTactics(u).map(t=>[t.id,999]));}
  setStatus(b,defeated,'burn',1,{amount:20000,sourceId:attacker.id,sourceName:attacker.name,sourceSkillName:'测试灼烧'});
  stepBattle(b);assert.equal(defeated.status,'defeated');fillSlots(b,side);
  assert.equal(activeUnits(b,side).length,7);assert.equal(frontlineCapacity(b,side),7);
  const copy=structuredClone(s);validateSave(copy);stepBattle(b);stepBattle(copy.battle);assert.deepEqual(b,copy.battle);
 }
});
test('advisor does not add a slot; an eighth unit or another army cannot occupy the extra slot',()=>{
 const s=scene(0,roster[1]),b=s.battle;assert.equal(frontlineCapacity(b,0),6);assert.equal(activeUnits(b,0).length,6);
 const own=scene().battle,units=own.sides[0].units;
 assert.equal(validFrontline(own,0,units.slice(0,8)),false);
 assert.equal(validFrontline(own,0,units.slice(0,7).map(u=>({...u,armyId:'other'}))),false);
 const reserve=units.find(u=>u.status==='reserve');reserve.status='active';assert.match(lockDeployment(own),/1～7/);
});
test('seven starters do not accelerate eighth and ninth reinforcement arrivals',()=>{
 const s=scene(1,'cao',[{count:2,tick:20}]),b=s.battle;assert.equal(activeUnits(b,1).length,7);
 const dead=activeUnits(b,1)[0];dead.hp=0;dead.status='defeated';fillSlots(b,1);assert.equal(activeUnits(b,1).length,6);
 b.tick=20;fillSlots(b,1);assert.equal(activeUnits(b,1).length,7);
});
test('removed speed traits do not alter actual army movement',()=>{
 const a={units:[makeOfficer('yuanxia',2000),makeOfficer('cao',2000)],leader:'yuanxia',morale:80,hunger:0};
 const speed=movementPoints(a);assert.equal(armyMarchMultiplier(a),1);
 const control=structuredClone(a);control.units[0].id='plain';control.leader='plain';assert.ok(Math.abs(speed-movementPoints(control))<.002);
 a.leader='cao';assert.equal(armyMarchMultiplier(a),1);a.leader='yuanxia';a.units[0].troops=0;assert.equal(armyMarchMultiplier(a),1);
});
test('Qingnang enables actual clinic-free treatment but preserves grain and real-wound limits',()=>{
 const s=newCampaign(93),c=s.cities.find(c=>c.id==='xuchang'),doctorId='person-705';
 s.campaign.domestic.people=s.campaign.domestic.people.filter(p=>p.id!==doctorId);
 s.campaign.idle.push({unit:{...makeOfficer(doctorId,0),homeCity:c.id},faction:c.owner,location:c.id,destination:null,remainingDays:0});
 c.clinic=0;
 // Isolate treatment from other technology work that could spend city resources.
 for(const [key,def] of Object.entries(ACTIONS)){
  if(def.direction==='technology'&&def.kind!=='heal')c.domestic.cooldowns[key]=1000;
 }
 const wounded=2300,patient=c.units.find(u=>u.troops>=wounded);
 patient.troops-=wounded;patient.wounded+=wounded;
 receiveResidentWounded(s);
 assert.equal(c.wounded,wounded);
 assert.equal(patient.wounded,0);
 const control=structuredClone(s),ordinaryCity=control.cities.find(city=>city.id===c.id);
 const troopCounts=city=>city.units.map(u=>[u.id,u.troops]);
 const troops=troopCounts(c),reserve=c.manpower,grain=c.grain,gold=c.gold;

 assert.equal(assignDomestic(s,c.id,'technology',doctorId),null);
 assert.equal(assignDomestic(control,c.id,'technology','dun'),null);
 const doctor=assignmentFor(s,doctorId),ordinary=assignmentFor(control,'dun');
 const canTreat=(state,assignment)=>actionCandidates(state,assignment).some(p=>ACTIONS[p.key].kind==='heal');
 assert.equal(canTreat(control,ordinary),false);
 c.grain=199;
 assert.equal(canTreat(s,doctor),false);
 c.grain=grain;c.wounded=0;
 assert.equal(canTreat(s,doctor),false);
 c.wounded=wounded;
 assert.equal(canTreat(s,doctor),true);

 assert.equal(beginExecution(control),null);
 assert.equal(beginExecution(s),null);
 assert.equal(ordinary.action,null);
 assert.equal(doctor.action.key,'heal');
 assert.equal(doctor.action.remaining,5);
 assert.equal(c.gold,gold-30);
 for(let day=1;day<=5;day++){
  assert.ok(advanceCampaignDay(control).dayEnded);
  assert.ok(advanceCampaignDay(s).dayEnded);
  if(day<5)assert.deepEqual([c.wounded,c.manpower,c.grain],[ordinaryCity.wounded,ordinaryCity.manpower,ordinaryCity.grain]);
 }
 const completed=s.campaign.activity.nodes.filter(n=>n.cityId===c.id&&n.key==='heal'&&n.phase==='complete');
 assert.deepEqual(completed.map(n=>[n.day,n.result.actual]),[[5,1580]]);
 assert.equal(ordinaryCity.wounded,1580);
 assert.equal(c.wounded,0);
 assert.equal(c.manpower-ordinaryCity.manpower,1580);
 assert.equal(ordinaryCity.gold-c.gold,30);
 assert.equal(ordinaryCity.grain-c.grain,200);
 for(const city of [ordinaryCity,c]){
  assert.equal(city.manpower-reserve,wounded-city.wounded);
  assert.deepEqual(troopCounts(city),troops);
 }
 for(const state of [control,s])validateCampaign(JSON.parse(serializeCampaign(state)));
});


test('normal campaign expedition persists seven starters under Cao Cao',()=>{
 const s=newCampaign(91),c=s.cities.find(c=>c.id==='xuchang');
 assert.equal(launchExpedition(s,{cityId:c.id,officerIds:c.units.map(u=>u.id),leader:'cao',advisor:'jia',target:'guandu',policy:'auto'}),null);
 const army=s.armies.find(a=>a.leader==='cao');assert.equal(army.units.filter(u=>u.first).length,7);
 const restored=validateCampaign(JSON.parse(serializeCampaign(s)));assert.equal(restored.armies.find(a=>a.id===army.id).units.filter(u=>u.first).length,7);
});
