import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';

// Delegated captures must use the same isolated destination and public art as the guide.
export async function manualCaptureOutput(origin){
 for(const [path,id] of [['/local-art/manifest.json','builtin'],['/assets/manifest.json','original-sango']]){
  const response=await fetch(new URL(path,origin));
  assert.ok(response.ok,path);
  assert.equal((await response.json()).id,id,'Unexpected art for manual capture: '+path);
 }
 const directory=resolve(process.env.ACTION_GUIDE_OUT||'docs/images/player-actions');
 await mkdir(directory,{recursive:true});
 const path=join(directory,'captures.json');
 let captures;
 try{captures=JSON.parse(await readFile(path,'utf8'));}
 catch(error){if(error.code!=='ENOENT')throw error;captures={};}
 return {path,captures,imagePath:id=>join(directory,id+'.webp')};
}
