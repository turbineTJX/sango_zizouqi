import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {beginBuildingWork,buildingWorkQuote,buildingDurability,restoreBuilding} from '../building-durability.mjs';
import {completedWorkDurability} from '../building-condition.mjs';
import {reconcileDomestic} from '../domestic-appointments.mjs';
import {completeBattleBuildingWork} from '../domestic.mjs';
import {setBuildingLevel} from './building-fixtures.mjs';

test('府易手后两级校场已移交，原城的续建成果只记录尚在施工的一级',()=>{
 const s=newCampaign(417,'red-cliffs-208','cao');
 const home=s.cities.find(c=>c.id==='atlas-liucheng'),site=s.cities.find(c=>c.id==='post-atlas-liucheng-town-1');
 const key='drill',id=site.id;
 assert.equal(home.owner,site.owner);
 setBuildingLevel(home,key,2,id);
 const project=beginBuildingWork(home,key,id,buildingWorkQuote(home,key,id,600,10));
 assert.equal(project.startedHp,2000);
 restoreBuilding(home,key,id,654);
 site.owner='gongsunkang';
 reconcileDomestic(s);
 assert.equal(site.drill,2);
 const left=buildingDurability(home,key,id),transferred=buildingDurability(site,key,id);
 assert.equal(left.hp+transferred.hp,2654);
 assert.deepEqual([left.maxHp,transferred.maxHp],[1000,2000]);
 site.owner=home.owner;
 reconcileDomestic(s);
 restoreBuilding(home,key,id,left.maxHp-left.hp);
 completeBattleBuildingWork(s,[home.id]);
 assert.equal(site.drill,2);
 assert.equal(home.drill,1);
 const receipt=state=>state.campaign.activity.nodes.find(n=>n.cityId===home.id&&n.result.reward?.kind==='building').result.reward;
 const reward=receipt(s);
 assert.deepEqual([reward.beforeLevel,reward.afterLevel,reward.beforeHp,reward.afterHp,reward.maxHp],[0,1,0,1000,1000]);
 const saved=serializeCampaign(s);
 assert.equal(serializeCampaign(validateCampaign(JSON.parse(saved))),saved);
 const malformed=JSON.parse(saved);
 receipt(malformed).beforeHp=2000;
 assert.throws(()=>validateCampaign(malformed),/设施成果记录无效/);
});

test('普通加建保留原有等级与城墙地基的耐久，修复保留实际开工耐久',()=>{
 const s=newCampaign(417,'red-cliffs-208','cao'),city=s.cities.find(c=>c.id==='atlas-liucheng');
 for(const [key,damage] of [['walls',0],['drill',0],['farm',150]]){
  setBuildingLevel(city,key,1);
  const record=buildingDurability(city,key);
  record.hp-=damage;
  const beforeHp=record.hp;
  const work=beginBuildingWork(city,key,city.id,buildingWorkQuote(city,key,city.id,600,10));
  restoreBuilding(city,key,city.id,record.maxHp);
  assert.deepEqual(completedWorkDurability(city,work),{mode:damage?'repair':'build',beforeHp,afterHp:record.maxHp,maxHp:record.maxHp});
  city.project=null;
 }
});
