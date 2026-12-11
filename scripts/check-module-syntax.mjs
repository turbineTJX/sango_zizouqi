import {readdirSync} from 'node:fs';
import {join,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';

const root=fileURLToPath(new URL('../',import.meta.url));
const sourceDirectories=['ai-policy','data','packaging','scripts','tests'];

function* modules(directory){
 for(const entry of readdirSync(directory,{withFileTypes:true})){
  const path=join(directory,entry.name);
  if(entry.isDirectory()&&(directory!==root||sourceDirectories.includes(entry.name)))yield* modules(path);
  if(entry.isFile()&&/\.(?:mjs|cjs|js)$/.test(entry.name))yield path;
 }
}

let count=0;
for(const file of modules(root)){
 execFileSync(process.execPath,['--check',relative(root,file)],{cwd:root,stdio:'inherit',windowsHide:true});
 count++;
}
console.log('Module syntax passed: '+count+' files');
