import {icon} from './ui-icons.mjs';
import {technologyUseText,linkedTechnology,cityLeadUse} from './technology-opportunities.mjs';
import {localOpportunities,opportunityName,opportunityReady,opportunityEnd,opportunityUse} from './city-opportunities.mjs';
import {playerFaction} from './player-faction.mjs';
import {decisionItem} from './decision-items.mjs';
import {listDetail} from './ui-detail-table.mjs';
import {progressText} from './number-rules.mjs';
import {buildingSiteName} from './metropolitan-areas.mjs';
import {TECHS,TECHNOLOGY_BRANCHES,TECHNOLOGY_AFFINITIES,cityTechnologyProfile,technologyAllowed,technologyRequirements,technologyConditions,knowsTechnology,localTechnologies,cityVisionRadius} from './city-technology.mjs';
import {researchDailyRate,besieged} from './domestic.mjs';
import {technologyResearchStaff} from './technology-research-staff.mjs';
import {TROOP_DESIGNS} from './data/design/troops.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct=progressText;
const techMarks={complete:'check',researching:'research',foreign:'city',locked:'lock',ready:'play'};
const term=(symbol,label)=>`<span class="metric-label" title="${label}">${icon(symbol)}<span class="metric-caption">${label}</span></span>`;
function fields(pairs,kind=''){
 return `<dl class="technology-fields ${kind}">${pairs.map(([label,value])=>`<div><dt>${label==='费用'?term('coin',label):label==='基准工期'?term('time',label):esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
}
const requirements=(title,items,kind='')=>`<section class="technology-conditions ${kind}"><b>${title}</b><ul>${items.map(item=>`<li>${esc(item)}</li>`).join('')}</ul></section>`;
export function technologyMarkup(s,c){
 const profile=cityTechnologyProfile(c);if(!c?.domestic||!profile)return '';
 const active=c.domestic.research,assignment=s.campaign.domestic.assignments.find(a=>a.cityId===c.id&&a.action?.targetId===active?.type&&a.direction==='technology'),rate=assignment?researchDailyRate(s,c,assignment):0;
 const halted=active&&(besieged(s,c.id)||assignment?.action.paused),days=active&&rate>0?Math.ceil((100-active.progress)/rate):null;
 const leads=c.owner===playerFaction(s)?localOpportunities(s,c):[];
 const card=id=>{
  const t=TECHS[id],known=knowsTechnology(c,id),allowed=technologyAllowed(c,id),researching=active?.type===id,reasons=known||researching?[]:technologyRequirements(c,id,{researchers:technologyResearchStaff(s,c)}),state=known?'complete':researching?'researching':!allowed?'foreign':reasons.length?'locked':'ready';
  const lead=leads.find(o=>linkedTechnology(o.kind)===id);
  const link=lead&&cityLeadUse(c,lead.kind);
  const status=lead&&(opportunityReady(lead,s.campaign.day)?'余'+(opportunityEnd(lead)-s.campaign.day+1)+'天':'下旬起');
  const use=link?opportunityUse(lead)+'或'+link.use:known?'瞭望塔停用':'研成前仅限原用途';
  return `<article class="technology-node is-${state}" data-technology="${id}" data-technology-state="${state}">
   <div class="technology-node-title"><b>${esc(t.name)}</b><span class="metric-label">${icon(researching&&halted?'pause':techMarks[state])}${known?'已掌握':researching?(halted?'已暂停':'研究中'):!allowed?'本城无资质':reasons.length?'条件未满足':'可研究'}</span></div>
   ${t.prerequisites.length?`<small class="technology-parent">前置 ${t.prerequisites.map(p=>decisionItem({symbol:knowsTechnology(c,p)?'check':'scroll',label:TECHS[p].name,title:TECHS[p].name,
    facts:[['状态',knowsTechnology(c,p)?'已掌握':'未掌握'],['效果',TECHS[p].description]]})).join('')}</small>`:''}
   ${fields([['费用',t.cost+'金'],['基准工期',t.days+'天']])}
   ${lead?fields([['机会',opportunityName(lead)],['时限',status],['用途',use]],'technology-opportunity'):''}
   <details><summary>详情</summary><p>${esc(t.description)}</p>
   ${technologyUseText(id)?`<b>本城配合</b><p>${esc(technologyUseText(id))}</p>`:''}
   <div class="technology-node-title">研制条件 ${listDetail(t.name+'研制条件',['条件'],technologyConditions(id,c).map(v=>[v]),'项','全部条件')}</div>
   ${reasons.length?requirements('当前缺少',reasons,'technology-missing'):''}</details>
  </article>`;
 };
 const local=localTechnologies(c),others=Object.keys(TECHS).filter(id=>!technologyAllowed(c,id));
 const profileField=(keys,field)=>keys.map(key=>{
  const troop=field==='troopId',name=troop?TROOP_DESIGNS[key].name:TECHNOLOGY_AFFINITIES[key];
  const related=local.filter(id=>TECHS[id][field]===key).map(id=>TECHS[id].name);
  return decisionItem({symbol:troop?'sword':({trade:'coin',farming:'grain',garrison:'flag',craft:'gear',water:'wind',frontier:'pennant'})[key],
   title:name,label:name,facts:[['相关科技',related.join('、')||'无']]});
 }).join('')||'无';
 const progress=active?`<div class="technology-progress" role="status">
   <div class="technology-node-title"><b>${esc(TECHS[active.type].name)}</b><span>${pct(active.progress)}%</span></div>
   <progress max="100" value="${pct(active.progress)}" aria-label="${esc(TECHS[active.type].name)}研究进度"></progress>
   ${fields([['已研究',active.workedDays+'个工作日'],['已付',active.spent+'金'],['进展',halted?(besieged(s,c.id)?'围城暂停':'已暂停'):!assignment?'待负责人':days===null?'研制受阻':`预计还需${days}个工作日`]])}
  </div>`:'<p class="technology-help">暂无研究项目</p>';
 const watch=c.domestic.watchtowerPosition;
 const tower=cityVisionRadius(c,0)>0?fields([['瞭望塔','持续警戒'],...(watch?[['位置',buildingSiteName(s,watch.siteId)]]:[]),['视野半径',cityVisionRadius(c,0)]],'technology-tower'):'';
 return `<section class="domestic-tech technology-tree" data-city-technology="${esc(c.id)}">
  <dl class="technology-profile technology-fields">
   <div><dt>科技方向</dt><dd>${profileField(profile.affinities,'affinity')}</dd></div>
   <div><dt>特色兵种</dt><dd>${profileField(profile.troops,'troopId')}</dd></div>
   <div><dt>本城开放</dt><dd>${local.length} 项</dd></div>
  </dl>${progress}${tower}
  <div class="technology-branches">${Object.entries(TECHNOLOGY_BRANCHES).map(([branch,name])=>`<section class="technology-branch"><h4>${name}</h4><div class="technology-levels">${[1,2].map(tier=>`<div class="technology-level" data-technology-tier="${tier}"><small>${tier===1?'基础':'进阶'}</small>${local.filter(id=>TECHS[id].branch===branch&&TECHS[id].tier===tier).map(card).join('')||'<p class="technology-empty">—</p>'}</div>`).join('')}</div></section>`).join('')}</div><details class="technology-other"><summary>其它城市科技（${others.length}项）</summary><div class="technology-other-nodes">${others.map(card).join('')}</div></details></section>`;
}
