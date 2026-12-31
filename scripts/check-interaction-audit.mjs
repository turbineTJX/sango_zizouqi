// Check the scope of the design review independently of screenshot approval.
// An ID in the matrix records a design decision, never a passed playthrough.
import assert from 'node:assert/strict';
import {access,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {readManualState} from './player-manual-sync.mjs';

const root=new URL('../',import.meta.url);
const folder=new URL('design/ui-audit/',root);
const doc=name=>readFile(new URL(name+'.md',folder),'utf8');
const audit=await doc('INTERACTION_AUDIT');
const rows=[...audit.matchAll(/^\|\s*([A-Z]\d{2}[^|]*)\|\s*([\d、– ]+)\|/gm)];

function expand(cell){
 return cell.split('、').flatMap(part=>{
  const m=/^([A-Z]?)(\d+)(?:–\1(\d+))?$/.exec(part.trim());
  assert.ok(m,'请核对编号区间 '+part);
  const [,prefix,start,end=start]=m;
  assert.ok(+end>=+start,'编号区间应从小到大 '+part);
  return Array.from({length:+end-start+1},(_,index)=>{
   const n=+start+index;
   return prefix?prefix+String(n).padStart(2,'0'):'action-'+n;
  });
 });
}
function compare(label,ids,reference){
 const actual=new Set(ids),expected=new Set(reference);
 assert.equal(actual.size,ids.length,label+'有重复编号');
 assert.ok(expected.size,label+'未找到对照编号');
 assert.deepEqual([...expected].filter(id=>!actual.has(id)),[],label+'遗漏');
 assert.deepEqual([...actual].filter(id=>!expected.has(id)),[],label+'多余');
}
const views=rows.flatMap(row=>expand(row[1]));
const actions=rows.flatMap(row=>expand(row[2]));
for(const file of ['PROJECT_UI_INVENTORY','UI_NAVIGATION_MAP','UI_INFORMATION_HIERARCHY']){
 const reference=[...(await doc(file)).matchAll(/^\|\s*([A-Z]\d{2})\s/gm)].map(row=>row[1]);
 compare(file,views,reference);
}
const manual=await readManualState(fileURLToPath(root));
compare('玩家行动',actions,manual.binding.actions.map(a=>a.id));
for(const content of [audit,await doc('INTERACTION_STANDARD')]){
 for(const [,path] of content.matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g)){
  const link=new URL(path,folder);
  if(link.protocol==='file:')await access(link);
 }
}
console.log('交互审查覆盖 '+views.length+' 个界面、'+actions.length+' 项玩家行动，本地证据链接有效。');
