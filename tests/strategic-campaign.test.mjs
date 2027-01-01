import {mapQuickDirectory} from '../faction-directory.mjs';
import {gateDurability} from '../building-durability.mjs';
import {initializeTacticLearning} from '../tactic-learning.mjs';
import {peacefulCities,fieldCampaign as newCampaign,approachDestination,approachFieldContact,marchTestTurns} from './helpers/field-campaign.mjs';
import {initializeTalent as resetTalent} from '../talent-lifecycle.mjs';
import {initializeTreasures,treasureOfficerRows} from '../treasures.mjs';
import {equippedTreasureIds,removeTreasureEquipment} from '../treasure-equipment.mjs';
import {initializeStipends} from '../officer-salaries.mjs';

// These fixtures deliberately remove whole armies. Rebuild dependent
// ownership records at setup, before any orders or campaign days run.
function initializeFixtureRoster(s){
 resetTalent(s);
 initializeStipends(s);
 for(const {unit} of treasureOfficerRows(s))for(const id of equippedTreasureIds(unit))removeTreasureEquipment(unit,id);
 initializeTreasures(s);
}
import {learnFixtureTactics} from './helpers/learn-tactics.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {beginExecution,advanceCampaignDay,advanceCampaignStep,chooseEncounter,activeBattles,calendar,orderCampaignArmy,takeOverBattle,viewCampaignMap,readDailySnapshot,serializeCampaign,validateCampaign,commissionProject,relieveCity,appointGovernor,createCampaignArmy,transferOfficer,recruitCampaign,splitCampaignArmy,mergeCampaignArmies,supplyConnection,armyPosition,CAMPAIGN,canEditArmy} from './helpers/auto-domestic-campaign.mjs';
import {lockDeployment,configureUnitTactics,deployUnit,activeUnits,armyTroops,battleWounded} from '../engine.mjs';
import {commandEntrants} from '../army-trait-rules.mjs';
import {recoverableWounded,configureTactics} from '../tactics.mjs';
import {visibleStatuses} from '../status-display.mjs';
import {battleSupplyPenalty,unitAttributes} from '../unit-stats.mjs';
import {recordOfficerActivities} from '../officer-activity.mjs';
const resume=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
function runTo(s,day,{auto=true,planning=true}={}){
  for(let guard=0;s.campaign.day<day&&guard<2000;guard++){
    if(s.campaign.phase==='planning'){if(!planning)break;beginExecution(s);}
    const result=advanceCampaignDay(s);
    if(result.encounter){if(!auto)break;for(const r of activeBattles(s).filter(r=>r.awaiting))chooseEncounter(s,r.id,false);}
    if(result.deployment||s.finished)break;
  }return s;
}
function encounter(){const s=newCampaign();beginExecution(s);for(const a of s.armies.filter(a=>a.route.length))approachDestination(s,a,2);runTo(s,10,{auto:false});assert.ok(activeBattles(s).some(r=>r.awaiting));return s;}
function prolongedEncounter(){
  const s=newCampaign(6),a=s.armies[0],d=s.armies.find(a=>a.faction==='yuan');s.armies=s.armies.filter(a=>!a.stationary);for(const a of s.armies)a.units=a.units.filter(u=>!u.cityGuard);
  for(const extra of s.armies.filter(x=>x!==a&&x!==d))s.cities.find(c=>c.id===extra.location).units.push(...extra.units);s.armies=[a,d];for(const c of s.cities)for(const u of c.units)u.troops=0;initializeFixtureRoster(s);for(let day=2;day<=8;day++){s.campaign.day=day;recordOfficerActivities(s);}
  for(const army of s.armies){army.tactic='defensive';army.units.forEach((u,i)=>{u.type='halberd';u.level=2;u.merit=0;u.first=i<6;u.retreatAt=null;initializeTacticLearning(u,s.seed);});}
  orderCampaignArmy(s,a.id,'guandu');d.route=['xuchang'];d.target='xuchang';beginExecution(s);approachDestination(s,a,2);d.travel={from:'guandu',to:'xuchang',road:'main',progress:0};runTo(s,10,{auto:false});return s;
}

test('campaign begins in day-one planning with cities, homes and at most ten units',()=>{
  const s=newCampaign();assert.deepEqual(calendar(s),{day:1,turn:1,dayInTurn:1});assert.equal(s.campaign.phase,'planning');assert.ok(s.armies.length>=4);assert.ok(s.cities.every(c=>c.garrison===0));assert.ok(s.armies.every(a=>a.units.length<=10&&a.units.every(u=>u.homeCity)));assert.ok(s.campaign.idle.length>=4);resume(s);
});
test('ten days advance exactly one strategic turn; planning cannot advance combat or income',()=>{
  const s=newCampaign();const initial=serializeCampaign(s);advanceCampaignDay(s);assert.equal(serializeCampaign(s),initial);
  beginExecution(s);runTo(s,11,{planning:false});assert.equal(s.campaign.day,11);assert.equal(s.turn,2);assert.equal(s.campaign.phase,'planning');assert.equal(s.campaign.turnReports.length,1);
  const saved=serializeCampaign(s);advanceCampaignStep(s);assert.equal(serializeCampaign(s),saved);resume(s);
});
test('armies move visibly along road interiors before arriving',()=>{
  const s=newCampaign(),a=s.armies[0];assert.equal(orderCampaignArmy(s,a.id,'guandu'),null);const initial=armyPosition(s,a);beginExecution(s);advanceCampaignDay(s);
  assert.ok(a.travel&&a.travel.progress>0);assert.notDeepEqual(armyPosition(s,a),initial);assert.equal(a.location,'xuchang');resume(s);
});

for(const owner of ['neutral','yuan'])test(`a ${owner} city with intact walls and no defenders is occupied on arrival without combat`,()=>{
  const s=newCampaign(),a=s.armies[0],target=s.cities.find(c=>c.id==='guandu');
  s.armies=[a];target.units=[];target.garrison=0;target.owner=owner;target.domestic.owner=owner;target.governor=null;gateDurability(target).hp=15000;
  initializeFixtureRoster(s);assert.equal(orderCampaignArmy(s,a.id,target.id),null);beginExecution(s);
  for(let i=0,limit=marchTestTurns(s,a)*10;i<limit&&target.owner!==a.faction;i++){if(s.campaign.phase==='planning')beginExecution(s);advanceCampaignDay(s);}
  assert.equal(target.owner,a.faction);assert.equal(gateDurability(target).hp,15000);
  assert.equal(s.campaign.battles.filter(r=>r.cityId===target.id).length,0);
  assert.equal(a.travel,null);assert.equal(a.location,target.id);resume(s);
});
test('head-on marching armies meet on the road without passing through each other',()=>{
  const s=newCampaign();s.armies=s.armies.filter(a=>['a1','a2'].includes(a.id));initializeFixtureRoster(s);const foe=s.armies[1];foe.location='guandu';foe.route=['xuchang'];foe.target='xuchang';orderCampaignArmy(s,'a1','guandu');approachFieldContact(s,s.armies[0],foe);beginExecution(s);runTo(s,10,{auto:false});
  const r=activeBattles(s)[0];assert.equal(r.kind,'field');assert.equal(r.armyIds.length,2);const [a,b]=s.armies;assert.ok(Math.abs(armyPosition(s,a).x-armyPosition(s,b).x)<.01);assert.ok(Math.abs(armyPosition(s,a).y-armyPosition(s,b).y)<.01);resume(s);
});
test('delegating locks deployment; takeover does not rewind date, RNG, casualties or cooldowns',()=>{
  const s=encounter(),r=activeBattles(s).find(r=>r.awaiting&&r.armies.some(a=>a.faction==='cao'));assert.ok(r);chooseEncounter(s,r.id,false);advanceCampaignStep(s);assert.ok(r.battle.tick>0&&!r.settled);const before=JSON.stringify(r.battle),day=s.campaign.day;
  assert.equal(takeOverBattle(s,r.id),null);assert.equal(JSON.stringify(s.battle),before);assert.equal(s.campaign.day,day);assert.ok(s.battle.deploymentLocked);
  const u=s.battle.sides[0].units[0];assert.ok(configureUnitTactics(s,u.id,u.tactics));assert.ok(deployUnit(s.battle,u.id,0,0));resume(s);
});
test('manual battle suspends at the next planning phase and resumes the same battle',()=>{
  const s=prolongedEncounter(),r=activeBattles(s)[0];chooseEncounter(s,r.id,true);assert.equal(r.battle.tick,0);assert.equal(advanceCampaignStep(s).deployment,true);lockDeployment(r.battle);
  runTo(s,11,{planning:false});assert.equal(s.campaign.phase,'planning');assert.equal(s.battle,null);assert.equal(s.campaign.resumeId,r.id);const before=JSON.stringify(r.battle);
  const quick=()=>mapQuickDirectory(s,{mapQuickKind:'battle',directoryBattle:r.id});
  assert.match(quick(),/续战将推进全局.*data-action="campaign-begin"/);
  assert.ok(takeOverBattle(s,r.id));assert.equal(beginExecution(s),null);assert.doesNotMatch(quick(),/开始本旬并续战/);assert.equal(s.battle.id,r.id);assert.equal(JSON.stringify(s.battle),before);resume(s);
});

test('a real learned-loadout battle crosses planning boundaries and respects the thirty-day limit',()=>{
  const s=prolongedEncounter(),r=activeBattles(s)[0];chooseEncounter(s,r.id,true);lockDeployment(r.battle);
  assert.equal(r.battle.maxTicks,720);
  runTo(s,11,{planning:false});assert.equal(s.campaign.phase,'planning');assert.equal(r.settled,false);
  assert.equal(r.battle.tick,(11-r.startedDay)*CAMPAIGN.stepsPerDay);resume(s);
  const paused=serializeCampaign(s);advanceCampaignStep(s);assert.equal(serializeCampaign(s),paused);
  const restored=resume(s);runTo(s,32);runTo(restored,32);
  assert.equal(serializeCampaign(restored),serializeCampaign(s));
  assert.ok(r.settled);assert.ok(r.endedDay-r.startedDay+1<=30);assert.ok(r.battle.tick<=720);
  assert.ok(r.battle.sides.flatMap(x=>x.units).some(u=>u.battleDamage>0&&u.skillCasts>0));
  for(const limit of [240,721,undefined]){const bad=JSON.parse(serializeCampaign(s));bad.campaign.battles[0].battle.maxTicks=limit;assert.throws(()=>validateCampaign(bad),/时限/);}
});

// Leave the mobilized defenders at their cities before the first movement step.
// Changing a city into a gate would invalidate its walls on reload.
function defendCities(s){
  beginExecution(s);
  for(const a of s.armies.filter(a=>a.faction==='yuan')){a.route=[];a.target=null;a.task='驻守';}
}
test('multiple battles and their snapshots share the same global day',()=>{
  const s=newCampaign();orderCampaignArmy(s,'a1','guandu');orderCampaignArmy(s,'a3','baima');defendCities(s);
  for(const a of s.armies.filter(a=>a.route.length))approachDestination(s,a,2);
  for(let guard=0;activeBattles(s).length<2&&guard<10;guard++){advanceCampaignDay(s);for(const r of activeBattles(s).filter(r=>r.awaiting))chooseEncounter(s,r.id,false);}
  const battles=activeBattles(s);assert.ok(battles.length>=2);const day=s.campaign.day,ticks=battles.map(r=>r.battle.tick);
  advanceCampaignStep(s);battles.forEach((r,i)=>assert.equal(r.battle.tick,ticks[i]+1));runTo(s,day+1);
  for(let i=0;i<battles.length;i++){const elapsed=battles[i].battle.tick-ticks[i];assert.ok(elapsed===CAMPAIGN.stepsPerDay||battles[i].settled&&elapsed<CAMPAIGN.stepsPerDay);assert.equal(battles[i].snapshots.at(-1).day,day+1);}resume(s);
});
test('daily snapshots reconstruct full battle state and are independent readonly copies',()=>{
  const s=encounter(),r=activeBattles(s)[0];chooseEncounter(s,r.id,false);runTo(s,s.campaign.day+2);const b=readDailySnapshot(r,s.campaign.day);
  assert.deepEqual(b,r.battle);b.sides[0].units[0].hp=1;assert.notEqual(r.battle.sides[0].units[0].hp,1);assert.notEqual(readDailySnapshot(r,s.campaign.day).sides[0].units[0].hp,1);
});
test('mid-day and multi-battle saves continue deterministically without charging supply twice',()=>{
  const s=newCampaign();orderCampaignArmy(s,'a1','guandu');orderCampaignArmy(s,'a3','baima');beginExecution(s);runTo(s,8);
  advanceCampaignStep(s);advanceCampaignStep(s);const restored=resume(s);assert.equal(restored.campaign.stepInDay,2);
  runTo(s,21);runTo(restored,21);assert.deepEqual(JSON.parse(serializeCampaign(restored)),JSON.parse(serializeCampaign(s)));
});
test('troops arriving on the map reinforce an existing battle, sharing six regular slots',()=>{
  const s=newCampaign();for(const u of [...s.armies.flatMap(a=>a.units),...s.cities.flatMap(c=>c.units)])u.retreatAt=null;beginExecution(s);
  for(const a of s.armies.filter(a=>a.route.length))approachDestination(s,a,a.location==='guandu'?1:3);
  runTo(s,8);const r=s.campaign.battles.find(r=>r.armyIds.length>=3);assert.ok(r,'an arriving army joined a real battle, even if it finished before day eight');assert.ok(r.battle.sides.flatMap(x=>x.units).some(u=>u.arrivalTick!==undefined));
  // 奇兵突入 and relief can each bring a named unit beyond the regular limit.
  // Arrival alone never grants slots to the rest of a reinforcing army.
  for(const side of [0,1]){
    const extra=commandEntrants(r.battle.sides[side]);
    const regular=activeUnits(r.battle,side).filter(u=>!extra.has(u.id));
    assert.ok(regular.length<=6);
  }
  resume(s);
});
test('construction is paid once, completes at the turn boundary and reports income once',()=>{
  const s=newCampaign(),c=s.cities.find(c=>c.id==='xuchang'),gold=s.gold;assert.equal(commissionProject(s,c.id,'farm'),null);assert.equal(s.gold,gold-500);assert.ok(commissionProject(s,c.id,'commerce'));
  beginExecution(s);runTo(s,10);assert.equal(c.farm,1);runTo(s,11,{planning:false});assert.equal(c.farm,2);assert.equal(c.project,null);assert.ok(s.campaign.turnReports[0].items.some(x=>x.includes('完成开垦农田')));resume(s);
});
test('governors may prepare city units while retaining their post; relief remains unavailable',()=>{
  const s=newCampaign(),o=s.campaign.idle.find(o=>o.location==='xuchang');assert.equal(appointGovernor(s,'xuchang',o.unit.id),null);assert.equal(createCampaignArmy(s,'xuchang',[o.unit.id]),null);assert.equal(s.cities.find(c=>c.id==='xuchang').governor,o.unit.id);assert.ok(transferOfficer(s,o.unit.id,'chenliu'));
  assert.match(relieveCity(s,'xuchang'),/民心已停用/);resume(s);
});
test('officer transfers take real time and new armies require local idle officers and recruitment',()=>{
  const s=newCampaign();s.armies=s.armies.filter(a=>a.faction==='cao');peacefulCities(s);initializeFixtureRoster(s);const o=s.campaign.idle.find(o=>o.location==='xuchang');assert.equal(transferOfficer(s,o.unit.id,'chenliu'),null);assert.ok(o.remainingDays>0);assert.ok(createCampaignArmy(s,'chenliu',[o.unit.id]));
  beginExecution(s);runTo(s,11);assert.equal(o.destination,null);assert.equal(o.location,'chenliu');assert.equal(o.unit.homeCity,'chenliu');
  assert.equal(createCampaignArmy(s,'chenliu',[o.unit.id]),null);assert.equal(s.cities.flatMap(c=>c.units).find(u=>u.id===o.unit.id).troops,0);
  const local=s.campaign.idle.find(o=>o.location==='xuchang'&&!o.destination);assert.equal(createCampaignArmy(s,'xuchang',[local.unit.id]),null);assert.equal(s.cities.flatMap(c=>c.units).find(u=>u.id===local.unit.id).troops,0);resume(s);
});
test('split and merge conserve supply and capacity, and reject duplicated officers',()=>{
  const s=newCampaign(),a=s.armies[0],before={troops:armyTroops(a),supply:a.supply,capacity:a.supplyCapacity};assert.equal(splitCampaignArmy(s,a.id,[a.units.at(-1).id]),null);const b=s.armies.at(-1);
  assert.equal(a.supply+b.supply,before.supply);assert.equal(a.supplyCapacity+b.supplyCapacity,before.capacity);assert.equal(mergeCampaignArmies(s,a.id,b.id),null);assert.equal(armyTroops(a),before.troops);
  const fake={...structuredClone(a),id:'a99',units:[...a.units,...a.units]};s.armies.push(fake);assert.match(mergeCampaignArmies(s,a.id,fake.id),/重复/);
});
test('recruitment spends local manpower across splits',()=>{
  const s=newCampaign(),a=s.armies[0],c=s.cities.find(c=>c.id===a.location),before=c.manpower;assert.equal(recruitCampaign(s,a.id),null);assert.ok(c.drafted>3000);assert.equal(c.manpower,before-c.drafted);assert.ok(recruitCampaign(s,a.id));
  splitCampaignArmy(s,a.id,[a.units.at(-1).id]);assert.ok(recruitCampaign(s,s.armies.at(-1).id));resume(s);
});
test('supply reroutes around an occupied road and is cut when both roads are occupied',()=>{
  const s=newCampaign(),a=s.armies[0];s.cities.find(c=>c.id==='guandu').owner='cao';s.cities.filter(c=>c.id!=='guandu').forEach(c=>c.grain=0);const enemy=s.armies.find(a=>a.faction==='yuan');
  assert.ok(supplyConnection(s,a));enemy.location='guandu';enemy.travel={from:'guandu',to:'xuchang',progress:20,road:'main'};assert.equal(supplyConnection(s,a),null);
});
test('five days without food disband armies and preserve officers for their return',()=>{
  const s=newCampaign();s.armies=s.armies.filter(a=>a.faction==='cao');initializeFixtureRoster(s);s.cities.forEach(c=>c.grain=0);s.armies.forEach(a=>a.supply=0);const ids=s.armies.flatMap(a=>a.units.map(u=>u.id));beginExecution(s);runTo(s,6);
  assert.equal(s.armies.length,0);assert.ok(ids.every(id=>s.campaign.idle.some(o=>o.unit.id===id)));assert.ok(s.campaign.idle.filter(o=>ids.includes(o.unit.id)).every(o=>o.unit.troops===0&&o.unit.wounded===0&&(o.destination||s.cities.some(c=>c.id===o.location&&c.owner===o.faction))));resume(s);
});
test('corrupt calendar, route, snapshot, duplicate participants and old saves are rejected',()=>{
  const s=encounter(),r=activeBattles(s)[0];chooseEncounter(s,r.id,false);runTo(s,s.campaign.day+2);
  for(const corrupt of [x=>x.campaign.day=0,x=>x.campaign.version=0,x=>x.campaign.version=1,x=>x.armies[0].supply=-1,x=>x.armies[0].units[0].homeCity='nowhere',x=>x.campaign.battles[0].snapshots[0].data.seed=-1,x=>x.campaign.battles.push(structuredClone(x.campaign.battles[0]))]){const bad=JSON.parse(serializeCampaign(s));corrupt(bad);assert.throws(()=>validateCampaign(bad));}
});

test('combat desertions are never healable and dissolved officers are not duplicated in saves',()=>{
  const s=prolongedEncounter();
  let hungry=false;
  const r=activeBattles(s)[0];chooseEncounter(s,r.id,false);s.cities.forEach(c=>c.grain=0);s.armies.forEach(a=>a.supply=0);
  for(let day=0;day<6;day++){if(s.campaign.phase==='planning')beginExecution(s);s.cities.forEach(c=>c.grain=0);s.armies.forEach(a=>a.supply=0);
    advanceCampaignDay(s);resume(s);
    for(const u of r.battle.sides.flatMap(x=>x.units)){
      assert.equal(battleWounded(u),recoverableWounded(u));
      if(u.battleDeserted)assert.equal(battleWounded(u),Math.max(0,Math.floor((u.battleDamage-u.battleDeserted)*.5)-u.healed));
      if(u.supplyPenalty){
        hungry=true;
        assert.ok(!visibleStatuses(r.battle,u).some(x=>x.key==='hunger'));
        const {breakdown}=unitAttributes(u,r.battle);
        for(const key of ['attack','martialPower','strategyPower','supportPower']){
          const penalties=breakdown[key].modifiers.filter(m=>m.label==='缺粮');
          assert.deepEqual(penalties.map(m=>m.factor),[1-battleSupplyPenalty(u,r.battle)]);
        }
      }
    }
  }
  assert.ok(hungry);
  assert.equal(s.armies.filter(a=>r.armyIds.includes(a.id)).length,0);assert.ok(r.settled);assert.ok(r.report.stats.some(x=>x.escaped>0));
  assert.equal(new Set(s.campaign.idle.map(o=>o.unit.id)).size,s.campaign.idle.length);
});

test('city capture settles once and can be saved immediately within a day',()=>{
  const s=newCampaign();orderCampaignArmy(s,'a1','guandu');approachDestination(s,s.armies.find(a=>a.id==='a1'),2);defendCities(s);runTo(s,7);
  const r=s.campaign.battles.find(r=>r.cityId==='guandu');assert.ok(r);
  for(let guard=0;guard<1000&&!r.settled;guard++){
    if(s.campaign.phase==='planning')beginExecution(s);
    for(const x of activeBattles(s).filter(x=>x.awaiting))chooseEncounter(s,x.id,false);
    advanceCampaignStep(s);
  }
  assert.ok(r.settled);const read=resume(s);assert.equal(read.campaign.battles.find(x=>x.id===r.id).report.reason,r.report.reason);
  const count=s.victories;advanceCampaignStep(s);assert.equal(s.victories,count);
});

test('import rejects a live battlefield on a different day from the rest of the world',()=>{
  const s=encounter(),r=activeBattles(s)[0];chooseEncounter(s,r.id,false);runTo(s,s.campaign.day+2);
  const data=JSON.parse(serializeCampaign(s));data.campaign.battles[0].startedDay--;
  assert.throws(()=>validateCampaign(data),/日期/);
});
