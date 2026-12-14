import {rosterSummary} from './roster-view.mjs';
import {campaignDate} from './national-scenarios.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {playerFaction} from './player-faction.mjs';
import {assignmentFor} from './domestic.mjs';
import {currentDomesticWork,strategicOrderLabel} from './strategic-orders.mjs';
import {scoutJourney,scoutRoute} from './scouting-state.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function interruptionMarkup(s,{command,work,replacing,duties=[]}){
 const trip=command.kind==='scout'?scoutJourney(s,command.cityId,command.route||scoutRoute(s,command.cityId,command.target)):null;
 return `<p>新命令：<b>${esc(strategicOrderLabel(s,command))}</b></p>${trip?`<p>预计用时 ${trip.days} 天 · 费用 ${trip.gold} 金</p>`:''}${duties.length?`<div class="roster-group order-changes"><b>将解除职务</b>${rosterSummary(duties.map(d=>d.name+'（'+d.titles.join('、')+'）'))}</div>`:''}<div class="work-conflicts">${work.map(w=>`<article><b>${esc(w.name)}</b><span>${esc(w.title)}${w.target?' · '+esc(w.target):''}</span><small>剩余 ${Number(w.remaining.toFixed(2))} 天${w.paused?' · 已暂停':''} · 已付 ${w.cost} 金</small></article>`).join('')}</div>${replacing.length?`<div class="roster-group order-changes"><b>将替换的命令</b>${rosterSummary(replacing.map(q=>strategicOrderLabel(s,q)),'条')}</div>`:''}<p class="strategy-muted">立即执行将中止当前事务。外出人员须先返城。</p>`;
}
export function pendingOrdersMarkup(s){
 const orders=s.campaign.domestic.orders.filter(q=>q.faction===playerFaction(s));if(!orders.length)return '';
 return `<section class="strategy-ledger pending-orders"><h3>待执行命令 · ${orders.length}</h3>${orders.map(q=>`<article><div><b>${esc(strategicOrderLabel(s,q))}</b><small>${esc(s.cities.find(c=>c.id===q.cityId)?.name)} · ${campaignDate(s,{day:q.requestedDay})}</small><div class="roster-group">${rosterSummary(q.waits.map(w=>{const work=currentDomesticWork(s,w.officerId);return work&&work.actionId===w.actionId?`${work.name}：${work.title}，剩余 ${Number(work.remaining.toFixed(2))} 天${work.paused?'（暂停）':''}`:(OFFICER_BY_ID[w.officerId]?.name||'—')+'：待同行';}),'人',2)}</div></div>${s.campaign.phase==='planning'&&!s.finished?`<button class="button secondary" data-action="campaign-cancel-order" data-order="${q.id}">取消命令</button>`:''}</article>`).join('')}</section>`;
}
export function officerWorkMarkup(s,id){
 const work=currentDomesticWork(s,id),order=s.campaign.domestic.orders.find(q=>q.officerIds.includes(id)),history=s.campaign.domestic.workHistory[id]||[];
 return `<section class="officer-work"><h3>内政事务</h3><p>${work?`${esc(work.title)}${work.target?' · '+esc(work.target):''} · 剩余 ${Number(work.remaining.toFixed(2))} 天${work.paused?' · 暂停中':''} · 已付 ${work.cost} 金`:esc(assignmentFor(s,id)?.waiting||'暂无事务')}</p>${order?`<p class="queued-duty">完成后：${esc(strategicOrderLabel(s,order))}</p>`:''}<details><summary>事务记录 · 最近 ${history.length} 项</summary>${history.map(x=>`<p><small>${campaignDate(s,{day:x.startedDay})}～${campaignDate(s,{day:x.endedDay})} · ${({completed:'完成',failed:'未达预期',interrupted:'中止'})[x.status]}</small><br>${esc(x.text)}</p>`).join('')||'<p>暂无已结束事务。</p>'}</details></section>`;
}
