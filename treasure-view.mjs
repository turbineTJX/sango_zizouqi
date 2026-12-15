import {TREASURE_SLOTS,equippedTreasureIds,treasureSlot,treasureInSlot} from './treasure-equipment.mjs';
import {assignmentField} from './assignment-picker.mjs';
import {TREASURE_DESIGNS,TREASURE_RULES,WEAPON_ATTRIBUTES,treasureDesign} from './data/design/treasures.mjs';
import {BOND_DESIGNS} from './data/design/bonds.mjs';
import {TREASURE_EFFECTS} from './treasure-catalog.mjs';
import {statusDescription} from './status-display.mjs';
import {treasureOfficerRows,treasureRecipient,treasureLocation,treasureDistributionError,grantTreasure} from './treasures.mjs';
import {playerFaction} from './player-faction.mjs';
import {mapNode} from './road-network.mjs';
import {bondLevels} from './bonds.mjs';
import {treasureBondBonuses} from './treasure-battle.mjs';
import {treasureImageMarkup} from './treasure-art.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function treasureEffectRows(d){
 if(d.kind==='attribute')return [['装备效果',WEAPON_ATTRIBUTES[d.attribute]+'提高'+d.percent+'%']];
 if(d.kind==='bond'){
  const name=BOND_DESIGNS[d.bondId].name,{bondCap,totalBondCap,minimumHolders}=TREASURE_RULES;
  return [['羁绊',name+' +'+d.bonus],['条件','已获得'+name],['单项上限',bondCap+' 点'],['个人总上限',totalBondCap+' 点'],
   ['二档在场人数','至少 '+minimumHolders[1]+' 人'],['三档在场人数','至少 '+minimumHolders[2]+' 人']];
 }
 const rows=[['入场效果',TREASURE_EFFECTS[d.status]],['触发','每场首次上阵']];
 const amount=(fraction,cap,unit='')=>'初始兵力的'+Math.round(fraction*100)+'%，最多'+cap+unit;
 switch(d.status){
  case 'shield':return [...rows,['护盾值',amount(d.fraction,d.cap)]];
  case 'regrowth':return [...rows,['单次救治',amount(d.fraction,d.cap,'人')],['累计救治',amount(d.totalFraction,d.totalCap,'人')]];
  case 'haste':return [...rows,['移速','增加25个百分点'],['移动上限','每次 1 格']];
  case 'phase':return [...rows,['效果','无视敌军拦截'],['仍受限制','占位、水陆、定身'],['被俘风险','仍可被俘']];
  case 'resolve':return [...rows,['效果','免疫七种控制'],['已有异常','不解除']];
  case 'bulwark':return [...rows,['防御','+30%'],['军纪','+20%'],['移动力','减半']];
  default:return [...rows,['效果',statusDescription(d.status)]];
 }
}
function treasureButton(id,context){
 const d=treasureDesign(id,context),rows=treasureEffectRows(d).map(([label,value])=>[label,'',value]);
 const details={title:d.name,treasureId:id,groups:[{name:'效果',rows}]};
 return '<button class="unit-trait-name treasure-name" data-action="text-details" data-details="'+esc(JSON.stringify(details))+'">'+treasureImageMarkup(id,context)+'<span>'+esc(d.name)+' ↗</span></button>';
}
export function treasureUnitMarkup(u,{manage=false}={}){
 const bonuses=treasureBondBonuses(u,bondLevels(u));return '<section class="unit-treasure"><h4>宝物</h4><div class="treasure-slots">'+Object.entries(TREASURE_SLOTS).map(([slot,label])=>{const id=treasureInSlot(u,slot),d=treasureDesign(id,u);return '<article data-treasure-slot="'+slot+'"><h5>'+label+'</h5>'+(d?treasureButton(id,u)+(d.kind==='bond'&&!bonuses.some(b=>b.id===d.bondId)?'<small class="muted">未生效</small>':''):'<span class="muted">未装备</span>')+'</article>';}).join('')+'</div>'+(manage?'<button type="button" class="button secondary" data-action="treasure-open" data-officer="'+esc(u.id)+'">授予与国库</button>':'')+'</section>';
}
const states={person:'已授予',treasury:'国库保管',captive:'随俘封存'};
export function treasuresMarkup(s,p={}){
 const faction=playerFaction(s),planning=s.campaign.phase==='planning'&&!s.finished,owned=(s.campaign.treasures?.items||[]).filter(t=>treasureLocation(s,t).faction===faction&&states[t.state]);
 const items=owned.filter(t=>(!p.category||p.category==='all'||treasureSlot(t.id)===p.category)&&(!p.officerId||t.holderId===p.officerId||t.state==='treasury')&&(!p.filter||p.filter==='all'||p.filter==='available'&&!treasureDistributionError(s,t.id)||p.filter==='locked'&&t.state==='person'&&!!treasureDistributionError(s,t.id)||p.filter===t.state));
 const selected=owned.find(t=>t.id===p.id),at=selected&&treasureLocation(s,selected),recipients=treasureOfficerRows(s).filter(o=>treasureRecipient(s,o.unit.id,faction));
 const to=recipients.find(o=>o.unit.id===p.recipientId),previousId=to&&selected&&treasureInSlot(to.unit,treasureSlot(selected.id)),previous=previousId!==selected?.id&&treasureDesign(previousId,s),error=selected&&to?grantTreasure(s,selected.id,to.unit.id,{replace:true,checkOnly:true}):null;
 const table='<div class="treasure-table-scroll"><table class="treasure-table"><thead><tr><th>宝物</th><th>类别</th><th>保管</th><th>状态</th><th>操作</th></tr></thead><tbody>'+items.map(t=>{const a=treasureLocation(s,t),locked=treasureDistributionError(s,t.id);return '<tr><td>'+treasureButton(t.id,s)+'</td><td>'+TREASURE_SLOTS[treasureSlot(t.id)]+'</td><td>'+esc(t.state==='treasury'?'势力国库':a.officer?.unit.name||'封存')+(t.state!=='treasury'?'<small>'+esc(mapNode(s,a.cityId)?.name||'沿路移动')+'</small>':'')+'</td><td>'+esc(locked&&t.state==='person'?'随军锁定':states[t.state])+'</td><td><div class="treasure-actions"><button data-action="treasure-select" data-id="'+t.id+'" '+(!planning||locked?'disabled':'')+'>授予</button>'+(t.state==='person'?'<button data-action="treasure-store" data-id="'+t.id+'" '+(!planning||locked?'disabled':'')+'>收回国库</button>':'')+'</div></td></tr>';}).join('')+'</tbody></table></div>';
 let form='';if(selected){
  form='<section class="treasure-grant"><h3>授予 '+esc(treasureDesign(selected.id,s).name)+'</h3><p>来源：'+esc(selected.state==='treasury'?'势力国库':at.officer?.unit.name)+'</p>'+assignmentField('treasure-recipient','接收武将',to?.unit.name,{kind:'treasure-officer',selection:to?.unit.id,disabled:!planning});
  if(previous)form+='<p class="treasure-replacement" role="status">将替换 '+esc(previous.name)+'，原宝物归还国库。</p>';
  form+=(error?'<p role="status">'+esc(error)+'</p>':'')+'<button class="button primary" data-action="treasure-confirm" '+(!planning||!to||error?'disabled':'')+'>'+(previous?'确认替换':'确认授予')+'</button> <button class="button secondary" data-action="treasure-cancel">取消</button></section>';
 }
 return '<div class="treasure-panel"><label>类别 <select data-treasure-category>'+Object.entries({all:'全部',...TREASURE_SLOTS}).map(([id,name])=>'<option value="'+id+'" '+((p.category||'all')===id?'selected':'')+'>'+name+'</option>').join('')+'</select></label><label>筛选 <select data-treasure-filter>'+Object.entries({all:'全部',treasury:'国库',person:'已授予',available:'可分配',locked:'随军锁定',captive:'随俘封存'}).map(([id,name])=>'<option value="'+id+'" '+((p.filter||'all')===id?'selected':'')+'>'+name+'</option>').join('')+'</select></label>'+(p.officerId?'<button class="text-button" data-action="treasure-open">查看全势力宝物</button>':'')+form+(items.length?table:'<p>当前没有可查看的宝物。</p>')+'</div>';
}
export function treasureOptions(u,attribute,catalog=TREASURE_DESIGNS){return Object.entries(TREASURE_SLOTS).map(([slot,label])=>'<label>'+label+'<select '+attribute+'="'+u.id+'" data-treasure-slot="'+slot+'" aria-label="'+esc(u.name)+label+'宝物"><option value="">无</option>'+Object.entries(catalog).filter(([id])=>treasureSlot(id)===slot).map(([id,t])=>'<option value="'+id+'" '+(treasureInSlot(u,slot)===id?'selected':'')+'>'+esc(t.name)+'</option>').join('')+'</select></label>').join('');}
