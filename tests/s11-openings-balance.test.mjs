import test from 'node:test';
import assert from 'node:assert/strict';
import {BUILTIN_SCENARIOS,nationalScenario} from '../national-scenarios.mjs';
import {newCampaign} from '../strategic-campaign.mjs';
import {activateOfficerLibrary,scenarioFormations} from '../officer-catalog.mjs';
import {unknownTalent} from '../talent-search.mjs';
import {treasureOfficerRows} from '../treasures.mjs';
import {sideBondDetails} from '../bond-state.mjs';
import {FIELD_BONDS} from '../data/design/field-bonds.mjs';
import {lineupGuide} from '../s11-lineup-reference.mjs';

const openings=BUILTIN_SCENARIOS.filter(s=>s.series==='血色衣冠');
// 只在测试里将候选人全部视为在场，保留实装物品。整城/整势力的合计是选人上界，
// 每个例外再用六人以内的首发验证满档和缺员降档。
const active=u=>({...u,side:0,hp:u.troops||1,status:'active'});
const details=units=>sideBondDetails({sides:[{units}]},0);
const full=units=>Object.entries(details(units)).filter(([id,value])=>value.tier===FIELD_BONDS[id].actions.length).map(([id])=>id);
const peak=units=>Math.max(0,...Object.values(details(units)).map(v=>v.points));
const groups=(rows,key)=>Object.values(Object.groupBy(rows,r=>r[key])).map(g=>g.map(r=>active(r.unit)));
const assemblies=[
 ['bondSiege','白起 蒙骜 王翦 王贲'],
 ['bondRider','卫青 霍去病 灌婴 赵充国'],
 ['bondRider','李靖 苏定方 李道宗 程知节 薛仁贵'],
 ['bondFortress','于谦 朱棣 汤和 朱文正']
];
for(const {id,name} of openings)test(name+' · 初始随身宝物、同城配兵与势力集结',()=>{
 try{
  const s=newCampaign(4121,id,nationalScenario(id).factions[0]),rows=treasureOfficerRows(s);
  const serving=rows.filter(r=>r.kind==='city'),cities=groups(serving,'location'),forces=groups(serving,'faction');
  const named=names=>names.split(' ').map(n=>active(rows.find(r=>r.unit.name===n).unit));
  for(const us of cities){
   const soldiers=us.filter(o=>o.troops>0);
   assert.deepEqual(full(soldiers),[],soldiers.map(u=>u.name).join(' '));
   for(const u of us)assert.ok(peak([u])<=3,u.name);
  }
  // 三个合并势力的会战开局，一城可能驻数十名在仕将领。另查其开局现成部队。
  if(!['血色衣冠','血色衣冠·六世遗烈','血色衣冠·帝星联盟'].includes(name))return;
  for(const us of cities)assert.deepEqual(full(us),[],us.map(u=>u.name).join(' '));
  for(const us of forces)assert.deepEqual(full(us.filter(u=>u.troops>0)),[]);
  if(name!=='血色衣冠'){
   for(const us of forces)assert.deepEqual(full(us),[]);
   return;
  }

  const expected=new Map();
  for(const [bond,people] of assemblies){
   const units=named(people),posts=serving.filter(r=>units.some(u=>u.id===r.unit.id));
   assert.equal(posts.length,units.length);
   assert.equal(new Set(posts.map(r=>r.faction)).size,1);
   assert.ok(new Set(posts.map(r=>r.location)).size>1);
   assert.deepEqual(full(units),[bond],people);
   for(const u of units)assert.deepEqual(full(units.filter(v=>v!==u)),[],people);
   expected.set(posts[0].faction,[bond]);
  }
  assert.equal(expected.size,4);
  assert.equal(forces.length,42);
  const opening=nationalScenario(id).customDocument;
  for(const f of opening.forces){
   if(opening.officers.filter(o=>o.faction===f.id&&o.state==='serving').length>=6)continue;
   const city=s.cities.find(c=>c.id===f.capitalId);
   const route=scenarioFormations.find(r=>r.pursuit?.house===f.name.split('·')[0]);
   const pool=unknownTalent(s,city.id,city.owner);
   assert.ok(pool.some(p=>p.id===route.guest&&p.cityId===city.id),f.name);
   assert.ok(!s.campaign.talent.knowledge[city.owner]?.[route.guest]?.locationConfirmed,f.name);
  }
  for(const us of forces){
   const faction=serving.find(r=>r.unit.id===us[0].id).faction;
   assert.deepEqual(full(us),expected.get(faction)||[],us.map(u=>u.name).join(' '));
   let ready=false;
   for(const [i,u] of us.entries())for(const v of us.slice(i+1)){
    const effects=Object.values(details([u,v]));
    assert.ok(effects.every(e=>e.points<=4),u.name+v.name);
    if(u.troops&&v.troops&&effects.some(e=>e.partnerPoints>0&&e.tier>0))ready=true;
   }
   assert.ok(ready,faction+' 现役部队缺少可生效的两人搭档');
  }

  const roster=new Map(rows.map(r=>[r.unit.id,active(r.unit)]));
  const nativeFull=[];
  for(const {p} of lineupGuide()){
   const starters=p.roster.slice(0,6).map(u=>roster.get(u.id));
   const top=full(starters);
   assert.ok(top.length<=1,p.key);
   if(top.length&&!p.recruits.length&&p.key===p.id)nativeFull.push(p.name);
  }
  assert.deepEqual(nativeFull.sort(),['漠北双骑','武安破阵','王氏坚守'].sort());
  assert.deepEqual(full(named('岳飞 岳云 刘錡 杨再兴 吴玠 赵普')),['bondDefiant']);
  assert.deepEqual(full(named('韩信 曹参 周亚夫 樊哙 灌婴 夏侯婴')),[]);
  assert.deepEqual(full(named('韩信 曹参 周亚夫 樊哙 夏侯婴 魏无忌')).sort(),['bondHalberd','bondRelief']);
 }finally{activateOfficerLibrary();}
});
