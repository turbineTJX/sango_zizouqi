import {readFile,mkdir,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {bundleAssetPack} from './asset-pack.mjs';
import {archiveDigest} from '../asset-archive.mjs';

export async function buildDesktopArt(destination,{assetRoot}={}){
 await mkdir(destination,{recursive:true});
 if((await readdir(destination)).length)throw Error('Artwork destination must be empty');
 const approved=await bundleAssetPack(destination,assetRoot),files={};
 const record=async path=>{const bytes=await readFile(join(destination,path));files[path]={bytes:bytes.length,sha256:archiveDigest(bytes)};};
 await record('manifest.json');
 for(const url of approved.files.keys())await record(url.slice('./assets/'.length));
 return {format:'directory',id:approved.catalog.id,revision:approved.catalog.revision,sha256:archiveDigest(Buffer.from(JSON.stringify(files))),bytes:Object.values(files).reduce((n,f)=>n+f.bytes,0),playtestFiles:0,files};
}
