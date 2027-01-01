import {campaignBattleBuildings,completeTechnologyBuilding,restoreBuilding,writeBattleBuildingDamage} from '../building-durability.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,beginExecution,advanceCampaignDay,serializeCampaign,validateCampaign,changeCityTroop,equipCityUnit,prepareDepartureUnits,recruitCityUnits,activeBattles,chooseEncounter} from './helpers/auto-domestic-campaign.mjs';
import {lockDeployment} from '../engine.mjs';
import {assignDomestic,assignmentFor,ACTIONS,cancelDomestic,canTrain,buildCost,actionCandidates,researchDailyRate} from '../domestic.mjs';
import {TECHS,canResearch,localTechnologies,technologyAllowed,cityTechnologyProfile,cityVisionRadius,technologyRequirements} from '../city-technology.mjs';
import {cityIncomeBreakdown,cityWorkLimit} from '../economy.mjs';
import {trainingCost} from '../troop-training.mjs';
import {canEquip,equipmentCost} from '../troop-equipment.mjs';
import {technologyMarkup} from '../technology-view.mjs';
import {visionSources,pointVisible} from '../strategic-vision.mjs';
import {citySceneState,citySceneMarkup} from '../city-scene.mjs';
import {peacefulCities,invadeFromGuandu,fieldFromCity} from './helpers/field-campaign.mjs';
import {fundCities} from './resource-fixtures.mjs';
import {validateDesignTables,DESIGN_TABLES} from '../design-catalog.mjs';
import {syncResourceTotals} from '../city-resources.mjs';
import {technologyResearchStaff} from '../technology-research-staff.mjs';
import {setBuildingLevel} from './building-fixtures.mjs';
import {metropolitanMembers,constructionSiteAvailable} from '../metropolitan-areas.mjs';
const restore=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
function fixture(seed=1){const s=peacefulCities(newCampaign(seed));fundCities(s,100000);const c=s.cities.find(c=>c.id==='xuchang'),u=s.campaign.idle.find(o=>o.location===c.id).unit;c.manpower=0;c.grain=20000;syncResourceTotals(s);for(const [k,d]of Object.entries(ACTIONS))if(d.direction==='technology'&&k!=='research')c.domestic.cooldowns[k]=1000;assert.equal(assignDomestic(s,c.id,'technology',u.id),null);return {s,c,u};}
function days(s,n){for(let i=0;i<n;i++){if(s.campaign.phase==='planning')assert.equal(beginExecution(s),null);assert.ok(advanceCampaignDay(s).dayEnded);}}

test('all cities have fixed partial technology trees; buildings cannot create new affinities',()=>{
 assert.equal(Object.keys(TECHS).length,23);const s=newCampaign(20,'guandu-200');
 for(const c of s.cities){const available=localTechnologies(c);if(!cityTechnologyProfile(c)){assert.equal(c.citySize,'small');assert.deepEqual(available,[]);continue;}assert.ok(available.length>=10&&available.length<=13,c.name);const profile=structuredClone(cityTechnologyProfile(c));for(const key of ['barracks','commerce','farm','granary','workshop','walls','drill'])c[key]=5;assert.deepEqual(cityTechnologyProfile(c),profile);assert.deepEqual(localTechnologies(c),available);}
 const c=s.cities.find(c=>c.id==='xuchang');assert.ok(!technologyAllowed(c,'whiteHorse'));assert.ok(!technologyAllowed(c,'shipbuilding'));
 const bad=structuredClone(DESIGN_TABLES);bad.technologies.records.find(r=>r.id==='militaryRegistry').parameters.buildings={barracks:1};assert.ok(validateDesignTables(bad).some(e=>e.includes('不能以兵营')));
});

test('military research uses governance and different basic facilities, never barracks level',()=>{
 const {c}=fixture(),team={researchers:2};c.barracks=0;c.order=59;assert.ok(!canResearch(c,'militaryRegistry'));c.order=60;assert.ok(canResearch(c,'militaryRegistry'));c.domestic.techs=['militaryRegistry'];c.order=80;c.farm=2;c.commerce=2;c.workshop=3;c.granary=2;c.drill=2;
 assert.ok(canResearch(c,'militaryHouseholds',team));assert.ok(canResearch(c,'militarySupply',team));assert.ok(!canResearch(c,'tigerCavalry',team));c.drill=3;assert.ok(canResearch(c,'tigerCavalry',team));assert.ok(!canResearch(c,'baier',team));c.granary=3;c.clinic=1;assert.ok(canResearch(c,'baier',team));
 assert.ok(!canResearch(c,'crossbow'));assert.match(technologyRequirements(c,'crossbow').join(' '),/没有连弩兵资质/);
 const s=newCampaign(1,'guandu-200'),small=s.cities.find(c=>c.id==='atlas-donglai');small.commerce=2;small.granary=2;small.workshop=2;small.order=70;small.domestic.techs=['taxation'];assert.ok(canResearch(small,'tradeLaw',team));assert.ok(!canResearch(small,'tradeLaw'));
});

test('advanced research requires both developed facilities and two real local technology officers',()=>{
 const {s,c,u}=fixture();c.domestic.techs=['taxation','cultivation','militaryRegistry','efficientConstruction','watchtower'];completeTechnologyBuilding(c,'watchtower');c.order=75;for(const [key,level]of Object.entries({commerce:2,workshop:3,granary:2}))setBuildingLevel(c,key,level);
 const a=assignmentFor(s,u.id),helper=c.units.find(v=>v.id!==u.id);
 assert.equal(technologyResearchStaff(s,c),1);
 assert.ok(!actionCandidates(s,a).some(p=>p.targetId==='militarySupply'));
 assert.match(technologyMarkup(s,c),/本城技术负责人≥2人（当前1人）/);
 assert.equal(assignDomestic(s,c.id,'technology',helper.id),null);
 assert.equal(technologyResearchStaff(s,c),2);
 assert.ok(actionCandidates(s,a).some(p=>p.targetId==='militarySupply'));
 helper.scouting={};assert.equal(technologyResearchStaff(s,c),1);assert.ok(!actionCandidates(s,a).some(p=>p.targetId==='militarySupply'));delete helper.scouting;
 helper.mission={};assert.equal(technologyResearchStaff(s,c),1);delete helper.mission;
 setBuildingLevel(c,'workshop',2);assert.ok(!actionCandidates(s,a).some(p=>p.targetId==='militarySupply'));setBuildingLevel(c,'workshop',3);
 c.order=74;assert.ok(!actionCandidates(s,a).some(p=>p.targetId==='militarySupply'));c.order=75;
 const before=serializeCampaign(s);actionCandidates(s,a);technologyMarkup(s,c);assert.equal(serializeCampaign(s),before);
 cancelDomestic(s,helper.id);assert.equal(technologyResearchStaff(s,c),1);assert.ok(!actionCandidates(s,a).some(p=>p.targetId==='militarySupply'));restore(s);
});

test('a paid advanced project resumes with one officer after its opening staff and facilities change',()=>{
 const {s,c,u}=fixture();c.domestic.techs=['taxation','cultivation','militaryRegistry','efficientConstruction','watchtower'];completeTechnologyBuilding(c,'watchtower');
 c.order=75;for(const [key,level]of Object.entries({commerce:2,workshop:3,granary:2,drill:0,farm:1,clinic:0}))setBuildingLevel(c,key,level);
 const helper=c.units.find(v=>v.id!==u.id);assert.equal(assignDomestic(s,c.id,'technology',helper.id),null);
 const gold=c.gold;beginExecution(s);const lead=s.campaign.domestic.assignments.find(a=>a.cityId===c.id&&a.action?.targetId==='militarySupply');assert.ok(lead);lead.action.researchRoll=0;
 assert.equal(c.gold,gold-600);days(s,2);const progress=c.domestic.research.progress;assert.ok(progress>0&&progress<100);
 cancelDomestic(s,helper.id);cancelDomestic(s,u.id);c.order=0;setBuildingLevel(c,'workshop',0);days(s,8);const resumeGold=c.gold;
 assert.equal(assignDomestic(s,c.id,'technology',u.id),null);
 assert.ok(actionCandidates(s,assignmentFor(s,u.id)).some(p=>p.targetId==='militarySupply'&&p.cost===0));
 beginExecution(s);assert.equal(c.gold,resumeGold);assert.equal(c.domestic.research.progress,progress);assignmentFor(s,u.id).action.researchRoll=0;
 const copy=restore(s);days(s,2);days(copy,2);assert.equal(serializeCampaign(s),serializeCampaign(copy));assert.ok(c.domestic.research.progress>progress);
});

test('research spends city funds once, progresses on real days and reloads deterministically',()=>{
 const {s,c,u}=fixture(),other=s.cities.find(c=>c.id==='chenliu'),gold=c.gold,otherGold=other.gold;
 // Keep this single-project calendar baseline independent of the governor.
 c.governor=null;
 assert.equal(beginExecution(s),null);assert.equal(c.domestic.research.type,'militaryRegistry');assert.equal(c.domestic.research.progress,0);assert.equal(c.gold,gold-200);assert.equal(other.gold,otherGold);assert.equal(canTrain(c,'baier'),false);
 days(s,3);assert.ok(c.domestic.research.progress>0&&c.domestic.research.progress<100);assert.equal(c.domestic.research.workedDays,3);assert.match(technologyMarkup(s,c),/预计还需/);const copy=restore(s);
 days(s,6);days(copy,6);assert.equal(serializeCampaign(s),serializeCampaign(copy));assert.ok(c.domestic.techs.includes('militaryRegistry'));assert.equal(c.domestic.research,null);assert.equal(s.campaign.domestic.events.filter(e=>e.cityId===c.id&&e.result.reward?.technologyId==='militaryRegistry').length,1);assert.equal(c.gold,gold-200);
 assert.ok(!ACTIONS.trial);assert.equal(assignmentFor(s,u.id).action,null);
});

test('cancelling and resuming retains paid research and accepts changed dynamic conditions',()=>{
 const {s,c,u}=fixture();beginExecution(s);days(s,3);const progress=c.domestic.research.progress,spent=c.gold;cancelDomestic(s,u.id);const replacement=c.units.find(v=>v.id!==u.id);s.campaign.phase='planning';c.order=0;
 assert.equal(assignDomestic(s,c.id,'technology',replacement.id),null);const a=assignmentFor(s,replacement.id);assert.ok(actionCandidates(s,a).some(p=>p.targetId==='militaryRegistry'&&p.cost===0));beginExecution(s);assert.equal(c.gold,spent);assert.equal(c.domestic.research.progress,progress);days(s,2);assert.ok(c.domestic.research.progress>=progress);restore(s);
});

test('one city research project is exclusive and a second scientist can cooperate',()=>{
 const {s,c,u}=fixture();assert.equal(assignDomestic(s,c.id,'technology',c.units.find(v=>v.id!==u.id).id),null);beginExecution(s);
 assert.equal(s.campaign.domestic.assignments.filter(a=>a.cityId===c.id&&a.action?.key==='research').length,1);days(s,1);assert.ok(Object.values(s.campaign.domestic.cooperation).some(r=>r.cityId===c.id&&r.direction==='technology'));restore(s);
});

test('tech income bonuses add to 50 percent and increase the actual shared production allowance',()=>{
 const {s,c}=fixture();c.governor=null;const base=cityIncomeBreakdown(s,c).base,limit=cityWorkLimit(s,c,'manpower');c.domestic.techs=['militaryRegistry','militaryHouseholds'];
 assert.equal(cityIncomeBreakdown(s,c).base.manpower,Math.floor(base.manpower*1.5));assert.ok(cityWorkLimit(s,c,'manpower')>limit);assert.ok(Number.isSafeInteger(cityWorkLimit(s,c,'manpower')));assert.equal(cityIncomeBreakdown(s,c).base.gold,base.gold);
 const other=s.cities.find(c=>c.id==='chenliu');other.governor=null;const money=cityIncomeBreakdown(s,other).base.gold;other.domestic.techs=['taxation','tradeLaw'];assert.equal(cityIncomeBreakdown(s,other).base.gold,Math.floor(money*1.5));restore(s);
});

test('technology increases completed real resource operations without a second harvest payout',()=>{
 for(const [key,direction,resource,techs]of [['fair','commerce','gold',['taxation']],['cultivate','agriculture','grain',['cultivation']],['recruit','military','manpower',['militaryRegistry','militaryHouseholds']]]){
  const {s,c,u}=fixture(1);cancelDomestic(s,u.id);if(resource==='manpower')c.manpower=0;if(resource==='grain')c.grain=1000;
  for(const [id,def]of Object.entries(ACTIONS))if(def.direction===direction&&id!==key)c.domestic.cooldowns[id]=1000;
  assert.equal(assignDomestic(s,c.id,direction,u.id),null);const boosted=structuredClone(s),other=boosted.cities.find(x=>x.id===c.id);other.domestic.techs=techs;
  days(s,10);days(boosted,10);const actual=world=>world.campaign.domestic.events.find(e=>e.cityId===c.id&&e.result.resourceCredit?.[resource]>0)?.result.resourceCredit[resource];
  assert.ok(actual(boosted)>actual(s),resource+' real completed proceeds');assert.equal(other.domestic.production[resource],actual(boosted));assert.equal(c.domestic.production[resource],actual(s));restore(boosted);
 }
});

test('destroyed workshops lose their actual research speed bonus until repaired',()=>{
 const {s,c,u}=fixture(1);c.governor=null;setBuildingLevel(c,'workshop',3);beginExecution(s);
 const progress={};
 for(const state of ['intact','destroyed','absent','repaired']){
  const world=restore(s),city=world.cities.find(t=>t.id===c.id),assignment=assignmentFor(world,u.id);
  if(state==='absent')setBuildingLevel(city,'workshop',0);
  if(state==='destroyed'||state==='repaired'){
   const buildings=campaignBattleBuildings(world,city.id,0);
   const workshop=buildings.find(b=>b.kind==='workshop');workshop.hp=0;writeBattleBuildingDamage(world,{buildings});
   if(state==='repaired')restoreBuilding(city,'workshop',city.id,workshop.maxHp);
  }
  const remaining=Math.ceil(100/researchDailyRate(world,city,assignment));
  assert.ok(technologyMarkup(world,city).includes('预计还需'+remaining+'个工作日'));
  assert.equal(city.domestic.research.spent,200);days(world,1);
  const firstDay=city.domestic.research.progress;
  let elapsed=1;while(!city.domestic.techs.includes('militaryRegistry')&&elapsed<12){days(world,1);elapsed++;}
  assert.ok(city.domestic.techs.includes('militaryRegistry'));assert.equal(elapsed,remaining);
  progress[state]=[firstDay,elapsed];restore(world);
 }
 assert.deepEqual(progress.absent,[12.3,9]);assert.deepEqual(progress.intact,[15.99,7]);
 assert.deepEqual(progress.destroyed,progress.absent);assert.deepEqual(progress.repaired,progress.intact);
});

test('a paid research project can only draw the bonus of reachable working external workshops',()=>{
 const s=newCampaign(2,'guandu-200'),c=s.cities.find(t=>t.id==='xuchang');
 const site=metropolitanMembers(s,c).find(n=>n.citySize==='small'&&constructionSiteAvailable(s,c,n.id));
 s.campaign.ai.lastPlanDay=s.campaign.day;
 for(const [key,def] of Object.entries(ACTIONS))if(def.direction==='technology'&&key!=='research')c.domestic.cooldowns[key]=100;
 assert.equal(assignDomestic(s,c.id,'technology','dun'),null);assert.equal(beginExecution(s),null);
 const a=assignmentFor(s,'dun'),base=researchDailyRate(s,c,a);assert.ok(base>0);
 setBuildingLevel(c,'workshop',3,site.id);
 assert.ok(constructionSiteAvailable(s,c,site.id));assert.ok(Math.abs(researchDailyRate(s,c,a)-base*1.3)<1e-9);
 const source=s.cities.find(t=>t.owner==='yuan'&&t.units.some(u=>u.troops>0)),enemy=fieldFromCity(s,source.id);
 enemy.location=site.id;
 assert.equal(constructionSiteAvailable(s,c,site.id),false);assert.equal(researchDailyRate(s,c,a),base);
 enemy.location=source.id;assert.ok(Math.abs(researchDailyRate(s,c,a)-base*1.3)<1e-9);
});

test('an actual siege pauses daily research without losing the project or its payment',()=>{
 const {s,c}=fixture(1);beginExecution(s);days(s,2);invadeFromGuandu(s);let r;
 for(let i=0;i<8&&!r;i++){advanceCampaignDay(s);r=activeBattles(s).find(r=>r.kind==='siege'&&r.cityId===c.id);}
 assert.ok(r);const progress=c.domestic.research.progress,worked=c.domestic.research.workedDays,spent=c.domestic.research.spent;assert.equal(chooseEncounter(s,r.id,true),null);lockDeployment(r.battle);advanceCampaignDay(s);
 assert.equal(c.domestic.research.progress,progress);assert.equal(c.domestic.research.workedDays,worked);assert.equal(c.domestic.research.spent,spent);restore(s);
});

test('military and construction discounts affect paid city actions and preview calculations',()=>{
 const {s,c}=fixture();c.manpower=10000;const u=c.units[0];c.domestic.techs=['militaryRegistry','militarySupply'];const gold=c.gold,cost=trainingCost('baier',u.troops+u.wounded,c);c.domestic.techs.push('baier');
 assert.equal(changeCityTroop(s,c.id,u.id,'baier'),null);assert.equal(c.gold,gold-cost);assert.equal(cost,Math.ceil((u.troops+u.wounded)*400*.75/1000));
 c.domestic.techs.push('efficientConstruction','siegeEngineering');const gear={siege:'tower',ship:null},fee=equipmentCost(gear,u.equipment,u.troops+u.wounded,c),before=c.gold;assert.equal(equipCityUnit(s,c.id,u.id,gear),null);assert.equal(c.gold,before-fee);
 assert.equal(buildCost(s,c,'commerce',u),400);u.troops=1000;const replenishGold=c.gold;assert.equal(recruitCityUnits(s,c.id,[u.id]),null);assert.equal(replenishGold-c.gold,trainingCost(u,u.troops-1000,c));restore(s);
});

test('forming and refilling ordinary cavalry both pay the designed local price and consume local reserves',()=>{
 for(const [techs,openingCost,refillCost] of [[[],375,263],[['militaryRegistry','militarySupply'],282,197]]){
  const state=newCampaign(41);
  const city=state.cities.find(c=>c.id==='xuchang');
  const remote=state.cities.find(c=>c.id==='chenliu');
  const id=state.campaign.idle.find(o=>o.location===city.id&&o.unit.troops===0).unit.id;
  const grain=city.grain;
  const remoteStocks=[remote.gold,remote.manpower];
  city.domestic.techs.push(...techs);
  city.gold=openingCost+refillCost;
  city.manpower=1700;
  city.drafted=0;
  syncResourceTotals(state);

  assert.equal(prepareDepartureUnits(state,city.id,[id],{[id]:'cavalry'},false,{[id]:1000}),null);
  const unit=city.units.find(u=>u.id===id);
  assert.deepEqual([unit.type,unit.troops,city.manpower,city.gold],['cavalry',1000,700,refillCost]);
  assert.equal(recruitCityUnits(state,city.id,[id]),null);
  assert.deepEqual([unit.troops,city.manpower,city.drafted,city.gold,city.grain],[1700,0,1700,0,grain]);
  assert.deepEqual([remote.gold,remote.manpower],remoteStocks);
  restore(state);
 }
});

test('umbrella gear technologies unlock their three local forms, with a real water condition',()=>{
 const s=newCampaign(1,'guandu-200'),c=s.cities.find(c=>c.id==='town-31');c.domestic.techs=['efficientConstruction','shipbuilding'];for(const id of ['mengchong','louShip','fightingShip'])assert.ok(canEquip(c,id));assert.ok(!canEquip(c,'tower'));c.water=false;assert.ok(!canEquip(c,'louShip'));
 const forge=s.cities.find(c=>c.id==='xuchang');forge.domestic.techs=['efficientConstruction','siegeEngineering'];for(const id of ['heavyRam','siege','tower'])assert.ok(canEquip(forge,id));
});

test('watchtowers are persistent sight sources and transfer with the city, without revealing remote points',()=>{
 const {s,c}=fixture();s.cities.forEach(x=>x.owner='yuan');c.owner='cao';c.domestic.owner='cao';const point={x:c.x+30,y:c.y};assert.ok(!pointVisible(s,point,'cao'));c.domestic.techs=['watchtower'];completeTechnologyBuilding(c,'watchtower');assert.equal(cityVisionRadius(c,22),32);assert.ok(pointVisible(s,point,'cao'));assert.ok(!pointVisible(s,{x:c.x+50,y:c.y},'cao'));
 assert.match(citySceneMarkup(citySceneState(s,c)),/data-city-watchtower="xuchang"/);c.owner='yuan';assert.ok(!visionSources(s,'cao').length);assert.ok(visionSources(s,'yuan').some(v=>v.id===c.id&&v.radius===32));
});

test('save validation rejects foreign-city technology and impossible research progress',()=>{
 const {s,c}=fixture();beginExecution(s);days(s,2);restore(s);
 for(const mutate of [x=>x.cities.find(v=>v.id===c.id).domestic.techs.push('shipbuilding'),x=>x.cities.find(v=>v.id===c.id).domestic.techs.push('baier'),x=>x.cities.find(v=>v.id===c.id).domestic.research.progress=101,x=>x.cities.find(v=>v.id===c.id).domestic.research.spent=0,x=>x.campaign.domestic.version=11]){const bad=JSON.parse(serializeCampaign(s));mutate(bad);assert.throws(()=>validateCampaign(bad));}
});
