import {sortRows} from './list-sort.mjs';
import {emptyOfficerLibrary,validateOfficerSnapshot,customOfficerId,s11OfficerId} from './officer-library-data.mjs';
import {OFFICER_SOURCE} from './data/officers.mjs';
import {OFFICER_PROFILE_OVERRIDES} from './data/officer-profile-overrides.mjs';
import {FAMOUS_OFFICERS} from './famous-officers.mjs';
import {RANDOM_OFFICER_TEMPLATES} from './data/design/random-officers.mjs';
export {PERSONALITY_NAMES,RIGHTEOUSNESS_NAMES} from './data/officer-traits.mjs';
// Keep existing save IDs. Source IDs, not names, identify homonymous officers.
export const LEGACY_SOURCE_IDS={cao:344,dun:86,liao:440,chu:145,jia:64,yu:260,yuanxia:79,jin:7,shao:19,yan:124,wen:546,he:412,ju:354,tian:476,gao:192};
export const PROFILE_FIELDS=['personality','righteousness','compatibility','sex','birthYear','deathYear'];
export const RELATION_LIST_FIELDS=['spouseIds','swornSiblingIds','likedIds','dislikedIds'];
export const emptyRelations=()=>({fatherId:null,motherId:null,spouseIds:[],swornSiblingIds:[],likedIds:[],dislikedIds:[]});
const legacyBySource=Object.fromEntries(Object.entries(LEGACY_SOURCE_IDS).map(([id,source])=>[source,id]));
const sourceKey=(kind,id)=>kind==='custom'?'custom-'+id:legacyBySource[id]||'person-'+id;
const profileRows=OFFICER_SOURCE.map(row=>({...row,profileSource:row.kind==='common'?{...row.source,...OFFICER_PROFILE_OVERRIDES[row.source.Id]}:row.source}));
import {OFFICER_DESIGNS} from './data/design/officers.mjs';
const sourceRowsById=Object.fromEntries(profileRows.map(row=>[sourceKey(row.kind,row.source.Id),row]));
export const BASE_OFFICER_CATALOG=Object.values(OFFICER_DESIGNS).map(u=>({...structuredClone(u),source:sourceRowsById[u.id]?.source,profileSource:sourceRowsById[u.id]?.profileSource}));
export const OFFICER_CATALOG=[...BASE_OFFICER_CATALOG];
export const OFFICER_BY_ID=Object.fromEntries(OFFICER_CATALOG.map(u=>[u.id,u]));
// Abilities follow the active library snapshot. Never consult editor drafts or storage here.
import {s11Template,s11Formations} from './data/design/s11-abilities.mjs';
import {FIELD_PARTNERS,CORE_BOND_OFFICERS} from './data/design/field-bonds.mjs';
import {UPGRADES} from './data/design/battle-branches.mjs';
export let scenarioOfficers=[],scenarioFormations=[],scenarioPartners={},battlePartners=FIELD_PARTNERS,bondCores=CORE_BOND_OFFICERS;
const scenarioProfiles=new Map();
export function officerTemplate(id){
 return scenarioProfiles.get(id)??RANDOM_OFFICER_TEMPLATES[OFFICER_BY_ID[id]?.randomProfile?.template];
}
export const officerUpgradeId=id=>UPGRADES[id]??scenarioProfiles.get(id)?.upgrade;
// Rebuild on every snapshot switch, including nested previews. Never key a
// permanent assignment by a scenario slot that another edition can reuse.
function installScenarioAbilities(rows){
 scenarioOfficers=rows.filter(o=>o.s11Edition);
 scenarioProfiles.clear();
 for(const o of scenarioOfficers){
  const profile=s11Template(o);
  if(profile)scenarioProfiles.set(o.id,profile);
 }
 ({rows:scenarioFormations,partners:scenarioPartners}=s11Formations(scenarioOfficers));
 battlePartners={...FIELD_PARTNERS};
 for(const [id,groups] of Object.entries(scenarioPartners))battlePartners[id]={...FIELD_PARTNERS[id],...groups};
 bondCores={...CORE_BOND_OFFICERS};
 if(scenarioOfficers.length)for(const id of Object.keys(bondCores)){
  bondCores[id]=scenarioOfficers.find(o=>scenarioProfiles.get(o.id)?.bonds[id]===2)?.name??'本剧本无核心武将';
 }
}
let activeLibrary=emptyOfficerLibrary(),activeKey=JSON.stringify(activeLibrary);
export let officerCatalogRevision=0;
export const currentOfficerLibrary=()=>structuredClone(activeLibrary);
export function officerLibraryCatalog(input){
 const library=validateOfficerSnapshot(input),edits=new Map(library.officers.map(u=>[u.id,u]));
 const rows=BASE_OFFICER_CATALOG.map(base=>{const edit=edits.get(base.id);return edit?{...base,...structuredClone(edit),aliases:[...new Set([...base.aliases,base.name,edit.name])]}:base;});
 for(const edit of library.officers.filter(u=>customOfficerId(u.id)||s11OfficerId(u.id))){
  let hash=0;for(const c of edit.id)hash=(Math.imul(hash,31)+c.charCodeAt(0))>>>0;
  rows.push({relations:emptyRelations(),...structuredClone(edit),sourceKind:'custom',sourceId:hash,aliases:[edit.name],formation:edit.type==='archer'?'back':'front',skills:[],skill:'',trait:'',profileSource:{description:1,yearAvailable:(edit.birthYear??170)+16,loyalty:100}});
 }
 return rows;
}
// The active catalogue belongs to one world. Libraries are installed explicitly,
// never read from browser storage by the deterministic simulation.
export function activateOfficerLibrary(input=emptyOfficerLibrary()){
 const key=JSON.stringify(input);if(key===activeKey)return;
 const library=validateOfficerSnapshot(input),rows=officerLibraryCatalog(library);
 OFFICER_CATALOG.splice(0,OFFICER_CATALOG.length,...rows);
 for(const id of Object.keys(OFFICER_BY_ID))delete OFFICER_BY_ID[id];
 for(const row of rows)OFFICER_BY_ID[row.id]=row;
 installScenarioAbilities(rows);
 activeLibrary=library;activeKey=JSON.stringify(library);
 officerCatalogRevision++;
}
export function withOfficerLibrary(input,run){
 const previous=activeLibrary;activateOfficerLibrary(input??emptyOfficerLibrary());
 try{return run();}finally{activateOfficerLibrary(previous);}
}
// Each runtime unit owns its relation arrays; catalogue data never becomes mutable save state.
export function officerProfile(id){
 const source=Object.hasOwn(OFFICER_BY_ID,id)?OFFICER_BY_ID[id]:null;
 return {...Object.fromEntries(PROFILE_FIELDS.map(key=>[key,source?.[key]??null])),relations:source?structuredClone(source.relations):emptyRelations()};
}
export function searchOfficers({query='',sort='source',direction,kind='all'}={}){
 const term=String(query).trim().toLocaleLowerCase();
 const found=OFFICER_CATALOG.filter(u=>(kind==='all'||u.sourceKind===kind)&&(!term||[u.name,u.courtesy,u.id,String(u.sourceId),...u.aliases].some(value=>value.toLocaleLowerCase().includes(term))));
 if(['leadership','force','intellect','politics','charm'].includes(sort))found.sort((a,b)=>b[sort]-a[sort]||a.sourceId-b.sourceId||a.id.localeCompare(b.id));
 return sortRows(found,sort,direction||(sort==='source'?'asc':'desc'),(u,key)=>key==='source'?u.sourceId:u[key]);
}
