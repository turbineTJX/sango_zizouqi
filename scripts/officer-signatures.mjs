// Shared input parser for the runtime table compiler and the offline viewer.
import assert from 'node:assert/strict';
import {branchOrder,officerTrees,sharedAdvice} from './officer-trees.mjs';
import {readFileSync} from 'node:fs';

export const source=readFileSync(new URL('../docs/兵种六战法与名将特性.md',import.meta.url),'utf8').replaceAll('\r','');
const section=name=>source.split('## '+name+'\n')[1].split('\n## ')[0];
function rows(block,n) {
  const lines=block.split('\n').filter(line=>line.startsWith('| ')).slice(2);
  assert(lines.length);
  return lines.map(line=>{
    const cells=line.slice(1,-1).split('|').map(c=>c.trim());
    assert(cells.length===n && cells.every(Boolean),line);
    return cells;
  });
}
export const slots=['武一','武二','武三','智一','智二','智三'];
export const skills=rows(section('战法与唯一升级'),9).map(([role,slot,skill,cost,base,trait,advanced,enhancement,bonus])=>{
  assert(slots.includes(slot) && Number.isInteger(+cost) && +cost>0 && +cost<=100,skill);
  return {role,slot,skill,cost:+cost,base,trait,advanced,enhancement,bonus};
});
export const personal=rows(section('人物专属进阶'),6).map(([officer,skill,trait,advanced,enhancement,bonus])=>{
  assert(skills.some(s=>s.skill===skill),officer+' 基础战法');
  const common=skills.find(s=>s.skill===skill);
  assert.equal(enhancement,'保留'+common.advanced+'的全部效果。',officer);
  return {officer,skill,trait,advanced,enhancement:enhancement+common.enhancement+common.bonus,bonus};
});
const labels=[...skills.flatMap(s=>[s.skill,s.trait,s.advanced]),...personal.flatMap(s=>[s.trait,s.advanced])];
assert.equal(new Set(labels).size,labels.length,'战法、特性和进阶名不得重名');
assert(labels.every(name=>!/[+＋]|plus/i.test(name)),'请为进阶战法单独命名');
export const commands=rows(section('军略与用人'),4).map(([name,base,bonus,names])=>({name,base,bonus,changes:names.split('、')}));
export const forms=rows(section('兵种固定表'),7).flatMap(([types,...names])=>{
  const weapon=['冲车、重型冲车','投石车','井栏'].includes(types);
  if(weapon){assert(names.slice(1).every(n=>n==='—'));names=names.slice(0,1);}
  assert.equal(new Set(names).size,weapon?1:6,types);
  names.forEach((name,i)=>assert.equal(skills.find(s=>s.skill===name)?.slot,slots[i],types+' '+name));
  return types.split('、').map(name=>({name,names,weapon,branch:types.split('、')[0]}));
});
for(const [list,key,n] of [[skills,'skill',29],[skills,'trait',29],[forms,'name',20],[commands,'name',10]]){
  assert.equal(list.length,n);
  assert.equal(new Set(list.map(row=>row[key])).size,n,key);
}
export const groupNames=['曹魏','蜀汉','孙吴','群雄','魏末西晋','方技名士'];
export const people=[];
const groups=source.split('## 名单\n')[1].split(/^## (.+?)（(\d+)人）$/gm);
assert.equal(groups.length,groupNames.length*3+1);
for(let i=1;i<groups.length;i+=3){
  const group=groupNames[(i-1)/3];
  const lines=rows(groups[i+2],8);
  assert.equal(lines.length,+groups[i+1],group);
  for(const [name,pick,style,grade,learned,trait,command,ref] of lines) {
    const signature=personal.find(s=>s.officer===name&&s.trait===trait);
    const action=signature||skills.find(s=>s.trait===trait);
    assert(action && (command==='—' || commands.some(c=>c.name===command)),name);
    people.push({name,pick,style,grade,learned,trait,command,ref,group,skill:action.skill,advanced:action.advanced,signature});
  }
}
assert.equal(people.length,168);
assert.equal(new Set(people.map(p=>p.name)).size,people.length);
assert.equal(people.filter(p=>p.command!=='—').length,82);
assert.equal(people.filter(p=>p.ref==='14战法').length,100);
assert.equal(new Set(people.map(p=>p.trait)).size,skills.length+personal.length);
export const rules=section('共用口径').split('\n').filter(s=>s.startsWith('- ')).map(s=>s.slice(2).replaceAll('**',''));
export const sources=[...section('选人依据').matchAll(/\[([^\]]+)\]\((https:[^)]+)\)/g)].map(([,label,url])=>[label,url]);

// Resolve by identity and formation alone. Numbers, grade and equipment stats
// belong to the character sheet and never participate in selecting a branch.
export function treeFor(id) {
  const entry=officerTrees[id];
  assert(Array.isArray(entry),'缺少个人战法树 '+id);
  const [name,style,note,orders]=entry;
  assert.equal(orders.length,branchOrder.length,name);
  const tree=Object.fromEntries(branchOrder.map((key,i)=>{
    const form=forms.find(f=>f.name===key);
    const learned=orders[i].split(' ');
    if(form.weapon)assert.equal(learned[0],form.names[0],name);
    return [key,form.weapon?[learned[0]]:learned];
  }));
  const advice=note||sharedAdvice[style];
  assert(style&&advice,name+' 缺少定位');
  return {id,name,style,advice,tree};
}

export function activeSlots(person,form){
  return person.tree[form.branch].map(skill=>form.names.indexOf(skill));
}

// Upgrading leaves the six positions and the officer's learned moves intact.
export function slotNames(form,person,open){
  return form.names.map((name,i)=>open.includes(i) && name===person.skill ? person.advanced : name);
}
