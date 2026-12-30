import {MAP_FIGURES} from './map-figure-layout.mjs';
import {ADDITIONAL_TREASURES} from './data/design/treasure-origins.mjs';
// Presentation contract. This module contains IDs and validation, never filenames or game rules.
export const TOWN_ART_KEYS=['background','buildings','construction','arrowTower','musicStage','aidCamp'];
export const TOWN_TERRAIN_KEYS=['plain','mountain','river','frontier','gorge','pineGorge'];
export const TOWN_FOUNDATION_KEYS=['large','small','gate','port'];
export const BATTLEFIELD_ART_KEYS=['ground','tree'];
export function publicAssetURL(value,{manifest=false}={}){
 if(typeof value!=='string'||!/^\.\/assets\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+$/.test(value))return null;
 if(value.slice(2).split('/').some(part=>part.startsWith('.')))return null;
 return (manifest?/\.json$/:/\.(?:png|jpe?g|webp|svg|glb|obj)$/).test(value)?value:null;
}
const empty=keys=>Object.fromEntries(keys.map(key=>[key,'']));
export function publicMusicURL(value){
 return typeof value==='string'&&/^\.\/assets\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:ogg|wav|mp3)$/.test(value)?value:null;
}
export function sanitizeMusicCatalog(raw){
 return Object.fromEntries(Object.entries(raw||{}).flatMap(([id,entry])=>{
  const url=publicMusicURL(entry?.url),end=entry?.loopEnd;
  return /^[a-z][a-z0-9-]*$/.test(id)&&url&&Number.isFinite(end)&&end>1&&end<600&&Number.isFinite(entry.loopStart)&&entry.loopStart>=0&&entry.loopStart<end?[[id,{url,loopStart:entry.loopStart,loopEnd:end,...(/^[a-f0-9]{64}$/.test(entry.sha256||'')?{sha256:entry.sha256}:{})}]]:[];
 }));
}
export function sanitizeVoiceCatalog(raw){
 return Object.fromEntries(Object.entries(raw||{}).flatMap(([id,e])=>{
  const url=publicMusicURL(e?.url);
  return /^[a-z][a-z0-9-]*$/.test(id)&&url&&typeof e.text==='string'&&e.text.length>0&&e.text.length<=80&&Number.isFinite(e.duration)&&e.duration>0&&e.duration<=12&&/^[a-f0-9]{64}$/.test(e.sha256||'')?[[id,{url,text:e.text,duration:e.duration,sha256:e.sha256}]]:[];
 }));
}
export const ATLAS_SEASONS=Object.freeze(['spring','summer','autumn','winter']);
// A single optional plate replaces just the far ground. All four share the
// same 1024-unit world and must fit in the existing terrain texture budget.
function atlasPaint(raw){
 const result={},seen=new Set();
 for(const season of ATLAS_SEASONS){
  const entry=raw?.[season],url=publicAssetURL(entry?.url);
  if(!url?.endsWith('.webp')||seen.has(url)||entry.width!==3072||entry.height!==3072||!/^[a-f0-9]{64}$/.test(entry.sha256||''))return null;
  result[season]={url,width:entry.width,height:entry.height,sha256:entry.sha256};
  seen.add(url);
 }
 return result;
}
export const assetCatalog={version:1,id:'none',revision:'none',mapFigures:{},mapGPU:null,mapModels:null,atlasPaint:null,portraitSet:null,officers:null,treasures:{},music:{},musicCredits:null,voices:{},voiceCredits:null,battlefield:empty(BATTLEFIELD_ART_KEYS),town:{art:empty(TOWN_ART_KEYS),terrains:empty(TOWN_TERRAIN_KEYS),foundations:empty(TOWN_FOUNDATION_KEYS)}};
function treasureArt(raw){
 const items=Object.fromEntries(Object.entries(raw||{}).filter(([id,url])=>/^[a-z][A-Za-z0-9]*$/.test(id)&&publicAssetURL(url)));
 for(const [id,{art}] of Object.entries(ADDITIONAL_TREASURES))if(items[art])items[id]??=items[art];
 return items;
}
export function sanitizeAssetCatalog(raw){
 if(raw?.version!==1||typeof raw.id!=='string'||!/^[a-z0-9-]+$/.test(raw.id))throw Error('Unsupported asset catalog');
 const group=(name,keys)=>Object.fromEntries(keys.map(key=>[key,publicAssetURL(raw.town?.[name]?.[key])||'']));
 const battlefield=Object.fromEntries(BATTLEFIELD_ART_KEYS.map(key=>[key,publicAssetURL(raw.battlefield?.[key])||'']));
 const mapFigures=Object.fromEntries(Object.keys(MAP_FIGURES).flatMap(kind=>{
  const url=publicAssetURL(raw.mapFigures?.[kind]);
  return url?.endsWith('.webp')?[[kind,url]]:[];
 }));
 return {version:1,id:raw.id,mapFigures,revision:String(raw.revision||''),mapGPU:publicAssetURL(raw.mapGPU,{manifest:true}),mapModels:publicAssetURL(raw.mapModels,{manifest:true}),atlasPaint:atlasPaint(raw.atlasPaint),portraitSet:publicAssetURL(raw.portraitSet,{manifest:true}),officers:publicAssetURL(raw.officers,{manifest:true}),treasures:treasureArt(raw.treasures),music:sanitizeMusicCatalog(raw.music),musicCredits:publicAssetURL(raw.musicCredits,{manifest:true}),voices:sanitizeVoiceCatalog(raw.voices),voiceCredits:publicAssetURL(raw.voiceCredits,{manifest:true}),battlefield,town:{art:group('art',TOWN_ART_KEYS),terrains:group('terrains',TOWN_TERRAIN_KEYS),foundations:group('foundations',TOWN_FOUNDATION_KEYS)}};
}
export function applyAssetCatalog(raw){
 const catalog=sanitizeAssetCatalog(raw);
 for(const key of ['version','id','revision','mapFigures','mapGPU','mapModels','atlasPaint','portraitSet','officers','treasures','music','musicCredits','voices','voiceCredits'])assetCatalog[key]=catalog[key];
 for(const key of ['art','terrains','foundations'])Object.assign(assetCatalog.town[key],catalog.town[key]);
 Object.assign(assetCatalog.battlefield,catalog.battlefield);
 return assetCatalog;
}
export function catalogAssetURLs(raw){
 const catalog=sanitizeAssetCatalog(raw);
 return [...new Set([...Object.values(catalog.mapFigures),catalog.mapGPU,catalog.mapModels,...Object.values(catalog.atlasPaint||{}).map(entry=>entry.url),catalog.portraitSet,catalog.officers,catalog.musicCredits,catalog.voiceCredits,...Object.values(catalog.battlefield),...Object.values(catalog.treasures),...Object.values(catalog.music).map(entry=>entry.url),...Object.values(catalog.voices).map(entry=>entry.url),...Object.values(catalog.town).flatMap(Object.values)].filter(Boolean))];
}
