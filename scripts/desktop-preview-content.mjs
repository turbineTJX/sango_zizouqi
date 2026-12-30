import {access} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {ASSET_ROOT,PROJECT_ROOT} from '../asset-workspace.mjs';
import {buildDesktopManual} from './build-desktop-manual.mjs';
import {buildLocalPreview} from './release-lib.mjs';
import {buildMapAssets} from './build-map-assets.mjs';

export async function buildPreviewContent(stage,report){
 report({percent:4,label:'检查地图版本'});
 const hasArt=await access(join(ASSET_ROOT,'manifest.json')).then(()=>true,error=>{
  if(error.code==='ENOENT')return false;
  throw error;
 });
 if(hasArt)await buildMapAssets({onProgress:(fraction,label,done,total)=>{
  report({percent:8+Math.floor(64*fraction),label,done,total});
 }});
 report({percent:73,label:'准备游戏程序与规则'});
 const {manifest}=await buildLocalPreview(join(stage,'code'));
 report({percent:90,label:'载入操作手册'});
 await buildDesktopManual(PROJECT_ROOT,join(stage,'code/manual'),{localPreview:true});
 return manifest;
}

if(process.send&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const cancelled=()=>process.exit(1);
 process.once('disconnect',cancelled);
 try{
  await buildPreviewContent(process.argv[2],message=>process.send(message));
 }catch(error){
  process.send({error:error.stack||error.message});
  process.exitCode=1;
 }finally{
  process.off('disconnect',cancelled);
  process.disconnect();
 }
}
