import {OFFICER_CATALOG as base} from '../officer-catalog.mjs';
import {REGIONAL_BY_ID} from '../data/design/han-regional.mjs';
import {OFFICER_ART_SOURCE_KEYS} from '../officer-art-scenes.mjs';

// The game only registers regional characters while an opening or library is
// loaded. Offline art tools must see them even when no campaign is running.
export const REGIONAL_ART_CATALOG=Object.entries(REGIONAL_BY_ID).map(([id,row])=>({...row,id}));
export const OFFICER_CATALOG=[...base,...REGIONAL_ART_CATALOG];
export const OFFICER_BY_ID=Object.fromEntries(OFFICER_CATALOG.map(o=>[o.id,o]));
if(Object.keys(OFFICER_BY_ID).length!==OFFICER_CATALOG.length)throw Error('武将美术名册存在重复编号');

export function artCoverage(manifest,catalog=OFFICER_CATALOG){
 const urls=new Set();
 let complete=0,completedOfficers=0;
 for(const {id} of catalog){
  const entries=manifest[id]||{};
  const poses=OFFICER_ART_SOURCE_KEYS.filter(scene=>entries[scene]);
  complete+=poses.length;
  if(poses.length===OFFICER_ART_SOURCE_KEYS.length)completedOfficers++;
  for(const entry of Object.values(entries))if(entry.url)urls.add(entry.url);
 }
 const jobs=catalog.length*OFFICER_ART_SOURCE_KEYS.length;
 return {officers:catalog.length,jobs,complete,remaining:jobs-complete,completedOfficers,actualImages:urls.size};
}

// Final delivery requires a separately bound face and three distinct originals.
// Preview fallbacks, aliases and art belonging to another roster cannot fill gaps.
export function regionalDelivery(manifest,faces){
 const portraits=new Map(faces.map(face=>[face.id,face.sha256]));
 const hashes=new Set(),missing=[];
 let approved=0,portraitCount=0;
 for(const {id,name} of REGIONAL_ART_CATALOG){
  const record=manifest[id]||{},absent=[];
  for(const scene of OFFICER_ART_SOURCE_KEYS){
   const entry=record[scene];
   if(entry?.url!=='./assets/officers/generated/v4/'+id+'/'+scene+'.png'||entry.derivedFrom||!entry.transparent||!/^[a-f0-9]{64}$/.test(entry.sha256)||hashes.has(entry.sha256))absent.push(scene);
   else {hashes.add(entry.sha256);approved++;}
  }
  const face=portraits.get(id);
  if(!face||record.neutral?.portraitSha256!==face||hashes.has(face)||record.portrait)absent.push('portrait');
  else {hashes.add(face);portraitCount++;}
  if(absent.length)missing.push({id,name,absent});
 }
 return {total:REGIONAL_ART_CATALOG.length,approved,portraits:portraitCount,complete:REGIONAL_ART_CATALOG.length-missing.length,missing};
}
