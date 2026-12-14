import {rosterSummary} from './roster-view.mjs';
import {campaignReportMarkup,battleReportMarkup} from './battle-report-view.mjs';
import {battleLabelMarkup} from './battle-labels.mjs';
import {arrivalLabel,hasArrivedAtBattle} from './reinforcement-arrival.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Math.round(n||0).toLocaleString('zh-CN');

// A council freezes time at the actual arrival. Never include scheduled or
// unconfirmed reinforcements, even when their names exist in a scenario.
export function councilArrivals(b){
 if(!b?.reinforcementCouncil)return [];
 return b.sides[0].units.filter(u=>u.status==='reserve'&&u.hp>0&&u.arrivalConfirmed!==false&&
  u.arrivalTick===b.tick&&(u.reinforcementIndex!==undefined||u.wave>1));
}

export function reinforcementArrivalMarkup(b,armies=[]){
 const units=councilArrivals(b);
 return `<div class="reinforcement-arrivals">${[...new Set(units.map(u=>u.armyId))].map(id=>{
  const team=units.filter(u=>u.armyId===id),leader=b.sides[0].commanders.find(c=>c.armyId===id&&c.role==='leader');
  return `<article><h3>${esc(armies.find(a=>a.id===id)?.name||(leader?.name||'援军')+'军团')}<small class="army-strength"><span>后备 ${team.length} 队</span><span>${fmt(team.reduce((n,u)=>n+u.hp,0))} 人</span></small></h3><div class="arrival-units">${team.map(u=>`<div class="unit-nameplate side-0">${battleLabelMarkup(u,b)}</div>`).join('')}</div></article>`;
 }).join('')}</div>`;
}

export function reinforcementWaveText(w,units,armies){
 if(!w.arrived)return '待抵达 · '+arrivalLabel(w,units,armies);
 const departed=w.total-w.active-w.waiting;
 return [[w.active,'在场'],[w.waiting,'等候补位'],[departed,'已离场']]
  .filter(([count])=>count>0).map(([count,status])=>count+'队'+status).join(' · ');
}
export function battleStrength(b,side){
 const units=b.sides[side].units,alive=units.filter(u=>u.hp>0);
 const sum=list=>list.reduce((n,u)=>n+u.hp,0);
 const waiting=u=>!hasArrivedAtBattle(b,u);
 return {hp:sum(alive),total:units.reduce((n,u)=>n+u.initial,0),active:sum(alive.filter(u=>u.status==='active')),reserve:sum(alive.filter(u=>u.status==='reserve'&&!waiting(u))),pending:sum(alive.filter(u=>waiting(u))),withdrawn:sum(alive.filter(u=>u.status==='withdrawn'&&!waiting(u)))};
}

export function participationMarkup(r){
 if(!r.participation)return '';
 return `<section class="participation-report"><h3>投入与后备</h3>${r.participation.map((team,side)=>{
  const bench=team.filter(u=>!u.entered),unarrived=bench.filter(u=>!u.arrived),waiting=bench.filter(u=>u.arrived);
  const group=(label,units)=>units.length?`<div class="roster-group"><b>${label}</b>${rosterSummary(units.map(u=>u.name),'队')}</div>`:'';
  return `<div class="participation-side"><p class="unit-facts"><b>${side?'敌军':'我军'}</b><span>上阵 ${team.filter(u=>u.entered).length} 队</span></p>${group('已到未上阵',waiting)}${group('未抵达',unarrived)}</div>`;
 }).join('')}</section>`;
}

export function appointmentResultMarkup(s,pending,scenarioName=''){
 return [...new Set(pending.map(p=>p.battleId))].map(id=>{
  if(!s.campaign)return s.report?.id===id?battleReportMarkup(s.report,{name:scenarioName||s.report.city,armies:s.armies}):'';
  const record=s.campaign.battles.find(b=>b.id===id);
  return record?.report?campaignReportMarkup(s,record):'';
 }).join('');
}
