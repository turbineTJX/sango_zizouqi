import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {sha256} from './release-lib.mjs';

// Both containers expose the same approved files at the existing public URLs.
export async function buildAndroidArt(source,webRoot,art){
 const files={};
 const record=(path,bytes)=>{files[path]={bytes:bytes.length,sha256:sha256(bytes)};};
 for(const [path,entry]of Object.entries(art.files)){
  if(!/^(?:[a-z0-9_-]+\/)*[a-z0-9_-][a-z0-9_.-]*$/i.test(path)||/^(?:playtest|local-art)\//i.test(path))throw Error('Invalid public artwork path: '+path);
  const target='assets/'+path;
  const bytes=await readFile(join(source,path));
  if(bytes.length!==entry.bytes||sha256(bytes)!==entry.sha256)throw Error('Android artwork checksum mismatch: '+path);
  await mkdir(dirname(join(webRoot,target)),{recursive:true});await writeFile(join(webRoot,target),bytes);record(target,bytes);
 }
 return files;
}
