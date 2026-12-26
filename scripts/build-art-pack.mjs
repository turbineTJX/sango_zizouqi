import {readFile,writeFile,mkdir,stat} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {zipSync} from 'fflate';
import {validateAssetPack,publishedOfficerManifest} from './asset-pack.mjs';
import {archiveDigest,validateArchiveEntries,MAX_ARCHIVE_BYTES,MAX_ARCHIVE_FILES} from '../asset-archive.mjs';
import {ASSET_ROOT,PROJECT_ROOT} from '../asset-workspace.mjs';

// Only a size or file-count limit can select directory delivery. A failed
// validation, read or write always aborts the release.
export async function tryArtArchive(destination,root=ASSET_ROOT,budget=MAX_ARCHIVE_BYTES){
 const limit=Math.min(budget,MAX_ARCHIVE_BYTES);
 const pack=await validateAssetPack(root),entries={},files=[];
 if(pack.catalog.mapGPU){const {buildMapAssets}=await import('./build-map-assets.mjs');await buildMapAssets({root,check:true});}
 if(pack.files.size+1>MAX_ARCHIVE_FILES)return null;
 entries['manifest.json']=Buffer.from(JSON.stringify(pack.catalog));
 const officers=pack.officers?Buffer.from(JSON.stringify(publishedOfficerManifest(pack.officers))):null;
 // Check sizes before loading the whole library into memory.
 let size=entries['manifest.json'].length;
 for(const [url,path] of pack.files){
  size+=url===pack.catalog.officers?officers.length:(await stat(path)).size;
  if(size>limit)return null;
 }
 for(const [url,path] of pack.files)entries[url.slice('./assets/'.length)]=url===pack.catalog.officers?officers:await readFile(path);
 for(const path of Object.keys(entries).sort())files.push({path,bytes:entries[path].length,sha256:archiveDigest(entries[path])});
 const index={formatVersion:1,id:pack.catalog.id,revision:pack.catalog.revision,files};
 entries['pack-index.json']=Buffer.from(JSON.stringify(index));
 if(size+entries['pack-index.json'].length>limit)return null;
 validateArchiveEntries(entries);
 // Already compressed images are stored; only JSON/SVG/text receives compression.
 const zipped=Object.fromEntries(Object.entries(entries).map(([path,bytes])=>[path,[bytes,{level:/\.(json|svg|obj)$/.test(path)?6:0}]]));
 const bytes=zipSync(zipped);if(bytes.length>limit)return null;
 await mkdir(dirname(destination),{recursive:true});await writeFile(destination,bytes);
 return {...index,bytes:bytes.length,sha256:archiveDigest(bytes)};
}
export async function buildArtArchive(destination,root=ASSET_ROOT){
 const archive=await tryArtArchive(destination,root);
 if(!archive)throw Error('Art pack exceeds the runtime limit. Use art:bundle to publish a directory.');
 return archive;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const destination=resolve(process.argv[2]||resolve(PROJECT_ROOT,'dist','art-'+Date.now(),'art.pack'));
 console.log(JSON.stringify({path:destination,...await buildArtArchive(destination)},null,2));
}
