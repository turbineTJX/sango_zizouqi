// Evidence for a release review, not a grant of rights. Examine the filtered
// catalog and the bytes that ship, leaving all source production data intact.
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,normalize,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {extractFile,listPackage} from '@electron/asar';
import {ASSET_ROOT,PROJECT_ROOT} from '../asset-workspace.mjs';
import {BASE_OFFICER_CATALOG} from '../officer-catalog.mjs';
import {releaseAssetPack,playtestGuard} from './asset-pack.mjs';
import {buildDesktopManual} from './build-desktop-manual.mjs';

const json=async path=>JSON.parse(await readFile(path,'utf8'));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const project=path=>join(PROJECT_ROOT,path);

async function manualEvidence(read,guard){
 const script=(await read('manual.js')).toString();
 const manual=JSON.parse(script.match(/const manual=(.*);\n/)[1]);
 const captures=Object.values(manual.captures);
 for(const shot of captures){
  assert.match(shot.file,/^images\/player-actions\/[\w-]+\.webp$/);
  assert.notEqual(shot.playtestArt,true,'Playtest art enabled: '+shot.file);
  guard.check(shot.file,await read(shot.file));
 }
 return {screenshots:captures.length,withoutOverlayEvidence:captures.filter(s=>s.playtestArt!==false).length};
}

export async function auditDesktopMedia(archive){
 const guard=await playtestGuard(),read=name=>extractFile(archive,normalize('code/'+name));
 const font=await json(project('ui-fonts/provenance.json'));
 assert.equal(hash(read(font.file)),font.woff2Sha256,'Unexpected desktop font');
 const notices={notoSerifSC:'ui-fonts/OFL.txt',three:'vendor/three/LICENSE.txt',pixi:'vendor/pixi/LICENSE.txt',
  messagepack:'node_modules/@msgpack/msgpack/LICENSE',fflate:'node_modules/fflate/LICENSE'};
 for(const [name,path] of Object.entries(notices))assert.equal(hash(read('licenses/'+name+'.txt')),hash(await readFile(project(path))),path);
 const art=await json(project('ui-materials/provenance.json'));
 for(const name of listPackage(archive).map(path=>path.replaceAll('\\','/'))){
  if(!/^\/code\/[^/]+\.(?:webp|png|jpe?g|svg)$/i.test(name))continue;
  const file=name.slice('/code/'.length),bytes=read(file);
  guard.check(file,bytes);
  if(!file.endsWith('.svg'))assert.ok(art.assets.some(a=>a.file===file),'Missing UI art source: '+file);
  const source=['icon.svg','landscape-scroll.svg'].includes(file)?file:'ui-materials/'+file;
  assert.equal(hash(bytes),hash(await readFile(project(source))),source);
 }
 return {font:font.file,notices:Object.keys(notices),...await manualEvidence(file=>read('manual/'+file),guard)};
}

async function auditReleaseAssets(){
 const {catalog,files,replacements,officers}=await releaseAssetPack();
 const record=async url=>JSON.parse(replacements.get(url)??await readFile(files.get(url)));
 const voice=await record(catalog.voiceCredits),music=await record(catalog.musicCredits);
 assert.ok(voice.tool?.license&&voice.tool?.model&&voice.tool.characterModels?.license,'Missing voice model attribution');
 assert.ok(music.soundfont?.license&&music.soundfont?.source&&music.composition,'Missing music credits');
 assert.deepEqual(voice.delivery.map(c=>c.id).sort(),Object.keys(catalog.voices).sort());
 assert.deepEqual(music.tracks.map(c=>c.id).sort(),Object.keys(catalog.music).sort());
 for(const entry of Object.values(catalog.music))assert.match(entry.sha256,/^[a-f0-9]{64}$/);
 const faces=await record(catalog.portraitSet);
 const receipts=await json(join(ASSET_ROOT,'officers/receipts.json'));
 const ids=new Set(faces.files.map(f=>f.id));
 let scenes=0;
 for(const [id,poses] of Object.entries(officers.officers)){
  ids.add(id);
  for(const pose of Object.values(poses)){
   assert.ok(Object.values(receipts[id]||{}).some(r=>r.approved&&r.sha256===pose.sha256),'Missing approved receipt: '+pose.url);
   scenes++;
  }
 }
 for(const id of ids)assert.ok(!id.startsWith('s11-'),'Local-only portrait: '+id);
 const guard=await playtestGuard(),out=await mkdtemp(join(tmpdir(),'sango-manual-audit-'));
 try{
  await buildDesktopManual(PROJECT_ROOT,out);
  const manual=await manualEvidence(file=>readFile(join(out,file)),guard);
  console.log(JSON.stringify({declaredFiles:files.size,excludedPlaytestHashes:guard.count,portraitFiles:faces.files.length,
   approvedScenes:scenes,baseOfficers:BASE_OFFICER_CATALOG.length,missingBaseArt:BASE_OFFICER_CATALOG.filter(u=>!ids.has(u.id)).map(u=>u.id),
   voiceClips:voice.clips,tracks:music.tracks.length,manual,requiresHumanReview:['reference art','screenshots','third-party terms']},null,2));
 }finally{assert.equal(dirname(resolve(out)),resolve(tmpdir()));await rm(out,{recursive:true,force:true});}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await auditReleaseAssets();
