import {campaignDate} from './national-scenarios.mjs';
import {talentSummary} from './talent-lifecycle.mjs';
import {TALENT_REASONS} from './talent-core.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function talentPanel(s){
 const info=talentSummary(s);
 const rows=info.people.map(p=>{
  const closed={signed:'已加入','other-faction':'已接受其他势力邀请'}[p.reason];
  let label,status;
  if(p.mode==='persuade'){
   label='劝说周边人才';
   status=closed||(p.reason==='ready'?(p.progress>=p.need?'等待签约复核':'正在接洽'):TALENT_REASONS[p.reason]);
  }else{
   label=p.locationConfirmed?`${s.cities.find(c=>c.id===p.lastKnownCityId)?.name||'地点未明'} · ${p.phase==='SEEK'?'求仕中':'暂不求仕'} · 意愿${p.W}${p.H?' · 旧主顾虑-'+p.H:''}`:'原位置线索已失效';
   status=closed||(!p.locationConfirmed?'需重新取得位置线索':TALENT_REASONS[p.reason]);
  }
  return `<p><b>${esc(OFFICER_BY_ID[p.id].name)}</b> · ${esc(label)}<br>接洽 ${p.progress}/${p.need} · ${esc(status||'等待接洽')}</p>`;
 });
 return `<details class="talent-panel"><summary>人才接洽 · ${info.people.length} 人</summary>${rows.join('')||'<p>暂无人才线索</p>'}<details><summary>人才重要报告</summary>${info.reports.map(r=>`<p>${campaignDate(s,{day:r.day})} · ${esc(r.text)}</p>`).join('')||'<p>暂无变化。</p>'}</details></details>`;
}
