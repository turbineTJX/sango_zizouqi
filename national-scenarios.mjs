import {ROAD_PREFECTURES,POST_POINTS} from './data/design/road-prefectures.mjs';
import {metropolitanCenter} from './metropolitan-areas.mjs';
import {buildRoadNetwork,edgeKey} from './road-network.mjs';
import {NATIONAL_MAP as MAP_SOURCE} from './data/national-map.mjs';
import {CITY_DESIGNS} from './data/design/cities.mjs';
import {NATIONAL_ROAD_DESIGNS} from './data/design/roads.mjs';
import {ATLAS_CITY_ADDITIONS} from './data/design/atlas-cities.mjs';
import {SP11_OPENINGS,EXTRA_FACTION_DESIGNS,ATLAS_SCENARIO_ANCHORS} from './data/design/national-scenarios.mjs';
import {LOCAL_SERIES,SP11_PEOPLE,SP11_EXCLUDED} from './data/design/local-series.mjs';
import {REFERENCE_SCENARIO} from './data/design/reference-scenario.mjs';
import {REGIONAL_BY_ID} from './data/design/han-regional.mjs';
const NATIONAL_MAP={...MAP_SOURCE,cities:CITY_DESIGNS,roads:NATIONAL_ROAD_DESIGNS};
export const NATIONAL_MAP_COUNTS=Object.fromEntries(['city','gate','port'].map(kind=>[kind,CITY_DESIGNS.filter(c=>c.kind===kind).length]));
import {OFFICER_CATALOG,OFFICER_BY_ID,currentOfficerLibrary,withOfficerLibrary,officerLibraryCatalog} from './officer-catalog.mjs';
import {regionalOfficerPack,s11OfficerId} from './officer-library-data.mjs';
import {HAN_OPENINGS} from './data/design/han-openings.mjs';
import {NATIONAL_SCENARIOS,referenceFaction,referencePerson,scenarioOfficerWindow,scenarioOfficerEligible,
 validateScenarioDocument,scenarioRuntimeId,scenarioPeople,scenarioTown,scenarioWater} from './scenario-rules.mjs';
export {NATIONAL_SCENARIOS,scenarioDebutYear,scenarioOfficerEligible} from './scenario-rules.mjs';
import {attachFactionTable,registerRuntimeFaction} from './faction-registry.mjs';
import {scenarioDateDay,scenarioStartDay} from './scenario-date.mjs';
import {factionHasMainCity} from './city-classification.mjs';

const availableYear=(spec,u)=>Math.max(spec.year,scenarioOfficerWindow(spec,u).from);
const extraFactions=Object.fromEntries(Object.entries(EXTRA_FACTION_DESIGNS).map(([id,{leaderName,...f}])=>{
 const leader=f.leaderId?officerLibraryCatalog(regionalOfficerPack()).find(u=>u.id===f.leaderId):OFFICER_CATALOG.find(u=>u.sourceKind==='common'&&u.name===leaderName);
 if(!leader)throw Error('剧本君主不在人物库：'+f.name);
 return [id,{...f,leaderSourceId:leader.sourceId}];
}));
const sourceFactions=Object.fromEntries(REFERENCE_SCENARIO.forces.map(f=>{const id=referenceFaction(f.sourceId);return [id,{...NATIONAL_MAP.forces[id],name:f.name,short:f.name.slice(0,1),leaderSourceId:f.leaderSourceId}];}));
export const NATIONAL_FACTIONS={...NATIONAL_MAP.forces,...sourceFactions,...extraFactions};
attachFactionTable(NATIONAL_FACTIONS);

// Both catalogues share registrations for factions added by the scenario editor.
export const FACTIONS = {
  ...NATIONAL_FACTIONS,
  cao: { ...NATIONAL_FACTIONS.cao, name: '曹操', short: '曹', color: '#79b3a1' },
  yuan: { ...NATIONAL_FACTIONS.yuan, name: '袁绍', short: '袁', color: '#c17d71' },
  neutral: { name: '地方势力', short: '守', color: '#b29c77' },
};
attachFactionTable(FACTIONS);
// Han openings provide the maps for the scenario editor. Packaged
// documents are additional playable entries and editable templates.
const packaged=new Map(SP11_OPENINGS.map(row=>[row.runtimeId,row]));
export const BUILTIN_SCENARIOS=Object.freeze([
 ...NATIONAL_SCENARIOS.filter(s=>s.kind==='historical').sort((a,b)=>a.year-b.year),
 ...NATIONAL_SCENARIOS.filter(s=>s.kind==='fictional'),
 ...SP11_OPENINGS.map(({runtimeId:id,opening:{name,year,kind,factions}})=>Object.freeze({id,name,year,kind,forceCount:factions.length,series:LOCAL_SERIES}))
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
 const source=referencePerson(u.sourceId)?.citySourceId??u.profileSource?.BelongCity;
 const local=u.randomProfile?.cityId||HAN_OPENINGS[id]?.freeCities[u.id];
 const city=local?cities.find(c=>c.id===local):cities.find(c=>c.sourceId===source&&c.kind==='city');
 return {autoEligible:(u.sourceKind==='common'||u.sourceKind==='custom')&&u.profileSource.description>0&&!spec?.officerExclusions?.includes(u.sourceId)&&(!spec?.auditOnly||auditScenarios.get(id).talentIds.includes(u.id)),activityCityIds:city?[city.id]:[],earliestTurn,latestTurn:earliestTurn};
}
const key=n=>NATIONAL_MAP.cities.find(c=>c.sourceId===n).id;
const heroOwners={};
for(const [owner,ids]of Object.entries({cao:[12,13,14,15,16,17,18,19,20,21,22],yuan:[1,2,3,4,5,6,7,8],'force-2':[30,31,33,35,36,37,38,39,40,41,42],sunce:[9,10,11,23,24,25,26,27,28,29,32,34]}))for(const n of ids)heroOwners[key(n)]=owner;
const gateParents={43:7,44:16,45:18,46:18,47:18,48:37,49:38,50:38,51:40,52:40};
export function scenarioCityOwners(spec){
 if(spec.layout==='legacy-heroes')return {...heroOwners,...Object.fromEntries(ATLAS_CITY_ADDITIONS.map(c=>[c.id,c.owners[1]]))};
 const owners={};
 if(spec.layout==='reference')for(const c of REFERENCE_SCENARIO.cities)owners[key(c.sourceId)]=referenceFaction(c.forceId);
 else for(const [faction,ids] of Object.entries(spec.cityGroups))for(const sourceId of ids)owners[key(sourceId)]=faction;
 for(const [id,sourceId] of Object.entries(ATLAS_SCENARIO_ANCHORS))owners[id]??=owners[key(sourceId)]||'neutral';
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
 const cities=NATIONAL_MAP.cities.map(c=>({...c,water:scenarioWater(c),garrison:0}));
 const owners=scenarioCityOwners(spec),allowed=spec.factions;
 for(const c of cities){const parent=NATIONAL_MAP.portParents[c.id]||(gateParents[c.sourceId]?key(gateParents[c.sourceId]):null),owner=owners[c.id]||owners[parent];c.owner=allowed.includes(owner)?owner:'neutral';}
 for(const faction of allowed)if(!factionHasMainCity({cities},faction))throw Error('剧本势力缺少开局主城：'+faction);
 const network=buildRoadNetwork(cities,NATIONAL_MAP.roads);
 // Ports and passes are road nodes, never economic or officer residence cities.
 const nodes=cities.filter(c=>c.kind!=='city').map(({id,name,kind,x,y,province,sourceId})=>({id,name,kind,x,y,province,sourceId,owner:'neutral'}));
 return {cities:cities.filter(c=>c.kind==='city'),...network,junctions:[...network.junctions,...nodes]};
}
// Merge only into the active game or template. Local edits take priority, and
// the editor's persistent library keeps all its free slots.
export function hanOfficerLibrary(){
 const library=currentOfficerLibrary();
 library.officers=library.officers.filter(o=>!s11OfficerId(o.id));
 library.officers.push(...regionalOfficerPack(library).officers);
 return library;
}
export function scenarioCityOverrides(spec){
 return spec.customDocument?.cities??HAN_OPENINGS[spec.id]?.cities??[];
}
export function nationalRoster(id,cities,{includeFuture=false}={}){
 if(auditScenarios.has(id))return structuredClone(auditScenarios.get(id).roster);
 const spec=nationalScenario(id);if(!spec)throw Error('未知天下剧本');
 if(spec.customDocument){const d=spec.customDocument;return d.officers.filter(o=>o.state==='serving'&&scenarioDateDay(d,o.debutDate)<=scenarioStartDay(d)).map(o=>({...structuredClone(o),faction:spec.factionMap[o.faction]}));}
 return withOfficerLibrary(hanOfficerLibrary(),()=>hanRoster(spec,cities,includeFuture));
}
function hanRoster(spec,cities,includeFuture){
  const roster=[],owners=new Map(cities.map(c=>[c.id,c.owner]));
  for(const {id:cityId,owner:faction,troops,ships} of HAN_OPENINGS[spec.id].cities){
   if(owners.get(cityId)!==faction)throw Error('剧本人物缺少声明驻地或势力不匹配：'+cityId);
   for(const [personId,count] of Object.entries(troops)){
    const u=OFFICER_BY_ID[personId];
    if(!u)throw Error('剧本人事不在人物库：'+personId);
    const current=scenarioOfficerEligible(spec,u);
    if(!current&&(!includeFuture||!scenarioOfficerEligible({...spec,year:availableYear(spec,u)},u)))continue;
    const row={id:personId,cityId,faction};
    if(count!==null&&current){
     row.troops=count;
     row.wounded=0;
     if(ships?.[personId])row.ship=ships[personId];
     if(REGIONAL_BY_ID[personId])row.level=1;
    }
    roster.push(row);
   }
  }
  for(const faction of spec.factions){
   const leader=NATIONAL_FACTIONS[faction].leaderSourceId;
   if(!roster.some(o=>o.faction===faction&&OFFICER_BY_ID[o.id].sourceId===leader&&scenarioOfficerEligible(spec,OFFICER_BY_ID[o.id])))throw Error('剧本君主年代无效：'+faction);
  }
  return roster;
}
// One personnel configuration drives both built-in campaigns and editor copies.
// The reference gives years only; January 1 is the explicit local date convention.
export function nationalPersonnel(id,cities){
 const spec=nationalScenario(id);if(!spec)throw Error('未知天下剧本');
 if(spec.customDocument)return structuredClone(spec.customDocument.officers);
 if(spec.auditOnly)return [];
 return withOfficerLibrary(hanOfficerLibrary(),()=>openingPersonnel(spec,cities));
}
function openingPersonnel(spec,cities){
 const serving=new Map(hanRoster(spec,cities,true).map(o=>[o.id,o]));
 return OFFICER_CATALOG.map(u=>{
  const p=u.sourceKind==='common'?referencePerson(u.sourceId):null,assignment=serving.get(u.id);
  const {from,death,through}=scenarioOfficerWindow(spec,u),year=spec.kind==='fictional'?spec.year:from;
  const regional=REGIONAL_BY_ID[u.id];
  const dead=p?.state===9||spec.kind!=='fictional'&&Math.max(spec.year,year)>death;
  const excluded=(!dead&&Math.max(spec.year,year)>through)||(!p&&u.sourceKind!=='custom')||p?.state===0||!(u.profileSource?.description>0)||spec.officerExclusions?.includes(u.sourceId);
  const state=excluded?'excluded':dead?'dead':assignment?'serving':'free';
  const local=HAN_OPENINGS[spec.id].freeCities?.[u.id];
  const declaredCity=assignment?.cityId||u.randomProfile?.cityId||(local?cities.find(c=>c.id===local):regional?cities.find(c=>c.name===regional.places[0]):cities.find(c=>c.sourceId===p?.citySourceId))?.id;
  if(regional&&!declaredCity)throw Error('地方人物缺少活动城市：'+u.name);
  if(!excluded&&!dead&&u.sourceKind==='common'&&!declaredCity)throw Error('剧本人物缺少声明驻地：'+u.name);
  const cityId=declaredCity||cities.find(c=>c.id===spec.capital)?.id||cities[0].id;
  const debutDate={year,month:1,day:1};
  return {id:u.id,state,cityId,...assignment,...(!['dead','excluded'].includes(state)?{debutDate,...(state==='free'?{freeDate:{...debutDate}}:{})}:{})};
 });
}
export function campaignDate(s,{period=false,day=s.campaign?.day||1,turn=null}={}){
 const spec=nationalScenario(s.campaign?.scenarioId),d=Math.max(0,(turn===null?day:(turn-1)*10+1)-1),part=['上旬','中旬','下旬'][Math.floor(d%30/10)];
 const year=(spec||nationalScenario('guandu-200')).year+Math.floor(d/360),month=Math.floor(d%360/30)+1;
 return period?`${year}年${month}月${part}`:`${year}年${month}月${d%30+1}日`;
}

// Scenario documents describe the original seats. Road posts inherit control
// once, after custom ownership is resolved. Later captures are independent.
export function campaignWorld(id){
 const w=nationalWorld(id);
 if(auditScenarios.has(id))return w;
 const posts=w.junctions.filter(n=>n.kind==='junction');
 w.junctions=w.junctions.filter(n=>n.kind!=='junction');
 const byId=new Map([...w.cities,...w.junctions,...posts].map(n=>[n.id,n]));
 for(const [a,b,name,ratio=.5] of ROAD_PREFECTURES){
  const key=edgeKey(a,b),segment=w.roadSegments[key],index=w.roads.findIndex(e=>edgeKey(...e)===key);
  if(index<0||!segment)throw Error('府缺少原路段 '+name);
  const x=byId.get(a),id='post-'+a+'-'+b;
  const half=Math.round(segment.distance*ratio*10)/10;
  posts.push({id,name,province:x.province});
  w.roads.splice(index,1,[a,id],[id,b]);
  delete w.roadSegments[key];
  w.roadSegments[edgeKey(a,id)]={...segment,distance:half};
  w.roadSegments[edgeKey(id,b)]={...segment,distance:Math.round((segment.distance-half)*10)/10};
 }
 for(const p of posts)w.cities.push(Object.assign(p,{x:POST_POINTS[p.id][0],y:POST_POINTS[p.id][1],kind:'city',citySize:'small',subtitle:p.province+' · 府',water:false,garrison:0}));
 for(const p of posts)p.owner=metropolitanCenter(w,p).owner;
 return w;
}
