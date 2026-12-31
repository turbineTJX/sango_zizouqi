import {officerFace} from './page-visuals.mjs';
import {icon} from './ui-icons.mjs';
import {columnHeaders} from './column-help.mjs';
import {TREASURE_SLOTS,equippedTreasureIds,treasureSlot,treasureInSlot} from './treasure-equipment.mjs';
import {assignmentPickerMarkup} from './assignment-picker.mjs';
import {treatiseNote,TREASURE_DESIGNS,WEAPON_ATTRIBUTES,treasureDesign} from './data/design/treasures.mjs';
import {treasureClass} from './data/design/treasure-origins.mjs';
import {bondCores} from './officer-catalog.mjs';
import {BOND_DESIGNS} from './data/design/bonds.mjs';
import {TREASURE_EFFECTS} from './treasure-catalog.mjs';
import {statusDescription} from './status-display.mjs';
import {treasureBondPreview,treasureOfficerRows,treasureRecipient,treasureLocation,treasureDistributionError,grantTreasure} from './treasures.mjs';
import {playerFaction} from './player-faction.mjs';
import {mapNode} from './road-network.mjs';
import {boostingTreasure} from './treasure-battle.mjs';
import {treasureImageMarkup} from './treasure-art.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function treasureEffectRows(d){
 if(d.kind==='attribute')return [['装备效果',WEAPON_ATTRIBUTES[d.attribute]+'提高'+d.percent+'%']];
 if(d.kind==='bond'){
  const name=BOND_DESIGNS[d.bondId].name;
  return [['羁绊',name+' +'+d.bonus],['佩戴','可新增羁绊，原有点数照加'],
   ['同人同项','宝物只取最高点数'],['在场合计','满2点即激活，单将也可'],...(bondCores[d.bondId]?[['满档核心',bondCores[d.bondId]]]:[])];
 }
 if(d.kind==='gear')return [['装备效果',TREASURE_EFFECTS[d.effect]],...({
  march:[['移速','增加25个百分点'],['移动上限','每次 1 格']],
  study:[['谋略威力与军纪','各提高10%']],
  aid:[['条件','现役≤80%且有伤兵'],['次数','每场一次'],['救治','初始兵力6%，最多600人']],
 })[d.effect]];
 const rows=[['入场效果',TREASURE_EFFECTS[d.status]],['触发','每场首次上阵']];
 const amount=(fraction,cap,unit='')=>'初始兵力的'+Math.round(fraction*100)+'%，最多'+cap+unit;
 switch(d.status){
  case 'shield':return [...rows,['护盾值',amount(d.fraction,d.cap)]];
  case 'ward':return [...rows,['直接减伤','20%']];
  case 'rapidAdvance':return [...rows,['移动力','+1'],['效果','无视普通拦截']];
  default:return [...rows,['效果','免疫新控制']];
 }
}
function treasureButton(id,context){
 const d=treasureDesign(id,context),rows=treasureEffectRows(d).map(([label,value])=>[label,'',value]);
 const note=treatiseNote(id,d);
 if(note)rows.splice(1,0,['取意','',note]);
 if(d.name===TREASURE_DESIGNS[id].name&&treasureClass(id)!=='未发现')rows.unshift(['类别','',treasureClass(id)]);
 const details={title:d.name,treasureId:id,groups:[{name:'效果',rows}]};
 return '<button class="unit-trait-name treasure-name" data-action="text-details" data-details="'+esc(JSON.stringify(details))+'">'+treasureImageMarkup(id,context)+'<span>'+esc(d.name)+' ↗'+(d.kind==='bond'?'<small>'+BOND_DESIGNS[d.bondId].name+' +'+d.bonus+'</small>':'')+'</span></button>';
}
export function treasureUnitMarkup(u,{manage=false}={}){
 function inactive(id,d){
  if(d.kind!=='bond'||boostingTreasure(u,d.bondId)===id)return '';
  return '<small class="muted">同项只取最高</small>';
 }
 return '<section class="unit-treasure"><h4>宝物</h4><div class="treasure-slots">'+Object.entries(TREASURE_SLOTS).map(([slot,label])=>{const id=treasureInSlot(u,slot),d=treasureDesign(id,u);return '<article data-treasure-slot="'+slot+'"><h5>'+label+'</h5>'+(d?treasureButton(id,u)+inactive(id,d):'<span class="muted">未装备</span>')+'</article>';}).join('')+'</div>'+(manage?'<button type="button" class="button secondary" data-action="treasure-open" data-officer="'+esc(u.id)+'">授予与国库</button>':'')+'</section>';
}
const states={person:'已授予',treasury:'国库保管',captive:'随俘封存'};
export function treasuresMarkup(s,p={}){
 const faction=playerFaction(s),planning=s.campaign.phase==='planning'&&!s.finished,owned=(s.campaign.treasures?.items||[]).filter(t=>treasureLocation(s,t).faction===faction&&states[t.state]);
 const items=owned.filter(t=>(!p.category||p.category==='all'||treasureSlot(t.id)===p.category)&&(!p.officerId||t.holderId===p.officerId||t.state==='treasury')&&(!p.filter||p.filter==='all'||p.filter==='available'&&!treasureDistributionError(s,t.id)||p.filter==='locked'&&t.state==='person'&&!!treasureDistributionError(s,t.id)||p.filter===t.state));
 const selected=owned.find(t=>t.id===p.id),at=selected&&treasureLocation(s,selected),recipients=treasureOfficerRows(s).filter(o=>treasureRecipient(s,o.unit.id,faction));
 const to=recipients.find(o=>o.unit.id===p.recipientId),previousId=to&&selected&&treasureInSlot(to.unit,treasureSlot(selected.id)),previous=previousId!==selected?.id&&treasureDesign(previousId,s),error=selected&&to?grantTreasure(s,selected.id,to.unit.id,{replace:true,checkOnly:true}):null;
 if(selected){
  const picker=assignmentPickerMarkup(s,{kind:'treasure-officer',treasureId:selected.id,selected:p.recipientId,query:p.query,sort:p.sort,order:p.order});
  const preview=to&&treasureBondPreview(s,selected.id,to.unit);
  const list=items.map(t=>{
   const locked=treasureDistributionError(s,t.id),owner=treasureLocation(s,t).officer?.unit.name;
   return `<button type="button" data-action="treasure-select" data-item-text="${esc(itemText(t.id,treasureDesign(t.id,s))+' '+(owner||states[t.state]))}" data-id="${esc(t.id)}" aria-pressed="${t.id===selected.id}" ${!planning||locked?'disabled':'title="点按换选，拖给武将可预览授予"'}>
    ${treasureImageMarkup(t.id,s)}<span>${esc(treasureDesign(t.id,s).name)}<small>${esc(locked&&t.state==='person'?'随军锁定':owner||states[t.state])}</small></span>
   </button>`;
  }).join('');
  const source=selected.state==='treasury'?'势力国库':at.officer?.unit.name;
  return `<div class="treasure-panel distributing">
   <div class="treasure-choices" aria-label="当前筛选的宝物">${itemSearch('名称、效果、持有人',p.itemQuery)}${list}</div>
   <section class="treasure-grant" aria-label="授予宝物">
    <header>${treasureButton(selected.id,s)}<span>${at.officer&&selected.state!=='treasury'?officerFace(at.officer.unit.id,source,true):esc(source)} → <b id="treasure-recipient" data-selected="${esc(to?.unit.id)}">${to?officerFace(to.unit.id,to.unit.name,true):'选择武将'}</b></span></header>
    ${picker.body}
    <footer><div role="status">${preview?`<span>${esc(preview.text)} · 个人羁绊合计 ${preview.before} → ${preview.after} 点</span>`:''}
     ${previous?`<strong class="treasure-replacement">将替换 ${esc(previous.name)}，原宝物归还国库。</strong>`:''}${esc(error)}</div>
     <button class="button secondary" data-action="treasure-cancel">取消</button>
     <button class="button primary" data-action="treasure-confirm" ${!planning||!to||error?'disabled':''}>${previous?'确认替换':'确认授予'}</button>
    </footer>
   </section>
  </div>`;
 }
 const table='<div class="treasure-table-scroll"><table class="treasure-table"><thead><tr>'+columnHeaders([
  ['宝物','点宝物名称可查看装备效果和触发条件，再决定授予哪位武将。'],
  ['类别','武器、坐骑和其他宝物各可佩戴一件。同类换装后，原物归还势力国库。'],
  ['保管','查看当前持有人和位置。国库中的宝物由势力统一保管，可跨城授予。'],
  ['状态','区分国库保管、已授予和随俘封存。随军锁定期间不能转授或收回。'],
  ['操作','授予时先选择接收人并核对替换结果。收回国库会解除当前装备。']
 ])+'</tr></thead><tbody>'+items.map(t=>{const a=treasureLocation(s,t),locked=treasureDistributionError(s,t.id);return '<tr data-item-text="'+esc(itemText(t.id,treasureDesign(t.id,s))+' '+(a.officer?.unit.name||states[t.state]))+'"><td>'+treasureButton(t.id,s)+'</td><td>'+TREASURE_SLOTS[treasureSlot(t.id)]+'</td><td>'+(t.state==='treasury'?'势力国库':a.officer?officerFace(a.officer.unit.id,a.officer.unit.name,true):'封存')+(t.state!=='treasury'?'<small>'+esc(mapNode(s,a.cityId)?.name||'沿路移动')+'</small>':'')+'</td><td>'+esc(locked&&t.state==='person'?'随军锁定':states[t.state])+'</td><td><div class="treasure-actions"><button data-action="treasure-select" data-id="'+t.id+'" '+(!planning||locked?'disabled':'')+'>授予</button>'+(t.state==='person'?'<button data-action="treasure-store" data-id="'+t.id+'" '+(!planning||locked?'disabled':'')+'>收回国库</button>':'')+'</div></td></tr>';}).join('')+'</tbody></table></div>';
 return '<div class="treasure-panel">'+itemSearch('名称、效果、持有人',p.itemQuery)+'<label>类别 <select data-treasure-category>'+Object.entries({all:'全部',...TREASURE_SLOTS}).map(([id,name])=>'<option value="'+id+'" '+((p.category||'all')===id?'selected':'')+'>'+name+'</option>').join('')+'</select></label><label>筛选 <select data-treasure-filter>'+Object.entries({all:'全部',treasury:'国库',person:'已授予',available:'可分配',locked:'随军锁定',captive:'随俘封存'}).map(([id,name])=>'<option value="'+id+'" '+((p.filter||'all')===id?'selected':'')+'>'+name+'</option>').join('')+'</select></label>'+(p.officerId?'<button class="text-button" data-action="treasure-open">查看全势力宝物</button>':'')+(items.length?table:'<p>当前没有可查看的宝物。</p>')+'</div>';
}

function itemText(id,d){
 return [d.name,treasureClass(id),...treasureEffectRows(d).flat()].join(' ');
}
function itemSearch(placeholder,query=''){
 return `<label class="item-search"><input type="search" data-item-query placeholder="${placeholder}" aria-label="查找宝物，${placeholder}" value="${esc(query)}"><output aria-live="polite"></output></label>`;
}
export function filterItems(input){
 const scope=input.closest('.kit-browser,.treasure-choices,.treasure-panel'),q=input.value.trim().toLowerCase();
 let count=0;
 for(const item of scope.querySelectorAll('[data-item-text]')){
  item.hidden=!item.dataset.itemText.toLowerCase().includes(q);
  if(!item.hidden)count++;
 }
 input.nextElementSibling.textContent=count?count+' 件':'无匹配';
 const list=scope.querySelector('.kit-grid,.treasure-table-scroll')||scope;
 list.scrollTop=0;
}
export function treasureOptions(u,catalog=TREASURE_DESIGNS){
 const context={treasureDesigns:catalog};
 return `<div class="kit-loadout" data-kit-unit="${esc(u.id)}">
  <b>${officerFace(u.id,u.name,true)}</b>
  ${Object.entries(TREASURE_SLOTS).map(([slot,label])=>{
   const current=treasureInSlot(u,slot),name=current?catalog[current].name:'未装备';
   const image=current?treasureImageMarkup(current,context):icon(({weapon:'sword',mount:'horse',other:'treasure'})[slot]);
   return `<button type="button" data-action="kit-open" data-treasure-slot="${slot}" aria-expanded="false" aria-label="${esc(u.name)}，${label}，${esc(name)}">${image}<span>${current?esc(name):label+' · 未装备'}</span></button>`;
  }).join('')}</div>`;
}
export function kitBrowser(u,slot,catalog=TREASURE_DESIGNS){
 const current=treasureInSlot(u,slot),context={treasureDesigns:catalog};
 const choices=Object.entries(catalog).filter(([id])=>treasureSlot(id)===slot).map(([id,d])=>{
  const effect=treasureEffectRows(d)[0][1];
  return `<button type="button" data-action="kit-equip" data-id="${esc(id)}" data-item-text="${esc(itemText(id,d))}" aria-pressed="${id===current}">
   ${treasureImageMarkup(id,context)}<span>${esc(d.name)}<small>${esc(effect)}</small></span>${id===current?icon('check'):''}</button>`;
 }).join('');
 return `<section class="kit-browser" data-slot="${slot}" aria-label="选择${TREASURE_SLOTS[slot]}">
  <header><b>${TREASURE_SLOTS[slot]}</b>${itemSearch('宝物名、类别、效果')}
   ${current?`<span>${esc(catalog[current].name)} · ${esc(treasureEffectRows(catalog[current])[0][1])}</span>`:''}
   ${current?'<button type="button" data-action="kit-equip" data-id="">卸下</button>':''}
   <button type="button" data-action="kit-close" aria-label="收起宝物">${icon('close')}</button>
  </header><div class="kit-grid">${choices}</div></section>`;
}
