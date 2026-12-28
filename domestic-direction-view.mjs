import {remainingDaysText,signedGainText} from './number-rules.mjs';
import {fractionalBenefit} from './domestic-cooperation.mjs';
import {domesticStaffing,domesticWaitingStatus} from './domestic-staffing.mjs';
import {DIRECTIONS,actionName,domesticOutlook} from './domestic.mjs';
import {prisonerLink} from './court-view.mjs';
import {localTalentLink} from './talent-view.mjs';
import {domesticWorkLink} from './domestic-governance-view.mjs';
import {incidentWorkMarkup,cityEventMarkup} from './domestic-incident-view.mjs';
import {domesticReference,buildingReference} from './domestic-reference.mjs';
import {ACTIONS,BUILDINGS} from './domestic-designs.mjs';
import {DURABLE_BUILDINGS} from './building-durability.mjs';
import {constructionProjectStatus} from './domestic-feedback.mjs';
import {buildingSiteName} from './metropolitan-areas.mjs';
import {campaignOfficers,contactEstimate} from './strategic-roster.mjs';
import {officerRecommendation} from './officer-recommendation.mjs';
import {canPlayerCancelOrder,currentDomesticWork} from './strategic-orders.mjs';
import {orderWarning} from './strategic-order-view.mjs';
import {playerFaction,isPlayerControlled} from './player-faction.mjs';
import {isPlanning} from './strategic-campaign.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {abilityButton} from './ability-reference.mjs';
import {detailLink} from './ui-detail-table.mjs';
import {campaignDate} from './national-scenarios.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// A read-only view of the same appointments and reservations used by execution.
import {reliefHint} from './war-recovery-view.mjs';
export function domesticDirectionMarkup(s,cityId,direction){
 const c=s.cities.find(c=>c.id===cityId),name=DIRECTIONS[direction];
 if(!c||c.owner!==playerFaction(s)||!name)return '<p>无法查看该方向。</p>';
 const slots=domesticStaffing(s,c.id,direction),editable=isPlayerControlled(s,c.owner)&&isPlanning(s),officers=campaignOfficers(s);
 const timing=s.finished?'本局已结束':isPlayerControlled(s,c.owner)&&!isPlanning(s)?'执行中':'';
 const assignments=s.campaign.domestic.assignments.filter(a=>a.cityId===c.id&&a.direction===direction);
 const project=c.project&&constructionProjectStatus(s,c),suspended=c.domestic.suspended;
 const pendingProject=suspended&&ACTIONS[suspended.key].direction===direction?'<p>'+esc(buildingSiteName(s,c.project.siteId)+' · '+DURABLE_BUILDINGS[c.project.key].name+' · '+project.label+' · '+project.terms+'。'+project.next)+'</p>':'';
 const entries=assignments.map(a=>({id:a.officerId,assignment:a}));
 for(const id of slots.officerIds)if(!entries.some(e=>e.id===id))entries.push({id,order:s.campaign.domestic.orders.find(q=>q.kind==='assign'&&q.cityId===c.id&&q.direction===direction&&q.officerIds.includes(id))});
 const cards=Array.from({length:slots.limit},(_,index)=>{
  const entry=entries[index];
  if(!entry)return `<button type="button" class="domestic-slot empty" data-domestic-slot="${index}" data-action="campaign-pick" data-task="domestic" data-town="${c.id}" data-direction="${direction}" ${editable?'':'disabled'} aria-label="为${name}委任负责人"><span aria-hidden="true">＋</span><b>空缺</b></button>`;
  const {id,assignment:a,order}=entry,u=officers.find(o=>o.unit.id===id)?.unit||OFFICER_BY_ID[id],x=a?.action;
  const traits=officerRecommendation(s,u,{task:'domestic',city:c.id,direction}).traits;
  const job=x&&x.id===c.project?.actionId?project:null;
  const plan=editable&&direction==='talent'&&a&&!x&&!a.proposal&&!order&&domesticOutlook(s,c,u,direction);
  const work=x?`${actionName(c,x.key)}${job?.paused?' · '+job.label:x.paused?' · 暂停':''}`:a?.proposal?'待批：'+actionName(c,a.proposal.pick.key):order?'待委任':domesticWaitingStatus(a?.waiting);
  const current=order&&currentDomesticWork(s,id);
  const keep=a?.automatic?`<button type="button" class="button secondary" data-action="domestic-keep" data-officer="${esc(id)}" aria-label="固定${esc(u.name)}的委任" ${editable?'':'disabled'}>转手动</button>${orderWarning(s,{kind:'assign',cityId:c.id,direction,officerIds:[id]})}`:'';
  const details=x?domesticWorkLink(s,c,a,'查看事务'):'';
  return `<article class="domestic-slot${order?' reserved':''}" data-domestic-slot="${index}" data-domestic-officer="${id}"><header><button type="button" class="domestic-slot-person" data-action="campaign-person-detail" data-officer="${id}"><span class="domestic-slot-portrait" data-art-portrait="${id}"><span>${esc(u.name.slice(-1))}</span></span><b>${esc(u.name)}</b></button><button class="button secondary" aria-label="${order?'取消委任':'解除任职'}" data-action="${order?'campaign-cancel-order':'domestic-dismiss'}" ${order?`data-order="${order.id}"`:`data-officer="${id}"`} ${editable?'':'disabled'}>${order?'取消':'解除'}</button></header><p class="domestic-slot-work">${a?.automatic?'自动 · ':''}${['hire','persuade'].includes(plan?.key)?contactEstimate(plan,s):esc(work)} ${keep}</p>${x?`<p>${esc(buildingSiteName(s,x.siteId||c.id))} · 已付 ${x.cost} 金 · 剩余 ${remainingDaysText(x.remaining)} 天</p>`:''}${current?`<p>当前：${esc(current.title)} · 剩余 ${remainingDaysText(current.remaining)} 天</p>`:''}${order?'':''}<div class="domestic-slot-traits">${traits.map(t=>abilityButton('trait',t.id,t.name)).join('')||'<span>—</span>'}</div>${details}${a?incidentWorkMarkup(s,a):''}</article>`;
 }).join('');
 const record=s.campaign.domestic.cooperation[c.id+':'+direction];
 const fraction=record&&fractionalBenefit(ACTIONS[record.actionKey]);
 const cooperation=record?detailLink('协作记录',[{name,rows:[['时间','',campaignDate(s,{turn:record.turn,period:true})],['协作武将','',OFFICER_BY_ID[record.officerId].name+'、'+OFFICER_BY_ID[record.helperId].name],['事务','',actionName(c,record.actionKey)],['触发机会','',Math.round(record.chance*100)+'%'],['成果','',!record.success?'未触发':record.actual>0?(record.mode==='chance'?'成功率':record.mode==='progress'?'施工进度（天）':'行动成果')+' '+signedGainText(fraction?record.actual*100:record.actual)+(fraction||record.mode==='chance'?'个百分点':''):'无额外成果'],...(record.savedGold?[['节省','',record.savedGold+'金']]:[]),['关系','',String(record.relationGain||0)]]}],'协作记录'):'';
 return `<section class="domestic-direction-detail" data-domestic-direction-detail="${direction}"><header class="task-personnel-heading">${direction==='talent'?prisonerLink(s)+localTalentLink(s,c):''}<span class="task-personnel-count${slots.remaining?'':' full'}">人数 <b>${slots.used}/${slots.limit}</b></span></header>${timing?`<p role="status">${esc(timing)}</p>`:''}${reliefHint(c,direction)}${cityEventMarkup(s,c,direction)}${pendingProject}<div class="domestic-slots">${cards}</div><div class="domestic-direction-reference">${domesticReference(direction)}${cooperation}<p>${Object.entries(BUILDINGS).filter(([,b])=>b.direction===direction).map(([key])=>buildingReference(c,key)).join(' · ')}</p></div></section>`;
}
