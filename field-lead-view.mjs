import {leadOptions,leadWindow,leadEffectText,officerLead,supportsLeads} from './field-leads.mjs';
import {LEAD_RULES} from './data/design/field-leads.mjs';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function updateLeadButton(el,b){
 if(!supportsLeads(b)){el.hidden=true;return;}
 const {left,wait,history}=leadWindow(b);
 const candidates=b.sides[0].units.some(u=>!u.isDecoy&&u.hp>0&&u.status==='active'&&officerLead(u.id));
 el.hidden=!b.deploymentLocked||!!b.reinforcementCouncil||!!b.result||!!b.sides[0].retreat||(!history.length&&!candidates);
 if(el.hidden)return;
 const available=left&&!wait&&leadOptions(b).some(p=>!p.reason);
 const note=!left?'已用完':wait?wait+' 回合':available?'可用 '+left+' 次':'暂无战机';
 el.classList.toggle('can-lead',!!available);
 el.querySelector('small').textContent=note;
 el.title='点将 · '+note+'，点击暂停查看';
}
export const leadRange=d=>d.range===0?'本人':d.range+' 格内 · 至多 '+d.limit+' 队'+(d.enemy?'敌军':'友军');
export function leadPicker(b,selected,avatar){
 const {left,wait,history}=leadWindow(b);
 const plans=leadOptions(b),choice=plans.find(p=>p.actor.id===selected&&!p.reason);
 const report=history.map(rec=>{
  const u=b.sides[0].units.find(t=>t.id===rec.id);
  return '第 '+rec.tick+' 回合　'+esc(u.name)+' · '+officerLead(u.id).name;
 }).join('　／　');
 const status=!left?'本场已用完':wait?'还需 '+wait+' 回合':'还可点将 '+left+' 次';
 const cards=plans.map(p=>{
  const {actor,d,reason}=p;
  const targets=p.effects.map(e=>'<span>'+esc(e.t.name)+' '+leadEffectText(e)+'</span>').join('');
  return `<button type="button" class="lead-choice" data-action="select-lead" data-actor="${esc(actor.id)}" aria-pressed="${p===choice}" ${reason?'disabled':''}>
   <span class="lead-hero">${avatar(actor,true)}<span><b>${esc(actor.name)} · ${d.name}</b><small>${leadRange(d)}</small></span></span>
   <span class="lead-rule">${d.description}</span>
   <span class="lead-impact">${reason||targets+(p.gain?'<span>'+esc(actor.name)+' 战意 +'+p.gain+'</span>':'')}</span>
  </button>`;
 }).join('');
 const body=`<div class="lead-picker"><p>全军共 ${LEAD_RULES.limit} 次，每人限一次。第 ${LEAD_RULES.first} 回合起可用，间隔 ${LEAD_RULES.interval} 回合。点将不消耗军略，目标随站位变化。</p>
  ${report?'<p class="lead-used">'+report+'</p>':''}
  <div class="lead-list">${cards||'<p>暂无名将在场</p>'}</div></div>`;
 const footer=`<button class="button secondary" data-action="close">取消</button>
  <button class="button primary" data-action="confirm-lead" ${choice?'':'disabled'}>${choice?'命'+esc(choice.actor.name)+'领战':'选择名将'}</button>`;
 return {body,footer,status};
}
