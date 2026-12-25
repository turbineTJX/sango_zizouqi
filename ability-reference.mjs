import {MOVES,UPGRADES,PERSONAL_UPGRADES,BRANCHES} from './data/design/battle-branches.mjs';
import {tacticBondText,RALLY_TEXT} from './data/design/field-bonds.mjs';
import {tacticGrid,personalTactic} from './tactics.mjs';
import {learnedWeaponTactic} from './tactic-learning.mjs';

import {TRAIT_IDS,TRAIT_GROUPS,OFFICER_ASSIGNMENTS,TACTIC_IDS,TACTIC_HINTS,TRAIT_HINTS,STRATAGEM_HINTS} from './data/design/assignments.mjs';
import {bondReference} from './bond-reference.mjs';
import {STRATAGEMS} from './stratagems.mjs';
import {TACTICS_BOOK} from './tactics.mjs';
import {PASSIVES} from './passives.mjs';
import {OFFICER_DESIGNS} from './data/design/officers.mjs';
import {MOMENTS,momentText} from './data/design/officer-moments.mjs';
export function abilityReference(kind,id){

 if(kind==='bond'||(kind==='trait'&&bondReference(id)))return bondReference(id);
 if(kind==='trait'&&!TRAIT_IDS.includes(id)||kind==='tactic'&&!TACTIC_IDS.includes(id))return null;
 const tactic=kind==='tactic',catalog=tactic?TACTICS_BOOK:kind==='stratagem'?STRATAGEMS:PASSIVES,item=catalog[id];
 if(!item)return null;
 const row=t=>[t.name,'',[t.description,...(tactic?[t.powerDescription,t.terrainDescription,t.tradeoff]:[])].filter(Boolean).join('\n')];
 const rows=[row(item)];
 if(tactic){
  const move=MOVES[id];
  rows.push([move.advanced,move.trait,move.trait+'使'+item.name+'进阶。'+move.enhancement+move.bonus+tacticBondText(id)]);
  for(const [who,variant] of Object.entries(PERSONAL_UPGRADES))if(UPGRADES[who]===id)
   rows.push([variant.advanced,variant.trait,variant.officer+'独有「'+variant.trait+'」。'+variant.enhancement+variant.bonus+RALLY_TEXT]);
  for(const m of MOMENTS)if(m.move===id)
   rows.push([m.officers.map(k=>OFFICER_DESIGNS[k].name).join('、'),move.advanced,momentText(m)]);
 }
 return {title:tactic?'战法说明':kind==='stratagem'?'军略说明':'特性说明',groups:[{name:item.name,rows}]};
}

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function abilityButton(kind,id,label,effect='') {return `<button class="text-button ability-link" data-action="ability-reference" data-kind="${esc(kind)}" data-id="${esc(id)}" ${effect?`data-effect="${esc(effect)}"`:''}>${esc(label)}</button>`;}

export function branchMarkup(u){
 const grid=tacticGrid(u),upgrade=PERSONAL_UPGRADES[u.id]||MOVES[UPGRADES[u.id]];
 const weaponId=learnedWeaponTactic(u),weapon=weaponId&&personalTactic(u,weaponId);
 const reason=upgrade&&!weapon?.upgrade&&!grid.some(r=>r.skill.upgrade)?upgrade.trait+'未生效，'+(grid.some(r=>r.skill.name===upgrade.name)?'本分支未掌握':'当前兵种没有')+upgrade.name:'';
 return '<div class="branch-grid">'+grid.map(({skill,known})=>{
  return known?abilityButton('tactic',skill.id,skill.name,skill.upgrade?skill.baseName+'由'+skill.upgrade+'进阶为'+skill.name:''):'<span class="muted">'+esc(skill.name)+'（未掌握）</span>';
 }).join('')+'</div>'+(weapon?'<small>兵器战法 '+abilityButton('tactic',weapon.id,weapon.name)+'</small>':'')+(reason?'<small>'+esc(reason)+'</small>':'');
}
export function abilityOverview(kind){
 if(kind==='tactic'){
  const groups=['枪兵','戟兵','骑兵','弓兵','攻城与水战'].map((name,i)=>{
   const ids=i<4?BRANCHES[i]:BRANCHES.slice(5).map(row=>row[0]);
   return {name,rows:ids.map(id=>[TACTICS_BOOK[id].name,'',TACTIC_HINTS[id],abilityReference(kind,id).groups[0].rows.map(r=>r[0]+'　'+r[2]).join('\n')])};
  });

  return {overview:true,title:'战法一览',groups};
 }
 if(kind!=='trait'&&kind!=='stratagem')return null;
 const trait=kind==='trait',hints=trait?TRAIT_HINTS:STRATAGEM_HINTS;
 const sections=trait?TRAIT_GROUPS:[{name:'全部',ids:Object.keys(STRATAGEMS)}];
 return {overview:true,title:trait?'特性一览':'军略一览',groups:sections.map(({name,ids})=>({name,rows:ids.map(id=>{
  const [label,,details]=abilityReference(kind,id).groups[0].rows[0];
  const names=trait?Object.keys(OFFICER_ASSIGNMENTS).filter(k=>OFFICER_ASSIGNMENTS[k].traits.includes(id)).map(k=>OFFICER_DESIGNS[k].name):[];
  return [label,'',hints[id],details+(names.length?'\n代表人物　'+names.slice(0,4).join('、'):'')];
 })}))};
}
