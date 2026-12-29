import {submissionOutlook,submissionRequirements,submissionThresholds} from './diplomatic-submission.mjs';
import {factionLord} from './faction-lord.mjs';
import {context} from './diplomatic-proposals.mjs';
import {intelligenceWorld} from './strategic-vision.mjs';
import {SUBMISSION_TERMS} from './data/design/diplomacy-rules.mjs';
import {balanceOutlook} from './diplomatic-balance.mjs';
import {decisionItem,officerItem} from './decision-items.mjs';
import {orderWarning} from './strategic-order-view.mjs';
import {relationAfterGift} from './diplomatic-traits.mjs';
import {diplomaticAccessError,diplomaticRelation} from './diplomatic-access.mjs';
import {diplomaticRelationsMarkup} from './diplomatic-matrix.mjs';
import {diplomaticProposalLabel,diplomaticOfferTitle} from './diplomatic-labels.mjs';
import {isCampaignPlanning,nextCampaignPlanningDay} from './ai-turn.mjs';
import {opportunityPanel} from './city-opportunities-view.mjs';
import {opportunityReceipt} from './city-opportunities.mjs';
import {assignmentField} from './assignment-picker.mjs';
import {campaignDate} from './national-scenarios.mjs';
import {DIPLOMACY_DIRECTIONS as DIRECTIONS,DIPLOMACY_GOALS as GOALS,DIPLOMACY_ACTIONS as ACTIONS,DIPLOMACY_STAT_NAMES as STATS} from './data/design/diplomacy-rules.mjs';
import {lordCity,diplomaticOfficerCandidates,evaluateDiplomaticProposal,diplomaticApprovalError,diplomaticReplyError,diplomaticGoalsByDirection} from './diplomacy.mjs';

import {playerFaction,isPlayerControlled} from './player-faction.mjs';
import {activityByFaction} from './activity-query-index.mjs';
import {missionStatus} from './officer-missions.mjs';
import {FACTIONS} from './engine.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {mapNode} from './map-node-data.mjs';
import {strategicOrderLabel} from './strategic-orders.mjs';
import {campaignOfficers,officerWorkMarkup} from './strategic-roster.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),fmt=n=>Math.floor(n||0).toLocaleString('zh-CN');
const statuses={outbound:'出使中',negotiating:'谈判中',pending:'待批准',approved:'已批准，待签署',signed:'履约中',completed:'已完成',rejected:'未接受',expired:'已到期',cancelled:'已取消',failed:'履约中止',waiting:'待执行',active:'生效中',done:'已完成'};
export function diplomaticClauseText(s,c){
 if(c.kind==='submission')return OFFICER_BY_ID[c.lord].name+'率全境归附'+OFFICER_BY_ID[c.patron].name+'（'+c.territory.map(id=>mapNode(s,id).name).join('、')+'）';
 if(c.resettlement)return '安置军民 '+fmt(c.amount)+' 金（不入城库）';
 if(c.kind==='gold'&&c.gift){
  const current=diplomaticRelation(s,c.from,c.to);
  return `赠礼 ${fmt(c.amount)} 金`+(!c.delivered?`（交情预计由${current}升至${relationAfterGift(current,c.amount)}）`:'');
 }
 const target=c.cityId?mapNode(s,c.cityId)?.name:c.targetId?mapNode(s,c.targetId)?.name:'';
 if(['gold','grain','manpower'].includes(c.kind))return `${ACTIONS[c.kind]} ${fmt(c.amount)}${c.deferred?`（签署后第${c.dueOffset}天偿付）`:c.milestone?'（援军抵达后支付）':''}`;
 if(c.kind==='city'||c.kind==='spoils')return `${ACTIONS[c.kind]} · ${target}`;
 if(c.kind==='prisoner')return '释放俘虏 · '+OFFICER_BY_ID[c.officerId]?.name;
 if(c.kind==='deploy'){
  const roster=c.officerIds.map(id=>OFFICER_BY_ID[id]?.name||id).join('、');
  return `${target}派${roster}${c.task==='defend'?'协防':'进攻'}${mapNode(s,c.targetId)?.name} · ${c.officerIds.length}队／${fmt(c.troops)}人 · ${campaignDate(s,{day:c.deadline})}前抵达，驻留${c.duration}天`;
 }
 if(c.kind==='declare')return '向'+FACTIONS[c.enemy]?.name+'宣战';
 if(c.kind==='restrictAid')return c.duration+'天内不向'+FACTIONS[c.enemy]?.name+'提供军事支援';
 if(c.kind==='alliance'&&c.enemy)return '共同防备'+FACTIONS[c.enemy].name+' · '+c.duration+'天 · 出兵以派军条款为准';
 if(c.kind==='intelligence')return '互换'+FACTIONS[c.enemy].name+'驻兵军报 · 各交近60天亲察记录1至3份，沿用原日期。缺少新报则双方均不交付';
 if(c.kind==='supply')return `君主城补给 · 累计${fmt(c.amount)}粮`;
 if(c.kind==='withdraw')return `${s.armies.find(a=>a.id===c.armyId)?.name||'撤离军团'}撤往${target}`;
 if(c.kind==='terminate')return `终止契约${c.contractId}，已发生债务继续结算`;
 return `${ACTIONS[c.kind]}${target?' · '+target:''}${c.duration?' · '+c.duration+'天':''}${c.quota?' · 总额度'+fmt(c.quota)+'粮 · '+c.unitPrice+'金／粮':''}${c.troopCap?' · 上限'+fmt(c.troopCap)+'人':''}`;
}
function journeyStatus(s,m){
 const home=m.phase==='return'&&mapNode(s,m.homeCity);
 if(home&&home.owner===m.faction)return m.blocked?m.blocked+' · 返往'+home.name:'返往'+home.name;
 if(!m.blocked&&m.purpose.startsWith('collect-'))return {'collect-prisoner':'前往接俘','collect-cargo':'前往取货','collect-handover':'前往接办城池交接','collect-evacuation':'前往接送俘虏'}[m.purpose]||missionStatus(m);
 return missionStatus(m);
}
// A proposal stays pending until *both* rulers have approved this version.
function proposalState(s,p,own){
 if(!['pending','approved'].includes(p.status))return {label:p.status==='signed'&&p.fulfilledDay?'交付完成':statuses[p.status]};
 if(p.expiresDay<s.campaign.day)return {label:'已过期',expired:true};
 if(p.status==='approved')return {label:'双方已批准，待签署'};
 if(s.finished||!isPlayerControlled(s,own))return {label:s.finished?'已结束':'待君主答复'};
 if(p.approvals[own]?.version===p.version)return {label:'我方已批准，等对方答复',waiting:true};
 return {label:isCampaignPlanning(s)?'待你答复':'待旬初答复',decision:true};
}
export function diplomaticProposalMarkup(s,p,{buttons=true,travellers=[],arrivals=[]}={}){
 const own=playerFaction(s),other=p.factions.find(f=>f!==own),otherName=FACTIONS[other].name;
 const assessment=evaluateDiplomaticProposal(s,p,own),status=proposalState(s,p,own);
 const openOffer=(status.decision||status.waiting||p.status==='approved')&&!status.expired;
 const action=buttons&&status.decision&&isCampaignPlanning(s);
 const revise=buttons&&status.waiting&&!diplomaticReplyError(s,p);
 const title=p.initial?otherName:diplomaticOfferTitle(p,own,otherName);
 const goal=diplomaticProposalLabel(p,own,{showSource:false});
 const escrowNote=c=>{const held=(p.escrow||[]).find(e=>e.clauseId===c.id&&e.faction===own&&e.kind==='gold')?.amount||0;return held>0?`<small>已扣出预留 ${fmt(held)} 金</small>`:'';};
 const clauseStatus=c=>{
  if(c.status!=='waiting')return statuses[c.status]||c.status;
  if(c.after?.some(id=>!['active','done'].includes(p.clauses.find(x=>x.id===id)?.status)))return '待前置交付';
  if(c.kind==='gold')return '待划付';
  return ['grain','manpower','prisoner'].includes(c.kind)?'待交付':statuses.waiting;
 };
 const side=f=>p.clauses.filter(c=>c.from===f).map(c=>`<li>${esc(diplomaticClauseText(s,c))}${!c.status&&c.after?.length?'<small>前置交付后生效</small>':''}${c.status?`<small>${clauseStatus(c)}${c.amount?' · '+fmt(c.delivered)+' / '+fmt(c.amount):''}${c.untilDay?' · 至'+campaignDate(s,{day:c.untilDay}):''}${c.overdue?' · 债务逾期':''}</small>`:''}${escrowNote(c)}${c.cityId?`<button class="dispatch-link" data-action="campaign-info-detail" data-kind="city" data-id="${esc(c.cityId)}">查看城市</button>`:''}${c.officerId?`<button class="dispatch-link" data-action="campaign-info-detail" data-kind="officer" data-id="${esc(c.officerId)}">查看武将</button>`:''}${c.armyId?`<button class="dispatch-link" data-action="campaign-info-detail" data-kind="army" data-id="${esc(c.armyId)}">查看军团</button>`:''}</li>`).join('');
 const summary=f=>{
  const clauses=p.clauses.filter(c=>c.from===f);
  if(clauses.length>1){
   const symbols={gold:'coin',grain:'grain',manpower:'people',city:'home',peace:'flag',nonaggression:'bond',alliance:'bond',trade:'coin',tradePass:'transfer',envoyPass:'scroll',militaryPass:'sword',supply:'grain',declare:'sword',deploy:'sword',withdraw:'transfer',intelligence:'map'};
   const table={title:f===own?'我方给予':'对方给予',columns:['条款','生效条件'],rows:clauses.map(c=>[diplomaticClauseText(s,c),c.after?.length?'前置交付后生效':'—'])};
   return '<span class="decision-terms">'+clauses.map((c,i)=>{
    const [text,condition]=table.rows[i];
    return decisionItem({symbol:symbols[c.kind]||'scroll',person:c.kind==='prisoner'?OFFICER_BY_ID[c.officerId]:null,
     title:text,label:text+(c.after?.length?'（交付后）':''),facts:[['收支地点',mapNode(s,p.sites[f])?.name||'—'],...(c.after?.length?[['生效条件',condition]]:[])],table});
   }).join('')+'</span>';
  }
  const c=clauses[0];if(!c)return '无';
  if(c.kind==='gold'&&c.gift&&!c.after?.length&&!c.deferred&&!c.milestone)return fmt(c.amount)+' 金';
  return esc(diplomaticClauseText(s,c))+(c.after?.length?'（前置交付后生效）':'');
 };
 const approvalError=action?diplomaticApprovalError(s,p.id,p.version):null;
 const warning=approvalError||p.failure||p.clauses.some(c=>c.overdue)&&'债务逾期';
 const journeys=travellers.filter(u=>u.mission.projectId===p.id&&u.mission.faction===own).map(u=>`<p>${esc(u.name)} · ${esc(journeyStatus(s,u.mission))}</p>`).join('');
 const returned=arrivals.map(n=>`<p>${esc(OFFICER_BY_ID[n.officerId]?.name)}已返回${esc(mapNode(s,n.cityId)?.name)} · ${campaignDate(s,{day:n.day})}</p>`).join('');
 const submission=p.goal==='submission',yielding=submission&&own===p.factions[1];
 const limits=submission&&openOffer?submissionRequirements(OFFICER_BY_ID[p.clauses[1].patron],OFFICER_BY_ID[p.clauses[1].lord]):null;
 const approveButton=`<button class="button ${yielding?'secondary':'primary'}" data-action="diplomacy-approve" data-proposal="${p.id}" data-version="${p.version}" ${approvalError?'disabled':''}>${yielding?'确认归附并结束本局':submission?'批准受降':'批准'}</button>`;
 const approval=yielding?`<details class="decision-details"><summary>同意归附</summary>${approveButton}</details>`:approveButton;
 const changeButtons=`<button class="button secondary" data-action="diplomacy-renegotiate" data-proposal="${p.id}">交涉</button><button class="button secondary" data-action="diplomacy-reject" data-proposal="${p.id}">否决</button>`;
 const terms=f=>`<section><h4>${f===own?'我方':'对方'}给予</h4><p class="diplomatic-settlement-site">收支地点：${esc(mapNode(s,p.sites[f])?.name)}</p><ul>${side(f)||'<li>无</li>'}</ul></section>`;
 return `<article class="diplomatic-proposal${action?' needs-approval':''}" data-diplomatic-proposal="${p.id}">
  <header><h3>${esc(title)}</h3><b>${status.decision?esc(goal):status.label}</b></header>
  ${openOffer?`<div class="diplomatic-offer-summary">
   <p><b>我方给予</b>${summary(own)}</p><p><b>对方给予</b>${summary(other)}</p>
  </div><p>截止日期　${campaignDate(s,{day:p.expiresDay})}</p>`:''}
  ${warning?`<p class="decision-risk" role="status">${esc(warning)}</p>`:''}
  ${limits?`<p>签署复核　劝降方与守方相比，${submissionThresholds(limits)}。</p><p class="decision-risk" role="status">${yielding?'一旦签署，我方交出全部城池和军团，本局以失败结束。':'签署时从君主城扣除安置费，受降后'+SUBMISSION_TERMS.integrationDays+'天内不能再次劝降。'}旧臣可能辞官。归附方的盟约终止，盟友仍独立。</p>`:''}
  ${action?`<div class="diplomatic-decisions">${approval}${changeButtons}</div>`:''}
  <details class="decision-details diplomatic-clause-details"><summary>条款与进度</summary>
   ${journeys}${returned}
   ${p.factions[0]===own&&p.introduction?`<p>${esc(opportunityReceipt(p.introduction))}</p>`:''}
   ${status.decision?'':`<p>事项　${esc(goal)}</p>`}
   ${p.initial?'':`<p class="diplomatic-officer">${p.factions[0]===own?'我方使臣':'对方使臣'}　${esc(OFFICER_BY_ID[p.officerId]?.name)}</p>`}
   <p>提议日期　${campaignDate(s,{day:p.createdDay})}</p>
   <div class="diplomatic-terms">${terms(own)}${terms(other)}</div><p>${esc(assessment.reason)}</p>
   ${revise?`<p>交涉将撤回本次批准，否决将结束谈判。</p><div class="diplomatic-decisions">${changeButtons}</div>`:''}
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
 const current=assigned.map(a=>{
  const row=people.get(a.officerId),u=row?.unit||OFFICER_BY_ID[a.officerId],m=u.mission;
  const p=d.proposals.find(p=>p.id===a.projectId)||d.contracts.find(p=>p.id===a.projectId);
  let status=p?proposalState(s,p,own).label:a.waiting;
  if(m?.type==='diplomacy'&&(m.blocked||m.phase==='return'||m.purpose!=='envoy'))status=journeyStatus(s,m);
  else if(!m&&a.waiting==='已返城'&&row?.location===a.homeCity)status='已返回'+mapNode(s,a.homeCity).name;
  return `<p><button class="personnel-name" data-action="campaign-info-detail" data-kind="officer" data-id="${a.officerId}">${esc(u.name)}</button> · ${esc(status)} <button class="button secondary" data-action="diplomacy-dismiss" data-officer="${a.officerId}" ${editable?'':'disabled'}>召回</button></p>`;}).join('')||'<p>未委任负责人</p>';
 return `<section class="diplomatic-direction" data-envoy-direction="${key}"><h3>${def.name}</h3>${current}${assignmentField('diplomacy-city-'+key+'-button','派出城市',city?.name,{kind:'diplomacy-city',direction:key,disabled:!editable,selection:city?.id})}<input type="hidden" id="diplomacy-city-${key}" value="${esc(city?.id||'')}">${assignmentField('diplomacy-officer-'+key+'-button','执行人',officer?.unit.name,{kind:'diplomacy-officer',direction:key,disabled:!editable||!city,selection:officer?.unit.id})}<input type="hidden" id="diplomacy-officer-${key}" value="${esc(officer?.unit.id||'')}">${city&&!candidates.length?'<p>本城暂无可委任人员</p>':''}${officer?`${orderWarning(s,{kind:'diplomacy',direction:key,cityId:city.id,officerIds:[officer.unit.id]})}<dl class="info-fields"><div><dt>任职</dt><dd>${esc(people.get(officer.unit.id)?.duty||'空闲')}</dd></div><div><dt>事务</dt><dd>${officerWorkMarkup(s,officer.unit.id)}</dd></div></dl>`:''}<button class="button secondary" data-action="diplomacy-assign" data-direction="${key}" ${editable&&officer?'':'disabled'}>委任</button></section>`;
}
const treatyIntent={
 contain:'共同强敌压境时，可约定60天互不侵犯，双方均不援助该敌。',
 alliance:'180天互不侵犯并限制援敌。折冲使臣可提议派兵协防。请对方出兵须另谈。',
 aid:'若约定酬金，援军抵达后支付。',
 intelligence:'互换近60天亲察的共同敌军驻兵数，缺少新报则不交换。'
};
export function diplomaticPlanPreview(s,goal,target){
 const own=playerFaction(s),d=s.campaign.diplomacy,policy=d.policies[own];
 const direction=Object.keys(DIRECTIONS).find(key=>diplomaticGoalsByDirection[key].includes(goal));
 const assigned=d.assignments.filter(a=>a.faction===own&&!a.dismissed&&(!direction||a.direction===direction));
 const changed=goal!==policy.goal||(target||null)!==(policy.target||null);
 const relation=target?`与${FACTIONS[target]?.name}交情 ${diplomaticRelation(s,own,target)}。`:'';
 const error=target&&diplomaticAccessError(s,{goal,factions:[own,target],clauses:[]});
 if(goal==='submission'){
  const check=target&&submissionOutlook(s,intelligenceWorld(s,own),context(s,own),context(s,target,own));
  const status=!target?'劝降“可议”邻国，须有交战压境、近期夺城或新君初立的时机。':
   check.error?check.error+'。':check.reason+'。预计安置费 '+fmt(check.amount)+' 金。';
  const ruler=target&&OFFICER_BY_ID[factionLord(s,target)]?.name;
  const limits=check&&!check.limits.error?'签署时与对方相比，我方须有'+submissionThresholds(check.limits)+'。':'';
  const hint=(ruler?'对方君主为'+ruler+'。':'')+status+limits+'签署后对方交出全境，盟友仍独立。'+(changed?'目标未保存。':'')+(assigned.length?'交涉使臣将择机出使。':'尚未委任交涉使臣。');
  return {direction,changed,error,hint};
 }
 const role=direction?DIRECTIONS[direction].name:'';
 const staffing=assigned.length?(role?`${role}使臣 ${assigned.length} 人，方案由你批准。`:'使臣洽谈，方案由你批准。'):`尚未委任${role}使臣。`;
 const intent=balanceOutlook(s,own,target,goal)||treatyIntent[goal]||'';
 return {direction,changed,error,hint:relation+intent+(error?`${error}。`:(changed?'目标未保存。':'')+staffing)};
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
 const editable=isCampaignPlanning(s)&&isPlayerControlled(s,own);
 const assigned=d.assignments.filter(a=>a.faction===own&&!a.dismissed);
 const people=new Map(campaignOfficers(s).map(r=>[r.unit.id,r]));
 const travellers=[...people.values()].map(row=>row.unit).filter(u=>u.mission?.type==='diplomacy');
 const returned=new Map();
 for(const n of activityByFaction(s.campaign.activity?.nodes||[],own)){
  if(n.category!=='diplomacy'||n.phase!=='returned-home')continue;
  const id=n.result.proposalId;if(!returned.has(id))returned.set(id,[]);
  returned.get(id).push(n);
 }
 const proposal=p=>diplomaticProposalMarkup(s,p,{travellers,arrivals:returned.get(p.id)});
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
 const locked=d.contracts.flatMap(p=>p.escrow).filter(e=>e.faction===own&&e.kind==='gold').reduce((n,e)=>n+e.amount,0);
 const risks=contracts.filter(p=>p.failure||p.clauses.some(c=>c.overdue)).map(p=>`<p class="decision-risk" role="status">${esc(FACTIONS[p.factions.find(f=>f!==own)]?.name)}：${esc(p.failure||'债务逾期')}</p>`).join('');
 const orders=d.orders.filter(q=>q.faction===own),after=orders.length?`<section class="strategy-ledger pending-orders"><h3>返城后安排 · ${orders.length}</h3>${orders.map(q=>`<article><div><b>${esc(strategicOrderLabel(s,q.command))}</b><small>${campaignDate(s,{day:q.requestedDay})} · ${q.choice==='now'?'召回中':'待返城'}</small>${q.officerIds.map(id=>{
  const u=people.get(id)?.unit;
  return officerItem(u||OFFICER_BY_ID[id],[['当前',u?.mission?journeyStatus(s,u.mission):'等待同行武将'],['返城后',strategicOrderLabel(s,q.command)]],{portraitOnly:true});
 }).join('')}</div><button class="button secondary" data-action="diplomacy-cancel-order" data-order="${q.id}" ${editable?'':'disabled'}>取消安排</button></article>`).join('')}</section>`:'';
 const plan=editable&&diplomaticPlanPreview(s,draft['diplomacy-goal']||policy.goal,draft['diplomacy-target']??policy.target);
 const nextDay=nextCampaignPlanningDay(s.campaign.day);
 const replyTime=editable?'':`<p>${campaignDate(s,{day:nextDay})}旬初筹划时可答复。</p>`;
 const incoming=pending.some(p=>p.factions[0]!==own);
 const readonly=s.finished?'本局已结束。':s.campaign.allAI?'观战中。':'下一旬筹划时可调整目标和委任使臣。';
 const budgets=`<details class="diplomatic-budget-settings"><summary>经费与留存</summary><p>${esc(c?.name||'君主未驻城')} · 已锁定金 ${fmt(locked)}</p><div class="diplomatic-budgets">${[['feeBudget','每旬行资'],['goldReserve','保留金'],['grainReserve','保留粮'],['manpowerReserve','保留预备兵']].map(([key,name])=>`<label class="strategy-field">${name}<input id="diplomacy-${key}" type="number" min="0" step="1" value="${policy[key]}" ${editable?'':'disabled'}></label>`).join('')}</div><button class="button secondary" data-action="diplomacy-budget" ${editable?'':'disabled'}>保存</button></details>`;
 return `<section class="diplomacy-panel">
  ${pending.length?`<section class="diplomatic-pending">
   <h3>${editable?'待你答复':'待旬初答复'}（${pending.length}）</h3>
   ${replyTime}${incoming?'<p>答复来使无需委任使臣。</p>':''}
   ${pending.map(proposal).join('')}
  </section>`:''}
  ${!c?'<p class="decision-risk">君主在外，已有方案可按原收支城审批。新方案须等君主驻城。</p>':''}
  ${waiting.length?`<section class="diplomatic-waiting"><h3>等待结果（${waiting.length}）</h3>${waiting.map(proposal).join('')}</section>`:''}
  ${diplomaticRelationsMarkup(s)}
  <section class="diplomatic-policy">
   <h3>${editable?'安排出使':'我方出使'}</h3>
   ${opportunityPanel(s,{envoys:true})}
   ${editable?diplomaticGoals(policy):''}
   <p class="diplomatic-hint" role="status">${esc(editable?plan.hint:readonly)}</p>
   <details class="diplomatic-staff"><summary>${editable?'委任使臣':'查看使臣'}（${assigned.length} 人）</summary><div class="diplomatic-directions">${directions}</div></details>
  </section>
  ${budgets}${after}
  ${running.length?`<section class="diplomatic-running"><h3>接洽中（${running.length}）</h3>${running.map(proposal).join('')}</section>`:''}
  ${risks}
  <details class="diplomatic-contracts"><summary>条约与履约（${contracts.length}）</summary>${contracts.map(proposal).join('')||'<p>暂无条约</p>'}</details>
  <details class="diplomatic-history"><summary>接洽记录（${history.length}）</summary>${history.map(proposal).join('')||'<p>暂无记录</p>'}</details>
 </section>`;
}
