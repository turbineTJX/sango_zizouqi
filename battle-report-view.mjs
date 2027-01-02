import {sideFlag} from './battle-briefing.mjs';
import {metricLabel,factionFlag} from './visual-metrics.mjs';
import {strengthTrack,durability} from './page-visuals.mjs';
import {FIELD_BONDS} from './data/design/field-bonds.mjs';
import {listDetail} from './ui-detail-table.mjs';
import {playerFaction} from './player-faction.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {treasureDesign} from './data/design/treasures.mjs';
import {treasureImageMarkup} from './treasure-art.mjs';
import {FACTIONS} from './engine.mjs';
import {battleDays} from './player-time.mjs';
import {battleAppointmentsMarkup} from './battle-appointments-view.mjs';
import {CONTRIBUTION_LABELS} from './progression.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Number.isFinite(n)?n.toLocaleString('zh-CN'):'—';
export function battleResultTitle(r,side=0){
 return r.winner===side?'胜利':r.winner===null?'平局':r.reason==='撤退'?'撤退':'战败';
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

function shieldReport(r,battle,side){
 const casts=new Map();
 for(const row of r.shieldReceipts??battle?.shieldReceipts??[]){
  const key=JSON.stringify([row.side,row.sourceId,row.command,row.tick]);
  if(!casts.has(key))casts.set(key,[]);
  casts.get(key).push(row);
 }
 return [...casts.values()].map(rows=>{
  const cast=rows[0],sum=k=>rows.reduce((n,x)=>n+x[k],0),removed=sum('removed');
  const used=sum('absorbed'),granted=sum('granted'),expired=(battle?.tick??r.tick)>=cast.until;
  const cells=rows.map(x=>'<tr><th scope="row">'+esc(x.name)+'</th><td>'+fmt(x.granted)+'</td><td>'+fmt(x.absorbed)+'</td>'+
    (removed?'<td>'+fmt(x.removed)+'</td>':'')+'<td>'+fmt(x.granted-x.absorbed-x.removed)+'</td></tr>').join('');
  return '<details class="field-bond-report shield-report"><summary>'+(cast.side===side?'我方':'敌方')+' · '+esc(cast.sourceName)+' · '+esc(cast.label)+' · 吸收 '+fmt(used)+' / '+fmt(granted)+'</summary>'+
   '<p>第 '+Math.max(1,battleDays(cast.tick))+' 天施放，包含施令者自身。替友承伤只计为其他部队消耗的护盾。</p>'+
   '<table class="report-table"><thead><tr><th>受益武将</th><th>获得护盾</th><th>实际吸收</th>'+(removed?'<th>被削除</th>':'')+'<th>'+(expired?'到期余量':'未吸收')+'</th></tr></thead><tbody>'+cells+
   '<tr><th>合计</th><td>'+fmt(granted)+'</td><td>'+fmt(used)+'</td>'+(removed?'<td>'+fmt(removed)+'</td>':'')+'<td>'+fmt(granted-used-removed)+'</td></tr></tbody></table></details>';
 }).join('');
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
  return '<tr><th>'+FIELD_BONDS[id].name+'</th><td>'+(full?'第 '+Math.max(1,battleDays(full.tick))+' 天<br>'+full.members.map(name).join('、'):'未满档')+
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
 return tick===null?'<details class="field-bond-report"><summary>战法记录 '+lines.length+' 条</summary><p>'+lines.join('<br>')+'</p></details>':
  '<br><strong>'+lines.join('<br>')+'</strong>';
}
export function battleLoss(st){
 return Number.isFinite(st?.initial)&&Number.isFinite(st.remaining)?st.initial-st.remaining:null;
}
export const reportName=name=>name?.replace(/贼寨讨伐战$/u,'贼寨');
function reportBanner(r,battle,side,title,name,tick){
 const units=battle?.sides?.[side]?.units??r.participation?.[side]??[];
 const best=units.filter(u=>u.contribution?.damage>0).sort((a,b)=>b.contribution.damage-a.contribution.damage)[0];
 const cause=r.reason==='撤退'?(r.winner===side?'敌军撤退':''):r.reason;
 const line=[reportName(name),cause,Number.isFinite(tick)?'交战 '+Math.max(1,battleDays(tick))+' 天':''].filter(Boolean);
 return `<header class="result-banner"><div><h2>${esc(title)}</h2><span>${line.map(esc).join(' · ')}</span></div>
 ${best?`<div class="result-officer"><span><strong>${esc(best.name)}</strong>杀伤 ${fmt(best.contribution.damage)}</span><span class="portrait" data-art-portrait="${esc(best.id)}"><span>${esc(best.name.slice(-1))}</span></span></div>`:''}</header>`;
}
function spoilsMarkup(r,side,occupation){
 if(r.winner===null)return '';
 const loot=r.banditLoot,stock=occupation?.resources?.retained;
 const item=(label,value,art='')=>`<div>${art}<span>${metricLabel(label)}</span><strong>${esc(value)}</strong></div>`;
 const amount=(label,n)=>n>0?item(label,'+'+fmt(n)):'';
 const items=[
  amount('金',loot?.gold??stock?.gold),amount('粮',loot?.grain??stock?.grain),amount('预备兵',stock?.manpower),
  ...(r.treasures??[]).map(id=>treasureDesign(id)?item('宝物',treasureDesign(id).name,treasureImageMarkup(id)):''),
  loot?.talentId?item('投效',OFFICER_BY_ID[loot.talentId]?.name??'当地人才'):'',
  r.woundedCapture?.received?'<div class="battle-wounded-capture"><span>接收伤兵</span><strong>+'+fmt(r.woundedCapture.received)+'</strong></div>':''
 ].join('');
 if(!items)return '';
 return `<section class="report-spoils"><h3>${r.winner===side?'战利品':'胜方所得'}</h3><div>${items}</div></section>`;
}
export function battleReportMarkup(r,{name=r.city,battle,side=0,labels,occupation,armies=[],title=battleResultTitle(r,side)}={}){
 const order=[side,1-side],names=labels??(side===0?['我军','敌军']:['敌军','我军']);
 const tick=battle?.tick??r.tick;
 const header=reportBanner(r,battle,side,title,name,tick);
 if(r.stats?.length!==2)return `<section class="battle-report" aria-label="本场战果">${header}</section>`;
 const metrics=[['伤兵','wounded'],['阵亡','killed'],['逃散','escaped'],['战后收容伤兵','retainedWounded']];
 const totals=metrics.filter(([,k])=>r.stats.some(st=>Number.isFinite(st[k]))).map(([label,k])=>`<tr><th scope="row">${label}</th>${order.map(i=>'<td>'+fmt(r.stats[i][k])+'</td>').join('')}</tr>`).join('');
 const gate=r.gate??battle?.siege?.gate;
 const scale=Math.max(...r.stats.flatMap(st=>[st.initial,st.remaining]).filter(Number.isFinite),0);
 const summary=order.map(i=>{
  const st=r.stats[i],lost=battleLoss(st);
  return `<div><b>${labels?factionFlag(FACTIONS[battle?.sides?.[i]?.faction])+esc(names[i]):sideFlag(i===side?0:1,names[i])}</b><span>${fmt(st.initial)} → ${fmt(st.remaining)}${strengthTrack(st.initial,st.remaining,scale)}</span><strong>损失 ${fmt(lost)}</strong></div>`;
 }).join('');
 const units=order.map(i=>unitTable(r,battle,i,names[i])).join('');
 return `<section class="battle-report" aria-label="本场战果">${header}
 ${spoilsMarkup(r,side,occupation)}
 <div class="result-strength">${summary}</div>
 <details class="result-breakdown"><summary>伤亡与部队战绩</summary>
 ${gate?`<p>城门 ${durability(gate.remaining??gate.hp,gate.initial??gate.maxHp)}</p>`:''}
 <table class="report-table"><thead><tr><th>战果</th>${order.map(i=>'<th>'+esc(names[i])+'</th>').join('')}</tr></thead><tbody>${totals}</tbody></table>
 ${officerHighlights(r.moments??battle?.moments,names)}
 ${shieldReport(r,battle,side)}
 ${fieldReport(r,battle,side)}
 <div class="battle-report-units growth-report">${units}</div></details>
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
 const labels=teams?.map(team=>record.banditCampId&&team.faction==='neutral'?'贼军':FACTIONS[team.faction]?.name??team.faction);
 const perspective=Math.max(0,playerSide);
 const occupation=record.kind==='siege'&&s.campaign.activity?.nodes.find(n=>n.phase==='captured'&&n.sourceId==='occupation:'+record.id+':'+n.faction)?.result;
 return battleReportMarkup(r,{occupation,name:record.name??r.city??s.cities?.find(c=>c.id===record.cityId)?.name,battle:record.battle,armies:record.armies,side:perspective,labels,
  ...(observer?{title:r.winner===null?'罢兵收军':(labels[r.winner]+'获胜')}:{})});
}
