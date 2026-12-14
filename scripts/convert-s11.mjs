// Convert local SP11 extracts to independent Scenario Editor documents.
import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {BASE_OFFICER_CATALOG} from '../officer-catalog.mjs';
import {emptyOfficerLibrary} from '../officer-library-data.mjs';
import {nationalWorld} from '../national-scenarios.mjs';
import {S11_SEATS,validateScenarioDocument} from '../scenario-document.mjs';
import {preflightScenario} from '../scenario-preflight.mjs';
import {troopCapacity} from '../troop-capacity.mjs';

const officer=n=>'s11-'+String(n).padStart(3,'0');
const force=n=>'sp11-'+n;
const families={spear:'枪',halberd:'戟',archer:'弩',cavalry:'骑'};
const level=3;
function profile(o,rel,byNumber,story){
 const grades=Object.entries(families).map(([k,z])=>[k,'初熟精极绝'.indexOf(o[z])]);
 const aptitudes=Object.fromEntries(grades.map(([k,v])=>[k,Math.min(v,3)]));
 const type=grades.sort((a,b)=>b[1]-a[1])[0][0];
 const parent=n=>byNumber.has(n)?officer(n):null;
 const list=field=>[...new Set(String(field??'').split(',').filter(Boolean).map(Number)
  .filter(n=>n!==o.编号&&byNumber.has(n)).map(officer))];
 const description=o.特技?'原剧本特技　'+o.特技+'（资料）':'';
 return {id:officer(o.编号),name:o.姓名,courtesy:o.字,leadership:o.统率,force:o.武力,intellect:o.智力,
  politics:o.政治,charm:o.魅力,sex:o.性别==='女'?1:0,personality:['胆小','冷静','刚胆','莽撞'].indexOf(o.性格)+1,
  righteousness:o.义理值+1,compatibility:o.相性,birthYear:null,deathYear:null,type,aptitudes,
  biography:[description,story].filter(Boolean).join('\n'),
  relations:{fatherId:parent(rel.父亲编号),motherId:parent(rel.母亲编号),spouseIds:list(rel.配偶编号),
   swornSiblingIds:list(rel.义兄弟编号),likedIds:list(rel.亲爱编号),dislikedIds:list(rel.厌恶编号)}};
}

export function convertS11(source){
 const meta=source.概要,sourceScenario='all-heroes-251';
 const world=nationalWorld(sourceScenario),places=new Map(world.cities.map(c=>[c.name,c.id]));
 const seats=S11_SEATS.map(name=>places.get(name));
 assert.ok(seats.every(Boolean)&&new Set(seats).size===42,'城池映射不完整');
 const byCity=new Map(source.据点.filter(p=>p.类别==='城市').map(p=>[seats[p.地点编号],p]));
 assert.equal(byCity.size,42);
 const roster=source.武将.filter(o=>['在仕','在野','待登场'].includes(o.分类));
 const byNumber=new Map(roster.map(o=>[o.编号,o]));
 const texts=new Map(source.列传.map(o=>[o.编号,o.列传]));
 const links=new Map(source.关系.map(o=>[o.编号,o]));
 const profiles=roster.map(o=>profile(o,links.get(o.编号),byNumber,texts.get(o.编号)));
 const byId=new Map(profiles.map(o=>[o.id,o]));
 const forces=source.势力.filter(f=>f.城市数>0).map(f=>{
  const lord=byNumber.get(f.君主编号);
  assert.ok(lord?.身份码===0&&lord.势力编号===f.势力编号,'君主与势力不符');
  const hue=f.势力色*2.399963;
  const color='#'+[0,1,2].map(i=>Math.round(119+62*Math.cos(hue+i*2*Math.PI/3)).toString(16)).join('');
  return {id:force(f.势力编号),name:f.国号?f.国号+'·'+f.君主:f.君主,color,
   leaderId:officer(f.君主编号),capitalId:seats[lord.所属编号]};
 });
 // Keep relative years for BCE scenarios, since the native calendar starts at 1.
 const offset=meta.年<1?1-meta.年:0;
 const officers=roster.map(o=>{
  const posting={id:officer(o.编号),cityId:seats[o.所属编号],state:o.分类==='在仕'?'serving':'free'};
  if(posting.state==='serving'){
   posting.faction=force(o.势力编号);
   posting.loyalty=Math.min(100,o.忠诚);
   posting.troops=0;
   if(o.身份码===2)posting.role='governor';
  }else if(o.分类==='待登场')posting.debutDate={year:o.登场年+offset,month:1,day:1};
  return posting;
 });
 const cities=world.cities.map(({id})=>{
  const c=byCity.get(id);
  if(!c)return {id,owner:'neutral'};
  const stationed=officers.filter(o=>o.cityId===id&&o.state==='serving');
  const first=forces.find(f=>f.capitalId===id)?.leaderId;
  const ready=stationed.sort((a,b)=>Number(b.id===first)-Number(a.id===first)||
   byId.get(b.id).leadership-byId.get(a.id).leadership).slice(0,6);
  let manpower=c.士兵;
  for(const o of ready){
   o.troops=Math.min(2500,troopCapacity({...byId.get(o.id),level}),manpower);
   manpower-=o.troops;
  }
  const grain=Math.round(c.粮/10),granary=Math.max(1,Math.ceil(grain/10000)-1);
  return {id,owner:c.势力编号===null?'neutral':force(c.势力编号),gold:c.钱,grain,manpower,buildings:{granary}};
 });
 // Explicitly exclude common officers, including those sharing a name with an SP11 officer.
 for(const u of BASE_OFFICER_CATALOG)officers.push({id:u.id,cityId:seats[0],state:'excluded'});
 const date=offset?'原作公元前'+(-meta.年)+'年，游戏以第1年起算。':'';
 return validateScenarioDocument({format:'sango-scenario',version:2,id:'scenario:sp11-'+meta.剧本号,sourceScenario,
  mapVariant:'s11-sp11',name:meta.剧本号===0?meta.剧本:'血色衣冠·'+meta.剧本,year:meta.年+offset,month:meta.月,day:meta.日,
  description:date+'按本作地图安置42城。原特技仅供查阅，使用本作战法。',kind:'fictional',level,
  officerLibrary:{...emptyOfficerLibrary(),officers:profiles},factions:forces.map(f=>f.id),forces,cities,officers,diplomacy:[]});
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const dir=process.argv[2],out=join(dir,'游戏剧本'),input=join(dir,'JSON');
 const prepared=[];
 for(const file of (await readdir(input)).filter(f=>f.endsWith('.json')).sort()){
  const source=JSON.parse(await readFile(join(input,file),'utf8'));
  const doc=convertS11(source);
  preflightScenario(doc);
  const json=JSON.stringify(doc);
  assert.ok(Buffer.byteLength(json)<=2*1024*1024,'剧本超出编辑器大小限制');
  prepared.push([file.slice(0,-5)+'-'+doc.name.replace(/[\\/:*?"<>|]/g,'_')+'.json',json]);
  console.log(doc.name,doc.forces.length,'势力',doc.officerLibrary.officers.length,'人',Buffer.byteLength(json),'字节');
 }
 assert.ok(prepared.length,'没有找到导出数据');
 await mkdir(out);
 for(const [name,json] of prepared)await writeFile(join(out,name),json,{flag:'wx'});
}
