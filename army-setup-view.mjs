import {APTITUDE_LABELS} from './data/design/troops.mjs';
import {columnHelp} from './column-help.mjs';
import {attributeText} from './number-rules.mjs';
import {treasureUnitMarkup} from './treasure-view.mjs';
import {trainingCost} from './troop-training.mjs';
import {equipmentTypes,canEquip,troopTypes} from './troop-equipment.mjs';
import {personalBondsMarkup,bondsMarkup} from './bond-display.mjs';
import {traitChips} from './trait-display.mjs';
import {unitAttributes,ATTRIBUTE_LABELS} from './unit-stats.mjs';
import {branchMarkup} from './ability-reference.mjs';
import {TROOPS,TACTICS} from './engine.mjs';
import {troopCapacity} from './troop-capacity.mjs';
import {hasEquipmentAptitude,troopAptitude} from './tactic-learning.mjs';
import {icon,troopIcon} from './ui-icons.mjs';
import {commandPortrait,commandRoles,commanderComparison} from './combat-comparison.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function equipmentFaces(u){
 return ['siege','ship'].map(slot=>u.equipment?.[slot]).filter(Boolean)
  .map(id=>`<span class="muster-face">${troopIcon(id)}${TROOPS[id].name}</span>`).join(' ')||'无';
}
export function troopFace(u,id=u.type){
 const name=TROOPS[id].name;
 return `<span class="muster-face" title="${name}">${troopIcon(id)}<span class="muster-kind">${name}</span> <span class="muster-grade">${APTITUDE_LABELS[troopAptitude(u,id)]}</span></span>`;
}
export const selectFace='<button type="button"><selectedcontent></selectedcontent></button>';
export const FORMATIONS={front:'前排',middle:'中排',back:'后排',left:'左翼',right:'右翼'};
// Mode adapters provide legal troop choices and draft event attributes. The view
// never changes a city, army, save, or battle.
export function equipmentMarkup(u,typeAttribute,equipmentCity=null){return '<div class="unit-equipment">'+['siege','ship'].map(slot=>'<label>'+(slot==='siege'?'兵器':'舰船')+(hasEquipmentAptitude(u,slot)?' '+APTITUDE_LABELS[troopAptitude(u,slot)]:'')+'<select class="kit-select" '+typeAttribute.replace(/type$/,slot)+'="'+u.id+'" data-control-key="'+typeAttribute.replace(/type$/,slot)+'-'+u.id+'" aria-label="'+esc(u.name)+(slot==='siege'?'兵器':'船')+'">'+selectFace+'<option value="">无</option>'+equipmentTypes(slot).filter(id=>!equipmentCity||canEquip(equipmentCity,id)||u.equipment?.[slot]===id).map(id=>'<option value="'+id+'" '+(u.equipment?.[slot]===id?'selected':'')+'>'+troopIcon(id)+TROOPS[id].name+' 每千人 '+trainingCost(id,1000,equipmentCity)+' 金</option>').join('')+'</select></label>').join('')+'</div>';}
export function unitFormationMarkup(units,{editTroop=true,equipmentCity=null,types=troopTypes(),typeAttribute='data-command-type',positionAttribute=null,firstAttribute=null,levelAttribute=null,troopsAttribute=null,troopsLabel='兵数',troopsMax=troopCapacity,troopsValue=u=>u.troops,detailAction='campaign-person-detail',detailAttribute='data-officer',orderAction=null,tactic=null,tacticId='military-tactic'}={}){
 return `<div class="command-formation">${tactic!==null?`<label>全军策略<select id="${tacticId}">${Object.entries(TACTICS).map(([id,name])=>`<option value="${id}" ${id===tactic?'selected':''}>${name}</option>`).join('')}</select></label>`:''}${units.map((u,i)=>`<article><button class="personnel-name" data-action="${detailAction}" ${detailAttribute}="${u.id}">查看武将 ↗</button>${orderAction?`<span>出阵序 ${i+1}</span><button type="button" class="text-button" data-action="${orderAction}" data-id="${u.id}" data-offset="-1" ${i===0?'disabled':''} aria-label="上移${esc(u.name)}">↑</button><button type="button" class="text-button" data-action="${orderAction}" data-id="${u.id}" data-offset="1" ${i===units.length-1?'disabled':''} aria-label="下移${esc(u.name)}">↓</button>`:''}${firstAttribute?`<label><input type="checkbox" ${firstAttribute}="${u.id}" ${u.first?'checked':''}>首发</label>`:''}${editTroop?`<label><select class="kit-select troop-select" ${typeAttribute}="${u.id}" aria-label="${esc(u.name)}兵种">${selectFace}${types.map(type=>`<option value="${type}" ${u.type===type?'selected':''}>${troopFace(u,type)} · ${trainingCost(type,1000,equipmentCity)} 金/千人</option>`).join('')}</select></label>`:`<p class="unit-facts">${troopFace(u)}</p>`}${editTroop?equipmentMarkup(u,typeAttribute,equipmentCity):`<p>携带 ${equipmentFaces(u)}</p>`}${positionAttribute?`<label>位置<select ${positionAttribute}="${u.id}" aria-label="${esc(u.name)}位置">${Object.entries(FORMATIONS).map(([id,name])=>`<option value="${id}" ${u.formation===id?'selected':''}>${name}</option>`).join('')}</select></label>`:''}${levelAttribute?`<label>等级<input type="number" min="1" max="10" ${levelAttribute}="${u.id}" value="${u.level}" aria-label="${esc(u.name)}等级"></label>`:''}${troopsAttribute?troopSliderMarkup(u,troopsAttribute,troopsMax(u),troopsValue(u),troopsLabel):''}<p class="unit-facts">${u.troops?`<span>现役 ${u.troops}</span>`:''}${u.wounded?`<span>伤兵 ${u.wounded}</span>`:''}${!troopsAttribute||troopsMax(u)!==troopCapacity(u)?`<span>带兵上限 ${troopCapacity(u)}</span>`:''}</p>${editTroop?`<details class="decision-details"><summary>特性、羁绊与战法</summary>${unitTraitsMarkup(u)}${branchMarkup(u)}</details>`:''}</article>`).join('')}</div>`;
}
export function commanderSetupMarkup(s,units,roles,{attribute='data-expedition-role',city}={}){
 return commandRoles(units,roles)+bondsMarkup(units,{army:roles})+commanderComparison(s,units,roles,attribute,city);
}

export function unitTraitsMarkup(u){return `${treasureUnitMarkup(u)}${personalBondsMarkup(u)}<section class="unit-relevant-traits"><h4>特性</h4>${traitChips(u,null,true)}</section>`;}
export function unitReviewMarkup(units,{terrain='land',detailAction='campaign-person-detail',detailAttribute='data-officer'}={}){
 return `<section class="compiled-units">${units.map(u=>{const stats=unitAttributes(u,{terrain,tick:0,sides:[]});return `<article class="compiled-unit"><h4><button class="personnel-name" data-action="${detailAction}" ${detailAttribute}="${u.id}">${esc(u.name)}部队 ↗</button> · ${troopFace(u)}</h4><p>${u.troops} 人 / 上限 ${troopCapacity(u)} · 等级 ${u.level||1}</p><dl class="compiled-unit-stats">${Object.entries(ATTRIBUTE_LABELS).map(([key,name])=>`<div><dt>${name}</dt><dd>${attributeText(key,stats[key])}</dd></div>`).join('')}</dl>${unitTraitsMarkup(u)}<p>携带 ${equipmentFaces(u)}</p><h4>战法</h4>${branchMarkup(u)}</article>`;}).join('')}</section>`;
}

export function compiledUnitPickerMarkup(units,selected,{attribute,locked=false}={}){
 return `<section class="compiled-unit-picker"><h3>选择部队</h3>${units.map(u=>`<label class="compiled-unit"><input type="checkbox" ${attribute}="${u.id}" ${selected.includes(u.id)?'checked':''} ${locked?'disabled':''}> <span>${esc(u.name)}部队</span> ${troopFace(u)} <span>${u.troops} 人</span></label>`).join('')||'<p>暂无已编制部队</p>'}</section>`;
}

export function unitCommanderField(unit,action){
 return `<section class="unit-commander-field">${unit?commandPortrait(unit)+'<span>主将<strong>'+esc(unit.name)+'</strong></span>':icon('pennant')}<button class="button secondary" data-action="${action}">${unit?'更换主将':'选择主将'}</button></section>`;
}

export function troopSliderMarkup(u,attribute,max,value=u.troops,label='兵数'){
 const disabled=max<1000,limit=Math.max(1000,max),invalid=!Number.isInteger(value)||value<1000||value>max,key=`${attribute}-${u.id}`;
 const position=Math.max(1000,Math.min(limit,value||1000));
 return `<div class="troop-slider"><label class="troop-number-label">${esc(label)}<input type="number" inputmode="numeric" min="1000" max="${limit}" step="1" value="${Number.isFinite(value)?value:''}" ${attribute}="${u.id}" data-control-key="${key}" aria-label="${esc(u.name)}兵力" aria-invalid="${invalid}" ${disabled?'disabled':''}> 人</label><div class="troop-shortcuts"><button type="button" data-action="troop-min" data-control-key="${key}-min" ${disabled?'disabled':''} title="设为1000人">最小</button><button type="button" data-action="troop-max" data-control-key="${key}-max" ${disabled?'disabled':''} title="设为${max}人">最大</button></div><input type="range" min="1000" max="${limit}" step="1" value="${position}" style="--slider-fill:${(position-1000)/Math.max(1,limit-1000)*100}%" data-troop-range data-control-key="${key}-range" aria-label="拖动调整${esc(u.name)}兵力" ${disabled?'disabled':''}><small class="troop-limit">上限 ${max.toLocaleString()} 人</small>${disabled?'<p role="alert">可用兵力不足1000</p>':''}</div>`;
}

// Compact muster roster. The adapters own troop budgets and all mutations;
// clicking a unit uses the existing shared detail panel.
export function unitMusterMarkup(units,{editTroop=true,equipmentCity=null,types=troopTypes(),typeAttribute='data-command-type',troopsAttribute=null,troopsLabel='兵数',troopsMax=troopCapacity,troopsValue=u=>u.troops,levelAttribute=null,detailAction='campaign-unit-detail',editAction=null,disbandAction=null,newAction=null,canAdd=true}={}){
 const columns=levelAttribute?' has-level':'';
 return `<section class="unit-muster${columns}" aria-label="军团部队整备"><header class="unit-muster-heading"><div><h3>部队 <small>${units.length} 队</small></h3></div><span>${typeAttribute==='data-scenario-type'?'本军团':'编制'} ${units.reduce((n,u)=>n+troopsValue(u),0).toLocaleString()} 人</span></header><div class="unit-muster-list"><div class="unit-muster-columns">
  <span>${columnHelp('主将','负责率领这支部队的武将。点姓名可核对属性、战法和装备。')}</span>
  <span>${columnHelp('兵种适性')}</span>
  <span>${troopsAttribute?columnHelp('兵数分配','为本队分配的现役兵数，受可用兵力和主将带兵上限限制。'):columnHelp('现役')}</span>
  ${levelAttribute?'<span>'+columnHelp('等级')+'</span>':''}
  ${editAction||disbandAction?'<span>'+columnHelp('操作','对本行部队调整编制或解散，操作前请核对主将和现役人数。')+'</span>':''}</div>${units.map((u,i)=>`<article class="unit-muster-row" data-muster-unit="${u.id}"><button type="button" class="unit-muster-name" data-action="${detailAction}" data-id="${u.id}" data-officer="${u.id}" data-control-key="unit-${u.id}"><span class="muster-order">${String(i+1).padStart(2,'0')}</span><span class="workbench-portrait" data-art-portrait="${esc(u.id)}"><span>${esc(u.name.slice(-1))}</span></span><span><b>${esc(u.name)}</b></span></button><div class="unit-muster-type">${editTroop?`<select class="kit-select troop-select" ${typeAttribute}="${u.id}" data-control-key="${typeAttribute}-${u.id}" aria-label="${esc(u.name)}兵种">${selectFace}${types.map(type=>`<option value="${type}" ${u.type===type?'selected':''}>${troopFace(u,type)}</option>`).join('')}</select>`:`${troopFace(u)}`}${editTroop?equipmentMarkup(u,typeAttribute,equipmentCity):`<small>携带 ${equipmentFaces(u)}</small>`}</div>${troopsAttribute?troopSliderMarkup(u,troopsAttribute,troopsMax(u),troopsValue(u),troopsLabel):`<div class="muster-fixed-troops"><b>${u.troops.toLocaleString()} 人</b><small>带兵上限 ${troopCapacity(u).toLocaleString()}</small></div>`}${levelAttribute?`<label class="muster-level"><span>等级</span><input type="number" min="1" max="10" value="${u.level}" ${levelAttribute}="${u.id}" data-control-key="${levelAttribute}-${u.id}" aria-label="${esc(u.name)}等级"></label>`:''}<div class="unit-muster-actions">${editAction?`<button type="button" data-action="${editAction}" data-id="${u.id}">编制</button>`:''}${disbandAction?`<button type="button" data-action="${disbandAction}" data-id="${u.id}">解散</button>`:''}</div></article>`).join('')||'<p class="muster-empty">暂无部队</p>'}</div>${newAction?`<button type="button" class="unit-card-add" data-action="${newAction}" ${canAdd?'':'disabled'}>＋ 新增部队</button>`:''}</section>`;
}

export function unitManagementMarkup(units,{editAction,disbandAction,newAction,canAdd=true,detailAction='campaign-person-detail',unitDetailAction='campaign-unit-detail',terrain='land',workbench={},editorHtml=null,editorId=null,...musterOptions}={}){
 if(editorHtml===null)return unitMusterMarkup(units,{...musterOptions,detailAction:unitDetailAction,editAction,disbandAction,newAction,canAdd});
 const selected=units.find(u=>u.id===editorId);
 const portrait=u=>`<span class="workbench-portrait" data-art-portrait="${esc(u.id)}"><span>${esc(u.name.slice(-1))}</span></span>`;
 return `<section class="unit-workbench"><aside class="unit-workbench-list" aria-label="编制部队列表"><h3>部队 <small>${units.length} 队</small></h3>${units.map(u=>`<article class="unit-workbench-card ${selected?.id===u.id?'selected':''}"><button class="unit-card-select" data-action="${unitDetailAction}" data-id="${u.id}" data-officer="${u.id}" aria-pressed="${selected?.id===u.id}">${portrait(u)}<span><b>${esc(u.name)}部队</b><small class="unit-facts">${troopFace(u)}<span>${u.troops.toLocaleString()} 人</span></small></span></button><div class="unit-card-actions"><button data-action="${editAction}" data-id="${u.id}">修改</button>${disbandAction?`<button data-action="${disbandAction}" data-id="${u.id}">解散</button>`:''}</div></article>`).join('')}${newAction?`<button class="unit-card-add" data-action="${newAction}" ${canAdd?'':'disabled'}>新增</button>`:''}</aside><div class="unit-workbench-detail">${editorHtml}</div></section>`;
}
