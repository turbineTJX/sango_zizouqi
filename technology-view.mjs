import {technologyUseText,linkedTechnology,cityLeadUse} from './technology-opportunities.mjs';
import {localOpportunities,opportunityName,opportunityReady,opportunityEnd,opportunityUse} from './city-opportunities.mjs';
import {playerFaction} from './player-faction.mjs';
import {listDetail} from './ui-detail-table.mjs';
import {progressText} from './number-rules.mjs';
import {buildingSiteName} from './metropolitan-areas.mjs';
import {TECHS,TECHNOLOGY_BRANCHES,TECHNOLOGY_AFFINITIES,cityTechnologyProfile,technologyAllowed,technologyRequirements,technologyConditionText,knowsTechnology,localTechnologies,cityVisionRadius} from './city-technology.mjs';
import {researchDailyRate,besieged} from './domestic.mjs';
import {technologyResearchStaff} from './technology-research-staff.mjs';
import {TROOP_DESIGNS} from './data/design/troops.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct=progressText;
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
  const opportunity=lead?opportunityName(lead)+' · '+status+' · '+(link?opportunityUse(lead)+'或'+link.use:known?'瞭望塔停用':'研成前仅限原用途'):'';
  return `<article class="technology-node is-${state}" data-technology="${id}" data-technology-state="${state}"><div class="technology-node-title"><b>${esc(t.name)}</b><span>${known?'已掌握':researching?'研究中':!allowed?'本城无资质':reasons.length?'条件未满足':'可研究'}</span></div>${t.prerequisites.length?`<small class="technology-parent">前置 ${listDetail(t.name+'前置科技',['科技'],t.prerequisites.map(p=>[TECHS[p].name]))}</small>`:''}<small>${t.cost}金 · 基准${t.days}天</small>${lead?`<small class="technology-opportunity">${esc(opportunity)}</small>`:''}<details><summary>详情</summary><p>${esc(t.description)}</p>${technologyUseText(id)?`<p>本城配合 · ${esc(technologyUseText(id))}</p>`:''}<p>${esc(technologyConditionText(id,c))}</p>${reasons.length?`<p class="technology-missing">当前缺少：${esc(reasons.join('、'))}</p>`:''}</details></article>`;
 };
 const local=localTechnologies(c),others=Object.keys(TECHS).filter(id=>!technologyAllowed(c,id));
 const affinities=profile.affinities.map(a=>TECHNOLOGY_AFFINITIES[a]),troops=profile.troops.map(id=>TROOP_DESIGNS[id].name);
 const profileField=(label,names)=>names.length>1?listDetail(label,[label],names.map(name=>[name]),'种'):esc(names[0]||'无');
  return `<section class="domestic-tech technology-tree" data-city-technology="${esc(c.id)}"><p class="technology-profile">科技方向 ${profileField('科技方向',affinities)}　特色兵种 ${profileField('特色兵种',troops)}　本城开放 ${local.length} 项</p>${active?`<div class="technology-progress" role="status"><b>${esc(TECHS[active.type].name)} · ${pct(active.progress)}%</b><progress max="100" value="${pct(active.progress)}" aria-label="${esc(TECHS[active.type].name)}研究进度"></progress><small>已研究${active.workedDays}个工作日 · 已付${active.spent}金 · ${halted?'围城暂停':!assignment?'待负责人':days===null?'研制受阻':`预计还需${days}个工作日`}</small></div>`:'<p class="technology-help">暂无研究项目</p>'}${cityVisionRadius(c,0)>0?`<p class="technology-tower">${c.domestic.watchtowerPosition?esc(buildingSiteName(s,c.domestic.watchtowerPosition.siteId))+'区域 · ':''}瞭望塔持续警戒 · 视野半径${cityVisionRadius(c,0)}</p>`:''}<div class="technology-branches">${Object.entries(TECHNOLOGY_BRANCHES).map(([branch,name])=>`<section class="technology-branch"><h4>${name}</h4><div class="technology-levels">${[1,2].map(tier=>`<div class="technology-level" data-technology-tier="${tier}"><small>${tier===1?'基础':'进阶'}</small>${local.filter(id=>TECHS[id].branch===branch&&TECHS[id].tier===tier).map(card).join('')||'<p class="technology-empty">—</p>'}</div>`).join('')}</div></section>`).join('')}</div><details class="technology-other"><summary>其它城市科技（${others.length}项）</summary><div class="technology-other-nodes">${others.map(card).join('')}</div></details></section>`;
}
