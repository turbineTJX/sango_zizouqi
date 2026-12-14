import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {convertS11} from '../scripts/convert-s11.mjs';
import {emptyOfficerLibrary,newOfficerDocument,validateOfficerLibrary,validateOfficerSnapshot} from '../officer-library-data.mjs';
import {OFFICER_CATALOG,emptyRelations,activateOfficerLibrary} from '../officer-catalog.mjs';
import {nationalWorld,registerCustomScenario} from '../national-scenarios.mjs';
import {nationalLobby} from '../national-lobby.mjs';
import {validateScenarioDocument} from '../scenario-document.mjs';
import {emptyScenarioLibrary,importScenarioDocument} from '../scenario-library.mjs';
import {newCampaign,serializeCampaign,validateCampaign,beginExecution,advanceCampaignDay} from '../strategic-campaign.mjs';
import {servingPeople} from '../talent-core.mjs';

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
 const sample={字:'',性别:'男',性格:'冷静',相性:12,义理值:3,统率:80,武力:100,智力:110,政治:85,魅力:90,忠诚:150,枪:'熟',戟:'精',弩:'绝',骑:'初'};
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
 assert.equal(d.officerLibrary.officers[0].aptitudes.archer,3);
 assert.equal(d.officerLibrary.officers[0].intellect,110);
 assert.deepEqual(d.officerLibrary.officers[0].relations.likedIds,['s11-001']);
 assert.throws(()=>validateScenarioDocument({...d,mapVariant:undefined}),/主城/);
 assert.throws(()=>validateScenarioDocument({...d,mapVariant:'other'}));
});

const path=process.env.S11_EXPORT;
if(path)for(const file of (await readdir(join(path,'JSON'))).sort()){
 test('SP11 import, start, advance and reload '+file,async()=>{
  const source=JSON.parse(await readFile(join(path,'JSON',file),'utf8'));
  const generated=convertS11(source);
  const json=await readFile(join(path,'游戏剧本',file.slice(0,-5)+'-'+generated.name+'.json'),'utf8');
  assert.equal(JSON.stringify(generated),json);
  const before=OFFICER_CATALOG.length;
  const {draft}=importScenarioDocument(emptyScenarioLibrary(),JSON.parse(json));
  assert.equal(OFFICER_CATALOG.length,before);
  const id=registerCustomScenario(draft),s=newCampaign(2026,id,draft.factions.at(-1));
  try{
   const active=servingPeople(s);
   assert.equal(active.size,source.武将.filter(o=>o.分类==='在仕').length);
   for(const o of source.武将.filter(o=>o.分类==='在仕')){
    const u=active.get('s11-'+String(o.编号).padStart(3,'0')).unit;
    assert.deepEqual([u.name,u.leadership,u.force,u.intellect,u.politics,u.charm],[o.姓名,o.统率,o.武力,o.智力,o.政治,o.魅力]);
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
