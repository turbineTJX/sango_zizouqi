// Install a single verified private delta. All files are content-addressed;
// an interrupted copy cannot make a partially updated asset catalog visible.
import {readFile,writeFile,rename,mkdir,open,unlink} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {unzipSync} from 'fflate';
import sharp from 'sharp';
import {ASSET_ROOT,assetFile} from '../asset-workspace.mjs';
import {sanitizeOfficerArt} from '../art-assets.mjs';
import {OFFICER_ART_SOURCE_KEYS} from '../officer-art-scenes.mjs';
import {validateMapModels} from '../map-3d-geometry.mjs';
import {acceptsOfficerFace,validateFaceSet} from '../map-art-delivery.mjs';
import {ATLAS_SEASONS,sanitizeAssetCatalog} from '../asset-catalog.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const json=bytes=>JSON.parse(Buffer.from(bytes).toString('utf8'));
async function save(path,bytes){
 try{await writeFile(path,bytes,{flag:'wx'});}
 catch(error){if(error.code!=='EEXIST')throw error;assert.equal(sha(await readFile(path)),sha(bytes),'Changed asset at destination');}
}

async function stageMap(entries,m,root){
 const spec=m.mapModels;
 assert.equal(m.version,1);assert.equal(spec.path,'models/han-riverlands.json');
 assert.equal(spec.approved,true);assert.equal(spec.unresolved,0);
 assert.equal(spec.checkedViews,10);assert.ok(Number.isInteger(spec.parts)&&spec.parts>=50&&spec.parts<=160);assert.equal(spec.draws,30);
 assert.deepEqual(Object.keys(entries).sort(),['manifest.json',spec.path]);
 const model=entries[spec.path];assert.equal(sha(model),spec.sha256);
 assert.ok(model.length<=524288);
 const data=validateMapModels(json(model));assert.equal(Object.keys(data.parts).length,spec.parts);
 const path='./assets/models/han-'+spec.sha256.slice(0,16)+'.json';
 await mkdir(join(root,'models'),{recursive:true});await save(assetFile(path,root),model);
 return {field:'mapModels',path};
}
async function stageAtlas(entries,m,root,digest){
 assert.equal(m.version,1);assert.equal(m.approved,ATLAS_SEASONS.length);assert.equal(m.unresolved,0);
 assert.deepEqual(Object.keys(entries).sort(),['manifest.json',...ATLAS_SEASONS.map(s=>s+'.webp')].sort());
 assert.deepEqual(m.files.map(e=>e.season).sort(),[...ATLAS_SEASONS].sort());
 assert.equal(new Set(m.files.map(e=>e.sha256)).size,ATLAS_SEASONS.length);
 const folder='./assets/map/paint/'+digest.slice(0,16)+'/',path={};
 for(const e of m.files){
  assert.equal(e.path,e.season+'.webp');assert.equal(e.approved,true);assert.ok(e.review?.trim());
  const bytes=entries[e.path];assert.equal(bytes.length,e.bytes);assert.equal(sha(bytes),e.sha256);
  const info=await sharp(bytes,{limitInputPixels:3072**2}).metadata();
  assert.equal(info.format,'webp');assert.ok(!info.hasAlpha&&!(info.pages>1));
  assert.equal(info.width,3072);assert.equal(info.height,3072);
  assert.equal(info.width,e.width);assert.equal(info.height,e.height);
  path[e.season]={url:folder+e.path,width:e.width,height:e.height,sha256:e.sha256};
 }
 await mkdir(assetFile(folder,root),{recursive:true});
 for(const e of m.files)await save(assetFile(path[e.season].url,root),entries[e.path]);
 return {field:'atlasPaint',path};
}
// A delivery can span local art revisions. Only a reviewed transition from the
// pinned set to the exact installed set is valid. Never read approvals from a zip.
export async function verifyPreservedOfficers(root,masters,preserve,targets=[]){
 // Officers promoted from the incoming face list to local three-pose sets
 // must match both the original job and a reviewed, installed set of PNGs.
 const added=targets.filter(({id})=>Object.hasOwn(masters,id)),local=new Set(added.map(t=>t.id));
 let reviews;
 for(const {id,name,face,sha256,referenceSha256} of [...preserve,...added]){
  const current=Object.fromEntries(Object.entries(masters[id]||{}).map(([key,e])=>[key,e.sha256]));
  const incoming=local.has(id);
  if(!incoming&&isDeepStrictEqual(current,sha256))continue;
  if(!reviews){
   try{reviews=json(await readFile(join(root,'officers','replacements.json')));}
   catch(error){if(error.code!=='ENOENT')throw error;reviews={};}
  }
  const revision=reviews.officers?.[id],message='Existing officer changed: '+id;
  assert.ok(reviews.version===1&&revision?.approved===true,message);
  if(incoming){
   // Some jobs predate the recovered portrait and explicitly pin a missing face.
   const missing=face==='missing'&&referenceSha256===null&&!!name&&revision.name===name;
   assert.ok(missing||/^[a-f0-9]{64}$/.test(referenceSha256),message);
   assert.equal(revision.targetReferenceSha256,referenceSha256,message);
  }
  assert.deepEqual(revision.previous,incoming?{}:sha256,message);
  assert.deepEqual(current,revision.current,message);
  assert.deepEqual(Object.keys(current).sort(),[...OFFICER_ART_SOURCE_KEYS].sort(),message);
  const valid=sanitizeOfficerArt({version:1,id:'original-officers',officers:{[id]:masters[id]}})[id];
  for(const scene of OFFICER_ART_SOURCE_KEYS){
   assert.ok(valid?.[scene],message);
   assert.equal(sha(await readFile(assetFile(valid[scene].url,resolve(root)))),current[scene],message);
  }
 }
 return local;
}
// A full roster can arrive after an accepted subset or a separate scenario.
// Reuse identical files, never replace a different face on ID alone.
export function extendPortraitSet(previous,incoming,masters){
 const rows=new Map();
 for(const set of [previous,incoming]){
  if(!set)continue;
  for(const face of validateFaceSet(set)){
   const {id}=face;
   if(!acceptsOfficerFace(masters[id],face))continue;
   const saved=rows.get(id);
   if(!saved)rows.set(id,face);
   else assert.equal(face.sha256,saved.sha256,'Conflicting portrait: '+id);
  }
 }
 const result={version:1,id:'officer-faces',files:[...rows.values()]};
 validateFaceSet(result);
 return result;
}
async function stagePortraits(entries,m,scope,root,catalog,digest){
 const ids=scope.targets.map(t=>t.id).sort();
 assert.ok(!m.mapModels);assert.equal(m.completedOfficers,718);assert.equal(m.preservedOfficers,114);
 assert.ok(Object.keys(entries).every(p=>p==='manifest.json'||p==='portraits/'||/^portraits\/[a-z0-9-]+\.webp$/.test(p)||/^[a-zA-Z0-9_-]+\.(json|txt|md)$/.test(p)));
 assert.equal(Object.keys(entries).filter(p=>p.endsWith('.webp')).length,718);
 assert.equal(m.approvedMasters,2154);assert.equal(m.unresolved,0);
 assert.equal(scope.preserve.length,114);assert.equal(ids.length,718);
 assert.deepEqual(m.files.map(t=>t.officerId).sort(),ids);
 const old=sanitizeAssetCatalog(catalog),masters=json(await readFile(assetFile(old.officers,root))).officers;
 assert.equal(new Set([...ids,...scope.preserve.map(o=>o.id)]).size,832,'Invalid portrait scope');
 const local=await verifyPreservedOfficers(root,masters,scope.preserve,scope.targets);
 const key=digest.slice(0,16),folder='./assets/officers/faces/'+key+'/',dir=assetFile(folder,root);
 const faces={version:1,id:'officer-faces',files:[]};
 const hashes=new Set();
 for(const e of m.files){
  const id=e.officerId;
  assert.match(id,/^[a-z0-9-]+$/);assert.equal(e.path,'portraits/'+id+'.webp');assert.equal(e.approved,true);
  assert.match(e.sourceSha256,/^[0-9a-f]{64}$/);
  const image=entries[e.path];assert.equal(sha(image),e.sha256);hashes.add(e.sha256);
  const info=await sharp(image,{limitInputPixels:2048**2}).metadata();assert.equal(info.format,'webp');
  faces.files.push({id,url:folder+id+'.webp',sha256:e.sha256,width:info.width,height:info.height});
 }
 assert.equal(hashes.size,718);validateFaceSet(faces);
 const previous=catalog.portraitSet?json(await readFile(assetFile(old.portraitSet,root))):null;
 const combined=extendPortraitSet(previous,faces,masters);
 const incoming=new Set(ids);
 assert.equal(combined.files.filter(e=>incoming.has(e.id)).length,718-local.size);
 await mkdir(dir,{recursive:true});
 for(const {id,url,sha256} of combined.files){
  if(url.startsWith(folder)&&incoming.has(id))await save(join(dir,id+'.webp'),entries['portraits/'+id+'.webp']);
  else assert.equal(sha(await readFile(assetFile(url,root))),sha256,'Changed portrait: '+id);
 }
 if(isDeepStrictEqual(previous,combined))return {field:'portraitSet',path:old.portraitSet,faces:combined};
 const body=JSON.stringify(combined,null,2)+'\n';
 const index='./assets/officers/faces/'+sha(body).slice(0,16)+'/';
 await mkdir(assetFile(index,root),{recursive:true});
 const path=index+'index.json';
 await save(assetFile(path,root),body);
 return {field:'portraitSet',path,faces:combined};
}
// Only serialize the last catalog update. Independent network transfers and
// browser verifications may run at the same time in either order.
async function publish(manifest,field,path,key,baseline){
 const lockPath=manifest+'.install.lock';
 let lock;
 for(let i=0;!lock;i++){
  try{lock=await open(lockPath,'wx');}
  catch(e){if(e.code!=='EEXIST'||i>=100)throw e;await new Promise(done=>setTimeout(done,50));}
 }
 try{
  const before=await readFile(manifest),current=json(before);
  if(isDeepStrictEqual(current[field],path))return;
  assert.deepEqual(current[field],baseline[field],'Another version was installed while verifying '+field);
  const next={...current,[field]:path,revision:current.revision+'-'+key};
  const tmp=manifest+'.'+randomUUID()+'.tmp';
  await writeFile(tmp,JSON.stringify(next,null,2)+'\n',{flag:'wx'});
  assert.equal(sha(await readFile(manifest)),sha(before),'Asset catalog changed during install');
  await rename(tmp,manifest);
 }finally{await lock.close();await unlink(lockPath);}
}
export async function installStrategicArt({archive,digest,kind,scope,replaceMapSha256,root=ASSET_ROOT}){
 assert.ok(['portraits','map','atlas'].includes(kind));
 const raw=await readFile(archive);assert.equal(sha(raw),digest);
 const map=kind==='map',atlas=kind==='atlas';
 assert.ok(raw.length<=(map?524288:atlas?21*1024**2:140000000));
 let count=0,size=0;
 const entries=unzipSync(raw,{filter:e=>{
  size+=e.originalSize;count++;
  if(atlas){
   assert.ok(count<=5&&size<=21*1024**2);
   assert.ok(e.name==='manifest.json'?e.originalSize<=65536:ATLAS_SEASONS.some(s=>e.name===s+'.webp')&&e.originalSize<=5*1024**2);
  }else assert.ok(size<=(map?1048576:512*1024*1024)&&count<=(map?2:4000));
  return true;
 }});
 assert.equal(Object.keys(entries).length,count,'Duplicate file in archive');
 const m=json(entries['manifest.json']),manifest=join(root,'manifest.json'),catalog=json(await readFile(manifest));
 const {field,path,faces}=map?await stageMap(entries,m,root):atlas?await stageAtlas(entries,m,root,digest):await stagePortraits(entries,m,scope,root,catalog,digest);
 if(isDeepStrictEqual(catalog[field],path))return;
 if(catalog[field]&&field!=='portraitSet'){
  if(!map||!replaceMapSha256)throw Error('A different set is already installed: '+field);
  assert.equal(sha(await readFile(assetFile(catalog[field],root))),replaceMapSha256,'Unexpected previous map kit');
 }
 const {checkStrategic3D}=await import('./verify-strategic-3d-ui.mjs');
 await checkStrategic3D({catalog:{...catalog,[field]:path},root,faces});
 await publish(manifest,field,path,digest.slice(0,16),catalog);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [kind,archive,digest,file]=process.argv.slice(2);
 await installStrategicArt({kind,archive,digest,scope:kind==='portraits'?json(await readFile(file)):undefined,replaceMapSha256:kind==='map'?file:undefined});
 console.log('Installed and verified '+kind);
}
