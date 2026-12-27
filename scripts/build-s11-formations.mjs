// node scripts/build-s11-formations.mjs [输出路径]
// Bundle the actual roster switcher and on-field scorer into a local, read-only page.
import {build} from 'esbuild';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {BUILTIN_SCENARIOS,nationalScenario,nationalWorld} from '../national-scenarios.mjs';
import {emptyRelations} from '../officer-catalog.mjs';

const root=dirname(fileURLToPath(import.meta.url)),out=resolve(process.argv[2]||'.local/血色衣冠阵容羁绊.html');
const people=[],index=new Map();
const rosters=BUILTIN_SCENARIOS.filter(s=>s.series==='血色衣冠').map(s=>{
 const d=nationalScenario(s.id).customDocument;
 const cities=new Map(nationalWorld(d.sourceScenario).cities.map(c=>[c.id,c.name]));
 const posts=new Map(d.officers.map(o=>[o.id,o]));
 const rows=d.officerLibrary.officers.map(o=>{
  const actor={...o,biography:'',relations:emptyRelations()},key=JSON.stringify(actor);
  if(!index.has(key))index.set(key,people.push(actor)-1);
  const p=posts.get(o.id);
  return [index.get(key),p.faction??'',cities.get(p.cityId)??'',p.state,p.troops||0];
 });
 return {name:d.name,forces:d.forces.map(f=>[f.id,f.name]),rows};
});
const html=await readFile(resolve(root,'s11-formation-planner.html'),'utf8');
const bundle=await build({entryPoints:[resolve(root,'s11-formation-planner.mjs')],bundle:true,minify:true,platform:'browser',format:'iife',write:false,charset:'utf8'});
const data=JSON.stringify({people,rosters}).replaceAll('<','\\u003c');
const script=bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
await mkdir(dirname(out),{recursive:true});
await writeFile(out,html.replace('<!--PLANNER-->',()=>`<script type="application/json" id="rosters">${data}</script><script>${script}</script>`));
console.log(out,rosters.length,'剧本');
