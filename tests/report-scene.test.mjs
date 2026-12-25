import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign} from './helpers/auto-domestic-campaign.mjs';
import {metropolitanMembers} from '../metropolitan-areas.mjs';
import {cityVisible} from '../strategic-vision.mjs';
import {setBuildingLevel} from './building-fixtures.mjs';
import {reportSceneMarkup,reportBuildingView} from '../report-scene.mjs';

const event={category:'domestic',phase:'complete',faction:'cao',cityId:'xuchang',siteId:'xuchang',result:{}};

test('a newly built facility focuses the actual satellite site and leaves the campaign untouched',()=>{
 const s=newCampaign(81,'guandu-200'),city=s.cities.find(c=>c.id===event.cityId);
 const site=metropolitanMembers(s,city).find(n=>n.id!==city.id);
 const reward={kind:'building',buildingKey:'farm',beforeLevel:0,afterLevel:1,siteId:site.id};
 setBuildingLevel(city,'farm',1,site.id);
 const before=serializeCampaign(s),html=reportSceneMarkup(s,{...event,result:{reward}});
 assert.ok(html.includes('data-report-place="'+site.id+'"'));
 assert.match(html,/data-report-building="farm"/);
 assert.match(html,/data-model-building="farm" data-level="1"/);
 assert.equal(serializeCampaign(s),before);
 for(const viewport of [{width:390,height:844},{width:1440,height:900}]){
  const view=reportBuildingView(site,reward,viewport);
  assert.ok(view.width<64&&view.height<64&&view.x<=site.x&&view.x+view.width>=site.x);
 }
 setBuildingLevel(city,'farm',0,site.id);
 assert.doesNotMatch(reportSceneMarkup(s,{...event,result:{reward}}),/data-report-building=/);
});

test('hidden places show public geography only, and reports without a location do not guess one',()=>{
 const s=newCampaign(81,'guandu-200'),hidden=s.cities.find(c=>!cityVisible(s,c.id));
 const node={...event,phase:'event',siteId:hidden.id,result:{opportunity:'mold'}};
 const html=reportSceneMarkup(s,node);
 assert.match(html,/city-location-model/);
 assert.doesNotMatch(html,/data-model-building|data-report-building|data-level/);
 setBuildingLevel(hidden,'granary',3);
 assert.equal(reportSceneMarkup(s,node),html);
 assert.equal(reportSceneMarkup(s,{...event,siteId:null,cityId:null}),'');
 assert.equal(reportSceneMarkup(s,{...event,faction:'yuan'}),'');
});

test('mold, crop disasters and research select their own sites only when present',()=>{
 const s=newCampaign(81,'guandu-200'),city=s.cities.find(c=>c.id===event.cityId);
 for(const [key,result] of [['farm',{opportunity:'disaster'}],['granary',{opportunity:'mold'}],['workshop',{reward:{kind:'technology'}}]]){
  setBuildingLevel(city,key,1);
  assert.ok(reportSceneMarkup(s,{...event,phase:'event',result}).includes('data-report-building="'+key+'"'));
 }
 assert.doesNotMatch(reportSceneMarkup(s,{...event,phase:'event',result:{loss:100}}),/data-report-building=/);
});

test('the battlefield shows the settled terrain and surviving field units, never reserves',()=>{
 const s=newCampaign(81,'guandu-200'),unit={x:2,y:3,status:'active',hp:50,name:'曹操'};
 s.campaign.battles.push({settled:true,id:'test',name:'城外',battle:{terrain:'land',sides:[{faction:'cao',units:[unit,{...unit,name:'后备',status:'reserve'}]},{faction:'yuan',units:[]}]}});
 const html=reportSceneMarkup(s,{...event,category:'battle',result:{battleId:'test'}});
 assert.match(html,/report-field/);
 assert.match(html,/曹操/);
 assert.doesNotMatch(html,/后备|NaN|undefined/);
});
