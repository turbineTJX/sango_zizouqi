import {proposedPay} from './talent-view.mjs';
import {decisionItem} from './decision-items.mjs';
import {campaignDate} from './national-scenarios.mjs';
import {pendingDomesticProposals,domesticProposalSummary,domesticProposalConflicts,domesticProposalApprovalError,ACTIONS} from './domestic.mjs';
import {decisionFacts} from './decision-summary-view.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function visibleDomesticProposals(s,{cityId=null,actionKey=''}={}){
 return pendingDomesticProposals(s).filter(a=>(!cityId||a.cityId===cityId)&&(!actionKey||a.proposal.pick.key===actionKey));
}
export function domesticApprovalMarkup(s,{cityId=null,actionKey=''}={}){
 const all=visibleDomesticProposals(s,{cityId}),proposals=actionKey?all.filter(a=>a.proposal.pick.key===actionKey):all;
 if(!all.length)return '<section class="domestic-proposals domestic-proposals-empty"><p class="strategy-muted">暂无资源冲突提案</p></section>';
 const rows=proposals.map(a=>{
  const conflicts=domesticProposalConflicts(s,a);
  return {a,conflicts,error:domesticProposalApprovalError(s,a,conflicts)};
 });
 const ready=rows.filter(row=>!row.error);
 const costsText=items=>['gold','grain','manpower'].map(key=>[({gold:'金',grain:'粮',manpower:'预备兵'})[key],items.reduce((sum,{a})=>sum+(a.proposal.expenses[key]||0),0)]).filter(([,amount])=>amount>0).map(([label,amount])=>`${label} ${amount.toLocaleString('zh-CN')}`).join(' · ')||'无';
 const totalText=costsText(rows)+(ready.length&&ready.length<rows.length?'，其中可办 '+costsText(ready):'');
 const counts=new Map();
 for(const {proposal:{pick}} of all)counts.set(pick.key,(counts.get(pick.key)||0)+1);
 if(actionKey&&!counts.has(actionKey))counts.set(actionKey,0);
 const separate=proposals.some(a=>a.cityId!==proposals[0].cityId);
 const totals=proposals.length?`<p class="proposal-total">本页拟支用：${esc(totalText)}${separate?'（各城分别支付）':''}</p>`:'';
 const filter=`<label>提案类型 <select data-domestic-proposal-filter aria-label="提案类型"><option value="">全部 · ${all.length}</option>${[...counts].map(([key,count])=>`<option value="${esc(key)}" ${key===actionKey?'selected':''}>${esc(ACTIONS[key]?.name||key)} · ${count}</option>`).join('')}</select></label>`;
 return `<section class="domestic-proposals">${filter}<header><h3>资源冲突</h3><div class="domestic-proposal-actions"><button class="button secondary" data-action="domestic-proposal-reject-page" data-city="${esc(cityId||'')}" data-proposal-action="${esc(actionKey)}" ${proposals.length?'':'disabled'}>暂缓本页 · ${proposals.length}</button><button class="button secondary" data-action="domestic-proposal-approve-page" data-city="${esc(cityId||'')}" data-proposal-action="${esc(actionKey)}" data-proposal-ids="${ready.map(({a})=>a.proposal.id).join(',')}" ${ready.length?'':'disabled'}>同意可办 · ${ready.length}</button></div></header>${totals}${rows.map(({a,conflicts,error})=>{
  const shortages=conflicts.map(x=>[({gold:'金',grain:'粮',manpower:'预备兵'})[x.key],x.needed,Math.floor(x.available),Math.ceil(x.shortage)]);
  const conflictText=shortages.map(([label,need,have,missing])=>decisionItem({
   symbol:({金:'coin',粮:'grain',预备兵:'people'})[label],title:label+'不足',label:'缺 '+missing+' '+label,
   facts:[['需要',need],['可用',have],['缺口',missing]],table:{title:'资源缺口',columns:['资源','需要','可用','缺口'],rows:shortages}
  })).join('');
  const p=a.proposal,offer=proposedPay(s,p.pick),summary=domesticProposalSummary(s,a),costs=Object.entries(summary.expenses).filter(([,n])=>n>0).map(([key,n])=>[({gold:'费用 · 金',grain:'支用 · 粮',manpower:p.pick.recruitMode==='replenish'?'预留 · 预备兵':'支用 · 预备兵'})[key],n.toLocaleString('zh-CN')]);
  return `<article class="domestic-proposal" data-domestic-proposal="${p.id}" aria-labelledby="proposal-title-${p.id}"><header class="proposal-heading"><div><small>${esc(summary.site)} · ${campaignDate(s,{day:p.createdDay})}</small><h4 id="proposal-title-${p.id}">${esc(summary.name)}${summary.target?` · ${esc(summary.target)}`:''}</h4></div><span class="proposal-officer"><span class="proposal-portrait" data-art-portrait="${esc(a.officerId)}"><span>${esc(summary.officer.slice(-1))}</span></span>${esc(summary.officer)}</span></header>${decisionFacts([...(summary.method?[['办理方式',summary.method]]:[]),...costs,...(offer?[['拟授官阶',offer[0]],['签约后月俸',offer[1]]]:[]),...(!costs.length?[['费用','无']]:[]),['耗时',summary.days+' 天'],['成功率',summary.confidence]])}${error?`<p class="decision-risk">${conflictText||esc(error)}</p>`:''}${conflicts.length?`<button class="button secondary" data-action="campaign-info-detail" data-kind="city" data-id="${esc(a.cityId)}" data-page="收支预算">收支预算</button>`:''}${summary.effect?`<p class="proposal-effect">${esc(summary.effect)}</p>`:''}${summary.saleFee?`<p class="decision-risk">成交手续费 ${summary.saleFee} 金</p>`:''}<div class="domestic-proposal-actions"><button class="button secondary" data-action="domestic-proposal-reject" data-proposal="${p.id}">暂缓</button><button class="button primary" data-action="domestic-proposal-approve" data-proposal="${p.id}" ${error?'disabled':''}>同意</button></div></article>`;
 }).join('')||'<p class="strategy-muted">暂无待处理提案</p>'}</section>`;
}
