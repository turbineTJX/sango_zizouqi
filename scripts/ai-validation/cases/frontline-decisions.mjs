import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

export async function exercise({source}){
 const load=file=>import(pathToFileURL(join(source,file)));
 const {planningFront}=await load('tests/helpers/strategic-planning.mjs');
 const {observeFixtureCity}=await load('tests/helpers/observed-city.mjs');
 const {fieldFromCity}=await load('tests/helpers/field-campaign.mjs');
 const {makeOfficer}=await load('engine.mjs');
 const {initializeVision,updateVision,intelligenceWorld}=await load('strategic-vision.mjs');
 const {evaluateOffensive,offensiveFacts,planStrategicAI,plannedCombatForce,strategicArrivalDays}=await load('strategic-ai.mjs');
 const {gateDurability}=await load('building-durability.mjs');
 const {advanceCampaignStep}=await load('strategic-campaign.mjs');
 const checks={};
 function march(a,from,to,progress=0){
  a.location=from;a.target=to;a.route=[to];a.travel={from,to,progress,road:'main'};
 }
 function raid(posture,men,{separate=false}={}){
  const {s,home,target,rear}=planningFront();
  rear.units=['gao','person-72'].map((id,i)=>({...makeOfficer(id,3000,i,3),homeCity:rear.id}));
  const other=s.cities.find(c=>c.id==='town-37');Object.assign(other,{owner:'cao',x:-16,y:0});other.domestic.owner='cao';
  const attackers=men===18000?['liao','person-101','person-105','person-110']:['liao'];
  other.units=attackers.map((id,i)=>({...makeOfficer(id,men/attackers.length,i,3),homeCity:other.id}));
  if(separate)s.roads=[[home.id,target.id]];
  s.roads.push([other.id,rear.id]);s.roadSegments[[other.id,rear.id].sort().join(':')]={distance:1};
  const foe=fieldFromCity(s,other.id);
  if(posture==='approaches')march(foe,other.id,rear.id);
  if(posture==='leaves')march(foe,rear.id,other.id,.5);
  initializeVision(s);planStrategicAI(s);
  const army=destination=>s.armies.some(a=>a.faction==='yuan'&&a.homeCity===home.id&&a.target===destination);
  return {attack:army(target.id),relief:army(rear.id),defend:s.campaign.ai.factions.yuan.strategy.goal.kind==='defend'};
 }
 checks.quietFrontAttacks=raid('stays',1000).attack;
 checks.coveredRaidAllowsIndependentAttack=raid('approaches',1000).attack;
 checks.departingRaidAllowsAttack=raid('leaves',1000).attack;
 const emergency=raid('approaches',18000);
 checks.largeRaidCallsRelief=emergency.relief&&!emergency.attack;
 checks.unconnectedArmyCanAttackWhileRearNeedsHelp=raid('approaches',18000,{separate:true}).attack;

 const {s,home,target,rear}=planningFront();
 Object.assign(target,{x:900,y:900,gold:0,manpower:0,garrison:0});
 const stationed=fieldFromCity(s,target.id);stationed.units.forEach(u=>u.troops=3000);
 initializeVision(s);
 const reports=s.campaign.vision.factions.yuan;
 s.campaign.day=2;observeFixtureCity(s,target.id,'yuan',1);
 const proposal={faction:'yuan',staging:home,target,groups:[{c:home,units:home.units.slice(0,2),days:0}],assaultDays:1,siegeDays:2};
 const assessment=()=>evaluateOffensive(s,proposal);
 const lit=assessment();reports.scouted[0].expiresDay=2;updateVision(s);
 const hidden=assessment();
 checks.visibleGarrisonVeto=lit.opposition.field>0&&!lit.accepted;
 checks.rememberStationedArmy=hidden.opposition.field===lit.opposition.field&&!hidden.accepted;
 const detail=reports.armies[stationed.id];delete reports.armies[stationed.id];
 checks.cityReportAloneCounts=assessment().opposition.field>=9000;
 reports.armies[stationed.id]=detail;
 stationed.units.forEach(u=>u.troops=0);
 checks.hiddenRosterCannotChangeEstimate=assessment().opposition.field===hidden.opposition.field;
 stationed.units.forEach(u=>u.troops=3000);stationed.location=rear.id;
 updateVision(s);
 checks.sameDaySightingClearsOldPosition=assessment().opposition.field===0;
 s.campaign.day=3;updateVision(s);stationed.location=target.id;updateVision(s);
 checks.newerSightingSurvivesLossOfSight=assessment().opposition.field===0;

 function reliefFront(distance,neutral=false){
  const f=planningFront(),{s,home,target,rear}=f;
  rear.units=target.units;target.units=[];rear.units.forEach(u=>u.homeCity=rear.id);
  rear.owner='cao';rear.domestic.owner='cao';rear.x=16;
  if(neutral){target.owner='neutral';target.domestic.owner='neutral';}
  for(const c of [target,rear])Object.assign(c,{gold:0,manpower:0,garrison:0});
  s.roads=[[home.id,target.id],[target.id,rear.id]];
  for(const [i,edge] of s.roads.entries())s.roadSegments[[...edge].sort().join(':')]={distance:i?distance:1};
  gateDurability(target).hp=Math.min(gateDurability(target).maxHp,4200);
  return f;
 }
 function reliefRace(distance,{neutral=false,guard=false}={}){
  const {s,home,target,rear}=reliefFront(distance,neutral),a=fieldFromCity(s,rear.id);
  if(guard)target.units=[{...makeOfficer('gao',1000,0,3),homeCity:target.id}];
  march(a,rear.id,target.id);initializeVision(s);
  const units=home.units.slice(0,2),view=intelligenceWorld(s,'yuan');
  const days=strategicArrivalDays(view,plannedCombatForce(s,home,units),target.id);
  const proposal={faction:'yuan',staging:home,target,groups:[{c:home,units,days:0}],assaultDays:days,siegeDays:0};
  const result=evaluateOffensive(s,proposal),{facts}=offensiveFacts(s,proposal);
  fieldFromCity(s,home.id,{ids:units.map(u=>u.id),target:target.id});
  s.campaign.phase='executing';s.campaign.ai.lastPlanDay=s.campaign.day;s.campaign.diplomacy.lastDay=s.campaign.day;
  for(let i=0;i<55&&target.owner!=='yuan'&&!s.campaign.battles.length;i++)if(advanceCampaignStep(s).paused)break;
  return {result,facts,battled:s.campaign.battles.length>0,occupied:target.owner==='yuan'};
 }
 const same=reliefRace(1),late=reliefRace(6),guarded=reliefRace(3,{guard:true}),neutral=reliefRace(3,{neutral:true});
 checks.sameDayDefendersFight=same.battled&&same.result.opposition.reinforcementPower>0&&same.result.opposition.walls>0&&same.result.counterPower===0;
 checks.lateArrivalReallyFindsCapturedCity=late.occupied&&!late.battled;
 checks.emptyCityHasNoOpeningBattle=late.result.opposition.total===0&&late.facts.siegeDays===0&&late.result.estimatedLosses===0;
 checks.lateEnemyThreatensOccupation=late.result.counterPower>0;
 checks.existingGuardAllowsSiegeRelief=guarded.battled&&guarded.result.opposition.reinforcementPower>0&&guarded.result.counterPower===0;
 checks.neutralLateContenderThreatensOccupation=neutral.occupied&&!neutral.battled&&neutral.result.opposition.contestingPower===0&&neutral.result.counterPower>0;
 const launched=reliefFront(6),world=launched.s;
 const reserves=launched.rear.units.splice(0);initializeVision(world);planStrategicAI(world);
 const plan=world.campaign.ai.plans.find(p=>p.faction==='yuan'&&p.phase==='attack');
 if(!plan)throw Error('Expected a launched offensive against an empty city');
 launched.rear.units.push(...reserves);
 for(const id of ['liao','person-101','person-105','person-110'])launched.rear.units.push({...makeOfficer(id,4500,0,3),homeCity:launched.rear.id});
 const relief=fieldFromCity(world,launched.rear.id);march(relief,launched.rear.id,launched.target.id);
 world.campaign.day=2;updateVision(world);planStrategicAI(world);
 checks.launchedPlanWaitsForTurnReview=plan.phase==='attack';
 world.campaign.day=11;world.turn=2;updateVision(world);planStrategicAI(world);
 checks.launchedPlanRechecksOccupation=plan.phase==='cancelled'&&plan.military.estimatedLosses===0&&/反攻/.test(plan.reason);
 return checks;
}
