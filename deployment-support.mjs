import {supportPositionPreview} from './tactics.mjs';
import {hexCellStyle,hexDistance} from './hex-grid.mjs';
import {deployBattleUnit} from './battle-deployment.mjs';
import {reserveDeploymentUnit} from './engine.mjs';
import {deploymentBehaviorFor} from './formation-behavior.mjs';
import {zocCells} from './engagement.mjs';
import {combatFamily} from './troop-equipment.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Preview the same placement or bench operation on detached unit records.
export function supportDeploymentView(b,draft){
 if(!draft||draft.battleId!==b.id||(draft.kind&&draft.kind!=='reserve'))return b;
 const view={...b,sides:b.sides.map(s=>({...s,units:s.units.map(u=>({...u}))}))};
 const error=draft.kind==='reserve'?reserveDeploymentUnit(view,draft.unitId,draft.toId):deployBattleUnit(view,draft.unitId,draft.x,draft.y);
 return error?b:view;
}
export function deploymentSupportModel(b,id,skillId=null,draft=null){
 const view=supportDeploymentView(b,draft),unit=view.sides[0].units.find(u=>u.id===id);
 if(!unit||unit.status!=='active')return null;
 const rows=supportPositionPreview(view,unit),row=rows.find(r=>r.skill.id===skillId)||rows[0];
 const incoming=[];
 if(!row)for(const source of view.sides[0].units){
  if(source===unit)continue;
  const support=supportPositionPreview(view,source);
  const preferred=support.some(r=>r.preferred.includes(unit));
  const current=support.some(r=>r.eligible.includes(unit));
  if(preferred||current)incoming.push({unit:source,preferred,current});
 }
 return {unit,rows,row,incoming,view,behavior:deploymentBehaviorFor(view,unit)};
}
export function deploymentSupportInfo(model){
 if(!model||model.rows.length<2)return '';
 const {unit,rows,row}=model;
 return `<div class="support-preview-skills">${rows.map(r=>`<button class="button secondary" data-action="support-preview-skill" data-support-unit="${esc(unit.id)}" data-skill="${esc(r.skill.id)}" aria-pressed="${r===row}">${esc(r.skill.name)}</button>`).join('')}</div>`;
}
export function deploymentSupportOverlay(model){
 if(!model)return '';
 const {unit,row,incoming,view,behavior}=model,marks=[];
 if(behavior){
  const ids=[behavior.guardId,behavior.screenId].filter(Boolean);
  for(const id of new Set(ids)){const t=view.sides[0].units.find(u=>u.id===id&&u.status==='active'&&u.hp>0);if(t)marks.push(`<span class="support-target-cell support-preferred formation-peer" data-formation-peer="${esc(id)}" style="${hexCellStyle(t.x,t.y)}"></span>`);}
  const side=combatFamily(unit)==='cavalry'?1:0;
  if(combatFamily(unit)==='cavalry'||combatFamily(unit)==='spear')for(const p of zocCells(view).filter(p=>p.strong[side]))marks.push(`<i class="support-range-cell formation-strong-cell" data-formation-strong="${side}" style="${hexCellStyle(p.x,p.y)}"></i>`);
 }
 if(row){
  for(let y=0;y<8;y++)for(let x=0;x<14;x++)if(hexDistance(unit,{x,y})<=row.skill.range)marks.push(`<i class="support-range-cell" style="${hexCellStyle(x,y)}"></i>`);
  for(const target of row.candidates){
   const preferred=row.preferred.includes(target),current=row.eligible.includes(target);
   marks.push(`<span class="support-target-cell${preferred?' support-preferred':''}${current?' support-current':''}" data-support-target="${esc(target.id)}" data-support-preferred="${preferred}" style="${hexCellStyle(target.x,target.y)}"></span>`);
  }
 }
 marks.push(`<span class="support-source-cell" data-support-source="${esc(unit.id)}" style="${hexCellStyle(unit.x,unit.y)}"></span>`);
 for(const {unit:source,preferred,current} of incoming)marks.push(`<span class="support-target-cell${preferred?' support-preferred':''}${current?' support-current':''}" data-support-provider="${esc(source.id)}" style="${hexCellStyle(source.x,source.y)}"></span>`);
 return marks.join('');
}
