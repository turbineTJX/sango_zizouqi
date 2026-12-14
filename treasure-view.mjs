import {TREASURE_SLOTS,equippedTreasureIds,treasureSlot,treasureInSlot} from './treasure-equipment.mjs';
import {assignmentField} from './assignment-picker.mjs';
import {TREASURE_DESIGNS,treasureDesign} from './data/design/treasures.mjs';
import {treasureOfficerRows,treasureRecipient,treasureLocation,treasureDistributionError,grantTreasure} from './treasures.mjs';
import {playerFaction} from './player-faction.mjs';
import {mapNode} from './road-network.mjs';
import {bondLevels} from './bonds.mjs';
import {treasureBondBonuses} from './treasure-battle.mjs';
import {treasureImageMarkup} from './treasure-art.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const treasureButton=(id,context)=>{const d=treasureDesign(id,context);return '<button class="unit-trait-name treasure-name" data-action="text-details" data-details="'+esc(JSON.stringify({title:d.name+' · 宝物',treasureId:id,groups:[{name:'效果与使用',rows:[['作用','',d.description],['装备','',d.kind==='bond'?'须已拥有对应羁绊。宝物增加点数，不增加在场人数。':'后备与援军上场后才生效。'],['授予','', '武器、坐骑、其它各可持有并装备一件，同时生效；同类替换须确认，原宝物归还国库。出征期间不能换装。']]}]}))+'">'+treasureImageMarkup(id,context)+'<span>'+esc(d.name)+' ↗</span></button>';};
export function treasureUnitMarkup(u,{manage=false}={}){
 const bonuses=treasureBondBonuses(u,bondLevels(u));return '<section class="unit-treasure"><h4>宝物</h4><div class="treasure-slots">'+Object.entries(TREASURE_SLOTS).map(([slot,label])=>{const id=treasureInSlot(u,slot),d=treasureDesign(id,u);return '<article data-treasure-slot="'+slot+'"><h5>'+label+'</h5>'+(d?treasureButton(id,u)+(d.kind==='bond'&&!bonuses.some(b=>b.id===d.bondId)?'<small class="muted">未生效</small>':''):'<span class="muted">未装备</span>')+'</article>';}).join('')+'</div>'+(manage?'<button type="button" class="button secondary" data-action="treasure-open" data-officer="'+esc(u.id)+'">授予与国库</button>':'')+'</section>';
}
const states={person:'已授予',treasury:'国库保管',captive:'随俘封存'};
export function treasuresMarkup(s,p={}){
 const faction=playerFaction(s),planning=s.campaign.phase==='planning'&&!s.finished,owned=(s.campaign.treasures?.items||[]).filter(t=>treasureLocation(s,t).faction===faction&&states[t.state]);
 const items=owned.filter(t=>(!p.category||p.category==='all'||treasureSlot(t.id)===p.category)&&(!p.officerId||t.holderId===p.officerId||t.state==='treasury')&&(!p.filter||p.filter==='all'||p.filter==='available'&&!treasureDistributionError(s,t.id)||p.filter==='locked'&&t.state==='person'&&!!treasureDistributionError(s,t.id)||p.filter===t.state));
 const selected=owned.find(t=>t.id===p.id),at=selected&&treasureLocation(s,selected),recipients=treasureOfficerRows(s).filter(o=>treasureRecipient(s,o.unit.id,faction));
 const to=recipients.find(o=>o.unit.id===p.recipientId),previousId=to&&selected&&treasureInSlot(to.unit,treasureSlot(selected.id)),previous=previousId!==selected?.id&&treasureDesign(previousId,s),error=selected&&to?grantTreasure(s,selected.id,to.unit.id,{replace:true,checkOnly:true}):null;
 const table='<div class="treasure-table-scroll"><table class="treasure-table"><thead><tr><th>宝物</th><th>类别</th><th>保管</th><th>状态</th><th>操作</th></tr></thead><tbody>'+items.map(t=>{const a=treasureLocation(s,t),locked=treasureDistributionError(s,t.id);return '<tr><td>'+treasureButton(t.id,s)+'</td><td>'+TREASURE_SLOTS[treasureSlot(t.id)]+'</td><td>'+esc(t.state==='treasury'?'势力国库':a.officer?.unit.name||'封存')+(t.state!=='treasury'?'<small>'+esc(mapNode(s,a.cityId)?.name||'沿路移动')+'</small>':'')+'</td><td>'+esc(locked&&t.state==='person'?'随军锁定':states[t.state])+(locked?'<small>'+esc(locked)+'</small>':'')+'</td><td><div class="treasure-actions"><button data-action="treasure-select" data-id="'+t.id+'" '+(!planning||locked?'disabled':'')+'>授予</button>'+(t.state==='person'?'<button data-action="treasure-store" data-id="'+t.id+'" '+(!planning||locked?'disabled':'')+'>收回国库</button>':'')+'</div></td></tr>';}).join('')+'</tbody></table></div>';
 let form='';if(selected){
  form='<section class="treasure-grant"><h3>授予 '+esc(treasureDesign(selected.id,s).name)+'</h3><p>来源：'+esc(selected.state==='treasury'?'势力国库':at.officer?.unit.name)+'</p>'+assignmentField('treasure-recipient','接收武将',to?.unit.name,{kind:'treasure-officer',selection:to?.unit.id,disabled:!planning});
  if(previous)form+='<p class="treasure-replacement" role="status">将替换 '+esc(previous.name)+'，原宝物归还国库。</p>';
  form+=(error?'<p role="status">'+esc(error)+'</p>':'')+'<button class="button primary" data-action="treasure-confirm" '+(!planning||!to||error?'disabled':'')+'>'+(previous?'确认替换':'确认授予')+'</button> <button class="button secondary" data-action="treasure-cancel">取消</button></section>';
 }
 return '<div class="treasure-panel"><label>类别 <select data-treasure-category>'+Object.entries({all:'全部',...TREASURE_SLOTS}).map(([id,name])=>'<option value="'+id+'" '+((p.category||'all')===id?'selected':'')+'>'+name+'</option>').join('')+'</select></label><label>筛选 <select data-treasure-filter>'+Object.entries({all:'全部',treasury:'国库',person:'已授予',available:'可分配',locked:'随军锁定',captive:'随俘封存'}).map(([id,name])=>'<option value="'+id+'" '+((p.filter||'all')===id?'selected':'')+'>'+name+'</option>').join('')+'</select></label>'+(p.officerId?'<button class="text-button" data-action="treasure-open">查看全势力宝物</button>':'')+form+(items.length?table:'<p>当前没有可查看的宝物。</p>')+'</div>';
}
export function treasureOptions(u,attribute,catalog=TREASURE_DESIGNS){return Object.entries(TREASURE_SLOTS).map(([slot,label])=>'<label>'+label+'<select '+attribute+'="'+u.id+'" data-treasure-slot="'+slot+'" aria-label="'+esc(u.name)+label+'宝物"><option value="">无</option>'+Object.entries(catalog).filter(([id])=>treasureSlot(id)===slot).map(([id,t])=>'<option value="'+id+'" '+(treasureInSlot(u,slot)===id?'selected':'')+'>'+esc(t.name)+'</option>').join('')+'</select></label>').join('');}
