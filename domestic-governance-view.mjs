import {officerFace} from './page-visuals.mjs';
import {capacityLine} from './visual-metrics.mjs';
import {columnHeaders} from './column-help.mjs';
import {opportunityPanel} from './city-opportunities-view.mjs';
import {availableOpportunity,opportunityBenefit,opportunitySource,opportunityReceipt} from './city-opportunities.mjs';
import {remainingDaysText} from './number-rules.mjs';
import {governorApprover} from './city-governance.mjs';
import {supervisionProfile,supervisionLabel,supervisedChance,projectedSupervisionRate} from './governor-supervision.mjs';
import {CITY_FOCUS,cityFocus,domesticWaitingStatus,staffingCoverage} from './domestic-staffing.mjs';
import {cityPersonnel} from './city-personnel.mjs';

import {playerFaction} from './player-faction.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {DIRECTIONS,ACTIONS,TECHS,actionName,domesticConfidence,recruitmentPlanText} from './domestic.mjs';
import {effectiveDomesticChance} from './domestic-incidents.mjs';
import {detailLink} from './ui-detail-table.mjs';
import {buildingSiteName} from './metropolitan-areas.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Math.ceil(n).toLocaleString('zh-CN');
const cityLink=c=>`<button class="personnel-name" data-action="campaign-info-detail" data-kind="city" data-id="${esc(c.id)}" data-page="收支预算" aria-label="${esc(c.name)}收支预算">预算</button>`;
export function governorApprovalControl(s,c){
 const enabled=!!governorApprover(s,c),disabled=s.finished||s.campaign.allAI||c.owner!==playerFaction(s)||!c.governor;
 return `<button class="button secondary" data-action="domestic-governor-approval" data-city="${esc(c.id)}" role="switch" aria-label="${esc(c.name)}太守审批" aria-checked="${enabled}" ${disabled?'disabled':''}>${enabled?'收回审批':'委托太守审批'}</button>`;
}
export function staffingSummary(s,priorities,editable){
 const {total,appointed,covered}=staffingCoverage(s,playerFaction(s));
 const directions=Object.keys(DIRECTIONS).map(key=>{
  return `<button type="button" data-action="faction-priority-first" data-direction="${key}" aria-pressed="${key===priorities[0]}" ${editable?'':'disabled'}><b>${DIRECTIONS[key]}</b><span>${covered(key)}/${total}城${capacityLine(covered(key),total)}</span></button>`;
 });
 return `<section class="staffing-summary">
  <header><h3 id="staffing-heading">补缺优先</h3><span role="status">已委任 <b>${appointed}</b> 人</span><button class="button primary" data-action="faction-appoint" ${editable?'':'disabled'}>统一委任</button></header>
  <div role="group" aria-labelledby="staffing-heading">${directions.join('')}</div>
 </section>`;
}
export function domesticGovernanceMarkup(s,{cityId=null,query=''}={}){
 const cities=s.cities.filter(c=>c.citySize!=='small'&&c.owner===playerFaction(s)&&(!cityId||c.id===cityId));
 const editable=s.campaign.phase==='planning'&&!s.finished&&!s.campaign.allAI;
 const focusCell=c=>{
  const modes=Object.entries(CITY_FOCUS).map(([key,label])=>`<option value="${key}" ${cityFocus(c)===key?'selected':''}>${label}</option>`).join('');
  const jobs=s.campaign.domestic.assignments.filter(a=>a.cityId===c.id),manual=jobs.filter(a=>!a.automatic).length;
  return `<td><select aria-label="${esc(c.name)}内政重心" data-city-focus="${esc(c.id)}" ${editable?'':'disabled'}>${modes}</select></td><td><button class="personnel-name" data-action="affairs-city" data-town="${esc(c.id)}" aria-label="${esc(c.name)}委任">委任</button></td><td title="手动 ${manual} 人，自动 ${jobs.length-manual} 人">${jobs.length||cityPersonnel(s,c.id).length?manual+' / '+(jobs.length-manual):'无驻将'}</td>`;
 };
 const filter=!cityId&&cities.length>5?`<input type="search" data-focus-filter aria-label="查找城市" placeholder="查找城市" value="${esc(query)}">`:'';
 const matches=c=>!filter||c.name.includes(query.trim());
 const header=cityId?'<h3>城市审批</h3>':`<header class="focus-heading"><h3>城市重心与审批</h3>${filter}</header>`;
 return `<section class="domestic-governance">${opportunityPanel(s,{cityId})}${header}<div class="personnel-table-wrap"><table class="personnel-table"><thead><tr>${columnHeaders(['城市',...(cityId?[]:[
  ['内政重心','为本城优先补充所选方向的人手。军事同时照顾军务和武备，手动指定的负责人优先保留。'],
  ['人选','打开本城委任，逐项查看担当武将或手动换人。'],
  ['手动 / 自动','左边是手动委任的负责人数量，右边是自动分配的数量。只统计当前内政岗位。']
 ]),'太守',['审批委托','委托后由太守处理本城内政提案。收回后由你裁决，太守的增收和督办仍然有效。'],['收支','打开该城预算，核对未来一旬的支出、预留和结余，再决定内政重心。']])}</tr></thead><tbody>${cities.map(c=>`<tr data-focus-city-name="${esc(c.name)}" ${matches(c)?'':'hidden'}><td>${esc(c.name)}</td>${cityId?'':focusCell(c)}<td>${OFFICER_BY_ID[c.governor]?officerFace(c.governor,OFFICER_BY_ID[c.governor].name,true):'未任命'}</td><td>${governorApprovalControl(s,c)}</td><td>${cityLink(c)}</td></tr>`).join('')}</tbody></table></div><p data-focus-empty ${cities.some(matches)?'hidden':''}>没有符合条件的城市</p></section>`;
}
export function domesticWorkLink(s,c,a,label){
 const detail=domesticWorkDetails(s,c,a);
 return detail?detailLink(detail.title,[{name:detail.title,rows:detail.rows}],label||detail.title):'—';
}
export function domesticWorkDetails(s,c,a){
 const x=a.action,p=a.proposal,pick=x||p?.pick;
 if(!pick)return null;
 const title=actionName(c,pick.key),target=TECHS[pick.targetId]?.name||OFFICER_BY_ID[pick.targetId]?.name;
 const rows=[
  ['办理人','',OFFICER_BY_ID[a.officerId]?.name],
  ['地点','',buildingSiteName(s,x?.siteId||p?.siteId||c.id)],
  ...(target?[['目标','',target]]:[]),
  [x?'剩余时间':'预计耗时','',remainingDaysText(x?.remaining??p.days)+' 天'],
  [x?'已付费用':'拟付费用','',fmt(pick.cost)+' 金']
 ];
 const profile=supervisionProfile(s,c,a.officerId,pick),rate=projectedSupervisionRate(pick,profile);
 const chance=x?effectiveDomesticChance(s,a):pick.chance;
 if(x)rows.push(['成功率','',domesticConfidence(supervisedChance(pick,chance,rate))]);
 if(x?.assistance)rows.push(['已用机会','',opportunityReceipt(x.assistance)]);
 else{
  const lead=availableOpportunity(s,c,a.officerId,ACTIONS[pick.key].kind);
  if(lead&&!x?.paused&&(x?.remaining??p?.days)>1)rows.push(['可用机会','',opportunitySource(lead)+'，'+opportunityBenefit(lead)]);
 }
 if(profile&&!x?.paused){
  rows.push([profile.officerId===c.governor?'督办太守':'督办都督','',OFFICER_BY_ID[profile.officerId].name],
   ['当前督办','',supervisionLabel(profile,{...pick,chance})]);
 }
 for(const r of x?.supervision||[])rows.push([OFFICER_BY_ID[r.officerId].name+'已督办','',r.days+' 天']);
 if(ACTIONS[pick.key].kind==='heal')rows.push(['完成时支用','','200 粮']);
 if(pick.key==='sell')rows.push(['成交时支用','',fmt(pick.amount)+' 粮'],['成交手续费','',fmt(ACTIONS.sell.cost)+' 金']);
 if(pick.recruitMode)rows.push(['计划','',recruitmentPlanText(pick)]);
 if(pick.recruitMode==='replenish'){
  rows.push(['预留兵力','',fmt(pick.amount)+' 预备兵']);
  for(const r of x?.recipients||[])rows.push(['拟补部队','',OFFICER_BY_ID[r.id].name+' '+fmt(r.amount)+' 人']);
 }
 rows.push(['状态','',x?x.paused?'暂停':'办理中':'待裁决']);
 return {title,rows};
}
export function domesticWorkMarkup(s,{cityId=null}={}){
 const cities=s.cities.filter(c=>c.citySize!=='small'&&c.owner===playerFaction(s)&&(!cityId||c.id===cityId)&&!governorApprover(s,c));
 const rows=cities.flatMap(c=>s.campaign.domestic.assignments.filter(a=>a.cityId===c.id).map(a=>{
  const x=a.action,p=a.proposal,pick=x||p?.pick;
  const costs=pick?(x?'已付 ':'拟付 ')+fmt(pick.cost)+' 金':'—';
  const days=x?remainingDaysText(x.remaining)+' 天':p?fmt(p.days)+' 天':'—';
  const status=x?(x.paused?'暂停':'办理中'):p?'待裁决':domesticWaitingStatus(a.waiting);
  return `<tr data-domestic-work="${esc(a.officerId)}"><td>${esc(c.name)}</td><td><button class="personnel-name" data-action="campaign-person-detail" data-officer="${esc(a.officerId)}">${officerFace(a.officerId,OFFICER_BY_ID[a.officerId]?.name,true)}</button></td><td>${esc(DIRECTIONS[a.direction])}${a.automatic?' · 自动':''}</td><td>${domesticWorkLink(s,c,a)}</td><td>${esc(status)}</td><td>${esc(costs)}</td><td>${esc(days)}</td></tr>`;
 }));
 if(!cities.length)return '';
 return `<section class="domestic-work-overview"><h3>人员事务</h3><div class="personnel-table-wrap"><table class="personnel-table"><thead><tr>${columnHeaders(['城市','姓名','任职','事务','状态',['费用','已付是开办时已经支出的金，拟付是提案获批后才需支付的金。'],['剩余／耗时','在办事务显示剩余工作天数，待裁提案显示预计总工期。']])}</tr></thead><tbody>${rows.join('')||'<tr><td colspan="7">暂无已委任的内政负责人</td></tr>'}</tbody></table></div></section>`;
}
