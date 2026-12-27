import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign,beginExecution,advanceCampaignDay} from '../strategic-campaign.mjs';
import {setDomesticAutoApprove,assignDomestic,cancelDomestic} from '../domestic.mjs';
import {setCityFocus,fillFactionAppointments} from '../faction-affairs.mjs';
import {productiveBuildingLevel} from '../metropolitan-areas.mjs';
import {cityBaseIncome,cityWorkLimit} from '../economy.mjs';
import {writeBattleBuildingDamage,campaignBattleBuildings,beginBuildingWork,buildingWorkQuote} from '../building-durability.mjs';
import {intelligenceWorld} from '../strategic-vision.mjs';
import {cityStaffStatus} from '../domestic-feedback.mjs';
import {finishTalentDay} from '../talent-lifecycle.mjs';
import {officerCommitments,reviewFrontlineMissions} from '../ai-policy/faction-coordination.mjs';
import {applyWarDamage,assignWatches,newWarDamage,productionLoss,restoreCommunity,settleWarDamage,sufferSiegeDay,watchOfficers} from '../war-recovery.mjs';
import {recoveryNotice,recoveryPanel,reliefHint} from '../war-recovery-view.mjs';
import {setBuildingLevel} from './building-fixtures.mjs';
import {damagedCity} from './helpers/war-damage.mjs';

const town=s=>s.cities.find(c=>c.id==='xuchang');
const reload=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
function advance(s,n){
 for(let i=0;i<n;i++){
  if(s.campaign.phase==='planning')assert.equal(beginExecution(s),null);
  advanceCampaignDay(s);
 }
}

test('productive levels follow surviving HP, and full destruction removes one completed level only once',()=>{
 for(const key of ['commerce','farm','barracks']){
  const s=newCampaign(81),c=town(s);
  setBuildingLevel(c,key,3);
  const site=c.buildings[key][c.id],unit=site.maxHp/3;
  site.hp=unit*1.5;assert.equal(productiveBuildingLevel(s,c,key),1.5);
  site.hp=1;assert.equal(productiveBuildingLevel(s,c,key),1/unit);
  const hit=()=>writeBattleBuildingDamage(s,{buildings:[{source:{cityId:c.id,siteId:c.id,key},initialHp:site.hp,hp:0,maxHp:site.maxHp}]});
  assert.equal(hit()[0].levelLost,1);assert.equal(c[key],2);
  assert.equal(site.maxHp,unit*2);assert.equal(productiveBuildingLevel(s,c,key),0);
  assert.deepEqual(hit(),[]);assert.equal(c[key],2);
  site.hp=unit;assert.equal(productiveBuildingLevel(s,c,key),1);
  reload(s);
 }
});
function siegeFixture(){
 const s=newCampaign(81),c=town(s);
 for(const key of ['commerce','farm','barracks'])setBuildingLevel(c,key,2);
 // An already damaged gate distinguishes this battle's losses from old ones.
 const gate={initialHp:9000,hp:9000,maxHp:15000};
 return {s,c,gate,b:{tick:24,siege:{gate},buildings:campaignBattleBuildings(s,c.id,0)}};
}
test('a fought capture damages one exposed site, scales with new damage and keeps the final tactical frame',()=>{
 for(const [duration,hit,key,damage] of [[24,0,'commerce',500],[48,0,'farm',500],[20,1500,'barracks',900],[24,6000,'barracks',2000]]){
  const {s,c,gate,b}=siegeFixture();
  b.tick=duration;gate.hp-=hit;
  const before=structuredClone(b),rows=writeBattleBuildingDamage(s,b,c);
  assert.deepEqual(b,before);assert.equal(rows.length,1);
  assert.equal(rows[0].key,key);assert.equal(rows[0].fallDamage,damage);
  assert.equal(c.buildings[key][c.id].hp,2000-damage);
  assert.equal(c[key],damage===2000?1:2);
  reload(s);
 }
});
test('no extra occupation hit after direct damage, a held city, bloodless takeover or at a remote site',()=>{
 const {s,c,b}=siegeFixture();
 assert.deepEqual(writeBattleBuildingDamage(s,b),[]);
 assert.deepEqual(writeBattleBuildingDamage(s,{...b,tick:0},c),[]);
 const market=b.buildings.find(a=>a.kind==='commerce');
 market.hp-=600;
 const changes=writeBattleBuildingDamage(s,b,c);
 assert.equal(changes.length,1);assert.equal(changes[0].fallDamage,undefined);
 assert.equal(c.buildings.commerce[c.id].hp,1400);
 assert.deepEqual(writeBattleBuildingDamage(s,{...b,buildings:campaignBattleBuildings(s,'guandu',0)},c),[]);
 reload(s);
});
test('repeated captures hit a damaged site first without cancelling its paid expansion',()=>{
 const {s,c,b,gate}=siegeFixture();
 beginBuildingWork(c,'farm',c.id,buildingWorkQuote(c,'farm',c.id,300,30));
 b.buildings=campaignBattleBuildings(s,c.id,0);gate.hp=0;
 const change=writeBattleBuildingDamage(s,b,c)[0];
 assert.equal(change.key,'farm');assert.equal(change.hp,0);assert.equal(change.levelLost,undefined);
 assert.equal(c.farm,2);assert.equal(c.project.mode,'build');assert.equal(c.buildings.farm[c.id].maxHp,3000);
 assert.equal(buildingWorkQuote(c,'farm',c.id,300,30).cost,0);
});
test('capture disrupts actual local revenue and work limits, repeated losses are bounded and patrols recover only lost order',()=>{
 const s=newCampaign(81),c=town(s),keys=['gold','grain','manpower'];
 c.order=72;
 const before=cityBaseIncome(s,c),limits=keys.map(k=>cityWorkLimit(s,c,k));
 applyWarDamage(c,'capture');
 assert.deepEqual(keys.map(k=>productionLoss(c,k)),[44,40,30]);
 for(const [i,k] of keys.entries()){
  assert.ok(cityBaseIncome(s,c)[k]<before[k]);assert.ok(cityWorkLimit(s,c,k)<limits[i]);
 }
 for(let i=0;i<5;i++)applyWarDamage(c,'capture');
 assert.deepEqual(Object.values(c.domestic.war),[65,65,65,65]);assert.equal(c.order,7);
 assert.equal(productionLoss(c,'grain'),80);
 for(const key of Object.keys(c.domestic.war))assert.equal(restoreCommunity(c,key,100),65);
 assert.equal(restoreCommunity(c,'disorder',100),0);assert.equal(c.order,72);assert.deepEqual(cityBaseIncome(s,c),before);
 applyWarDamage(c,'unopposed');assert.equal(c.order,69);reload(s);
});
test('a siege incurs losses every five days across turns, and a bloodless ceasefire adds no assault',()=>{
 const s=newCampaign(81),c=town(s),r={cityId:c.id,kind:'siege',startedDay:8,battle:{tick:1},cityWatch:0};
 s.campaign.battles=[r];const days=[];
 for(let d=8;d<23;d++){
  s.campaign.day=d;r.settled=d>=18;sufferSiegeDay(s,()=>days.push(d));
 }
 assert.deepEqual(days,[12,17]);assert.equal(c.order,78);
 assert.deepEqual(settleWarDamage(s,{...r,diplomaticCeasefire:true},[],false),[]);
 const hit={cityId:c.id,key:'commerce',before:200,hp:0};
 assert.equal(settleWarDamage(s,r,[hit],true).length,1);
 assert.equal(c.domestic.war.markets,4+32);assert.equal(c.order,54);
});
test('field damage counts one raid per affected city and ignores repairs and purely defensive sites',()=>{
 const s=newCampaign(81),c=town(s),r={kind:'field'},row={cityId:c.id,before:500,hp:200};
 const hits=keys=>keys.map(key=>({...row,key}));
 assert.deepEqual(settleWarDamage(s,r,[...hits(['walls','arrowTower']),{...row,key:'farm',hp:800}],false),[]);
 assert.equal(settleWarDamage(s,r,hits(['commerce','farm','barracks']),false).length,1);
 assert.deepEqual(c.domestic.war,{markets:5,fields:8,displaced:3,disorder:3});
});
test('a staffed city can rebuild all four services alongside one paid construction project, with deterministic continuation',()=>{
 const s=damagedCity(),c=town(s);
 setDomesticAutoApprove(s,true);setCityFocus(s,c.id,'balanced');fillFactionAppointments(s);
 advance(s,3);
 const jobs=s.campaign.domestic.assignments.filter(a=>a.cityId===c.id).map(a=>a.action?.key);
 for(const key of ['reopenMarket','reclaimFarms','restoreOrder','resettle','build_commerce'])assert.equal(jobs.filter(k=>k===key).length,1);
 assert.ok(c.buildings.commerce[c.id].hp>500&&c.buildings.commerce[c.id].hp<1000);
 assert.match(recoveryPanel(s,c),/在办/);
 const twin=reload(s);advance(s,27);advance(twin,27);
 assert.equal(serializeCampaign(s)===serializeCampaign(twin),true);
 assert.deepEqual(c.domestic.war,newWarDamage());assert.equal(c.order,80);
 assert.equal(c.buildings.commerce[c.id].hp,1000);
 assert.ok(c.buildings.walls[c.id].hp>3000);assert.match(recoveryPanel(s,c),/受损设施/);
 advance(s,20);assert.equal(c.buildings.walls[c.id].hp,15000);reload(s);
});
test('one military appointment cannot restore families, farms and commerce for free',()=>{
 const s=damagedCity(),c=town(s);
 setDomesticAutoApprove(s,true);assert.equal(assignDomestic(s,c.id,'military','liao'),null);
 advance(s,50);
 assert.equal(c.order,80);assert.deepEqual(c.domestic.war,{markets:32,fields:28,displaced:24,disorder:0});
 assert.equal(c.buildings.commerce[c.id].hp,500);assert.ok(c.buildings.walls[c.id].hp<15000);reload(s);
});
test('limited watches rotate on real service and do not credit nominal or undermanned garrisons',()=>{
 const s=newCampaign(81),c=town(s),records=s.campaign.talent.records;
 records.dun.idleDays=61;records['person-11'].idleDays=75;
 const idle=()=>cityStaffStatus(s,c).idle.map(o=>o.unit.id);
 assert.ok(idle().includes('dun'));
 assignWatches(s);assert.deepEqual(c.domestic.watch,[{id:'dun',until:30}]);
 assert.ok(!idle().includes('dun')&&idle().includes('liao'));
 finishTalentDay(s,cancelDomestic);
 assert.equal(records.dun.workedDays,1);assert.equal(records.liao.workedDays,0);assert.equal(records['person-11'].workedDays,0);
 records.liao.idleDays=95;s.campaign.day=30;assignWatches(s);assert.equal(c.domestic.watch[0].id,'dun');
 s.campaign.day=31;assignWatches(s);assert.deepEqual(c.domestic.watch,[{id:'liao',until:60}]);
 applyWarDamage(c,'capture');assert.equal(c.order,57);assert.equal(c.domestic.war.displaced,23);
 assert.equal(assignDomestic(s,c.id,'military','liao'),null);
 assert.equal(watchOfficers(c,s).length,0);assignWatches(s);
 assert.ok(!c.domestic.watch.some(w=>w.id==='liao'));assert.equal(c.domestic.watch.length,3);
});
test('idle preparation releases staff after redirection or expiry without taking troops out of the city',()=>{
 for(const [goal,expires] of [[{kind:'develop'},31],[{kind:'attack',targetCity:'other'},31],[{kind:'attack',targetCity:'front'},91]]){
  const s=newCampaign(417,'guandu-200','cao',{allAI:true}),c=town(s),ai=s.campaign.ai;
  const troops=structuredClone(c.units);
  ai.factions.cao.strategy={goal};
  const m={id:1,status:'authorized',kind:'frontline',purpose:'preparation',createdDay:1,revision:0,cityId:c.id,target:'front',officerIds:['dun'],faction:'cao'};
  ai.coordination.missions.push(m);
  const check=day=>{s.campaign.day=day;reviewFrontlineMissions(s,{unsafe:()=>false,canPrepare:()=>true});return officerCommitments(s,'dun');};
  assert.equal(check(expires-10).length,1);assert.equal(check(expires).length,0);
  assert.equal(m.status,'cancelled');assert.deepEqual(c.units,troops);
 }
});
test('damage, watch and actionable relief information are private and previews have no side effects',()=>{
 const s=damagedCity(),c=town(s),before=serializeCampaign(s);
 assert.match(recoveryNotice(s),/许昌/);assert.match(reliefHint(c,'agriculture'),/复耕荒田.*50金/);
 assert.match(recoveryPanel(s,c),/治安 56.*金 −44%.*轮值守备/);
 assert.equal(recoveryPanel(s,s.cities.find(t=>t.owner==='yuan')),'');
 assert.equal(town(intelligenceWorld(s,'yuan'))?.domestic?.war,undefined);
 assert.equal(serializeCampaign(s)===before,true);
});
test('saved damage, recoverable order and rotation records are checked',()=>{
 for(const corrupt of [c=>c.domestic.war.fields=66,c=>c.order=90,c=>delete c.domestic.war.markets,c=>c.domestic.watch.push(c.domestic.watch[0]),c=>c.domestic.watch[0].until=35]){
  const s=damagedCity();corrupt(town(s));assert.throws(()=>reload(s),/战损|驻防轮值/);
 }
});
