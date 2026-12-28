import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {NATIONAL_SCENARIOS,registerCustomScenario} from '../national-scenarios.mjs';
import {createScenarioDocument,validateScenarioDocument} from '../scenario-document.mjs';
import {nationalLobby,nationalDetail} from '../national-lobby.mjs';
import {newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {servingPeople} from '../talent-core.mjs';
import {MIN_UNIT_TROOPS} from '../troop-capacity.mjs';
import {withOfficerLibrary,OFFICER_BY_ID} from '../officer-catalog.mjs';
import {regionalOfficerId} from '../data/design/han-regional.mjs';
import {factionLord} from '../faction-lord.mjs';
import {factionsAllied,factionsHostile} from '../diplomacy-relations.mjs';
import {diplomaticRoute} from '../diplomatic-travel.mjs';

const read=spec=>JSON.parse(readFileSync(new URL('../expansions/han-garrisons/剧本/'+spec.name+'.json',import.meta.url)));
const totals={
 'yellow-184':[140,182000],'wan-197':[242,281000],'tong-211':[302,297000],'jing-215':[310,290000],
 'yiling-222':[275,278000],'nanzhong-225':[284,274000],'qishan-228':[260,261000],
 'wuzhang-234':[222,240000],'gaoping-249':[192,211500],'jiange-263':[128,185000],
 'coalition-190':[210,234500],'warlords-194':[248,258000],'guandu-200':[291,230000],
 'red-cliffs-208':[305,195000],'hanzhong-219':[298,196000],'heroes-251':[543,380000],'all-heroes-251':[470,382000]
};
for(const spec of NATIONAL_SCENARIOS)test(spec.name+' 的选势力、编辑器、开局与读档使用相同驻军',()=>withOfficerLibrary(null,()=>{
 const source=read(spec),d=validateScenarioDocument(createScenarioDocument(spec.id));
 assert.deepEqual({...d,id:source.id,name:source.name,description:source.description},source);
 const expected=source.officers.filter(o=>o.state==='serving'&&o.debutDate.year<=spec.year);
 const preview=nationalDetail({scenarioId:spec.id,faction:spec.factions[0]},'officers');
 assert.equal(preview.officers.length,expected.filter(o=>o.faction===spec.factions[0]).length);
 const game=newCampaign(217,spec.id);
 const restored=validateCampaign(JSON.parse(serializeCampaign(game))),actual=servingPeople(restored);
 assert.equal(restored.campaign.scenarioId,spec.id);
 assert.deepEqual([actual.size,[...actual.values()].reduce((n,o)=>n+o.unit.troops,0)],totals[spec.id]);
 for(const o of expected){
  const {unit,location,faction}=actual.get(o.id);
  assert.deepEqual([location,faction,unit.troops,unit.wounded,unit.level],[o.cityId,o.faction,o.troops,o.wounded,o.level??source.level],o.id);
 }
 for(const c of restored.cities){
  if(c.owner==='neutral'){
   assert.ok(restored.campaign.domestic.people.some(p=>p.cityId===c.id&&p.status==='FREE'),c.name);
  }else{
   assert.ok(c.units.some(u=>u.troops>=MIN_UNIT_TROOPS&&actual.get(u.id)?.faction===c.owner),c.name);
  }
 }
 if(spec.kind==='historical'){
  const pool=new Map(restored.campaign.domestic.people.map(p=>[p.id,p]));
  for(const o of source.officers.filter(o=>o.debutDate)){
   const u=OFFICER_BY_ID[o.id],year=Math.max(spec.year,o.debutDate.year);
   if(u.birthYear)assert.ok(year>=u.birthYear+16,u.name);
   if(u.deathYear)assert.ok(year<=u.deathYear,u.name);
   if(o.debutDate.year>spec.year){
    assert.equal(actual.has(o.id),false,u.name);
    assert.equal(pool.get(o.id)?.status,'NOT_DEBUTED',u.name);
   }else if(o.state==='free'){
    const p=pool.get(o.id);
    assert.deepEqual([p.status,p.cityId],['FREE',o.cityId],u.name);
   }
  }
 }
 const imported=newCampaign(217,registerCustomScenario(source));
 const resources=s=>s.cities.map(c=>[c.id,c.gold,c.grain,c.manpower]);
 assert.deepEqual(resources(restored),resources(imported));
}));

test('讨董至汉中各期开局区分当时主家、待仕与乡野人才',()=>{
 const personnel=year=>new Map(read(NATIONAL_SCENARIOS.find(s=>s.year===year)).officers.map(o=>[o.id,o]));
 const early=personnel(190),divided=personnel(194),guandu=personnel(200),cliffs=personnel(208),late=personnel(219);
 const check=(map,faction,ids)=>{
  for(const id of ids){
   const o=map.get(id);
   assert.equal(o.state,faction?'serving':'free',id);
   assert.equal(o.faction,faction,id);
  }
 };
 check(early,'force-6',['liao','person-661']);
 check(early,'force-15',['he','tian','ju']);
 check(early,'force-12',['person-396']);
 check(divided,'force-11',['liao','person-447']);
 check(divided,'sunce',['person-371','person-246','person-164','person-467']);
 check(divided,'force-19',['person-533','person-534']);
 check(divided,'force-12',['person-396']);
 check(guandu,'cao',['liao']);
 check(guandu,'yuan',['he','person-301']);
 check(guandu,'force-2',['person-636','person-433','person-99']);
 check(guandu,'force-7',['person-119']);
 check(guandu,'liuzhang',['person-557']);
 check(guandu,'force-4',['person-516','person-559']);
 assert.equal(guandu.get('person-636').cityId,'town-10');
 assert.equal(guandu.get('person-99').cityId,'town-9');
 assert.equal(guandu.get('person-396').cityId,'atlas-zhongshan');
 check(guandu,undefined,['person-290','person-137','person-482','person-264']);
 check(cliffs,'liuzhang',['person-557']);
 check(cliffs,'force-7',['person-547','person-186']);
 check(cliffs,'force-4',['person-559']);
 check(cliffs,'force-2',['person-294','person-290']);
 check(cliffs,'sunquan',['person-420','person-411','person-212','person-119']);
 check(cliffs,undefined,['person-558']);
 assert.equal(cliffs.get('person-558').cityId,'town-30');
 check(late,'force-2',['person-557','person-186','person-263']);
 check(late,'cao',['person-547','person-559','person-294','person-46','person-551','person-137']);
 assert.equal(late.get('person-46').cityId,'town-37');
 assert.equal(late.get('person-186').cityId,'town-38');
 for(const map of [early,divided,guandu,cliffs,late]){
  assert.deepEqual(['person-226','person-482','person-264','person-137'].map(id=>map.get(id).debutDate.year),[208,216,241,225]);
  for(const id of [569,249,208,575,253,187]){
   const o=map.get('person-'+id);
   assert.equal(o.state,'free');
   assert.ok(o.debutDate.year>=223&&['town-41','town-42'].includes(o.cityId));
  }
 }
 assert.equal(early.get('person-466').state,'dead');
 assert.equal(early.get('person-702').state,'dead');
 assert.equal(divided.get('person-632').state,'dead');
 assert.equal(cliffs.get('person-390').state,'dead');
 assert.deepEqual(['person-255','person-396','chu','jia','person-291','person-267'].map(id=>early.get(id).debutDate.year),[191,191,195,196,196,199]);
});

test('官渡刘备据徐州两城，曹军仍能经彭城联系淮南与江东',()=>{
 const s=newCampaign(217,'guandu-200','force-2');
 const holdings=s.cities.filter(c=>c.owner==='force-2').map(c=>c.id);
 assert.deepEqual(new Set(holdings),new Set(['town-9','town-10']));
 assert.equal(s.cities.find(c=>c.id==='atlas-pengcheng').owner,'cao');
 const route=diplomaticRoute(s,'xuchang','town-23','cao','sunce');
 assert.ok(route?.includes('atlas-pengcheng'));
 assert.ok(holdings.every(id=>!route.includes(id)));
});

test('交州士氏有独立君主和驻军，汉中开局已归孙权',()=>withOfficerLibrary(null,()=>{
 const id=regionalOfficerId(125),s=newCampaign(217,'guandu-200','shixie');
 assert.equal(factionLord(s,'shixie'),id);
 assert.equal(servingPeople(s).get(id).location,'atlas-longbian');
 assert.equal(nationalDetail({scenarioId:'guandu-200',faction:'shixie'},'cities').cities.length,2);
 assert.equal(servingPeople(newCampaign(217,'hanzhong-219')).get(id).faction,'sunquan');
}));

test('正式剧本只列一次，同名自建修改仍可选择',()=>{
 const menu=nationalLobby(null,{});
 const ids=[...menu.matchAll(/data-action="select-national-scenario" data-scenario="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(ids.slice(0,NATIONAL_SCENARIOS.length),[
  'yellow-184','coalition-190','warlords-194','wan-197','guandu-200','red-cliffs-208','tong-211','jing-215',
  'hanzhong-219','yiling-222','nanzhong-225','qishan-228','wuzhang-234','gaoping-249','jiange-263',
  'heroes-251','all-heroes-251'
 ]);
 const spec=NATIONAL_SCENARIOS.find(s=>s.id==='guandu-200'),source=read(spec);
 const edited=structuredClone(source);
 edited.cities[0].gold=12000;
 const ribbonCount=docs=>nationalLobby(null,{},docs).split(spec.name+'</strong>').length-1;
 assert.equal(ribbonCount([source]),1);
 assert.equal(ribbonCount([edited]),2);
});

test('从黄巾到伐蜀，主家、驻地和君主先后随开局阶段变化',()=>{
 const cast=(year,expected,absent=[])=>{
  const spec=NATIONAL_SCENARIOS.find(s=>s.year===year),s=newCampaign(14,spec.id),people=servingPeople(s);
  const at=name=>[...people.values()].find(p=>p.unit.name===name);
  for(const [name,faction,city] of expected){
   const person=at(name);
   assert.equal(person?.faction,faction,year+' '+name);
   if(city)assert.equal(s.cities.find(c=>c.id===person.location)?.name,city,year+' '+name);
  }
  for(const name of absent){
   assert.ok(!at(name),name);
   const id=Object.values(OFFICER_BY_ID).find(u=>u.name===name).id;
   assert.ok(['EXCLUDED','DEAD'].includes(s.campaign.domestic.people.find(p=>p.id===id).status),year+' '+name);
  }
  return s;
 };
 const early=cast(184,[['张角','force-29','邺'],['何进','force-30','洛阳'],['曹操','force-30'],['夏侯惇','force-30','谯'],['孙坚','force-30'],['刘备','force-30','蓟']]);
 assert.throws(()=>newCampaign(14,early.campaign.scenarioId,'cao'),/势力无效/);
 const wan=cast(197,[['典韦','cao','许昌'],['贾诩','force-26','宛'],['张辽','force-11','下邳'],['朱灵','cao']],['董卓','孙坚']);
 assert.equal(wan.cities.find(c=>c.name==='豫章').owner,'neutral');
 assert.equal(wan.campaign.domestic.people.find(p=>p.id==='person-60').status,'FREE');
 cast(211,[['马超','machao','安定'],['庞德','machao'],['法正','liuzhang'],['刘备','force-2','江陵']],['周瑜']);
 cast(215,[['马超','force-2'],['庞德','force-10','汉中'],['刘备','force-2','成都'],['关羽','force-2','江陵']]);
 cast(222,[['曹丕','caopi','洛阳'],['王平','force-2','汉中'],['黄权','force-2'],['陆逊','sunquan','江陵']],['曹操','张飞','关羽','黄忠']);
 cast(225,[['刘禅','liushan','成都'],['孟获','force-27','云南'],['黄权','caopi']],['刘备','马超']);
 cast(228,[['曹叡','caorui'],['姜维','caorui','天水'],['赵云','liushan','汉中']]);
 cast(234,[['姜维','liushan','汉中'],['司马懿','caorui','长安'],['公孙渊','gongsunyuan']],['赵云']);
 cast(249,[['曹芳','caofang'],['夏侯霸','caofang'],['司马懿','caofang','洛阳']],['诸葛亮','陆逊','公孙渊']);
 cast(263,[['曹奂','caohuan'],['钟会','caohuan','长安'],['邓艾','caohuan','天水'],['姜维','liushan','汉中'],['孙休','sunxiu','建业']],['孙权','司马懿']);
});

test('孙刘关系从联合、相争、交战到复盟，模板与存档保留同样期限',()=>{
 for(const [id,a,b,allied,war] of [
  ['tong-211','force-2','sunquan',true,false],['jing-215','force-2','sunquan',false,false],
  ['yiling-222','force-2','sunquan',false,true],['nanzhong-225','liushan','sunquan',true,false],
  ['jiange-263','liushan','sunxiu',true,false]
 ]){
  const doc=createScenarioDocument(id),copy=registerCustomScenario(doc);
  for(const opening of [id,copy]){
   const game=newCampaign(14,opening,a),s=validateCampaign(JSON.parse(serializeCampaign(game)));
   const x=s.campaign.playerFaction,y=s.cities.find(c=>c.name==='建业').owner;
   assert.equal(factionsAllied(s,x,y),allied,id);
   assert.equal(factionsHostile(s,x,y),war,id);
   if(allied)assert.ok(s.campaign.diplomacy.contracts.some(p=>p.initial&&p.clauses.some(c=>c.kind==='alliance'&&c.untilDay===180)));
   assert.equal(doc.diplomacy.find(p=>[p.a,p.b].includes(a)&&[p.a,p.b].includes(b)).state,allied?'alliance':war?'war':'neutrality');
  }
 }
});
