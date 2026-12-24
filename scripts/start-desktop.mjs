import {spawn} from 'node:child_process';
import {realpathSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {access,copyFile,mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {build} from 'esbuild';
import sharp from 'sharp';
import {ASSET_ROOT,PROJECT_ROOT as ROOT} from '../asset-workspace.mjs';

const previewRoot=join(ROOT,'.local','desktop-preview');

// Only prepare the native shell here. The first Electron instance owns the
// loading window and starts the expensive work after acquiring its profile lock.
export async function prepareDesktopShell(){
 const executablePath=join(ROOT,'node_modules','electron','dist',process.platform==='win32'?'electron.exe':'electron');
 try{await access(executablePath);}catch{throw Error('缺少桌面运行组件，请先在项目目录运行 npm ci。');}
 await mkdir(previewRoot,{recursive:true});
 const stage=await mkdtemp(join(previewRoot,'run-'));
 await build({entryPoints:[join(ROOT,'packaging/desktop.mjs')],outfile:join(stage,'main.cjs'),bundle:true,platform:'node',format:'cjs',external:['electron'],target:'node22',logLevel:'silent'});
 await copyFile(join(ROOT,'packaging/preload.cjs'),join(stage,'preload.cjs'));
 const icon=await sharp(await readFile(join(ROOT,'icon.svg'))).resize(256,256).png().toBuffer();
 await writeFile(join(stage,'icon.png'),icon);
 const ico=Buffer.alloc(22+icon.length);ico.writeUInt16LE(1,2);ico.writeUInt16LE(1,4);ico.writeUInt16LE(1,10);ico.writeUInt16LE(32,12);ico.writeUInt32LE(icon.length,14);ico.writeUInt32LE(22,18);ico.set(icon,22);
 await writeFile(join(previewRoot,'launcher.ico'),ico);
 const {version}=JSON.parse(await readFile(join(ROOT,'package.json'),'utf8'));
 await writeFile(join(stage,'package.json'),JSON.stringify({name:'sango-project-preview',version,main:'main.cjs'}));
 const env={...process.env,SANGO_PROJECT_PREVIEW:'1',SANGO_PREVIEW_STAGE_ROOT:previewRoot,SANGO_PREVIEW_ASSET_ROOT:ASSET_ROOT,SANGO_PREVIEW_PLAYTEST_ROOT:join(ROOT,'art/playtest'),
  SANGO_PREVIEW_NODE:process.execPath,SANGO_USER_DATA:process.env.SANGO_USER_DATA||join(process.env.APPDATA||join(homedir(),'.config'),'SangoSovereignPreview')};
 delete env.ELECTRON_RUN_AS_NODE;
 return {stage,executablePath,env};
}

// Standalone checks can still request a complete snapshot before opening it.
export async function prepareDesktopPreview(progress=()=>{}){
 const prepared=await prepareDesktopShell();
 delete prepared.env.SANGO_PREVIEW_NODE;
 const {buildPreviewContent}=await import('./desktop-preview-content.mjs');
 const manifest=await buildPreviewContent(prepared.stage,({label})=>progress(label));
 return {...prepared,rulesVersion:manifest.rulesVersion,revision:manifest.revision};
}

export async function startDesktopPreview(){
 const prepared=await prepareDesktopShell();
 const child=spawn(prepared.executablePath,[prepared.stage],{cwd:ROOT,env:prepared.env,detached:true,stdio:'ignore',windowsHide:false});
 await new Promise((ok,no)=>{child.once('spawn',ok);child.once('error',no);});
 child.unref();
 console.log('三国 · 君临正在启动，请查看游戏窗口。');
 return prepared;
}

if(import.meta.main ?? (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href===import.meta.url)){
 try{await startDesktopPreview();}
 catch(error){
  console.error('桌面版启动失败：'+error.message);
  await mkdir(previewRoot,{recursive:true});
  await writeFile(join(previewRoot,'launcher-error.log'),new Date().toISOString()+'\n'+(error.stack||error.message)+'\n');
  process.exitCode=1;
 }
}
