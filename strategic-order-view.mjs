import {listDetail,listDetailTable} from './ui-detail-table.mjs';
import {domesticWaitingStatus} from './domestic-staffing.mjs';
import {remainingDaysText} from './number-rules.mjs';
import {campaignDate} from './national-scenarios.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {playerFaction} from './player-faction.mjs';
import {assignmentFor} from './domestic.mjs';
import {canPlayerCancelOrder,currentDomesticWork,strategicOrderLabel} from './strategic-orders.mjs';
import {scoutJourney,scoutRoute} from './scouting-state.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function interruptionMarkup(s,{command,work,replacing,duties=[]}){
 const trip=command.kind==='scout'?scoutJourney(s,command.cityId,command.route||scoutRoute(s,command.cityId,command.target)):null;
 const released=duties.flatMap(d=>d.titles.map(title=>[d.name,title]));
 const costs=work.reduce((sum,w)=>sum+w.cost,0);
 const affected=work.map(w=>[w.name,w.title,w.target||'—',remainingDaysText(w.remaining)+' 天',w.cost+' 金',w.paused?'暂停':'办理中']);
 const orders=replacing.map(q=>[strategicOrderLabel(s,q),q.officerIds?.length??'—']);
 return `<p>新命令：<b>${esc(strategicOrderLabel(s,command))}</b></p>
  ${trip?`<p>预计用时 ${trip.days} 天 · 费用 ${trip.gold} 金</p>`:''}
  ${released.length?`<div class="personnel-table-wrap">${listDetailTable({columns:['姓名','将解除的职务'],rows:released})}</div>`:''}
  ${work.length?`<div class="work-conflicts"><p>在办事务　已付 ${costs} 金　${listDetail('在办事务',['姓名','事务','目标','剩余','已付','状态'],affected,'项','明细')}</p>
   ${affected.map(([name,title,,remaining])=>`<p>${esc(name)}　${esc(title)}　剩余 ${esc(remaining)}</p>`).join('')}</div>`:''}
  ${orders.length?`<p>替换已有后续命令　${listDetail('将替换的命令',['命令','人数'],orders,'项','明细')}</p>${orders.map(([label])=>`<p>${esc(label)}</p>`).join('')}`:''}
  <p class="strategy-muted">立即执行会中止当前事务；外出人员须先返城。</p>`;
}
export function pendingOrdersMarkup(s){
 const orders=s.campaign.domestic.orders.filter(q=>q.faction===playerFaction(s));if(!orders.length)return '';
 return `<section class="strategy-ledger pending-orders"><h3>待执行命令 · ${orders.length}</h3>${orders.map(q=>{
  const cancel=canPlayerCancelOrder(s,q)?`<button class="button secondary" data-action="campaign-cancel-order" data-order="${q.id}">取消命令</button>`:'';
  const waits=q.waits.map(w=>{
   const work=currentDomesticWork(s,w.officerId);
   return work&&work.actionId===w.actionId?[work.name,work.title,remainingDaysText(work.remaining)+' 天',work.paused?'暂停':'办理中']:[OFFICER_BY_ID[w.officerId]?.name,'—','—','待同行'];
  });
  return `<article><div><b>${esc(strategicOrderLabel(s,q))}</b><small>${esc(s.cities.find(c=>c.id===q.cityId)?.name)} · ${campaignDate(s,{day:q.requestedDay})}</small><p>等待人员 ${listDetail('等待人员',['姓名','事务','剩余','状态'],waits,'人')}</p></div>${cancel}</article>`;
 }).join('')}</section>`;
}
export function officerWorkMarkup(s,id){
 const work=currentDomesticWork(s,id),order=s.campaign.domestic.orders.find(q=>q.officerIds.includes(id)),history=s.campaign.domestic.workHistory[id]||[];
 return `<section class="officer-work"><h3>内政事务</h3><p>${work?`${esc(work.title)}${work.target?' · '+esc(work.target):''} · 剩余 ${remainingDaysText(work.remaining)} 天${work.paused?' · 暂停中':''} · 已付 ${work.cost} 金`:assignmentFor(s,id)?domesticWaitingStatus(assignmentFor(s,id).waiting):'无'}</p>${order?`<p class="queued-duty">完成后：${esc(strategicOrderLabel(s,order))}</p>`:''}<details><summary>事务记录 · 最近 ${history.length} 项</summary>${history.map(x=>`<p><small>${campaignDate(s,{day:x.startedDay})}～${campaignDate(s,{day:x.endedDay})} · ${({completed:'完成',failed:'未达预期',interrupted:'中止'})[x.status]}</small><br>${esc(x.text)}</p>`).join('')||'<p>暂无已结束事务。</p>'}</details></section>`;
}
