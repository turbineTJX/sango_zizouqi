import {createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import {writeFile,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {getPath7za} from 'app-builder-lib/out/toolsets/7zip.js';

export async function digestFile(path){
 const hash=createHash('sha256');
 for await(const chunk of createReadStream(path))hash.update(chunk);
 return hash.digest('hex');
}

// Keep each offline volume small enough for NSIS and release hosting.
export function groupArtFiles(files,limit=1600*1024*1024){
 const groups=[];let size=0;
 for(const [path,entry] of Object.entries(files)){
  if(entry.bytes>limit)throw Error('Oversized artwork: '+path);
  if(!groups.length||size+entry.bytes>limit){groups.push([]);size=0;}
  groups.at(-1).push(path);size+=entry.bytes;
 }
 return groups;
}

export async function windowsArtVolumes({art,release,stage,version,run}){
 const tool=await getPath7za(),volumes=[],checks=[],install=[];
 for(const [index,files] of groupArtFiles(art.files).entries()){
  const file='sango-'+version+'-art-'+(index+1)+'.7z',target=join(release,file),list=join(stage,file+'.txt');
  await writeFile(list,files.join('\n')+'\n');
  await run(tool,['a','-t7z','-mx=0','-scsUTF-8','-bd','-bso0',target,'@'+list],{cwd:join(release,'art')});
  const sha256=await digestFile(target),bytes=(await stat(target)).size;
  volumes.push({file,sha256,bytes});
  checks.push('  IfFileExists "$EXEDIR\\'+file+'" +3 0',
   '  MessageBox MB_ICONSTOP|MB_OK "Missing '+file+'. Keep all installation files together." /SD IDOK','  Abort',
   // NSIS expands this macro when compiling the installer.
   // oxlint-disable-next-line no-template-curly-in-string
   '  ${StdUtils.HashFile} $R8 "SHA2-256" "$EXEDIR\\'+file+'"',
   '  StrCmp $R8 "'+sha256+'" +3 0','  MessageBox MB_ICONSTOP|MB_OK "Invalid '+file+'. Check your download." /SD IDOK','  Abort');
  install.push('  ClearErrors','  Nsis7z::Extract "$EXEDIR\\'+file+'"',
   '  IfErrors 0 +3','  MessageBox MB_ICONSTOP|MB_OK "Unable to extract '+file+'. Check free space." /SD IDOK','  Abort');
 }
 const include=join(stage,'offline-art.nsh');
 await writeFile(include,['!macro customInit',...checks,'!macroend','!macro customInstall',
  '  SetOutPath "$INSTDIR\\resources\\art"',...install,'  SetOutPath "$INSTDIR"','!macroend',''].join('\n'));
 return {include,volumes};
}
