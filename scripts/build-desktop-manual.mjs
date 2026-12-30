import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {join,dirname} from 'node:path';

// Only the Windows stage calls this: screenshots never enter the APK/web bundle.
export async function buildDesktopManual(root,out,{localPreview=false}={}){
 const source=(await readFile(join(root,'docs/玩家行动交互图册.html'),'utf8')).replace(/\r\n/g,'\n');
 const match=source.match(/const manual=(.*);\n/);assert.ok(match,'Generate the player manual before packaging');
 const manual=JSON.parse(match[1]),scripts=[...source.matchAll(/<script>([\s\S]*?)<\/script>/g)];
 assert.equal(scripts.length,1,'Expected one self-contained manual script');
 if(!localPreview)filterLocalScenarios(manual);
 const content=JSON.stringify(manual).replaceAll('<','\\u003c');
 if(!localPreview)assert.ok(!/血色衣冠|s11-pursuits/.test(content),'本地剧本仍在发行手册中');
 const files=[...new Set(Object.values(manual.captures).map(shot=>shot.file))];
 for(const file of files){
  assert.match(file,/^images\/player-actions\/[\w-]+\.webp$/,'Invalid manual screenshot path');
  const target=join(out,file);await mkdir(dirname(target),{recursive:true});await copyFile(join(root,'docs',file),target);
 }
 // Keep the desktop protocol's script policy strict; no inline-script exception.
 const html=source.replace(scripts[0][0],'<script src="./manual.js"></script>');
 await writeFile(join(out,'index.html'),html);
 await writeFile(join(out,'manual.js'),scripts[0][1].replace(match[1],()=>content)+`
// Desktop reading window: source-maintenance links belong to the source manual.
document.querySelector('.about p:has(a)')?.remove();
document.querySelector('#maintenance').hidden=true;
document.querySelector('#sync-banner a')?.remove();
const back=document.createElement('button');back.textContent='返回游戏';back.className='small-button';back.style.color='inherit';back.addEventListener('click',()=>window.close());document.querySelector('.top').append(back);
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!document.getElementById('lightbox').open){event.preventDefault();window.close();}});
`);
 return {workflows:manual.chapters.reduce((sum,chapter)=>sum+chapter.actions.length,0),screenshots:files.length};
}

function filterLocalScenarios(manual){
 // The source handbook also covers local-only scenario templates and their roster.
 const localShots=new Set(['s11-pursuits','first-scenario','first-faction','scenarios','observer-faction','scenario-editor-overview']);
 for(const key of localShots)delete manual.captures[key];
 for(const action of manual.chapters.flatMap(c=>c.actions)){
  action.images=action.images.filter(key=>!localShots.has(key));
  if(action.id==='action-108')action.note=action.note.replace(/六个血色衣冠模板[^。]*。/,'');
  if(action.id==='action-4')action.steps=action.steps.join(' → ').replace(/在血色衣冠的武将资料中[^。]*。/,'').split(' → ');
 }
 for(const item of manual.maintenance.items)for(const key of ['changes','sources','captureGroups']){
  if(Array.isArray(item[key]))item[key]=item[key].filter(value=>!String(value).includes('s11-'));
 }
}
