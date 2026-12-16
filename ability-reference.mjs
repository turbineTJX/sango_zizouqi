import {TRAIT_IDS,TRAIT_GROUPS,OFFICER_ASSIGNMENTS,TACTIC_IDS,TACTIC_HINTS,TRAIT_HINTS,STRATAGEM_HINTS,TROOP_TACTIC_REPERTOIRES} from './data/design/assignments.mjs';
import {bondReference} from './bond-reference.mjs';
import {STRATAGEMS} from './stratagems.mjs';
import {TACTICS_BOOK} from './tactics.mjs';
import {TROOP_DESIGNS} from './data/design/troops.mjs';
import {PASSIVES} from './passives.mjs';
import {OFFICER_DESIGNS} from './data/design/officers.mjs';
export function abilityReference(kind,id){
 if(kind==='bond'||(kind==='trait'&&bondReference(id)))return bondReference(id);
 if(kind==='trait'&&!TRAIT_IDS.includes(id)||kind==='tactic'&&!TACTIC_IDS.includes(id))return null;
 const tactic=kind==='tactic',catalog=tactic?TACTICS_BOOK:kind==='stratagem'?STRATAGEMS:PASSIVES,item=catalog[id];
 if(!item)return null;
 const row=t=>[t.name,'',[t.description,...(tactic?[t.powerDescription,t.terrainDescription,t.tradeoff]:[])].filter(Boolean).join('\n')];
 return {title:tactic?'战法说明':kind==='stratagem'?'军略说明':'特性说明',groups:[{name:item.name,rows:[row(item)]}]};
}

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function abilityButton(kind,id,label,effect='') {return `<button class="text-button ability-link" data-action="ability-reference" data-kind="${esc(kind)}" data-id="${esc(id)}" ${effect?`data-effect="${esc(effect)}"`:''}>${esc(label)}</button>`;}

const equipmentActions=new Set(Object.entries(TROOP_TACTIC_REPERTOIRES)
 .filter(([type])=>TROOP_DESIGNS[type].equipmentSlot).flatMap(([,pool])=>[...pool.small,...pool.large]));

export function abilityOverview(kind){
 if(kind==='tactic'){
  const sections={field:{name:'陆战',rows:[]},special:{name:'名将',rows:[]},equipment:{name:'攻城与水战',rows:[]}};
  for(const id of TACTIC_IDS){
   const item=TACTICS_BOOK[id],key=item.special?'special':equipmentActions.has(id)?'equipment':'field';
   sections[key].rows.push([item.name,'',TACTIC_HINTS[id],abilityReference(kind,id).groups[0].rows[0][2]]);
  }
  return {overview:true,title:'战法一览',groups:Object.values(sections).filter(g=>g.rows.length)};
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
