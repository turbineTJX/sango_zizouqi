// Install a single verified private delta. All files are content-addressed;
// an interrupted copy cannot make a partially updated asset catalog visible.
import {readFile,writeFile,rename,mkdir,open,unlink} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import sharp from 'sharp';
import {ASSET_ROOT,assetFile} from '../asset-workspace.mjs';
import {validateMapModels} from '../map-3d-geometry.mjs';
import {validateFaceSet} from '../map-art-delivery.mjs';
import {sanitizeAssetCatalog} from '../asset-catalog.mjs';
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
async function stagePortraits(entries,m,scope,root,catalog,digest){
 const ids=scope.targets.map(t=>t.id).sort();
 assert.ok(!m.mapModels);assert.equal(m.completedOfficers,718);assert.equal(m.preservedOfficers,114);
 assert.ok(Object.keys(entries).every(p=>p==='manifest.json'||p==='portraits/'||/^portraits\/[a-z0-9-]+\.webp$/.test(p)||/^[a-zA-Z0-9_-]+\.(json|txt|md)$/.test(p)));
 assert.equal(Object.keys(entries).filter(p=>p.endsWith('.webp')).length,718);
 assert.equal(m.approvedMasters,2154);assert.equal(m.unresolved,0);
 assert.equal(scope.preserve.length,114);assert.equal(ids.length,718);
 assert.deepEqual(m.files.map(t=>t.officerId).sort(),ids);
 const old=sanitizeAssetCatalog(catalog),masters=json(await readFile(assetFile(old.officers,root))).officers;
 for(const o of scope.preserve)for(const [key,digest] of Object.entries(o.sha256))assert.equal(masters[o.id]?.[key]?.sha256,digest,'Existing officer changed: '+o.id);
 const key=digest.slice(0,16),folder='./assets/officers/faces/'+key+'/',dir=assetFile(folder,root);
 const faces={version:1,id:'officer-faces',files:[]};
 const hashes=new Set();
 for(const e of m.files){
  const id=e.officerId;
  assert.match(id,/^[a-z0-9-]+$/);assert.equal(e.path,'portraits/'+id+'.webp');assert.equal(e.approved,true);
  assert.match(e.sourceSha256,/^[0-9a-f]{64}$/);assert.ok(!masters[id],'Existing officer overlaps portrait delta');
  const image=entries[e.path];assert.equal(sha(image),e.sha256);hashes.add(e.sha256);
  const info=await sharp(image,{limitInputPixels:2048**2}).metadata();assert.equal(info.format,'webp');
  faces.files.push({id,url:folder+id+'.webp',sha256:e.sha256,width:info.width,height:info.height});
 }
 assert.equal(hashes.size,718);validateFaceSet(faces);
 await mkdir(dir,{recursive:true});
 for(const e of m.files)await save(join(dir,e.officerId+'.webp'),entries[e.path]);
 const path=folder+'index.json';
 await save(assetFile(path,root),JSON.stringify(faces));
 return {field:'portraitSet',path,faces};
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
  if(current[field]===path)return;
  assert.equal(current[field],baseline[field],'Another version was installed while verifying '+field);
  const next={...current,[field]:path,revision:current.revision+'-'+key};
  const tmp=manifest+'.'+randomUUID()+'.tmp';
  await writeFile(tmp,JSON.stringify(next,null,2)+'\n',{flag:'wx'});
  assert.equal(sha(await readFile(manifest)),sha(before),'Asset catalog changed during install');
  await rename(tmp,manifest);
 }finally{await lock.close();await unlink(lockPath);}
}
export async function installStrategicArt({archive,digest,kind,scope,replaceMapSha256,root=ASSET_ROOT}){
 assert.ok(['portraits','map'].includes(kind));
 const raw=await readFile(archive);assert.equal(sha(raw),digest);
 const map=kind==='map';
 assert.ok(raw.length<=(map?524288:140000000));
 let count=0,size=0;
 const entries=unzipSync(raw,{filter:e=>{
  size+=e.originalSize;count++;
  assert.ok(size<=(map?1048576:512*1024*1024)&&count<=(map?2:4000));
  return true;
 }});
 assert.equal(Object.keys(entries).length,count,'Duplicate file in archive');
 const m=json(entries['manifest.json']),manifest=join(root,'manifest.json'),catalog=json(await readFile(manifest));
 const {field,path,faces}=map?await stageMap(entries,m,root):await stagePortraits(entries,m,scope,root,catalog,digest);
 if(catalog[field]===path)return;
 if(catalog[field]){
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
