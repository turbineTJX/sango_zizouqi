import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,mkdtemp,rm,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';
import {OFFICER_ART_FORMAT_VERSION,OFFICER_ART_LEGACY_VERSION} from '../officer-art-scenes.mjs';
import {publicAssetURL,assetCatalog,applyAssetCatalog,catalogAssetURLs,sanitizeAssetCatalog,ATLAS_SEASONS} from '../asset-catalog.mjs';
import {assetFile,resolveAssetRoot,PROJECT_ROOT} from '../asset-workspace.mjs';
import {serveAssets} from '../asset-server.mjs';
import {bundleAssetPack,releaseAssetPack,validateAssetPack,playtestGuard} from '../scripts/asset-pack.mjs';
import {buildArtArchive} from '../scripts/build-art-pack.mjs';
import {readAssetArchive} from '../asset-archive.mjs';
import {extendPortraitSet,verifyPreservedOfficers} from '../scripts/install-strategic-art.mjs';
import {art,sanitizeOfficerArt} from '../art-assets.mjs';
import {mergeOfficerFaces} from '../map-art-delivery.mjs';
import {TOWN_ART,townSprite} from '../town-art.mjs';
import {MAP_FIGURES,MARCH_FRAMES} from '../map-figure-layout.mjs';

test('the public pack ships a full set of uncropped, dyeable movement and idle poses',async()=>{
 const raw=JSON.parse(await readFile(join(PROJECT_ROOT,'assets/manifest.json'),'utf8'));
 const {mapFigures}=sanitizeAssetCatalog(raw),urls=catalogAssetURLs(raw);
 assert.deepEqual(Object.keys(mapFigures),Object.keys(MAP_FIGURES));
 assert.deepEqual(sanitizeAssetCatalog({...raw,mapFigures:{army:'../local.webp',scout:'https://example.org/scout.webp'}}).mapFigures,{});
 for(const [kind,url] of Object.entries(mapFigures)){
  assert.ok(urls.includes(url));
  const {data,info}=await sharp(join(PROJECT_ROOT,url)).raw().toBuffer({resolveWithObject:true});
  const w=MAP_FIGURES[kind].width*4,h=MAP_FIGURES[kind].height*4;
  assert.deepEqual([info.width,info.height,info.channels],[w*(MARCH_FRAMES+1),h*2,4]);
  for(let frame=0;frame<=MARCH_FRAMES;frame++){
   let visible=0,cloth=0,cut=0;
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const alpha=4*(y*info.width+frame*w+x)+3;
    if(data[alpha]>90){
     visible++;
     if(!x||!y||x===w-1||y===h-1)cut++;
    }
    if(data[alpha+h*info.width*4]>90)cloth++;
   }
   assert.ok(visible>w*h*.1&&cloth>0&&!cut,kind+' frame '+frame+' '+JSON.stringify({visible,cloth,cut}));
  }
 }
});

const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
test('a later portrait delivery keeps other scenarios, existing URLs and reviewed three-pose art',()=>{
 const face=(id,batch)=>({id,url:'./assets/officers/faces/'+batch.repeat(16)+'/'+id+'.webp',sha256:digest(id),width:384,height:384});
 const pack=(...files)=>({version:1,id:'officer-faces',files});
 const existing=pack(face('s11-132','a'),face('person-347','a'),face('chu','a'));
 const next=pack(face('person-347','b'),face('person-751','b'),face('chu','b'));
 const masters={chu:{neutral:{}}};
 const combined=extendPortraitSet(existing,next,masters);
 assert.deepEqual(combined,pack(existing.files[0],existing.files[1],next.files[1]));
 assert.deepEqual(extendPortraitSet(combined,next,masters),combined);
 assert.throws(()=>extendPortraitSet(existing,pack({...next.files[0],sha256:digest('other')}),masters),/Conflicting portrait/);
 assert.throws(()=>extendPortraitSet(existing,pack(next.files[0],next.files[0]),masters),/Invalid officer face/);
});
test('an explicitly paired roster crop survives subsequent deliveries and leaves all three poses intact',()=>{
 const id='person-817',sha256=digest('paired');
 const pose=scene=>({url:'./assets/officers/generated/v4/'+id+'/'+scene+'.png',width:971,height:1619});
 const masters=sanitizeOfficerArt({version:1,id:'original-officers',officers:{[id]:{
  neutral:{...pose('neutral'),portraitSha256:sha256},work:pose('work'),command:pose('command')
 }}});
 const face={id,sha256,width:366,height:366,url:'./assets/officers/faces/0123456789abcdef/'+id+'.webp'};
 const pack={version:1,id:'officer-faces',files:[face]},wrong={...pack,files:[{...face,sha256:digest('other')}]};
 assert.equal(mergeOfficerFaces(masters,wrong)[id],masters[id]);
 assert.deepEqual(extendPortraitSet(pack,wrong,masters),pack);
 const view=Object.create(art);
 Object.assign(view,{enabled:true,officers:mergeOfficerFaces(masters,pack),failed:new Set()});
 for(const scene of ['roster','portrait'])assert.equal(view.portraitURL(id,scene),face.url);
 for(const [scene,source] of [['detail','neutral'],['domestic','work'],['command','command'],['battle','command']])assert.equal(view.portraitURL(id,scene),pose(source).url);
 view.failed.add(face.url);
 assert.equal(view.portraitURL(id),pose('neutral').url);
});
async function fixture(t){
 const dir=await mkdtemp(join(tmpdir(),'sango-assets-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const root=join(dir,'art'),url='./assets/officers/generated/v8/cao/portrait.png',bytes=Buffer.from('approved image');
 await mkdir(join(root,'town'),{recursive:true});await mkdir(join(root,'officers/generated/v8/cao'),{recursive:true});
 const catalog={version:1,id:'test-art',revision:'8',officers:'./assets/officers/manifest.json',town:{art:{buildings:'./assets/town/new-atlas.webp'}}};
 const officers={version:1,id:'original-officers',officers:{cao:{portrait:{url,width:1024,height:1024,sha256:digest(bytes)}}}};
 await writeFile(join(root,'manifest.json'),JSON.stringify(catalog));await writeFile(join(root,'officers/manifest.json'),JSON.stringify(officers));
 await writeFile(join(root,'town/new-atlas.webp'),'new town');await writeFile(assetFile(url,root),bytes);
 await writeFile(join(root,'officers/receipts.json'),'private production');await writeFile(join(root,'officers/candidate.png'),'unapproved');
 return {dir,root,url,catalog,officers};
}
test('directory and archive retain attribution but exclude voice studio instructions even without local scenarios',async t=>{
 const {root,dir,catalog}=await fixture(t),id='character-cao-start';
 const bytes=Buffer.from('clip'),url='./assets/cao.wav';
 catalog.voices={[id]:{url,sha256:digest(bytes),text:'出发',duration:1}};
 catalog.voiceCredits='./assets/credits.json';
 const credits={source:'example',tool:{license:'Apache-2.0',characterModels:{design:'model url',license:'license'}},
  delivery:[{id,speaker:'character:cao',character:'cao',instruct:'private',design:'private'}],
  characters:{cao:{name:'曹操',timbre:'private',anchor:'private',clips:1}},studio:'private'};
 await writeFile(join(root,'manifest.json'),JSON.stringify(catalog));
 await writeFile(assetFile(url,root),bytes);
 await writeFile(join(root,'credits.json'),JSON.stringify(credits));
 await bundleAssetPack(join(dir,'out'),root);
 await buildArtArchive(join(dir,'pack/art.pack'),root);
 const published=JSON.parse(await readFile(join(dir,'out/credits.json'),'utf8'));
 const packed=await readAssetArchive(join(dir,'pack'));
 assert.deepEqual(JSON.parse(Buffer.from(packed.files.get('credits.json')).toString()),published);
 assert.deepEqual(published,{source:credits.source,tool:credits.tool,clips:1,characters:{cao:{name:'曹操',clips:1}},
  delivery:[{id,speaker:'character:cao',character:'cao'}]});
 assert.deepEqual(JSON.parse(await readFile(join(root,'credits.json'),'utf8')),credits);
 for(const delivery of [[],[...credits.delivery,...credits.delivery]]){
  await writeFile(join(root,'credits.json'),JSON.stringify({...credits,delivery}));
  await assert.rejects(releaseAssetPack(root),/voice credit/);
 }
});
test('release rejects both a renamed playtest file and a production path registered as public art',async t=>{
 const {root,catalog}=await fixture(t),guard=await playtestGuard();
 const art=join(PROJECT_ROOT,'art/playtest'),{files}=JSON.parse(await readFile(join(art,'manifest.json')));
 const sample=await readFile(join(art,Object.values(files)[0]));
 assert.ok(guard.sizes.has(sample.length));
 assert.throws(()=>guard.check('town/renamed.webp',sample),/Playtest file/);
 await mkdir(join(root,'candidates'));
 await writeFile(join(root,'candidates/preview.webp'),'private');
 catalog.town.art.buildings='./assets/candidates/preview.webp';
 await writeFile(join(root,'manifest.json'),JSON.stringify(catalog));
 await assert.rejects(releaseAssetPack(root),/Private asset path/);
});
test('a pending portrait delivery preserves only the pinned images or a fully verified local replacement',async t=>{
 const {root,officers}=await fixture(t);
 const previous={portrait:officers.officers.cao.portrait.sha256},preserve=[{id:'cao',sha256:previous}];
 await verifyPreservedOfficers(root,officers.officers,preserve);
 const masters={cao:{}},current={};
 for(const scene of ['neutral','work','command']){
  const url='./assets/officers/generated/v8/cao/'+scene+'.png';
  await writeFile(assetFile(url,root),scene);
  current[scene]=digest(scene);
  masters.cao[scene]={url,sha256:current[scene]};
 }
 const check=()=>verifyPreservedOfficers(root,masters,preserve);
 const review=changes=>writeFile(join(root,'officers/replacements.json'),JSON.stringify({
  version:1,officers:{cao:{approved:true,previous,current,...changes}}
 }));
 await assert.rejects(check,/Existing officer changed/);
 for(const bad of [{approved:false},{previous:{portrait:digest('other')}},{current:{...current,work:digest('other')}}]){
  await review(bad);await assert.rejects(check,/Existing officer changed/);
 }
 await review({});await check();
 const targets=[{id:'cao',referenceSha256:digest('pinned face')},{id:'liao',referenceSha256:digest('another face')}];
 const checkNew=()=>verifyPreservedOfficers(root,masters,[],targets);
 await assert.rejects(checkNew,/Existing officer changed/);
 await review({previous:{},targetReferenceSha256:targets[1].referenceSha256});
 await assert.rejects(checkNew,/Existing officer changed/);
 await review({previous:{},targetReferenceSha256:targets[0].referenceSha256});
 assert.deepEqual(await checkNew(),new Set(['cao']));
 const lost={id:'cao',face:'missing',name:'曹操',referenceSha256:null};
 const checkMissing=()=>verifyPreservedOfficers(root,masters,[],[lost]);
 await assert.rejects(checkMissing,/Existing officer changed/);
 await review({previous:{},name:lost.name,targetReferenceSha256:null});
 assert.deepEqual(await checkMissing(),new Set(['cao']));
 for(const bad of [{face:'unique'},{name:'许褚'},{referenceSha256:undefined}])
  await assert.rejects(verifyPreservedOfficers(root,masters,[],[{...lost,...bad}]),/Existing officer changed/);
 await review({});
 const url=masters.cao.command.url;
 masters.cao.command.url=url.replace('/cao/','/other/');
 await assert.rejects(check,/Existing officer changed/);
 masters.cao.command.url=url;
 await writeFile(assetFile(url,root),'unreviewed');
 await assert.rejects(check,/Existing officer changed/);
});
test('the optional seasonal atlas is all-or-nothing and its published files are hash checked',async t=>{
 const {root,dir,catalog}=await fixture(t);
 const atlas=catalog.atlasPaint={};
 for(const season of ATLAS_SEASONS){
  const url='./assets/town/'+season+'.webp';
  atlas[season]={url,sha256:digest(season),width:3072,height:3072};
  await writeFile(assetFile(url,root),season);
 }
 await writeFile(join(root,'manifest.json'),JSON.stringify(catalog));
 const pack=await bundleAssetPack(join(dir,'atlas'),root);
 for(const {url} of Object.values(atlas))assert.ok(pack.files.has(url)&&catalogAssetURLs(catalog).includes(url));
 for(const spring of [null,atlas.winter,{...atlas.spring,width:8192},{...atlas.spring,url:'../escape.webp'},{...atlas.spring,sha256:'broken'}]){
  assert.equal(sanitizeAssetCatalog({...catalog,atlasPaint:{...atlas,spring}}).atlasPaint,null);
 }
 await writeFile(assetFile(atlas.spring.url,root),'corrupt');
 await assert.rejects(validateAssetPack(root),/hash mismatch/);
});
test('asset IDs resolve renamed files and future art revisions without changing rendering',async()=>{
 const previous=structuredClone(assetCatalog);
 try{
  const catalog={version:1,id:'test-art',revision:'42',town:{art:{buildings:'./assets/town/atlas-42.webp'}}};
  applyAssetCatalog(catalog);assert.equal(TOWN_ART.buildings,catalog.town.art.buildings);assert.match(townSprite('commerce'),/atlas-42\.webp/);
  assert.deepEqual(catalogAssetURLs(catalog),['./assets/town/atlas-42.webp']);
  const url='./assets/officers/generated/v42/cao/portrait.png';
  assert.equal(sanitizeOfficerArt({version:1,id:'original-officers',officers:{cao:{portrait:{url}}}}).cao.portrait.url,url);
 }finally{applyAssetCatalog(previous);}
 for(const url of ['https://x/a.png','./assets/../secret.png','./assets/.private/a.png','./assets/a\\b.png','./assets/x.png?query','./assets/a.png" onload="x'])assert.equal(publicAssetURL(url),null);
});
test('asset mount config uses the code root and permits a separate art checkout',async t=>{
 const {dir}=await fixture(t),code=join(dir,'code');await mkdir(join(code,'.local'),{recursive:true});
 assert.equal(resolveAssetRoot(code,{}),join(code,'assets'));
 await writeFile(join(code,'.local/assets.json'),JSON.stringify({root:'../art'}));assert.equal(resolveAssetRoot(code,{}),join(dir,'art'));
 assert.equal(resolveAssetRoot(code,{SANGO_ASSET_ROOT:'../replacement'}),join(dir,'replacement'));
 assert.throws(()=>assetFile('./assets/../../secret',join(dir,'art')),/leaves/);
});
test('optional battlefield textures survive renamed-file bundling and clear with a code-only pack',async t=>{
 const {root,dir,catalog}=await fixture(t),previous=structuredClone(assetCatalog);
 const art={ground:'./assets/terrain-revision-2.webp',tree:'./assets/tree-revision-7.png'};
 catalog.battlefield=art;
 await writeFile(join(root,'manifest.json'),JSON.stringify(catalog));
 for(const url of Object.values(art))await writeFile(assetFile(url,root),'runtime texture');
 const out=join(dir,'battlefield-bundle'),pack=await bundleAssetPack(out,root);
 assert.equal(pack.files.size,5);assert.deepEqual((await validateAssetPack(out)).catalog.battlefield,art);
 try{
  applyAssetCatalog(catalog);assert.deepEqual(assetCatalog.battlefield,art);
  applyAssetCatalog({version:1,id:'empty'});assert.deepEqual(assetCatalog.battlefield,{ground:'',tree:''});
 }finally{applyAssetCatalog(previous);}
});
test('the real HTTP asset route reads an external pack and observes updates without a server restart',async t=>{
 const {root}=await fixture(t),server=createServer(async(req,res)=>{if(!await serveAssets(new URL(req.url,'http://localhost').pathname,res,root)){res.writeHead(404);res.end();}});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));t.after(()=>new Promise(ok=>server.close(ok)));
 const base='http://127.0.0.1:'+server.address().port;
 assert.equal((await (await fetch(base+'/assets/manifest.json')).json()).id,'test-art');
 let r=await fetch(base+'/assets/town/new-atlas.webp');assert.equal(r.headers.get('content-type'),'image/webp');assert.equal(await r.text(),'new town');
 await writeFile(join(root,'town/new-atlas.webp'),'revised town');assert.equal(await (await fetch(base+'/assets/town/new-atlas.webp')).text(),'revised town');
 for(const path of ['/assets/%2eprivate/x.json','/assets/town/..%5c..%5csecret.png','/assets/town/code.js']){
  const response={writeHead(code){this.code=code;},end(){}};await serveAssets(decodeURIComponent(path),response,root);assert.equal(response.code,403);
 }
 assert.equal((await fetch(base+'/assets/missing.png')).status,404);
});
test('art bundling copies only declared runtime files and rejects broken or changed assets',async t=>{
 const {root,dir,url,officers}=await fixture(t),out=join(dir,'bundle');const pack=await bundleAssetPack(out,root);assert.equal(pack.files.size,3);
 assert.deepEqual((await readdir(join(out,'officers'))).sort(),['generated','manifest.json']);
 assert.equal((await validateAssetPack(out)).catalog.revision,'8');
 await writeFile(assetFile(url,root),'changed after approval');await assert.rejects(validateAssetPack(root),/hash mismatch/);
 officers.officers.cao.portrait.url='./assets/officers/generated/v8/other/portrait.png';await writeFile(join(root,'officers/manifest.json'),JSON.stringify(officers));await assert.rejects(validateAssetPack(root),/Invalid officer scene/);
});
test('browser initialization loads both manifests and a missing pack restores the code-only fallback',async t=>{
 const {catalog,officers,url}=await fixture(t),oldFetch=globalThis.fetch,previous=structuredClone(assetCatalog),saved={pack:art.pack,officers:art.officers,images:art.images,failed:art.failed,enabled:art.enabled};
 const calls=[];
 try{
  art.images=new Map();art.failed=new Set();globalThis.fetch=async path=>{calls.push(path);const data=path==='./assets/manifest.json'?catalog:path===catalog.officers?officers:{version:1,id:'builtin'};return new Response(JSON.stringify(data));};
  await art.init();assert.equal(art.portraitURL('cao'),url);assert.equal(TOWN_ART.buildings,catalog.town.art.buildings);assert.ok(calls.includes(catalog.officers));
  globalThis.fetch=async()=>new Response('',{status:404});await art.init();assert.equal(art.portraitURL('cao'),null);assert.equal(TOWN_ART.buildings,'');assert.equal(townSprite('commerce'),'');
 }finally{globalThis.fetch=oldFetch;Object.assign(art,saved);applyAssetCatalog(previous);}
});
test('officer production writes to the configured art checkout and returns actual reference paths',async t=>{
 const {root}=await fixture(t);
 const direction={styleVersion:'test',priority:['cao'],profiles:{cao:{identity:'曹操',signature:'测试',role:{primary:'ruler',secondary:[],evidence:'人物身份',bearing:'沉稳领袖'}}}};
 await writeFile(join(root,'officers/art-direction.json'),JSON.stringify(direction));await writeFile(join(root,'officers/identities.json'),'{}');
 await writeFile(join(root,'officers/receipts.json'),'{}');
 const result=JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',"const {officerArtJobs}=await import('./scripts/officer-art.mjs');const jobs=await officerArtJobs(['cao']);console.log(JSON.stringify(jobs.map(({output,outputFile,referenceFile})=>({output,outputFile,referenceFile}))));"],{cwd:PROJECT_ROOT,env:{...process.env,SANGO_ASSET_ROOT:root},windowsHide:true,encoding:'utf8'}));
 assert.equal(result.length,3);assert.equal(result[0].output,'assets/officers/generated/v4/cao/neutral.png');assert.equal(result[0].outputFile,join(root,'officers/generated/v4/cao/neutral.png'));assert.equal(result[0].referenceFile,null);
 assert.deepEqual(JSON.parse(await readFile(join(root,'officers/manifest.json'),'utf8')).officers,{});
});

test('campaign art survives a manifest rebuild and rejects ambiguous scenario IDs',async t=>{
 const {root}=await fixture(t),folder=join(root,'officers'),id='s11-167';
 const run=(...args)=>execFileSync(process.execPath,['scripts/officer-art.mjs',...args],{
  cwd:PROJECT_ROOT,env:{...process.env,SANGO_ASSET_ROOT:root},windowsHide:true,encoding:'utf8',stdio:'pipe'
 });
 const role={primary:'commander',secondary:['martial'],evidence:'完颜娄室领军西征',bearing:'沉稳'};
 await writeFile(join(folder,'receipts.json'),'{}');
 await writeFile(join(folder,'art-direction.json'),JSON.stringify({styleVersion:'test',profiles:{[id]:{role}}}));
 const file=join(root,'standing.png'),prompt=join(root,'prompt.txt');
 const png=await sharp({create:{width:600,height:1000,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).png().toBuffer();
 await writeFile(file,png);
 await writeFile(prompt,'test standing master');
 run('import',id,'neutral',file,'--approve','--prompt-file',prompt);
 run('status','--officers',id);
 const {officers}=await validateAssetPack(root);
 assert.equal(officers.officers[id].neutral.sha256,digest(png));
 assert.throws(()=>run('status','--officers','s11-700'),/未知武将ID/);
});

test('old active batches retain candidates while resuming exactly three master tasks',async t=>{
 const {root}=await fixture(t),officers=join(root,'officers');
 await writeFile(join(officers,'art-direction.json'),JSON.stringify({styleVersion:'test',priority:['cao'],profiles:{cao:{identity:'曹操',signature:'测试',role:{primary:'ruler',secondary:[],evidence:'人物身份',bearing:'沉稳领袖'}}}}));
 await writeFile(join(officers,'identities.json'),'{}');await writeFile(join(officers,'receipts.json'),'{}');await mkdir(join(officers,'batches'));
 const jobs=[{id:'cao:portrait',officerId:'cao',scene:'portrait',candidate:{file:'old-candidate.png',referenceSha256:'actual-old-reference'},attempts:[{file:'old-candidate.png'}]}];
 await writeFile(join(officers,'batches/index.json'),JSON.stringify({version:1,active:'batch-0001',batches:['batch-0001']}));
 await writeFile(join(officers,'batches/batch-0001.json'),JSON.stringify({version:1,id:'batch-0001',status:'active',formatVersion:'scene-neutral-v3',officerIds:['cao'],jobs}));
 const run=args=>execFileSync(process.execPath,['scripts/officer-art-batch.mjs',...args],{cwd:PROJECT_ROOT,env:{...process.env,SANGO_ASSET_ROOT:root},windowsHide:true,encoding:'utf8'});
 run(['status']);const first=JSON.parse(await readFile(join(officers,'batches/batch-0001.json'),'utf8'));
 assert.equal(first.formatVersion,'pose-reuse-v4');assert.deepEqual(first.previousFormat.jobs,jobs);assert.deepEqual(first.jobs.map(j=>j.scene),['neutral','work','command']);assert.equal(first.jobs[0].status,'pending');assert.equal(first.jobs[1].status,'blocked-master');assert.ok(first.jobs.every(j=>!j.candidate));
 run(['plan','--limit','3']);assert.deepEqual(JSON.parse(await readFile(join(officers,'batches/batch-0001.json'),'utf8')).previousFormat,first.previousFormat);
 assert.deepEqual((await readdir(join(officers,'batches'))).sort(),['batch-0001.json','index.json']);
});

test('new transparent standing masters provide actual pose references and validated crop metadata',async t=>{
 const {root}=await fixture(t),officers=join(root,'officers');
 await writeFile(join(officers,'art-direction.json'),JSON.stringify({styleVersion:'test',priority:['cao'],profiles:{cao:{identity:'曹操',signature:'测试',role:{primary:'ruler',secondary:[],evidence:'人物身份',bearing:'沉稳领袖'}}}}));
 await writeFile(join(officers,'identities.json'),'{}');await writeFile(join(officers,'receipts.json'),'{}');
 const original=join(root,'test-neutral.png'),prompt=join(root,'prompt.txt'),crops=join(root,'crops.json');
 // Contract pixels are generated in the temporary pack; no production artwork is required or changed.
 await sharp({create:{width:1536,height:2560,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).png().toFile(original);
 await writeFile(prompt,'Actual test prompt');await writeFile(crops,JSON.stringify({face:[.27,.005,.46,.276]}));
 const env={...process.env,SANGO_ASSET_ROOT:root};
 execFileSync(process.execPath,['scripts/officer-art.mjs','import','cao','neutral',original,'--approve','--prompt-file',prompt,'--crop-file',crops],{cwd:PROJECT_ROOT,env,windowsHide:true,encoding:'utf8'});
 const manifest=JSON.parse(await readFile(join(officers,'manifest.json'),'utf8'));assert.deepEqual(Object.keys(manifest.officers.cao),['neutral']);
 const sources=sanitizeOfficerArt(manifest);assert.deepEqual(sources.cao.neutral.crops.face,[.27,.005,.46,.276]);
 const jobs=JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',"const {officerArtJobs}=await import('./scripts/officer-art.mjs');console.log(JSON.stringify(await officerArtJobs(['cao'])));"],{cwd:PROJECT_ROOT,env,windowsHide:true,encoding:'utf8'}));
 assert.deepEqual(jobs.map(j=>j.status),['complete','pending','pending']);
 for(const j of jobs.slice(1)){assert.equal(j.referenceFile,join(officers,'generated/v4/cao/neutral.png'));assert.equal(j.referenceSha256,manifest.officers.cao.neutral.sha256);assert.deepEqual(j.dependsOn,['cao:neutral']);}
 const pack=await validateAssetPack(root);assert.ok(pack.files.has(manifest.officers.cao.neutral.url));assert.ok(![...pack.files].some(([url])=>/identity|receipts|crops/.test(url)));
});

test('reused originals retain exact hashes and identity receipts inside an isolated art pack',async t=>{
 const {root}=await fixture(t),officers=join(root,'officers'),original=join(officers,'generated/v3/cao/detail.png');
 const bytes=await sharp({create:{width:512,height:768,channels:4,background:{r:30,g:50,b:70,alpha:1}}}).png().toBuffer(),sha256=digest(bytes);
 await mkdir(join(officers,'generated/v3/cao'),{recursive:true});await mkdir(join(officers,'identity'),{recursive:true});
 await writeFile(original,bytes);await writeFile(join(officers,'identity/cao.png'),bytes);
 await writeFile(join(officers,'identities.json'),JSON.stringify({cao:{approved:true,sha256}}));
 const receipt={approved:true,sha256,masterSha256:sha256,formatVersion:OFFICER_ART_LEGACY_VERSION,styleVersion:'test',width:512,height:768};
 await writeFile(join(officers,'receipts.json'),JSON.stringify({cao:{detail:receipt}}));
 await writeFile(join(officers,'art-direction.json'),JSON.stringify({styleVersion:'test',profiles:{},priority:['cao']}));
 const env={...process.env,SANGO_ASSET_ROOT:root},before=(await readdir(join(officers,'generated/v3/cao'))).sort();
 execFileSync(process.execPath,['--input-type=module','-e',"const {officerArtSnapshot}=await import('./scripts/officer-art.mjs');await officerArtSnapshot();"],{cwd:PROJECT_ROOT,env,windowsHide:true,encoding:'utf8'});
 const manifest=JSON.parse(await readFile(join(officers,'manifest.json'),'utf8')),neutral=manifest.officers.cao.neutral;
 assert.equal(manifest.formatVersion,OFFICER_ART_FORMAT_VERSION);assert.equal(neutral.derivedFrom,'detail');assert.equal(neutral.sha256,sha256);
 assert.equal(digest(await readFile(original)),sha256);assert.deepEqual(JSON.parse(await readFile(join(officers,'receipts.json'),'utf8')).cao.detail,receipt);
 assert.deepEqual((await readdir(join(officers,'generated/v3/cao'))).sort(),before);
});
test('simulation modules cannot transitively import the art catalog or workspace',async()=>{
 const visited=new Set(),forbidden=/^(?:asset-catalog|asset-workspace|asset-server|art-assets|art-battle|art-models|town-art|local-art-server)\.mjs$/;
 async function walk(file){
  if(visited.has(file))return;visited.add(file);const source=await readFile(file,'utf8');
  for(const match of source.matchAll(/(?:from\s*|import\s*)['"]([^'"]+)['"]/g)){
   const specifier=match[1];if(!specifier.startsWith('.'))continue;const path=resolve(file,'..',specifier);
   assert.doesNotMatch(path.split(/[\\/]/).at(-1),forbidden,'simulation import: '+file+' -> '+specifier);await walk(path);
  }
 }
 await walk(fileURLToPath(new URL('../engine.mjs',import.meta.url)));
 await walk(fileURLToPath(new URL('../strategic-campaign.mjs',import.meta.url)));
 assert.ok(visited.size>20);
});
