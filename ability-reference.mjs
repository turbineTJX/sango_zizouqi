import {TRAIT_IDS,TACTIC_IDS,TACTIC_HINTS,TRAIT_HINTS,STRATAGEM_HINTS,TROOP_TACTIC_REPERTOIRES} from './data/design/assignments.mjs';
import {bondReference} from './bond-reference.mjs';
import {STRATAGEMS} from './stratagems.mjs';
import {TACTICS_BOOK} from './tactics.mjs';
import {TROOP_DESIGNS} from './data/design/troops.mjs';
import {PASSIVES} from './passives.mjs';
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
 const ids={trait:TRAIT_IDS,stratagem:Object.keys(STRATAGEMS)}[kind];
 if(!ids)return null;
 const hints=kind==='trait'?TRAIT_HINTS:STRATAGEM_HINTS;
 return {overview:true,title:({trait:'特性',stratagem:'军略'})[kind]+'一览',groups:[{name:'全部',rows:ids.map(id=>{const [name,,details]=abilityReference(kind,id).groups[0].rows[0];return [name,'',hints[id],details];})}]};
}
