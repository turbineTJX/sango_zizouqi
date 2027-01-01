import {metricLabel} from './visual-metrics.mjs';
import {officerItem} from './decision-items.mjs';
import {listDetail,listDetailTable} from './ui-detail-table.mjs';
import {DIRECTIONS} from './domestic-designs.mjs';
import {DIPLOMACY_DIRECTIONS} from './data/design/diplomacy-rules.mjs';
import {diplomaticAssignment} from './diplomacy-relations.mjs';
import {displacedAutomaticStaff} from './domestic-appointments.mjs';
import {mapNode} from './map-node-data.mjs';
import {missionOfficer} from './city-personnel.mjs';
import {domesticWaitingStatus} from './domestic-staffing.mjs';
import {remainingDaysText} from './number-rules.mjs';
import {campaignDate} from './national-scenarios.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {playerFaction} from './player-faction.mjs';
import {assignmentFor} from './domestic.mjs';
import {canPlayerCancelOrder,currentDomesticWork,strategicOrderLabel} from './strategic-orders.mjs';
import {scoutAssignment,scoutJourney,scoutRoute} from './scouting-state.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Preview from the original world. Expedition preparation can already have
// removed the governor, scout or envoy from the disposable formation preview.
export function orderRisks(s,{kind,cityId,officerIds,armyId,direction,target,route,reverse},{includeOrders=true}={}){
 const army=armyId&&s.armies.find(a=>a.id===armyId&&a.faction===playerFaction(s));
 const ids=officerIds??army?.units.map(u=>u.id)??[],rows=[];
 const c=mapNode(s,cityId||army?.location);
 const add=(id,what,verb='卸任')=>rows.push([OFFICER_BY_ID[id]?.name||'武将',what,verb]);
 if(kind==='march'&&army){
  if(army.target&&(army.target!==target||reverse||route&&route.join('/')!==army.route.slice(army.travel?1:0).join('/')))
   rows.push([army.name,'前往'+mapNode(s,army.target)?.name+'的军令','替换']);
  if(!army.travel&&army.location===target)return rows;
 }
 if(kind==='governor'&&ids.length&&c?.governor&&!ids.includes(c.governor)){
  add(c.governor,'太守');if(c.domestic.approvalGovernor)add(c.governor,'太守审批','停止');
 }
 for(const id of ids){
  const a=assignmentFor(s,id),d=diplomaticAssignment(s,id);
  if(kind!=='governor'&&a&&(kind!=='assign'||a.direction!==direction)){
   add(id,DIRECTIONS[a.direction]+'负责人');
   if(a.proposal)add(id,'待批提案','撤回');
  }
  if(d&&(kind!=='diplomacy'||d.direction!==direction))add(id,DIPLOMACY_DIRECTIONS[d.direction].name+'使臣');
  if(['scout','expedition','march'].includes(kind)&&c?.governor===id){
   add(id,'太守');if(c.domestic.approvalGovernor)add(id,'太守审批','停止');
  }
  if(['scout','expedition'].includes(kind)&&scoutAssignment(s,id))add(id,'侦察任务','中止');
 }
 if(kind==='assign'&&ids.length)for(const a of displacedAutomaticStaff(s,cityId,direction,ids))add(a.officerId,DIRECTIONS[direction]+'自动委任','失去');
 if(includeOrders)for(const q of [...s.campaign.domestic.orders,...s.campaign.diplomacy.orders]){
  if(q.faction===playerFaction(s)&&q.officerIds.some(id=>ids.includes(id)))
   for(const id of q.officerIds)add(id,'待执行的'+strategicOrderLabel(s,q.command||q),'取消');
 }
 return rows;
}
export function draftComparisonMarkup(s,draft){
 if(!draft)return '';
 const {original,appointed,differences,scouts}=draft;
 const duty=a=>a?esc(mapNode(s,a.cityId).name)+' · '+esc(DIRECTIONS[a.direction]):'未委任';
 const table=(head,rows)=>rows.length?'<table class="order-comparison"><thead><tr>'+head.map(v=>'<th>'+v+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table>':'';
 const unassigned=scouts.map(q=>`<tr><td>${esc(q.label)}</td><td>${esc(q.where)}</td><td>${esc(q.what)}</td></tr>`);
 const jobs=differences.map(q=>`<tr><td>${esc(OFFICER_BY_ID[q.officerId].name)}</td><td>${duty(q.from)}</td><td>${duty(q.to)}</td></tr>`);
 return `<p class="decision-risk">仅执行统一委任，返回议事厅将显示现令。拟案中其他未批准的安排不会执行。</p>
  ${scouts.length?'<h3>拟案侦察 · '+scouts.length+' 队不会派出</h3>'+table(['负责人','原定行程','预计耗时与费用'],unassigned):''}
  <h3>内政委任 · 拟案 ${original} 人 → 委任后 ${appointed} 人</h3>
  ${table(['武将','拟案','统一委任后'],jobs)||'<p>内政分工与拟案相同</p>'}`;
}
export function reassignmentMarkup(s,changes,consequence){
 if(!changes.length)return '';
 const rows=changes.map(q=>[OFFICER_BY_ID[q.officerId].name,mapNode(s,q.cityId).name,DIRECTIONS[q.from],DIRECTIONS[q.to]||'空闲']);
 const details=listDetail('将调整的自动委任',['姓名','据点','原任','改任'],rows,'人','全部明细');
 return `<p class="decision-risk">${esc(consequence)}　${details}</p>`+rows.map(([,city,from,to],i)=>{
  const person=OFFICER_BY_ID[changes[i].officerId];
  return `<div class="roster-group">${officerItem(person,[['据点',city],['原任',from],['改任',to]])}<span>${esc(city)}　${esc(from)} → ${esc(to)}</span></div>`;
 }).join('');
}
export function orderWarning(s,command){
 const rows=orderRisks(s,command);
 if(!rows.length)return '';
 const label=rows.map(([name,what,verb])=>esc(name+'将'+verb+what)).join('<br>');
 return `<span class="order-risk" role="alert">${label}</span>`;
}
export function interruptionMarkup(s,{command,work,replacing,duties=[]}){
 const trip=command.kind==='scout'?scoutJourney(s,command.cityId,command.route||scoutRoute(s,command.cityId,command.target)):null;
 const roles=orderRisks(s,command,{includeOrders:false});
 const released=duties.length?duties.flatMap(d=>d.titles.map(title=>[d.name,title==='太守'&&d.loss?title+'（忠诚下降）':title])):roles.filter(r=>r[2]==='卸任').map(([name,title])=>[name,title]);
 const other=roles.filter(([,title,verb])=>verb!=='卸任'&&!(duties.length&&title==='侦察任务'));
 const affected=work.map(w=>[w.name,w.title,w.target||'—',remainingDaysText(w.remaining)+' 天',w.cost+' 金',w.paused?'暂停':'办理中']);
 const details=listDetail('在办事务',['姓名','事务','目标','剩余','已付','状态'],affected,'项','明细');
 const orders=replacing.map(q=>[strategicOrderLabel(s,q),q.officerIds?.length??'—']);
 const total=work.reduce((sum,w)=>sum+w.cost,0);
 const label=command.kind==='diplomacy'?'改任'+DIPLOMACY_DIRECTIONS[command.direction].name+'使臣':strategicOrderLabel(s,command);
 return `<section class="order-impact">
  <h3>${esc(label)}</h3>
  ${trip?`<p class="plan-cost"><span>${metricLabel('预计用时')} ${trip.days} 天</span><span>${metricLabel('金')} ${trip.gold}</span></p>`:''}
  ${released.length?`<div class="plan-table">${listDetailTable({columns:['姓名','将解除的职务'],rows:released})}</div>`:''}
  ${other.length?`<div class="plan-table">${listDetailTable({columns:['对象','原安排','影响'],rows:other})}</div>`:''}
  ${affected.length?`<div class="work-conflicts"><p class="order-risk">立即执行将中止在办事务　已付 ${metricLabel('金')} ${total}　${details}</p>
   ${affected.map(([name,title,,remaining])=>`<p class="plan-cost"><span>${esc(name)}</span> <span>${esc(title)}</span> <span>剩余 ${esc(remaining)}</span></p>`).join('')}
   ${work.some(w=>missionOfficer(s,w.officerId))?'<p>外出人员须先返城</p>':''}</div>`:''}
  ${orders.length?`<p class="order-risk">将替换已有后续命令　${listDetail('将替换的命令',['命令','人数'],orders,'项','明细')}</p>${orders.map(([name])=>`<p>${esc(name)}</p>`).join('')}`:''}
 </section>`;
}
export function pendingOrdersMarkup(s){
 const orders=s.campaign.domestic.orders.filter(q=>q.faction===playerFaction(s));if(!orders.length)return '';
 return `<section class="strategy-ledger pending-orders"><h3>待执行命令 · ${orders.length}</h3>${orders.map(q=>{
  const editable=canPlayerCancelOrder(s,q);
  let canStart=q.notBeforeDay>s.campaign.day;
  const waits=q.waits.map(({officerId,actionId})=>{
   const person=OFFICER_BY_ID[officerId],work=currentDomesticWork(s,officerId);
   if(work?.actionId!==actionId)return officerItem(person,[['状态','原事务已完成，等待同行武将']],{portraitOnly:true});
   const returning=missionOfficer(s,officerId)?.unit.mission.phase==='return';
   const face=officerItem(person,[['事务',work.title],['目标',work.target],['状态',returning?'返城后执行':work.paused?'暂停':'办理中'],['剩余',returning?'':remainingDaysText(work.remaining)+' 天']],{portraitOnly:true});
   if(!editable||returning)return face;
   canStart=true;
   const label=esc(`中止${person.name}的${work.title}，保留这条命令`);
   return `<span class="waiting-officer">${face}<button type="button" class="order-stop" data-action="campaign-order-stop" data-order="${q.id}" data-officer="${esc(officerId)}" data-work="${actionId}" title="${label}" aria-label="${label}"><span>×</span></button></span>`;
  }).join('');
  const now=canStart?`<button class="button primary" data-action="campaign-order-now" data-order="${q.id}" title="中止本条命令中所有等待武将的当前事务，外出武将返城后执行">立即执行</button>`:'';
  const controls=editable?`<div class="pending-actions">${now}<button class="button secondary" data-action="campaign-cancel-order" data-order="${q.id}">取消命令</button></div>`:'';
  return `<article><div><b>${esc(strategicOrderLabel(s,q))}</b><small>${esc(s.cities.find(c=>c.id===q.cityId)?.name)} · ${campaignDate(s,{day:q.requestedDay})}</small>${waits?'<div class="decision-items waiting-faces" role="group" aria-label="等待人员">'+waits+'</div>':''}</div>${controls}</article>`;
 }).join('')}</section>`;
}
export function officerWorkMarkup(s,id){
 const work=currentDomesticWork(s,id),order=s.campaign.domestic.orders.find(q=>q.officerIds.includes(id)),history=s.campaign.domestic.workHistory[id]||[];
 return `<section class="officer-work"><h3>内政事务</h3><p>${work?`${esc(work.title)}${work.target?' · '+esc(work.target):''} · 剩余 ${remainingDaysText(work.remaining)} 天${work.paused?' · 暂停中':''} · 已付 ${work.cost} 金`:assignmentFor(s,id)?domesticWaitingStatus(assignmentFor(s,id).waiting):'无'}</p>${order?`<p class="queued-duty">完成后：${esc(strategicOrderLabel(s,order))}</p>`:''}<details><summary>事务记录 · 最近 ${history.length} 项</summary>${history.map(x=>`<p><small>${campaignDate(s,{day:x.startedDay})}～${campaignDate(s,{day:x.endedDay})} · ${({completed:'完成',failed:'未达预期',interrupted:'中止'})[x.status]}</small><br>${esc(x.text)}</p>`).join('')||'<p>暂无已结束事务。</p>'}</details></section>`;
}
