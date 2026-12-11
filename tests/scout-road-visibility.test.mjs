import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,armyPosition,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {advanceScouting,dispatchScout,recallScout,scoutAssignment,scoutCandidates} from '../scouting.mjs';
import {scoutVisionProxy,scoutingPosition} from '../scouting-state.mjs';
import {mapNode} from '../map-node-data.mjs';
import {roadDistance,roadCost} from '../road-metrics.mjs';
import {armyMapMarkers} from '../strategic-army-markers.mjs';
import {armyVisible,cityVisible,cityIntelligence,intelligenceWorld,updateVision,visionSources} from '../strategic-vision.mjs';
import {fieldFromCity} from './helpers/field-campaign.mjs';

const faction='force-2',other='gongsungong',officer='person-557',home='town-31',port='town-75',wuchang='atlas-wuchang',lujiang='town-26',chaisang='town-27';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

function scoutOnLastLeg(player,progress){
  const s=newCampaign(82341,'hanzhong-219',player);
  const city=mapNode(s,home),before=city.gold;
  assert.equal(dispatchScout(s,home,officer,wuchang,{faction}),null);
  const task=scoutAssignment(s,officer);
  assert.deepEqual(task.route,['town-81',port,wuchang]);
  assert.equal(before-city.gold,130);
  // Start this mechanism check on the final leg of the paid, legal route.
  Object.assign(task,{location:port,route:[wuchang],progress});
  return {s,task};
}

function assertPosition(actual,expected){
  assert.ok(actual&&distance(actual,expected)<1e-7,`expected (${expected.x}, ${expected.y}), got (${actual?.x}, ${actual?.y})`);
}

for(const player of [faction,other])test(`Lujiang lies inside the scout's bend and remains faction-scoped (player ${player})`,()=>{
  const {s,task}=scoutOnLastLeg(player,18);
  const city=mapNode(s,lujiang),first=armyPosition(s,scoutVisionProxy(s,task));
  assert.equal(distance(first,city).toFixed(2),'33.08');
  const fraction=task.progress/roadCost(s,port,wuchang);
  assertPosition(scoutingPosition(s,{location:wuchang,route:[port],progress:roadCost(s,wuchang,port)*(1-fraction)}),first);
  assert.equal(cityVisible(s,lujiang,faction),false);
  advanceScouting(s);

  const end=armyPosition(s,scoutVisionProxy(s,task)),sources=visionSources(s,faction);
  assert.equal(distance(end,city).toFixed(2),'30.63');
  assertPosition(scoutingPosition(s,task),end);
  assertPosition(sources.find(v=>v.kind==='scout'&&!v.id),end);
  const marker=armyMapMarkers(intelligenceWorld(s,faction),{}).match(new RegExp(`data-scout-task="${task.id}"[^>]*?data-x="([^"]+)" data-y="([^"]+)"`));
  assert.ok(marker);
  assertPosition({x:Number(marker[1]),y:Number(marker[2])},end);
  assert.equal(task.contacts.find(c=>c.kind==='city'&&c.id===lujiang)?.report.day,task.lastDay);
  assert.equal(cityIntelligence(s,lujiang,faction).visible,true);
  assert.equal(intelligenceWorld(s,faction).cities.find(c=>c.id===lujiang).grain,city.grain);
  assert.equal(cityIntelligence(s,lujiang,other).day,null);
  assert.equal(intelligenceWorld(s,other).cities.find(c=>c.id===lujiang).grain,null);
  assert.ok(!intelligenceWorld(s,other).campaign.scouting.tasks.some(t=>t.id===task.id));

  const wards=s.campaign.vision.factions[faction].scouted;
  assert.equal(wards.length,1);
  assertPosition(wards[0],first);
  const original=structuredClone(wards);
  const saved=serializeCampaign(s),restored=validateCampaign(JSON.parse(saved));
  assert.equal(serializeCampaign(restored),saved);
  for(const state of [s,restored]){
    assert.equal(recallScout(state,officer,{faction}),null);
    assert.equal(cityVisible(state,lujiang,faction),true);
    assert.deepEqual(state.campaign.vision.factions[faction].scouted,original);
    state.campaign.day=original[0].expiresDay;
    updateVision(state);
    assert.equal(cityVisible(state,lujiang,faction),false);
    assert.equal(cityIntelligence(state,lujiang,faction).day,task.lastDay);
  }
});

test('Feng Ji marching from Nanpi to Ji leaves Beiping unseen when only the chord is in range',()=>{
  const s=newCampaign(95591,'warlords-194','yuan');
  const start=mapNode(s,'town-4'),end=mapNode(s,'town-3'),city=mapNode(s,'town-2');
  const {unit}=scoutCandidates(s,start.id).find(o=>o.unit.name==='逢纪');
  const before=start.gold;
  assert.equal(dispatchScout(s,start.id,unit.id,end.id),null);
  assert.equal(before-start.gold,60);
  const task=scoutAssignment(s,unit.id);
  while(s.campaign.day<5){
    advanceScouting(s);
    s.campaign.day++;
    assert.equal(task.contacts.some(c=>c.kind==='city'&&c.id===city.id),false);
    assert.equal(cityVisible(s,city.id),false);
    assert.equal(cityIntelligence(s,city.id).day,null);
  }
  const t=task.progress/roadCost(s,start.id,end.id);
  const chord={x:start.x+(end.x-start.x)*t,y:start.y+(end.y-start.y)*t};
  const source=visionSources(s).find(v=>v.kind==='scout'&&!v.id);
  assert.equal(distance(chord,city).toFixed(2),'35.71');
  assert.equal(distance(armyPosition(s,scoutVisionProxy(s,task)),city).toFixed(2),'37.45');
  assertPosition(source,armyPosition(s,scoutVisionProxy(s,task)));
});

test('loading a pre-fix ward keeps its saved center and original expiry',()=>{
  const {s}=scoutOnLastLeg(faction,18);
  advanceScouting(s);
  const data=JSON.parse(serializeCampaign(s)),[ward]=data.campaign.vision.factions[faction].scouted;
  // The pre-fix calculation put this sample on the straight line between nodes.
  Object.assign(ward,{x:784.1800000000001,y:605.92});
  const original=structuredClone(ward),loaded=validateCampaign(data);
  assert.ok(cityVisible(loaded,lujiang,faction),'the moving scout already sees Lujiang on load');
  assertPosition(visionSources(loaded,faction).find(v=>v.kind==='scout'&&v.id===ward.id),original);
  assert.equal(recallScout(loaded,officer,{faction}),null);
  assert.equal(cityVisible(loaded,lujiang,faction),false);
  assert.deepEqual(loaded.campaign.vision.factions[faction].scouted,[original]);
});

test('moving armies observe and are observed on the same curve in both directions',()=>{
  const s=newCampaign(82341,'hanzhong-219',faction);
  const own=fieldFromCity(s,'town-39',{ids:['person-482']}),enemy=fieldFromCity(s,chaisang);
  const fraction=28/roadCost(s,port,wuchang),length=roadDistance(s,port,wuchang);
  function putOnBend(army,reverse){
    const [from,to]=reverse?[wuchang,port]:[port,wuchang];
    Object.assign(army,{location:from,route:[to],target:to,travel:{from,to,road:'main',progress:length*(reverse?1-fraction:fraction)}});
  }
  for(const reverse of [false,true]){
    putOnBend(own,reverse);
    Object.assign(enemy,{location:lujiang,travel:null});
    const source=visionSources(s,faction).find(v=>v.object?.id===own.id);
    assertPosition(source,{x:777.7734253103747,y:594.0763478807439});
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
