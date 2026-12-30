import {releaseWorkerSource} from './release-worker-source.mjs';
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {build} from 'esbuild';
import {encode} from '@msgpack/msgpack';
import {RULES_VERSION} from '../combat-rules.mjs';
import {DATA_TABLES} from '../packaging/data-tables.mjs';
import {DATA_MAGIC,DATA_PACK_VERSION,DATA_HEADER_SIZE,MAX_DATA_BYTES,decodeDataPack} from '../packaging/data-pack.mjs';

export const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
const plain=(value,path)=>{
 if(value===null||['string','boolean'].includes(typeof value))return;
 if(typeof value==='number'&&Number.isFinite(value)&&!Object.is(value,-0))return;
 if(Array.isArray(value)){value.forEach((entry,i)=>plain(entry,path+'.'+i));return;}
 if(value&&Object.getPrototypeOf(value)===Object.prototype){for(const [key,entry] of Object.entries(value))plain(entry,path+'.'+key);return;}
 throw Error('Non-literal data must remain executable code: '+path);
};

// Desktop source preview shares the native shell, never the release allowlist.
const previewTables={...DATA_TABLES,s11Openings:'data/design/s11-openings.mjs'};
export async function createGameData({localPreview=false}={}){
 const definitions=localPreview?previewTables:DATA_TABLES;
 const {version:gameVersion}=JSON.parse(await readFile(resolve(ROOT,'package.json'),'utf8'));
 const tables={},sources={};
 for(const [id,path] of Object.entries(definitions)){
  tables[id]={...await import(pathToFileURL(resolve(ROOT,path)).href)};
  plain(tables[id],id);sources[path]=sha256(await readFile(resolve(ROOT,path)));
 }
 const revision=sha256(encode({gameVersion,rulesVersion:RULES_VERSION,sources,tables}));
 const metadata={formatVersion:DATA_PACK_VERSION,gameVersion,rulesVersion:RULES_VERSION,revision};
 const raw=encode({...metadata,tables}),payload=gzipSync(raw,{level:9});
 if(raw.length>MAX_DATA_BYTES)throw Error('Game data exceeds the runtime limit');
 const bytes=Buffer.alloc(DATA_HEADER_SIZE+payload.length);bytes.set(DATA_MAGIC);
 bytes.writeUInt32LE(DATA_PACK_VERSION,8);bytes.writeUInt32LE(raw.length,12);bytes.writeUInt32LE(payload.length,16);bytes.set(payload,DATA_HEADER_SIZE);
 // Fail the build if encoding changed any table value.
 const {isDeepStrictEqual}=await import('node:util');
 if(!isDeepStrictEqual(decodeDataPack(bytes,metadata).tables,tables))throw Error('Binary data round trip changed game tables');
 return {bytes,tables,metadata:{...metadata,sha256:sha256(bytes),bytes:bytes.length,decodedBytes:raw.length},sources};
}

export function packedDataPlugin(pack){
 const preview=Object.hasOwn(pack.tables,'s11Openings');
 const byPath=new Map(Object.entries(preview?previewTables:DATA_TABLES).map(([id,path])=>[resolve(ROOT,path).toLowerCase(),id]));
 return {name:'sango-binary-tables',setup(builder){
  // The same boundary applies to the browser, workers and native verification runtimes.
  if(!preview)builder.onResolve({filter:/(?:local-series|s11-[a-z-]+)\.mjs$/},args=>{
   const file=resolve(args.resolveDir,args.path);
   if(dirname(file)===resolve(ROOT,'data/design'))return {path:resolve(ROOT,'packaging/no-local-scenarios.mjs')};
  });
  builder.onResolve({filter:/^sango:packed-root$/},()=>({path:'root',namespace:'packed-root'}));
  builder.onLoad({filter:/.*/,namespace:'packed-root'},()=>({
   // Keep asynchronous I/O outside the mutually importing battle modules.
   // Bootstrap verifies and installs the pack before this synchronous graph runs.
   contents:`const loaded=globalThis[Symbol.for('sango.runtime-data')]; if(loaded?.revision!==${JSON.stringify(pack.metadata.revision)})throw Error('游戏数据尚未就绪或版本不一致'); export const tables=loaded.tables;`,
   resolveDir:ROOT,loader:'js'
  }));
  builder.onResolve({filter:/\.mjs$/},args=>{
   const id=byPath.get(resolve(args.resolveDir,args.path).toLowerCase());
   return id?{path:id,namespace:'packed-table'}:null;
  });
  builder.onLoad({filter:/.*/,namespace:'packed-table'},args=>({
   contents:`import {tables} from 'sango:packed-root';\n`+Object.keys(pack.tables[args.path]).map(name=>`export const ${name}=tables[${JSON.stringify(args.path)}][${JSON.stringify(name)}];`).join('\n'),loader:'js'
  }));
 }};
}

export async function bundleBrowser(pack,options={}){
 return build({entryPoints:[resolve(ROOT,'app.js')],bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,
  external:['./save-storage.mjs'],
  sourcemap:false,legalComments:'external',alias:{three:resolve(ROOT,'vendor/three/three.module.js')},
  plugins:[packedDataPlugin(pack)],...options});
}

export const buildCodeRelease=out=>buildRuntime(out,false);
export const buildLocalPreview=out=>buildRuntime(out,true);
async function buildRuntime(out,localPreview){
 await mkdir(out,{recursive:true});const pack=await createGameData({localPreview});
 await writeFile(resolve(out,'game-data.bin'),pack.bytes);
 await build({entryPoints:[resolve(ROOT,'save-storage.mjs')],bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,outfile:resolve(out,'save-storage.mjs')});
 await build({stdin:{contents:`import {loadDataPack} from './packaging/data-pack.mjs'; export async function loadReleaseData(){const tables=await loadDataPack(new URL('./game-data.bin',import.meta.url),${JSON.stringify(pack.metadata)});globalThis[Symbol.for('sango.runtime-data')]={revision:${JSON.stringify(pack.metadata.revision)},tables};}`,resolveDir:ROOT,loader:'js'},
  bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,outfile:resolve(out,'data-loader.js'),legalComments:'external'});
 await bundleBrowser(pack,{outfile:resolve(out,'app.js'),metafile:true});
 await bundleBrowser(pack,{entryPoints:[resolve(ROOT,'campaign-worker.mjs')],outfile:resolve(out,'campaign-worker.mjs')});
 await build({entryPoints:[resolve(ROOT,'map-texture-worker.mjs')],bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,outfile:resolve(out,'map-texture-worker.mjs')});
 const original=await readFile(resolve(ROOT,'index.html'),'utf8');
 const styles=[...original.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g)].map(match=>match[1]);
 await build({stdin:{contents:styles.map(path=>`@import ${JSON.stringify(path)};`).join('\n'),resolveDir:ROOT,loader:'css'},
  bundle:true,minify:true,outfile:resolve(out,'app.css'),loader:{'.svg':'file','.png':'file','.webp':'file','.woff2':'file'},assetNames:'[name]',legalComments:'external'});
 let html=original.replace(/\s*<link[^>]*rel="stylesheet"[^>]*>/g,'').replace(/\s*<script type="importmap">.*?<\/script>/s,'');
 html=html.replace('</head>','<link rel="stylesheet" href="./app.css">\n</head>').replace('src="./app.js"','src="./bootstrap.js"');
 html=html.replace('<div id="app"></div>','<div id="app" role="status">正在载入游戏…</div>');
 await writeFile(resolve(out,'index.html'),html);
 await writeFile(resolve(out,'bootstrap.js'),`const start=async()=>{const {loadReleaseData}=await import('./data-loader.js');await loadReleaseData();await import('./app.js');};let timer;Promise.race([start(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('游戏启动超时')),30000);})]).catch(error=>{console.error(error);const root=document.getElementById('app');root.textContent='游戏文件缺失、损坏或版本不一致，请重新安装。已有存档仍保留。';const button=document.createElement('button');button.textContent='重试';button.onclick=()=>location.reload();root.append(document.createElement('br'),button);}).finally(()=>clearTimeout(timer));\n`);
 for(const path of ['icon.svg','landscape-scroll.svg','manifest.webmanifest'])await copyFile(resolve(ROOT,path),resolve(out,path));
 await build({entryPoints:[resolve(ROOT,'server.mjs')],bundle:true,platform:'node',format:'esm',target:'node20',minify:true,
  outfile:resolve(out,'server.mjs'),legalComments:'external'});
 const serverPackage={name:'sango-playtest',version:pack.metadata.gameVersion,private:true,type:'module',scripts:{start:'node server.mjs --open'}};
 await writeFile(resolve(out,'package.json'),JSON.stringify(serverPackage,null,2)+'\n');
 await copyFile(resolve(ROOT,'start-game.cmd'),resolve(out,'start-game.cmd'));
 await mkdir(resolve(out,'licenses'),{recursive:true});
 for(const [name,path] of Object.entries({notoSerifSC:'ui-fonts/OFL.txt',three:'vendor/three/LICENSE.txt',pixi:'vendor/pixi/LICENSE.txt',messagepack:'node_modules/@msgpack/msgpack/LICENSE',fflate:'node_modules/fflate/LICENSE',
  capacitor:'node_modules/@capacitor/core/LICENSE',capacitorAndroid:'node_modules/@capacitor/android/LICENSE',
  capacitorApp:'node_modules/@capacitor/app/LICENSE',capacitorFilesystem:'node_modules/@capacitor/filesystem/LICENSE',capacitorShare:'node_modules/@capacitor/share/LICENSE'}))await copyFile(resolve(ROOT,path),resolve(out,'licenses',name+'.txt'));
 try{await copyFile(resolve(out,'app.js.LEGAL.txt'),resolve(out,'licenses','bundled-code.txt'));}catch(error){if(error.code!=='ENOENT')throw error;}
 const {readdir}=await import('node:fs/promises');
 const files={};for(const file of (await readdir(out)).sort())if(!['release.json','package.json','sw.js','start-game.cmd'].includes(file)&&!file.startsWith('.')&&!file.includes('server')&&!file.endsWith('.LEGAL.txt')&&!file.includes('licenses')){
  const bytes=await readFile(resolve(out,file));files[file]={bytes:bytes.length,sha256:sha256(bytes)};
 }
 const revision=sha256(JSON.stringify(files));
 const sw=releaseWorkerSource(revision,['./',...Object.keys(files).map(file=>'./'+file),'./release.json']);
 await writeFile(resolve(out,'sw.js'),sw);
 const manifest={formatVersion:1,gameVersion:pack.metadata.gameVersion,rulesVersion:RULES_VERSION,revision,codeOnly:true,data:pack.metadata,files};
 await writeFile(resolve(out,'release.json'),JSON.stringify(manifest,null,2)+'\n');
 return {pack,manifest};
}
