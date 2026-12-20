import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {convertS11} from '../scripts/convert-s11.mjs';
import {emptyOfficerLibrary,newOfficerDocument,validateOfficerLibrary,validateOfficerSnapshot} from '../officer-library-data.mjs';
import {OFFICER_CATALOG,emptyRelations,activateOfficerLibrary} from '../officer-catalog.mjs';
import {BUILTIN_SCENARIOS,NATIONAL_SCENARIOS,nationalWorld,nationalScenario,registerCustomScenario} from '../national-scenarios.mjs';
import {nationalLobby,nationalDetail} from '../national-lobby.mjs';
import {createScenarioDocument,validateScenarioDocument} from '../scenario-document.mjs';
import {emptyScenarioLibrary,importScenarioDocument} from '../scenario-library.mjs';
import {newCampaign,serializeCampaign,validateCampaign,beginExecution,advanceCampaignDay} from '../strategic-campaign.mjs';
import {servingPeople} from '../talent-core.mjs';
import {makeOfficer,lockDeployment,stepBattle,validateSave} from '../engine.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {frontlineCapacity} from '../army-trait-rules.mjs';
import {withOfficerLibrary,officerTemplate} from '../officer-catalog.mjs';
import {OFFICER_STATS} from '../officer-library-data.mjs';
import {officerTraits} from '../officer-traits.mjs';
import {TRAIT_DESIGNS} from '../data/design/traits.mjs';
import {bondCaps} from '../bonds.mjs';
import {BOND_DESIGNS} from '../data/design/bonds.mjs';
import {commanderStratagems,STRATAGEMS} from '../stratagems.mjs';
import {availableTactics,specialTacticId,unitTactics} from '../tactics.mjs';
import {validTacticLearning} from '../tactic-learning.mjs';

const slot=n=>'s11-'+String(n).padStart(3,'0');
const row=(n,name)=>({...newOfficerDocument(slot(n)),name,s11Edition:1,relations:emptyRelations()});
test('edition, identity and caps are validated before any personal abilities apply',()=>{
 const library={...emptyOfficerLibrary(),officers:[row(700,'冒顿单于'),row(184,'曹操')]};
 for(const bad of [{s11Edition:2},{s11Edition:undefined},{leadership:101},{traits:['hero-cao']}]){
  assert.throws(()=>validateOfficerSnapshot({...library,officers:[{...library.officers[0],...bad},library.officers[1]]}));
 }
 withOfficerLibrary(library,()=>{
  assert.deepEqual(officerTraits({id:slot(184)}),['hero-cao']);
  assert.equal(specialTacticId(slot(184))??null,null);
  assert.ok(officerTraits({id:slot(700)}).includes('forcedMarch'));
 });
 withOfficerLibrary({...library,officers:[row(700,'秦驷'),row(184,'别名'),row(1,'曹操')]},()=>{
  assert.ok(!officerTraits({id:slot(700)}).includes('forcedMarch'));
  assert.equal(specialTacticId(slot(184)),undefined);
  assert.equal(specialTacticId(slot(1)),undefined);
 });
 const legacy=row(184,'曹操');delete legacy.s11Edition;
 withOfficerLibrary({...library,officers:[legacy]},()=>assert.equal(specialTacticId(slot(184)),undefined));
 assert.equal(specialTacticId(slot(184)),undefined);
});

test('imported commanders, passive effects, fixed tactics and bonds survive battle validation',()=>{
 const officers=[row(184,'曹操'),row(142,'诸葛亮'),row(132,'韩信'),row(660,'项籍'),row(71,'白起'),
  row(164,'霍去病'),row(143,'萧何'),row(1,'管夷吾'),row(289,'张良')];
 withOfficerLibrary({...emptyOfficerLibrary(),officers},()=>{
  const han=makeOfficer(slot(132),1000,0,10);
  assert.deepEqual(han.bondGrowth.levels,bondCaps(han));
  assert.equal(bondCaps(han).bondLastStand,undefined);
  assert.deepEqual(commanderStratagems({...han,role:'leader'}),['reinforce']);
  assert.deepEqual(commanderStratagems({...han,role:'deputy'}),[]);
  assert.deepEqual(commanderStratagems({id:slot(142),role:'advisor'}),['disrupt']);
  assert.ok(officerTraits({id:slot(1)}).includes('merchantReach'));
  const entries=officers.map(({id})=>({id,type:'spear',troops:2000,level:10,retreatAt:null}));
  const s=generateBattle({seed:50,terrain:'land',ownTeam:entries.slice(0,7),enemyTeam:entries.slice(7),
   ownTeamRoles:{leader:slot(184),advisor:slot(142)}});
  assert.equal(frontlineCapacity(s.battle,0),7);
  const advisor=s.battle.sides[0].units.find(u=>u.id===slot(142));
  assert.deepEqual(bondCaps(advisor),bondCaps({id:'person-290'}));
  assert.ok(unitTactics(advisor).length>0&&unitTactics(advisor).every(t=>!t.special));
  assert.equal(lockDeployment(s.battle),null);
  for(let i=0;i<10;i++)stepBattle(s.battle);
  validateSave(JSON.parse(JSON.stringify(s)));
 });
});

test('scenario-only slots never expand the local editor, and links stay in this snapshot',()=>{
 const rows=Array.from({length:850},(_,n)=>({...newOfficerDocument('s11-'+String(n).padStart(3,'0')),relations:emptyRelations(),force:110}));
 const snapshot={...emptyOfficerLibrary(),officers:rows};
 assert.equal(validateOfficerSnapshot(snapshot).officers.length,850);
 assert.throws(()=>validateOfficerLibrary(snapshot));
 for(const bad of [{id:'s11-850'},{id:'s11-002'},{force:121},{relations:{...emptyRelations(),likedIds:['cao']}}]){
  assert.throws(()=>validateOfficerSnapshot({...snapshot,officers:[{...rows[0],...bad},...rows.slice(1)]}));
 }
});

test('mapped cities and positive calendar are confined to the imported scenario',()=>{
 const sample={字:'',性别:'男',性格:'冷静',相性:12,义理值:3,统率:80,武力:100,智力:110,政治:85,魅力:90,忠诚:150,枪:'熟',戟:'精',弩:'绝',骑:'初',器:'极',水:'绝'};
 const origin={概要:{剧本号:6,剧本:'测试',年:-361,月:10,日:1},
  势力:[{城市数:1,势力编号:3,君主编号:0,君主:'甲',国号:'燕',势力色:1}],
  据点:Array.from({length:42},(_,i)=>({地点编号:i,类别:'城市',势力编号:i===0?3:null,钱:50,粮:120000,士兵:20000})),
  武将:[{...sample,编号:0,姓名:'甲',所属编号:0,分类:'在仕',身份码:0,势力编号:3},{...sample,编号:1,姓名:'乙',分类:'待登场',所属编号:0,登场年:-358}],
  关系:[{编号:0,亲爱编号:'1'},{编号:1,父亲编号:0}],列传:[]};
 const d=convertS11(origin),id=registerCustomScenario(d),town=id=>nationalWorld(id).cities.find(c=>c.name==='襄平');
 assert.equal(town(id).citySize,'large');
 assert.equal(town(d.sourceScenario).citySize,'small');
 const large=nationalWorld(id).cities.filter(c=>c.citySize==='large').length;
 assert.ok(nationalLobby(null,{scenarioId:id},[d]).includes('<dt>大城</dt><dd>'+large+'</dd>'));
 assert.match(nationalLobby(null,{scenarioId:id,step:'faction'},[d]),/燕·甲/);
 assert.equal(d.year,1);
 assert.equal(d.officers[1].debutDate.year,4);
 assert.equal(d.cities.find(c=>c.id===town(id).id).manpower+d.officers[0].troops,20000);
 assert.deepEqual(d.officerLibrary.officers[0].aptitudes,{spear:0,halberd:1,archer:3,cavalry:0,siege:2,ship:3});
 const extended=structuredClone(origin);
 Object.assign(extended.武将[0],{枪:'S1',戟:'S2',弩:'神',骑:'圣'});
 Object.assign(extended.武将[1],{枪:'极',戟:'宗',弩:'绝',骑:'精'});
 const [one,two]=convertS11(extended).officerLibrary.officers;
 assert.deepEqual(one.aptitudes,{spear:3,halberd:3,archer:3,cavalry:3,siege:2,ship:3});
 assert.deepEqual(two.aptitudes,{spear:2,halberd:3,archer:3,cavalry:1,siege:2,ship:3});
 assert.equal(two.type,'halberd');
 extended.武将[0].枪='兵神';
 assert.throws(()=>convertS11(extended),/未知兵种适性/);
 assert.equal(d.officerLibrary.officers[0].intellect,100);
 assert.equal(d.officerLibrary.officers[0].force,99);
 assert.deepEqual(d.officerLibrary.officers[0].relations.likedIds,['s11-001']);
 assert.throws(()=>validateScenarioDocument({...d,mapVariant:undefined}),/主城/);
 assert.throws(()=>validateScenarioDocument({...d,mapVariant:'other'}));
});

function checkDistribution(source,doc){
 const occupied=doc.cities.filter(c=>c.owner!=='neutral');
 const staff=doc.officers.filter(o=>o.state==='serving');
 for(const city of occupied)assert.ok(staff.some(o=>o.cityId===city.id&&o.faction===city.owner&&o.troops>0),city.id);
 for(const f of doc.forces){
  const from=source.据点.filter(c=>c.类别==='城市'&&'sp11-'+c.势力编号===f.id);
  const to=occupied.filter(c=>c.owner===f.id);
  const total=(a,fn)=>a.reduce((s,x)=>s+fn(x),0);
  assert.equal(total(from,c=>c.钱),total(to,c=>c.gold));
  assert.equal(total(from,c=>Math.round(c.粮/10)),total(to,c=>c.grain));
  assert.equal(total(from,c=>c.士兵),total(to,c=>c.manpower)+total(staff.filter(o=>o.faction===f.id),o=>o.troops));
  assert.equal(staff.find(o=>o.id===f.leaderId).cityId,f.capitalId);
 }
 if(source.概要.剧本号===0)assert.equal(occupied.length,61);
 if(source.概要.剧本号===7)assert.equal(occupied.length,41);
}

function checkProfiles(source,doc){
 const scores=new Map(),unique=[],caps=[];
 const raw=new Map(source.武将.map(o=>[slot(o.编号),o]));
 const types={spear:'枪',halberd:'戟',archer:'弩',cavalry:'骑'};
 for(const o of doc.officerLibrary.officers){
  const u=makeOfficer(o.id,0,0,10),v=raw.get(o.id),p=officerTemplate(o.id);
  assert.ok(p,o.name);
  assert.equal(u.name,v.姓名);
  assert.equal(u.personality,['胆小','冷静','刚胆','莽撞'].indexOf(v.性格)+1);
  for(const [key,label] of [['siege','器'],['ship','水']])assert.equal(o.aptitudes[key],[0,0,1,2,3,3]['初熟精极绝宗'.indexOf(v[label])]);
  assert.ok(o.birthYear&&o.deathYear&&o.birthYear<o.deathYear);
  assert.ok(o.biography.length>20);
  assert.ok(o.s11Dates.every(source=>['列传','列传约年','推定'].includes(source)));
  if(v.字)assert.equal(o.courtesy,v.字);
  const grades=Object.entries(types).map(([k,name])=>{
   const grade='初熟精极绝宗'.indexOf(v[name]);
   assert.equal(o.aptitudes[k],[0,0,1,2,3,3][grade]);
   return grade;
  });
  assert.equal('初熟精极绝宗'.indexOf(v[types[u.type]]),Math.max(...grades));
  for(const [key,label] of OFFICER_STATS){
   if(scores.has(v[label]))assert.equal(u[key],scores.get(v[label]));
   scores.set(v[label],u[key]);
  }
  assert.ok(validTacticLearning(u));
  assert.ok(u.tactics.every(k=>availableTactics(u).some(t=>t.id===k)));
  assert.ok(p.stratagems.every(k=>Object.hasOwn(STRATAGEMS,k)));
  assert.ok(p.traits.every(k=>TRAIT_DESIGNS[k]&&(p.counterpart||TRAIT_DESIGNS[k].tier!=='专属')));
  assert.deepEqual(bondCaps(u),u.bondGrowth.levels);
  assert.ok(Object.values(bondCaps(u)).reduce((s,n)=>s+n,0)<=6);
  caps.push(bondCaps(u));
  if(specialTacticId(u.id))unique.push(u.name);
 }
 const levels=[...scores].sort(([a],[b])=>a-b);
 assert.equal(levels.length,100);
 assert.deepEqual(levels.map(([,v])=>v),Array.from({length:100},(_,i)=>i+1));
 assert.equal(unique.length,source.概要.剧本号===3?96:95);
 for(const [id,d] of Object.entries(BOND_DESIGNS)){
  const points=caps.map(a=>a[id]||0).sort((a,b)=>b-a);
  if(d.grade==='advanced')assert.ok(points.filter(Boolean).length<=d.roster.length,id);
  else{
   const sum=n=>points.slice(0,n).reduce((a,b)=>a+b,0);
   assert.ok(sum(5)<d.thresholds.at(-1)&&sum(6)>=d.thresholds.at(-1),id);
  }
 }
}

const packaged=BUILTIN_SCENARIOS.filter(s=>s.series==='血色衣冠');
test('six SP11 openings are available in a fresh lobby, without touching the local scenario or officer library',()=>{
 assert.equal(packaged.length,6);
 assert.equal(BUILTIN_SCENARIOS.length,NATIONAL_SCENARIOS.length+6);
 const before=OFFICER_CATALOG.length;
 const home=nationalLobby(null);
 const expected=[[42,61,746],[4,61,749],[4,63,746],[6,60,746],[12,41,750],[41,41,746]];
 for(const [i,{id,name}] of packaged.entries()){
  assert.ok(home.includes('data-scenario="'+id+'"'));
  assert.ok(home.includes(name));
  const world=nationalWorld(id),spec=nationalScenario(id);
  assert.equal(spec.name,name);
  assert.deepEqual([spec.factions.length,world.cities.filter(c=>c.owner!=='neutral').length,spec.customDocument.officerLibrary.officers.length],expected[i]);
  const faction=spec.factions.at(-1),detail=nationalDetail({scenarioId:id,faction},'officers');
  assert.ok(detail.officers.length&&detail.cities.length);
  const copy=createScenarioDocument(id);
  assert.notEqual(copy.id,spec.customDocument.id);
  copy.officerLibrary.officers[0].name='验证副本';
  assert.notEqual(spec.customDocument.officerLibrary.officers[0].name,'验证副本');
  assert.equal(OFFICER_CATALOG.length,before);
 }
 const original=nationalScenario(packaged[0].id).customDocument;
 assert.equal(nationalLobby(null,{},[original]),home);
 const edited={...original,name:'已编辑的血色衣冠'};
 const both=nationalLobby(null,{},[edited]);
 assert.equal((both.match(/data-action="select-national-scenario"/g)||[]).length,14);
 assert.match(both,/已编辑的血色衣冠/);
 assert.equal(OFFICER_CATALOG.length,before);
});

test('standalone SP11 launch and observer saves retain their own identity without a prior import',()=>{
 const {id}=packaged[0],faction=nationalScenario(id).factions[0];
 try{
  const s=newCampaign(2026,id,faction,{allAI:true});
  assert.equal(s.campaign.allAI,true);
  assert.equal(s.campaign.scenarioId,id);
  assert.equal(s.officerLibrary.officers.find(o=>o.name==='孙武').leadership,100);
  const raw=serializeCampaign(s);
  activateOfficerLibrary();
  assert.equal(serializeCampaign(validateCampaign(JSON.parse(raw))),raw);
 }finally{activateOfficerLibrary();}
});
const path=process.env.S11_EXPORT;
if(path)for(const file of (await readdir(join(path,'JSON'))).sort()){
 test('SP11 import, start, advance and reload '+file,async()=>{
  const source=JSON.parse(await readFile(join(path,'JSON',file),'utf8'));
  const generated=convertS11(source);
  const json=await readFile(join(path,'游戏剧本',file.slice(0,-5)+'-'+generated.name+'.json'),'utf8');
  assert.equal(JSON.stringify(generated),json);
  const entry=packaged.find(s=>s.name===generated.name);
  assert.ok(entry);
  assert.deepEqual(nationalScenario(entry.id).customDocument,generated);
  checkDistribution(source,generated);
  const before=OFFICER_CATALOG.length;
  const {draft}=importScenarioDocument(emptyScenarioLibrary(),JSON.parse(json));
  assert.equal(OFFICER_CATALOG.length,before);
  const id=registerCustomScenario(draft),s=newCampaign(2026,id,draft.factions.at(-1));
  try{
   checkProfiles(source,generated);
   const active=servingPeople(s);
   const originalStaff=source.武将.filter(o=>o.分类==='在仕'&&!['义渠戎王','蜀王','巴王'].includes(o.姓名));
   assert.equal(active.size,originalStaff.length);
   for(const o of originalStaff){
    const u=active.get(slot(o.编号)).unit;
    assert.equal(draft.officers.find(p=>p.id===u.id).faction,'sp11-'+o.势力编号);
    assert.deepEqual([u.name,...OFFICER_STATS.map(([k])=>u[k])],[o.姓名,...OFFICER_STATS.map(([,k])=>Math.max(1,o[k]-10))]);
   }
   for(const [name,status] of [['在野','FREE'],['待登场','NOT_DEBUTED']]){
    assert.equal(s.campaign.domestic.people.filter(p=>p.status===status).length,source.武将.filter(o=>o.分类===name).length);
   }
   const start=s.campaign.day;
   beginExecution(s);
   advanceCampaignDay(s);
   assert.ok(s.campaign.day>start);
   const raw=serializeCampaign(s);
   activateOfficerLibrary();
   assert.equal(serializeCampaign(validateCampaign(JSON.parse(raw))),raw);
  }finally{activateOfficerLibrary();}
 });
}
