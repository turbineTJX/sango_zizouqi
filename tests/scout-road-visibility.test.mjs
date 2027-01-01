import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,armyPosition,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {advanceScouting,dispatchScout,recallScout,scoutAssignment,scoutCandidates,scoutRoute,scoutJourney,scoutTargets} from '../scouting.mjs';
import {finishDomesticDay} from '../domestic.mjs';
import {CAMPAIGN_TIME} from '../combat-rules.mjs';
import {marchItinerary,movementPoints,chosenRoad} from '../strategic-movement.mjs';
import {TRAIT_DESIGNS} from '../data/design/traits.mjs';
import {banditIntelligence} from '../bandit-state.mjs';
import {scoutVisionProxy,scoutingPosition} from '../scouting-state.mjs';
import {mapNode} from '../map-node-data.mjs';
import {roadDistance,roadCost} from '../road-metrics.mjs';
import {armyMapMarkers} from '../strategic-army-markers.mjs';
import {isMainCity} from '../city-classification.mjs';
import {syncResourceTotals} from '../city-resources.mjs';
import {initializeVision,armyVisible,cityVisible,cityIntelligence,intelligenceWorld,updateVision,visionSources} from '../strategic-vision.mjs';
import {fieldFromCity} from './helpers/field-campaign.mjs';

const faction='force-2',other='gongsungong',officer='person-3',home='town-31',port='town-75',wuchang='atlas-wuchang',lujiang='town-26',chaisang='town-27';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

test('city journeys leave a planning phase before arrival, including fast marches and water legs',()=>{
  const s=newCampaign(203,'coalition-190','cao'),turn=CAMPAIGN_TIME.daysPerTurn;
  const column=(type,stat=80)=>({leader:'u',morale:stat,hunger:0,units:[{id:'u',type,leadership:stat,troops:1000,equipment:{ship:'ship'}}]});
  const march=type=>marchItinerary(s,'chenliu',scoutRoute(s,'chenliu','xuchang'),column(type)).days;
  assert.deepEqual(['cavalry','spear','siege'].map(march),[26,32,40]);
  const forced=TRAIT_DESIGNS.forcedMarch.strategic.speed;
  const fast=movementPoints(column('cavalry',100))*forced;
  const fleet=movementPoints({...column('cavalry',100),travel:{terrain:'water'}})*forced;
  for(const [a,b] of s.roads)if(chosenRoad(s,a,b).terrain==='water')assert.ok(roadCost(s,a,b)>fleet*turn);
  for(const city of s.cities.filter(isMainCity))for(const end of scoutTargets(s,city.id).filter(isMainCity)){
    const route=scoutRoute(s,city.id,end.id);
    assert.ok(scoutJourney(s,city.id,route).days>turn);
    assert.ok(marchItinerary(s,city.id,route,fast).days>turn);
  }
});

for(const [via,days,fee,gateDay] of [[[],15,40,null],[['junction:atlas-qiao:xuchang'],23,60,null],[['town-44'],45,120,19]]){
 test(`Chenliu to Xuchang in ${days} days observes only visited sites, including after reload`,()=>{
  let s=newCampaign(203,'coalition-190','cao');
  // 中牟府的常驻视野覆盖虎牢关。让空府中立，单独检验斥候的视野。
  mapNode(s,'post-chenliu-town-44').owner='neutral';
  syncResourceTotals(s);initializeVision(s);
  assert.equal(cityVisible(s,'town-44'),false);
  const target='xuchang',gate='town-44',home='chenliu',route=scoutRoute(s,home,target,via);
  const camp=s.campaign.bandits.camps.find(c=>c.nodeId===gate);
  assert.deepEqual(scoutJourney(s,home,route),{days,gold:fee});
  assert.equal(dispatchScout(s,home,'person-447',target,{route}),null);
  for(let day=1;day<=days;day++){
    const task=scoutAssignment(s,'person-447');
    assert.equal(scoutJourney(s,task.location,task.route,task.progress).days,days-day+1);
    s.campaign.phase='executing';
    advanceScouting(s);
    const contact=id=>task.contacts.find(c=>c.id===id)?.firstDay??null;
    const reachedGate=gateDay!==null&&day>=gateDay;
    assert.equal(contact(gate),reachedGate?gateDay:null);
    assert.equal(cityVisible(s,gate),reachedGate);
    assert.equal(!!banditIntelligence(s,camp.id,'cao'),reachedGate);
    assert.equal(contact(target),day===days?days:null);
    assert.equal(cityIntelligence(s,target).day,day===days?days:null);
    assert.equal(s.campaign.vision.factions.cao.cities[target].data!==null,day===days);
    assert.equal(intelligenceWorld(s).cities.find(c=>c.id===target).grain,day===days?mapNode(s,target).grain:null);
    if(!gateDay){
      const camp=s.campaign.bandits.camps.find(c=>c.nodeId==='junction:chenliu:xuchang');
      assert.equal(contact('junction:chenliu:xuchang'),null,'own post should not trigger a new report');
      assert.equal(contact(camp.id),day>=6?6:null);
    }
    if(day===days)break;
    finishDomesticDay(s);s.campaign.day++;s.turn=Math.ceil(s.campaign.day/10);
    if(day===10){
      s.campaign.phase='planning';
      s=validateCampaign(JSON.parse(serializeCampaign(s)));
      const stopped=structuredClone(s);
      assert.equal(recallScout(stopped,'person-447'),null);
      updateVision(stopped);
      assert.equal(cityIntelligence(stopped,target).day,null);
      assert.equal(cityVisible(stopped,gate),false);
    }
  }
  assert.equal(scoutAssignment(s,'person-447'),undefined);
  updateVision(s);
  assert.equal(cityVisible(s,target),true);
  assert.equal(cityVisible(s,gate),gateDay!==null);
  if(!gateDay)assert.ok(!s.campaign.personnelEvents.some(e=>e.type==='SCOUT_INTEL'&&e.text.includes('虎牢关')));
 });
}

function scoutOnLastLeg(player,progress){
  const s=newCampaign(82341,'hanzhong-219',player);
  const city=mapNode(s,home),before=city.gold;
  assert.equal(dispatchScout(s,home,officer,wuchang,{faction}),null);
  const task=scoutAssignment(s,officer);
  assert.deepEqual(task.route,['post-town-31-town-81','town-81',port,wuchang]);
  assert.deepEqual(scoutJourney(s,home,task.route),{days:36,gold:90});
  assert.equal(before-city.gold,90);
  // Start this mechanism check on the final leg of the paid, legal route.
  // The sample is 40% of the way around the bend. Keep its geometric
  // position when the riverside approach has a different movement cost.
  Object.assign(task,{location:port,route:[wuchang],progress:progress/45*roadCost(s,port,wuchang)});
  return {s,task};
}

function assertPosition(actual,expected){
  assert.ok(actual&&distance(actual,expected)<1e-7,`expected (${expected.x}, ${expected.y}), got (${actual?.x}, ${actual?.y})`);
}

for(const player of [faction,other])test(`passing the bend does not reveal off-route Lujiang (player ${player})`,()=>{
  const {s,task}=scoutOnLastLeg(player,18);
  const city=mapNode(s,lujiang),first=armyPosition(s,scoutVisionProxy(s,task));
  assert.ok(distance(first,city)>16);
  const fraction=task.progress/roadCost(s,port,wuchang);
  assertPosition(scoutingPosition(s,{location:wuchang,route:[port],progress:roadCost(s,wuchang,port)*(1-fraction)}),first);
  assert.equal(cityVisible(s,lujiang,faction),false);
  advanceScouting(s);

  const end=armyPosition(s,scoutVisionProxy(s,task)),sources=visionSources(s,faction);
  assert.ok(distance(end,city)>16);
  assertPosition(scoutingPosition(s,task),end);
  assertPosition(sources.find(v=>v.kind==='scout'&&!v.id),end);
  const marker=armyMapMarkers(intelligenceWorld(s,faction),{}).match(new RegExp(`data-scout-task="${task.id}"[^>]*?data-x="([^"]+)" data-y="([^"]+)"`));
  assert.ok(marker);
  assertPosition({x:Number(marker[1]),y:Number(marker[2])},end);
  assert.ok(!task.contacts.some(c=>c.id===lujiang));
  assert.equal(cityIntelligence(s,lujiang,faction).day,null);
  assert.equal(intelligenceWorld(s,faction).cities.find(c=>c.id===lujiang).grain,null);
  assert.equal(cityIntelligence(s,lujiang,other).day,null);
  assert.equal(intelligenceWorld(s,other).cities.find(c=>c.id===lujiang).grain,null);
  assert.ok(!intelligenceWorld(s,other).campaign.scouting.tasks.some(t=>t.id===task.id));

  const wards=s.campaign.vision.factions[faction].scouted;
  assert.equal(wards.length,2);
  assertPosition(wards[0],first);
  assertPosition(wards[1],end);
  const original=structuredClone(wards);
  const saved=serializeCampaign(s),restored=validateCampaign(JSON.parse(saved));
  assert.equal(serializeCampaign(restored),saved);
  for(const state of [s,restored]){
    assert.equal(recallScout(state,officer,{faction}),null);
    assert.equal(cityVisible(state,lujiang,faction),false);
    assert.deepEqual(state.campaign.vision.factions[faction].scouted,original);
    state.campaign.day=original[0].expiresDay;
    updateVision(state);
    assert.equal(cityVisible(state,lujiang,faction),false);
    assert.equal(cityIntelligence(state,lujiang,faction).day,null);
  }
});

test('Feng Ji follows the bend from Nanpi to Ji without observing Beiping',()=>{
  const s=newCampaign(95591,'warlords-194','yuan');
  const start=mapNode(s,'town-4'),end=mapNode(s,'town-3'),city=mapNode(s,'town-2');
  const {unit}=scoutCandidates(s,start.id).find(o=>o.unit.name==='逢纪');
  const before=start.gold;
  assert.equal(dispatchScout(s,start.id,unit.id,end.id),null);
  assert.equal(before-start.gold,60);
  const task=scoutAssignment(s,unit.id);
  while(s.campaign.day<17){
    advanceScouting(s);
    s.campaign.day++;
    assert.equal(task.contacts.some(c=>c.kind==='city'&&c.id===city.id),false);
    assert.equal(cityVisible(s,city.id),false);
    assert.equal(cityIntelligence(s,city.id).day,null);
  }
  assert.equal(task.location,'post-town-3-town-4');
  const leg=mapNode(s,task.location),t=task.progress/roadCost(s,leg.id,end.id);
  const chord={x:leg.x+(end.x-leg.x)*t,y:leg.y+(end.y-leg.y)*t};
  const source=visionSources(s).find(v=>v.kind==='scout'&&!v.id);
  assert.equal(distance(chord,city).toFixed(2),'35.63');
  assert.equal(distance(armyPosition(s,scoutVisionProxy(s,task)),city).toFixed(2),'35.30');
  assertPosition(source,armyPosition(s,scoutVisionProxy(s,task)));
});

test('loading a pre-fix ward keeps its saved center and original expiry',()=>{
  const {s}=scoutOnLastLeg(faction,18);
  advanceScouting(s);
  const data=JSON.parse(serializeCampaign(s)),[ward]=data.campaign.vision.factions[faction].scouted;
  // The pre-fix calculation put this sample on the straight line between nodes.
  Object.assign(ward,{x:784.1800000000001,y:605.92});
  const original=structuredClone(ward),savedWards=structuredClone(data.campaign.vision.factions[faction].scouted),loaded=validateCampaign(data);
  assert.equal(cityVisible(loaded,lujiang,faction),false);
  assertPosition(visionSources(loaded,faction).find(v=>v.kind==='scout'&&v.id===ward.id),original);
  assert.equal(recallScout(loaded,officer,{faction}),null);
  assert.equal(cityVisible(loaded,lujiang,faction),false);
  assert.deepEqual(loaded.campaign.vision.factions[faction].scouted,savedWards);
});

test('moving armies observe and are observed on the same curve in both directions',()=>{
  const s=newCampaign(82341,'hanzhong-219',faction);
  const own=fieldFromCity(s,'town-39',{ids:['person-163']}),enemy=fieldFromCity(s,chaisang);
  // Controlled contact on the real bend, independent of the nearest town's garrison.
  const bend=scoutingPosition(s,{location:port,route:[wuchang],progress:28});
  Object.assign(mapNode(s,lujiang),{x:bend.x,y:bend.y-8});
  const fraction=28/roadCost(s,port,wuchang),length=roadDistance(s,port,wuchang);
  function putOnBend(army,reverse){
    const [from,to]=reverse?[wuchang,port]:[port,wuchang];
    Object.assign(army,{location:from,route:[to],target:to,travel:{from,to,road:'main',progress:length*(reverse?1-fraction:fraction)}});
  }
  for(const reverse of [false,true]){
    putOnBend(own,reverse);
    Object.assign(enemy,{location:lujiang,travel:null});
    const source=visionSources(s,faction).find(v=>v.object?.id===own.id);
    assertPosition(source,bend);
    assert.equal(cityVisible(s,lujiang,faction),true);
    assert.equal(armyVisible(s,enemy,faction),true);
    own.location=lujiang;own.travel=null;
    putOnBend(enemy,reverse);
    const observed=intelligenceWorld(s,faction).armies.find(a=>a.id===enemy.id);
    assert.ok(observed);
    assert.equal(observed.target,null);
    assert.deepEqual(observed.route,[]);
    enemy.travel.progress=reverse?length:0;
    assert.equal(armyVisible(s,enemy,faction),false);
  }
});
