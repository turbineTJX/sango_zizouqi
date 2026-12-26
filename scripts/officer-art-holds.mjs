import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {OFFICER_ASSET_ROOT} from '../asset-workspace.mjs';
import {OFFICER_ART_SOURCE_KEYS} from '../officer-art-scenes.mjs';

const dir=resolve(OFFICER_ASSET_ROOT,'batches');
export function batchPath(id){
 if(!/^batch-\d{4,}$/.test(id))throw Error('无效批次ID');
 return resolve(dir,id+'.json');
}
export async function currentIndex(){
 try{return JSON.parse(await readFile(resolve(dir,'index.json'),'utf8'));}
 catch(e){if(e.code==='ENOENT')return {version:1,active:null,batches:[]};throw e;}
}
export const openIds=index=>new Set([index.active,...(index.parked||[])].filter(Boolean));

// A failed standing pose blocks its dependants only while the approved source is missing.
export function heldJobs(jobs,manifest){
 const holds=new Map();
 for(const j of jobs){
  if(!j.hold||manifest[j.officerId]?.[j.scene])continue;
  if(j.scene==='neutral')for(const key of OFFICER_ART_SOURCE_KEYS){
   const id=j.officerId+':'+key;
   if(!manifest[j.officerId]?.[key]&&!holds.has(id))holds.set(id,'deferred-master');
  }
  holds.set(j.officerId+':'+j.scene,'deferred');
 }
 return holds;
}
export async function currentHolds(manifest){
 const jobs=[];
 for(const id of openIds(await currentIndex())){
  const batch=JSON.parse(await readFile(batchPath(id),'utf8'));
  jobs.push(...batch.jobs);
 }
 return heldJobs(jobs,manifest);
}
