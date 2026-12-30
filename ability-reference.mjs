import {officerUpgradeTrait,upgradeDefinition} from './trait-display.mjs';
import {MOVES,UPGRADES,PERSONAL_UPGRADES,BRANCHES} from './data/design/battle-branches.mjs';
import {tacticBondText,RALLY_TEXT} from './data/design/field-bonds.mjs';
import {tacticGrid,personalTactic,unitTactics} from './tactics.mjs';
import {learnedWeaponTactic,sharedNavalOrders} from './tactic-learning.mjs';
import {TROOP_DESIGNS} from './data/design/troops.mjs';

import {TRAIT_IDS,TRAIT_GROUPS,OFFICER_ASSIGNMENTS,TACTIC_IDS,TACTIC_HINTS,TRAIT_HINTS,STRATAGEM_HINTS} from './data/design/assignments.mjs';
import {bondReference} from './bond-reference.mjs';
import {STRATAGEMS} from './stratagems.mjs';
import {TACTICS_BOOK} from './tactics.mjs';
import {PASSIVES} from './passives.mjs';
import {OFFICER_DESIGNS} from './data/design/officers.mjs';
import {officerTemplate,scenarioOfficers} from './officer-catalog.mjs';
import {S11_AVAILABLE_TRAITS,TRAIT_DESIGNS} from './data/design/traits.mjs';
const scenarioTrait=id=>S11_AVAILABLE_TRAITS.includes(id)&&scenarioOfficers.some(o=>officerTemplate(o.id)?.traits.includes(id));
export function abilityReference(kind,id){

 const upgrade=kind==='trait'&&upgradeDefinition(id);
 if(upgrade)return {title:'特性说明',groups:[{name:upgrade.name,rows:[[upgrade.name,'',upgrade.summary+upgrade.details]]}]};
 if(kind==='bond'||(kind==='trait'&&bondReference(id)))return bondReference(id);
 if(kind==='trait'&&!TRAIT_IDS.includes(id)&&!scenarioTrait(id))return null;
 if(kind==='tactic'&&!TACTIC_IDS.includes(id)&&!scenarioOfficers.some(o=>officerTemplate(o.id)?.specialTactic===id))return null;
 const tactic=kind==='tactic',catalog=tactic?TACTICS_BOOK:kind==='stratagem'?STRATAGEMS:PASSIVES,item=catalog[id];
 if(!item)return null;
 const row=t=>[t.name,'',[t.description,...(tactic?[t.powerDescription,t.terrainDescription,t.tradeoff]:[])].filter(Boolean).join('\n')];
 const rows=[row(item)];
 if(tactic&&MOVES[id]){
  const move=MOVES[id];
  rows.push([move.advanced,move.trait,move.trait+'使'+item.name+'进阶。'+move.enhancement+move.bonus+tacticBondText(id)]);
  for(const [who,variant] of Object.entries(PERSONAL_UPGRADES))if(UPGRADES[who]===id)
   rows.push([variant.advanced,variant.trait,variant.officer+'独有「'+variant.trait+'」。'+variant.enhancement+variant.bonus+RALLY_TEXT]);
 }
 return {title:tactic?'战法说明':kind==='stratagem'?'军略说明':'特性说明',groups:[{name:item.name,rows}]};
}

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function abilityButton(kind,id,label,effect='') {return `<button class="text-button ability-link" data-action="ability-reference" data-kind="${esc(kind)}" data-id="${esc(id)}" ${effect?`data-effect="${esc(effect)}"`:''}>${esc(label)}</button>`;}

export function shipLoadoutMarkup(u){
 const ship=u.equipment?.ship;
 if(!ship||u.formType||!u.tacticLearning)return '';
 const shared=sharedNavalOrders(u),skills=unitTactics({...u,formType:ship});
 const links=items=>items.map(s=>abilityButton('tactic',s.id,s.name)).join('、');
 const orders=skills.filter(s=>shared.includes(s.id));
 return '<small class="ship-loadout">入水换'+TROOP_DESIGNS[ship].name+'　'+links(skills.filter(s=>!shared.includes(s.id)))+
  (orders.length?'　水陆通用 '+links(orders):'')+'</small>';
}
export function branchMarkup(u){
 const profile=officerTemplate(u.id);
 const duty=profile?.deed?'<small class="s11-role"><b>'+esc(profile.role+' · '+profile.posting)+'</b>　'+esc(profile.deed)+'。'+esc(profile.advice)+'</small>':'';
 const special=unitTactics(u).find(t=>t.special);
 const extra=special?'<small>专属战法 '+abilityButton('tactic',special.id,special.name)+'</small>':'';
 const grid=tacticGrid(u),upgrade=officerUpgradeTrait(u.id);
 const weaponId=learnedWeaponTactic(u),weapon=weaponId&&personalTactic(u,weaponId);
 const reason=upgrade&&!weapon?.upgrade&&!grid.some(r=>r.skill.upgrade)?upgrade.name+'未生效，'+(grid.some(r=>r.skill.name===upgrade.base)?'本分支未掌握':'当前兵种没有')+upgrade.base:'';
 return duty+'<div class="branch-grid">'+grid.map(({skill,known})=>{
  return known?abilityButton('tactic',skill.id,skill.name,skill.upgrade?skill.baseName+'由'+skill.upgrade+'进阶为'+skill.name:''):'<span class="muted">'+esc(skill.name)+'（未掌握）</span>';
 }).join('')+'</div>'+extra+(weapon?'<small>兵器战法 '+abilityButton('tactic',weapon.id,weapon.name)+'</small>':'')+shipLoadoutMarkup(u)+(reason?'<small>'+esc(reason)+'</small>':'');
}
export function abilityOverview(kind){
 if(kind==='tactic'){
  const groups=['枪兵','戟兵','骑兵','弓兵','攻城与水战'].map((name,i)=>{
   const ids=i<4?BRANCHES[i]:BRANCHES.slice(5).map(row=>row[0]);
   return {name,rows:ids.map(id=>[TACTICS_BOOK[id].name,'',TACTIC_HINTS[id],abilityReference(kind,id).groups[0].rows.map(r=>r[0]+'　'+r[2]).join('\n')])};
  });

  const rows=[];
  for(const o of scenarioOfficers){
   const p=officerTemplate(o.id),s=TACTICS_BOOK[p?.specialTactic];
   if(s)rows.push([s.name,'',o.name+' · '+p.sourceSkill,abilityReference(kind,s.id).groups[0].rows[0][2]]);
  }
  if(rows.length)groups.push({name:'名将专属',rows});
  return {overview:true,title:'战法一览',groups};
 }
 if(kind!=='trait'&&kind!=='stratagem')return null;
 const trait=kind==='trait',hints=trait?TRAIT_HINTS:STRATAGEM_HINTS;
 const sections=trait?TRAIT_GROUPS.map(g=>{
  const extra=S11_AVAILABLE_TRAITS.filter(id=>g.ids.includes(TRAIT_DESIGNS[id].domain==='movement'?'lightMarch':'recruitFill')&&scenarioTrait(id));
  return {...g,ids:[...g.ids,...extra]};
 }):[{name:'全部',ids:Object.keys(STRATAGEMS)}];
 const groups=sections.map(({name,ids})=>({name,rows:ids.map(id=>{
  const [label,,details]=abilityReference(kind,id).groups[0].rows[0];
  const names=scenarioOfficers.length?scenarioOfficers.filter(o=>officerTemplate(o.id)?.[trait?'traits':'stratagems'].includes(id)).map(o=>o.name):
   trait?Object.keys(OFFICER_ASSIGNMENTS).filter(k=>OFFICER_ASSIGNMENTS[k].traits.includes(id)).map(k=>OFFICER_DESIGNS[k].name):[];
  return [label,'',hints[id]||{s11Wuzu:'征募增兵，失败保留八成',s11Coast:'巡备护盾翻倍，延至75天',s11Raid:'轻装提速八成',s11Rush:'急行速度翻倍'}[id]||details.split(/[；。]/)[0],details+(names.length?'\n代表人物　'+names.slice(0,4).join('、'):'')];
 })}));
 if(trait){
  const entries=new Map();
  for(const o of scenarioOfficers.length?scenarioOfficers:Object.values(OFFICER_DESIGNS)){
   const t=officerUpgradeTrait(o.id);
   if(!t)continue;
   if(!entries.has(t.id))entries.set(t.id,{t,names:[]});
   entries.get(t.id).names.push(o.name);
  }
  const order=Object.keys(MOVES);
  const sorted=[...entries.values()].sort((a,b)=>order.indexOf(a.t.tactic)-order.indexOf(b.t.tactic));
  groups.push({name:'战法进阶',rows:sorted.map(({t,names})=>
   [t.name,'',t.summary,t.details+'\n代表人物　'+names.slice(0,4).join('、')])});
 }
 return {overview:true,title:trait?'特性一览':'军略一览',groups};
}
