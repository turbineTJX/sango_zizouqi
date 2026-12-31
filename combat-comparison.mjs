import {troopIcon} from './ui-icons.mjs';
import {MAX_ARMY_UNITS} from './troop-capacity.mjs';
import {APTITUDE_LABELS} from './data/design/troops.mjs';
import {bandIndex,relationText} from './officer-bands.mjs';
import {columnHelp,columnHeader} from './column-help.mjs';
import {bondsMarkup,personalBondsMarkup} from './bond-display.mjs';
import {abilityButton} from './ability-reference.mjs';
import {assignmentFor} from './domestic.mjs';
import {armyCommanders,armyStratagems,TROOPS} from './engine.mjs';
import {commanderStratagems,STRATAGEMS,stratagemProfile,selectStratagemSource,stratagemEffectText} from './stratagems.mjs';
import {relationshipInfo} from './relationships.mjs';
import {rankOfficerCandidates} from './officer-recommendation.mjs';
import {displayedTraits} from './trait-display.mjs';
import {troopAptitude} from './tactic-learning.mjs';
import {aptitudeGrade} from './aptitude-display.mjs';
import {unitTactics} from './tactics.mjs';
import {campaignOfficers,officerWorkMarkup} from './strategic-roster.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const detail=(name,text)=>`<details class="combat-effect"><summary>${esc(name)}</summary><p>${esc(text)}</p></details>`;
const comparisonHeader=h=>Array.isArray(h)?columnHeader(...h):typeof h==='string'?columnHeader(h):`<th scope="col">${h.content}</th>`;
const table=(heads,rows)=>`<div class="combat-comparison"><table class="personnel-table"><thead><tr>${heads.map(comparisonHeader).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;

// Once a fleet is available, compare even commanders who still need a ship.
function fleetColumns(units){
 if(!units.some(u=>u.equipment?.ship))return {heads:[],cells:()=>''};
 return {
  heads:[['舰船','走水路时每队都须携船。缺船时可返回编制补配。'],['舰船适性','上船后按主将的舰船适性修正攻防和航速。登岸或上桥后恢复陆战适性。']],
  cells:u=>`<td>${u.equipment?.ship?troopIcon(u.equipment.ship,TROOPS[u.equipment.ship]?.name):'无'}</td><td>${aptitudeGrade(troopAptitude(u,'ship'))}</td>`,
 };
}
const pageSelection=new Map();
export function setCombatPage(group,page){pageSelection.set(group,page);}
// The pages are already rendered. Only switch siblings of this tab bar so
// nested trait tabs, open review sections, focus and scroll positions survive.
export function switchCombatPage(button){
 const nav=button.closest('.combat-pages');
 const {group,page}=button.dataset;
 setCombatPage(group,page);
 for(const tab of nav.children)tab.setAttribute('aria-pressed',String(tab===button));
 let panel=nav.nextElementSibling;
 while(panel?.classList.contains('combat-page')){
  panel.hidden=panel.dataset.combatPanel!==page;
  panel=panel.nextElementSibling;
 }
}
function pages(group,items){const active=items.some(x=>x[0]===pageSelection.get(group))?pageSelection.get(group):items[0][0];return '<nav class="combat-pages" aria-label="编制信息分页">'+items.map(([key,name])=>`<button class="button secondary" data-action="combat-page" data-group="${group}" data-page="${key}" aria-pressed="${active===key}">${name}</button>`).join('')+'</nav>'+items.map(([key,name,body])=>`<section class="combat-page" data-combat-panel="${key}" aria-label="${name}" ${active===key?'':'hidden'}>${body}</section>`).join('');}
export function commanderComparison(s,units,roles,attribute,city){
 units=units.filter(u=>u.troops>0&&!u.mission);
 return pages(attribute,['leader','advisor'].map(role=>{
 const name={leader:'军团长',advisor:'军师',}[role];
 const stats=role==='leader'?[['leadership','统率'],['intellect','智力']]:[['intellect','智力'],['leadership','统率']];
 return [role,name,`<h3>任命${name}</h3>${table(['任用','武将',...stats.map(([,label])=>label),'任职特性','任职军略'],rankOfficerCandidates(s,units,{task:'role',role,city}).map(({unit:u,recommendation})=>`<tr><td><input type="radio" name="${attribute}-${role}" ${attribute}="${role}" value="${u.id}" aria-label="任命${esc(u.name)}为${name}" ${roles[role]===u.id?'checked':''}></td><td>${esc(u.name)}</td>${stats.map(([key])=>`<td>${u[key]}</td>`).join('')}<td>${recommendation.traits.map(t=>abilityButton('trait',t.id,t.name)).join('')||'—'}</td><td>${commanderStratagems({...u,role}).map(id=>abilityButton('stratagem',id,STRATAGEMS[id].name,stratagemEffectText(stratagemProfile(id,{...u,role})))).join('')||'—'}</td></tr>`))}`];
 }));
}
export function relationshipMatrix(s,units,candidates=units,{attribute=null,locked=false,workStatus=false}={}){
 if(!candidates.length)return '<p class="muted">暂无可选部队</p>';
 return '<div class="combat-comparison relationship-matrix-wrap" tabindex="0" aria-label="部队交情矩阵"><table class="personnel-table relationship-matrix"><thead><tr>'+columnHeader('交情')+units.map(u=>columnHeader(u.name,'逐行查看候选人与'+u.name+'的交情。横线表示本人，底色越深交情越好。')).join('')+'</tr></thead><tbody>'+candidates.map(u=>'<tr><th scope="row">'+(attribute?'<label class="relationship-choice"><input type="checkbox" '+attribute+'="'+esc(u.id)+'" '+(units.some(v=>v.id===u.id)?'checked ':'')+(locked?'disabled ':'')+'aria-label="选择'+esc(u.name)+'部队">'+'<span>'+esc(u.name)+'<small class="relationship-unit-meta">'+(TROOPS[u.type]?troopIcon(u.type,TROOPS[u.type].name):esc(u.type))+'<span>'+Math.round(u.hp??u.troops).toLocaleString()+' 人</span></small>'+(workStatus?'<small class="relationship-unit-meta">'+(assignmentFor(s,u.id)?.action?'事务尚余 '+Math.ceil(assignmentFor(s,u.id).action.remaining)+' 天':'当前空闲，优先出征')+'</small>':'')+'</span></label>':esc(u.name))+'</th>'+units.map(v=>{
  if(u.id===v.id)return '<td class="relationship-self" aria-label="自身">—</td>';
  const {score}=relationshipInfo(u.id,v.id,s.relationshipScores,s.relationshipTypes);
  return '<td class="relationship-score" style="--bond-opacity:'+(0.04+bandIndex('relationship',score)/4*.3).toFixed(3)+'" aria-label="'+esc(u.name)+'与'+esc(v.name)+'的交情 '+relationText(score)+'">'+relationText(score)+'</td>';
 }).join('')+'</tr>').join('')+'</tbody></table></div>';
}
export function commandPortrait(u){
 return `<span class="workbench-portrait command-face" data-art-portrait="${esc(u.id)}"><span>${esc(u.name.slice(-1))}</span></span>`;
}
export function commandRoles(units,roles){
 return '<div class="command-roles">'+[['leader','军团长'],['advisor','军师']].map(([key,label])=>{
  const u=units.find(u=>u.id===roles[key]);
  if(key==='advisor'&&u&&roles.leader===u.id)return '';
  return `<div>${u?commandPortrait(u):''}<span><small>${key==='leader'&&u&&roles.advisor===u.id?'军团长兼军师':label}</small><strong>${esc(u?.name||'未任命')}</strong></span></div>`;
 }).join('')+'</div>';
}
export function expeditionSelectionMarkup(s,units,candidates,reasons=new Map()){
 const selected=new Set(units.map(u=>u.id)),people=new Map(campaignOfficers(s).map(r=>[r.unit.id,r]));
 const lineup=`<div class="selection-lineup"><b role="status">已选 ${units.length} / ${MAX_ARMY_UNITS} 队<strong>${units.reduce((sum,u)=>sum+u.troops,0).toLocaleString()} 人</strong></b><span class="selected-unit-strip">${units.map(u=>`<span class="selected-unit-chip">${commandPortrait(u)}<span>${esc(u.name)}<small>${troopIcon(u.type,TROOPS[u.type].name)} ${u.troops.toLocaleString()}</small></span><button type="button" data-action="campaign-selection-remove" data-id="${esc(u.id)}" aria-label="移除${esc(u.name)}" title="移除${esc(u.name)}">×</button></span>`).join('')||'拖过选择列框选，或按 Shift 连选'}</span></div>`;
 const fleet=fleetColumns(candidates);
 const rows=candidates.map(u=>{
  const reason=reasons.get(u.id),relations=units.filter(v=>v.id!==u.id).map(v=>({name:v.name,...relationshipInfo(u.id,v.id,s.relationshipScores,s.relationshipTypes)})).sort((a,b)=>bandIndex('relationship',b.score)-bandIndex('relationship',a.score));
  return `<tr class="${selected.has(u.id)?'selected':''}"><td><label class="range-hit"><input type="checkbox" data-command-army-unit="${esc(u.id)}" aria-label="选择${esc(u.name)}部队" ${selected.has(u.id)?'checked':''} ${!selected.has(u.id)&&(reason||units.length>=MAX_ARMY_UNITS)?'disabled':''}></label></td><td><button data-action="campaign-person-detail" data-officer="${esc(u.id)}">${esc(u.name)}<small>${troopIcon(u.type,TROOPS[u.type]?.name)} ${APTITUDE_LABELS[troopAptitude(u,u.type)]}</small></button>${reason?`<small>${esc(reason)}</small>`:''}</td>${fleet.cells(u)}<td>${u.troops.toLocaleString()}</td><td>${u.leadership}</td><td>${u.force}</td><td>${u.intellect}</td><td>${esc(people.get(u.id)?.duty||'—')}</td><td>${officerWorkMarkup(s,u.id)}</td><td>${unitTactics(u).map(t=>abilityButton('tactic',t.id,t.name)).join('')||'—'}</td><td>${personalBondsMarkup(u)}</td><td>${relations.slice(0,2).map(r=>`<small>${esc(r.name)} ${relationText(r.score)}</small>`).join('')||'—'}</td></tr>`;
 });
 return `<section class="expedition-selection" data-range-selection>${lineup}${bondsMarkup(units)}${table(['选择','部队',...fleet.heads,'兵力','统率','武力','智力','任职','事务','战法','羁绊',['交情','列出已选队伍中与本将交情最高的两人及交情档位。展开连携矩阵可比较所有组合。']],rows)}<details class="decision-details"><summary>连携矩阵</summary>${relationshipMatrix(s,units,candidates)}</details></section>`;
}
export function combatComparison(s,units,roles=null,{prefix='本军',appointments='',only=null,relationCandidates=units,relationPicker={},showBonds=true}={}){
 const byUnit=new Map(units.map(u=>[u,displayedTraits(u,null,true)]));
 const traits=[...new Map([...byUnit.values()].flat().map(t=>[t.id,t])).values()];
 const fleet=fleetColumns(units);
 const overview=table(['武将','兵种','适性',...fleet.heads,'兵力',{content:columnHelp('羁绊')+' <button class="text-button" data-action="bond-overview">一览</button>'}],units.map(u=>`<tr><td>${esc(u.name)}</td><td>${TROOPS[u.type]?troopIcon(u.type,TROOPS[u.type].name):esc(u.type)}</td><td>${aptitudeGrade(troopAptitude(u,u.type))}</td>${fleet.cells(u)}<td>${Math.round(u.hp??u.troops).toLocaleString()}</td><td>${personalBondsMarkup(u,null,{compact:true})}</td></tr>`));
 const tactics=table(['武将','统率','武力','智力',['固定战法','该武将在当前兵种下已掌握的招式。部队会按战况自行选用，点名称查看条件和效果。']],units.map(u=>`<tr><td>${esc(u.name)}</td><td>${u.leadership}</td><td>${u.force}</td><td>${u.intellect}</td><td>${unitTactics(u).map(t=>abilityButton('tactic',t.id,t.name)).join('')||'—'}</td></tr>`));
 const traitPages=[];
 for(let i=0;i<traits.length;i+=4){
  const page=traits.slice(i,i+4);
  const cells=u=>page.map(({id})=>{
   const t=byUnit.get(u).find(item=>item.id===id);
   return '<td>'+(t?abilityButton('trait',id,t.active===false?'未生效':'●',t.effect):'—')+'</td>';
  }).join('');
  traitPages.push(['traits-'+i,page.map(t=>t.name).join(' / '),
   table(['武将',...page.map(t=>({content:abilityButton('trait',t.id,t.name)}))],
    units.map(u=>`<tr><td>${esc(u.name)}</td>${cells(u)}</tr>`))]);
 }
 const relations=relationshipMatrix(s,units,relationCandidates,relationPicker);
 let strategy='<p>未任命</p>';if(roles){const army={units,...roles},commanders=roles.commanders||armyCommanders(army);strategy=table(['军略','施放者','任职','效果'],[...new Set(commanders.flatMap(commanderStratagems))].map(id=>{const p=selectStratagemSource(commanders,id);return `<tr><td>${abilityButton('stratagem',id,STRATAGEMS[id].name,stratagemEffectText(p))}</td><td>${esc(p.name)}</td><td>${p.role==='leader'?'军团长':'军师'}</td><td>${abilityButton('stratagem',id,'查看详情',stratagemEffectText(p))}</td></tr>`;}));}
 return '<section class="combat-preview">'+(showBonds?bondsMarkup(units,{army:roles||{}}):'')+pages('combat-'+prefix,[...(appointments?[['appointments','任职',appointments]]:[]),['units','部队',overview],['tactics','战法',tactics],['traits','特性',traitPages.length?pages('traits-'+prefix,traitPages):'<p>无战斗特性</p>'],['strategy','军略',strategy],['relations','连携',relations]].filter(item=>!only||only.includes(item[0])))+'</section>';
}
