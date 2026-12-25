import {FIELD_BONDS} from './data/design/field-bonds.mjs';
import {listDetail} from './ui-detail-table.mjs';
import {playerFaction} from './player-faction.mjs';
import {banditLootMarkup} from './bandit-view.mjs';
import {FACTIONS} from './engine.mjs';
import {battleDays} from './player-time.mjs';
import {battleAppointmentsMarkup} from './battle-appointments-view.mjs';
import {woundedCaptureMarkup} from './battle-aftermath.mjs';
import {CONTRIBUTION_LABELS} from './progression.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Number.isFinite(n)?n.toLocaleString('zh-CN'):'—';
export function battleResultTitle(r,side=0){
 return r.winner===side?'此战告捷':r.winner===null?'罢兵收军':r.reason==='撤退'?'全军收撤':'此战失利';
}

function unitTable(r,battle,side,label){
 const growth=new Map((r.growth||[]).filter(g=>g.side===side).map(g=>[g.id,g]));
 const units=battle?.sides?.[side]?.units??r.participation?.[side]??[...growth.values()];
 if(!units.length)return '';
 const rows=units.map(u=>{
  const g=growth.get(u.id),c=u.contribution??g?.contribution;
  // Older standalone reports retained growth only for officers who earned merit.
  const values=Object.keys(CONTRIBUTION_LABELS).map(k=>`<td>${fmt(c?.[k]??(u.entered===false?0:null))}</td>`).join('');
  const merit=g?`功绩 ${g.gained>=0?'+':'−'}${Math.abs(g.gained)} · ${g.before!==g.after?g.before+' → ':''}${g.after} 级<small>奖励 ${fmt(g.award)}，扣罚 ${fmt(g.penalty??0)}${g.unlocked?.length?' · 习得 '+listDetail(u.name+'新获能力',['能力'],g.unlocked.map(name=>[name])):''}</small>`:'—';
  return `<tr><th scope="row">${esc(u.name)}</th>${values}<td>${merit}</td></tr>`;
 }).join('');
 return `<table class="report-table"><caption>${esc(label)}</caption><thead><tr><th>部队</th>${Object.values(CONTRIBUTION_LABELS).map(n=>'<th>'+n+'</th>').join('')}<th>成长</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function fieldReport(r,battle,side){
 const state=battle?.sides?.[side]?.field||r.fieldBonds?.[side];
 if(!state)return '';
 const units=battle?.sides?.[side]?.units||r.participation?.[side]||[];
 const name=id=>esc(units.find(u=>u.id===id)?.name||'');
 const ids=Object.keys(FIELD_BONDS).filter(id=>state.full?.[id]||state.receipts?.[id]);
 if(!ids.length)return '';
 const rows=ids.map(id=>{
  const full=state.full[id],rec=state.receipts[id];
  return '<tr><th>'+FIELD_BONDS[id].name+'</th><td>'+(full?'第 '+full.tick+' 回合<br>'+full.members.map(name).join('、'):'未满档')+
   '</td><td>'+(rec?fmt(rec.count)+' 次<br>'+name(rec.actor)+' '+esc(rec.text):'—')+'</td></tr>';
 }).join('');
 return '<details class="field-bond-report"><summary>本方羁绊</summary><table class="report-table"><thead><tr><th>羁绊</th><th>首次满档</th><th>触发次数与最近效果</th></tr></thead><tbody>'+rows+'</tbody></table></details>';
}
// Replays only reveal an event at impact. Seeking backwards hides it again.
export function officerHighlights(moments=[],names,tick=null){
 const lines=moments.filter(m=>m.moment==='officer'&&(tick===null||tick>=m.tick&&tick<m.tick+5))
  .map(m=>(tick===null?'第 '+Math.max(1,battleDays(m.tick))+' 天 · ':'')+
   esc(m.text.replace(/^(我军|敌军)/,label=>names[label==='我军'?0:1])));
 if(!lines.length)return '';
 return tick===null?'<details class="field-bond-report" open><summary>名将战绩 '+lines.length+' 项</summary><p>'+lines.join('<br>')+'</p></details>':
  '<br><strong>'+lines.join('<br>')+'</strong>';
}
export function battleReportMarkup(r,{name=r.city,battle,side=0,labels,armies=[],title=battleResultTitle(r,side)}={}){
 const order=[side,1-side],names=labels??(side===0?['我军','敌军']:['敌军','我军']);
 const tick=battle?.tick??r.tick;
 const header=`<h2>${esc(title)}</h2><p>${[name,r.reason,Number.isFinite(tick)?'交战 '+battleDays(tick)+' 天':''].filter(Boolean).map(esc).join(' · ')}</p>`;
 if(r.stats?.length!==2)return `<section class="battle-report" aria-label="本场战果">${header}</section>`;
 const metrics=[['总编制兵力','initial'],['存活兵力','remaining'],['伤兵','wounded'],['收回伤兵','retainedWounded'],['阵亡','killed'],['逃散','escaped']];
 const totals=metrics.filter(([,k])=>r.stats.some(st=>Number.isFinite(st[k]))).map(([label,k])=>`<tr><th scope="row">${label}</th>${order.map(i=>'<td>'+fmt(r.stats[i][k])+'</td>').join('')}</tr>`).join('');
 const gate=r.gate??battle?.siege?.gate;
 const loot=r.banditLoot;
 return `<section class="battle-report" aria-label="本场战果">${header}
 ${gate?`<p>城门耐久 ${fmt(gate.remaining??gate.hp)} / ${fmt(gate.initial??gate.maxHp)}</p>`:''}
 <table class="report-table"><thead><tr><th>战果</th>${order.map(i=>'<th>'+esc(names[i])+'</th>').join('')}</tr></thead><tbody>${totals}</tbody></table>
 ${officerHighlights(r.moments??battle?.moments,names)}
 ${fieldReport(r,battle,side)}${woundedCaptureMarkup(r.woundedCapture)}${banditLootMarkup(loot)}
 <div class="battle-report-units growth-report">${order.map(i=>unitTable(r,battle,i,names[i])).join('')}</div>
 ${battleAppointmentsMarkup(r.appointments,armies)}</section>`;
}

export function campaignReportMarkup(s,record){
 const r=record.report;
 const faction=playerFaction(s);
 const armies=record.armies??[];
 const teams=record.battle?.sides;
 const ownArmyIds=new Set(armies.filter(a=>a.faction===faction).map(a=>a.id));
 const playerSide=teams?.findIndex(team=>team.faction===faction||team.units.some(u=>ownArmyIds.has(u.armyId)))??-1;
 const observer=teams&&playerSide<0;
 const labels=observer?teams.map(team=>FACTIONS[team.faction]?.name??team.faction):undefined;
 const perspective=Math.max(0,playerSide);
 return battleReportMarkup(r,{name:record.name??r.city??s.cities?.find(c=>c.id===record.cityId)?.name,battle:record.battle,armies:record.armies,side:perspective,labels,
  ...(observer?{title:r.winner===null?'罢兵收军':(labels[r.winner]+'获胜')}:{})});
}
