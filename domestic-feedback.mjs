import {watchOfficers} from './war-recovery.mjs';
import {scoutAssignment} from './scouting-state.mjs';
import {icon} from './ui-icons.mjs';
import {outcomeReportMarkup} from './reward-presentation.mjs';
import {METRIC_ICONS} from './map-metrics.mjs';
import {cityPersonnel} from './city-personnel.mjs';
import {ACTIONS,DIRECTIONS} from './domestic-designs.mjs';
import {buildingDurability,buildingUnitHp} from './building-durability.mjs';
import {constructionSiteAvailable,projectSiteId} from './metropolitan-areas.mjs';
import {intelligenceWorld} from './strategic-vision.mjs';
import {remainingDaysText} from './number-rules.mjs';
import {playerFaction} from './player-faction.mjs';
import {plannedOfficer} from './strategic-intent.mjs';
import {importantActivityNode,pendingActivityReports,acknowledgeActivityReports} from './activity-nodes.mjs';
import {diplomaticAssignment} from './diplomacy-relations.mjs';
import {canReviewDiplomaticReport} from './diplomatic-labels.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function constructionProjectStatus(s,c){
 const p=c.project,siteId=projectSiteId(c),{hp,maxHp}=buildingDurability(c,p.key,siteId);
 const startHp=p.mode==='build'?Math.max(0,maxHp-buildingUnitHp(p.key)):p.startedHp??p.meritOriginHp??0;
 const required=Math.max(0,maxHp-startHp),completed=Math.min(required,Math.max(0,hp-startHp));
 const progress=required?completed/required:0;
 const label=p.mode==='repair'?'修复中':'施工中';
 // Scale the integer work first. Flooring (570 / 1000) * 100 would show 56%.
 const percent=required?Math.floor(completed*100/required):0;
 const status={hp,maxHp,completed,required,progress,percent,paused:false,label,terms:'',next:''};
 if(c.owner!==playerFaction(s))return {...status,label:'在建工程'};
 const known=intelligenceWorld(s),source=known.cities.find(t=>t.id===c.id),site=known.cities.find(t=>t.id===siteId);
 const suspended=c.domestic?.suspended;
 const work=suspended||known.campaign.domestic.assignments.find(a=>a.cityId===c.id&&a.action?.id===p.actionId)?.action;
 const waiting=!!suspended||p.domestic&&p.actionId===null;
 const direction=DIRECTIONS[ACTIONS[work?.key]?.direction];
 const siege=known.campaign.battles.some(b=>!b.settled&&b.kind==='siege'&&b.cityId===c.id);
 let reason='';
 if(site&&site.owner!==c.owner)reason='工地未在己方控制';
 else if(siege)reason=c.name+'被围';
 else if(!constructionSiteAvailable(known,source,siteId))reason='工地或道路受阻';
 else if(waiting)reason='待'+(direction||'')+'负责人接续';
 else if(work?.paused)reason='上次施工受阻，等待复工';
 if(reason){status.paused=true;status.label='停工 · '+reason;}
 if(work)status.terms='已付 '+work.cost+' 金 · 余 '+remainingDaysText(work.remaining)+' 个工作日';
 if(waiting&&direction)status.next=c.name+'空闲的'+direction+'负责人可接续，无需再付费';
 else if(status.paused&&work)status.next='恢复施工条件后由原负责人接续，无需再付费';
 return status;
}
export function cityStaffStatus(s,c){
 const people=cityPersonnel(s,c.id).filter(o=>o.faction===c.owner&&!o.unit.mission),ids=new Set(people.map(o=>o.unit.id));
 const assignments=s.campaign.domestic.assignments.filter(a=>a.cityId===c.id&&ids.has(a.officerId));
 const assigned=new Set(assignments.map(a=>a.officerId)),directions=new Set(assignments.map(a=>a.direction));
 const watch=new Set(c.owner===playerFaction(s)?watchOfficers(c,s).map(u=>u.id):[]);
 const idle=people.filter(o=>!watch.has(o.unit.id)&&!o.unit.scouting&&!assigned.has(o.unit.id)&&!diplomaticAssignment(s,o.unit.id)&&o.unit.id!==c.governor&&!o.army&&!plannedOfficer(s,o.unit.id)
  &&!s.campaign.domestic.orders.some(q=>q.officerIds.includes(o.unit.id))&&!s.campaign.diplomacy.orders.some(q=>q.officerIds.includes(o.unit.id)));
 return {filled:directions.size,total:Object.keys(DIRECTIONS).length,missing:Object.keys(DIRECTIONS).filter(k=>!directions.has(k)).map(k=>DIRECTIONS[k]),idle,governor:people.find(o=>o.unit.id===c.governor)?.unit,working:assignments.filter(a=>a.action&&!a.action.paused).length+people.filter(o=>{const t=scoutAssignment(s,o.unit.id);return t&&!t.paused;}).length};
}
export function cityStaffBadge(s,c){
 if(c.owner!==playerFaction(s))return '';
 const x=cityStaffStatus(s,c),label=`内政分工 ${x.filled}/${x.total}，空闲武将 ${x.idle.length} 人`;
 return `<g class="map-staff-status ${x.idle.length?'has-idle':''}" aria-label="${label}"><title>${esc(staffSummary(s,c,x))}</title><rect x="-39" y="43" width="78" height="14" rx="3"/><g transform="translate(-34 45) scale(.5)" fill="none" stroke="#e5d2a0" stroke-width="1.6"><path d="${METRIC_ICONS.staff}"/></g><text x="-13" y="53">${x.filled}/${x.total}</text><g transform="translate(6 45) scale(.5)" fill="none" stroke="#f6cd79" stroke-width="1.6"><path d="${METRIC_ICONS.idle}"/></g><text x="27" y="53">${x.idle.length}</text></g>`;
}
export function staffSummary(s,c,x=cityStaffStatus(s,c)){
 return [`太守　${x.governor?.name||'未任命'}`,`内政分工　${x.filled}/${x.total}`,x.missing.length?'缺少负责人　'+x.missing.join('、'):'各项内政均有负责人',`办事中　${x.working} 人`,`空闲武将　${x.idle.length} 人`].join('\n');
}
export function staffSummaryMarkup(s,c){if(c.owner!==playerFaction(s))return '';const x=cityStaffStatus(s,c);return `<p class="city-staff-summary"><span>太守 ${esc(x.governor?.name||'未任命')}</span><span>办事中 ${x.working} 人</span><span class="idle-mark" title="尚未受命">${icon('people')}${x.idle.length}</span></p>`;}
export function importantDomesticEvent(phase,key,result={}){
 return importantActivityNode({category:'domestic',phase,key,result});
}
// Reports can be read without stopping the campaign. Only a live offer
// with a player decision may open the report window automatically.
export function pendingDomesticAlerts(s){
 return pendingActivityReports(s).filter(e=>e.category!=='diplomacy'||e.phase!=='pending'||canReviewDiplomaticReport(s,e));
}
export function pendingReportDecisions(s){
 return s.campaign.activity.nodes.filter(n=>!n.read&&n.category==='diplomacy'&&n.phase==='pending'&&canReviewDiplomaticReport(s,n));
}
export const acknowledgeDomesticAlerts=acknowledgeActivityReports;
export function domesticAlertsMarkup(s,events){
 const settlements=new Set(events.filter(e=>e.phase==='settled'&&e.category==='battle').map(e=>e.result.battleId));
 const visible=events.filter(e=>e.phase!=='bandit-loot'||!settlements.has(e.result?.banditLoot?.battleId)||
  !s.campaign.battles.some(b=>b.id===e.result.banditLoot.battleId&&b.report?.banditLoot));
 return `<div class="domestic-alert-list report-dispatches">${visible.map(e=>outcomeReportMarkup(s,e)).join('')}</div>`;
}
