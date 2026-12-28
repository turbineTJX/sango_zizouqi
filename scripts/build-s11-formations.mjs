// node scripts/build-s11-formations.mjs [输出路径] [audit-s11-lineups 生成的试战目录]
// Bundle the actual roster switcher and on-field scorer into a local, read-only page.
import {build} from 'esbuild';
import {mkdir,readdir,readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {BUILTIN_SCENARIOS,nationalScenario,nationalWorld} from '../national-scenarios.mjs';
import {emptyRelations} from '../officer-catalog.mjs';
import {s11Lineups} from '../data/design/s11-lineups.mjs';
import {validateSave} from '../engine.mjs';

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
  return [index.get(key),p.faction??'',cities.get(p.cityId)??'',p.debutDate?'future':p.state,p.troops||0];
 });
 return {name:d.name,forces:d.forces.map(f=>[f.id,f.name]),rows};
});
const html=await readFile(resolve(root,'s11-formation-planner.html'),'utf8');
const bundle=await build({entryPoints:[resolve(root,'s11-formation-planner.mjs')],bundle:true,minify:true,platform:'browser',format:'iife',write:false,charset:'utf8'});
const openings={};
if(process.argv[3]){
 const folder=resolve(process.argv[3]),files=await readdir(folder);
 for(const plan of s11Lineups(rosters[0].rows.map(([i])=>people[i]))){
  const file=files.find(f=>f.endsWith(' '+plan.name+' · '+plan.title+'.json'));
  assert.ok(file,plan.key);
  const raw=await readFile(resolve(folder,file),'utf8');
  const units=validateSave(JSON.parse(raw)).battle.sides[0].units;
  assert.deepEqual(units.map(u=>[u.id,u.type,u.initial,u.x,u.y]),plan.roster.map((u,i)=>[u.id,u.type,u.troops,i<6?u.x:-1,i<6?u.y:-1]),plan.key);
  openings[plan.key]={file,raw};
 }
}
const data=JSON.stringify({people,rosters,openings}).replaceAll('<','\\u003c');
const script=bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
await mkdir(dirname(out),{recursive:true});
await writeFile(out,html.replace('<!--PLANNER-->',()=>`<script type="application/json" id="rosters">${data}</script><script>${script}</script>`));
console.log(out,rosters.length,'剧本',Object.keys(openings).length,'试战存档');
