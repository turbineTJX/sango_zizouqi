import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,beginExecution,advanceCampaignDay,serializeCampaign,validateCampaign,disbandCityUnits,readDailySnapshot} from './helpers/auto-domestic-campaign.mjs';
import {scoutSelection,scoutingMarkup,scoutingReportMarkup} from '../scouting-view.mjs';
import {mapTargetCandidates} from '../map-target-picker.mjs';
import {residentOfficer} from '../city-personnel.mjs';
import {cityStaffStatus} from '../domestic-feedback.mjs';
import {assignDomestic,cancelDomestic,finishDomesticDay} from '../domestic.mjs';
import {finishTalentDay} from '../talent-lifecycle.mjs';
import {sourceContains,cityVisible,cityIntelligence,intelligenceWorld,updateVision,visionSources,visionPosition,armyVisionRadius,armyVisible,armyIntelligence,directPointVisible,fogMarkup,observedArmies,withIntelligenceQueries} from '../strategic-vision.mjs';
import {scoutCandidates,scoutTargets,dispatchScout,recallScout,scoutRoute,scoutAssignment,scoutingDurationRange,advanceScouting} from '../scouting.mjs';
import {campaignInfoIndex,campaignInfoDetail,campaignInfoMarkup,campaignInfoSections} from '../campaign-info.mjs';
import {nationalArtMap} from '../national-map-view.mjs';
import {cityHoverMarkup,armyHoverMarkup} from '../army-inspection.mjs';
import {armyDetailSections} from '../army-details.mjs';
import {strategicView} from '../strategic-view.mjs';
import {armyMapMarkers} from '../strategic-army-markers.mjs';
import {observeStrategicThreat} from '../strategic-ai.mjs';
import {fieldFromCity} from './helpers/field-campaign.mjs';
import {officerActivities} from '../officer-activity.mjs';
import {mapNode} from '../map-node-data.mjs';
import {roadDistance,roadCost} from '../road-metrics.mjs';
import {scoutVisionProxy} from '../scouting-state.mjs';
import {syncResourceTotals} from '../city-resources.mjs';
import {MOVEMENT_RULES} from '../data/design/movement-rules.mjs';
import {movementPoints,marchItinerary} from '../strategic-movement.mjs';
import {assignmentCandidates} from '../assignment-picker.mjs';

function quietGame(){const s=newCampaign(203);for(const c of s.cities.filter(c=>c.owner!=='cao'))for(const u of c.units)u.troops=0;updateVision(s);return s;}
function nextDay(s){if(s.campaign.phase==='planning')assert.equal(beginExecution(s),null);const r=advanceCampaignDay(s);assert.equal(r.dayEnded,true);}
function scout(s){const city=s.cities.find(c=>c.owner==='cao'&&scoutCandidates(s,c.id).length),officer=scoutCandidates(s,city.id)[0];return {city,officer};}

test('scouting travel is a little over twice as fast as a regular infantry column and previews match actual arrival',()=>{
 const reference={units:[{id:'reference',type:'spear',troops:1000,leadership:80}],leader:'reference',morale:80,hunger:0};
 const ratio=MOVEMENT_RULES.scouting.speed/movementPoints(reference);assert.ok(ratio>2&&ratio<2.5);
 for(const target of ['chenliu','atlas-qiao','luoyang']){
  const s=newCampaign(203,'guandu-200'),home='xuchang',officer=scoutCandidates(s,home)[0],route=scoutRoute(s,home,target);assert.ok(route?.length);
  const cost=route.reduce((n,id,i)=>n+roadCost(s,i?route[i-1]:home,id),0),expected=Math.ceil(cost/MOVEMENT_RULES.scouting.speed);
  assert.ok(expected>1);assert.ok(marchItinerary(s,home,route,reference).days>expected);
  const row=assignmentCandidates(s,{kind:'scout-target',city:home,officer:officer.unit.id}).find(r=>r.id===target);assert.equal(row.days,expected);
  assert.equal(dispatchScout(s,home,officer.unit.id,target),null);let elapsed=0;
  while(scoutAssignment(s,officer.unit.id)&&elapsed<100){advanceScouting(s);elapsed++;if(scoutAssignment(s,officer.unit.id))s.campaign.day++;}
  assert.equal(elapsed,expected,`${target} arrival must match the route preview`);
 }
});

function armySightFixture(faction){
 const s=newCampaign(203,'guandu-200'),home=s.cities.find(c=>{const units=c.units.filter(u=>!u.cityGuard).slice(0,10);return c.owner===faction&&units.some(u=>u.intellect>=75)&&units.some(u=>u.intellect<66);});
 const target=s.cities.find(c=>c.owner!==faction&&c.owner!=='neutral'&&c.units.some(u=>!u.cityGuard)&&!cityVisible(s,c.id,faction)&&s.roads.some(e=>e.includes(c.id)&&Math.hypot(mapNode(s,e.find(id=>id!==c.id)).x-c.x,mapNode(s,e.find(id=>id!==c.id)).y-c.y)>40));
 const from=mapNode(s,s.roads.find(e=>e.includes(target.id)&&Math.hypot(mapNode(s,e.find(id=>id!==target.id)).x-target.x,mapNode(s,e.find(id=>id!==target.id)).y-target.y)>40).find(id=>id!==target.id));
 const own=fieldFromCity(s,home.id),enemy=fieldFromCity(s,target.id),length=roadDistance(s,from.id,target.id),distance=Math.hypot(from.x-target.x,from.y-target.y);
 own.leader=[...own.units].sort((a,b)=>a.intellect-b.intellect)[0].id;own.advisor=[...own.units].sort((a,b)=>b.intellect-a.intellect)[0].id;
 own.location=from.id;own.route=[target.id];own.target=target.id;own.travel={from:from.id,to:target.id,road:'main',progress:length*(1-8/distance)};
 return {s,own,enemy,target,from,length,distance};
}

test('同一批军情查询分别核对每个势力的视野，离开查询后阵容和命令重新取值',()=>{
 const {s,enemy,target}=armySightFixture('cao');
 const observers=Object.keys(s.campaign.vision.factions).filter(f=>f!==enemy.faction&&f!=='cao'&&!armyVisible(s,enemy,f));
 assert.ok(observers.length>=2);
 const [scout,hidden]=observers,record=s.campaign.vision.factions[scout];
 record.scouted.push({x:target.x,y:target.y,location:target.id,travel:null,expiresDay:s.campaign.day+1});
 const find=f=>observedArmies(s,f).find(a=>a.id===enemy.id);
 const initial=enemy.units[0].troops;
 withIntelligenceQueries(s,()=>{
  for(const f of ['cao',scout]){
   const seen=find(f);assert.equal(seen.units[0].troops,initial);assert.equal(seen.target,null);assert.deepEqual(seen.route,[]);
  }
  assert.equal(find(hidden),undefined);assert.equal(find(enemy.faction),enemy);
 });
 record.scouted=[];enemy.units[0].troops--;
 withIntelligenceQueries(s,()=>{
  assert.equal(find(scout),undefined);assert.equal(find(hidden),undefined);
  assert.equal(find('cao').units[0].troops,initial-1);
 });
});

test('army sight uses the higher actual leader/advisor intellect, follows appointments and shares map/detail rules',()=>{
 const {s,own}=armySightFixture('cao');
 own.leader=own.units[0].id;own.advisor=own.units[1].id;own.units[0].intellect=40;own.units[1].intellect=100;
 assert.equal(armyVisionRadius(own),28);
 own.advisor=own.leader;assert.equal(armyVisionRadius(own),20.8,'another high-intellect officer does not contribute without the appointment');
 own.leader=own.units[1].id;assert.equal(armyVisionRadius(own),28,'the leader can supply the higher intellect');
 own.advisor=own.leader;assert.equal(armyVisionRadius(own),28,'holding both posts does not add their intellects');
 own.advisor=null;assert.equal(armyVisionRadius(own),28);
 own.leader=own.units[0].id;own.units[0].intellect=0;assert.equal(armyVisionRadius(own),16);
 own.advisor=own.units[1].id;updateVision(s);
 const before=serializeCampaign(s),source=visionSources(s).find(v=>v.object?.id===own.id);
 assert.equal(source.radius,28);assert.deepEqual({x:source.x,y:source.y},visionPosition(s,own));assert.match(fogMarkup(s),/r="28"/);
 assert.match(armyHoverMarkup(s,own),/视野半径<\/th><td>28/);
 assert.match(armyDetailSections(own).find(x=>x.id==='command').html,/视野半径<\/dt><dd>28/);
 assert.match(armyDetailSections(own).find(x=>x.id==='command').html,/探城半径<\/dt><dd>10/);
 assert.match(strategicView(s,{army:own.id,strategyTab:'army'}),/视野半径 28/);
 assert.equal(serializeCampaign(s),before,'viewing sight cannot change or roll state');
 own.disbanded=true;assert.ok(!visionSources(s).some(v=>v.object?.id===own.id));own.disbanded=false;
 own.units.forEach(u=>u.troops=0);assert.ok(!visionSources(s).some(v=>v.object?.id===own.id),'an empty army is not a sight source');
});

test('field sight detects an approaching column before exposing a garrison at the same distance',()=>{
 for(const faction of ['cao','yuan']){
  const {s,own,enemy,target,length,distance}=armySightFixture(faction);
  own.travel.progress=length*(1-16/distance);
  const source=visionSources(s,faction).find(v=>v.object===own);
  assert.ok(sourceContains(source,{x:target.x,y:target.y}));
  assert.equal(cityVisible(s,target.id,faction),false);
  assert.equal(armyVisible(s,enemy,faction),false);
  updateVision(s);
  assert.equal(cityIntelligence(s,target.id,faction).day,null);
  assert.equal(intelligenceWorld(s,faction).cities.find(c=>c.id===target.id).grain,null);
  Object.assign(enemy,{location:own.travel.from,travel:{...own.travel}});
  assert.equal(armyVisible(s,enemy,faction),true);
  assert.equal(cityVisible(s,target.id,faction),false);
 }
 const city={x:0,y:0,radius:26,kind:'city'},other={id:'other',kind:'city',x:20,y:0};
 assert.equal(sourceContains(city,{x:20,y:0}),true);
 assert.equal(sourceContains(city,other),false);
 assert.equal(sourceContains({...city,kind:'watchtower',radius:32},other),true);
});

test('scouts see farther than a fixed trail and a saved longer observation expires on its original date',()=>{
 const s=newCampaign(203,'coalition-190','cao');
 assert.equal(dispatchScout(s,'chenliu','person-447','xuchang'),null);
 advanceScouting(s);
 const sources=visionSources(s).filter(v=>v.kind==='scout'),active=sources.find(v=>!v.id),fixed=sources.find(v=>v.id);
 assert.equal(active.radius,16);
 assert.equal(fixed.radius,10);
 assert.ok(sourceContains(active,{x:active.x+14,y:active.y}));
 assert.ok(!sourceContains(fixed,{x:fixed.x+14,y:fixed.y}));
 const spot=s.campaign.vision.factions.cao.scouted[0];
 spot.expiresDay=spot.seenDay+100;
 const restored=validateCampaign(JSON.parse(serializeCampaign(s)));
 assert.equal(recallScout(restored,'person-447'),null);
 const hasSpot=()=>visionSources(restored).some(v=>v.kind==='scout'&&v.id===spot.id);
 restored.campaign.day=spot.expiresDay-1;assert.ok(hasSpot());
 restored.campaign.day++;assert.ok(!hasSpot());
});

test('real moving armies continuously observe nearby enemies and cities for players and AI, retaining dated intel after separation',()=>{
 for(const faction of ['cao','yuan']){
  const {s,own,enemy,target,length,distance}=armySightFixture(faction);
  s.campaign.phase='executing';
  const advisor=own.advisor,radius=armyVisionRadius(own);own.advisor=null;
  assert.ok(armyVisionRadius(own)<24);assert.ok(!armyVisible(s,enemy,faction));
  own.advisor=advisor;updateVision(s);
  assert.ok(armyVisible(s,enemy,faction));assert.ok(cityVisible(s,target.id,faction));assert.ok(directPointVisible(s,target,faction));
  assert.equal(s.campaign.scouting.tasks.length,0);assert.equal(s.campaign.vision.factions[faction].scouted.length,0,'direct army sight has no randomized lifetime');
  enemy.target='secret-target';enemy.route=['secret-route'];
  for(const day of [2,3]){
   finishDomesticDay(s);s.campaign.day=day;enemy.units[0].troops-=100;target.grain-=77;syncResourceTotals(s);updateVision(s);
   const observed=intelligenceWorld(s,faction).armies.find(a=>a.id===enemy.id),record=armyIntelligence(s,enemy.id,faction);
   assert.equal(observed.units[0].troops,enemy.units[0].troops);assert.equal(observed.target,null);assert.deepEqual(observed.route,[]);
   assert.equal(record.day,day);assert.equal(cityIntelligence(s,target.id,faction).data.grain,target.grain);
  }
  enemy.target=null;enemy.route=[];
  const saved=serializeCampaign(s),resumed=validateCampaign(JSON.parse(saved));assert.equal(serializeCampaign(resumed),saved);
  assert.equal(armyVisionRadius(resumed.armies.find(a=>a.id===own.id)),radius);assert.ok(armyVisible(resumed,resumed.armies.find(a=>a.id===enemy.id),faction));
  for(const state of [s,resumed]){
   finishDomesticDay(state);state.campaign.day=4;const column=state.armies.find(a=>a.id===own.id),opponent=state.armies.find(a=>a.id===enemy.id),city=state.cities.find(c=>c.id===target.id);
   column.travel.progress=length*(1-38/distance);opponent.units[0].troops-=200;city.grain-=99;syncResourceTotals(state);updateVision(state);
   assert.ok(!armyVisible(state,opponent,faction));assert.ok(!cityVisible(state,city.id,faction));assert.ok(!intelligenceWorld(state,faction).armies.some(a=>a.id===opponent.id));
   assert.equal(armyIntelligence(state,opponent.id,faction).day,3);assert.equal(armyIntelligence(state,opponent.id,faction).data.units[0].troops,opponent.units[0].troops+200);
   assert.equal(cityIntelligence(state,city.id,faction).day,3);assert.equal(cityIntelligence(state,city.id,faction).data.grain,city.grain+99);
  }
  assert.equal(serializeCampaign(s),serializeCampaign(resumed));
  validateCampaign(JSON.parse(serializeCampaign(s)));
 }
});

test('national geography is explored while enemy city contents, armies and rosters obey visibility',()=>{
 const s=newCampaign(203,'guandu-200'),c=s.cities.find(c=>c.owner!=='cao'&&c.units.length&&!cityVisible(s,c.id));assert.ok(c);
 const enemy=fieldFromCity(s,c.id);s.campaign.domestic.orders.push({faction:c.owner,kind:'march',target:'secret-target',officerIds:[enemy.leader]});
 const before=serializeCampaign(s),view=intelligenceWorld(s);
 assert.equal(s.campaign.vision.explored,'national');assert.equal(view.cities.length,s.cities.length);assert.equal(view.cities.find(x=>x.id===c.id).owner,c.owner);assert.equal(view.cities.find(x=>x.id===c.id).grain,null);
 assert.ok(!campaignInfoIndex(s).army.some(a=>a.id===enemy.id));assert.ok(!campaignInfoIndex(s).officer.some(r=>r.unit.id===enemy.leader));assert.ok(!armyMapMarkers(s,{}).includes(`data-campaign-army="${enemy.id}"`));
 assert.ok(!view.campaign.domestic.orders.some(q=>q.target==='secret-target'));
 const map=nationalArtMap(s,{city:'xuchang'},null);assert.ok(map.includes(`data-city="${c.id}"`));assert.ok(map.includes('world-fog-mask'));assert.ok(!map.includes('radar-fog-mask'));assert.ok(!map.includes(`data-campaign-army="${enemy.id}"`));
 assert.ok(map.includes('city-location-model'),'unscouted cities retain a neutral town appearance');
 assert.doesNotMatch(map,/<text\b[^>]*>[^<]*未侦察[^<]*<\/text>/,'fog shading conveys the unseen state without an extra city subtitle');
 assert.match(campaignInfoMarkup(s,{type:'city',id:c.id}).body,/尚未侦察/);assert.match(cityHoverMarkup(s,c),/未确认/);assert.equal(serializeCampaign(s),before);
});

test('responsible officer stays working in the city while a simulated scout travels and reveals immediately',()=>{
 const s=quietGame(),{city,officer}=scout(s),target=s.cities.find(c=>c.owner!=='cao'&&!cityVisible(s,c.id)&&scoutRoute(s,city.id,c.id));assert.ok(target);
 const troops=officer.unit.troops;assert.equal(dispatchScout(s,city.id,officer.unit.id,target.id),null);const task=scoutAssignment(s,officer.unit.id);
 assert.equal(officer.unit.mission,undefined);assert.equal(residentOfficer(s,officer.unit.id).location,city.id);assert.equal(officer.unit.troops,troops);assert.equal(officerActivities(s).get(officer.unit.id).action,'负责侦察');assert.equal(officerActivities(s).get(officer.unit.id).siteId,city.id);
 assert.ok(!cityStaffStatus(s,city).idle.some(o=>o.unit.id===officer.unit.id));assert.match(assignDomestic(s,city.id,'technology',officer.unit.id),/负责侦察/);
 assert.match(dispatchScout(s,city.id,officer.unit.id,target.id),/正在负责侦察/);
 let days=0;while(scoutAssignment(s,officer.unit.id)&&days++<task.plannedDays)nextDay(s);assert.equal(days,task.plannedDays);assert.equal(task.location,target.id);assert.ok(cityVisible(s,target.id));
 assert.equal(cityIntelligence(s,target.id).data.grain,target.grain);assert.ok(task.contacts.some(c=>c.id===target.id&&c.report));assert.equal(residentOfficer(s,officer.unit.id).location,city.id);
 const before=serializeCampaign(s);scoutingMarkup(s);campaignInfoDetail(s,'city',target.id);assert.equal(serializeCampaign(s),before,'browsing cannot reroll or prolong illumination');
 const resumed=validateCampaign(JSON.parse(before));nextDay(s);nextDay(resumed);assert.equal(serializeCampaign(s),serializeCampaign(resumed));
 const expires=Math.max(...s.campaign.vision.factions.cao.scouted.filter(v=>Math.hypot(v.x-target.x,v.y-target.y)<1e-6).map(v=>v.expiresDay));
 assert.equal(scoutAssignment(s,officer.unit.id),undefined);assert.equal(officer.unit.scouting,undefined);assert.equal(residentOfficer(s,officer.unit.id).location,city.id);assert.ok(cityVisible(s,target.id),'illuminated areas persist after automatic completion');
 while(s.campaign.day<expires)nextDay(s);assert.ok(!cityVisible(s,target.id));const old=cityIntelligence(s,target.id).data.grain;target.grain=Math.max(0,old-1234);updateVision(s);assert.equal(cityIntelligence(s,target.id).data.grain,old);validateCampaign(JSON.parse(serializeCampaign(s)));
});

test('intellect controls randomized illumination duration, without an intelligence acquisition wait',()=>{
 assert.deepEqual(scoutingDurationRange(0),{min:20,max:40});assert.deepEqual(scoutingDurationRange(31),{min:30,max:50});assert.deepEqual(scoutingDurationRange(80),{min:40,max:60});assert.deepEqual(scoutingDurationRange(100),{min:50,max:70});
 const base=quietGame(),{city,officer}=scout(base),target=scoutTargets(base,city.id).find(c=>c.units&&c.owner!=='cao'),durations=[];
 for(const intellect of [0,100]){const s=JSON.parse(serializeCampaign(base)),u=residentOfficer(s,officer.unit.id).unit;u.intellect=intellect;assert.equal(dispatchScout(s,city.id,u.id,target.id),null);
  assert.equal(s.campaign.vision.factions.cao.scouted.length,0);advanceScouting(s);
  const spots=s.campaign.vision.factions.cao.scouted;assert.ok(spots.length);durations.push(spots[0].expiresDay-spots[0].seenDay);assert.ok(durations.at(-1)>=scoutingDurationRange(intellect).min&&durations.at(-1)<=scoutingDurationRange(intellect).max);
  const before=serializeCampaign(s);scoutingMarkup(s);updateVision(s);assert.equal(serializeCampaign(s),before);
 }
 assert.ok(durations[1]>durations[0]);
});

test('custom scouting routes persist, use real scout speed, and retain sight through a ten-day turn',()=>{
 const s=newCampaign(203,'guandu-200'),city=s.cities.find(c=>c.id==='xuchang'),officer=scoutCandidates(s,city.id)[0],target='chenliu',via='junction:atlas-qiao:xuchang',route=scoutRoute(s,city.id,target,[via]);
 assert.ok(route.includes(via));const before=serializeCampaign(s);
 assert.ok(dispatchScout(s,city.id,officer.unit.id,target,{route:[target]}));assert.equal(serializeCampaign(s),before);
 const markup=scoutingMarkup(s,{city:city.id,officer:officer.unit.id,target,route});const cost=route.reduce((n,id,i)=>n+roadCost(s,i?route[i-1]:city.id,id),0);
 const speed=MOVEMENT_RULES.scouting.speed;
 assert.match(markup,new RegExp('预计用时[^]*?<span class="scout-route">'+Math.ceil(cost/speed)+' 天'));
 assert.equal(dispatchScout(s,city.id,officer.unit.id,target,{route}),null);assert.deepEqual(scoutAssignment(s,officer.unit.id).route,route);
 const saved=serializeCampaign(s),resumed=validateCampaign(JSON.parse(saved));assert.deepEqual(scoutAssignment(resumed,officer.unit.id).route,route);
 const step=state=>{state.campaign.phase='executing';advanceScouting(state);state.campaign.day++;updateVision(state);};
 step(s);step(resumed);assert.equal(serializeCampaign(s),serializeCampaign(resumed));
 const task=scoutAssignment(s,officer.unit.id),spot={...s.campaign.vision.factions.cao.scouted[0]};
 let remaining=speed,location=city.id;for(const to of route){const leg=roadCost(s,location,to);if(remaining<leg)break;remaining-=leg;location=to;}
 assert.equal(task.location,location);assert.equal(scoutAssignment(s,officer.unit.id)?.phase,location===target?undefined:'outbound');
 assert.equal(task.progress,location===target?0:remaining,'daily points carry across real road nodes');
 for(const state of [s,resumed]){
  const beforeRecall=serializeCampaign(state);
  assert.match(recallScout(state,officer.unit.id),/旬初/);
  assert.equal(serializeCampaign(state),beforeRecall);
 }
 for(let i=1;i<task.plannedDays;i++){step(s);step(resumed);}
 assert.equal(scoutAssignment(s,officer.unit.id),undefined,'the scout has arrived and released its officer');
 assert.equal(serializeCampaign(s),serializeCampaign(resumed));assert.ok(s.campaign.vision.factions.cao.scouted.some(v=>v.id===spot.id),'the first ward survives after the entire route finishes');
});

test('scouting a port road endpoint clamps floating point progress and retains a valid, deterministic save',()=>{
 const s=newCampaign(2027,'all-heroes-251'),faction='force-41',home='town-11',target='atlas-zhongli';
 assert.ok(scoutCandidates(s,home,faction).some(o=>o.unit.id==='person-613'));
 assert.equal(dispatchScout(s,home,'person-613',target,{faction}),null);
 const advance=state=>{advanceScouting(state);finishDomesticDay(state);state.campaign.day++;state.turn=Math.floor((state.campaign.day-1)/10)+1;state.campaign.phase='executing';};
 const t=scoutAssignment(s,'person-613');for(let i=0;i<t.plannedDays&&scoutAssignment(s,'person-613');i++)advance(s);
 assert.equal(scoutAssignment(s,'person-613'),undefined);assert.equal(t.location,target);
 const from='atlas-huai-port',endpoint=scoutVisionProxy(s,{location:from,route:[target],progress:roadCost(s,from,target)+1e-8});
 assert.equal(endpoint.travel.progress,roadDistance(s,from,target));
 assert.ok(s.campaign.vision.factions[faction].scouted.every(v=>!v.travel||v.travel.progress<=roadDistance(s,v.travel.from,v.travel.to)));
 const saved=serializeCampaign(s),resumed=validateCampaign(JSON.parse(saved));assert.equal(serializeCampaign(resumed),saved);
 advance(s);advance(resumed);assert.equal(serializeCampaign(s),serializeCampaign(resumed));
});

test('a civilian scouting officer has real employment and persists its employment recovery',()=>{
 const s=newCampaign(203,'guandu-200'),home='town-8',id='person-361',o=scoutCandidates(s,home).find(o=>o.unit.id===id);
 assert.equal(disbandCityUnits(s,home,[id]),null); // This case specifically exercises a civilian after real demobilization.
 assert.equal(o.unit.troops,0);assert.equal(dispatchScout(s,home,id,scoutTargets(s,home)[0].id),null);
 const r=s.campaign.talent.records[id];Object.assign(r,{graceUntilDay:1,idleDays:180,idleTurns:18,workedDays:0});s.campaign.domestic.loyalty[id]=80;
 const resumed=validateCampaign(JSON.parse(serializeCampaign(s)));
 for(let day=1;day<=30;day++)for(const state of [s,resumed]){state.campaign.day=day;state.turn=Math.floor((day-1)/10)+1;finishTalentDay(state,cancelDomestic);}
 assert.equal(r.workedDays,30);assert.equal(r.idleDays,0);assert.equal(r.loyaltyWarning,false);assert.ok(residentOfficer(s,id));assert.ok(scoutAssignment(s,id));
 assert.equal(serializeCampaign(s),serializeCampaign(resumed));
});

test('a prepared city officer can work and encountered armies have usable, dated intelligence reports',()=>{
 const s=newCampaign(203,'guandu-200'),city=s.cities.find(c=>c.owner==='cao'&&scoutCandidates(s,c.id).some(o=>o.unit.troops>0)&&scoutTargets(s,c.id).some(n=>n.units?.length&&n.owner!=='cao'&&!cityVisible(s,n.id))),officer=scoutCandidates(s,city.id).find(o=>o.unit.troops>0),target=scoutTargets(s,city.id).find(c=>c.units?.length&&c.owner!=='cao'&&!cityVisible(s,c.id)),enemy=fieldFromCity(s,target.id,{ids:target.units.filter(u=>!u.cityGuard&&u.id!==target.governor).slice(0,1).map(u=>u.id)});
 assert.equal(dispatchScout(s,city.id,officer.unit.id,target.id),null);const t=scoutAssignment(s,officer.unit.id);enemy.location=city.id;enemy.route=[];enemy.target=null;enemy.travel=null;advanceScouting(s);
 assert.equal(residentOfficer(s,officer.unit.id).location,city.id);assert.ok(officer.unit.troops>0);assert.ok(campaignInfoIndex(s).army.some(a=>a.id===enemy.id));const contact=t.contacts.find(c=>c.kind==='army'&&c.id===enemy.id);assert.ok(contact);
 const report=scoutingReportMarkup(s,{task:t.id,key:contact.key});assert.match(report.body,/所属部队/);assert.match(report.body,/兵力/);assert.equal(contact.report.data.target,null);assert.deepEqual(contact.report.data.route,[]);assert.equal(contact.report.day,s.campaign.day);validateCampaign(JSON.parse(serializeCampaign(s)));
});

test('AI threats ignore hidden armies and secret orders but respond to observed approaching forces',()=>{
 const s=newCampaign(203,'guandu-200'),c=s.cities.find(c=>c.owner==='yuan'),enemyCity=s.cities.find(x=>x.owner==='cao'&&x.units.length&&!cityVisible(s,x.id,'yuan')),enemy=fieldFromCity(s,enemyCity.id,{target:c.id});
 assert.equal(observeStrategicThreat(s,c).power,0);enemy.location=c.id;enemy.travel=null;enemy.route=[];updateVision(s);
 assert.ok(observeStrategicThreat(s,c).nearby===0);enemy.travel={from:c.id,to:s.roads.find(([a,b])=>a===c.id||b===c.id).find(id=>id!==c.id),progress:0};
 // A known position alone does not reveal an order aimed at a distant city.
 assert.equal(observeStrategicThreat(s,c).power,0);enemy.travel={from:enemy.travel.to,to:c.id,progress:0};enemy.location=enemy.travel.from;
 enemy.travel.progress=roadDistance(s,enemy.travel.from,enemy.travel.to)-.01;updateVision(s);assert.ok(observeStrategicThreat(s,c).power>0);
});

test('foreign battle observations do not disclose unseen history or later outcomes',()=>{
 const s=newCampaign(203,'guandu-200'),home=s.cities.find(c=>c.owner==='cao');
 const r={id:'fog-battle',name:'观察战役',startedDay:1,settled:false,point:{x:home.x,y:home.y},battle:{tick:3,logs:[{text:'侦察前的秘密战况'}],sides:[{faction:'yuan',units:[]},{faction:'wu',units:[]}]},templates:{},snapshots:[{day:1,tick:0,data:{secret:true}}],report:null};
 r.replay={version:1,frames:[{tick:0,units:[['unseen-history']]}]};
 r.battle.sides[0].units.push({id:'shao',name:'袁绍',hp:1200});
 s.campaign.battles.push(r);updateVision(s);const before=serializeCampaign(s),observed=intelligenceWorld(s).campaign.battles.find(b=>b.id===r.id);
 assert.equal(observed.replay,undefined,'foreign observations must not reveal prior recorded frames');
 const snapshot=readDailySnapshot(observed,s.campaign.day);
 assert.deepEqual(snapshot.sides,observed.battle.sides);snapshot.sides[0].units[0].hp=0;
 assert.equal(r.battle.sides[0].units[0].hp,1200);
 assert.equal(observed.snapshots.length,1);assert.equal(observed.snapshots[0].data.secret,undefined);assert.deepEqual(observed.battle.logs,[]);assert.equal(serializeCampaign(s),before);
 assert.ok(!s.campaign.vision.factions.cao.battles.includes(r.id));
 r.point={x:2000,y:2000};r.settled=true;r.report={reason:'击溃',winner:0,growth:[],stats:[]};
 s.campaign.battles=[];s.campaign.archive.push({id:r.id,name:r.name,startedDay:1,endedDay:1,reason:'击溃',winner:'yuan'});updateVision(s);
 assert.ok(!intelligenceWorld(s).campaign.archive.some(b=>b.id===r.id),'an unseen outcome is not published merely because the battle was once visible');
 s.campaign.archive=[];r.point={x:home.x,y:home.y};s.campaign.battles=[r];updateVision(s);
 s.campaign.battles=[];s.campaign.archive.push({id:r.id,name:r.name,startedDay:1,endedDay:1,reason:'击溃',winner:'yuan'});updateVision(s);
 assert.ok(intelligenceWorld(s).campaign.archive.some(b=>b.id===r.id),'an observed completed battle retains its summary');
});

test('save validation rejects missing work, future sight expiry and invalid scout routes',()=>{
 const s=quietGame(),{city,officer}=scout(s),target=scoutTargets(s,city.id).find(c=>c.units&&c.owner!=='cao');dispatchScout(s,city.id,officer.unit.id,target.id);
 const missing=JSON.parse(serializeCampaign(s));delete missing.campaign.scouting;assert.throws(()=>validateCampaign(missing),/侦察工作/);
 const fog=JSON.parse(serializeCampaign(s));delete fog.campaign.vision;assert.throws(()=>validateCampaign(fog),/迷雾/);
 advanceScouting(s);const future=JSON.parse(serializeCampaign(s));future.campaign.vision.factions.cao.scouted[0].expiresDay=999;assert.throws(()=>validateCampaign(future),/迷雾/);
 const bad=JSON.parse(serializeCampaign(s));bad.campaign.scouting.tasks[0].route=['not-a-node'];assert.throws(()=>validateCampaign(bad),/侦察工作/);
 assert.equal(mapNode(s,target.id).name,target.name);
});


test('scouting selects a home city, then a local officer, and offers only nearby endpoints',()=>{
 const s=quietGame(),{city,officer}=scout(s),targets=scoutTargets(s,city.id),target=targets[0],before=serializeCampaign(s);assert.ok(target);
 const select=(html,id)=>html.match(new RegExp('<(?:select|button)[^>]*id="'+id+'"[^>]*>[\\s\\S]*?</(?:select|button)>'))[0];
 const initial=scoutingMarkup(s);assert.match(select(initial,'scout-officer'),/disabled/);assert.match(select(initial,'scout-target'),/disabled/);assert.doesNotMatch(select(initial,'scout-city'),/\sdisabled(?:\s|>)/);assert.match(select(initial,'scout-city'),/data-selected=""/);
 assert.equal(scoutSelection(s,{officer:officer.unit.id,target:target.id}).route,null,'officer alone cannot select a city or unlock a route');
 const cityOnly=scoutingMarkup(s,{city:city.id,target:target.id});assert.doesNotMatch(select(cityOnly,'scout-officer'),/\sdisabled(?:\s|>)/);assert.match(select(cityOnly,'scout-officer'),/data-selected=""/);assert.match(select(cityOnly,'scout-target'),/disabled/);assert.ok(select(cityOnly,'scout-city').includes(city.name));
 const assigned=scoutingMarkup(s,{city:city.id,officer:officer.unit.id});assert.doesNotMatch(select(assigned,'scout-target'),/disabled/);assert.equal(scoutSelection(s,{city:city.id,officer:officer.unit.id}).city.id,city.id);assert.deepEqual(scoutSelection(s,{city:city.id,officer:officer.unit.id}).targets.map(n=>n.id),targets.map(n=>n.id));
 const other=s.cities.find(c=>c.owner==='cao'&&c.id!==city.id),foreignOfficer=scoutCandidates(s,other.id)[0];assert.ok(foreignOfficer);
 assert.match(dispatchScout(s,city.id,foreignOfficer.unit.id,target.id),/本城/);assert.ok(!select(cityOnly,'scout-officer').includes('value="'+foreignOfficer.unit.id+'"'));
 for(const cityId of [city.id,s.cities.find(c=>c.owner!=='cao').id,'missing']){
  const wrong=scoutSelection(s,{city:cityId,officer:foreignOfficer.unit.id,target:target.id});assert.equal(wrong.officer,undefined);assert.equal(wrong.route,null);
 }
 const ready=scoutingMarkup(s,{city:city.id,officer:officer.unit.id,target:target.id});assert.doesNotMatch(ready.match(/<button[^>]*data-action="scout-dispatch"[^>]*>/)[0],/disabled/);
 assert.equal(serializeCampaign(s),before,'selection and route previews cannot change the game');
});

test('scouts can stop at neighboring cities but cannot cross them or follow a distant port chain',()=>{
 const s=quietGame(),{city,officer}=scout(s),neighbor=s.cities.find(c=>c.id!==city.id),far=s.cities.find(c=>c.id!==city.id&&c!==neighbor);
 const node=(id,x)=>({id,name:id,kind:'port',x,y:0});s.junctions=[node('local',1),node('beyond-city',3),node('near-port',2),node('far-port',4)];
 s.roads=[[city.id,'local'],['local',neighbor.id],[neighbor.id,'beyond-city'],['beyond-city',far.id]];
 s.roadSegments=Object.fromEntries(s.roads.map(([a,b])=>[[a,b].sort().join(':'),{distance:10}]));
 const targets=scoutTargets(s,city.id).map(n=>n.id);assert.ok(targets.includes(neighbor.id));assert.ok(targets.includes('local'));assert.ok(!targets.includes('beyond-city'));assert.ok(!targets.includes('far-port'));assert.ok(!targets.includes(far.id));
 assert.deepEqual(scoutRoute(s,city.id,neighbor.id),['local',neighbor.id]);assert.equal(scoutRoute(s,city.id,far.id),null);
 const before=serializeCampaign(s);assert.match(dispatchScout(s,city.id,officer.unit.id,far.id),/周边/);assert.equal(serializeCampaign(s),before,'illegal dispatch cannot consume the worker or random sight duration');
 const national=newCampaign(203,'guandu-200'),distantPort=national.junctions.find(n=>n.name==='安平港');assert.ok(distantPort);assert.equal(scoutRoute(national,'chenliu',distantPort.id),null);assert.ok(!scoutTargets(national,'chenliu').some(n=>n.id===distantPort.id));
});

test('saved scouts cannot bypass nearby limits or pass through a city on their remaining route',()=>{
 const s=quietGame(),{city,officer}=scout(s),target=scoutTargets(s,city.id).find(n=>n.units&&n.owner!=='cao');assert.equal(dispatchScout(s,city.id,officer.unit.id,target.id),null);
 const far=s.cities.find(c=>c.id!==city.id&&!scoutRoute(s,city.id,c.id));assert.ok(far);
 const bad=JSON.parse(serializeCampaign(s)),t=bad.campaign.scouting.tasks[0];t.targetCity=far.id;t.location=far.id;t.route=[];t.phase='watch';assert.throws(()=>validateCampaign(bad),/侦察工作/);
 const across=JSON.parse(serializeCampaign(s)),job=across.campaign.scouting.tasks[0];job.location=target.id;job.route=[city.id,...job.route];assert.throws(()=>validateCampaign(across),/侦察工作/);
});
