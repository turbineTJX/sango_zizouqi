import {MOVES,PERSONAL_UPGRADES,UPGRADES} from './data/design/battle-branches.mjs';
import {officerUpgradeId} from './officer-catalog.mjs';
import {activeTacticIds,selectedTactics} from './tactic-learning.mjs';
import {passiveList,passiveAttributes} from './passives.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const upgrades=new Map();
for(const [key,move] of [...Object.entries(MOVES),...Object.entries(PERSONAL_UPGRADES)]){
 const tactic=UPGRADES[key]??key,base=MOVES[tactic].name,id='upgrade:'+key;
 upgrades.set(id,{id,tactic,name:move.trait,domain:'battle',base,
  summary:'将「'+base+'」进阶为「'+move.advanced+'」。',details:move.enhancement+move.bonus});
}
export const upgradeDefinition=id=>upgrades.get(id);
export function officerUpgradeTrait(id){
 const tactic=officerUpgradeId(id);
 return tactic&&upgradeDefinition('upgrade:'+(PERSONAL_UPGRADES[id]?id:tactic));
}
export function displayedTraits(u,b=null,onlyBattle=false){
 const list=passiveList(u,b).filter(t=>!t.cap&&(!onlyBattle||t.domain==='battle'));
 const upgrade=officerUpgradeTrait(u.id);
 const division=list.find(t=>t.id==='division');
 if(!upgrade&&!division)return list;
 const pool=!u.tacticLearning&&u.type?selectedTactics(u):null;
 const equipped=pool?[...pool.low,...pool.high]:activeTacticIds(u);
 if(division){
  division.active=equipped.includes('silencePlan')&&(!b||division.state==='已生效');
  division.summary=division.description;
  division.effect=!equipped.includes('silencePlan')?'未生效，当前部队未携带「封谋」。':division.active?'已生效':division.state;
 }
 if(upgrade){
  const active=equipped.includes(upgrade.tactic);
  list.push({...upgrade,active,effect:active?'已生效':'未生效，当前部队未携带「'+upgrade.base+'」。'});
 }
 return list;
}
export function traitChips(u,b=null,onlyBattle=false){
 const list=displayedTraits(u,b,onlyBattle);
 const labels=Object.values(passiveAttributes(b,u)).flat().map(m=>m.label).join(' ');
 return list.map(t=>{const active=t.active??(labels.includes(t.name)||/^(已生效|生效中|在场生效|军团任职生效|相邻友军范围内生效)/.test(t.state));return `<button data-action="ability-reference" data-kind="trait" data-id="${esc(t.id)}" ${t.summary?'title="'+esc(t.summary+t.effect)+'" data-effect="'+esc(t.effect)+'" ':''}class="unit-trait-name ${active?'trait-active':''}" aria-label="${esc(t.name)}${active?'，生效':''}">${esc(t.name)}${t.cap?` ${t.level}／${t.cap}`:''}</button>`;}).join('')+(list.length?'':'<span>无</span>');
}
