// Convert local SP11 extracts to independent Scenario Editor documents.
import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {BASE_OFFICER_CATALOG} from '../officer-catalog.mjs';
import {s11Template,s11Identity} from '../data/design/s11-abilities.mjs';
import {S11_THREE_KINGDOMS} from '../data/design/s11-three-kingdoms.mjs';
import {OFFICER_STATS,emptyOfficerLibrary} from '../officer-library-data.mjs';
import {scenarioReport,reportPage} from './s11-report.mjs';
import {s11Rank,gameAptitude,S11_PLAYABLE} from './s11-aptitudes.mjs';
import {s11Life,gameRoster} from './s11-life.mjs';
import {nationalWorld} from '../national-scenarios.mjs';
import {S11_SEATS,validateScenarioDocument} from '../scenario-document.mjs';
import {preflightScenario} from '../scenario-preflight.mjs';
import {troopCapacity} from '../troop-capacity.mjs';

const officer=n=>'s11-'+String(n).padStart(3,'0');
const force=n=>'sp11-'+n;
const families={spear:'枪',halberd:'戟',archer:'弩',cavalry:'骑'};
const level=3;
// One monotone scale across all five attributes. Keep every tie and the largest
// possible score for each lower tier. A real zero remains zero.
function pointScale(roster){
 const tiers=new Set(roster.flatMap(o=>OFFICER_STATS.map(([,k])=>o[k])));
 let ceiling=100;
 const points=new Map();
 for(const n of [...tiers].sort((a,b)=>b-a)){
  assert.ok(Number.isSafeInteger(n)&&n>=0&&n<=120,'属性值无效');
  const score=Math.min(ceiling,n);
  assert.ok(score>=Number(n>0),'分值过多，百分制无法保留所有名次');
  points.set(n,score);
  ceiling=score-1;
 }
 return points;
}
function profile(o,rel,byNumber,story,points){
 const grades=Object.entries(families).map(([k,z])=>[k,s11Rank(o[z])]);
 const aptitudes=Object.fromEntries(grades.map(([k,v])=>[k,gameAptitude(v)]));
 // Equipment changes the combat form, never the default land troop.
 aptitudes.siege=gameAptitude(s11Rank(o.器));
 aptitudes.ship=gameAptitude(s11Rank(o.水));
 const identity={id:officer(o.编号),name:o.姓名},design=s11Template(identity);
 const best=Math.max(...grades.map(([,v])=>v)),ties=grades.filter(([,v])=>v===best).map(([k])=>k);
 const type=ties.includes(design?.family)?design.family:ties[0];
 const parent=n=>byNumber.has(n)?officer(n):null;
 const list=field=>[...new Set(String(field??'').split(',').filter(Boolean).map(Number)
  .filter(n=>n!==o.编号&&byNumber.has(n)).map(officer))];
 const {courtesy,birthYear,deathYear,s11Dates,biography}=s11Life(o,story);
 return {...identity,s11Edition:2,courtesy,
  ...Object.fromEntries(OFFICER_STATS.map(([key,label])=>[key,points.get(o[label])])),
  sex:o.性别==='女'?1:0,personality:['胆小','冷静','刚胆','莽撞'].indexOf(o.性格)+1,
  righteousness:o.义理值+1,compatibility:o.相性,birthYear,deathYear,type,aptitudes,
  biography,s11Dates,
  relations:{fatherId:parent(rel.父亲编号),motherId:parent(rel.母亲编号),spouseIds:list(rel.配偶编号),
   swornSiblingIds:list(rel.义兄弟编号),likedIds:list(rel.亲爱编号),dislikedIds:list(rel.厌恶编号)}};
}

// Ordered areas on the national map. Distant ends of the two chains only
// open after their link (张掖 or 建宁) is staffed by the same owner.
const districts={
 襄平:['平郭'],柳城:['肥如'],蓟:['北平'],南皮:['乐陵','平原'],中山:['井陉'],晋阳:['离石','长子'],
 成乐:['平城'],临淄:['北海','东莱'],邺:['濮阳'],彭城:['下邳','钟离'],谯:['小沛'],寿春:['合肥'],
 汉中:['上庸'],陇西:['天水'],安定:['金城'],武威:['张掖','西平','敦煌'],武昌:['江夏'],庐江:['寻阳'],
 豫章:['柴桑'],宛:['新野'],江陵:['武陵','巴陵'],长沙:['桂阳','零陵'],江州:['涪陵','建宁','云南'],番禺:['龙编']
};
function distribute({world,places,seats,byCity,officers,forces,byId,fixedPosts}){
 const stationed=id=>officers.filter(o=>o.cityId===id&&o.state==='serving');
 const leaders=new Set(forces.map(f=>f.leaderId));
 const movable=o=>!o.role&&!leaders.has(o.id);
 const rank=(a,b)=>Number(leaders.has(b.id))-Number(leaders.has(a.id))||byId.get(b.id).leadership-byId.get(a.id).leadership;
 // 六世遗烈 starts with an empty 齐 settlement. Only use the home city's own officers.
 const qi=forces.find(f=>f.capitalId===places.get('临淄')&&f.leaderId===officer(7));
 const nanpi=places.get('南皮');
 if(qi&&force(byCity.get(nanpi).势力编号)===qi.id&&!stationed(nanpi).length){
  const candidates=stationed(qi.capitalId).filter(movable);
  for(const [n,name] of [[11,'田单'],[2,'鲍叔牙'],[10,'田忌']]){
   const u=candidates.find(o=>o.id===officer(n)&&byId.get(o.id).name===name);
   if(u)u.cityId=nanpi;
  }
 }
 function splitDistrict(id,index,c){
  const staff=stationed(id).sort(rank);
  const possible=districts[S11_SEATS[index]]||[];
  const count=Math.max(0,Math.min(possible.length,Math.floor((staff.length-2)/6),Math.floor(c.士兵/5000)-1));
  const cities=[id,...possible.slice(0,count).map(s=>places.get(s))];
  const mobile=staff.filter(movable);
  const perTown=Math.min(6,Math.floor(staff.length/(count+2)));
  // Keep the senior commander at home. Send a commander, a civil officer
  // and then a balanced share of the remaining officers to each town.
  const administrator=mobile.slice(1).sort((a,b)=>byId.get(b.id).politics-byId.get(a.id).politics)[0];
  const pool=mobile.slice(1).filter(o=>o!==administrator);
  for(let i=0;i<perTown&&count;i++){
   if(i===1)pool.sort((a,b)=>byId.get(b.id).politics-byId.get(a.id).politics);
   if(i===2)pool.sort(rank);
   for(const to of cities.slice(1))pool.shift().cityId=to;
  }
  return cities;
 }
 // SCEN000 has one source treasury per faction. Follow the ruler and his
 // actual garrisons, even when another ruler now holds the old capital.
 const territory=new Map();
 if(fixedPosts){
  for(const f of forces)territory.set(f.id,new Set([f.capitalId]));
  for(const o of officers)if(o.state==='serving')territory.get(o.faction).add(o.cityId);
 }
 const result=new Map();
 for(const [index,id] of seats.entries()){
  const c=byCity.get(id),owner=c.势力编号===null?'neutral':force(c.势力编号);
  const cities=fixedPosts?[...territory.get(owner)]:splitDistrict(id,index,c);
  const count=cities.length-1;
  const slots=fixedPosts?[[6],[3,3],[2,2,2]][count]:[[6],[4,2],[3,2,1],[3,1,1,1]][count];
  // Six field units at most. Leave reserves on both fronts of a three-city start.
  const branchShare=n=>fixedPosts?Math.floor(n*(count===2?3:4)/10):Math.floor(n/(count+2));
  for(const [i,cityId] of cities.entries()){
   assert.ok(cityId&&!result.has(cityId),'城池分配冲突');
   const share=n=>i?branchShare(n):n-count*branchShare(n);
   const grain=share(Math.round(c.粮/10)),granary=Math.max(1,Math.ceil(grain/10000)-1);
   let manpower=share(c.士兵);
   const ready=stationed(cityId).sort(rank).slice(0,slots[i]);
   for(const o of ready){
    o.troops=Math.min(2500,troopCapacity({...byId.get(o.id),level}),manpower);
    manpower-=o.troops;
   }
   result.set(cityId,{id:cityId,owner,gold:share(c.钱),grain,manpower,buildings:{granary}});
  }
 }
 return world.cities.map(({id})=>result.get(id)??{id,owner:'neutral'});
}

export function convertS11(source){
 const meta=source.概要,sourceScenario='all-heroes-251';
 const world=nationalWorld(sourceScenario),places=new Map(world.cities.map(c=>[c.name,c.id]));
 const seats=S11_SEATS.map(name=>places.get(name));
 assert.ok(seats.every(Boolean)&&new Set(seats).size===42,'城池映射不完整');
 const byCity=new Map(source.据点.filter(p=>p.类别==='城市').map(p=>[seats[p.地点编号],p]));
 assert.equal(byCity.size,42);
 const adapted=gameRoster(source);
 const roster=adapted.officers.filter(o=>S11_PLAYABLE.includes(o.分类));
 const byNumber=new Map(roster.map(o=>[o.编号,o]));
 const texts=new Map(source.列传.map(o=>[o.编号,o.列传]));
 const links=new Map(source.关系.map(o=>[o.编号,o]));
 const points=pointScale(roster);
 const profiles=roster.map(o=>profile(o,links.get(o.编号),byNumber,texts.get(o.编号),points));
 const byId=new Map(profiles.map(o=>[o.id,o]));
 const residence=o=>adapted.fixedPosts?places.get(o.驻城):seats[o.所属编号];
 const forces=adapted.forces.filter(f=>f.城市数>0).map(f=>{
  const lord=byNumber.get(f.君主编号);
  assert.ok(lord?.身份码===0&&lord.势力编号===f.势力编号,'君主与势力不符');
  const hue=f.势力色*2.399963;
  const color='#'+[0,1,2].map(i=>Math.round(119+62*Math.cos(hue+i*2*Math.PI/3)).toString(16)).join('');
  return {id:force(f.势力编号),name:f.国号?f.国号+'·'+f.君主:f.君主,color,
   leaderId:officer(f.君主编号),capitalId:residence(lord)};
 });
 // Keep relative years for BCE scenarios, since the native calendar starts at 1.
 const offset=meta.年<1?1-meta.年:0;
 const officers=roster.map(o=>{
  const posting={id:officer(o.编号),cityId:residence(o),state:o.分类==='在仕'?'serving':'free'};
  if(posting.state==='serving'){
   posting.faction=force(o.势力编号);
   posting.loyalty=Math.min(100,o.忠诚);
   posting.troops=0;
   if(o.身份码===2)posting.role='governor';
  }else if(o.分类==='待登场')posting.debutDate={year:o.登场年+offset,month:1,day:1};
  return posting;
 });
 const cities=distribute({world,places,seats,byCity,officers,forces,byId,fixedPosts:adapted.fixedPosts});
 // 调整武将本人的五维，保留原剧本按来源统率分配的驻城与兵力。之后玩家可以自由编辑。
 for(const o of profiles){
  const profile=S11_THREE_KINGDOMS.get(s11Identity(o));
  if(profile)Object.assign(o,profile.ratings);
 }
 const description=adapted.fixedPosts
  ?'秦、两汉、隋、唐、赵宋、明各据三城。四十二方共争天下，六座空城可取，二百五十位在野英才散居各地。'
  :'五维百分制，按人物经历配置特性和战法。按原有城池与驻将分守邻城，共据'+cities.filter(c=>c.owner!=='neutral').length+'城。';
 // Explicitly exclude common officers, including those sharing a name with an SP11 officer.
 for(const u of BASE_OFFICER_CATALOG)officers.push({id:u.id,cityId:seats[0],state:'excluded'});
 const date=offset?'原作公元前'+(-meta.年)+'年，游戏以第1年起算。':'';
 return validateScenarioDocument({format:'sango-scenario',version:2,id:'scenario:sp11-'+meta.剧本号,sourceScenario,
  mapVariant:'s11-sp11',name:meta.剧本号===0?meta.剧本:'血色衣冠·'+meta.剧本,year:meta.年+offset,month:meta.月,day:meta.日,
  description:date+description,kind:'fictional',level,
  officerLibrary:{...emptyOfficerLibrary(),officers:profiles},factions:forces.map(f=>f.id),forces,cities,officers,diplomacy:[]});
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const dir=process.argv[2],out=join(dir,'游戏剧本'),input=join(dir,'JSON');
 const prepared=[],reports=[];
 for(const file of (await readdir(input)).filter(f=>f.endsWith('.json')).sort()){
  const source=JSON.parse(await readFile(join(input,file),'utf8'));
  const doc=convertS11(source);
  preflightScenario(doc);
  reports.push(scenarioReport(doc,source));
  const json=JSON.stringify(doc);
  assert.ok(Buffer.byteLength(json)<=2*1024*1024,'剧本超出编辑器大小限制');
  prepared.push([file.slice(0,-5)+'-'+doc.name.replace(/[\\/:*?"<>|]/g,'_')+'.json',json]);
  console.log(doc.name,doc.forces.length,'势力',doc.officerLibrary.officers.length,'人',Buffer.byteLength(json),'字节');
 }
 assert.ok(prepared.length,'没有找到导出数据');
 await mkdir(out);
 for(const [name,json] of prepared)await writeFile(join(out,name),json,{flag:'wx'});
 await writeFile(join(dir,'武将与城池配置.html'),reportPage(reports),{flag:'wx'});
}
