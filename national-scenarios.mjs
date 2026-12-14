import {buildRoadNetwork} from './road-network.mjs';
import {NATIONAL_MAP as MAP_SOURCE} from './data/national-map.mjs';
import {CITY_DESIGNS} from './data/design/cities.mjs';
import {NATIONAL_ROAD_DESIGNS} from './data/design/roads.mjs';
import {ATLAS_CITY_ADDITIONS} from './data/design/atlas-cities.mjs';
import {NATIONAL_SCENARIO_DESIGNS,SP11_OPENINGS,EXTRA_FACTION_DESIGNS,ATLAS_SCENARIO_ANCHORS,BUILTIN_PERSONNEL_EXCLUSIONS} from './data/design/national-scenarios.mjs';
import {SP11_PEOPLE,SP11_EXCLUDED} from './data/design/s11-openings.mjs';
import {REFERENCE_SCENARIO} from './data/design/reference-scenario.mjs';
import {REGIONAL_BY_ID} from './data/design/han-regional.mjs';
const NATIONAL_MAP={...MAP_SOURCE,cities:CITY_DESIGNS,roads:NATIONAL_ROAD_DESIGNS};
export const NATIONAL_MAP_COUNTS=Object.fromEntries(['city','gate','port'].map(kind=>[kind,CITY_DESIGNS.filter(c=>c.kind===kind).length]));
import {OFFICER_CATALOG} from './officer-catalog.mjs';
import {validateScenarioDocument,scenarioRuntimeId,scenarioPeople,scenarioTown} from './scenario-document.mjs';
import {attachFactionTable,registerRuntimeFaction} from './faction-registry.mjs';
import {scenarioDateDay,scenarioStartDay} from './scenario-date.mjs';
import {factionHasMainCity} from './city-classification.mjs';

const referenceFaction=n=>n===1?'cao':n===8?'yuan':n?`force-${n}`:'neutral';
const referencePeople=new Map(REFERENCE_SCENARIO.people.map(p=>[p.sourceId,p]));
export const scenarioDebutYear=u=>u.sourceKind==='common'?referencePeople.get(u.sourceId)?.debutYear??u.profileSource?.yearAvailable:REGIONAL_BY_ID[u.id]?.from??u.profileSource?.yearAvailable;
const personDebutYear=(spec,u)=>Math.max((u.birthYear||spec.year-16)+16,scenarioDebutYear(u)||spec.year);
const availableYear=(spec,u)=>Math.max(spec.year,personDebutYear(spec,u));
const extraFactions=Object.fromEntries(Object.entries(EXTRA_FACTION_DESIGNS).map(([id,{leaderName,...f}])=>{
 const leader=OFFICER_CATALOG.find(u=>u.sourceKind==='common'&&u.name===leaderName);if(!leader)throw Error('剧本君主不在公共人物库：'+leaderName);
 return [id,{...f,leaderSourceId:leader.sourceId}];
}));
const sourceFactions=Object.fromEntries(REFERENCE_SCENARIO.forces.map(f=>{const id=referenceFaction(f.sourceId);return [id,{...NATIONAL_MAP.forces[id],name:f.name,short:f.name.slice(0,1),leaderSourceId:f.leaderSourceId}];}));
export const NATIONAL_FACTIONS={...NATIONAL_MAP.forces,...sourceFactions,...extraFactions};
attachFactionTable(NATIONAL_FACTIONS);
export const NATIONAL_SCENARIOS=Object.freeze(NATIONAL_SCENARIO_DESIGNS.map(spec=>({...spec,officerExclusions:[...BUILTIN_PERSONNEL_EXCLUSIONS,...(spec.officerExclusions||[])],factions:spec.factions|| (spec.layout==='reference'?REFERENCE_SCENARIO.forces.map(f=>referenceFaction(f.sourceId)):Object.keys(spec.cityGroups))})));
// The seven reference layouts remain the only legal map sources. Packaged
// documents are additional playable entries and editable templates.
const packaged=new Map(SP11_OPENINGS.map(row=>[row.runtimeId,row]));
export const BUILTIN_SCENARIOS=Object.freeze([...NATIONAL_SCENARIOS,
 ...SP11_OPENINGS.map(({runtimeId:id,opening:{name,year,kind}})=>Object.freeze({id,name,year,kind,series:'血色衣冠'}))
]);
function installOpening({runtimeId,opening,profiles}){
 const officers=profiles.map(p=>Array.isArray(p)?{...SP11_PEOPLE[p[0]],relations:p[1]}:SP11_PEOPLE[p]);
 const id=registerCustomScenario({...opening,officers:[...opening.officers,...SP11_EXCLUDED],
  officerLibrary:{format:'sango-officer-library',version:1,officers}});
 if(id!==runtimeId)throw Error('内置剧本校验失败：'+opening.name);
 return customScenarios.get(id);
}
// Audit-only scenario inputs are registered explicitly by a headless harness.
// They do not enter the game lobby, replace an original scenario, or change any
// movement/economy/combat rule. Save validation uses the same registered map.
const auditScenarios=new Map();
const freezeAudit=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(freezeAudit);Object.freeze(value);}return value;};
export function registerCampaignAuditScenario(input){
 const {spec,world,roster,talentIds}=structuredClone(input);
 const check=(ok,message)=>{if(!ok)throw Error('局部战略验证输入无效：'+message);};
 check(/^audit-local-[a-z0-9-]+$/.test(spec?.id)&&!nationalScenario(spec.id),'编号已存在或不属于验证空间');
 check(spec.auditOnly===true&&spec.rosterDistribution==='reference'&&spec.kind==='historical'&&Number.isSafeInteger(spec.year),'剧本元数据');
 check(Array.isArray(spec.factions)&&spec.factions.length>=2&&new Set(spec.factions).size===spec.factions.length&&spec.factions.every(f=>NATIONAL_FACTIONS[f]),'势力');
 check(Array.isArray(world?.cities)&&world.cities.length>=2&&world.cities.length<=12,'城市数量');
 const source=nationalWorld(spec.sourceScenario),cities=new Map(source.cities.map(c=>[c.id,c])),nodes=new Map(source.junctions.map(n=>[n.id,n]));
 check(new Set(world.cities.map(c=>c.id)).size===world.cities.length,'重复城市');
 for(const c of world.cities){const original=cities.get(c.id);check(original&&spec.factions.includes(c.owner)&&JSON.stringify({...c,owner:original.owner})===JSON.stringify(original),'城市必须保留原始公共地理');}
 check(spec.factions.every(f=>factionHasMainCity(world,f)),'势力缺少初始主城');
 check(Array.isArray(world.junctions)&&world.junctions.every(n=>JSON.stringify(n)===JSON.stringify(nodes.get(n.id))),'节点');
 const ids=new Set([...world.cities,...world.junctions].map(n=>n.id)),edgeKey=e=>[...e].sort().join(':');
 check(Array.isArray(world.roads)&&world.roads.length&&world.roads.every(e=>e.length===2&&e.every(id=>ids.has(id))&&source.roads.some(x=>JSON.stringify(x)===JSON.stringify(e))),'道路不得新增或穿过范围外城市');
 check(new Set(world.roads.map(edgeKey)).size===world.roads.length,'重复道路');
 check(Object.keys(world.roadSegments).length===world.roads.length&&world.roads.every(e=>JSON.stringify(world.roadSegments[edgeKey(e)])===JSON.stringify(source.roadSegments[edgeKey(e)])),'路程、地形与通道保持原样');
 const reached=new Set([world.cities[0].id]);let changed=true;while(changed){changed=false;for(const [a,b]of world.roads)if(reached.has(a)!==reached.has(b)){reached.add(a);reached.add(b);changed=true;}}
 check(ids.size===reached.size,'局部地图须连通');
 check(Array.isArray(roster)&&new Set(roster.map(o=>o.id)).size===roster.length&&roster.every(o=>OFFICER_CATALOG.some(u=>u.id===o.id&&scenarioOfficerEligible(spec,u))&&world.cities.some(c=>c.id===o.cityId&&c.owner===o.faction)),'真实人员与所属城');
 check(spec.factions.every(f=>roster.some(o=>o.faction===f&&OFFICER_CATALOG.find(u=>u.id===o.id)?.sourceId===NATIONAL_FACTIONS[f].leaderSourceId)),'各势力须有实际君主');
 check(Array.isArray(talentIds)&&new Set(talentIds).size===talentIds.length&&talentIds.every(id=>OFFICER_CATALOG.some(u=>u.id===id)),'在野人员范围');
 const entry=freezeAudit({spec,world,roster,talentIds});auditScenarios.set(spec.id,entry);return spec.id;
}
const customScenarios=new Map();
export function registerCustomScenario(input){
 const document=validateScenarioDocument(input),id=scenarioRuntimeId(document),existing=customScenarios.get(id);
 if(existing){if(JSON.stringify(existing.customDocument)!==JSON.stringify(document))throw Error('剧本快照编号冲突');return id;}
 const base=NATIONAL_SCENARIOS.find(s=>s.id===document.sourceScenario);
 const suffix=id.split(':').at(-1),factionMap=Object.fromEntries(document.factions.map(f=>[f,'scenario-'+suffix+'-'+f]));
 const people=new Map(scenarioPeople(document).map(u=>[u.id,u]));
 for(const f of document.forces)registerRuntimeFaction(factionMap[f.id],{name:f.name,short:f.name.slice(0,1),color:f.color,leaderId:f.leaderId,leaderSourceId:people.get(f.leaderId).sourceId,capitalId:f.capitalId});
 customScenarios.set(id,freezeAudit({...structuredClone(base),id,name:document.name,year:document.year,month:document.month,day:document.day,kind:document.kind,era:document.description||'自建剧本',factions:document.factions.map(f=>factionMap[f]),factionMap,rosterDistribution:'reference',customDocument:document}));return id;
}
export function nationalScenario(id){
 const spec=NATIONAL_SCENARIOS.find(s=>s.id===id)||auditScenarios.get(id)?.spec||customScenarios.get(id);
 if(spec)return spec;
 const row=packaged.get(id);
 return row&&installOpening(row);
}
// A validated world may cross into a fresh worker or return from an archive
// worker. Each realm needs the scenario and its factions before using the world.
export function restoreCustomScenario(campaign){
 if(campaign?.scenarioDocument&&!customScenarios.has(campaign.scenarioId)){
  if(registerCustomScenario(campaign.scenarioDocument)!==campaign.scenarioId)throw Error('剧本快照与存档不匹配');
 }
}
// Talent uses catalogue dates only in historical campaigns. No fabricated dates
// or locations are assigned to the timeless heroes scenario.
export function talentScenarioEntry(id,u,cities){
 const spec=nationalScenario(id),historical=spec&&spec.kind!=='fictional';
 const year=historical?availableYear(spec,u):null;
 const earliestTurn=year===null?null:Math.max(0,(year-spec.year)*36);
 const source=referencePeople.get(u.sourceId)?.citySourceId??u.profileSource?.BelongCity;
 const city=u.randomProfile?cities.find(c=>c.id===u.randomProfile.cityId):cities.find(c=>c.sourceId===source&&c.kind==='city');
 return {autoEligible:(u.sourceKind==='common'||u.sourceKind==='custom')&&u.profileSource.description>0&&!spec?.officerExclusions?.includes(u.sourceId)&&(!spec?.auditOnly||auditScenarios.get(id).talentIds.includes(u.id)),activityCityIds:city?[city.id]:[],earliestTurn,latestTurn:earliestTurn};
}
const key=n=>NATIONAL_MAP.cities.find(c=>c.sourceId===n).id;
const guanduOwners={};
for(const [owner,ids] of Object.entries({cao:[8,9,10,11,12,13,14,16,17,18],yuan:[2,3,4,5,6,7],'force-13':[1],'force-2':[15],'force-4':[20,21,22],sunce:[23,24,25,26,27],'force-7':[19,28,29,30,31,32,33,34,35],liuzhang:[36,38,39,40,41,42],'force-10':[37]}))for(const id of ids)guanduOwners[key(id)]=owner;
const heroOwners={};
for(const [owner,ids]of Object.entries({cao:[12,13,14,15,16,17,18,19,20,21,22],yuan:[1,2,3,4,5,6,7,8],'force-2':[30,31,33,35,36,37,38,39,40,41,42],sunce:[9,10,11,23,24,25,26,27,28,29,32,34]}))for(const n of ids)heroOwners[key(n)]=owner;
const gateParents={43:7,44:16,45:18,46:18,47:18,48:37,49:38,50:38,51:40,52:40};
export function scenarioCityOwners(spec){
 if(spec.layout==='legacy-guandu'||spec.layout==='legacy-heroes')return {...(spec.layout==='legacy-guandu'?guanduOwners:heroOwners),...Object.fromEntries(ATLAS_CITY_ADDITIONS.map(c=>[c.id,c.owners[spec.layout==='legacy-guandu'?0:1]]))};
 const owners={};
 if(spec.layout==='reference')for(const c of REFERENCE_SCENARIO.cities)owners[key(c.sourceId)]=referenceFaction(c.forceId);
 else for(const [faction,ids] of Object.entries(spec.cityGroups))for(const sourceId of ids)owners[key(sourceId)]=faction;
 for(const [id,sourceId] of Object.entries(ATLAS_SCENARIO_ANCHORS))owners[id]=owners[key(sourceId)]||'neutral';
 return owners;
}
export function nationalWorld(id){
 if(auditScenarios.has(id))return structuredClone(auditScenarios.get(id).world);
 const spec=nationalScenario(id);
 if(spec?.customDocument){
  const d=spec.customDocument,w=nationalWorld(d.sourceScenario),owners=new Map(d.cities.map(c=>[c.id,c.owner]));
  w.cities=w.cities.map(c=>({...scenarioTown(d,c),owner:spec.factionMap[owners.get(c.id)]||'neutral'}));
  return w;
 }
 if(!spec)throw new Error('未知天下剧本');
 const cities=NATIONAL_MAP.cities.map(c=>({...c,water:c.kind==='port'||[9,11,23,24,25,26,27,28,30,31,32,33,34,35,36,39].includes(c.sourceId),garrison:0}));
 const owners=scenarioCityOwners(spec),allowed=spec.factions;
 for(const c of cities)if(['atlas-pengcheng','atlas-fuling','atlas-yuzhang','atlas-panyu','atlas-longbian','atlas-wuchang','atlas-zhongli','atlas-hefei','atlas-guangling','atlas-jingkou','atlas-houguan','atlas-xunyang','atlas-baling','atlas-linchuan'].includes(c.id))c.water=true;
 for(const c of cities){const parent=NATIONAL_MAP.portParents[c.id]||(gateParents[c.sourceId]?key(gateParents[c.sourceId]):null),owner=owners[c.id]||owners[parent];c.owner=allowed.includes(owner)?owner:'neutral';}
 for(const faction of allowed)if(!factionHasMainCity({cities},faction))throw Error('剧本势力缺少开局主城：'+faction);
 const network=buildRoadNetwork(cities,NATIONAL_MAP.roads);
 for(const c of cities)if(c.kind==='city'&&NATIONAL_MAP.roads.some(e=>e.includes(c.id)&&cities.some(p=>p.kind==='port'&&p.id===e.find(id=>id!==c.id))))c.water=true;
 // Ports and passes are road nodes, never economic or officer residence cities.
 const nodes=cities.filter(c=>c.kind!=='city').map(({id,name,kind,x,y,province,sourceId})=>({id,name,kind,x,y,province,sourceId,owner:'neutral'}));
 return {cities:cities.filter(c=>c.kind==='city'),...network,junctions:[...network.junctions,...nodes]};
}
// Explicit opening rosters take precedence over the timeless reference roster.
const opening={cao:['曹操','夏侯惇','夏侯渊','许褚','张辽','于禁','乐进','徐晃','李典','曹仁','曹洪','郭嘉','荀彧','荀攸','程昱','满宠','陈群'],yuan:['袁绍','颜良','文丑','张郃','高览','沮授','田丰','审配','逢纪','许攸','袁谭','袁尚','袁熙'],'force-2':['刘备','关羽','张飞','赵云','孙乾','简雍','糜竺'],'force-4':['马腾','马超','马岱','庞德','韩遂'],sunce:['孙策','孙权','周瑜','鲁肃','程普','黄盖','韩当','周泰','蒋钦','太史慈','张昭','张纮'],'force-7':['刘表','黄忠','魏延','文聘','黄祖','蔡瑁','蒯良','蒯越','韩玄','刘琦','刘琮'],liuzhang:['刘璋','张任','严颜','法正','黄权','刘巴','吴懿','李严'],'force-10':['张鲁','张卫','阎圃','杨松'],'force-13':['公孙度','公孙康']};
// Additional adult officers available to these forces in the 200-era playable roster.
// Named placements avoid moving future recruits or unrelated catalogue characters en masse.
const openingExpansion={
 cao:['贾诩','张绣','董昭','毛玠','刘晔','杜畿','国渊','朱灵','吕虔','李通','陈矫','袁涣','王忠','温恢','贾逵','吴质','徐邈','张既','杨修','刘馥','梁习','娄圭'],
 yuan:['崔琰','牵招','郭援','焦触','张南','李孚'],
 sunce:['顾雍','日骘','吕范','吕岱','陈武','董袭','贺齐','宋谦','朱桓','张承','严畯','程秉','潘璋'],
 'force-7':['伊籍','王粲','王威','韩嵩','桓阶','傅巽','苏飞','向朗','霍峻','潘濬']
};
export function scenarioOfficerEligible(spec,u){
 return ['common','custom'].includes(u.sourceKind)&&!spec.officerExclusions?.includes(u.sourceId)&&(spec.kind==='fictional'||(!u.birthYear||u.birthYear+16<=spec.year)&&(!u.deathYear||u.deathYear>=spec.year)&&(!scenarioDebutYear(u)||scenarioDebutYear(u)<=spec.year));
}
const canAppear=(spec,u,includeFuture)=>includeFuture?['common','custom'].includes(u.sourceKind)&&!spec.officerExclusions?.includes(u.sourceId)&&(spec.kind==='fictional'||!u.deathYear||availableYear(spec,u)<=u.deathYear):scenarioOfficerEligible(spec,u);
function referenceRoster(spec,cities,includeFuture){
 const bySource=new Map(OFFICER_CATALOG.filter(u=>u.sourceKind==='common').map(u=>[u.sourceId,u])),placed=new Map();
 const factions=new Set(spec.factions),mapping=new Map();
 if(spec.layout==='reference')for(const f of REFERENCE_SCENARIO.forces)mapping.set(f.sourceId,referenceFaction(f.sourceId));
 else for(const [faction,ids] of Object.entries(spec.referenceGroups))for(const id of ids)mapping.set(id,faction);
 const capitals=Object.fromEntries(spec.factions.map(f=>[f,spec.layout==='historical'?(spec.capitals?.[f]||(f==='cao'&&cities.some(c=>c.id===spec.capital&&c.owner===f)?spec.capital:spec.cityGroups[f].map(key).find(id=>cities.some(c=>c.id===id&&c.owner===f)))):cities.find(c=>c.owner===f)?.id]));
 for(const p of REFERENCE_SCENARIO.people){
  const u=bySource.get(p.sourceId),faction=mapping.get(p.forceId);if(!u||!factions.has(faction)||![1,2,3,4].includes(p.state)||spec.officerExclusions?.includes(p.sourceId)||!canAppear(spec,u,includeFuture))continue;
  const home=cities.find(c=>c.sourceId===p.citySourceId&&c.owner===faction)||cities.find(c=>c.id===capitals[faction]);
  if(home)placed.set(u.id,{id:u.id,faction,cityId:home.id});
 }
 for(const entry of spec.officerPlacements||[]){
  const u=bySource.get(entry.sourceId);if(!u)throw Error('剧本人事不在公共人物库：'+entry.sourceId);
  if(!factions.has(entry.faction)||!cities.some(c=>c.id===entry.cityId&&c.owner===entry.faction))throw Error('剧本人事驻城与势力不匹配：'+entry.sourceId);
  if(canAppear(spec,u,includeFuture))placed.set(u.id,{id:u.id,faction:entry.faction,cityId:entry.cityId});
 }
 // A ruler is a real catalogue person and is always placed in a city they own.
 // Source-only scenarios keep the ruler's original home; historical ones use
 // the declared capital instead of redistributing people to fill every town.
 for(const faction of spec.factions){
  const u=bySource.get(NATIONAL_FACTIONS[faction].leaderSourceId);if(!u||!scenarioOfficerEligible(spec,u))throw Error('剧本君主年代无效：'+faction);
  const home=spec.layout==='reference'?placed.get(u.id)?.cityId:capitals[faction];if(!cities.some(c=>c.id===home&&c.owner===faction))throw Error('剧本君主缺少所属城池：'+faction);
  placed.set(u.id,{id:u.id,faction,cityId:home});
 }
 return [...placed.values()];
}
export function nationalRoster(id,cities,{includeFuture=false}={}){
 if(auditScenarios.has(id))return structuredClone(auditScenarios.get(id).roster);
 const spec=nationalScenario(id);if(!spec)throw Error('未知天下剧本');
 if(spec.customDocument){const d=spec.customDocument;return d.officers.filter(o=>o.state==='serving'&&scenarioDateDay(d,o.debutDate)<=scenarioStartDay(d)).map(o=>({...structuredClone(o),faction:spec.factionMap[o.faction]}));}
 if(spec.layout==='reference'||spec.layout==='historical')return referenceRoster(spec,cities,includeFuture);
 const common=OFFICER_CATALOG.filter(u=>u.sourceKind==='common'),bySource=new Map(common.map(u=>[u.sourceId,u]));
 const placed=new Map(),capital={cao:'xuchang',yuan:'ye','force-2':key(15),'force-4':key(22),sunce:key(23),'force-7':key(30),liuzhang:key(40),'force-10':key(37),'force-13':key(1)};
 if(id==='guandu-200')for(const [faction,names]of Object.entries(opening).filter(([f])=>nationalScenario(id).factions.includes(f)))for(const name of [...names,...(openingExpansion[faction]||[])]){const u=common.find(u=>u.name===name||u.aliases.includes(name));if(u&&canAppear(spec,u,includeFuture))placed.set(u.id,{id:u.id,faction,cityId:capital[faction]});}
 const sourceFaction={...Object.fromEntries(['force-9','force-11','force-16','force-17','force-18','force-19','force-20','force-29','force-30','force-41'].map(f=>[f,'cao'])),'force-3':'sunce','force-23':'sunce','force-24':'sunce','force-25':'sunce','force-5':'liuzhang','force-28':'liuzhang','force-39':'liuzhang','force-40':'liuzhang','force-32':'force-7','force-33':'force-7','force-34':'force-7','force-35':'force-7','force-12':'yuan','force-14':'yuan','force-15':'yuan','force-21':'yuan','force-42':'force-4'};
 for(const p of REFERENCE_SCENARIO.people){const u=bySource.get(p.sourceId);if(!u||placed.has(u.id)||![1,2,3,4].includes(p.state)||!canAppear(spec,u,includeFuture))continue;
  const originalFaction=referenceFaction(p.forceId),sourceHome=cities.find(c=>c.sourceId===p.citySourceId);
  const faction=id==='heroes-251'?({cao:'cao',yuan:'yuan','force-2':'force-2','force-3':'sunce'}[originalFaction]||sourceHome?.owner||'neutral'):sourceFaction[originalFaction]||originalFaction;
  const home=cities.find(c=>c.sourceId===p.citySourceId&&c.owner===faction)||cities.find(c=>c.owner===faction&&c.kind==='city');
  if(home&&faction!=='neutral')placed.set(u.id,{id:u.id,faction,cityId:home.id});
 }
 return [...placed.values()];
}
// One personnel configuration drives both built-in campaigns and editor copies.
// The reference gives years only; January 1 is the explicit local date convention.
export function nationalPersonnel(id,cities){
 const spec=nationalScenario(id);if(!spec)throw Error('未知天下剧本');
 if(spec.customDocument)return structuredClone(spec.customDocument.officers);
 if(spec.auditOnly)return [];
 const serving=new Map(nationalRoster(id,cities,{includeFuture:true}).map(o=>[o.id,o]));
 return OFFICER_CATALOG.map(u=>{
  const p=u.sourceKind==='common'?referencePeople.get(u.sourceId):null,assignment=serving.get(u.id),year=spec.kind==='fictional'?spec.year:personDebutYear(spec,u);
  const regional=REGIONAL_BY_ID[u.id];
  const outsideWindow=regional&&spec.kind!=='fictional'&&Math.max(spec.year,year)>regional.through&&!u.deathYear;
  const excluded=outsideWindow||(!p&&u.sourceKind!=='custom')||p?.state===0||!(u.profileSource?.description>0)||spec.officerExclusions?.includes(u.sourceId);
  const dead=spec.kind!=='fictional'?u.deathYear&&Math.max(spec.year,year)>u.deathYear:p?.state===9;
  const state=excluded?'excluded':dead?'dead':assignment?'serving':'free';
  const declaredCity=assignment?.cityId||u.randomProfile?.cityId||(regional?cities.find(c=>c.name===regional.places[0]):cities.find(c=>c.sourceId===p?.citySourceId))?.id;
  if(regional&&!declaredCity)throw Error('地方人物缺少活动城市：'+u.name);
  if(!excluded&&!dead&&u.sourceKind==='common'&&!declaredCity)throw Error('剧本人物缺少声明驻地：'+u.name);
  const cityId=declaredCity||cities.find(c=>c.id===spec.capital)?.id||cities[0].id;
  const debutDate={year,month:1,day:1};
  return {id:u.id,state,cityId,...(assignment?{faction:assignment.faction}:{}),...(!['dead','excluded'].includes(state)?{debutDate,...(state==='free'?{freeDate:{...debutDate}}:{})}:{})};
 });
}
export function campaignDate(s,{period=false,day=s.campaign?.day||1,turn=null}={}){
 const spec=nationalScenario(s.campaign?.scenarioId),d=Math.max(0,(turn===null?day:(turn-1)*10+1)-1),part=['上旬','中旬','下旬'][Math.floor(d%30/10)];
 const year=(spec||nationalScenario('guandu-200')).year+Math.floor(d/360),month=Math.floor(d%360/30)+1;
 return period?`${year}年${month}月${part}`:`${year}年${month}月${d%30+1}日`;
}
