import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {NATIONAL_SCENARIOS,registerCustomScenario,campaignDate} from '../national-scenarios.mjs';
import {createScenarioDocument,validateScenarioDocument} from '../scenario-document.mjs';
import {nationalLobby,nationalDetail} from '../national-lobby.mjs';
import {newCampaign,serializeCampaign,validateCampaign,launchExpedition,expeditionError} from '../strategic-campaign.mjs';
import {servingPeople} from '../talent-core.mjs';
import {MIN_UNIT_TROOPS} from '../troop-capacity.mjs';
import {withOfficerLibrary,OFFICER_BY_ID} from '../officer-catalog.mjs';
import {regionalOfficerId} from '../data/design/han-regional.mjs';
import {factionLord} from '../faction-lord.mjs';
import {diplomaticProtection,factionsAllied,factionsHostile} from '../diplomacy-relations.mjs';
import {diplomaticRelation} from '../diplomatic-access.mjs';
import {diplomaticRoute} from '../diplomatic-travel.mjs';

const read=spec=>JSON.parse(readFileSync(new URL('../expansions/han-garrisons/剧本/'+spec.name+'.json',import.meta.url)));
const totals={
 'yellow-184':[140,182000],'wan-197':[242,281000],'tong-211':[302,297000],'jing-215':[310,290000],
 'yiling-222':[275,278000],'nanzhong-225':[284,274000],'qishan-228':[260,261000],
 'wuzhang-234':[222,240000],'gaoping-249':[192,211500],'jiange-263':[128,185000],
 'coalition-190':[210,234500],'warlords-194':[248,258000],'guandu-200':[291,230000],
 'liucheng-207':[306,204000],'red-cliffs-208':[306,195000],'changban-208':[301,195000],'hanzhong-219':[298,196000],'heroes-251':[543,380000],'all-heroes-251':[470,382000]
};
const congPostings={'liucheng-207':'force-7','red-cliffs-208':'force-7','changban-208':'cao'};
for(const spec of NATIONAL_SCENARIOS)test(spec.name+' 的选势力、编辑器、开局与读档使用相同驻军',()=>withOfficerLibrary(null,()=>{
 const source=read(spec),d=validateScenarioDocument(createScenarioDocument(spec.id));
 assert.deepEqual({...d,id:source.id,name:source.name,description:source.description},source);
 const expected=source.officers.filter(o=>o.state==='serving'&&o.debutDate.year<=spec.year);
 assert.equal(expected.filter(o=>o.ship).length,spec.id==='changban-208'?8:0);
 const preview=nationalDetail({scenarioId:spec.id,faction:spec.factions[0]},'officers');
 assert.equal(preview.officers.length,expected.filter(o=>o.faction===spec.factions[0]).length);
 const game=newCampaign(217,spec.id);
 const restored=validateCampaign(JSON.parse(serializeCampaign(game))),actual=servingPeople(restored);
 assert.equal(restored.campaign.scenarioId,spec.id);
 assert.deepEqual([actual.size,[...actual.values()].reduce((n,o)=>n+o.unit.troops,0)],totals[spec.id]);
 for(const o of expected){
  const {unit,location,faction}=actual.get(o.id);
  assert.deepEqual([location,faction,unit.troops,unit.wounded,unit.level],[o.cityId,o.faction,o.troops,o.wounded,o.level??source.level],o.id);
  assert.equal(unit.equipment.ship,o.ship??null,o.id);
 }
 for(const c of restored.cities){
  if(c.sourceId===undefined){
   assert.equal(c.citySize,'small');assert.equal(c.units.length,0);assert.equal(c.gold,0);assert.equal(c.manpower,0);
   continue;
  }
  if(c.owner==='neutral'){
   assert.ok(restored.campaign.domestic.people.some(p=>p.cityId===c.id&&p.status==='FREE'),c.name);
  }else{
   assert.ok(c.units.some(u=>u.troops>=MIN_UNIT_TROOPS&&actual.get(u.id)?.faction===c.owner),c.name);
  }
 }
 if(spec.kind==='historical'){
  const pool=new Map(restored.campaign.domestic.people.map(p=>[p.id,p])),underage=[];
  for(const o of source.officers.filter(o=>o.debutDate)){
   const u=OFFICER_BY_ID[o.id],year=Math.max(spec.year,o.debutDate.year);
   if(u.birthYear&&year<u.birthYear+16)underage.push(o.id);
   if(u.deathYear)assert.ok(year<=u.deathYear,u.name);
   if(o.debutDate.year>spec.year){
    assert.equal(actual.has(o.id),false,u.name);
    assert.equal(pool.get(o.id)?.status,'NOT_DEBUTED',u.name);
   }else if(o.state==='free'){
    const p=pool.get(o.id);
    assert.deepEqual([p.status,p.cityId],['FREE',o.cityId],u.name);
   }
  }
  assert.deepEqual(underage,congPostings[spec.id]?['person-631']:[],spec.id);
 }
 const imported=newCampaign(217,registerCustomScenario(source));
 if(congPostings[spec.id]){
  const entry=d.officers.find(o=>o.id==='person-631');
  assert.deepEqual([entry.state,entry.faction,entry.cityId,entry.troops,entry.wounded,entry.debutDate],
   ['serving',congPostings[spec.id],'town-30',0,0,{year:207,month:1,day:1}]);
  for(const state of [restored,validateCampaign(JSON.parse(serializeCampaign(imported)))]){
   const {unit,location,faction}=servingPeople(state).get(entry.id);
   assert.deepEqual([unit.name,location,unit.troops,unit.wounded],['刘琮','town-30',0,0]);
   assert.equal(factionLord(state,faction),spec.id==='changban-208'?'cao':'person-637');
  }
 }
 const resources=s=>s.cities.map(c=>[c.id,c.gold,c.grain,c.manpower]);
 assert.deepEqual(resources(restored),resources(imported));
 const equipment=s=>s.cities.flatMap(c=>c.units.filter(u=>u.equipment.ship).map(u=>[c.id,u.id,u.equipment.ship]));
 assert.deepEqual(equipment(restored),equipment(imported));
}));

test('长坂开局柴桑为周瑜、吕蒙两军购买走舸，读档不重复扣款',()=>{
 const s=newCampaign(281,'changban-208','sunquan');
 for(const game of [s,validateCampaign(JSON.parse(serializeCampaign(s)))]){
  const c=game.cities.find(c=>c.id==='town-27');
  const ships=c.units.filter(u=>u.equipment.ship).map(u=>[u.id,u.troops,u.equipment.ship]);
  assert.deepEqual(ships,[['person-246',2500,'ship'],['person-662',2000,'ship']]);
  assert.deepEqual([c.gold,c.grain,c.manpower,c.units.reduce((n,u)=>n+u.troops,0)],[10000-1575,19000,18000,11000]);
 }
});

test('长坂开局江陵三万水军照价购船，四将可携船出征武昌',()=>{
 const s=newCampaign(281,'changban-208','cao'),base=s.cities.find(c=>c.id==='town-31');
 const troops=units=>units.reduce((n,u)=>n+u.troops,0);
 assert.deepEqual([base.gold,base.grain,base.manpower,troops(base.units)],[20500-10500,25000,18000,30000]);
 assert.ok(base.units.every(u=>u.equipment.ship==='ship'));
 const cities=s.cities.filter(c=>c.owner==='cao');
 const stores=key=>cities.reduce((n,c)=>n+c[key],0);
 assert.deepEqual([stores('gold')+10500,stores('grain'),stores('manpower'),troops(cities.flatMap(c=>c.units))],[220000,1214200,396000,74500]);
 const ids=['person-342','person-547','person-220','person-395'];
 assert.equal(launchExpedition(s,{cityId:base.id,target:'atlas-wuchang',officerIds:ids,leader:ids[0],advisor:ids[1],policy:'auto'}),null);
 const restored=validateCampaign(JSON.parse(serializeCampaign(s))),army=restored.armies.at(-1);
 assert.equal(troops(army.units),25500);
 assert.ok(army.units.every(u=>u.equipment.ship==='ship'));
 assert.equal(troops(restored.cities.find(c=>c.id===base.id).units),4500);
});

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
 const holdings=s.cities.filter(c=>c.owner==='force-2'&&c.citySize==='large').map(c=>c.id);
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
 assert.equal(nationalDetail({scenarioId:'guandu-200',faction:'shixie'},'cities').cities.filter(c=>c.size==='大城').length,2);
 assert.equal(servingPeople(newCampaign(217,'hanzhong-219')).get(id).faction,'sunquan');
}));

test('正式剧本只列一次，同名自建修改仍可选择',()=>{
 const menu=nationalLobby(null,{});
 const ids=[...menu.matchAll(/data-action="select-national-scenario" data-scenario="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(ids.slice(0,NATIONAL_SCENARIOS.length),[
  'yellow-184','coalition-190','warlords-194','wan-197','guandu-200','liucheng-207','red-cliffs-208','changban-208','tong-211','jing-215',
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

function checkFront(s,postings,armies){
 const people=servingPeople(s);
 for(const [faction,city,ids] of postings){
  for(const id of ids){
   const p=people.get(id);
   assert.deepEqual([p?.faction,p?.location],[faction,city],id);
  }
 }
 for(const [faction,troops] of Object.entries(armies)){
  const units=[...people.values()].filter(p=>p.faction===faction);
  assert.equal(units.reduce((n,p)=>n+p.unit.troops,0),troops,faction);
 }
}

for(const [id,sunRelation] of [['liucheng-207',52],['red-cliffs-208',65]]){
 test(id+' 二刘同盟在原剧本和副本中保护新野、襄阳至第720天，孙刘维持无约和平',()=>{
  const d=validateScenarioDocument(createScenarioDocument(id));
  const treaty=d.diplomacy.find(r=>[r.a,r.b].includes('force-2')&&[r.a,r.b].includes('force-7'));
  assert.deepEqual([treaty.state,treaty.relation,treaty.days],['alliance',70,720]);
  for(const opening of [id,registerCustomScenario(d)]){
   const s=validateCampaign(JSON.parse(serializeCampaign(newCampaign(217,opening,'force-2'))));
   const people=servingPeople(s),owner=id=>people.get(id).faction;
   const bei=owner('person-636'),biao=owner('person-637'),sun=owner('person-368');
   assert.equal(diplomaticRelation(s,bei,biao),70);
   assert.equal(diplomaticRelation(s,bei,sun),sunRelation);
   assert.ok(!factionsHostile(s,bei,sun)&&!factionsAllied(s,bei,sun));
   assert.ok(!diplomaticProtection(s,bei,sun)&&!diplomaticProtection(s,sun,bei));
   const contract=s.campaign.diplomacy.contracts.find(p=>p.initial&&p.factions.includes(bei)&&p.factions.includes(biao));
   assert.deepEqual(contract.clauses.map(c=>[c.kind,c.effectiveDay,c.untilDay]),[['alliance',1,720],['alliance',1,720]]);
   // Move only the fixture clock. Keep the same garrisons and isolate the treaty boundary.
   for(const day of [1,720,721]){
    s.campaign.day=day;
    assert.equal(factionsAllied(s,bei,biao),day<=720);
    assert.ok(!factionsHostile(s,bei,biao));
    for(const [from,to,cityId,target,leader] of [
     [bei,biao,'town-29','town-30','person-99'],[biao,bei,'town-30','town-29','person-220']
    ]){
     const order={cityId,target,officerIds:[leader],leader,advisor:leader,policy:'auto'};
     const options={scheduled:true,faction:from};
     assert.equal(!!diplomaticProtection(s,from,to),day<=720);
     if(day<=720){
      assert.ok(launchExpedition(s,order,options));
      assert.equal(s.armies.length,0);
      assert.ok(!factionsHostile(s,from,to));
     }else assert.equal(expeditionError(s,order,options),null);
    }
   }
  }
 });
}

test('柳城袁氏未灭，曹军驻北，刘备与徐庶在新野，孙刘未盟',()=>{
 const s=newCampaign(217,'liucheng-207',undefined,{allAI:true});
 checkFront(s,[
  ['yuanshang','atlas-liucheng',['person-18','person-14']],
  ['cao','ye',['cao','jia']],['cao','atlas-feiru',['liao']],['cao','town-3',['person-416']],
  ['force-2','town-29',['person-636','person-294']],['force-7','town-28',['person-176']],
  ['force-7','town-30',['person-637','person-631']],['force-7','town-31',['person-618']]
 ],{cao:62500,yuanshang:4500,'force-2':14000,'force-7':28000,sunquan:34000});
 const status=n=>s.campaign.domestic.people.find(p=>p.id==='person-'+n).status;
 // 袁谭、太史慈已故，司马懿、诸葛亮尚未到登场年。
 assert.deepEqual([21,390,226,290].map(status),['DEAD','DEAD','NOT_DEBUTED','NOT_DEBUTED']);
 assert.ok(factionsHostile(s,'cao','yuanshang'));
 assert.ok(factionsHostile(s,'sunquan','force-7'));
 assert.ok(!factionsAllied(s,'sunquan','force-2'));
});

test('长坂后刘备与刘琦守江夏，孙权驻柴桑，两家各自与曹操交战但未订盟',()=>{
 assert.equal(createScenarioDocument('red-cliffs-208').month,1);
 assert.equal(createScenarioDocument('changban-208').month,10);
 const s=newCampaign(217,'changban-208',undefined,{allAI:true});
 assert.equal(campaignDate(s),'208年10月1日');
 assert.equal(s.campaign.day,271);
 assert.equal(servingPeople(s).get('person-226').faction,'cao');
 checkFront(s,[
  ['cao','town-31',['cao','person-547']],['cao','town-30',['person-294','person-631']],
  ['force-2','town-28',['person-636','person-618','person-290']],['force-2','atlas-wuchang',['person-99']],
  ['sunquan','town-27',['person-368','person-246']],['force-32','town-32',['person-186','person-524']],
  ['liuzhang','town-40',['person-604']]
 ],{cao:74500,'force-2':18000,sunquan:33500});
 for(const id of ['person-637','person-176','person-191','person-80','person-532']){
  assert.equal(s.campaign.domestic.people.find(p=>p.id===id).status,'EXCLUDED',id);
 }
 const d=s.campaign.diplomacy;
 assert.ok(factionsHostile(s,'cao','force-2'));
 assert.ok(factionsHostile(s,'cao','sunquan'));
 assert.ok(!factionsHostile(s,'sunquan','force-2'));
 assert.ok(!factionsAllied(s,'sunquan','force-2'));
 assert.equal(d.relations['force-2:sunquan'],65);
 assert.ok(!d.contracts.some(p=>p.factions.includes('force-2')&&p.factions.includes('sunquan')));
 for(const target of ['town-28','atlas-wuchang']){
  assert.ok(diplomaticRoute(s,'town-27',target,'sunquan','force-2','military')?.length,target);
 }
});
