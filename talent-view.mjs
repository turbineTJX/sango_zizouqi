import {campaignDate} from './national-scenarios.mjs';
import {talentSummary} from './talent-lifecycle.mjs';
import {listDetail,listDetailTable} from './ui-detail-table.mjs';
import {TALENT_REASONS,nearby,talentEligibility,talentContext,knownTalentWorld,expectedGrade,persuasionTargets} from './talent-core.mjs';
import {gradeSalary} from './officer-salaries.mjs';
import {gradeLabel} from './payroll-view.mjs';
import {playerFaction} from './player-faction.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';

const reasons={
 unknown:'位置未明',range:'超出范围',waiting:'暂不求仕',hardWait:'整理中',rejoin:'拒归旧主',
 cooldown:'冷却中',unwilling:'意愿不足',loyal:'忠诚稳定',difference:'改仕意愿低',invalid:'身份变化',
 lord:'在位君主',full:'待签约',limit:'名额已满','other-faction':'已投他方',
 protected:'入仕未久',rank:'官阶不足',budget:'月俸预算不足',exhausted:'暂缓再议'
};
// The proposed grade can change with conditions. Existing projects and
// signatures below instead display the terms actually recorded by our side.
export function proposedPay(s,pick){
 if(!pick?.targetId||!['hire','persuade'].includes(pick.key))return null;
 const faction=playerFaction(s);
 if(pick.key==='persuade'&&!persuasionTargets(s,faction).some(o=>o.unit.id===pick.targetId))return null;
 if(pick.key==='hire'&&!s.campaign.talent.knowledge[faction]?.[pick.targetId]?.locationConfirmed)return null;
 const grade=expectedGrade(s,pick.targetId,faction,pick.key);
 return [gradeLabel(grade),gradeSalary(grade)+' 金'];
}
function contactStatus(p,reason){
 if(reason==='ready')return p.progress>=p.need?'待签约':p.mode==='persuade'?'接洽中':p.interest?'有意来投':'愿意洽谈';
 return reasons[reason]||TALENT_REASONS[reason]||'待接洽';
}
const sponsorName=p=>p.sponsor?OFFICER_BY_ID[p.sponsor.id].name:'—';
const sponsorGain=p=>p.sponsor?'+'+p.sponsor.bonus:'—';
export function localTalentLink(world,c){
 const s=knownTalentWorld(world,c.owner);
 const info=talentSummary(s,c.owner),context=talentContext(s);
 const contacts=info.people.filter(p=>p.locationConfirmed&&nearby(s,c.id,p.lastKnownCityId));
 if(!contacts.length)return '';
 const retry=contacts.some(p=>p.nextAttemptDay>s.campaign.day);
 const checks=contacts.map(p=>talentEligibility(s,p.id,c.owner,c.id,'hire',context));
 const showFit=checks.some(r=>r.fit),showVeteran=checks.some(r=>r.veteran);
 const rows=contacts.map((p,i)=>{
  const result=checks[i];
  const next=result.reason==='cooldown'&&p.nextAttemptDay?campaignDate(s,{day:p.nextAttemptDay}):'—';
  return [OFFICER_BY_ID[p.id].name,s.cities.find(x=>x.id===p.lastKnownCityId)?.name,
   ...(showFit?[result.fit?result.fit.role+' '+result.fit.skill+'（本城最高'+result.fit.local+'）':'—']:[]),
   ...(showVeteran?[result.veteran?OFFICER_BY_ID[result.veteran.id].name+' +'+result.veteran.bonus:'—']:[]),
   sponsorName(p),sponsorGain(p),Math.round(result.W),p.progress+'/'+p.need,
   contactStatus(p,result.ok?'ready':result.reason),gradeLabel(p.grade),gradeSalary(p.grade),...(retry?[next]:[])];
 });
 return listDetail(c.name+'周边在野人才',['姓名','所在',...(showFit?['本城补缺']:[]),...(showVeteran?['故旧保举']:[]),'举荐','加成','意愿','进度','状态','拟授官阶','月俸（金）',...(retry?['可再访']:[])],rows,'人','周边在野 '+rows.length+' 人',true);
}
function contactRow(s,p){
 const row={name:OFFICER_BY_ID[p.id].name};
 if(p.grade&&(p.signing||p.mode==='persuade'||p.locationConfirmed)){
  row.grade=gradeLabel(p.grade);row.salary=gradeSalary(p.grade);
 }
 if(p.signing)return {...row,status:'已签约',sponsor:p.referredBy?OFFICER_BY_ID[p.referredBy].name:'—',
  executor:OFFICER_BY_ID[p.executorId].name,attempts:p.attempts,cost:p.spent};
 row.progress=p.progress+'/'+p.need;
 if(p.mode==='persuade')return {...row,method:'劝说',status:contactStatus(p,p.reason),attempts:p.attempts,
  retry:p.nextAttemptDay>s.campaign.day?campaignDate(s,{day:p.nextAttemptDay}):undefined,
  sponsor:p.introducerId?OFFICER_BY_ID[p.introducerId]?.name:undefined};
 if(!p.locationConfirmed)return {...row,status:p.reason==='other-faction'?'已投他方':'线索失效'};
 row.method='登用';
 row.place=s.cities.find(c=>c.id===p.lastKnownCityId)?.name||'未知';
 row.status=contactStatus(p,p.reason);
 row.phase=p.phase==='SEEK'?'求仕中':'暂不求仕';
 row.will=p.W;
 if(p.fit)row.fit=s.cities.find(c=>c.id===p.fit.cityId).name+' · '+p.fit.role;
 if(p.veteran)row.veteran=OFFICER_BY_ID[p.veteran.id].name+' +'+p.veteran.bonus;
 if(p.H)row.concern='−'+p.H;
 if(p.sponsor){row.sponsor=sponsorName(p);row.bonus=sponsorGain(p);}
 if(p.reason==='cooldown'&&p.nextAttemptDay>s.campaign.day)row.retry=campaignDate(s,{day:p.nextAttemptDay});
 return row;
}
export function talentPanel(s){
 const info=talentSummary(s),rows=info.people.map(p=>contactRow(s,p));
 const columns=[['name','姓名'],['method','方式'],['status','状态'],['place','所在'],['phase','求仕'],['will','意愿'],
  ['fit','可补差事'],['veteran','故旧保举'],['concern','旧主顾虑'],['progress','进度'],['grade','官阶'],['salary','月俸（金）'],['sponsor','举荐'],['bonus','加成'],['executor','经办'],['attempts','次数'],['cost','支出（金）'],['retry','可再访']]
  .filter(([key])=>rows.some(r=>r[key]!=null));
 const table=rows.length?listDetailTable({columns:columns.map(([,label])=>label),rows:rows.map(r=>columns.map(([key])=>r[key]))}):'<p>暂无人才线索</p>';
 const reports=info.reports.map(r=>[campaignDate(s,{day:r.day}),r.text]);
 const terms=rows.some(r=>r.grade)?'<p>接洽时自动议定官阶与月俸。已签约者显示当时约定，现职待遇见薪册。</p>':'';
 return `<details class="talent-panel"><summary>人才接洽 ${rows.length} 人</summary>${table}${terms}<details><summary>人才重要报告</summary>${reports.length?listDetailTable({columns:['日期','事项'],rows:reports}):'<p>暂无变化。</p>'}</details></details>`;
}
