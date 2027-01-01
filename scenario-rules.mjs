import {NATIONAL_SCENARIO_DESIGNS,BUILTIN_PERSONNEL_EXCLUSIONS,HAN_DEBUT_FLOORS,HAN_LAST_YEARS,HAN_COURT_DEBUT_AGES} from './data/design/national-scenarios.mjs';
import {REGIONAL_BY_ID} from './data/design/han-regional.mjs';
import {REFERENCE_SCENARIO} from './data/design/reference-scenario.mjs';
import {officerLibraryCatalog} from './officer-catalog.mjs';
import {validateOfficerSnapshot,emptyOfficerLibrary} from './officer-library-data.mjs';
import {CITY_DESIGNS} from './data/design/cities.mjs';
import {NATIONAL_ROAD_DESIGNS} from './data/design/roads.mjs';
import {canEquip,equipmentCost} from './troop-equipment.mjs';
import {BUILDING_DESIGNS} from './data/design/buildings.mjs';
import TECHNOLOGIES from './data/design/technologies.mjs';
import {CITY_TECHNOLOGY_PROFILES} from './data/design/city-technologies.mjs';
import {DOMESTIC_DIRECTIONS} from './data/design/domestic-actions.mjs';
import {ECONOMY_RULES} from './data/design/economy-rules.mjs';
import {MERIT_RULES} from './data/design/progression.mjs';
import {troopCapacity} from './troop-capacity.mjs';
import {isMainCity} from './city-classification.mjs';
import {validScenarioDate,scenarioDateNumber,scenarioDateDay,scenarioStartDay} from './scenario-date.mjs';

// Validation only accepts original map sources, independent of snapshots registered by a game.
export const referenceFaction=n=>n===1?'cao':n===8?'yuan':n?`force-${n}`:'neutral';
const referencePeople=new Map(REFERENCE_SCENARIO.people.map(p=>[p.sourceId,p]));
export const referencePerson=sourceId=>referencePeople.get(sourceId);
export const scenarioDebutYear=u=>u.sourceKind==='common'?referencePerson(u.sourceId)?.debutYear??u.profileSource?.yearAvailable:REGIONAL_BY_ID[u.id]?.from??u.profileSource?.yearAvailable;
// Authored campaigns and their editor copies carry explicit dates. Apply the
// Han chronology only while constructing a built-in historical opening.
export function scenarioOfficerWindow(spec,u){
 const han=spec.layout==='historical'&&!spec.customDocument&&u.sourceKind==='common';
 const opening=spec.customDocument?.sourceScenario??spec.sourceScenario??spec.id;
 const age=u.sourceKind==='common'?(HAN_COURT_DEBUT_AGES[opening]?.[u.sourceId]??16):16;
 const from=Math.max(u.birthYear?u.birthYear+age:1,scenarioDebutYear(u)||spec.year,han?HAN_DEBUT_FLOORS[u.sourceId]||1:1);
 const death=Math.min(u.deathYear||Infinity,han?HAN_LAST_YEARS[u.sourceId]||Infinity:Infinity);
 const through=spec.layout==='historical'&&!spec.customDocument?REGIONAL_BY_ID[u.id]?.through??Infinity:Infinity;
 return {from,death,through};
}
export function scenarioOfficerEligible(spec,u){
 if(!['common','custom'].includes(u.sourceKind)||spec.officerExclusions?.includes(u.sourceId))return false;
 if(spec.kind==='fictional')return true;
 const {from,death,through}=scenarioOfficerWindow(spec,u);
 return from<=spec.year&&spec.year<=Math.min(death,through);
}
export const NATIONAL_SCENARIOS=Object.freeze(NATIONAL_SCENARIO_DESIGNS.map(spec=>({...spec,officerExclusions:[...BUILTIN_PERSONNEL_EXCLUSIONS,...(spec.officerExclusions||[])],factions:spec.factions|| (spec.layout==='reference'?REFERENCE_SCENARIO.forces.map(f=>referenceFaction(f.sourceId)):Object.keys(spec.cityGroups).filter(id=>id!=='neutral'))})));

// SP11 city index -> a unique site on the game's Han map. The province and
// roads stay with the destination. The 42 source cities all count as cities.
export const S11_SEATS=Object.freeze((
 '襄平 柳城 蓟 南皮 中山 晋阳 邺 临淄 彭城 谯 寿春 陈留 成乐 许昌 汝南 番禺 宛 长安 绥方 安定 陇西 武威 '+
 '建业 吴 京口 庐江 武昌 平阳 广陵 襄阳 江陵 长沙 豫章 洛阳 临川 永安 汉中 梓潼 江州 成都 侯官 会稽'
).split(' '));
export function scenarioTown(document,town){
 if(document?.mapVariant!=='s11-sp11'||town?.citySize!=='small')return town;
 // The distributed opening also seats rulers in Feiru and Fuling. Only the
 // opening document determines a capital's size, never a later relocation.
 if(!S11_SEATS.includes(town.name)&&!document.forces?.some(f=>f.capitalId===town.id))return town;
 return {...town,citySize:'large',subtitle:town.province+' · 主城'};
}

export const SCENARIO_TECHS=Object.fromEntries(TECHNOLOGIES.records.map(t=>[t.id,{name:t.name,...t.parameters}]));
export const SCENARIO_BUILDINGS=BUILDING_DESIGNS;
export const SCENARIO_DUTIES=DOMESTIC_DIRECTIONS;
export const SCENARIO_STATES={serving:'在仕',free:'在野',captive:'被俘',dead:'死亡',excluded:'不登场'};
const towns=CITY_DESIGNS.filter(c=>c.kind==='city'),fail=(ok,message)=>{if(!ok)throw Error(message);};
// A river city or a city with a direct approach to a port can outfit ships.
// Use the same geography for the editor, opening checks and actual campaign.
const ports=new Set(CITY_DESIGNS.filter(c=>c.kind==='port').map(c=>c.id));
const waterside=new Set(['atlas-pengcheng','atlas-fuling','atlas-yuzhang','atlas-panyu','atlas-longbian','atlas-wuchang','atlas-zhongli','atlas-hefei','atlas-guangling','atlas-jingkou','atlas-houguan','atlas-xunyang','atlas-baling','atlas-linchuan']);
export const scenarioWater=c=>c.kind==='port'||[9,11,23,24,25,26,27,28,30,31,32,33,34,35,36,39].includes(c.sourceId)||waterside.has(c.id)||
 c.kind==='city'&&NATIONAL_ROAD_DESIGNS.some(([a,b])=>a===c.id&&ports.has(b)||b===c.id&&ports.has(a));

export function openingShipQuote(d,o){
 const c=d.cities.find(c=>c.id===o.cityId),town=scenarioTown(d,towns.find(t=>t.id===o.cityId));
 if(!c||!town)return {error:'须先选择驻城'};
 if(o.state!=='serving'||!(o.troops>0))return {error:'须在仕并有现役兵'};
 if(scenarioDateDay(d,o.debutDate)>scenarioStartDay(d))return {error:'须在开局时已登场'};
 const site={...town,water:scenarioWater(town),domestic:{techs:c.techs||[]}};
 if(!canEquip(site,'ship'))return {error:town.name+'没有可用水域'};
 const gold=c.gold??ECONOMY_RULES.opening.gold[town.citySize==='small'?'small':'large'];
 // Opening consolidation sends the wounded to the city's infirmary before outfitting.
 const cost=equipmentCost({ship:'ship'},null,o.troops,site);
 return {name:town.name,gold,cost};
}
const text=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[<>\x00-\x1f]/.test(v);
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
export const scenarioPeople=d=>officerLibraryCatalog(d.officerLibrary||emptyOfficerLibrary());
export const scenarioForce=(d,id)=>d.forces.find(f=>f.id===id);
export function scenarioLocalBuildingLimit(c,key,document){
 const p=ECONOMY_RULES.development,b=BUILDING_DESIGNS[key];
 const limit=p.economicBuildings.includes(key)?p.localLevels[p.richCities.includes(c.id)?'rich':scenarioTown(document,towns.find(t=>t.id===c.id))?.citySize==='small'?'small':'large']:p.localLevels.infrastructure;
 return b.maximumLevel?Math.min(b.maximumLevel,limit):limit;
}
export function scenarioTechnologyAllowed(cityId,id){
 const p=CITY_TECHNOLOGY_PROFILES[cityId],t=SCENARIO_TECHS[id];
 return !!p&&!!t&&(!t.affinity||p.affinities.includes(t.affinity))&&(!t.troopId||p.troops.includes(t.troopId));
}
export function scenarioDocumentErrors(d){
 const errors=[],people=new Map(scenarioPeople(d).map(u=>[u.id,u])),cities=new Map(d.cities.map(c=>[c.id,c]));
 if(!text(d.name,50))errors.push('请填写剧本名称（最多50字）');
 if(!validScenarioDate(d))errors.push('起始日期须为1～9999年、1～12月、1～30日');
 if(!integer(d.level,1,10))errors.push('初始等级须为1～10');
 for(const c of d.cities){
  for(const key of ['gold','grain','manpower'])if(c[key]!==undefined&&!integer(c[key],0,10000000))errors.push('城市资源须为0～10000000的整数');
  if(c.order!==undefined&&!integer(c.order,0,100))errors.push('治安须为0～100');
  for(const [key,n]of Object.entries(c.buildings||{}))if(!integer(n,0,scenarioLocalBuildingLimit(c,key,d)))errors.push(towns.find(t=>t.id===c.id).name+'的'+BUILDING_DESIGNS[key].name+'等级超出本城上限');
  for(const id of c.techs||[])if(!scenarioTechnologyAllowed(c.id,id)||!SCENARIO_TECHS[id].prerequisites.every(p=>c.techs.includes(p)))errors.push(towns.find(t=>t.id===c.id).name+'的科技资质或前置不满足');
  if(c.wallIntegrity!==undefined&&!integer(c.wallIntegrity,0,100))errors.push('城防完好率须为0～100');
 }
 for(const f of d.forces){
  const leader=d.officers.find(o=>o.id===f.leaderId&&o.faction===f.id&&o.state==='serving');
  if(!text(f.name,20)||!/^#[0-9a-f]{6}$/i.test(f.color))errors.push('势力名称或旗色无效');
  if(!d.cities.some(c=>c.owner===f.id&&isMainCity(scenarioTown(d,towns.find(t=>t.id===c.id)))))errors.push(f.name+'没有主城，开局势力必须至少占有一座主城');
  if(!leader||leader.cityId!==f.capitalId||scenarioDateDay(d,leader.debutDate)>scenarioStartDay(d))errors.push('请将'+f.name+'君主安排在本城并于开局前登场');
  if(cities.get(f.capitalId)?.owner!==f.id)errors.push(f.name+'的本城归属不符');
 }
 const governors=new Set(),shipCosts=new Map();
 for(const o of d.officers){
  const u=people.get(o.id),name=u.name,level=o.level??d.level;
  if(o.state==='serving'&&cities.get(o.cityId)?.owner!==o.faction)errors.push(name+'的驻城不属于本势力');
  if(o.state==='captive'&&(!o.captor||o.captor===o.faction||cities.get(o.cityId)?.owner!==o.captor))errors.push(name+'的关押城或俘获势力无效');
  const available=o.debutDate?{...d,year:Math.max(d.year,o.debutDate.year)}:d;
  if(!['dead','excluded'].includes(o.state)&&!scenarioOfficerEligible(available,u))errors.push(name+'不符合登场年代');
  if(!integer(level,1,10))errors.push(name+'的等级须为1～10');
  const meritMax=level<10?MERIT_RULES.costs[level-1]-1:100000000;
  if(o.merit!==undefined&&!integer(o.merit,0,meritMax))errors.push(name+'的功绩余量超出本级范围');
  if(o.loyalty!==undefined&&!integer(o.loyalty,0,100))errors.push(name+'的忠诚设定无效');
  if((o.troops!==undefined&&!integer(o.troops,0,100000))||(o.wounded!==undefined&&!integer(o.wounded,0,100000))||(o.troops||0)+(o.wounded||0)>troopCapacity({...u,level}))errors.push(name+'的现役及伤兵超过带兵上限');
  if(o.ship){
   const quote=openingShipQuote(d,o);
   if(quote.error)errors.push(name+'无法配船，'+quote.error);
   else shipCosts.set(o.cityId,{...quote,cost:quote.cost+(shipCosts.get(o.cityId)?.cost??0)});
  }
  if(o.state!=='serving'&&((o.troops||0)>0||(o.wounded||0)>0))errors.push(name+'未在仕，不能带有兵员');
  for(const date of [o.debutDate,o.freeDate])if(date&&!validScenarioDate(date))errors.push(name+'的日期无效');
  if(o.debutDate&&o.freeDate&&scenarioDateNumber(o.freeDate)<scenarioDateNumber(o.debutDate))errors.push(name+'的在野日期不能早于登场日期');
  if(o.freeDate&&o.state!=='free')errors.push(name+'只有在野身份可设置在野日期');
  if(o.state==='serving'&&o.role==='governor'){if(governors.has(o.cityId))errors.push('同一城只能指定一名太守');governors.add(o.cityId);}
  if(o.role&&o.state!=='serving')errors.push(name+'未在仕，不能预设任职');
 }
 for(const {name,gold,cost} of shipCosts.values()){
  if(cost>gold)errors.push(name+'开局配船共需 '+cost+' 金，城库有 '+gold+' 金，还差 '+(cost-gold)+' 金');
 }
 if(new Set(d.forces.map(f=>f.leaderId)).size!==d.forces.length)errors.push('同一武将不能担任两个势力的君主');
 for(const r of d.diplomacy)if(!integer(r.relation,0,100)||!integer(r.days,1,36000))errors.push('外交关系须为0～100，期限须为1～36000天');
 if(!d.factions.length)errors.push('请至少保留一个势力');
 return [...new Set(errors)];
}
export function validateScenarioDocument(input,{playable=true}={}){
 fail(input?.format==='sango-scenario'&&input.version===2,'剧本版本不兼容，请使用第2版剧本');
 const {id,sourceScenario,name,description='',year,month,day,kind,level,factions,forces,cities,officers,diplomacy=[],officerLibrary=emptyOfficerLibrary()}=input;
 fail(typeof id==='string'&&/^scenario:[a-zA-Z0-9-]{1,80}$/.test(id),'剧本编号无效');
 fail(NATIONAL_SCENARIOS.some(s=>s.id===sourceScenario),'来源剧本无效');
 fail(typeof name==='string'&&name.length<=50&&!/[<>\x00-\x1f]/.test(name)&&typeof description==='string'&&description.length<=500&&!/[<>\x00-\x08]/.test(description),'名称限50字，说明限500字');
 fail([year,month,day,level].every(Number.isFinite)&&['historical','fictional'].includes(kind),'年代或人物范围无效');
 const library=validateOfficerSnapshot(officerLibrary),people=new Map(officerLibraryCatalog(library).map(u=>[u.id,u]));
 fail(Array.isArray(factions)&&factions.length<=64&&new Set(factions).size===factions.length&&factions.every(f=>typeof f==='string'&&f!=='neutral'&&/^[a-z][a-z0-9-]{0,90}$/.test(f)),'势力列表无效');
 fail(Array.isArray(forces)&&forces.length===factions.length&&new Set(forces.map(f=>f?.id)).size===forces.length,'势力定义不完整或重复');
 for(const f of forces)fail(f&&factions.includes(f.id)&&typeof f.name==='string'&&f.name.length<=20&&!/[<>\x00-\x1f]/.test(f.name)&&typeof f.color==='string'&&people.has(f.leaderId)&&towns.some(c=>c.id===f.capitalId),'势力君主或本城无效');
 fail(Array.isArray(cities)&&cities.length===towns.length&&new Set(cities.map(c=>c?.id)).size===towns.length,'城市数量或编号无效');
 for(const c of cities){
  fail(c&&towns.some(t=>t.id===c.id)&&(c.owner==='neutral'||factions.includes(c.owner)),'城市或归属无效');
  for(const key of ['gold','grain','manpower','order','wallIntegrity'])fail(c[key]===undefined||Number.isFinite(c[key]),'城市数值无效');
  fail(!c.buildings||typeof c.buildings==='object'&&!Array.isArray(c.buildings)&&Object.entries(c.buildings).every(([k,n])=>Object.hasOwn(BUILDING_DESIGNS,k)&&Number.isFinite(n)),'城市设施无效');
  fail(!c.techs||Array.isArray(c.techs)&&new Set(c.techs).size===c.techs.length&&c.techs.every(id=>Object.hasOwn(SCENARIO_TECHS,id)),'城市科技无效');
 }
 fail(Array.isArray(officers)&&officers.length<=people.size&&new Set(officers.map(o=>o?.id)).size===officers.length,'武将重复或人数无效');
 for(const o of officers){
  fail(o&&people.has(o.id)&&SCENARIO_STATES[o.state]&&towns.some(c=>c.id===o.cityId),'武将、身份或驻地无效');
  fail(['serving','captive'].includes(o.state)?factions.includes(o.faction):o.faction===null||o.faction===undefined,'武将所属势力无效');
  fail(!o.captor||factions.includes(o.captor),'俘获势力无效');
  fail(!o.role||o.role==='governor'||Object.hasOwn(DOMESTIC_DIRECTIONS,o.role),'开局任职无效');
  for(const k of ['level','merit','loyalty','troops','wounded'])fail(o[k]===undefined||Number.isFinite(o[k]),'武将初始数值无效');
  fail(o.ship===undefined||o.ship==='ship','开局舟船无效');
  fail(!o.type||['spear','halberd','cavalry','archer'].includes(o.type),'初始兵种无效');
  for(const v of [o.debutDate,o.freeDate])fail(!v||typeof v==='object'&&[v.year,v.month,v.day].every(Number.isFinite),'人物日期无效');
 }
 fail(Array.isArray(diplomacy)&&diplomacy.length<=2016,'外交配置无效');
 const pairs=new Set();for(const r of diplomacy){const key=[r.a,r.b].sort().join(':');fail(factions.includes(r.a)&&factions.includes(r.b)&&r.a!==r.b&&!pairs.has(key)&&['war','neutrality','peace','nonaggression','alliance'].includes(r.state)&&[r.relation,r.days].every(Number.isFinite),'外交对象、状态或重复关系无效');pairs.add(key);}
 const d={format:'sango-scenario',version:2,id,sourceScenario,name:name.trim(),description,year,month,day,kind,level,officerLibrary:library,factions:[...factions],forces:forces.map(({id,name,color,leaderId,capitalId})=>({id,name,color,leaderId,capitalId})),cities:cities.map(c=>({id:c.id,owner:c.owner,...Object.fromEntries(['gold','grain','manpower','order','wallIntegrity','buildings','techs'].filter(k=>c[k]!==undefined).map(k=>[k,structuredClone(c[k])]))})),officers:officers.map(o=>Object.fromEntries(['id','state','faction','cityId','level','merit','loyalty','troops','wounded','type','ship','role','debutDate','freeDate','captor'].filter(k=>o[k]!==undefined).map(k=>[k,structuredClone(o[k])]))),diplomacy:diplomacy.map(({a,b,state,relation,days})=>({a,b,state,relation,days}))};
 if(input.mapVariant!==undefined){
  fail(input.mapVariant==='s11-sp11'&&library.officers.some(o=>o.id.startsWith('s11-')),'剧本地图与人物库不匹配');
  d.mapVariant=input.mapVariant;
 }
 if(playable){const errors=scenarioDocumentErrors(d);fail(!errors.length,errors.slice(0,6).join('；'));}
 return d;
}
export function scenarioRuntimeId(document){
 const raw=JSON.stringify(validateScenarioDocument(document));let a=2166136261,b=5381;
 for(let i=0;i<raw.length;i++){a=Math.imul(a^raw.charCodeAt(i),16777619);b=Math.imul(b,33)^raw.charCodeAt(i);}
 return 'custom-play:'+document.id.slice(9)+':'+(a>>>0).toString(16)+'-'+(b>>>0).toString(16);
}
