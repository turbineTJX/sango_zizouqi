import {campaignDate} from './national-scenarios.mjs';
import {talentSummary} from './talent-lifecycle.mjs';
import {listDetail} from './ui-detail-table.mjs';
import {TALENT_REASONS,nearby,talentEligibility,talentContext,knownTalentWorld} from './talent-core.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function localTalentLink(world,c){
 const s=knownTalentWorld(world,c.owner);
 const info=talentSummary(s,c.owner),context=talentContext(s);
 const contacts=info.people.filter(p=>p.locationConfirmed&&nearby(s,c.id,p.lastKnownCityId));
 if(!contacts.length)return '';
 const rows=contacts.map(p=>{
  const result=talentEligibility(s,p.id,c.owner,c.id,'hire',context);
  const status=result.ok?(p.progress>=p.need?'待签约':'愿意洽谈'):
   result.reason==='cooldown'&&p.nextAttemptDay?campaignDate(s,{day:p.nextAttemptDay})+'起可再访':TALENT_REASONS[result.reason];
  return [OFFICER_BY_ID[p.id].name,s.cities.find(x=>x.id===p.lastKnownCityId)?.name,
   p.sponsor?OFFICER_BY_ID[p.sponsor.id].name+' +'+p.sponsor.bonus:'—',
   Math.round(result.W*10)/10,p.progress+'/'+p.need,status];
 });
 return listDetail(c.name+'周边在野人才',['姓名','所在地','举荐人','入仕意愿','进度','接洽情况'],rows,'人','周边在野 '+rows.length+' 人');
}
export function talentPanel(s){
 const info=talentSummary(s);
 const rows=info.people.map(p=>{
  if(p.signing)return `<p><b>${esc(OFFICER_BY_ID[p.id].name)}</b> · 已签约 · ${esc(p.signing)}<br>接洽 ${p.attempts} 次 · 共付 ${p.spent} 金</p>`;
  const closed=!p.locationConfirmed&&{'other-faction':'已接受其他势力邀请'}[p.reason];
  let label,status;
  if(p.mode==='persuade'){
   label='劝说周边人才';
   status=closed||(p.reason==='ready'?(p.progress>=p.need?'等待签约复核':'正在接洽'):TALENT_REASONS[p.reason]);
  }else{
   label=p.locationConfirmed?`${s.cities.find(c=>c.id===p.lastKnownCityId)?.name||'地点未明'} · ${p.phase==='SEEK'?'求仕中':'暂不求仕'} · 意愿${p.W}${p.H?' · 旧主顾虑-'+p.H:''}`:'原位置线索已失效';
   status=closed||(!p.locationConfirmed?'需重新取得位置线索':TALENT_REASONS[p.reason]);
  }
  if(p.locationConfirmed&&p.sponsor)label+=' · '+OFFICER_BY_ID[p.sponsor.id].name+'举荐 +'+p.sponsor.bonus;
  if(p.locationConfirmed&&p.nextAttemptDay>s.campaign.day&&p.reason==='cooldown')status+=' · '+campaignDate(s,{day:p.nextAttemptDay})+'起可再访';
  return `<p><b>${esc(OFFICER_BY_ID[p.id].name)}</b> · ${esc(label)}<br>接洽 ${p.progress}/${p.need} · ${esc(status||'等待接洽')}</p>`;
 });
 return `<details class="talent-panel"><summary>人才接洽 · ${info.people.length} 人</summary>${rows.join('')||'<p>暂无人才线索</p>'}<details><summary>人才重要报告</summary>${info.reports.map(r=>`<p>${campaignDate(s,{day:r.day})} · ${esc(r.text)}</p>`).join('')||'<p>暂无变化。</p>'}</details></details>`;
}
