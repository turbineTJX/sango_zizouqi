import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tryArtArchive} from './build-art-pack.mjs';
import {bundleAssetPack} from './asset-pack.mjs';
import {buildCodeRelease,sha256} from './release-lib.mjs';

export async function attachWebArt(release,manifest,{assetRoot,archiveBudget}={}){
 const directory=resolve(release,'art'),out=resolve(release,'code');
 // A stale art.pack would take precedence over a fresh directory on the server.
 await mkdir(directory);
 const archive=await tryArtArchive(resolve(directory,'art.pack'),assetRoot,archiveBudget);
 if(archive){
  const {formatVersion,id,revision,bytes,sha256}=archive;
  manifest.art={format:'archive',formatVersion,id,revision,bytes,sha256};
 }else{
  const pack=await bundleAssetPack(directory,assetRoot);
  const paths=['manifest.json',...[...pack.files.keys()].map(url=>url.slice('./assets/'.length))].sort();
  const files=[];let bytes=0;
  for(const path of paths){
   const data=await readFile(resolve(directory,path));
   files.push({path,bytes:data.length,sha256:sha256(data)});bytes+=data.length;
  }
  const {id,revision}=pack.catalog,index=JSON.stringify({formatVersion:1,id,revision,files},null,2)+'\n';
  await writeFile(resolve(release,'art-files.json'),index);
  manifest.art={format:'directory',formatVersion:1,id,revision,bytes,sha256:sha256(index)};
 }
 await mkdir(resolve(out,'.local'),{recursive:true});
 await writeFile(resolve(out,'.local/assets.json'),JSON.stringify({root:'../art'},null,2)+'\n');
 manifest.codeOnly=false;
 await writeFile(resolve(out,'release.json'),JSON.stringify(manifest,null,2)+'\n');
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
 const release=resolve(root,'dist','release-'+Date.now()),out=resolve(release,'code');
 const {manifest}=await buildCodeRelease(out);
 if(!process.argv.includes('--code-only'))await attachWebArt(release,manifest);
 const notes=['三国 · 君临 '+manifest.gameVersion+'，规则 '+manifest.rulesVersion,
  '在 code 目录双击 start-game.cmd 或运行 npm start。需要 Node.js 20 以上。EXE 和 APK 使用独立原生打包入口。',
  '启动时会校验 game-data.bin 的版本和 SHA-256。'];
 if(manifest.codeOnly)notes.push('此包仅含代码。可用 SANGO_ASSET_ROOT 指向另行交付的 art 目录。');
 else notes.push('请将 code 和 art 放在同一级目录。更换素材时请完整替换 art 目录，避免混用不同版本。',
  manifest.art.format==='archive'?'素材已封装在 art/art.pack 中。':'素材按公开清单逐文件存放在 art 中。art-files.json 记录各文件长度和 SHA-256。');
 await writeFile(resolve(release,'README.txt'),notes.join('\n')+'\n');
 console.log(release);
}
