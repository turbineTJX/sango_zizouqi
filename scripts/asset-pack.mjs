import {readFile,writeFile,mkdir,copyFile,realpath,stat} from 'node:fs/promises';
import {resolve,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {ASSET_ROOT,PROJECT_ROOT,assetFile} from '../asset-workspace.mjs';
import {sanitizeAssetCatalog,catalogAssetURLs,publicAssetURL} from '../asset-catalog.mjs';
import {sanitizeOfficerArt} from '../art-assets.mjs';
import {NAMED_VOICE_ROSTER} from '../officer-voice-roster.mjs';
import {validateFaceSet} from '../map-art-delivery.mjs';
import {validateMapModels} from '../map-3d-geometry.mjs';
import {validateMapGPUManifest} from '../map-gpu-assets.mjs';

export async function validateAssetPack(root=ASSET_ROOT,sizes=null){
 const base=await realpath(root),catalogRaw=JSON.parse(await readFile(resolve(base,'manifest.json'),'utf8')),catalog=sanitizeAssetCatalog(catalogRaw);
 for(const name of ['art','terrains','foundations'])for(const [key,value] of Object.entries(catalogRaw.town?.[name]||{})){
  if(!Object.hasOwn(catalog.town[name],key)||(value!==''&&!publicAssetURL(value)))throw Error('Invalid town asset: '+name+'.'+key);
 }
 if(catalogRaw.officers&&!catalog.officers)throw Error('Invalid officer manifest URL');
 for(const kind of Object.keys(catalogRaw.mapFigures||{})){
  if(!Object.hasOwn(catalog.mapFigures,kind))throw Error('Invalid map figure: '+kind);
 }
 if(Object.keys(catalogRaw.music||{}).length!==Object.keys(catalog.music).length)throw Error('Invalid music entry');
 for(const [id,entry]of Object.entries(catalogRaw.music||{}))if(entry.sha256&&!catalog.music[id]?.sha256)throw Error('Invalid music hash: '+id);
 if(catalogRaw.musicCredits&&!catalog.musicCredits)throw Error('Invalid music credits');
 if(Object.keys(catalogRaw.voices||{}).length!==Object.keys(catalog.voices).length)throw Error('Invalid voice entry');
 if(catalogRaw.voiceCredits&&!catalog.voiceCredits)throw Error('Invalid voice credits');
 const files=new Map();
 const add=async(url,sha256)=>{
  const path=await realpath(assetFile(url,base));
  if(!path.startsWith(base+sep))throw Error('Asset leaves pack: '+url);
  const info=await stat(path);
  if(!info.isFile())throw Error('Not an asset file: '+url);
  sizes?.set(url,info.size);
  if(sha256){
   if(!/^[a-f0-9]{64}$/.test(sha256)||createHash('sha256').update(await readFile(path)).digest('hex')!==sha256)throw Error('Asset hash mismatch: '+url);
  }
  files.set(url,path);
 };
 for(const url of catalogAssetURLs(catalogRaw))await add(url);
 if(catalogRaw.portraitSet&&!catalog.portraitSet)throw Error('Invalid portrait set URL');
 const faceHashes=new Map();
 if(catalog.portraitSet)for(const e of validateFaceSet(JSON.parse(await readFile(files.get(catalog.portraitSet),'utf8')))){
  await add(e.url,e.sha256);
  faceHashes.set(e.id,e.sha256);
 }
 if(catalogRaw.mapModels&&!catalog.mapModels)throw Error('Invalid 3D model library URL');
 if(catalog.mapModels)validateMapModels(JSON.parse(await readFile(files.get(catalog.mapModels),'utf8')));
 if(catalogRaw.atlasPaint&&!catalog.atlasPaint)throw Error('Invalid seasonal atlas');
 for(const plate of Object.values(catalog.atlasPaint||{}))await add(plate.url,plate.sha256);
 if(catalogRaw.mapGPU&&!catalog.mapGPU)throw Error('Invalid map GPU manifest URL');
 if(catalog.mapGPU){const map=validateMapGPUManifest(JSON.parse(await readFile(files.get(catalog.mapGPU),'utf8')));for(const [url,e]of Object.entries(map.files))await add(url,e.sha256);}
 for(const entry of Object.values(catalog.music))if(entry.sha256)await add(entry.url,entry.sha256);
 for(const entry of Object.values(catalog.voices))await add(entry.url,entry.sha256);
 let officers=null;
 if(catalog.officers){
  officers=JSON.parse(await readFile(files.get(catalog.officers),'utf8'));
  if(officers.version!==1||officers.id!=='original-officers')throw Error('Invalid officer manifest');
  const accepted=sanitizeOfficerArt(officers);
  for(const [id,scenes] of Object.entries(officers.officers||{}))for(const [scene,entry] of Object.entries(scenes)){
   if(!accepted[id]?.[scene]||!Number.isInteger(entry.width)||entry.width<=0||!Number.isInteger(entry.height)||entry.height<=0)throw Error('Invalid officer scene: '+id+':'+scene);
   if(scene==='neutral'&&entry.portraitSha256!==undefined&&(!accepted[id][scene].portraitSha256||faceHashes.get(id)!==entry.portraitSha256))throw Error('Mismatched officer portrait: '+id);
   await add(entry.url,entry.sha256);
  }
 }
 return {catalog,officers,files};
}
// Never edit the source catalog. Some ancient officers in the base roster share a
// recording under its original speaker key, so keep those clips and their credits.
const sharedSpeakers=new Set(NAMED_VOICE_ROSTER.filter(v=>v.counterpart&&!v.counterpart.id.startsWith('s11-')).map(v=>v.id));
// A filename alone cannot identify a renamed copy of a playtest texture.
// Size is only a prefilter. A match requires the complete content digest.
export async function playtestGuard(){
 const {files,sources}=JSON.parse(await readFile(resolve(PROJECT_ROOT,'art/playtest/manifest.json'),'utf8'));
 const hashes=new Map(),sizes=new Set();
 for(const id of Object.keys(files)){
  const entry=sources[id];
  if(!/^[0-9a-f]{64}$/.test(entry?.sha256)||!Number.isSafeInteger(entry.bytes)||entry.bytes<1||!entry.source)throw Error('Missing playtest source record: '+id);
  hashes.set(entry.sha256,entry.source);sizes.add(entry.bytes);
 }
 function check(name,bytes){
  const source=hashes.get(createHash('sha256').update(bytes).digest('hex'));
  if(source)throw Error('Playtest file in release: '+name+' ('+source+')');
 }
 return {check,sizes,count:hashes.size};
}
const localClip=id=>{
 const speaker=/^character-(s11-\d+)-/.exec(id)?.[1];
 return speaker&&!sharedSpeakers.has(speaker);
};
// The studio record includes prompts, casting notes and reference dialogue.
// Publish only attribution and the identities of recordings actually shipped.
function publishedVoiceCredits(raw,voices){
 const fields=(row,keys)=>Object.fromEntries(keys.filter(key=>['number','string'].includes(typeof row?.[key])).map(key=>[key,row[key]]));
 const publicRecord=fields(raw,['version','kind','language','source','text','usage','license']);
 if(raw.tool){
  publicRecord.tool=fields(raw.tool,['name','url','model','license','generation','demo']);
  if(raw.tool.characterModels)publicRecord.tool.characterModels=fields(raw.tool.characterModels,['design','reuse','license','method']);
 }
 if(raw.characterReference)publicRecord.characterReference=fields(raw.characterReference,['title','url','method']);
 if(raw.characters)publicRecord.characters=Object.fromEntries(Object.entries(raw.characters)
  .filter(([id])=>!localClip('character-'+id+'-'))
  .map(([id,voice])=>[id,fields(voice,['name','speaker','method','clips'])]));
 if(raw.delivery){
  const ids=new Set(Object.keys(voices));
  publicRecord.delivery=raw.delivery.filter(clip=>!localClip(clip.id)).map(clip=>{
   if(!ids.delete(clip.id))throw Error('Unexpected or duplicate voice credit: '+clip.id);
   return fields(clip,['id','speaker','character']);
  });
  if(ids.size)throw Error('Missing voice credit: '+ids.values().next().value);
  publicRecord.clips=publicRecord.delivery.length;
 }
 return publicRecord;
}
export async function releaseAssetPack(root=ASSET_ROOT){
 const sizes=new Map(),pack=await validateAssetPack(root,sizes),{catalog,officers,files}=pack;
 const replacements=new Map(),removed=new Set(),keep=new Set();
 const replace=(url,value)=>replacements.set(url,Buffer.from(JSON.stringify(value)));
 if(officers){
  for(const [id,scenes] of Object.entries(officers.officers)){
   const local=id.startsWith('s11-');
   for(const scene of Object.values(scenes))(local?removed:keep).add(scene.url);
   if(local)delete officers.officers[id];
  }
  replace(catalog.officers,publishedOfficerManifest(officers));
 }
 if(catalog.portraitSet){
  const faces=JSON.parse(await readFile(files.get(catalog.portraitSet),'utf8'));
  faces.files=faces.files.filter(face=>{
   const local=face.id.startsWith('s11-');
   (local?removed:keep).add(face.url);
   return !local;
  });
  if(faces.files.length)replace(catalog.portraitSet,faces);
  else {removed.add(catalog.portraitSet);catalog.portraitSet='';}
 }
 const excludedClips=Object.keys(catalog.voices).filter(localClip);
 for(const id of excludedClips){
  const clip=catalog.voices[id];
  removed.add(clip.url);delete catalog.voices[id];
 }
 if(catalog.voiceCredits){
  const credits=JSON.parse(await readFile(files.get(catalog.voiceCredits),'utf8'));
  replace(catalog.voiceCredits,publishedVoiceCredits(credits,catalog.voices));
 }
 for(const url of catalogAssetURLs(catalog))keep.add(url);
 for(const url of removed)if(!keep.has(url))files.delete(url);
 const guard=await playtestGuard();
 for(const [url,path] of files){
  if(/\/(?:playtest|local-art|candidates?|identity|batches|receipts-history)\/|\/(?:receipts|identities|art-direction)\.json$/i.test(url))throw Error('Private asset path: '+url);
  const replacement=replacements.get(url);
  if(guard.sizes.has(replacement?.length??sizes.get(url)))guard.check(url,replacement??await readFile(path));
 }
 return {...pack,replacements};
}
export async function bundleAssetPack(out,root=ASSET_ROOT){
 const pack=await releaseAssetPack(root);
 if(pack.catalog.mapGPU){const {buildMapAssets}=await import('./build-map-assets.mjs');await buildMapAssets({root,check:true});}
 // Only the public catalog and its declared runtime files cross this boundary.
 await mkdir(out,{recursive:true});
 for(const [url,source] of pack.files){
  const target=assetFile(url,resolve(out));await mkdir(dirname(target),{recursive:true});
  if(pack.replacements.has(url))await writeFile(target,pack.replacements.get(url));
  else await copyFile(source,target);
 }
 await writeFile(resolve(out,'manifest.json'),JSON.stringify(pack.catalog,null,2)+'\n');
 await validateAssetPack(out);
 return pack;
}
export function publishedOfficerManifest(raw){
 const officers={version:1,id:'original-officers',officers:sanitizeOfficerArt(raw)};
 for(const [id,scenes]of Object.entries(officers.officers))for(const [scene,entry]of Object.entries(scenes))entry.sha256=raw.officers[id][scene].sha256;
 return officers;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [command='check',destination]=process.argv.slice(2);
 if(!['check','bundle'].includes(command))throw Error('Usage: asset-pack.mjs check | bundle [directory]');
 const out=command==='bundle'?resolve(destination||resolve(PROJECT_ROOT,'dist','art-'+Date.now())):null;
 const pack=out?await bundleAssetPack(out):await validateAssetPack();
 if(!out&&pack.catalog.mapGPU){const {buildMapAssets}=await import('./build-map-assets.mjs');await buildMapAssets({check:true});}
 console.log(JSON.stringify({id:pack.catalog.id,revision:pack.catalog.revision,files:pack.files.size,...(out?{directory:out}:{root:ASSET_ROOT})},null,2));
}
