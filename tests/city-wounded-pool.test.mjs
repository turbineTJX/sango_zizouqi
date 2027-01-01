import {cityReportData} from '../city-military.mjs';
import {setBuildingLevel} from './building-fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,dailySupply,serializeCampaign,validateCampaign,transferOfficer,settleCityEconomy,recruitCityUnits} from '../strategic-campaign.mjs';
import {campaignBattleBuildings,writeBattleBuildingDamage,restoreBuilding} from '../building-durability.mjs';
import {fieldFromCity} from './helpers/field-campaign.mjs';
import {forecastArmySupply} from '../city-logistics.mjs';
import {troopCapacity} from '../troop-capacity.mjs';
import {troopAllocationLimit} from '../troop-allocation.mjs';
import {metropolitanMembers} from '../metropolitan-areas.mjs';
import {foodConsumption,citySupplyCapacity} from '../army-supply.mjs';
import {receiveResidentWounded,recoverCityWounded,cityWoundedRecovery} from '../city-wounded.mjs';
import {settleCityCaptureResources} from '../city-resources.mjs';
import {ECONOMY_RULES} from '../data/design/economy-rules.mjs';
import {OFFICER_FATE_RULES} from '../data/design/officer-fate-rules.mjs';
import {advancePersonnel} from '../personnel-movement.mjs';
import {ACTIONS,cityMilitary,actionCandidates,assignDomestic,assignmentFor,beginDomesticTurn,finishDomesticDay,grainCapacity} from '../domestic.mjs';
import {cityIntelligence,initializeVision,intelligenceWorld,updateVision} from '../strategic-vision.mjs';
import {siegeMobilizationFixture} from './helpers/siege-mobilization.mjs';
import {advanceCampaignStep,activeBattles} from '../strategic-campaign.mjs';
import {battleWounded} from '../engine.mjs';
import {validWoundedCapture} from '../battle-aftermath.mjs';

test('destroying and repairing military facilities changes discharge and depot dispatch while stocked reserves remain usable',()=>{
 const base=newCampaign(417,'guandu-200');
 const fields=['barracks','clinic','granary'];
 const cityOf=state=>state.cities.find(city=>city.id==='xuchang');
 for(const mode of ['absent','intact','destroyed','repaired']){
  const state=structuredClone(base),city=cityOf(state);
  const built=mode!=='absent',operational=mode==='intact'||mode==='repaired';
  city.grain=built?28000:9000;city.wounded=5000;city.manpower=14000;
  for(const field of fields)setBuildingLevel(city,field,built?2:0);
  const stock=city.grain;
  if(mode==='destroyed'||mode==='repaired'){
   const buildings=campaignBattleBuildings(state,city.id,0).filter(b=>fields.includes(b.kind));
   assert.equal(buildings.length,3);
   for(const building of buildings)building.hp=0;
   assert.equal(writeBattleBuildingDamage(state,{buildings}).length,3);
   assert.equal(city.barracks,1);
   if(mode==='repaired')for(const field of fields)assert.equal(restoreBuilding(city,field,city.id,2000),field==='barracks'?1000:2000);
  }
  assert.equal(city.grain,stock);
  assert.equal(grainCapacity(city),built?35000:15000);
  const actor=state.campaign.idle.find(o=>o.location===city.id&&o.unit.id!==city.governor).unit;
  const assignment={cityId:city.id,officerId:actor.id,direction:'technology',lastKey:null,failures:0};
  assert.equal(actionCandidates(state,assignment).some(a=>a.key==='heal'),operational);

  const refill=structuredClone(state),source=cityOf(refill),unit=source.units[0];
  unit.troops=1000;
  const vacancy=troopCapacity(unit)-unit.troops-unit.wounded;
  assert.equal(troopAllocationLimit(refill,source,unit),1000+vacancy);
  assert.equal(recruitCityUnits(refill,source.id,[unit.id]),null);
  assert.equal(unit.troops,1000+vacancy);
  assert.equal(source.manpower,14000-vacancy);

  const supply=structuredClone(state),depot=cityOf(supply);
  const army=fieldFromCity(supply,depot.id,{ids:[depot.units[0].id]});
  depot.grain+=army.supply;army.supply=0;
  for(const other of supply.cities.filter(c=>c.owner===depot.owner&&c.id!==depot.id)){other.grain=0;other.pendingArmyGrain=0;}
  const delivered=operational?480:240;
  assert.equal(forecastArmySupply(supply,{days:1,funded:true}).cities[depot.id].grain,delivered);
  dailySupply(supply);
  assert.equal(army.supplyLine.source,depot.id);
  assert.equal(army.supplyIn,delivered);

  dailySupply(state);
  // A repaired foundation is still one barracks level short of its prewar capacity.
  const treated=mode==='repaired'?288:operational?324:108;
  assert.deepEqual([city.wounded,city.manpower],[5000-treated,14000+treated]);
 }
});

test('outside military facilities require a working road to the city',()=>{
 const state=newCampaign(417,'guandu-200');
 const city=state.cities.find(c=>c.id==='xuchang');
 const site=metropolitanMembers(state,city).find(node=>node.citySize==='small'&&node.owner===city.owner);
 for(const field of ['clinic','barracks','granary']){
  setBuildingLevel(city,field,0);
  setBuildingLevel(city,field,2,site.id);
 }
 const rates=()=>[cityWoundedRecovery(city,state),citySupplyCapacity(city,state)];
 assert.deepEqual(rates(),[324,480]);
 const invaderHome=state.cities.find(c=>c.owner==='yuan'&&c.units.some(u=>u.troops>0));
 const invader=fieldFromCity(state,invaderHome.id);
 invader.location=site.id;
 assert.deepEqual(rates(),[108,240]);
 invader.location=invaderHome.id;
 assert.deepEqual(rates(),[324,480]);
});

test('hospital investment and paid treatment use city-wide marginal recovery and real reserve space',()=>{
 const s=newCampaign(417,'guandu-200'),c=s.cities.find(t=>t.id==='luoyang');
 setBuildingLevel(c,'barracks',1);setBuildingLevel(c,'clinic',1);c.wounded=500;
 const assignment={cityId:c.id,direction:'technology',officerId:'person-234',lastKey:null,failures:0};
 const choices=()=>actionCandidates(s,assignment).filter(a=>['heal','recover'].includes(a.key)).map(a=>a.key).sort();
 assert.equal(cityWoundedRecovery(c),216);
 setBuildingLevel(c,'barracks',2);assert.equal(cityWoundedRecovery(c,s),252);
 setBuildingLevel(c,'barracks',1);setBuildingLevel(c,'clinic',2);assert.equal(cityWoundedRecovery(c,s),288);
 setBuildingLevel(c,'clinic',1);
 assert.deepEqual(choices(),[]);
 c.wounded=1081;
 assert.deepEqual(choices(),['heal']);
 s.campaign.phase='executing';c.wounded=865;
 assert.deepEqual(choices(),['heal'],'a mid-turn follow-up starts after the day has already treated its wounded');
 c.manpower=30000;
 assert.deepEqual(choices(),[]);
});

test('an earlier physician reserves the expected discharge, with room for a second physician after heavy losses',()=>{
 const s=newCampaign(417,'guandu-200'),c=s.cities.find(t=>t.id==='luoyang');
 setBuildingLevel(c,'clinic',1);c.wounded=1297;
 for(const [key,def] of Object.entries(ACTIONS))if(def.direction==='technology'&&key!=='heal')c.domestic.cooldowns[key]=99;
 assert.equal(assignDomestic(s,c.id,'technology','person-462'),null);beginDomesticTurn(s);
 const first=assignmentFor(s,'person-462');assert.equal(first.action.key,'heal');
 dailySupply(s);finishDomesticDay(s);s.campaign.day++;
 assert.equal(c.wounded,1081);assert.equal(first.action.remaining,4);
 const second={cityId:c.id,direction:'technology',officerId:'person-234',lastKey:null,failures:0};
 assert.equal(actionCandidates(s,second).some(x=>x.key==='heal'),false);
 c.wounded+=4000;assert.equal(actionCandidates(s,second).some(x=>x.key==='heal'),true);
});

test('a physician whose clinic was destroyed before completion spends no medicine and treats nobody',()=>{
 const s=newCampaign(417,'guandu-200'),city=s.cities.find(c=>c.id==='luoyang');
 setBuildingLevel(city,'clinic',1);city.wounded=5000;city.grain=10000;
 for(const [key,def] of Object.entries(ACTIONS))if(def.direction==='technology'&&key!=='heal')city.domestic.cooldowns[key]=99;
 const id='person-462';
 assert.equal(assignDomestic(s,city.id,'technology',id),null);beginDomesticTurn(s);
 const job=assignmentFor(s,id).action;
 assert.equal(job.key,'heal');
 const clinic=campaignBattleBuildings(s,city.id,0).find(b=>b.kind==='clinic');
 clinic.hp=0;
 assert.equal(writeBattleBuildingDamage(s,{buildings:[clinic]}).length,1);
 const duration=job.remaining,grain=city.grain,reserve=city.manpower;
 for(let i=0;i<duration;i++){finishDomesticDay(s);s.campaign.day++;}
 const end=s.campaign.activity.nodes.find(n=>n.officerId===id&&n.key==='heal'&&n.phase==='failure');
 assert.deepEqual([end.result.actual,end.result.earned,city.wounded,city.manpower,city.grain],[0,0,5000,reserve,grain]);
});

test('short supplies can still clear light wounds before a five-day paid order would finish',()=>{
 for(const extra of [0,244]){
  const s=newCampaign(417,'guandu-200'),c=s.cities.find(t=>t.id==='xuchang');
  const troops=c.units.reduce((n,u)=>n+u.troops,0);
  const needed=[500,284,68].reduce((n,wounded)=>n+foodConsumption(troops,wounded),0);
  setBuildingLevel(c,'clinic',1);c.wounded=500;c.grain=needed+extra;
  for(const [key,def] of Object.entries(ACTIONS))if(def.direction==='technology'&&key!=='heal')c.domestic.cooldowns[key]=99;
  const officer=s.campaign.idle.find(o=>o.location===c.id&&o.unit.id!==c.governor).unit;
  assert.equal(assignDomestic(s,c.id,'technology',officer.id),null);
  const a=assignmentFor(s,officer.id);
  assert.equal(actionCandidates(s,a,{resourceConflicts:true}).some(x=>x.key==='heal'),false);
  beginDomesticTurn(s);assert.equal(a.proposal,null);assert.equal(a.action,null);
  for(const remaining of [284,68,0]){dailySupply(s);assert.equal(c.wounded,remaining);}
  assert.equal(c.grain,extra);
 }
});

test('a mid-turn medical quote includes food harvested after the tenth day and the following natural treatment',()=>{
 const s=newCampaign(417,'guandu-200'),c=s.cities.find(t=>t.id==='xuchang');
 setBuildingLevel(c,'clinic',1);c.wounded=500;
 // Supply the first day and leave the next day short until the harvest.
 c.grain=foodConsumption(c.units.reduce((n,u)=>n+u.troops,0),c.wounded);
 s.campaign.phase='executing';s.campaign.day=8;
 const officer=s.campaign.idle.find(o=>o.location===c.id&&o.unit.id!==c.governor).unit;
 const a={cityId:c.id,direction:'technology',officerId:officer.id,lastKey:null,failures:0};
 assert.equal(actionCandidates(s,a,{resourceConflicts:true}).some(x=>x.key==='heal'),false);
 for(const remaining of [284,284,68,0]){
  s.campaign.day++;dailySupply(s);assert.equal(c.wounded,remaining);
  if(s.campaign.day===10)settleCityEconomy(s,c);
 }
});

for(const attackWins of [false,true])test(`siege ${attackWins?'attacker':'defender'} puts captured and own wounds in one pool exactly once`,()=>{
 const {s,c}=siegeMobilizationFixture();c.manpower=3000;advanceCampaignStep(s);
 const r=activeBattles(s).find(r=>r.cityId===c.id);assert.ok(r);
 const winner=attackWins?r.attackSide:1-r.attackSide;
 for(const side of [0,1])for(const u of r.battle.sides[side].units){
  const loss=side===winner?Math.min(200,u.initial):u.initial;
  u.hp=u.initial-loss;u.battleDamage=loss;u.status=u.hp?'active':'defeated';
 }
 r.battle.result={winner,reason:'击溃'};
 const own=r.battle.sides[winner].units.filter(u=>!u.cityGuard).reduce((n,u)=>n+battleWounded(u),0);
 const expected=r.battle.sides[1-winner].units.filter(u=>!u.cityGuard).reduce((n,u)=>n+Math.floor(battleWounded(u)*OFFICER_FATE_RULES.woundedCaptureRate),0);
 advanceCampaignStep(s);assert.ok(r.settled);assert.ok(expected>0);assert.equal(r.woundedCapture.received,expected);
 assert.equal(r.woundedCapture.poolCityId,c.id);assert.ok(validWoundedCapture(r));
 assert.equal(r.report.stats[winner].retainedWounded,own+expected);
 assert.equal(c.wounded,own+expected);assert.ok(c.units.every(u=>u.wounded===0));
 assert.ok(s.armies.filter(a=>a.location===c.id&&!a.travel&&a.faction===c.owner).every(a=>a.units.every(u=>u.wounded===0)));
 const saved=serializeCampaign(s),copy=validateCampaign(JSON.parse(saved));assert.equal(serializeCampaign(copy),saved);
 for(let n=0;n<3;n++){advanceCampaignStep(s);advanceCampaignStep(copy);}
 assert.equal(serializeCampaign(s),serializeCampaign(copy));assert.equal(r.woundedCapture.received,expected);
});

test('city admission pools all wounded without healing or keeping a unit claim',()=>{
 const s=newCampaign(17),c=s.cities.find(c=>c.id==='xuchang'),[u,v]=c.units;
 u.wounded=400;v.wounded=600;const troops=[u.troops,v.troops],reserve=c.manpower;
 receiveResidentWounded(s);assert.equal(c.wounded,1000);assert.deepEqual([u.wounded,v.wounded],[0,0]);
 assert.deepEqual([u.troops,v.troops],troops);assert.equal(c.manpower,reserve);
 receiveResidentWounded(s);assert.equal(c.wounded,1000);assert.equal(cityMilitary(s,c).wounded,1000);
 const saved=serializeCampaign(s);assert.equal(serializeCampaign(validateCampaign(JSON.parse(saved))),saved);
 for(const bad of [-1,.5,NaN]){const copy=JSON.parse(saved);copy.cities.find(t=>t.id===c.id).wounded=bad;assert.throws(()=>validateCampaign(copy),/伤兵池/);}
 const old=JSON.parse(saved);old.campaign.version=73;assert.throws(()=>validateCampaign(old),/版本不兼容/);
});

test('pooled treatment continues without the original troops and fills reserves only',()=>{
 const s=newCampaign(17),c=s.cities.find(c=>c.id==='xuchang');c.wounded=1000;c.grain=10000;
 c.units=[];const before=c.manpower,rate=cityWoundedRecovery(c);dailySupply(s);
 assert.equal(c.manpower-before,rate);assert.equal(c.wounded,1000-rate);assert.equal(c.units.length,0);
 c.manpower=ECONOMY_RULES.capacity.manpowerMax-1;const wounded=c.wounded;
 assert.equal(recoverCityWounded(c,100),1);assert.equal(c.wounded,wounded-1);
 assert.equal(recoverCityWounded(c,100),0,'a full reserve retains real wounded in the pool');
});

test('starving pools consume real city grain and cannot recover',()=>{
 const s=newCampaign(17),c=s.cities.find(c=>c.id==='xuchang');c.units=[];c.wounded=1000;c.grain=0;
 const reserve=c.manpower;dailySupply(s);assert.equal(c.manpower,reserve);assert.equal(c.wounded,1000);assert.ok(c.hunger>0);
});

test('personnel wounds enter the destination pool once upon actual arrival',()=>{
 const s=newCampaign(17),c=s.cities.find(c=>c.id==='xuchang'),to=s.cities.find(c=>c.id==='chenliu'),u=c.units.find(u=>u.id!=='cao');
 u.wounded=300;assert.equal(transferOfficer(s,u.id,to.id,{scheduled:true,faction:'cao'}),null);
 assert.equal(c.wounded,300,'resident wounds stay in the source city when the officer leaves');
 const o=s.campaign.idle.find(o=>o.unit.id===u.id),before=to.wounded;
 // This fixture represents wounds received on the road, after departure.
 o.unit.wounded=300;
 const days=Math.ceil(o.remainingDays);
 for(let n=0;n<days&&o.destination;n++)advancePersonnel(s,o,[]);
 assert.equal(o.destination,null);assert.equal(to.wounded,before+300);assert.equal(o.unit.wounded,0);
 receiveResidentWounded(s);assert.equal(to.wounded,before+300);
});

test('occupation transfers the existing city pool by the shared wounded capture rate',()=>{
 const s=newCampaign(17),c=s.cities.find(c=>c.owner==='yuan');c.wounded=1001;
 const receipt=settleCityCaptureResources(c),kept=Math.floor(1001*OFFICER_FATE_RULES.woundedCaptureRate);
 assert.deepEqual(receipt.wounded,{before:1001,retained:kept,lost:1001-kept});assert.equal(c.wounded,kept);
});

test('unseen city wounded stay hidden and reports keep their observation value',()=>{
 const s=newCampaign(17,'guandu-200'),c=s.cities.find(c=>c.owner==='yuan');c.wounded=1000;initializeVision(s);
 c.x=10000;c.y=10000;initializeVision(s);
 assert.equal(cityIntelligence(s,c.id,'cao').visible,false);
 assert.equal(intelligenceWorld(s,'cao').cities.find(t=>t.id===c.id).wounded,null);
 s.campaign.vision.factions.cao.cities[c.id]={day:s.campaign.day,owner:c.owner,data:structuredClone(cityReportData(s,c))};
 c.wounded=2000;updateVision(s);
 assert.equal(intelligenceWorld(s,'cao').cities.find(t=>t.id===c.id).wounded,1000);
});
