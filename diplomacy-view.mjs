import {rosterSummary} from './roster-view.mjs';
import {diplomaticRelationsMarkup} from './diplomatic-matrix.mjs';
import {diplomaticProposalLabel} from './diplomatic-labels.mjs';
import {assignmentField} from './assignment-picker.mjs';
import {campaignDate} from './national-scenarios.mjs';
import {DIPLOMACY_DIRECTIONS as DIRECTIONS,DIPLOMACY_GOALS as GOALS,DIPLOMACY_ACTIONS as ACTIONS,DIPLOMACY_STAT_NAMES as STATS} from './data/design/diplomacy-rules.mjs';
import {lordCity,diplomaticOfficerCandidates,evaluateDiplomaticProposal,diplomaticApprovalError,diplomaticGoalsByDirection,relationAfterGift} from './diplomacy.mjs';
import {diplomaticAccessError,diplomaticRelation} from './diplomatic-access.mjs';
import {playerFaction,isPlayerControlled} from './player-faction.mjs';
import {FACTIONS} from './engine.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {mapNode} from './map-node-data.mjs';
import {strategicOrderLabel} from './strategic-orders.mjs';
import {campaignOfficers,officerWorkMarkup} from './strategic-roster.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),fmt=n=>Math.floor(n||0).toLocaleString('zh-CN');
const statuses={outbound:'出使中',negotiating:'谈判中',pending:'待批准',approved:'已批准，待签署',signed:'履约中',completed:'已完成',rejected:'未接受',expired:'已到期',cancelled:'已取消',failed:'履约中止',waiting:'待执行',active:'生效中',done:'已完成'};
export function diplomaticClauseText(s,c){
 const target=c.cityId?mapNode(s,c.cityId)?.name:c.targetId?mapNode(s,c.targetId)?.name:'';
 if(['gold','grain','manpower'].includes(c.kind))return `${ACTIONS[c.kind]} ${fmt(c.amount)}${c.deferred?`（签署后第${c.dueOffset}天偿付）`:c.milestone?'（援军抵达后支付）':''}`;
 if(c.kind==='city'||c.kind==='spoils')return `${ACTIONS[c.kind]} · ${target}`;
 if(c.kind==='prisoner')return '释放俘虏 · '+OFFICER_BY_ID[c.officerId]?.name;
 if(c.kind==='deploy')return `${c.task==='defend'?'防守':'出兵'}${target} · ${c.officerIds.length}队／${fmt(c.troops)}人 · ${campaignDate(s,{day:c.deadline})}前抵达`;
 if(c.kind==='declare')return '向'+FACTIONS[c.enemy]?.name+'宣战';
 if(c.kind==='restrictAid')return '不向'+FACTIONS[c.enemy]?.name+'提供军事支援';
 if(c.kind==='intelligence')return '共享'+c.information.length+'项已知情报';
 if(c.kind==='supply')return `君主城补给 · 累计${fmt(c.amount)}粮`;
 if(c.kind==='withdraw')return `${s.armies.find(a=>a.id===c.armyId)?.name||'撤离军团'}撤往${target}`;
 if(c.kind==='terminate')return `终止契约${c.contractId}，已发生债务继续结算`;
 return `${ACTIONS[c.kind]}${target?' · '+target:''}${c.duration?' · '+c.duration+'天':''}${c.quota?' · 总额度'+fmt(c.quota)+'粮 · '+c.unitPrice+'金／粮':''}${c.troopCap?' · 上限'+fmt(c.troopCap)+'人':''}`;
}
// A proposal stays pending until *both* rulers have approved this version.
function proposalState(s,p,own){
 if(!['pending','approved'].includes(p.status))return {label:p.status==='signed'&&p.fulfilledDay?'交付完成':statuses[p.status]};
 if(p.expiresDay<s.campaign.day)return {label:'已过期',expired:true};
 if(p.status==='approved')return {label:'双方已批准，待签署'};
 if(s.finished||!isPlayerControlled(s,own))return {label:s.finished?'已结束':'待君主答复'};
 if(p.approvals[own]?.version===p.version)return {label:'我方已批准，等对方答复',waiting:true};
 return {label:'待你答复',decision:true};
}
function offerSummary(s,p,own,other){
 // Fold only the matching, unconditional transit rights on both sides.
 let clauses=p.clauses;
 const passes=clauses.filter(c=>['tradePass','envoyPass'].includes(c.kind));
 const mutual=passes.length===4&&passes.every(c=>c.duration===passes[0].duration&&c.duration>0&&!c.route&&!c.startDay&&!c.after?.length)
  &&new Set(passes.map(c=>c.kind+'-'+c.from)).size===4;
 if(mutual)clauses=clauses.filter(c=>!passes.includes(c));
 const plain=clauses.length>0&&clauses.every(c=>['gold','grain','manpower'].includes(c.kind)&&!c.after?.length&&!c.deferred&&!c.milestone);
 const amount=c=>fmt(c.amount)+({gold:' 金',grain:' 粮',manpower:' 预备兵'}[c.kind]);
 const side=f=>clauses.filter(c=>c.from===f).map(c=>plain?amount(c):esc(diplomaticClauseText(s,c))+(c.after?.length?'（前置交付后生效）':'')).join('、');
 const relation=diplomaticRelation(s,own,other);
 const effect=mutual?`双方商队和使臣可通行 ${passes[0].duration} 天`:
  plain&&clauses.length===1&&clauses[0].gift?`交付后预计交情 ${relation} → ${relationAfterGift(relation)}`:'';
 return `<div class="diplomatic-offer-summary${plain?' simple':''}">
  <p><b>${plain?'我方付出':'我方承诺'}</b>${side(own)||(plain?'无需付出':'无')}</p>
  <p><b>${plain?'我方获得':'对方承诺'}</b>${side(other)||'无'}</p>
  ${effect?`<small>${effect}</small>`:''}
 </div>`;
}
export function diplomaticProposalMarkup(s,p,{buttons=true}={}){
 const own=playerFaction(s),other=p.factions.find(f=>f!==own),assessment=evaluateDiplomaticProposal(s,p,own);
 const status=proposalState(s,p,own),action=buttons&&status.decision;
 const escrowNote=c=>{const held=(p.escrow||[]).find(e=>e.clauseId===c.id&&e.faction===own&&e.kind==='gold')?.amount||0;return held>0?`<small>已扣出预留 ${fmt(held)} 金</small>`:'';};
 const clauseStatus=c=>c.status==='waiting'&&c.kind==='gold'?'待划付':c.status==='waiting'&&['grain','manpower','prisoner'].includes(c.kind)?'待交付':statuses[c.status]||c.status;
 const side=f=>p.clauses.filter(c=>c.from===f).map(c=>`<li>${esc(diplomaticClauseText(s,c))}${c.after?.length?'<small>待交付</small>':''}${c.status?`<small>${clauseStatus(c)}${c.amount?' · '+fmt(c.delivered)+' / '+fmt(c.amount):''}${c.untilDay?' · 至'+campaignDate(s,{day:c.untilDay}):''}${c.overdue?' · 债务逾期':''}</small>`:''}${escrowNote(c)}${c.cityId?`<button class="dispatch-link" data-action="campaign-info-detail" data-kind="city" data-id="${esc(c.cityId)}">查看城市</button>`:''}${c.officerId?`<button class="dispatch-link" data-action="campaign-info-detail" data-kind="officer" data-id="${esc(c.officerId)}">查看武将</button>`:''}${c.armyId?`<button class="dispatch-link" data-action="campaign-info-detail" data-kind="army" data-id="${esc(c.armyId)}">查看军团</button>`:''}</li>`).join('');
 const approvalError=action?diplomaticApprovalError(s,p.id,p.version):null;
 const warning=approvalError||p.failure||p.clauses.some(c=>c.overdue)&&'债务逾期';
 const name=esc(FACTIONS[other].name),gift=p.clauses.length===1&&p.clauses[0].kind==='gold'&&p.clauses[0].gift;
 const label=diplomaticProposalLabel(p,own);
 const title=gift?(p.clauses[0].from===own?`向${name}赠礼`:`${name}向我方赠礼`):
  label==='购入粮食'?`向${name}购粮`:label==='出售粮食'?`售粮给${name}`:`${name} · ${esc(label)}`;
 const openOffer=['pending','approved'].includes(p.status)&&!status.expired;
 const remaining=p.expiresDay-s.campaign.day;
 const deadline=`<span class="diplomatic-deadline">${campaignDate(s,{day:p.expiresDay})}${remaining?'截止（剩'+remaining+'天）':'（今日截止）'}</span>`;
 const revise=`<button class="button ${approvalError?'primary':'secondary'}" data-action="diplomacy-renegotiate" data-proposal="${p.id}">重新交涉</button><button class="button secondary" data-action="diplomacy-reject" data-proposal="${p.id}">否决</button>`;
 const terms=f=>`<section><h4>${f===own?'我方':'对方'}条款</h4><p class="diplomatic-settlement-site">收支地点：${esc(mapNode(s,p.sites[f])?.name)}</p><ul>${side(f)||'<li>无</li>'}</ul></section>`;
 return `<article class="diplomatic-proposal${action?' needs-approval':''}" data-diplomatic-proposal="${p.id}">
  <header><h3>${title}</h3>${action?deadline:`<b>${status.label}</b>`}</header>
  ${openOffer?offerSummary(s,p,own,other):''}
  ${warning?`<p class="decision-risk" role="status">${esc(warning)}</p>`:''}
  ${action?`<div class="diplomatic-decisions">
   <button class="button primary" data-action="diplomacy-approve" data-proposal="${p.id}" data-version="${p.version}" ${approvalError?'disabled':''}>批准方案</button>${revise}
  </div>`:''}
  <details class="decision-details diplomatic-clause-details"><summary>条款与进度</summary>
   <p class="diplomatic-officer">${esc(OFFICER_BY_ID[p.officerId]?.name)} · ${campaignDate(s,{day:p.createdDay})}${openOffer&&!action?deadline:''}</p>
   <div class="diplomatic-terms">${terms(own)}${terms(other)}</div><p>${esc(assessment.reason)}</p>
   ${buttons&&status.waiting?`<p>重新交涉将撤回本次批准，否决将结束谈判。</p><div class="diplomatic-decisions">${revise}</div>`:''}
  </details>
 </article>`;
}
export function diplomaticSelection(s,draft,direction){
 const own=playerFaction(s),cities=s.cities.filter(c=>c.owner===own),city=cities.find(c=>c.id===draft['diplomacy-city-'+direction]);
 const candidates=city?diplomaticOfficerCandidates(s,own,direction).filter(o=>o.location===city.id):[];
 return {cities,city,candidates,officer:candidates.find(o=>o.unit.id===draft['diplomacy-officer-'+direction])};
}
function directionMarkup(s,key,def,draft,editable,people){
 const d=s.campaign.diplomacy,own=playerFaction(s),assigned=d.assignments.filter(a=>a.faction===own&&a.direction===key),{cities,city,candidates,officer}=diplomaticSelection(s,draft,key);
 const current=assigned.map(a=>{const u=OFFICER_BY_ID[a.officerId],p=[...d.proposals,...d.contracts].find(p=>p.id===a.projectId);return `<p><button class="personnel-name" data-action="campaign-info-detail" data-kind="officer" data-id="${a.officerId}">${esc(u.name)}</button> · ${p?proposalState(s,p,own).label:esc(a.waiting)} <button class="button secondary" data-action="diplomacy-dismiss" data-officer="${a.officerId}" ${editable?'':'disabled'}>召回</button></p>`;}).join('')||'<p>未委任负责人</p>';
 return `<section class="diplomatic-direction" data-envoy-direction="${key}"><h3>${def.name} <small>${STATS[def.stat]}</small></h3><p class="diplomatic-scope">${({friendship:'赠礼、互通情报',commerce:'买卖粮食、借款、通商、预备兵',negotiation:'停战、救人、结盟、援军、换城等'})[key]}</p>${current}${assignmentField('diplomacy-city-'+key+'-button','派出城市',city?.name,{kind:'diplomacy-city',direction:key,disabled:!editable,selection:city?.id})}<input type="hidden" id="diplomacy-city-${key}" value="${esc(city?.id||'')}">${assignmentField('diplomacy-officer-'+key+'-button','执行人',officer?.unit.name,{kind:'diplomacy-officer',direction:key,disabled:!editable||!city,selection:officer?.unit.id})}<input type="hidden" id="diplomacy-officer-${key}" value="${esc(officer?.unit.id||'')}">${city&&!candidates.length?'<p>本城暂无可委任人员</p>':''}${officer?`${officer.work?.action?'':''}<dl class="info-fields"><div><dt>任职</dt><dd>${esc(people.get(officer.unit.id)?.duty||'空闲')}</dd></div><div><dt>事务</dt><dd>${officerWorkMarkup(s,officer.unit.id)}</dd></div></dl>`:''}<button class="button primary" data-action="diplomacy-assign" data-direction="${key}" ${editable&&officer?'':'disabled'}>委任</button></section>`;
}
export function diplomaticPlanPreview(s,goal,target){
 const own=playerFaction(s),d=s.campaign.diplomacy,policy=d.policies[own];
 const direction=Object.keys(DIRECTIONS).find(key=>diplomaticGoalsByDirection[key].includes(goal));
 const assigned=d.assignments.filter(a=>a.faction===own&&!a.dismissed&&(!direction||a.direction===direction));
 const changed=goal!==policy.goal||(target||null)!==(policy.target||null);
 const relation=target?`与${FACTIONS[target]?.name}交情 ${diplomaticRelation(s,own,target)}。`:'';
 const error=target&&diplomaticAccessError(s,{goal,factions:[own,target],clauses:[]});
 const role=direction?DIRECTIONS[direction].name:'';
 const next=assigned.length?`已有 ${assigned.length} 名${role}使臣，谈妥后由你批准。`:
  role?`委任一名${role}使臣，谈妥后由你批准。`:'委任使臣后自动洽谈，谈妥后由你批准。';
 return {direction,changed,error,hint:relation+(error?`${error}，可先改善关系或改选势力。`:changed?'目标未保存。'+next:next)};
}
function diplomaticGoals(policy){
 const option=key=>`<option value="${key}" ${policy.goal===key?'selected':''}>${GOALS[key]}</option>`;
 const groups=Object.entries(diplomaticGoalsByDirection).map(([key,list])=>`<optgroup label="${DIRECTIONS[key].name}">${list.map(option).join('')}</optgroup>`).join('');
 return `<div class="diplomatic-goals">
  <label class="strategy-field">外交目标<select id="diplomacy-goal">${option('auto')}${groups}</select></label>
  <div class="strategy-field">重点势力（可选）<input type="hidden" id="diplomacy-target" value="${esc(policy.target||'')}">
   <div class="diplomatic-target"><button class="button secondary map-target-field" data-action="map-target-open" data-kind="diplomacy"><span data-diplomacy-target-label>${esc(FACTIONS[policy.target]?.name||'地图选势力')}</span></button>
   <button class="text-button" data-action="diplomacy-target-clear" ${policy.target?'':'hidden'}>清除</button></div>
  </div>
  <button class="button primary" data-action="diplomacy-goal">保存目标</button>
 </div>`;
}
export function diplomacyMarkup(s,draft={},proposalId=null){
 const own=playerFaction(s),d=s.campaign.diplomacy,policy=d.policies[own],c=lordCity(s,own);
 const editable=s.campaign.phase==='planning'&&!s.finished&&isPlayerControlled(s,own);
 const assigned=d.assignments.filter(a=>a.faction===own&&!a.dismissed);
 const people=new Map(campaignOfficers(s).map(r=>[r.unit.id,r]));
 const directions=Object.entries(DIRECTIONS).map(([key,def])=>directionMarkup(s,key,def,draft,editable,people)).join('');
 const pending=[],waiting=[],running=[],history=[],contracts=d.contracts.filter(p=>p.factions.includes(own));
 for(const p of d.proposals){
  if(!p.factions.includes(own))continue;
  const status=proposalState(s,p,own);
  if(status.decision)pending.push(p);
  else if(['pending','approved'].includes(p.status)&&!status.expired)waiting.push(p);
  else if(['outbound','negotiating'].includes(p.status))running.push(p);
  else history.push(p);
 }
 pending.sort((a,b)=>Number(b.id===proposalId)-Number(a.id===proposalId)||a.expiresDay-b.expiresDay);
 const cards=list=>list.map(p=>diplomaticProposalMarkup(s,p)).join('');
 const locked=d.contracts.flatMap(p=>p.escrow).filter(e=>e.faction===own&&e.kind==='gold').reduce((n,e)=>n+e.amount,0);
 const risks=contracts.filter(p=>p.failure||p.clauses.some(c=>c.overdue)).map(p=>`<p class="decision-risk" role="status">${esc(FACTIONS[p.factions.find(f=>f!==own)]?.name)}：${esc(p.failure||'债务逾期')}</p>`).join('');
 const orders=d.orders.filter(q=>q.faction===own),after=orders.length?`<section class="strategy-ledger pending-orders"><h3>返城后安排 · ${orders.length}</h3>${orders.map(q=>`<article><div><b>${esc(strategicOrderLabel(s,q.command))}</b><small>${campaignDate(s,{day:q.requestedDay})} · ${q.choice==='now'?'召回中':'待返城'}</small>${rosterSummary(q.officerIds.map(id=>OFFICER_BY_ID[id]?.name))}</div><button class="button secondary" data-action="diplomacy-cancel-order" data-order="${q.id}" ${editable?'':'disabled'}>取消安排</button></article>`).join('')}</section>`:'';
 const plan=diplomaticPlanPreview(s,draft['diplomacy-goal']||policy.goal,draft['diplomacy-target']??policy.target);
 const readonly=s.finished?'本局已结束。':s.campaign.allAI?'观战中，由各势力自行安排外交。':'下一旬筹划时可调整目标和委任使臣。';
 const budgets=`<details class="diplomatic-budget-settings"><summary>经费与留存</summary><p>${esc(c?.name||'君主未驻城')} · 已锁定金 ${fmt(locked)}</p><div class="diplomatic-budgets">${[['feeBudget','每旬行资'],['goldReserve','保留金'],['grainReserve','保留粮'],['manpowerReserve','保留预备兵']].map(([key,name])=>`<label class="strategy-field">${name}<input id="diplomacy-${key}" type="number" min="0" step="1" value="${policy[key]}" ${editable?'':'disabled'}></label>`).join('')}</div><button class="button secondary" data-action="diplomacy-budget" ${editable?'':'disabled'}>保存</button></details>`;
 return `<section class="diplomacy-panel">
  ${pending.length?`<section class="diplomatic-pending"><h3>待你答复（${pending.length}）</h3>${cards(pending)}</section>`:''}
  ${waiting.length?`<section class="diplomatic-waiting"><h3>等待结果（${waiting.length}）</h3>${cards(waiting)}</section>`:''}
  ${risks}${!c?'<p class="decision-risk">君主未驻城，资源交易暂停</p>':''}
  ${running.length?`<section class="diplomatic-running"><h3>使臣接洽中（${running.length}）</h3>${cards(running)}</section>`:''}
  <section class="diplomatic-policy">
   <header><h3>${editable?'安排出使':'当前方针'}</h3>${!pending.length&&!waiting.length&&!running.length?'<span>暂无待答复的提议</span>':''}</header>
   ${editable?diplomaticGoals(policy):`<p>${GOALS[policy.goal]} · ${esc(FACTIONS[policy.target]?.name||'不限势力')}</p>`}
   <p class="diplomatic-hint" role="status">${esc(editable?plan.hint:readonly)}</p>
   <details class="diplomatic-staff"><summary>${editable?'<span class="button primary">委任使臣</span>':'查看使臣'} <small>${assigned.length?`已委任 ${assigned.length} 人`:'尚未委任'}</small></summary><div class="diplomatic-directions">${directions}</div></details>
  </section>
  ${after}
  ${diplomaticRelationsMarkup(s)}
  ${budgets}
  <details class="diplomatic-contracts"><summary>条约与履约（${contracts.length}）</summary>${cards(contracts)||'<p>暂无条约</p>'}</details>
  <details class="diplomatic-history"><summary>接洽记录（${history.length}）</summary>${cards(history)||'<p>暂无记录</p>'}</details>
 </section>`;
}
