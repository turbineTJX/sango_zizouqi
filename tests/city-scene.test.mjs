import {setBuildingLevel} from './building-fixtures.mjs';
import {fundCities} from './resource-fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,beginExecution,advanceCampaignDay,serializeCampaign,validateCampaign} from './helpers/auto-domestic-campaign.mjs';
import {assignDomestic,cancelDomestic,ACTIONS} from '../domestic.mjs';
import {cityStaffStatus,constructionProjectStatus} from '../domestic-feedback.mjs';
import {beginBuildingWork,buildingWorkQuote,restoreBuilding} from '../building-durability.mjs';
import {citySceneIndex,citySceneState,citySceneMarkup,cityCompactMarkup,cityBuildingInfo} from '../city-scene.mjs';
import {clampMapView,operationMapView,MIN_MAP_SIZE} from '../strategic-map-camera.mjs';
import {nationalArtMap} from '../national-map-view.mjs';
import {canRefreshMapDay} from '../strategic-page.mjs';
import {metropolitanMapGroups,metropolitanProjectBadge} from '../metropolitan-map.mjs';
import {peacefulCities} from './helpers/field-campaign.mjs';
import {cityIntelligence,updateVision,intelligenceWorld} from '../strategic-vision.mjs';

test('one map paint matches independent site reads across fog, remote work and suspended building HP',()=>{
 const s=newCampaign(81,'guandu-200','cao'),c=s.cities.find(x=>x.id==='xuchang'),n=s.junctions[0];
 c.buildings.granary[n.id]={hp:100,maxHp:500};
 c.domestic.buildingSites.farm.push(n.id,n.id);
 c.farm+=2;
 updateVision(s);
 for(const view of [s,intelligenceWorld(s,'cao'),intelligenceWorld(s,'yuan')]){
  const scene=citySceneIndex(view);
  for(const place of [...view.cities,...view.junctions]){
   assert.deepEqual(citySceneState(view,place,scene),citySceneState(view,place,{activities:scene.activities}),place.id);
  }
 }
});

function construction(){
 const s=peacefulCities(newCampaign(81)),c=s.cities.find(c=>c.id==='xuchang');fundCities(s,40000);
 for(const [k,d] of Object.entries(ACTIONS))if(d.direction==='commerce'&&k!=='build_commerce')c.domestic.cooldowns[k]=1000;
 const u=cityStaffStatus(s,c).idle[0].unit;assert.equal(assignDomestic(s,c.id,'commerce',u.id),null);
 return {s,c,u};
}
test('a project changes the metropolis badge without invalidating the whole GPU map',()=>{
 const s=newCampaign(81,'guandu-200','cao'),c=s.cities.find(x=>x.id==='xuchang');
 const before=structuredClone(s);
 s.campaign.phase='executing';
 c.project={key:'farm',mode:'build',siteId:c.id,actionId:null,domestic:true};
 const root={querySelector:()=>true};
 const count=world=>metropolitanMapGroups(world).find(g=>g.center.id===c.id).projects;
 assert.equal(count(s),count(before)+1);
 assert.match(metropolitanProjectBadge(64,count(s)),new RegExp('<title>'+count(s)+'项建设</title>'));
 assert.equal(metropolitanProjectBadge(64,0),'');
 assert.equal(canRefreshMapDay(root,before,s),true);
 const next=structuredClone(s);
 next.campaign.day++;
 next.cities.find(x=>x.id===c.id).project=null;
 assert.equal(count(next),count(before));
 assert.equal(canRefreshMapDay(root,s,next),true);
 assert.equal(canRefreshMapDay({querySelector:()=>null},s,next),false);
 next.campaign.playerFaction='yuan';
 assert.equal(canRefreshMapDay(root,s,next),false);
});
test('a real domestic project appears as construction, completes as an expanded city, and survives saving',()=>{
 const {s,c}=construction(),initial=citySceneState(s,c),exterior=cityCompactMarkup(initial),interior=citySceneMarkup(initial);
 beginExecution(s);const active=citySceneState(s,c);assert.equal(active.project.key,'commerce');assert.equal(active.levels.commerce,initial.levels.commerce);
 assert.match(citySceneMarkup(active),/city-scaffold/);assert.notEqual(cityCompactMarkup(active),exterior);
 for(let i=0;i<60&&c.commerce===initial.levels.commerce;i++){if(s.campaign.phase==='planning')beginExecution(s);advanceCampaignDay(s);}
 assert.equal(c.commerce,initial.levels.commerce+1);
 const finished=citySceneState(s,c);assert.equal(finished.project,null);assert.notEqual(citySceneMarkup(finished),interior);
 assert.notEqual(cityCompactMarkup(finished),exterior);
 const restored=validateCampaign(JSON.parse(serializeCampaign(s)));assert.deepEqual(citySceneState(restored,restored.cities.find(t=>t.id===c.id)),finished);
});
test('interrupted construction keeps its real progress and never looks completed',()=>{
 const {s,c,u}=construction();beginExecution(s);advanceCampaignDay(s);advanceCampaignDay(s);
 const before=citySceneState(s,c);assert.ok(before.project.progress>0);cancelDomestic(s,u.id);
 const paused=citySceneState(s,c);assert.equal(paused.project.paused,true);assert.equal(paused.project.progress,before.project.progress);assert.equal(paused.levels.commerce,before.levels.commerce);
 assert.match(citySceneMarkup(paused),/is-paused/);assert.match(cityBuildingInfo(paused,'commerce').rows.find(r=>r[0]==='工程')[1],/停工/);
});
test('a retained remote farm distinguishes its own progress and next worker from all durability at the site',()=>{
 const s=newCampaign(7,'red-cliffs-208','sunquan'),origin=s.cities.find(c=>c.id==='atlas-yuzhang'),site=s.cities.find(c=>c.id==='atlas-linchuan');
 const quote=buildingWorkQuote(origin,'farm',site.id,500,10);
 beginBuildingWork(origin,'farm',site.id,quote,{domestic:true,actionId:null});
 restoreBuilding(origin,'farm',site.id,500);
 origin.domestic.suspended={key:'build_farm',cost:500,remaining:5,paused:true};
 const before=JSON.stringify(s),rows=Object.fromEntries(cityBuildingInfo(citySceneState(s,site),'farm').rows);
 assert.match(rows.工程,/停工 · 待农业负责人接续 · 500 \/ 1,000 · 50%/);
 assert.equal(rows.耐久,'1,500 / 2,000');
 assert.equal(rows.建设城市,'豫章');assert.match(rows.续工,/豫章.*农业负责人.*无需再付费/);
 assert.match(rows.工期与费用,/已付 500 金 · 余 5 个工作日/);assert.equal(JSON.stringify(s),before);
 site.owner='cao';updateVision(s);
 assert.match(constructionProjectStatus(s,origin).label,/工地未在己方控制/);
 s.campaign.playerFaction='cao';
 const foreign=constructionProjectStatus(s,origin);assert.equal(foreign.terms,'');assert.equal(foreign.next,'');assert.equal(foreign.label,'在建工程');
});
test('a paid expansion without a domestic appointee starts at zero progress and keeps running',()=>{
 const s=newCampaign(7,'red-cliffs-208','sunquan'),c=s.cities.find(c=>c.id==='atlas-yuzhang');
 beginBuildingWork(c,'farm',c.id,buildingWorkQuote(c,'farm',c.id,500,10));
 const start=constructionProjectStatus(s,c);assert.equal(start.progress,0);assert.equal(start.paused,false);
 restoreBuilding(c,'farm',c.id,300);
 const next=constructionProjectStatus(s,c);assert.equal(next.completed,300);assert.equal(next.required,1000);assert.equal(next.progress,.3);
 assert.match(citySceneMarkup(citySceneState(s,c)),/300\/1,000 · 2级/);
 restoreBuilding(c,'farm',c.id,270);
 const partial=citySceneState(s,c);
 assert.match(Object.fromEntries(cityBuildingInfo(partial,'farm').rows).工程,/570 \/ 1,000 · 57%/);
 assert.match(citySceneMarkup(partial),/57%/);
});
test('all twelve facilities reflect real levels, stocks, gate damage and active income effects without modifying state',()=>{
 const s=newCampaign(1,'guandu-200'),c=s.cities.find(c=>c.id==='xuchang');c.grain=0;setBuildingLevel(c,'walls',c.walls,c.id,{hp:500});setBuildingLevel(c,'commerce',5);setBuildingLevel(c,'farm',4);
 c.domestic.effects=[{key:'gold',power:.2,untilTurn:3},{key:'grain',power:.2,untilTurn:0}];
 const before=JSON.stringify(s),model=citySceneState(s,c),markup=citySceneMarkup(model);
 assert.equal(model.districts.length,12);assert.equal(model.grainFill,0);assert.ok(model.gateCondition<.7);assert.match(markup,/city-gate-crack/);
 assert.equal(model.districts.find(d=>d.key==='commerce').busy,true);assert.equal(model.districts.find(d=>d.key==='farm').busy,false);
 assert.match(cityBuildingInfo(model,'walls').rows.find(r=>r[0]==='耐久')[1],/^500 \/ /);
 assert.equal(JSON.stringify(s),before);
});
test('national camera reaches building scale and retains it on rerender, while every city has a live scene source',()=>{
 const s=newCampaign(1,'guandu-200'),ui={city:'xuchang'},before=JSON.stringify(s);operationMapView(s,ui);
 ui.strategicMapView={x:490,y:315,width:64,height:64};ui.mapCameraManual=true;
 assert.equal(operationMapView(s,ui).view.width,64);assert.equal(clampMapView({x:-5,y:1030,width:1,height:1}).width,MIN_MAP_SIZE);
 const markup=nationalArtMap(s,ui);assert.match(markup,/data-map-detail="interior"/);assert.doesNotMatch(markup,/data-map-view="city"/);
 const models=[...markup.matchAll(/<script type="application\/json" data-city-model>(.*?)<\/script>/g)].map(m=>JSON.parse(m[1])),ids=new Set(models.map(m=>m.id));
 assert.equal((markup.match(/data-city-scene/g)||[]).length,models.length);assert.equal(ids.size,models.length);
 for(const place of [...s.cities.filter(c=>cityIntelligence(s,c.id).data),...s.junctions.filter(n=>['gate','port'].includes(n.kind))])assert.ok(ids.has(place.id),place.id+' has a scene source');
 assert.equal(JSON.stringify(s),before);
});
